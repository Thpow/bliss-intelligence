import {existsSync,readFileSync} from 'node:fs'
import {readEntries} from './corpus/sealed.mjs'
import {edgeDatasetFile} from './edge-lab/runner.mjs'

const DATASETS=[
 {id:'kalshi-maker',label:'Kalshi maker',center:'PC4',recorderFile:'/mooney-recorder/kalshi-maker.json'},
 {id:'options-spread',label:'Options spread',center:'PC3'},
 {id:'spy-rules',label:'SPY rules',center:'PC3'}
]

function summarizeRows(rows){
 if(!Array.isArray(rows)||!rows.length)return {rows:0,start:null,end:null}
 return {rows:rows.length,start:rows[0]?.at||null,end:rows.at(-1)?.at||null}
}

export function edgeEvidenceSummary({dataDir='/edge-data',corpusDir='runtime/corpus',now=new Date()}={}){
 const datasets=DATASETS.map(meta=>{
  const file=edgeDatasetFile(meta,dataDir)
  let rows=[],error=null
  if(existsSync(file)){
   try{rows=JSON.parse(readFileSync(file,'utf8'))}
   catch(err){error=err.message}
  }
  const summary=summarizeRows(rows)
  const endSeconds=summary.end?(now.getTime()-Date.parse(summary.end))/1000:null
  return {...meta,file:existsSync(file)?file:null,error,...summary,ageSeconds:Number.isFinite(endSeconds)?Math.max(0,Math.round(endSeconds)):null,missing:!existsSync(file)||error!==null||!rows.length}
 })
 const entries=readEntries(corpusDir)
 const verdicts=entries.filter(entry=>(entry.sourceRefs||[]).some(ref=>String(ref).startsWith('edge-lab:'))).slice(-6).reverse().map(entry=>({
  id:entry.id,
  at:entry.at,
  body:entry.body,
  sourceRefs:entry.sourceRefs||[]
 }))
 return {datasets,verdicts,generatedAt:now.toISOString()}
}
