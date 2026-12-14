import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {appendEntries} from '../corpus/sealed.mjs'
import {brainPayload,brainRegion,brainSummary} from '../corpus/brain.mjs'

test('brain payload preserves chain metadata and compact provenance',()=>{
 const dir=mkdtempSync(join(tmpdir(),'bliss-brain-'))
 try{
  const [first,second]=appendEntries(dir,[
   {body:'Operator approval decision for the live trading desk',provenance:'human',sourceRefs:['approval-inbox']},
   {body:'Research signal evidence for SPY market thesis',provenance:'machine',sourceRefs:['research-agent']}
  ])
  assert.ok(second.parents.length===0)
  const payload=brainPayload(dir)
  assert.equal(payload.count,2)
  assert.equal(payload.head,second.id)
  assert.equal(payload.entries[0].region,'human')
  assert.equal(payload.entries[1].region,'research')
  assert.equal(payload.entries[1].prev,first.id)
  assert.ok(payload.entries[0].body.includes('Operator approval'))
  assert.ok(payload.entries[0].excerpt.length<=361)
  const summary=brainSummary(dir)
  assert.equal(summary.count,2)
  assert.equal(summary.head,second.id)
  assert.equal(summary.counts.human,1)
  assert.equal(summary.counts.research,1)
  assert.equal(summary.entries,undefined)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('brain regions classify trading and operations evidence',()=>{
 assert.equal(brainRegion({provenance:'machine',sourceRefs:['broker'],body:'option order fill risk'}),'trading')
 assert.equal(brainRegion({provenance:'machine',sourceRefs:['agent'],body:'router runtime server'}),'operations')
 assert.equal(brainRegion({provenance:'human',sourceRefs:[],body:'anything'}),'human')
})
