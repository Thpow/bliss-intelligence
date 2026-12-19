import test from 'node:test'
import assert from 'node:assert/strict'
import {rehearseShadowControlPlane} from '../tools/rehearse-control-plane-adapter.mjs'
import {evaluateControlPlaneRehearsal} from '../tools/verify-control-plane-rehearsal.mjs'

function request(overrides={}){
 return {schemaVersion:1,id:'req-1',at:'2026-12-19T07:00:00Z',centerId:'fixture',mode:'shadow',source:'test',sourceRef:'unit',action:'refresh-desk-snapshot',actor:{kind:'test',id:'unit'},target:{system:'wwv-observability',component:'desk-sync'},idempotencyKey:'fixture-key-1',approvalState:'not-required',expiresAt:'2026-12-19T07:10:00Z',parameters:{reason:'test'},...overrides}
}
test('shadow adapter generates passing single-result evidence without process control',()=>{
 const requests=[request()]
 const results=rehearseShadowControlPlane(requests)
 assert.equal(results[0].status,'succeeded')
 assert.equal(results[0].source,'control-plane-shadow-adapter')
 assert.equal(results[0].sourceRef,'fixture-only-no-process-control')
 assert.equal(evaluateControlPlaneRehearsal({requests,results}).passed,true)
})
test('shadow adapter rejects boundary mutation input and verifier also rejects the hostile request',()=>{
 const requests=[request({id:'req-boundary',idempotencyKey:'fixture-key-2',parameters:{orderId:'x'}})]
 const results=rehearseShadowControlPlane(requests)
 assert.equal(results[0].status,'rejected')
 assert.match(results[0].error,/boundary/)
 const evaluation=evaluateControlPlaneRehearsal({requests,results})
 assert.equal(evaluation.passed,false)
 assert.match(evaluation.errors.join('\n'),/forbidden mutation/)
})
test('shadow adapter rejection evidence remains contract-valid for safe-but-denied or duplicate requests',()=>{
 const requests=[
  request({id:'req-approval',idempotencyKey:'fixture-key-3',approvalState:'required'}),
  request({id:'req-expired',idempotencyKey:'fixture-key-4',at:'2026-12-19T07:09:59Z',expiresAt:'2026-12-19T07:10:00Z'}),
  request({id:'req-dupe-a',idempotencyKey:'fixture-key-5'}),
  request({id:'req-dupe-b',idempotencyKey:'fixture-key-5'}),
 ]
 const results=rehearseShadowControlPlane(requests)
 assert.deepEqual(results.map(row=>row.status),['rejected','rejected','succeeded','rejected'])
 assert.match(results[0].error,/approval/)
 assert.match(results[1].error,/expired/)
 assert.match(results[3].error,/duplicate idempotency/)
 assert.equal(evaluateControlPlaneRehearsal({requests,results}).passed,true)
})
