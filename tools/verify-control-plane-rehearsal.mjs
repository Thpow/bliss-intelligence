#!/usr/bin/env node
import {existsSync,readFileSync} from 'node:fs'
import {validateContract} from '../contracts/index.mjs'

const forbiddenMutationPattern=/order|broker|position|enter|exit|cancel|autonomy|credential|secret|token|password/i
const allowedSystems=new Set(['wwv-observability','bliss-cockpit','backup-service'])
const terminalStates=new Set(['succeeded','failed','rejected','rolled-back'])
const executionStates=new Set(['executing','succeeded','failed','rolled-back'])
const secretKeyPattern=/secret|token|password|private[-_]?key|credential/i

function readJsonl(path){
 if(!existsSync(path))return []
 return readFileSync(path,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line))
}
function time(value){const ms=Date.parse(value||'');return Number.isFinite(ms)?ms:null}
function containsSecretKey(value){
 if(Array.isArray(value))return value.some(containsSecretKey)
 if(value&&typeof value==='object')return Object.entries(value).some(([key,child])=>secretKeyPattern.test(key)||containsSecretKey(child))
 return false
}
function scanForbidden(value,path=''){
 const out=[]
 if(Array.isArray(value))for(const [i,child] of value.entries())out.push(...scanForbidden(child,`${path}[${i}]`))
 else if(value&&typeof value==='object')for(const [key,child] of Object.entries(value)){
  if(forbiddenMutationPattern.test(key))out.push(`${path}${key}`)
  out.push(...scanForbidden(child,`${path}${key}.`))
 }
 return out
}

export function evaluateControlPlaneRehearsal({requests,results}){
 const errors=[]
 const requestById=new Map()
 const idempotency=new Map()
 for(const [index,request] of requests.entries()){
  const label=`request[${index}] ${request?.id||'missing-id'}`
  const contract=validateContract('UnifiedControlPlaneActionRequest',request)
  if(!contract.valid)errors.push(`${label}: invalid request contract: ${contract.errors.join('; ')}`)
  if(!request||typeof request!=='object')continue
  if(requestById.has(request.id))errors.push(`${label}: duplicate request id`)
  requestById.set(request.id,request)
  if(idempotency.has(request.idempotencyKey)){
   const prior=idempotency.get(request.idempotencyKey)
   if(prior.action!==request.action||JSON.stringify(prior.target)!==JSON.stringify(request.target))errors.push(`${label}: idempotency key reused for a different action/target`)
  }else idempotency.set(request.idempotencyKey,request)
  if(!allowedSystems.has(request.target?.system))errors.push(`${label}: target system is outside the rehearsal boundary`)
  const forbidden=scanForbidden(request.parameters||{},'parameters.')
  if(forbidden.length)errors.push(`${label}: forbidden mutation/credential-like parameter keys ${forbidden.join(',')}`)
  if(containsSecretKey(request))errors.push(`${label}: secret-like keys present`)
  const at=time(request.at),expires=time(request.expiresAt)
  if(at==null||expires==null)errors.push(`${label}: missing/malformed time bounds`)
  else if(expires<=at)errors.push(`${label}: expiresAt must be after request time`)
 }
 const resultById=new Map()
 for(const [index,result] of results.entries()){
  const label=`result[${index}] ${result?.id||'missing-id'}`
  const contract=validateContract('UnifiedControlPlaneActionResult',result)
  if(!contract.valid)errors.push(`${label}: invalid result contract: ${contract.errors.join('; ')}`)
  if(!result||typeof result!=='object')continue
  if(resultById.has(result.id))errors.push(`${label}: duplicate result id`)
  resultById.set(result.id,result)
  const request=requestById.get(result.actionId)
  if(!request){errors.push(`${label}: result references unknown action ${result.actionId}`);continue}
  if(containsSecretKey(result))errors.push(`${label}: secret-like keys present`)
  if(executionStates.has(result.status)&&!['approved','not-required'].includes(request.approvalState))errors.push(`${label}: execution-state result without approval`)
  if(result.status==='succeeded'&&terminalStates.has(result.status)){
   const finished=time(result.finishedAt),expires=time(request.expiresAt)
   if(finished==null)errors.push(`${label}: succeeded result missing finishedAt`)
   else if(expires!=null&&finished>expires)errors.push(`${label}: succeeded after request expiry`)
  }
  if(['failed','unknown','rolled-back'].includes(result.status)&&!(result.error||result.rollback))errors.push(`${label}: non-success terminal/unknown state requires explicit error or rollback evidence`)
  if(result.status==='unknown'&&!(result.evidenceRefs||[]).length)errors.push(`${label}: unknown state must carry evidence refs rather than false certainty`)
 }
 const resultActionCounts=new Map()
 for(const result of results)if(result?.actionId)resultActionCounts.set(result.actionId,(resultActionCounts.get(result.actionId)||0)+1)
 for(const [actionId,count] of resultActionCounts)if(count>1)errors.push(`action ${actionId}: multiple result rows violate single-result rehearsal semantics`)
 return {passed:errors.length===0,errors,actionIds:[...requestById.keys()],checks:{requests:requests.length,results:results.length,actions:requestById.size}}
}

if(import.meta.url===`file://${process.argv[1]}`){
 const dir=process.argv[2]||'runtime/control-plane-rehearsal'
 const evaluation=evaluateControlPlaneRehearsal({requests:readJsonl(`${dir}/requests.jsonl`),results:readJsonl(`${dir}/results.jsonl`)})
 console.log(JSON.stringify(evaluation,null,2))
 if(!evaluation.passed)process.exit(1)
}
