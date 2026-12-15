import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {appendEntries,canonical,readEntries} from '../corpus/sealed.mjs'
import {updateLivingNoteFile} from '../corpus/living.mjs'
import {EDGE_STRESS_SCENARIOS,validateMetrics,walkForwardSplit} from './strategies.mjs'

function round(value,places=6){
 return Number(Number(value).toFixed(places))
}

function roundNullable(value){
 return value===null?null:round(value)
}

function windowOf(rows){
 return {start:rows[0]?.at||'unknown',end:rows.at(-1)?.at||'unknown'}
}

function segmentWindow(rows){
 return {...windowOf(rows),rows:rows.length}
}

function roundMetrics(metrics){
 return {...metrics,netPnl:round(metrics.netPnl),expectancy:round(metrics.expectancy),winRate:round(metrics.winRate),maxDrawdown:round(metrics.maxDrawdown),profitFactor:roundNullable(metrics.profitFactor)}
}

function stressInput(rows,scenario){
 const stride=Math.max(1,Number(scenario.rowStride)||1)
 return stride===1?rows:rows.filter((_,index)=>index%stride===0)
}

function evaluateStress(adapter,outOfSample,scenarios=EDGE_STRESS_SCENARIOS){
 return scenarios.map(scenario=>{
  const metrics=validateMetrics(adapter.evaluate(stressInput(outOfSample,scenario),{stress:scenario.options||{}}))
  return {id:scenario.id,description:scenario.description,metrics:roundMetrics(metrics),ruined:metrics.netPnl<0}
 })
}

function noteFileName(runId){
 return `Edge lab ${String(runId).replace(/[^0-9A-Za-z._-]+/g,'-')}.md`
}

function fingerprint(value){
 return createHash('sha256').update(canonical(value)).digest('hex')
}

function manifestFile(corpusDir){
 return join(corpusDir,'edge-lab-manifest.json')
}

function readRunManifest(corpusDir){
 const file=manifestFile(corpusDir)
 if(!existsSync(file))return {version:1,runs:[]}
 const parsed=JSON.parse(readFileSync(file,'utf8'))
 if(!parsed||!Array.isArray(parsed.runs))throw Error('edge lab manifest is malformed')
 return {version:1,runs:parsed.runs}
}

function writeJsonAtomic(file,value){
 mkdirSync(dirname(file),{recursive:true})
 const tmp=`${file}.tmp-${process.pid}-${Date.now()}`
 writeFileSync(tmp,`${JSON.stringify(value,null,2)}\n`)
 renameSync(tmp,file)
}

function upsertRunManifest(corpusDir,record){
 const manifest=readRunManifest(corpusDir)
 const index=manifest.runs.findIndex(run=>run.runId===record.runId&&run.inputFingerprint===record.inputFingerprint)
 const prior=index>=0?manifest.runs[index]:null
 const next={...record,createdAt:prior?.createdAt||record.createdAt}
 if(index>=0)manifest.runs[index]=next
 else manifest.runs.push(next)
 writeJsonAtomic(manifestFile(corpusDir),manifest)
 return next
}

function rowsForFingerprint(rows){
 const times=rows.map(row=>Date.parse(row?.at))
 if(times.some(time=>!Number.isFinite(time))||new Set(times).size!==times.length)return rows
 return rows.map((row,index)=>({row,index})).sort((left,right)=>times[left.index]-times[right.index]).map(item=>item.row)
}

function inputFingerprintFor(adapterInputs,trainFraction){
 return fingerprint({
  harness:'edge-lab-v1',
  trainFraction,
  stressScenarios:EDGE_STRESS_SCENARIOS,
  adapters:adapterInputs.map(({adapter,data})=>({
   id:adapter.id,
   genome:adapter.genome||{},
   hypothesis:adapter.hypothesis||`${adapter.id} has a testable positive edge`,
   coachProposalId:adapter.coachProposalId||null,
   coachSetup:adapter.coachSetup||null,
   evaluate:String(adapter.evaluate),
   incumbent:adapter.incumbent?{id:adapter.incumbent.id||null,genome:adapter.incumbent.genome||{},hypothesis:adapter.incumbent.hypothesis||null,evaluate:String(adapter.incumbent.evaluate)}:null,
   rows:rowsForFingerprint(data)
  }))
 })
}

function sameSourceRefs(left,right){
 return left.length===right.length&&left.every(ref=>right.includes(ref))
}

