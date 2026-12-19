#!/usr/bin/env node
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {evaluateControlPlaneRehearsal} from './verify-control-plane-rehearsal.mjs'

const forbiddenMutationPattern=/order|broker|position|enter|exit|cancel|autonomy|credential|secret|token|password/i
const allowedSystems=new Set(['wwv-observability','bliss-cockpit','backup-service'])
const iso=(ms)=>new Date(ms).toISOString()
const parse=(value)=>{const ms=Date.parse(value||'');return Number.isFinite(ms)?ms:null}
function readJsonl(path){
 if(!existsSync(path))return []
 return readFileSync(path,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line))
}
function scanForbidden(value){
 let found=false
 if(Array.isArray(value))return value.some(scanForbidden)
 if(value&&typeof value==='object')return Object.entries(value).some(([key,child])=>forbiddenMutationPattern.test(key)||scanForbidden(child))
 return found
}
function resultBase(request,id,at,status){
 return {
  schemaVersion:1,
  id,
  at:iso(at),
  centerId:request.centerId,
  mode:request.mode,
  source:'control-plane-shadow-adapter',
  sourceRef:'fixture-only-no-process-control',
  actionId:request.id,
  status,
  startedAt:null,
  finishedAt:null,
  evidenceRefs:[],
  error:null,
  rollback:null,
 }
}
export function rehearseShadowControlPlane(requests,{now=null}={}){
 const results=[]
 const seenKeys=new Map()
 for(const [index,request] of requests.entries()){
  const at=parse(request.at),expires=parse(request.expiresAt)
  const start=(at??Date.parse(now||new Date().toISOString()))+1000+index
  const finish=start+30000
  const duplicate=seenKeys.get(request.idempotencyKey)
  if(duplicate){
   const row=resultBase(request,`res-${request.id}-duplicate`,start,'rejected')
   row.finishedAt=iso(start)
   row.error=`duplicate idempotency key already used by ${duplicate}`
   row.evidenceRefs=['shadow-adapter:idempotency-guard']
   results.push(row)
   continue
  }
  seenKeys.set(request.idempotencyKey,request.id)
  if(!allowedSystems.has(request.target?.system)||scanForbidden(request.parameters||{})){
   const row=resultBase(request,`res-${request.id}`,start,'rejected')
   row.finishedAt=iso(start)
   row.error='request outside observational rehearsal boundary'
   row.evidenceRefs=['shadow-adapter:boundary-guard']
   results.push(row)
   continue
  }
  if(!['approved','not-required'].includes(request.approvalState)){
   const row=resultBase(request,`res-${request.id}`,start,'rejected')
   row.finishedAt=iso(start)
   row.error='approval missing or rejected'
   row.evidenceRefs=['shadow-adapter:approval-guard']
   results.push(row)
   continue
  }
  if(expires!=null&&start>expires){
   const row=resultBase(request,`res-${request.id}`,start,'rejected')
   row.finishedAt=iso(start)
   row.error='request expired before simulated execution'
   row.evidenceRefs=['shadow-adapter:expiry-guard']
   results.push(row)
   continue
  }
  const row=resultBase(request,`res-${request.id}`,finish,'succeeded')
  row.startedAt=iso(start)
  row.finishedAt=iso(finish)
  row.evidenceRefs=[`shadow-adapter:${request.action}`,`shadow-adapter:${request.target.system}/${request.target.component}`]
  results.push(row)
 }
 return results
}
if(import.meta.url===`file://${process.argv[1]}`){
 const input=process.argv[2]||'fixtures/control-plane-rehearsal/basic'
 const output=process.argv[3]||input
 const requests=readJsonl(`${input}/requests.jsonl`)
 const results=rehearseShadowControlPlane(requests)
 mkdirSync(output,{recursive:true})
 writeFileSync(`${output}/results.jsonl`,results.map(row=>JSON.stringify(row)).join('\n')+'\n')
 const evaluation=evaluateControlPlaneRehearsal({requests,results})
 writeFileSync(`${output}/verification.json`,JSON.stringify({...evaluation,noProcessControl:true,generatedAt:new Date().toISOString()},null,2)+'\n')
 console.log(JSON.stringify({...evaluation,output},null,2))
 if(!evaluation.passed)process.exit(1)
}
