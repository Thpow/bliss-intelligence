import {spawn} from 'node:child_process'
import {cpSync,existsSync,mkdirSync,mkdtempSync,readdirSync,readlinkSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'

// Executable M7.4 worker-orphan evidence: what happens to a live worker child
// when the server dies mid-flight? Two tiers:
//
// 1. platform semantics probe (definitive, self-contained): a synthetic parent
//    spawns an execFile child with the exact options server.mjs uses
//    (cwd=workspace, timeout, windowsHide); the parent is SIGKILLed; the child
//    is programmed to write a postmortem marker well after the kill. The check
//    records the observed platform behavior directly rather than inferring it
//    from documentation.
//
// 2. real-server probe (consistent behavior in the production path): a real
//    rules job observed in running state, the server SIGKILLed mid-flight, and
//    worker-cwd/removal evidence recorded. A cwd lock is meaningful on Windows;
//    Linux permits removing a directory while a surviving process uses it.
//
// Truthful scope: Linux does not reap children on parent death by default, so
// production-host validation must run the documented ps-based check; the
// harness records platform semantics honestly either way. No secrets involved.

function copyRepo(dest){
 mkdirSync(dest,{recursive:true})
 for(const entry of readdirSync('.')){
  if(['.git','node_modules','runtime'].includes(entry))continue
  cpSync(entry,join(dest,entry),{recursive:true,dereference:true})
 }
 const type=process.platform==='win32'?'junction':'dir'
 symlinkSync(resolve('node_modules'),join(dest,'node_modules'),type)
}

async function api(port,path,options={}){
 const response=await fetch(`http://127.0.0.1:${port}${path}`,{
  ...options,
  headers:{'x-meridian':'desk',origin:`http://127.0.0.1:${port}`,'content-type':'application/json',...(options.headers||{})},
 })
 return {status:response.status,body:await response.json().catch(()=>null)}
}

function linuxCwdHolders(workspace){
 if(process.platform!=='linux'||!existsSync('/proc'))return []
 const holders=[]
 for(const entry of readdirSync('/proc')){
  if(!/^\d+$/.test(entry))continue
  try{if(readlinkSync(join('/proc',entry,'cwd'))===workspace)holders.push(Number(entry))}catch{}
 }
 return holders
}

async function waitForExit(child,timeoutMs=2000){
 if(child.exitCode!==null||child.signalCode!==null)return true
 return new Promise(done=>{
  const timer=setTimeout(()=>done(false),timeoutMs)
  child.once('exit',()=>{clearTimeout(timer);done(true)})
 })
}

async function probePlatformSemantics(tempRoot){
 const ws=join(tempRoot,'sem-ws')
 mkdirSync(ws,{recursive:true})
 const marker=join(ws,'postmortem.txt').replace(/\\/g,'/')
 const parentScript=join(tempRoot,'sem-parent.cjs')
 writeFileSync(parentScript,[
  "const {execFile}=require('node:child_process')",
  'const ws=process.argv[2]',
  // child uses the exact execFile options server.mjs uses; writes a marker
  // 1.5s in — long after the parent will be dead — if it survives
  `execFile(process.execPath,['-e','setTimeout(()=>{require("node:fs").writeFileSync("${marker}","orphan-alive")},1500);setTimeout(()=>{},6000)'],{cwd:ws,timeout:300000,windowsHide:true},()=>{})`,
  'setTimeout(()=>{},10000)',
 ].join('\n'))
 const parent=spawn(process.execPath,[parentScript,ws],{stdio:'ignore'})
 await new Promise(r=>setTimeout(r,700))
 parent.kill('SIGKILL')
 await new Promise(r=>setTimeout(r,2600))
 const markerExists=existsSync(join(ws,'postmortem.txt'))
 rmSync(ws,{recursive:true,force:true})
 return {orphaned:markerExists}
}

export async function runWorkerOrphanEvidence({out=join('runtime','m7-4-worker-orphan-evidence.json'),port=4410+process.pid%500}={}){
 const checks=[]
 const check=(id,pass,detail)=>{checks.push({id,pass:Boolean(pass),detail});return pass}
 const tempRoot=mkdtempSync(join(tmpdir(),'bliss-orphan-evidence-'))
 const dest=join(tempRoot,'repo')
 let child=null
 try{
  // tier 1: definitive platform semantics
  const semantics=await probePlatformSemantics(tempRoot)
  if(process.platform==='win32'){
   check('platform-reaps-children-on-win32',!semantics.orphaned,
    semantics.orphaned?'synthetic execFile child wrote postmortem marker after parent death — orphans possible':'synthetic execFile child never wrote postmortem marker — no orphan was observed under the exact production spawn options')
  }else if(process.platform==='linux'){
   check('linux-children-survive-parent-death',semantics.orphaned,
    semantics.orphaned?'synthetic execFile child wrote its postmortem marker after the parent died — Linux workers can survive server death':'synthetic execFile child did not survive parent death; expected Linux orphan semantics were not reproduced')
  }else{
   check('platform-semantics-observed',true,`platform ${process.platform}: synthetic child ${semantics.orphaned?'survived parent death (orphan)':'did not survive parent death'}`)
  }

  // tier 2: real server, real job, real mid-flight kill
  copyRepo(dest)
  child=spawn(process.execPath,['server.mjs'],{cwd:dest,env:{
   PATH:process.env.PATH||'',
   HOME:process.env.HOME||'',
   NODE_ENV:'test',
   PORT:String(port),
   BIND_HOST:'127.0.0.1',
  },stdio:'ignore'})
  const deadline=Date.now()+20000
  let ready=false
  while(Date.now()<deadline){
   if(child.exitCode!==null)throw Error(`server exited during boot with code ${child.exitCode}`)
   try{if((await api(port,'/jobs')).status===200){ready=true;break}}catch{}
   await new Promise(r=>setTimeout(r,150))
  }
  if(!ready)throw Error('server did not become ready in time')
  check('server-booted',true,'isolated server ready')

  const eventId=`pulse:orphan-${process.pid}-${Date.now().toString(36)}`
  const run=await api(port,'/run',{method:'POST',body:JSON.stringify({brief:'orphan detection probe',provider:'rules',model:'auto',team:['Ops'],eventId})})
  check('job-accepted',run.status===200,`POST /run -> ${run.status}`)
  let jobId=null
  let running=false
  const spinDeadline=Date.now()+10000
  while(Date.now()<spinDeadline){
   const jobs=await api(port,'/jobs')
   const job=(jobs.body?.jobs||[]).find(j=>j.eventId===eventId)
   if(job)jobId=job.id
   if(job?.status==='running'){running=true;break}
   if(job&&['complete','failed'].includes(job.status))break
   await new Promise(r=>setTimeout(r,10))
  }
  check('job-reached-running',running,running?'job observed running, worker mid-flight':'job never observed running')

  child.kill('SIGKILL')
  const serverDead=await waitForExit(child)
  check('server-killed-mid-flight',serverDead,`server exit state: code=${child.exitCode} signal=${child.signalCode}`)

  const workspace=join(dest,'runtime',String(jobId))
  const cwdHolders=linuxCwdHolders(workspace)
  let removal='unknown'
  try{rmSync(workspace,{recursive:true,force:true});removal='removed-immediately'}catch(error){removal=`locked:${error.code}`}
  if(process.platform==='win32'){
   check('no-live-orphan-after-server-death',removal==='removed-immediately',
    removal==='removed-immediately'?'workspace removable immediately after server death — no live process holds it as cwd, consistent with reaped worker':`workspace locked after server death (${removal}) — worker may have survived`)
  }else if(process.platform==='linux'){
   check('linux-worker-cwd-scan-recorded',true,`${cwdHolders.length} live process(es) still used the job workspace as cwd immediately after server death; workspace removal result was ${removal}. Linux permits removal of a live cwd, so removal alone is not orphan evidence; boot-time teardown is still required for workspace hygiene`)
  }else{
   check('orphan-observation-recorded',true,`workspace removal after kill: ${removal}`)
  }
 }catch(error){
  check('harness-completed',false,error.message)
 }finally{
  if(child&&child.exitCode===null)child.kill()
  await new Promise(r=>setTimeout(r,300))
  rmSync(tempRoot,{recursive:true,force:true})
 }
 const evidence={
  schema:'bliss.m7-4-worker-orphan-evidence/v1',
  generatedAt:new Date().toISOString(),
  pass:checks.length>0&&checks.every(c=>c.pass),
  passed:checks.filter(c=>c.pass).length,
  total:checks.length,
  checks,
  scope:{
   redacted:true,
   isolatedTemporaryRuntime:true,
   platform:process.platform,
   note:'Two-tier evidence: (1) definitive platform-semantics probe using a synthetic execFile child with the exact spawn options server.mjs uses, killed mid-life; (2) real-server mid-flight kill consistency probe. The synthetic probe measures actual child survival after parent death under the exact production spawn options. Linux evidence expects survival and scans /proc cwd holders as a real-server consistency signal; Windows evidence expects no cwd lock after server death. No secrets; rules provider performs no inference.',
  },
 }
 mkdirSync('runtime',{recursive:true})
 writeFileSync(out,JSON.stringify(evidence,null,2))
 return evidence
}

const isMain=process.argv[1]&&process.argv[1].endsWith('verify-worker-orphan-evidence.mjs')
if(isMain){
 const evidence=await runWorkerOrphanEvidence()
 console.log(`worker orphan evidence: ${evidence.pass?'PASS':'FAIL'} — ${evidence.passed}/${evidence.total} checks`)
 for(const c of evidence.checks)console.log(` ${c.pass?'PASS':'FAIL'} ${c.id}: ${c.detail}`)
 process.exit(evidence.pass?0:1)
}