function entryMatchesInput(entry,input){
 return entry.body===input.body&&entry.provenance===input.provenance&&sameSourceRefs(entry.sourceRefs,input.sourceRefs)
}

function dedupeRunEntries(entries,runId){
 const source=`edge-lab:${runId}`
 const seen=new Set()
 return entries.filter(entry=>{
  if(!entry.sourceRefs.includes(source))return true
  const inputRef=entry.sourceRefs.find(ref=>ref.startsWith('edge-lab-input:'))||''
  const key=`${inputRef}\0${entry.body}`
  if(seen.has(key))return false
  seen.add(key)
  return true
 })
}

function escapeRegExp(text){
 return String(text).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
}

export function writeEdgeLabVerdictNote({file,runId,entries,inputFingerprint}){
 mkdirSync(dirname(file),{recursive:true})
 const query=inputFingerprint?` query="${inputFingerprint}"`:''
 const generated=`<!-- bliss:generated source="edge-lab:${runId}"${query} limit="20" preview="full" -->\n<!-- /bliss:generated -->`
 if(!existsSync(file))writeFileSync(file,`# Edge lab verdict — ${runId}\n\n${generated}\n`)
 else{
  let current=readFileSync(file,'utf8')
  if(inputFingerprint){
   const scopePattern=new RegExp(`(source="edge-lab:${escapeRegExp(runId)}")(?:\\s+query="[^"]*")?`)
   const rescoped=current.replace(scopePattern,`$1 query="${inputFingerprint}"`)
   if(rescoped!==current){
    writeFileSync(file,rescoped)
    current=rescoped
   }
  }
  if(!current.includes('bliss:generated'))writeFileSync(file,`${current.trimEnd()}\n\n${generated}\n`)
 }
 return updateLivingNoteFile(file,dedupeRunEntries(entries,runId))
}

