#!/usr/bin/env node
import {writeFileSync,mkdirSync} from 'node:fs'

const secretKeyPattern=/secret|token|password|private[-_]?key|credential/i
function containsSecretKey(value){
 if(Array.isArray(value))return value.some(containsSecretKey)
 if(value&&typeof value==='object')return Object.entries(value).some(([key,child])=>!['secretLikeEnvKeys','privateKeyTransferred'].includes(key)&&secretKeyPattern.test(key)||containsSecretKey(child))
 return false
}
function ageMinutes(iso,now){
 const ms=Date.parse(iso||'')
 if(!Number.isFinite(ms))return null
 return Math.max(0,(now-ms)/60000)
}
export function evaluateUnifiedDashboard(payload,{now=Date.now()}={}){
 const errors=[]
 const checks={}
 if(payload?.format!=='bliss-unified-dashboard/v0')errors.push('unexpected dashboard format')
 const features=payload?.inventory?.features||[]
 const gates=payload?.inventory?.acceptanceGates||[]
 checks.features=features.length
 checks.gates=gates.length
 if(features.length<10)errors.push('no-compromise feature inventory is missing or too small')
 if(gates.length<4)errors.push('acceptance gates are missing or too small')
 const execution=features.find(feature=>feature.id==='execution-actions')
 if(execution?.state!=='blocked')errors.push('execution actions are not explicitly blocked pre-cutover')
 const reconciliation=payload?.unification?.wwvReconciliation||{}
 checks.reconciliationPassed=reconciliation.passed===true
 if(reconciliation.passed!==true)errors.push('WWV reconciliation is not passing')
 const evidence=payload?.evidence||{}
 const manifestAge=ageMinutes(evidence.manifest?.generatedAtUtc,now)
 checks.manifestAgeMinutes=manifestAge==null?null:Number(manifestAge.toFixed(2))
 if(manifestAge==null||manifestAge>10)errors.push(`dashboard evidence manifest is stale or missing: ${manifestAge==null?'unknown':`${manifestAge.toFixed(1)}m`}`)
 checks.triggerRows=(evidence.triggerDistanceMap?.rows||[]).length
 checks.readinessRows=(evidence.armedTheoryReadiness?.rows||[]).length
 checks.quantExperiments=(evidence.quantEdgeStatus?.experiments||[]).length
 checks.marketQuotes=(evidence.marketIntelligence?.quotes||[]).length
 checks.geoProjectedEntities=evidence.geoEntities?.projectedEntities||0
 checks.portfolioTrips=(payload?.portfolio?.recentTrips||[]).length
 checks.expectancyVerdicts=(payload?.portfolio?.expectancy?.verdicts||[]).length
 if(!checks.triggerRows)errors.push('trigger-distance rows are missing')
 if(!checks.readinessRows)errors.push('armed-theory readiness rows are missing')
 if(!checks.quantExperiments)errors.push('quant edge experiment rows are missing')
 if(!checks.marketQuotes)errors.push('market intelligence quote rows are missing')
 if(!checks.geoProjectedEntities)errors.push('geospatial entity projection rows are missing')
 if(!checks.portfolioTrips)errors.push('portfolio attribution round-trip rows are missing')
 if(!checks.expectancyVerdicts)errors.push('strategy expectancy verdict rows are missing')
 if(!/Monday conditional priority/.test(evidence.opportunityBoard||''))errors.push('opportunity board content is missing or malformed')
 if(!/T-2026-/.test(evidence.sizingSummary||''))errors.push('sizing summary content is missing or malformed')
 const local=payload?.localContinuity||{}
 checks.localMonitorState=local.monitorState?.healthy===true?'healthy':local.monitorState?.healthy===false?'unhealthy':'unknown'
 checks.latestLocalSnapshot=local.latestSync?.snapshot||null
 if(!local.monitorState||typeof local.monitorState!=='object'||typeof local.monitorState.healthy!=='boolean')errors.push('local backup monitor state is not explicit')
 if(!['present','missing','unavailable'].includes(local.latestSync?.state))errors.push('latest local backup sync state is not explicit')
 if(containsSecretKey(payload))errors.push('secret-like object keys present in unified dashboard payload')
 return {passed:errors.length===0,errors,checks,verifiedAt:new Date(now).toISOString()}
}
async function fetchJson(url){
 const response=await fetch(url,{headers:{'X-Meridian':'desk'},signal:AbortSignal.timeout(10000)})
 if(!response.ok)throw Error(`dashboard fetch failed ${response.status}`)
 return response.json()
}
async function proxyBoundaryChecks(baseUrl){
 const errors=[]
 const health=await fetch(`${baseUrl}/api/health`,{signal:AbortSignal.timeout(10000)})
 if(health.status!==200)errors.push(`embedded WWV health proxy returned ${health.status}`)
 const mutation=await fetch(`${baseUrl}/api/ai/execution/status`,{method:'POST',signal:AbortSignal.timeout(10000)})
 if(mutation.status!==405)errors.push(`embedded WWV POST boundary returned ${mutation.status}, expected 405`)
 const forbidden=await fetch(`${baseUrl}/api/ai/execution/enter`,{signal:AbortSignal.timeout(10000)})
 if(forbidden.status!==403)errors.push(`embedded WWV mutation endpoint returned ${forbidden.status}, expected 403`)
 const asset=await fetch(`${baseUrl}/wwv/wasm/wwv-web.js`,{method:'HEAD',signal:AbortSignal.timeout(10000)})
 if(asset.status!==200)errors.push(`embedded WWV wasm asset returned ${asset.status}`)
 return {passed:errors.length===0,errors,checks:{wwvHealthStatus:health.status,wwvPostStatus:mutation.status,wwvMutationGetStatus:forbidden.status,wwvWasmStatus:asset.status}}
}
if(import.meta.url===`file://${process.argv[1]}`){
 const baseUrl=process.argv[2]||'http://127.0.0.1:4317'
 const out=process.argv[3]||'runtime/unification-dashboard-verification.json'
 try{
  const payload=await fetchJson(`${baseUrl.replace(/\/$/,'')}/unification-dashboard`)
  const result=evaluateUnifiedDashboard(payload)
  const proxy=await proxyBoundaryChecks(baseUrl.replace(/\/$/,''))
  result.errors.push(...proxy.errors)
  result.checks.embeddedWwv=proxy.checks
  result.passed=result.errors.length===0
  mkdirSync('runtime',{recursive:true})
  writeFileSync(out,JSON.stringify(result,null,2)+'\n')
  console.log(JSON.stringify(result,null,2))
  if(!result.passed)process.exit(1)
 }catch(error){
  const result={passed:false,errors:[error.message],checks:{},verifiedAt:new Date().toISOString()}
  mkdirSync('runtime',{recursive:true})
  writeFileSync(out,JSON.stringify(result,null,2)+'\n')
  console.log(JSON.stringify(result,null,2))
  process.exit(1)
 }
}
