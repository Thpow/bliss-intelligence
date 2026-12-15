import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {appendEntries,readEntries} from '../corpus/sealed.mjs'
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

export function writeEdgeLabVerdictNote({file,runId,entries}){
 mkdirSync(dirname(file),{recursive:true})
 const generated=`<!-- bliss:generated source="edge-lab:${runId}" limit="20" preview="full" -->\n<!-- /bliss:generated -->`
 if(!existsSync(file))writeFileSync(file,`# Edge lab verdict — ${runId}\n\n${generated}\n`)
 else{
  const current=readFileSync(file,'utf8')
  if(!current.includes('bliss:generated'))writeFileSync(file,`${current.trimEnd()}\n\n${generated}\n`)
 }
 return updateLivingNoteFile(file,entries)
}

export function runEdgeLab({strategies,datasets,corpusDir='runtime/corpus',vaultDir='vault',at=new Date().toISOString(),trainFraction=.7,runId=`${at.replace(/[:.]/g,'-')}`}={}){
 if(!Array.isArray(strategies)||!strategies.length)throw Error('edge lab requires at least one strategy adapter')
 const rows=[]
 const pendingEntries=[]
 for(const adapter of strategies){
  if(!adapter||typeof adapter.id!=='string'||typeof adapter.evaluate!=='function')throw Error('strategy adapter requires id and evaluate(rows)')
  const data=datasets?.[adapter.id]
  if(!Array.isArray(data))throw Error(`missing dataset for ${adapter.id}`)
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
  const sourceRefs=[`edge-lab:${runId}`,`edge-lab-adapter:${adapter.id}`]
  if(adapter.coachProposalId)sourceRefs.push(`coach-proposal:${adapter.coachProposalId}`)
  pendingEntries.push({
   at,
   body,
   provenance:'machine',
   sourceRefs
  })
  rows.push(result)
 }
 const appendedEntries=appendEntries(corpusDir,pendingEntries)
 const results=rows.map((row,index)=>({...row,entryId:appendedEntries[index].id}))
 const allEntries=[...readEntries(corpusDir)]
 const file=join(vaultDir,noteFileName(runId))
 writeEdgeLabVerdictNote({file,runId,entries:allEntries})
 return {runId,at,results,noteFile:file,entries:appendedEntries.map(entry=>entry.id)}
}
