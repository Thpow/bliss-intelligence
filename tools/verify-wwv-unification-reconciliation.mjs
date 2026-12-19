#!/usr/bin/env node
import {mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {validateContract} from '../contracts/index.mjs'

const root=join(dirname(fileURLToPath(import.meta.url)),'..')
const workingStatuses=new Set(['working','paper_accepted','submitted','open','pending'])

function sanitizedTruthEvidence({positions,registry,orders}){
 const spreadRows=(positions.spreads||[]).slice(0,20).map(row=>({
  groupId:row.groupId,theoryId:row.theoryId||null,symbol:row.symbol,optionType:row.optionType,expiration:row.expiration,longStrike:row.longStrike,shortStrike:row.shortStrike,units:row.units,costBasisPerUnit:row.costBasisPerUnit,valuePerUnit:row.valuePerUnit,pnlPct:row.pnlPct,dte:row.dte
 }))
 const theoryRows=(registry.theories||[]).slice(0,30).map(row=>({
  theoryId:row.theory_id,version:row.version,state:row.state,underlying:row.underlying,direction:row.direction,confidence:row.confidence,updatedAt:row.updated_at||row.updatedAt||null
 }))
 const orderRows=(orders.orders||[]).slice(0,20).map(row=>({
  id:row.id,theoryId:row.theoryId||null,underlying:row.underlying,optionType:row.optionType,strategy:row.strategy,quantity:row.quantity,status:row.status,mode:row.mode,limitPrice:row.limitPrice??null,estimatedPremiumUsd:row.estimatedPremiumUsd??null,processedPremiumUsd:row.processedPremiumUsd??null
 }))
 return {spreads:spreadRows,armedTheories:theoryRows,recentOrders:orderRows}
}

export function reconcileWwvTruth({status,positions,registry,orders,now=null}){
 const errors=[]
 const warnings=[]
 const contractResults={}
 for(const [name,payload] of [['WwvExecutionStatus',status],['WwvExecutionPositions',positions],['WwvTheoryRegistry',registry],['WwvExecutionOrders',orders]]){
  const result=validateContract(name,payload)
  contractResults[name]={valid:result.valid,errors:result.errors}
  if(!result.valid)errors.push(`${name}: ${result.errors.join('; ')}`)
 }
 if(errors.length)return {passed:false,errors,warnings,contractResults,checks:{}}

 const checks={}
 const referenceMs=now?Date.parse(now):Date.now()
 const statusUpdatedMs=Date.parse(status.state?.updatedAt||'')
 if(!Number.isFinite(statusUpdatedMs))errors.push('status updatedAt is missing or malformed')
 else{
  checks.statusFreshnessSeconds=Math.max(0,Math.round((referenceMs-statusUpdatedMs)/1000))
  if(checks.statusFreshnessSeconds>600)errors.push(`status snapshot is stale: ${checks.statusFreshnessSeconds}s old`)
 }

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
 const ledgerRows=orders.orders||[]
 const ledgerWorking=ledgerRows.filter(order=>workingStatuses.has(order?.status)).length
 checks.workingOrderCounts={status:statusWorking,positions:positionWorking,ledger:ledgerWorking}
 if(statusWorking!==positionWorking)errors.push(`working order count mismatch: status=${statusWorking} positions=${positionWorking}`)
 if(ledgerWorking!==positionWorking)errors.push(`working order count mismatch: ledger=${ledgerWorking} positions=${positionWorking}`)
 checks.orderLedger={reportedCount:orders.count,rowCount:ledgerRows.length}
 if(orders.count!==ledgerRows.length)errors.push(`order ledger count mismatch: count=${orders.count} rows=${ledgerRows.length}`)
 const orderIds=new Set()
 for(const order of ledgerRows){
  if(orderIds.has(order.id))errors.push(`duplicate order id ${order.id}`)
  orderIds.add(order.id)
 }

 checks.blockingRows={
  positionOrderLineageIssues:(positions.positionOrderLineageIssues||[]).length,
  unmanaged:(positions.unmanaged||[]).length
 }
 if(checks.blockingRows.positionOrderLineageIssues!==0)errors.push('position/order lineage issues are present')
 if(checks.blockingRows.unmanaged!==0)errors.push('unmanaged positions are present')

 const spreadIds=new Set()
 for(const spread of positions.spreads||[]){
  if(spreadIds.has(spread.groupId))errors.push(`duplicate reconstructed spread groupId ${spread.groupId}`)
  spreadIds.add(spread.groupId)
  if(spread.longStrike===spread.shortStrike)errors.push(`${spread.symbol||'unknown'} spread has torn/zero-width strikes ${spread.longStrike}/${spread.shortStrike}`)
 }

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
 const evidence=sanitizedTruthEvidence({positions,registry,orders})
 return {passed:errors.length===0,errors,warnings,contractResults,checks,evidence}
}

function optionValue(name){
 const index=process.argv.indexOf(name)
 return index>=0?process.argv[index+1]:null
}

function loadEnvFile(file){
 try{
  const text=readFileSync(file,'utf8')
  for(const line of text.split(/\r?\n/)){
   const match=line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
   if(!match)continue
   const [,key,raw]=match
   if(process.env[key]!==undefined)continue
   let value=raw.trim()
   if((value.startsWith('\"')&&value.endsWith('\"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1)
   process.env[key]=value
  }
 }catch{}
}

async function loginCookie(baseUrl){
 loadEnvFile('/home/ubuntu/repos/sas-geo-intelligence/.env')
 loadEnvFile(`${process.env.HOME}/.desk/secrets.env`)
 const email=process.env.WWV_EMAIL||process.env.WWV_ADMIN_EMAIL
 const password=process.env.WWV_PASSWORD||process.env.WWV_ADMIN_PASSWORD
 if(!email||!password)throw Error('WWV auth env unavailable')
 const controller=new AbortController()
 const timeout=setTimeout(()=>controller.abort(),15000)
 try{
  const response=await fetch(`${baseUrl}/api/ba/sign-in/email`,{signal:controller.signal,method:'POST',headers:{accept:'application/json','content-type':'application/json',origin:baseUrl},body:JSON.stringify({email,password})})
  if(!response.ok)throw Error(`sign-in HTTP ${response.status}`)
  const cookies=typeof response.headers.getSetCookie==='function'?response.headers.getSetCookie():(response.headers.get('set-cookie')?[response.headers.get('set-cookie')]:[])
  const cookie=cookies.map(row=>String(row).split(';')[0]).filter(Boolean).join('; ')
  if(!cookie)throw Error('sign-in did not return a session cookie')
  return cookie
 }finally{clearTimeout(timeout)}
}

async function fetchJson(url,{cookie,baseUrl}={}){
 const controller=new AbortController()
 const timeout=setTimeout(()=>controller.abort(),15000)
 try{
  const headers={accept:'application/json'}
  if(cookie)headers.cookie=cookie
  if(baseUrl)headers.origin=baseUrl
  const response=await fetch(url,{signal:controller.signal,headers})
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
  const needsHttp=!optionValue('--status-file')||!optionValue('--positions-file')||!optionValue('--registry-file')||!optionValue('--orders-file')
  const cookie=needsHttp?await loginCookie(baseUrl):null
  const auth={cookie,baseUrl}
  const status=optionValue('--status-file')?JSON.parse(readFileSync(optionValue('--status-file'),'utf8')):await fetchJson(`${baseUrl}/api/ai/execution/status`,auth)
  const positions=optionValue('--positions-file')?JSON.parse(readFileSync(optionValue('--positions-file'),'utf8')):await fetchJson(`${baseUrl}/api/ai/execution/positions`,auth)
  const registry=optionValue('--registry-file')?JSON.parse(readFileSync(optionValue('--registry-file'),'utf8')):await fetchJson(`${baseUrl}/api/ai/execution/theories/registry?state=armed&limit=100`,auth)
  const orders=optionValue('--orders-file')?JSON.parse(readFileSync(optionValue('--orders-file'),'utf8')):await fetchJson(`${baseUrl}/api/ai/execution/orders`,auth)
  const reconciliation=reconcileWwvTruth({status,positions,registry,orders})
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
  console.log(`wwv unification reconciliation ok: positions=${reconciliation.checks.positionCounts.reconstructedTotal} workingOrders=${reconciliation.checks.workingOrderCounts.positions} ledger=${reconciliation.checks.orderLedger.rowCount} armed=${reconciliation.checks.registry.armedCount}`)
 }catch(error){
  const report={format:'wwv-unification-reconciliation/v0',verifiedAt:new Date().toISOString(),source:optionValue('--status-file')?'files':baseUrl,observationOnly:true,passed:false,errors:[`input unavailable: ${error.message}`],warnings:[],checks:{}}
  atomicWrite(outPath,report)
  console.error(report.errors[0])
  process.exit(1)
 }
}
