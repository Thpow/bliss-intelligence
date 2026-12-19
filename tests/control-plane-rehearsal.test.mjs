import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluateControlPlaneRehearsal} from '../tools/verify-control-plane-rehearsal.mjs'

const request={
 schemaVersion:1,id:'req-1',at:'2026-12-19T06:00:00Z',centerId:'test',mode:'shadow',source:'test',sourceRef:'fixture',
 action:'refresh-desk-snapshot',actor:{kind:'test',id:'fixture'},target:{system:'wwv-observability',component:'desk-sync'},idempotencyKey:'fixture-key-1',approvalState:'not-required',expiresAt:'2026-12-19T06:10:00Z',parameters:{}
}
const result={
 schemaVersion:1,id:'res-1',at:'2026-12-19T06:01:00Z',centerId:'test',mode:'shadow',source:'test',sourceRef:'fixture',actionId:'req-1',status:'succeeded',startedAt:'2026-12-19T06:00:30Z',finishedAt:'2026-12-19T06:01:00Z',evidenceRefs:['fixture-log']
}

test('safe observational control-plane rehearsal passes',()=>{
 const evaluation=evaluateControlPlaneRehearsal({requests:[request],results:[result]})
 assert.deepEqual(evaluation.errors,[])
 assert.equal(evaluation.passed,true)
})

test('control-plane rehearsal rejects mutation secrets unknown states expiry and idempotency reuse',()=>{
 const mutationRequest=structuredClone(request)
 mutationRequest.parameters={orderId:'abc',token:'x'}
 const expiredResult=structuredClone(result)
 expiredResult.finishedAt='2026-12-19T06:11:00Z'
 const unapproved=structuredClone(request)
 unapproved.id='req-2';unapproved.approvalState='required';unapproved.idempotencyKey='fixture-key-2'
 const unapprovedResult=structuredClone(result)
 unapprovedResult.id='res-2';unapprovedResult.actionId='req-2'
 const reused=structuredClone(request)
 reused.id='req-3';reused.action='export-backup'
 const unknown=structuredClone(result)
 unknown.id='res-3';unknown.actionId='req-3';unknown.status='unknown';unknown.error=null;unknown.evidenceRefs=[]
 const evaluation=evaluateControlPlaneRehearsal({requests:[mutationRequest,unapproved,reused],results:[expiredResult,unapprovedResult,unknown]})
 const errors=evaluation.errors.join('\n')
 assert.match(errors,/forbidden mutation\/credential-like parameter keys/)
 assert.match(errors,/secret-like keys present/)
 assert.match(errors,/execution-state result without approval/)
 assert.match(errors,/succeeded after request expiry/)
 assert.match(errors,/idempotency key reused/)
 assert.match(errors,/unknown state must carry evidence refs/)
})
