import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {outcomeMaturityForResult,runEdgeLab} from './harness.mjs'
import {defaultEdgeAdapters} from './strategies.mjs'
import {edgeDatasetQuality} from './data-quality.mjs'
import {readJsonFileCachedMetadata} from './json-file-cache.mjs'

const methodologyHash=createHash('sha256')
 .update(readFileSync(new URL('./strategies.mjs',import.meta.url)))
 .update(readFileSync(new URL('./harness.mjs',import.meta.url)))
 .digest('hex')
 .slice(0,12)
export const EDGE_HARNESS_VERSION=`causal-audit-v2-${methodologyHash}`
export const EDGE_QUALITY_HISTORY_LIMIT=96

export const EDGE_DATASET_META=[
 {id:'kalshi-maker',label:'Kalshi maker',recorderFile:'/mooney-recorder/kalshi-maker.json'},
 {id:'kalshi-maker-band',label:'Kalshi maker band',recorderFile:'/mooney-recorder/kalshi-maker.json'},
 {id:'kalshi-taker-band',label:'Kalshi taker band',recorderFile:'/mooney-recorder/kalshi-maker.json'},
 {id:'kalshi-taker-blind',label:'Kalshi taker blind band',recorderFile:'/mooney-recorder/kalshi-maker.json'},
 {id:'options-spread',label:'Options spread'},
 {id:'vertical-spreads',label:'Vertical spreads'},
 {id:'spy-rules',label:'SPY rules'}
]


export function edgeDatasetFile(meta,dataDir='/edge-data'){
 if(meta.id.startsWith('kalshi-')&&process.env.KALSHI_MAKER_DATA)return process.env.KALSHI_MAKER_DATA
 const primary=join(dataDir,`${meta.id}.json`)
 if(existsSync(primary)||!meta.recorderFile)return primary
 return existsSync(meta.recorderFile)?meta.recorderFile:primary
}

function readJson(file,fallback){
 try{return existsSync(file)?JSON.parse(readFileSync(file,'utf8')):fallback}catch{return fallback}
}
function writeJson(file,value){
 mkdirSync(dirname(file),{recursive:true})
 writeFileSync(file,JSON.stringify(value,null,2)+'\n')
}
function window(rows){
 return {rows:rows.length,start:rows[0]?.at||null,end:rows.at(-1)?.at||null}
}

function roundedRatio(value){
 return Number.isFinite(value)?Number(value.toFixed(6)):null
}

function qualityHistoryEntry({at,hash,rows,dataQuality}){
 const timestamps=dataQuality?.timestamps||{}
 const coverage=dataQuality?.coverage||{}
 return {
  at,
  hash,
  rows:rows.length,
  nonObjectRows:dataQuality?.nonObjectRows??0,
  invalidTimestampRows:timestamps.invalidRows??0,
  duplicateTimestampRows:timestamps.duplicateTimestampRows??0,
  outOfOrderRows:timestamps.outOfOrderRows??0,
  medianGapSeconds:timestamps.medianGapSeconds??null,
  largestGapSeconds:timestamps.largestGapSeconds??null,
  decisionInputRows:coverage.decisionInputRows??0,
  decisionInputCoverage:roundedRatio(coverage.decisionInputCoverage),
  realizedOutcomeRows:coverage.realizedOutcomeRows??0,
  realizedOutcomeEligibleRows:coverage.realizedOutcomeEligibleRows??0,
  realizedOutcomeCoverage:roundedRatio(coverage.realizedOutcomeCoverage)
 }
}

function qualitySignature(entry){
 const {at,...signature}=entry||{}
 return JSON.stringify(signature)
}

function appendQualityHistory(history,entry,limit=EDGE_QUALITY_HISTORY_LIMIT){
 const prior=(Array.isArray(history)?history:[]).filter(row=>row&&typeof row==='object')
 const latest=prior.at(-1)
 const next=latest&&qualitySignature(latest)===qualitySignature(entry)?prior:[...prior,entry]
 return next.slice(-Math.max(1,limit))
}

