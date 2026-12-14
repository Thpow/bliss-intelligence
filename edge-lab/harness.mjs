import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {appendEntry,readEntries} from '../corpus/sealed.mjs'
import {updateLivingNoteFile} from '../corpus/living.mjs'
import {validateMetrics,walkForwardSplit} from './strategies.mjs'

function round(value,places=6){
 return Number(Number(value).toFixed(places))
}

function roundNullable(value){
 return value===null?null:round(value)
}

function windowOf(rows){
 return {start:rows[0]?.at||'unknown',end:rows.at(-1)?.at||'unknown'}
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
 const newEntries=[]
 for(const adapter of strategies){
  if(!adapter||typeof adapter.id!=='string'||typeof adapter.evaluate!=='function')throw Error('strategy adapter requires id and evaluate(rows)')
  const data=datasets?.[adapter.id]
  if(!Array.isArray(data))throw Error(`missing dataset for ${adapter.id}`)
  const split=walkForwardSplit(data,{trainFraction})
  const trainMetrics=validateMetrics(adapter.evaluate(split.train))
  const oosMetrics=validateMetrics(adapter.evaluate([...split.train,...split.outOfSample],{tradesFrom:split.train.length}))
  const window=windowOf([...split.train,...split.outOfSample])
  const accepted=oosMetrics.trades>0&&oosMetrics.netPnl>0
  const result={
   adapterId:adapter.id,
   genome:adapter.genome||{},
   hypothesis:adapter.hypothesis||`${adapter.id} has a testable positive edge`,
   dataWindow:{...window,rows:data.length,trainRows:split.train.length,outOfSampleRows:split.outOfSample.length},
   trainMetrics:{...trainMetrics,netPnl:round(trainMetrics.netPnl),expectancy:round(trainMetrics.expectancy),winRate:round(trainMetrics.winRate),maxDrawdown:round(trainMetrics.maxDrawdown),profitFactor:roundNullable(trainMetrics.profitFactor)},
   outOfSampleMetrics:{...oosMetrics,netPnl:round(oosMetrics.netPnl),expectancy:round(oosMetrics.expectancy),winRate:round(oosMetrics.winRate),maxDrawdown:round(oosMetrics.maxDrawdown),profitFactor:roundNullable(oosMetrics.profitFactor)},
   verdict:accepted?'research-accepted':'rejected'
  }
  const context=[adapter.coachProposalId,adapter.coachSetup].filter(Boolean).join(' ')
  const contextText=context?` ${context}`:''
  const hypothesis=result.hypothesis.replace(/\s+/g,' ')
  const body=`Edge lab verdict: ${result.verdict}; adapter ${adapter.id}${contextText}; OOS trades ${oosMetrics.trades}, net ${round(oosMetrics.netPnl)}, expectancy ${round(oosMetrics.expectancy)}, drawdown ${round(oosMetrics.maxDrawdown)}; window ${window.start}..${window.end}; hypothesis ${hypothesis}`
  const sourceRefs=[`edge-lab:${runId}`,`edge-lab-adapter:${adapter.id}`]
  if(adapter.coachProposalId)sourceRefs.push(`coach-proposal:${adapter.coachProposalId}`)
  const entry=appendEntry(corpusDir,{
   at,
   body,
   provenance:'machine',
   sourceRefs
  })
  newEntries.push(entry)
  rows.push({...result,entryId:entry.id})
 }
 const allEntries=[...readEntries(corpusDir)]
 const file=join(vaultDir,noteFileName(runId))
 writeEdgeLabVerdictNote({file,runId,entries:allEntries})
 return {runId,at,results:rows,noteFile:file,entries:newEntries.map(entry=>entry.id)}
}
