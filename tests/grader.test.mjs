import test from 'node:test'
import assert from 'node:assert/strict'
import {artifactTypeForRole,gradeArtifact,gradeJobOutput,summarizeGrades} from '../grader.mjs'

test('on-task evidence-based deliverable scores highly and is not off-task',()=>{
 const grade=gradeArtifact({type:'deliverable',brief:'Grade a deliverable plan for the approval inbox, naming files, interface, verification and audit risk.',requiredTerms:['approval','inbox','files','interface','verification','audit'],text:'Approval inbox deliverable: files approvals.mjs, server.mjs and app.js; interface POST /approvals/check plus web buttons. Verification: 82 tests and ledger audit comparison on 2026-12-14. Next verify expired records. Risk: audit mismatch, so stop execution if the sealed entry is absent.'})
 assert.equal(grade.offTask,false)
 assert.ok(grade.score>=8,JSON.stringify(grade))
})
test('empty and unrelated responses are off-task and low scoring',()=>{
 for(const text of ['','A recipe for pancakes with syrup and butter.']) {
  const grade=gradeArtifact({type:'theory',brief:'Grade an SPY pullback theory with thesis evidence invalidation sizing constraint and no-live-action caveat.',requiredTerms:['SPY','pullback','thesis','invalidation','no live'],text})
  assert.equal(grade.offTask,true)
  assert.ok(grade.score<=3)
 }
})
test('summaries report median and off-task rate per provider',()=>{
 const rows=[
  {provider:'rules',grade:{score:8,offTask:false}},{provider:'rules',grade:{score:6,offTask:false}},
  {provider:'ollama',grade:{score:7,offTask:false}},{provider:'ollama',grade:{score:2,offTask:true}}
 ]
 const summary=Object.fromEntries(summarizeGrades(rows).map(row=>[row.provider,row]))
 assert.equal(summary.rules.medianScore,6)
 assert.equal(summary.rules.offTaskRate,0)
 assert.equal(summary.ollama.offTaskRate,.5)
})

test('router roles map to signal theory and deliverable grading types',()=>{
 assert.equal(artifactTypeForRole('Research'),'signal')
 assert.equal(artifactTypeForRole('Strategy'),'theory')
 assert.equal(artifactTypeForRole('Risk'),'theory')
 assert.equal(artifactTypeForRole('Builder'),'deliverable')
 const grade=gradeJobOutput({role:'Research',brief:'Grade BTC volatility signal with timestamp and confidence'},'BTC volatility signal: source public tape, timestamp 2026-12-14, direction up, confidence 0.61. Next validate because stale inputs are a risk.')
 assert.equal(grade.offTask,false)
})