function qualityDelta(current,previous){
 const delta={}
 if(!current||!previous)return null
 for(const key of Object.keys(current)){
  if(key==='at'||key==='hash')continue
  const nowValue=current[key],priorValue=previous[key]
  if(!Number.isFinite(nowValue)||!Number.isFinite(priorValue))continue
  const value=nowValue-priorValue
  if(value!==0)delta[key]=Math.abs(value)<1?Number(value.toFixed(6)):value
 }
 return delta
}

function qualityExplanation(current,previous,delta){
 if(!current||!previous)return 'baseline integrity snapshot established'
 if(!delta||!Object.keys(delta).length)return 'aggregate integrity facts unchanged since the previous transition'
 const parts=[]
 const count=(key,label)=>{if(delta[key]!==undefined)parts.push(`${label} ${delta[key]>0?'increased':'decreased'} from ${previous[key]} to ${current[key]}`)}
 const coverage=(key,label)=>{if(delta[key]!==undefined&&Number.isFinite(previous[key])&&Number.isFinite(current[key]))parts.push(`${label} ${delta[key]>0?'rose':'fell'} from ${(previous[key]*100).toFixed(1)}% to ${(current[key]*100).toFixed(1)}%`)}
 count('rows','row count')
 count('invalidTimestampRows','invalid timestamp rows')
 count('duplicateTimestampRows','duplicate timestamp rows')
 count('outOfOrderRows','out-of-order rows')
 count('largestGapSeconds','largest gap seconds')
 count('decisionInputRows','decision-input rows')
 count('realizedOutcomeRows','realized-outcome rows')
 count('realizedOutcomeEligibleRows','realized-outcome eligible rows')
 coverage('decisionInputCoverage','decision-input coverage')
 coverage('realizedOutcomeCoverage','realized-outcome coverage')
 return parts.join('; ')
}

function qualityHistoryState(prior,{at,hash,rows,dataQuality}){
 const qualityHistory=appendQualityHistory(prior?.qualityHistory,qualityHistoryEntry({at,hash,rows,dataQuality}))
 const latest=qualityHistory.at(-1)||null
 const previous=qualityHistory.length>1?qualityHistory.at(-2):null
 return {
  qualityHistory,
  dataQualityTrend:{
   version:'edge-quality-history-v1',
   entries:qualityHistory.length,
   firstChangeAt:qualityHistory[0]?.at||null,
   latestChangeAt:latest?.at||null,
   observedThroughAt:at,
   previousChangeAt:previous?.at||null,
   deltaFromPrevious:qualityDelta(latest,previous),
   explanation:qualityExplanation(latest,previous,qualityDelta(latest,previous))
  }
 }
}

function manifestResultForRun(corpusDir,runId,adapterId){
 if(!runId)return null
 const manifest=readJson(join(corpusDir,'edge-lab-manifest.json'),{runs:[]})
 const run=(manifest.runs||[]).find(entry=>entry.runId===runId)
 return run?.results?.find(result=>result.adapterId===adapterId)||null
}

function persistedOutcomeMaturity(prior,corpusDir,adapterId){
 if(prior?.outcomeMaturity?.version==='edge-outcome-maturity-v1')return prior.outcomeMaturity
 return outcomeMaturityForResult(manifestResultForRun(corpusDir,prior?.runId,adapterId))
}

function completedRunState(prior){
 if(prior?.lastCompletedRun)return prior.lastCompletedRun
 if(!prior?.hash)return null
 return {
  hash:prior.hash,
  harnessVersion:prior.harnessVersion,
  lastRunAt:prior.lastRunAt,
  runId:prior.runId,
  verdict:prior.verdict,
  outOfSampleTrades:prior.outOfSampleTrades,
  ...(prior.outcomeMaturity?{outcomeMaturity:prior.outcomeMaturity}:{})
 }
}

