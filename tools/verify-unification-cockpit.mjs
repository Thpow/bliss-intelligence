#!/usr/bin/env node
import {mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=join(dirname(fileURLToPath(import.meta.url)),'..')
const secretKeyPattern=/secret|token|password|private[-_]?key|credential/i

function optionValue(name,fallback=null){const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:fallback}
function atomicWrite(file,value){mkdirSync(dirname(file),{recursive:true});const tmp=`${file}.tmp-${process.pid}`;writeFileSync(tmp,`${JSON.stringify(value,null,2)}\n`);renameSync(tmp,file)}
async function fetchJson(baseUrl,path){
 const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),10000)
 try{
  const response=await fetch(`${baseUrl}${path}`,{signal:controller.signal,headers:{accept:'application/json','X-Meridian':'desk'}})
  const body=await response.json().catch(()=>null)
  return {ok:response.ok,status:response.status,body}
 }finally{clearTimeout(timeout)}
}
function isoAgeMinutes(value){const ms=Date.parse(value||'');return Number.isFinite(ms)?(Date.now()-ms)/60000:null}
function containsSecretKey(value){
 if(Array.isArray(value))return value.some(containsSecretKey)
 if(value&&typeof value==='object')return Object.entries(value).some(([key,child])=>(key!=='secretLikeEnvKeys'&&secretKeyPattern.test(key))||containsSecretKey(child))
 return false
}

export function evaluateUnificationCockpit({unification,stateCore,artifactMirror,geoState,shadowDataGate}){
 const errors=[]
 const warnings=[]
 const reconciliation=unification?.wwvReconciliation||{}
 const checks=reconciliation.checks||{}
 const evidence=reconciliation.evidence||{}
 if(unification?.authorityBoundary&&!/observation-only/i.test(unification.authorityBoundary))errors.push('authority boundary does not state observation-only')
 if(reconciliation.passed!==true)errors.push('WWV reconciliation is not passing')
 if(unification?.shadowRestore?.passed!==true)errors.push('shadow restore is not passing')
 if(unification?.parallelSoak?.passed!==true)errors.push('parallel soak is not passing')
 if(unification?.watcherHealth?.pass!==true)errors.push('critical watcher health is not passing')
 if(unification?.backup?.state!=='present')errors.push('latest backup evidence is missing')
 else{
  const backupAge=isoAgeMinutes(unification.backup.createdAtUtc)
  if(backupAge==null||backupAge>24*60)errors.push(`latest backup is stale or untimed: ${backupAge==null?'unknown':`${backupAge.toFixed(1)}m`}`)
 }
 if(unification?.journal?.state!=='present')errors.push('journal continuity evidence is missing')
 else{
  const journalAge=isoAgeMinutes(unification.journal.modifiedAt)
  if(journalAge==null||journalAge>24*60)errors.push(`journal evidence is stale or untimed: ${journalAge==null?'unknown':`${journalAge.toFixed(1)}m`}`)
 }
 if(!Array.isArray(evidence.spreads))errors.push('bounded reconstructed-position evidence missing')
 if(!Array.isArray(evidence.armedTheories))errors.push('bounded armed-theory evidence missing')
 if(!Array.isArray(evidence.recentOrders))errors.push('bounded order-mutation evidence missing')
 const reconstructed=(checks.positionCounts?.spreads??0)+(checks.positionCounts?.flatPositions??0)
 if(checks.positionCounts?.reconstructedTotal!==reconstructed)errors.push('position count arithmetic inconsistent')
 if((checks.orderLedger?.rowCount??0)>0&&(checks.workingOrderCounts?.positions??null)===null)errors.push('working-order count missing despite order ledger rows')
 if((checks.orderLedger?.rowCount??0)>0&&(checks.workingOrderCounts?.positions??0)>=(checks.orderLedger?.rowCount??0))errors.push('filled order ledger appears to be labeled as open/working exposure')
 const deskAge=isoAgeMinutes(stateCore?.desk?.date)
 if(deskAge==null||deskAge>10)errors.push(`state-core desk snapshot is stale or unavailable: ${deskAge==null?'unknown':`${deskAge.toFixed(1)}m`}`)
 if(typeof artifactMirror?.artifactCount!=='number'||typeof artifactMirror?.unresolvedDivergences!=='number')errors.push('artifact-mirror evidence state is not explicit')
 const geoEvidence=geoState?.desk||geoState
 if(!geoEvidence||typeof geoEvidence!=='object'||(!Array.isArray(geoEvidence.events)&&typeof geoEvidence.eventCount!=='number'))errors.push('geo/earth state evidence is not explicit')
 const gate=shadowDataGate?.data?.rungOneDataGate
 if(!shadowDataGate||!shadowDataGate.data||!gate||!['hiddenGateReady','inputCoverageSufficient','theoryCoverageSufficient','dataLayerReady'].every(key=>typeof gate[key]==='boolean'))errors.push('shadow data gate evidence is not explicit')
 for(const [name,payload] of [['unification',unification],['state-core',stateCore],['artifact-mirror',artifactMirror],['geo-state',geoState],['shadow-data-gate',shadowDataGate]]){
  if(containsSecretKey(payload))errors.push(`${name} exposes secret-like object keys`)
 }
 return {errors,warnings,checks:{openPositions:checks.positionCounts?.reconstructedTotal??null,workingOrders:checks.workingOrderCounts?.positions??null,orderLedgerRows:checks.orderLedger?.rowCount??null,armedTheories:checks.registry?.armedCount??null,deskAgeMinutes:deskAge,backupSnapshot:unification?.backup?.snapshot||null,journalFile:unification?.journal?.file||null,artifactCount:artifactMirror?.artifactCount??null,shadowDataGateState:shadowDataGate?.state??null,shadowDataLayerReady:shadowDataGate?.data?.rungOneDataGate?.dataLayerReady??null}}
}

