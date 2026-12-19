import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {decideApproval,requestApproval} from '../approvals.mjs'
import {verifyCorpus} from '../corpus/sealed.mjs'
import {validateContract} from '../contracts/index.mjs'
import {executeControlPlaneAction} from '../control-plane-executor.mjs'

function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'bliss-control-plane-'))
 try{fn(dir)}finally{rmSync(dir,{recursive:true,force:true})}
}
function approval(dir){
 const file=join(dir,'approvals.json')
 const corpus=join(dir,'corpus')
 const requested=requestApproval(file,corpus,{kind:'migration-cutover',actionRef:'migration-cutover:limited-control-plane',title:'Limited control-plane promotion review',requestedBy:'test'},{now:new Date('2026-12-19T08:00:00Z')}).approval
 decideApproval(file,corpus,{id:requested.id,decision:'approved',operator:'operator:test'},{now:new Date('2026-12-19T08:01:00Z')})
 return {file,corpus,id:requested.id}
}
function request(dir,over={}){
 const a=approval(dir)
 return {approval:a,req:{
  schemaVersion:1,
  id:'req-live-research-1',
  at:'2026-12-19T08:20:00Z',
  centerId:'bliss-test',
  mode:'live',
  source:'test',
  sourceRef:'control-plane-executor-test',
  action:'create-research-task',
  actor:{kind:'test',id:'fixture'},
  target:{system:'bliss-cockpit',component:'mailbox-orchestration'},
  idempotencyKey:'live-research-task-0001',
  approvalState:'approved',
  expiresAt:'2026-12-19T08:29:00Z',
  parameters:{approvalId:a.id,title:'Inspect Monday branch coverage',brief:'Compare current branch coverage with fresh evidence and write a concise research note.',deliverable:'research-note'},
  ...over
 }}
}
function options(dir,a){
 return {root:dir,approvalFile:a.file,corpusDir:a.corpus,resultsFile:join(dir,'results.jsonl'),now:new Date('2026-12-19T08:20:30Z')}
}

test('approved live research task writes mailbox evidence once and seals audit',()=>fixture(dir=>{
 const {approval:a,req}=request(dir)
 const result=executeControlPlaneAction(req,options(dir,a))
 assert.equal(result.status,'succeeded')
 assert.equal(validateContract('UnifiedControlPlaneActionResult',result).valid,true)
 const files=readdirSync(join(dir,'mailbox','inbox'))
 assert.equal(files.length,1)
 const text=readFileSync(join(dir,'mailbox','inbox',files[0]),'utf8')
 assert.match(text,/Inspect Monday branch coverage/)
 assert.match(text,/evidence\/research only/)
 assert.equal(verifyCorpus(a.corpus).ok,true)
 const duplicate=executeControlPlaneAction(req,options(dir,a))
 assert.equal(duplicate.deduped,true)
 assert.equal(readdirSync(join(dir,'mailbox','inbox')).length,1)
 assert.equal(readFileSync(join(dir,'results.jsonl'),'utf8').trim().split('\n').length,1)
}))

test('missing approval prevents mailbox mutation',()=>fixture(dir=>{
 const {approval:a,req}=request(dir)
 req.parameters.approvalId='ap-missing'
 const before=existsSync(join(dir,'mailbox','inbox'))
 const result=executeControlPlaneAction(req,options(dir,a))
 assert.equal(result.status,'rejected')
 assert.match(result.error,/approval requirement failed/)
 assert.equal(existsSync(join(dir,'mailbox','inbox')),before)
}))

test('forbidden live-trading instruction text is rejected',()=>fixture(dir=>{
 const {approval:a,req}=request(dir)
 req.parameters.brief='place a broker order now'
 const result=executeControlPlaneAction(req,options(dir,a))
 assert.equal(result.status,'rejected')
 assert.match(result.error,/forbidden mutation/)
 assert.equal(existsSync(join(dir,'mailbox','inbox')),false)
}))

test('unsupported production actions are explicitly rejected',()=>fixture(dir=>{
 const {approval:a,req}=request(dir,{action:'refresh-desk-snapshot',target:{system:'wwv-observability',component:'desk-sync'}})
 const result=executeControlPlaneAction(req,options(dir,a))
 assert.equal(result.status,'rejected')
 assert.match(result.error,/outside bounded production executor boundary/)
}))

test('shadow mode cannot use the production executor',()=>fixture(dir=>{
 const {approval:a,req}=request(dir,{mode:'shadow'})
 const result=executeControlPlaneAction(req,options(dir,a))
 assert.equal(result.status,'rejected')
 assert.match(result.error,/mode=live/)
}))
