#!/usr/bin/env node
import {createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {estimateTokens,evaluateRecall} from '../corpus/recall.mjs'

function id(text){
 return createHash('sha256').update(text).digest('hex')
}

const entries=[]
const cases=[]
const topics=Array.from({length:20},(_,index)=>`topic${String(index).padStart(2,'0')}`)
const codewords=Array.from({length:20},(_,index)=>`codeword${String(index*7+11).padStart(3,'0')}`)
for(let index=0;index<120;index++){
 const body=`Noise note ${index}: markets agents memory graphs outlets ledger pulse research notebook ${index%9}.`
 entries.push({id:id(body),hash:id(body),kind:'memory-entry',at:`2026-12-01T00:${String(index%60).padStart(2,'0')}:00.000Z`,body,parents:[],prev:null,provenance:'machine',sourceRefs:['benchmark:noise']})
}
topics.forEach((topic,index)=>{
 const body=`Research fact. The codeword for ${topic} is ${codewords[index]}. This benchmark fact is deliberately concise.`
 const at=`2026-12-02T00:${String(index).padStart(2,'0')}:00.000Z`
 entries.splice(index*6+3,0,{id:id(body),hash:id(body),kind:'memory-entry',at,body,parents:[],prev:null,provenance:index%3?'machine':'human',sourceRefs:[`benchmark:${topic}`]})
 cases.push({query:`What is the codeword for ${topic}?`,expected:codewords[index],relevant:[id(body)],topic})
})

function answerFor(context,testCase){
 const pattern=new RegExp(`codeword for ${testCase.topic} is ([a-z0-9]+)`,'i')
 return context.match(pattern)?.[1]||null
}

const naiveContext=entries.map(entry=>`[entry:${entry.id}] ${entry.body}`).join('\n')
const naiveTokens=estimateTokens(naiveContext)
const budgetTokens=Math.floor(naiveTokens*0.25)
const evaluation=evaluateRecall(entries,cases,budgetTokens,answerFor)
const output={
 generatedAt:'2026-12-14T00:00:00.000Z',
 benchmark:'20 deterministic extractive QA questions over 140 synthetic memory entries',
 qualityMetric:'exact codeword answer correctness; hitRate is relevant-citation recall',
 summary:{
  questions:cases.length,
  corpusEntries:entries.length,
  naiveTokens,
  budgetTokens,
  tokenRatio:Number((budgetTokens/naiveTokens).toFixed(4)),
  quality:evaluation.quality,
  hitRate:evaluation.hitRate,
  passed:evaluation.quality===1&&evaluation.hitRate===1&&budgetTokens<=naiveTokens*0.25
 },
 queries:evaluation.results
}
writeFileSync(new URL('../docs/recall-benchmark.json',import.meta.url),JSON.stringify(output,null,2)+'\n')
console.log(`recall benchmark: ${output.summary.passed?'pass':'fail'} quality=${evaluation.quality} hitRate=${evaluation.hitRate} budget=${budgetTokens}/${naiveTokens} tokens`)
process.exit(output.summary.passed?0:1)
