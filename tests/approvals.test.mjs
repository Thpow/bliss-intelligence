import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {verifyCorpus} from '../corpus/sealed.mjs'
import {approvalTtlMs,decideApproval,refreshApprovals,requestApproval,requireApproval} from '../approvals.mjs'

function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'bliss-approvals-'))
 const file=join(dir,'approvals.json')
 const corpus=join(dir,'corpus')
 try{fn(file,corpus)}finally{rmSync(dir,{recursive:true,force:true})}
}
function request(file,corpus,over={}){
 return requestApproval(file,corpus,{kind:'live-order',title:'Buy one test contract',detail:'paperless gate fixture',actionRef:'order-1',requestedBy:'test',...over},{now:new Date('2026-12-14T12:00:00Z')}).approval
}

test('requests expire after thirty minutes and duplicate action refs reuse the pending request',()=>fixture((file,corpus)=>{
 const first=request(file,corpus)
 const second=request(file,corpus)
 assert.equal(second.id,first.id)
 assert.equal(+new Date(first.expiresAt)-+new Date(first.requestedAt),approvalTtlMs)
 const expired=refreshApprovals(file,{now:new Date('2026-12-14T12:30:00Z')})
 assert.equal(expired[0].status,'expired')
 assert.equal(verifyCorpus(corpus).ok,true)
}))

test('approved and rejected decisions are sealed corpus entries',()=>fixture((file,corpus)=>{
 const approval=request(file,corpus)
 const decided=decideApproval(file,corpus,{id:approval.id,decision:'approved',operator:'thomas',note:'checked fixture'},{now:new Date('2026-12-14T12:10:00Z')})
 const entries=verifyCorpus(corpus)
 assert.equal(entries.count,2)
 assert.equal(decided.approval.status,'approved')
 assert.match(decided.entry.body,/decision: approved/)
 assert.equal(decided.approval.decision.corpusEntryId,decided.entry.id)
 assert.throws(()=>decideApproval(file,corpus,{id:approval.id,decision:'rejected',operator:'thomas'},{now:new Date('2026-12-14T12:11:00Z')}),/already approved/)
}))

test('live actions require a matching unexpired approved record',()=>fixture((file,corpus)=>{
 const approval=request(file,corpus)
 assert.throws(()=>requireApproval(file,{id:approval.id,kind:'live-order',actionRef:'order-1'}),/pending/)
 decideApproval(file,corpus,{id:approval.id,decision:'approved',operator:'thomas'},{now:new Date('2026-12-14T12:05:00Z')})
 assert.equal(requireApproval(file,{id:approval.id,kind:'live-order',actionRef:'order-1'},{now:new Date('2026-12-14T12:20:00Z')}).id,approval.id)
 assert.throws(()=>requireApproval(file,{id:approval.id,kind:'publish',actionRef:'order-1'},{now:new Date('2026-12-14T12:20:00Z')}),/kind mismatch/)
 assert.throws(()=>requireApproval(file,{id:approval.id,kind:'live-order',actionRef:'order-1'},{now:new Date('2026-12-14T12:30:00Z')}),/expired/)
}))

test('secret-looking payload fields are redacted before storage and audit',()=>fixture((file,corpus)=>{
 const approval=request(file,corpus,{payload:{symbol:'TEST',apiKey:'should-not-persist',nested:{token:'hidden'}}})
 assert.equal(approval.payload.apiKey,'[redacted]')
 assert.equal(approval.payload.nested.token,'[redacted]')
 assert.equal(JSON.stringify(approval.payload).includes('should-not-persist'),false)
}))

test('migration cutover requests use the migration kind and exact action reference',()=>fixture((file,corpus)=>{
 const approval=request(file,corpus,{kind:'migration-cutover',actionRef:'migration-cutover:limited-control-plane',title:'Limited control-plane promotion review',payload:{scope:'limited-control-plane',notPromotion:true}})
 assert.equal(approval.kind,'migration-cutover')
 assert.equal(approval.actionRef,'migration-cutover:limited-control-plane')
 assert.throws(()=>requireApproval(file,{id:approval.id,kind:'migration-cutover',actionRef:'migration-cutover:execution-control-plane'}),/action reference mismatch|pending/)
 assert.equal(verifyCorpus(corpus).ok,true)
}))

test('pending approval dedupe is sensitive to payload binding changes',()=>{
 const dir=mkdtempSync(join(tmpdir(),'bliss-approvals-'))
 try{
  const file=join(dir,'approvals.json')
  const corpus=join(dir,'corpus')
  const base={kind:'migration-cutover',actionRef:'migration-cutover:limited-control-plane',title:'Limited review',requestedBy:'test'}
  const first=requestApproval(file,corpus,{...base,payload:{decisionPacketSha256:'a'.repeat(64)}}).approval
  const deduped=requestApproval(file,corpus,{...base,payload:{decisionPacketSha256:'a'.repeat(64)}})
  assert.equal(deduped.created,false)
  assert.equal(deduped.approval.id,first.id)
  const changed=requestApproval(file,corpus,{...base,payload:{decisionPacketSha256:'b'.repeat(64)}})
  assert.equal(changed.created,true)
  assert.notEqual(changed.approval.id,first.id)
 }finally{rmSync(dir,{recursive:true,force:true})}
})
