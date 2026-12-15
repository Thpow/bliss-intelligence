import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {workspaceAnswer} from '../workspace.mjs'

const entries=[
 {id:'a'.repeat(64),body:'Robinhood approval gates require a human decision before live orders.',at:'2026-12-14T00:00:00Z',provenance:'machine',sourceRefs:['test'],parents:[],prev:null},
 {id:'b'.repeat(64),body:'Kalshi paper settlement reconciliation uses benchmark realized PnL.',at:'2026-12-14T00:01:00Z',provenance:'machine',sourceRefs:['test'],parents:[],prev:null}
]
test('workspace answers pack corpus evidence with full entry citations',()=>{
 const result=workspaceAnswer(entries,'How are Robinhood live orders gated?',{budgetTokens:200})
 assert.equal(result.citations.length,1)
 assert.match(result.answer,new RegExp(`entry:${'a'.repeat(64)}`))
 assert.match(result.answer,/human decision/)
 assert.ok(result.terms.includes('robinhood'))
 assert.ok(result.tokens<=200)
})
test('workspace answers are explicit when no corpus evidence matches',()=>{
 const result=workspaceAnswer(entries,'What is the weather on Mars?')
 assert.equal(result.citations.length,0)
 assert.match(result.answer,/No direct sealed-corpus evidence/)
})
test('workspace query validation rejects empty input',()=>{
 assert.throws(()=>workspaceAnswer(entries,''),/1-600/)
})

test('workspace cockpit opens with latest sealed evidence and grounded prompt affordances',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes('const selectedEntry=selectedBrainId?entries.find(entry=>entry.id===selectedBrainId):entries.at(-1)'))
 assert.ok(app.includes('entries:(brain.entries||[]).slice(-180)'))
 assert.ok(app.includes('data-workspace-prompt'))
 assert.ok(app.includes('SEALED<br>MIND<br>ONLINE'))
})

test('empty corpus brain renders a truthful genesis scaffold rather than synthetic memory',()=>{
 const brain=readFileSync(new URL('../brain.js',import.meta.url),'utf8')
 assert.ok(brain.includes('function renderGenesisScaffold'))
 assert.ok(brain.includes('if(!nodes.length)renderGenesisScaffold(c,w,h)'))
 assert.ok(brain.includes('STRUCTURE ONLY — NO SEALED MEMORY'))
 for(const stage of ['CAPTURE','SEAL','RECALL','CITE'])assert.ok(brain.includes(stage),stage)
})
