import {createHash} from 'node:crypto'
import {existsSync,readFileSync,statSync} from 'node:fs'
import {readEntries} from './corpus/sealed.mjs'
import {edgeDatasetFile} from './edge-lab/runner.mjs'
import {edgeDatasetQuality} from './edge-lab/data-quality.mjs'

const DATASETS=[
 {id:'kalshi-maker',label:'Kalshi maker',center:'PC4',recorderFile:'/mooney-recorder/kalshi-maker.json'},
 {id:'options-spread',label:'Options spread',center:'PC3'},
 {id:'vertical-spreads',label:'Vertical spreads',center:'PC3'},
 {id:'spy-rules',label:'SPY rules',center:'PC3'}
]

function summarizeRows(rows){
 if(!Array.isArray(rows)||!rows.length)return {rows:0,start:null,end:null}
 return {rows:rows.length,start:rows[0]?.at||null,end:rows.at(-1)?.at||null}
}

function summarizeQuality(rows){
 if(!Array.isArray(rows)||!rows.length)return null
 const qualityRows=rows.filter(row=>row?.dataQuality&&typeof row.dataQuality==='object')
 if(!qualityRows.length)return null
 const severities={}
 const flags={}
 let reportOnlyRows=0
 for(const row of qualityRows){
  const quality=row.dataQuality
  const severity=['pass','warning','high','critical'].includes(quality.severity)?quality.severity:'unknown'
  severities[severity]=(severities[severity]||0)+1
  for(const flag of quality.flags||[])flags[flag]=(flags[flag]||0)+1
  if(row.qualityPolicy==='report-only-not-filtered')reportOnlyRows++
 }
 return {rowsWithQuality:qualityRows.length,rowsWithoutQuality:rows.length-qualityRows.length,severities,flags,reportOnlyRows}
}

const datasetCache=new Map()
function datasetEvidence(file,adapterId){
 const stat=statSync(file)
 const key=`${stat.dev}:${stat.ino}:${stat.mtimeMs}:${stat.size}`
 const cached=datasetCache.get(file)
 if(cached?.key===key)return cached
 let rows=[],error=null
 try{rows=JSON.parse(readFileSync(file,'utf8'))}
 catch(err){error=err.message}
 const evidence={
  key,
  rows,
  error,
  hash:Array.isArray(rows)?createHash('sha256').update(JSON.stringify(rows)).digest('hex'):null,
  quality:summarizeQuality(rows),
  integrity:Array.isArray(rows)?edgeDatasetQuality(rows,{adapterId}):null
 }
 datasetCache.set(file,evidence)
 return evidence
}

export function edgeEvidenceSummary({dataDir='/edge-data',corpusDir='runtime/corpus',now=new Date()}={}){
 const datasets=DATASETS.map(meta=>{
  const file=edgeDatasetFile(meta,dataDir)
  const cached=existsSync(file)?datasetEvidence(file,meta.id):{rows:[],error:null,hash:null,quality:null,integrity:null}
  const rows=cached.rows
  const error=cached.error
  const summary=summarizeRows(rows)
  const endSeconds=summary.end?(now.getTime()-Date.parse(summary.end))/1000:null
  return {...meta,file:existsSync(file)?file:null,error,...summary,hash:cached.hash,quality:cached.quality,integrity:cached.integrity,ageSeconds:Number.isFinite(endSeconds)?Math.max(0,Math.round(endSeconds)):null,missing:!existsSync(file)||error!==null||!rows.length}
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
