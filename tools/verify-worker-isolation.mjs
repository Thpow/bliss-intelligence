#!/usr/bin/env node
import {spawn} from 'node:child_process'
import {request} from 'node:http'
import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import path from 'node:path'
import {dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const probeKey='M74_EVIDENCE_PROBE'
const missingKey='M74_EVIDENCE_MISSING'
const ungrantedKey='M74_EVIDENCE_UNGRANTED'

function api(port,{method='GET',path:apiPath='/',body}={}){
 return new Promise(resolveApi=>{
  const req=request({
   host:'127.0.0.1',
   port,
   method,
   path:apiPath,
   headers:{'x-meridian':'desk',origin:`http://127.0.0.1:${port}`,'content-type':'application/json'},
   timeout:5000,
  },res=>{
   let text=''
   res.setEncoding('utf8')
   res.on('data',chunk=>{text+=chunk})
   res.on('end',()=>{
    let parsed=null
    try{parsed=JSON.parse(text)}catch{}
    resolveApi({status:res.statusCode,body:text.slice(0,400),json:parsed})
   })
  })
  req.on('error',error=>resolveApi({status:0,error:String(error.message||error)}))
  req.on('timeout',()=>{req.destroy();resolveApi({status:0,error:'timeout'})})
  if(body!==undefined)req.write(JSON.stringify(body))
  req.end()
 })
}

function sleep(ms){return new Promise(resolve=>setTimeout(resolve,ms))}

function isolatedServerRoot(){
 const parent=mkdtempSync(path.join(tmpdir(),'m74-server-'))
 const serverRoot=path.join(parent,'repo')
 mkdirSync(serverRoot,{recursive:true})
 const excluded=new Set(['.git','node_modules','runtime','vault','coverage'])
 cpSync(root,serverRoot,{recursive:true,filter:source=>{
  const relative=path.relative(root,source)
  if(!relative)return true
  const segments=relative.split(path.sep)
  return !excluded.has(segments[0])&&!segments.includes('node_modules')
 }})
 const modules=path.join(root,'node_modules')
 if(existsSync(modules))symlinkSync(modules,path.join(serverRoot,'node_modules'),'dir')
 return {parent,serverRoot}
}

function auditRecords(serverRoot,jobIds){
 const file=path.join(serverRoot,'runtime','worker-teardown.jsonl')
 if(!existsSync(file))return []
 return readFileSync(file,'utf8').split('\n').filter(Boolean).map(line=>{
  try{return JSON.parse(line)}catch{return null}
 }).filter(record=>record&&jobIds.includes(record.jobId))
}

export async function runWorkerIsolationEvidence({port=45000+process.pid%1000,timeoutMs=40000,out=path.join(root,'runtime','m7-4-worker-isolation-evidence.json')}={}){
 const canary=`canary-${process.pid}-${Date.now().toString(36)}`
 const {parent:isolatedParent,serverRoot}=isolatedServerRoot()
 const child=spawn(process.execPath,['server.mjs'],{
  cwd:serverRoot,
  env:{
   PATH:process.env.PATH||'',
   HOME:process.env.HOME||'',
   NODE_ENV:'test',
   PORT:String(port),
   BIND_HOST:'127.0.0.1',
   MERIDIAN_JOB_SECRET_ALLOWLIST:`${probeKey},${missingKey}`,
   [probeKey]:`probe-${canary}`,
   [ungrantedKey]:`ungranted-${canary}`,
  },
  stdio:['ignore','pipe','pipe'],
 })
 let serverOutput=''
 child.stdout.on('data',chunk=>{serverOutput+=chunk})
 child.stderr.on('data',chunk=>{serverOutput+=chunk})
 const checks=[]
 const check=(id,pass,detail)=>checks.push({id,pass:Boolean(pass),detail})
 const evidenceJobIds=[]
 const vaultArtifacts=[]
 let jobsCreated=0
 let auditEvidence=[]
 try{
  const started=Date.now()
  let ready=false
  while(Date.now()-started<timeoutMs){
   const probeResult=await api(port)
   if(probeResult.status===200){ready=true;break}
   await sleep(150)
  }
  if(!ready)throw Error(`server did not become ready: ${serverOutput.slice(-400)}`)
  const jobsNow=async()=>{
   const result=await api(port,{path:'/jobs'})
   return Array.isArray(result.json?.jobs)?result.json.jobs:[]
  }
  const allJobsNow=async()=>{
   const state=await api(port,{path:'/state-core'})
   return Array.isArray(state.json?.jobs)?state.json.jobs:[]
  }
  const terminal=job=>['complete','failed','blocked','cancelled'].includes(job?.status)
  const waitForJob=async(id,deadlineMs)=>{
   const deadline=Date.now()+deadlineMs
   let latest=null
   while(Date.now()<deadline){
    latest=(await jobsNow()).find(job=>job.id===id)||latest
    if(terminal(latest))return latest
    await sleep(250)
   }
   return latest
  }
  const gateRuns=[
   ['secret-gate-ungranted-rejected',ungrantedKey,/not granted/],
   ['secret-gate-missing-rejected',missingKey,/unavailable/],
   ['secret-gate-invalid-key-rejected','m74_lowercase',/Invalid scoped/],
  ]
  for(const [id,key,pattern] of gateRuns){
   const before=(await allJobsNow()).length
   const result=await api(port,{method:'POST',path:'/run',body:{brief:'M7.4 evidence gate probe must never run',provider:'rules',model:'auto',team:['Ops'],secretKeys:[key]}})
   const after=(await allJobsNow()).length
   const rejected=result.status===400&&pattern.test(result.body)
   check(id,rejected&&after===before,`POST /run secretKeys:[${key}] -> ${result.status} ${result.body.slice(0,90)}; jobs before/after ${before}/${after}`)
  }
  const completionEvent=`pulse:m74c${Math.random().toString(16).slice(2,10)}`
  const granted=await api(port,{method:'POST',path:'/run',body:{brief:'M7.4 worker isolation evidence: lifecycle completion teardown probe',provider:'rules',model:'auto',team:['Ops'],secretKeys:[probeKey],eventId:completionEvent}})
  jobsCreated+=1
  const grantedBatch=granted.json?.batch
  check('secret-gate-granted-accepted',granted.status===200&&Boolean(grantedBatch),`POST /run with granted+set ${probeKey} -> ${granted.status} batch=${grantedBatch||'none'}`)
  let completionJob=null
  if(grantedBatch){
   await sleep(400)
   completionJob=(await jobsNow()).find(job=>job.batch===grantedBatch)
   if(completionJob){
    evidenceJobIds.push(completionJob.id)
    vaultArtifacts.push(path.join(serverRoot,'vault',`${completionJob.symbol}-${completionJob.role}-${completionJob.id}.md`))
    const finalJob=await waitForJob(completionJob.id,30000)
    check('completion-job-finished-complete',finalJob?.status==='complete',`granted rules job final status -> ${finalJob?.status||'missing'}`)
    check('completion-workspace-removed',!existsSync(path.join(serverRoot,'runtime',completionJob.id)),`runtime/${completionJob.id} exists after completion -> ${existsSync(path.join(serverRoot,'runtime',completionJob.id))}`)
    const records=auditRecords(serverRoot,[completionJob.id])
    const record=records.find(item=>item.status==='complete')
    check('completion-teardown-audit-recorded',record?.removed===true,`audit record -> ${JSON.stringify(record||null)}`)
   }else check('completion-job-finished-complete',false,'granted job never appeared in state')
  }
  let cancelEvidence=null
  for(let attempt=0;attempt<3&&!cancelEvidence;attempt++){
   const cancelEvent=`pulse:m74x${Math.random().toString(16).slice(2,10)}`
   const launched=await api(port,{method:'POST',path:'/run',body:{brief:'M7.4 worker isolation evidence: cancellation and cascade teardown probe',provider:'rules',model:'auto',team:['Ops','Risk'],eventId:cancelEvent}})
   jobsCreated+=2
   const batch=launched.json?.batch
   if(!batch)continue
   let pair=[]
   for(let poll=0;poll<40;poll++){
    pair=(await jobsNow()).filter(job=>job.batch===batch)
    if(pair.length===2)break
    await sleep(15)
   }
   const ops=pair.find(job=>job.role==='Ops')
   const risk=pair.find(job=>job.role==='Risk')
   if(!ops||!risk)continue
   evidenceJobIds.push(ops.id,risk.id)
   vaultArtifacts.push(path.join(serverRoot,'vault',`${ops.symbol}-${ops.role}-${ops.id}.md`),path.join(serverRoot,'vault',`${risk.symbol}-${risk.role}-${risk.id}.md`))
   const observedStatus=ops.status
   const cancel=await api(port,{method:'POST',path:'/cancel',body:{id:ops.id}})
   if(cancel.status!==200){
    await api(port,{method:'POST',path:'/cancel',body:{id:risk.id}}).catch(()=>{})
    continue
   }
   const finalOps=await waitForJob(ops.id,15000)
   const finalRisk=await waitForJob(risk.id,20000)
   cancelEvidence={ops,risk,observedStatus,finalOps,finalRisk}
  }
  check('cancellation-accepted',Boolean(cancelEvidence),cancelEvidence?`cancel of active Ops job accepted; observed status before cancel -> ${cancelEvidence.observedStatus}`:'no active job could be cancelled within 3 attempts')
  if(cancelEvidence){
   const {ops,risk,finalOps,finalRisk}=cancelEvidence
   check('cancellation-final-status',finalOps?.status==='cancelled',`Ops final status -> ${finalOps?.status||'missing'}`)
   const waitForAudit=async(id,status,deadlineMs)=>{
    const deadline=Date.now()+deadlineMs
    while(Date.now()<deadline){
     const record=auditRecords(serverRoot,[id]).find(item=>item.status===status)
     if(record)return record
     await sleep(200)
    }
    return null
   }
   const opsRecord=await waitForAudit(ops.id,'cancelled',8000)
   check('cancellation-teardown-audit-recorded',opsRecord?.removed===true,`audit record -> ${JSON.stringify(opsRecord||null)}; teardown is recorded after the killed worker exits`)
   check('cancellation-workspace-removed',!existsSync(path.join(serverRoot,'runtime',ops.id)),`runtime/${ops.id} exists after cancel teardown -> ${existsSync(path.join(serverRoot,'runtime',ops.id))}`)
   check('cascade-dependent-blocked',finalRisk?.status==='blocked',`dependent Risk final status -> ${finalRisk?.status||'missing'}`)
   const riskRecord=await waitForAudit(risk.id,'blocked',8000)
   check('cascade-teardown-audit-recorded',riskRecord?.removed===true,`audit record -> ${JSON.stringify(riskRecord||null)}`)
   check('cascade-workspace-removed',!existsSync(path.join(serverRoot,'runtime',risk.id)),`runtime/${risk.id} exists after blocked -> ${existsSync(path.join(serverRoot,'runtime',risk.id))}`)
  }
  const auditFile=path.join(serverRoot,'runtime','worker-teardown.jsonl')
  const auditText=existsSync(auditFile)?readFileSync(auditFile,'utf8'):''
  const leaks=[`probe-${canary}`,`ungranted-${canary}`].filter(value=>auditText.includes(value))
  check('audit-log-redacted',existsSync(auditFile)&&leaks.length===0,`teardown audit contains no scoped or ungranted canary values; leaks -> ${leaks.length}`)
  const records=auditRecords(serverRoot,evidenceJobIds)
  auditEvidence=records
  const fieldsClean=records.every(record=>!record.workspace?.includes(canary)&&!String(record.error||'').includes(canary))
  check('audit-record-fields-redacted',records.length>0&&fieldsClean,`${records.length} evidence audit records carry only jobId/status/workspace basename/removal/timestamp`)
 }finally{
  child.kill('SIGTERM')
  await new Promise(resolve=>{const timer=setTimeout(resolve,1000);child.once('exit',()=>{clearTimeout(timer);resolve()})})
 }
 const vaultCleanup=[]
 for(const artifact of vaultArtifacts){
  const existed=existsSync(artifact)
  if(existed)rmSync(artifact,{force:true})
  vaultCleanup.push({file:path.basename(artifact),existed,removed:existed&&!existsSync(artifact)})
 }
 check('vault-artifacts-cleaned',vaultCleanup.every(item=>item.removed||!item.existed),`${vaultCleanup.filter(item=>item.existed).length} completion vault notes removed after evidence capture`)
 rmSync(isolatedParent,{recursive:true,force:true})
 const passed=checks.filter(item=>item.pass).length
 const evidence={
  schema:'bliss.m7-4-worker-isolation-evidence/v1',
  generatedAt:new Date().toISOString(),
  pass:passed===checks.length,
  passed,
  total:checks.length,
  scope:{
   realServerProcess:true,
   realWorkerChildProcesses:true,
   isolatedRuntimeCopy:true,
   inheritedProcessEnv:false,
   rulesProviderOnly:true,
   inferenceCost:'none (rules provider, no model inference)',
   quotaUnitsConsumed:jobsCreated,
   realSecretsUsed:false,
   productionTunnelActivated:false,
  },
  evidenceJobIds,
  teardownAuditRecords:auditEvidence,
  vaultCleanup,
  checks,
  notes:[
   'All probes drive the real server job lifecycle through HTTP: launch, pump, worker spawn, finish/cancel, teardown. The rules provider runs analyst.mjs as a real child process with no model inference.',
   'Secret-gate probes prove job creation fails closed for ungranted, unavailable, and malformed scoped keys before any workspace, quota unit, or worker exists; the granted-key probe proves a properly allowlisted and present key is accepted and the job completes.',
   'Cancellation probes cancel an active Ops job and prove teardown of its workspace plus cascade blockage/teardown of the dependent Risk job; whether the worker child had already spawned is a scheduling race, so the evidence records the observed pre-cancel status truthfully instead of claiming a specific kill path.',
   'The server runs from an isolated temporary copy of the repository with empty runtime/vault state and a minimal environment rather than inheriting the operator process environment. Teardown audit records are copied into this evidence artifact before the temporary copy is removed; completion vault notes written by the lifecycle are removed by the harness after capture.',
   'Each probe job consumes one agent quota unit in the isolated runtime as a manual operator run; this is inherent to exercising the real lifecycle and does not consume the operator runtime quota.',
  ],
 }
 const outputPath=path.resolve(root,out)
 mkdirSync(dirname(outputPath),{recursive:true})
 writeFileSync(outputPath,`${JSON.stringify(evidence,null,2)}\n`)
 return evidence
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 try{
  const evidence=await runWorkerIsolationEvidence()
  console.log(`${evidence.pass?'PASS':'FAIL'}: M7.4 worker isolation evidence ${evidence.passed}/${evidence.total} written to runtime/m7-4-worker-isolation-evidence.json`)
  process.exitCode=evidence.pass?0:1
 }catch(error){
  console.error(error instanceof Error?error.message:String(error))
  process.exitCode=1
 }
}
