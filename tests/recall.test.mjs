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


test('evidence-engine rejection questions retrieve the newest verdict over generic evidence noise',()=>{
 const noiseA={...entry('noise-a','Geo entity evidence: Porto. Source earth.naturalearth-ports; location Porto; live evidence for operator inspection.','earth'),at:'2026-12-18T11:55:00.000Z'}
 const noiseB={...entry('noise-b','This is observational evidence, not causal proof or a trading instruction.','earth'),at:'2026-12-18T11:56:00.000Z'}
 const older={...entry('older','Edge lab verdict: rejected; adapter kalshi-maker; evidence gate insufficient after OOS replay.','edge-lab:older'),at:'2026-12-18T10:00:00.000Z'}
 const newest={...entry('newest','Edge lab verdict: rejected; adapter kalshi-maker; evidence gate insufficient after OOS replay.','edge-lab:newest'),at:'2026-12-18T12:00:00.000Z'}
 const packed=packRecall([noiseA,noiseB,older,newest],'What did the evidence engine reject most recently?',500)
 assert.equal(packed.citations[0],newest.id)
 assert.match(packed.excerpts[0].text,/Edge lab verdict: rejected/)
 assert.ok(!packed.citations.includes(older.id),'temporal questions cite one verdict per measurement series')
})

test('query coverage beats repetition of only one term in source descriptions',()=>{
 const description={...entry('description','Kalshi prediction markets use Kalshi entities and Kalshi source attribution for market review.','earth.kalshi-markets'),at:'2026-12-18T10:00:00.000Z'}
 const verdict={...entry('verdict','Edge lab verdict: rejected; adapter kalshi-maker; OOS trades 289.','edge-lab:continuous-kalshi-maker'),at:'2026-12-18T11:00:00.000Z'}
 const packed=packRecall([description,verdict],'kalshi maker rejected',500)
 assert.equal(packed.citations[0],verdict.id)
})


test('geo-intelligence questions retrieve recent earth evidence rather than source descriptions',()=>{
 const description={...entry('geo-description','BBC World News is an active intelligence source in the Bliss geo-intelligence substrate and provides live evidence.','earth.bbc-world-news'),at:'2026-12-14T23:44:00.000Z'}
 const entity={...entry('geo-entity','Geo entity evidence: MARIA LEGEND outbound transit. Source earth.hormuz-transit-crossings; severity 0.94. Observational evidence, not causal proof.','earth.hormuz-transit-crossings'),at:'2026-12-18T03:00:00.000Z'}
 const packed=packRecall([description,entity],'Summarize the newest geo-intelligence evidence.',500)
 assert.equal(packed.citations[0],entity.id)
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


test('short evidence titles expand into adjacent factual metadata without swallowing unrelated prose',()=>{
 const item=entry('geo','Geo entity evidence: MARIA LEGEND. Source earth.hormuz-transit-crossings; location Hormuz; theme maritime. Coordinates 25.96,56.93. Severity 0.94. Observed at 2026-12-16T21:44:00Z. Sealed because an operator opened this exact entity. This is observational evidence, not causal proof. Unrelated commentary follows.')
 const excerpt=excerptFor(item,'geo-intelligence evidence',420)
 assert.match(excerpt,/MARIA LEGEND/)
 assert.match(excerpt,/Source earth\.hormuz/)
 assert.match(excerpt,/Severity 0\.94/)
 assert.doesNotMatch(excerpt,/Unrelated commentary/)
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