function failedDatasetState(prior,{at,hash,rows,dataQuality,error}){
 const lastCompletedRun=completedRunState(prior)
 return {
  ...window(rows),
  observedHash:hash,
  dataQuality,
  dataQualityAt:at,
  ...qualityHistoryState(prior,{at,hash,rows,dataQuality}),
  lastError:error.message,
  lastErrorAt:at,
  ...(lastCompletedRun?{lastCompletedRun}:{})
 }
}

export function edgeRunnerState(stateFile='runtime/edge-runner.json'){
 return readJson(stateFile,{datasets:{},lastScanAt:null})
}

export function scanEdgeEvidence({dataDir='/edge-data',corpusDir='runtime/corpus',vaultDir='vault',stateFile='runtime/edge-runner.json',now=new Date(),force=false}={}){
 const state=edgeRunnerState(stateFile)
 const adapters=new Map(defaultEdgeAdapters().map(adapter=>[adapter.id,adapter]))
 const at=now.toISOString()
 const result={at,harnessVersion:EDGE_HARNESS_VERSION,ran:[],skipped:[],missing:[],errors:[]}
 for(const meta of EDGE_DATASET_META){
  const file=edgeDatasetFile(meta,dataDir)
  let rows=[]
  let hash=null
  try{
   if(!existsSync(file))throw Error('dataset file unavailable')
   const cached=readJsonFileCachedMetadata(file)
   rows=cached.value
   hash=cached.sourceHash
   if(!Array.isArray(rows)||rows.length<2)throw Error('dataset has fewer than two truthful rows')
  }catch(error){
   result.missing.push({id:meta.id,error:error.message})
   continue
  }
  const dataQuality=edgeDatasetQuality(rows,{adapterId:meta.id})
  const prior=state.datasets?.[meta.id]||{}
  if(!force&&prior.hash===hash&&prior.harnessVersion===EDGE_HARNESS_VERSION){
   const outcomeMaturity=persistedOutcomeMaturity(prior,corpusDir,meta.id)
   state.datasets[meta.id]={...prior,...window(rows),dataQuality,dataQualityAt:at,...qualityHistoryState(prior,{at,hash,rows,dataQuality}),...(outcomeMaturity?{outcomeMaturity}:{})}
   result.skipped.push({id:meta.id,hash,rows:rows.length,reason:'unchanged'})
   continue
  }
  try{
   const adapter=adapters.get(meta.id)
   const runId=`continuous-${meta.id}-${at.replace(/[:.]/g,'-')}`
   const edge=runEdgeLab({strategies:[adapter],datasets:{[meta.id]:rows},datasetHashes:{[meta.id]:hash},corpusDir,vaultDir,at,runId,trainFraction:.7})
   const verdict=edge.results[0]
   const outcomeMaturity=outcomeMaturityForResult(verdict)
   state.datasets[meta.id]={hash,harnessVersion:EDGE_HARNESS_VERSION,...window(rows),dataQuality,dataQualityAt:at,...qualityHistoryState(prior,{at,hash,rows,dataQuality}),...(outcomeMaturity?{outcomeMaturity}:{}),lastRunAt:at,runId,verdict:verdict.verdict,outOfSampleTrades:verdict.outOfSampleMetrics.trades}
   result.ran.push({id:meta.id,hash,rows:rows.length,verdict:verdict.verdict,outOfSampleTrades:verdict.outOfSampleMetrics.trades,runId})
  }catch(error){
   state.datasets[meta.id]=failedDatasetState(prior,{at,hash,rows,dataQuality,error})
   result.errors.push({id:meta.id,error:error.message})
  }
 }
 state.lastScanAt=at
 writeJson(stateFile,state)
 result.state={datasets:state.datasets,lastScanAt:state.lastScanAt}
 return result
}
