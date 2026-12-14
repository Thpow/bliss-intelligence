import assert from 'node:assert/strict'
import test from 'node:test'
import {estimateTokens,evaluateRecall,excerptFor,packRecall,rankEntries} from '../corpus/recall.mjs'

function entry(id,body,source='test'){
 return {id:id.padEnd(64,'0').slice(0,64),hash:id.padEnd(64,'0').slice(0,64),kind:'memory-entry',at:'2026-12-14T00:00:00.000Z',body,parents:[],prev:null,provenance:'machine',sourceRefs:[source]}
}

test('ranked recall packs relevant excerpts under the token budget with citations',()=>{
 const entries=[
  entry('a','unrelated noise about graph layout and notebooks'),
  entry('b','Robinhood spread exit rules use mid-price capture and forced exits.'),
  entry('c','noise about pulse feeds')
 ]
 const packed=packRecall(entries,'Robinhood forced exits',50)
 assert.ok(packed.tokens<=50)
 assert.ok(packed.citations.includes(entries[1].id))
 assert.match(packed.context,new RegExp(`\\[entry:${entries[1].id}\\]`))
 assert.ok(packed.metrics.considered>0)
})

test('unmatched searches return no citations',()=>{
 const entries=[entry('a','market structure note'),entry('b','agent memory note')]
 const packed=packRecall(entries,'zyxqwv unmatched term',500)
 assert.deepEqual(packed.citations,[])
 assert.equal(packed.context,'')
 assert.equal(packed.tokens,0)
})

test('recall dedupes repeated bodies and enforces source diversity before filling budget',()=>{
 const repeated='same factual memory about portfolio margin stress'
 const entries=[
  entry('a',repeated,'one'),entry('b',repeated,'two'),
  entry('c','portfolio margin stress second source','one'),
  entry('d','portfolio margin stress third source','one'),
  entry('e','portfolio margin stress independent source','two')
 ]
 const packed=packRecall(entries,'portfolio margin stress',500)
 assert.equal(new Set(packed.excerpts.map(item=>item.text)).size,packed.excerpts.length)
 assert.ok(packed.metrics.deduped>=1)
 assert.ok(packed.citations.includes(entries[4].id))
})

test('shared preambles do not hide distinct memories',()=>{
 const preamble=`shared portfolio margin preamble ${'context '.repeat(30)}`
 const first=entry('a',`${preamble} distinct alpha fact`,'one')
 const second=entry('b',`${preamble} distinct beta fact`,'two')
 const packed=packRecall([first,second],'portfolio margin distinct',1000)
 assert.ok(packed.citations.includes(first.id))
 assert.ok(packed.citations.includes(second.id))
 assert.equal(packed.metrics.deduped,0)
})

test('excerpts prefer the most query-relevant sentence',()=>{
 const item=entry('a','A broad note with setup context. The exit engine forces exits under seven DTE. Other trailing detail.')
 assert.match(excerptFor(item,'forced exits DTE'),/exit engine/)
})

test('quoted sentence endings are searchable as their own excerpts',()=>{
 const quoted='The report said "the target was 590.25."'
 const entries=[entry('quoted',`${quoted} Later commentary discusses unrelated positioning.`)]
 const excerpt=excerptFor(entries[0],'target 590.25')
 assert.equal(excerpt,quoted)
})

test('excerpts preserve decimal values inside sentences',()=>{
 const item=entry('a','Setup context. SPY closing price was 590.25 after the reversal. Other detail.')
 const excerpt=excerptFor(item,'closing price')
 assert.match(excerpt,/590\.25/)
})

test('20-question exact-answer evaluation matches naive quality within a quarter of the tokens',()=>{
 const entries=[]
 const cases=[]
 for(let index=0;index<80;index++)entries.push(entry(`noise${index}`,`noise memory agent graph market ${index}`,'noise'))
 for(let index=0;index<20;index++){
  const item=entry(`fact${index}`,`The codeword for topic${index} is answer${index}.`,'facts')
  entries.splice(index*4,0,item)
  cases.push({query:`codeword for topic${index}`,expected:`answer${index}`,relevant:[item.id],topic:`topic${index}`})
 }
 const answerFor=(context,testCase)=>context.match(new RegExp(`codeword for ${testCase.topic} is ([a-z0-9]+)`))?.[1]||null
 const naiveTokens=estimateTokens(entries.map(item=>`[entry:${item.id}] ${item.body}`).join('\n'))
 const evaluation=evaluateRecall(entries,cases,Math.floor(naiveTokens*0.25),answerFor)
 assert.equal(evaluation.quality,1)
 assert.equal(evaluation.hitRate,1)
 assert.ok(evaluation.budgetTokens<=evaluation.naiveTokens*0.25)
 assert.equal(evaluation.results.length,20)
 assert.ok(evaluation.results.every(result=>typeof result.tokens==='number'))
})
