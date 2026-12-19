#!/usr/bin/env node
import {mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {validateContract} from '../contracts/index.mjs'

const root=join(dirname(fileURLToPath(import.meta.url)),'..')
const workingStatuses=new Set(['working','paper_accepted','submitted','open','pending'])

export function reconcileWwvTruth({status,positions,registry}){
 const errors=[]
 const warnings=[]
 const contractResults={}
 for(const [name,payload] of [['WwvExecutionStatus',status],['WwvExecutionPositions',positions],['WwvTheoryRegistry',registry]]){
  const result=validateContract(name,payload)
  contractResults[name]={valid:result.valid,errors:result.errors}
  if(!result.valid)errors.push(`${name}: ${result.errors.join('; ')}`)
 }
 if(errors.length)return {passed:false,errors,warnings,contractResults,checks:{}}

 const checks={}
 const statusAutonomy=status.config?.autonomyEnabled
 checks.autonomyEnabled=statusAutonomy
 if(statusAutonomy!==false)errors.push('autonomyEnabled is not false; migration rehearsal requires autonomy off under current policy')
 if(status.state?.autonomyEnabled!==undefined&&status.state.autonomyEnabled!==statusAutonomy)errors.push(`config/state autonomy mismatch: ${statusAutonomy} != ${status.state.autonomyEnabled}`)

 checks.exitMode={status:status.config?.exitMode,positions:positions.exitMode}
 if(status.config?.exitMode!==positions.exitMode)errors.push(`exit mode mismatch: status=${status.config?.exitMode} positions=${positions.exitMode}`)

 checks.portfolioReadComplete={status:status.state?.portfolioReadComplete,positions:positions.portfolioReadComplete}
 if(status.state?.portfolioReadComplete!==positions.portfolioReadComplete)errors.push('portfolioReadComplete mismatch between status and positions')
 if(positions.portfolioReadComplete!==true)errors.push('portfolio read is incomplete; migration reconciliation is not ready')

 const spreadCount=Array.isArray(positions.spreads)?positions.spreads.length:0
 const flatCount=Array.isArray(positions.positions)?positions.positions.length:0
 checks.positionCounts={statusOpenPositions:status.state?.openPositions,spreads:spreadCount,flatPositions:flatCount,reconstructedTotal:spreadCount+flatCount}
 if(status.state?.openPositions!==spreadCount+flatCount)errors.push(`open position count mismatch: status=${status.state?.openPositions} reconstructed=${spreadCount+flatCount}`)

 const statusWorking=(status.state?.orders||[]).filter(order=>workingStatuses.has(order?.status)).length
 const positionWorking=(positions.workingOrders||[]).length
 checks.workingOrderCounts={status:statusWorking,positions:positionWorking}
 if(statusWorking!==positionWorking)errors.push(`working order count mismatch: status=${statusWorking} positions=${positionWorking}`)

 checks.blockingRows={
  positionOrderLineageIssues:(positions.positionOrderLineageIssues||[]).length,
  unmanaged:(positions.unmanaged||[]).length
 }
 if(checks.blockingRows.positionOrderLineageIssues!==0)errors.push('position/order lineage issues are present')
 if(checks.blockingRows.unmanaged!==0)errors.push('unmanaged positions are present')

 checks.registry={reportedCount:registry.count,rowCount:registry.theories.length,armedCount:registry.theories.filter(theory=>theory.state==='armed').length}
 if(registry.count!==registry.theories.length)errors.push(`registry count mismatch: count=${registry.count} rows=${registry.theories.length}`)
 const seen=new Set()
 for(const theory of registry.theories){
  const key=`${theory.theory_id}@${theory.version}`
  if(seen.has(key))errors.push(`duplicate registry theory version ${key}`)
  seen.add(key)
  if(!theory.structure||theory.structure.quantity<1)errors.push(`${theory.theory_id}: structure quantity missing/invalid`)
 }
 checks.shadowRuntime=status.shadowRuntime?{
  currentlyDegraded:status.shadowRuntime.currentlyDegraded,
  coverageLossObserved:status.shadowRuntime.coverageLossObserved,
  status:status.shadowRuntime.status
 }:null
 if(status.shadowRuntime?.coverageLossObserved===true)warnings.push('shadow runtime coverage loss observed; evidence-plane migration must account for it')
 return {passed:errors.length===0,errors,warnings,contractResults,checks}
}

function optionValue(name){
 const index=process.argv.indexOf(name)
 return index>=0?process.argv[index+1]:null
}

async function fetchJson(url){
 const controller=new AbortController()
 const timeout=setTimeout(()=>controller.abort(),5000)
 try{
  const response=await fetch(url,{signal:controller.signal,headers:{accept:'application/json'}})
  if(!response.ok)throw Error(`HTTP ${response.status}`)
  return await response.json()
 }finally{clearTimeout(timeout)}
}

function atomicWrite(file,value){
 mkdirSync(dirname(file),{recursive:true})
 const tmp=`${file}.tmp-${process.pid}`
 writeFileSync(tmp,`${JSON.stringify(value,null,2)}\n`)
 renameSync(tmp,file)
}

if(import.meta.url===`file://${process.argv[1]}`){
 const outPath=optionValue('--out')||join(root,'runtime','wwv-unification-reconciliation.json')
 const baseUrl=optionValue('--base-url')||'http://127.0.0.1:8080'
 try{
  const [status,positions,registry]=await Promise.all([
   optionValue('--status-file')?JSON.parse(readFileSync(optionValue('--status-file'),'utf8')):fetchJson(`${baseUrl}/api/ai/execution/status`),
   optionValue('--positions-file')?JSON.parse(readFileSync(optionValue('--positions-file'),'utf8')):fetchJson(`${baseUrl}/api/ai/execution/positions`),
   optionValue('--registry-file')?JSON.parse(readFileSync(optionValue('--registry-file'),'utf8')):fetchJson(`${baseUrl}/api/ai/execution/theories/registry?state=armed&limit=100`)
  ])
  const reconciliation=reconcileWwvTruth({status,positions,registry})
  const report={
   format:'wwv-unification-reconciliation/v0',
   verifiedAt:new Date().toISOString(),
   source:optionValue('--status-file')?'files':baseUrl,
   observationOnly:true,
   ...reconciliation
  }
  atomicWrite(outPath,report)
  if(!reconciliation.passed){
   console.error(`wwv unification reconciliation failed: ${reconciliation.errors.join('; ')}`)
   process.exit(1)
  }
  console.log(`wwv unification reconciliation ok: positions=${reconciliation.checks.positionCounts.reconstructedTotal} workingOrders=${reconciliation.checks.workingOrderCounts.positions} armed=${reconciliation.checks.registry.armedCount}`)
 }catch(error){
  const report={format:'wwv-unification-reconciliation/v0',verifiedAt:new Date().toISOString(),source:optionValue('--status-file')?'files':baseUrl,observationOnly:true,passed:false,errors:[`input unavailable: ${error.message}`],warnings:[],checks:{}}
  atomicWrite(outPath,report)
  console.error(report.errors[0])
  process.exit(1)
 }
}