if(import.meta.url===`file://${process.argv[1]}`){
 const baseUrl=optionValue('--base-url','http://127.0.0.1:4317')
 const outPath=optionValue('--out',join(root,'runtime','unification-cockpit-verification.json'))
 const report={format:'bliss-unification-cockpit-verification/v0',verifiedAt:new Date().toISOString(),meaning:'cockpit inspection-surface verification only; no execution authority',passed:false,errors:[],warnings:[],checks:{}}
 try{
  const [unification,stateCore,artifactMirror,geoState,shadowDataGate]=await Promise.all([
   fetchJson(baseUrl,'/unification'),fetchJson(baseUrl,'/state-core'),fetchJson(baseUrl,'/artifact-mirror'),fetchJson(baseUrl,'/geo-state'),fetchJson(baseUrl,'/sas-shadow-data-gate')
  ])
  for(const [name,result] of [['unification',unification],['state-core',stateCore],['artifact-mirror',artifactMirror],['geo-state',geoState],['shadow-data-gate',shadowDataGate]]){
   if(!result.ok)report.errors.push(`${name} endpoint unavailable: HTTP ${result.status}`)
  }
  const evaluation=evaluateUnificationCockpit({unification:unification.body,stateCore:stateCore.body,artifactMirror:artifactMirror.body,geoState:geoState.body,shadowDataGate:shadowDataGate.body})
  report.errors.push(...evaluation.errors)
  report.warnings.push(...evaluation.warnings)
  report.checks=evaluation.checks
 }catch(error){report.errors.push(error.message)}
 report.passed=report.errors.length===0
 atomicWrite(outPath,report)
 if(!report.passed){console.error(`unification cockpit verification failed: ${report.errors.join('; ')}`);process.exit(1)}
 console.log(`unification cockpit verification ok: positions=${report.checks.openPositions} orders=${report.checks.orderLedgerRows} theories=${report.checks.armedTheories}`)
}