export function runEdgeLab({strategies,datasets,corpusDir='runtime/corpus',vaultDir='vault',at=new Date().toISOString(),trainFraction=.7,runId=`${at.replace(/[:.]/g,'-')}`}={}){
 if(!Array.isArray(strategies)||!strategies.length)throw Error('edge lab requires at least one strategy adapter')
 const adapterInputs=strategies.map(adapter=>{
  if(!adapter||typeof adapter.id!=='string'||typeof adapter.evaluate!=='function')throw Error('strategy adapter requires id and evaluate(rows)')
  const data=datasets?.[adapter.id]
  if(!Array.isArray(data))throw Error(`missing dataset for ${adapter.id}`)
  return {adapter,data}
 })
 const inputFingerprint=inputFingerprintFor(adapterInputs,trainFraction)
 const file=join(vaultDir,noteFileName(runId))
 const prior=readRunManifest(corpusDir).runs.find(run=>run.runId===runId&&run.inputFingerprint===inputFingerprint)
 if(prior?.entryIds?.length&&Array.isArray(prior.results)&&prior.results.length===adapterInputs.length){
  const allEntries=readEntries(corpusDir)
  const byId=new Map(allEntries.map(entry=>[entry.id,entry]))
  if(prior.entryIds.every(id=>byId.has(id))){
   const noteExisted=existsSync(file)
   writeEdgeLabVerdictNote({file,runId,entries:allEntries,inputFingerprint})
   upsertRunManifest(corpusDir,{...prior,status:'completed',noteFile:file,updatedAt:at})
   return {runId,at:prior.at||at,results:prior.results,noteFile:file,entries:prior.entryIds,inputFingerprint,deduplicated:true,recoveredNote:!noteExisted||prior.status!=='completed'}
  }
 }
 upsertRunManifest(corpusDir,{version:1,runId,inputFingerprint,status:'pending',createdAt:at,updatedAt:at,noteFile:file,entryIds:[],results:[]})
 const rows=[]
 const pendingEntries=[]
 for(const {adapter,data} of adapterInputs){
  const split=walkForwardSplit(data,{trainFraction})
  const trainMetrics=validateMetrics(adapter.evaluate(split.train))
  const oosMetrics=validateMetrics(adapter.evaluate([...split.train,...split.outOfSample],{tradesFrom:split.train.length}))
  const stressMetrics=evaluateStress(adapter,split.outOfSample)
  const incumbentRawMetrics=adapter.incumbent?validateMetrics(adapter.incumbent.evaluate([...split.train,...split.outOfSample],{tradesFrom:split.train.length})):null
  const incumbentMetrics=incumbentRawMetrics?roundMetrics(incumbentRawMetrics):null
  const beatsIncumbent=!incumbentRawMetrics||oosMetrics.netPnl-incumbentRawMetrics.netPnl>1e-9
  const window=windowOf([...split.train,...split.outOfSample])
  const trainWindow=segmentWindow(split.train)
  const outOfSampleWindow=segmentWindow(split.outOfSample)
  const accepted=oosMetrics.trades>0&&oosMetrics.netPnl>0&&beatsIncumbent&&stressMetrics.every(stress=>!stress.ruined)
  const result={
   adapterId:adapter.id,
   genome:adapter.genome||{},
   hypothesis:adapter.hypothesis||`${adapter.id} has a testable positive edge`,
   dataWindow:{...window,rows:data.length,trainRows:split.train.length,outOfSampleRows:split.outOfSample.length,train:trainWindow,outOfSample:outOfSampleWindow},
   trainMetrics:roundMetrics(trainMetrics),
   outOfSampleMetrics:roundMetrics(oosMetrics),
   stressMetrics,
   incumbentMetrics,
   beatsIncumbent,
   verdict:accepted?'research-accepted':'rejected'
  }
  const context=[adapter.coachProposalId,adapter.coachSetup].filter(Boolean).join(' ')
  const contextText=context?` ${context}`:''
  const hypothesis=result.hypothesis.replace(/\s+/g,' ')
  const stressText=stressMetrics.map(stress=>`${stress.id} net ${round(stress.metrics.netPnl)}${stress.ruined?' ruined':' survived'}`).join(', ')
  const incumbentText=incumbentMetrics?`; incumbent net ${round(incumbentMetrics.netPnl)}; beats incumbent ${beatsIncumbent}`:''
  const body=`Edge lab verdict: ${result.verdict}; adapter ${adapter.id}${contextText}; train window ${trainWindow.start}..${trainWindow.end} (${trainWindow.rows} rows); final OOS holdout window ${outOfSampleWindow.start}..${outOfSampleWindow.end} (${outOfSampleWindow.rows} rows); OOS trades ${oosMetrics.trades}, net ${round(oosMetrics.netPnl)}, expectancy ${round(oosMetrics.expectancy)}, drawdown ${round(oosMetrics.maxDrawdown)}; stress ${stressText}${incumbentText}; window ${window.start}..${window.end}; hypothesis ${hypothesis}`
  const sourceRefs=[`edge-lab:${runId}`,`edge-lab-input:${inputFingerprint}`,`edge-lab-adapter:${adapter.id}`]
  if(adapter.coachProposalId)sourceRefs.push(`coach-proposal:${adapter.coachProposalId}`)
  pendingEntries.push({
   at,
   body,
   provenance:'machine',
   sourceRefs
  })
  rows.push(result)
 }
 const existingEntries=readEntries(corpusDir)
 const usedEntries=new Set()
 const reusableEntries=pendingEntries.map(input=>{
  const match=existingEntries.find(entry=>!usedEntries.has(entry.id)&&entryMatchesInput(entry,input))
  if(match)usedEntries.add(match.id)
  return match||null
 })
 const missingInputs=pendingEntries.filter((_,index)=>!reusableEntries[index])
 const appendedEntries=appendEntries(corpusDir,missingInputs)
 let appendedIndex=0
 const verdictEntries=pendingEntries.map((_,index)=>reusableEntries[index]||appendedEntries[appendedIndex++])
 const results=rows.map((row,index)=>({...row,entryId:verdictEntries[index].id}))
 const entryIds=verdictEntries.map(entry=>entry.id)
 upsertRunManifest(corpusDir,{version:1,runId,inputFingerprint,status:'entries-appended',createdAt:at,updatedAt:at,noteFile:file,entryIds,results,at})
 const allEntries=[...readEntries(corpusDir)]
 writeEdgeLabVerdictNote({file,runId,entries:allEntries,inputFingerprint})
 upsertRunManifest(corpusDir,{version:1,runId,inputFingerprint,status:'completed',createdAt:at,updatedAt:at,noteFile:file,entryIds,results,at})
 return {runId,at,results,noteFile:file,entries:entryIds,inputFingerprint,deduplicated:appendedEntries.length===0,recoveredNote:false}
}
