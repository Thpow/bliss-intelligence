#!/usr/bin/env node
import {spawn} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,renameSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function readJson(file,fallback={}){try{return JSON.parse(readFileSync(file,'utf8'))}catch{return fallback}}
function writeJson(file,value){writeFileSync(file,JSON.stringify(value,null,2)+'\n')}
function cmdline(pid){try{return readFileSync(`/proc/${pid}/cmdline`,'utf8').split('\0').filter(Boolean)}catch{return null}}
function validWorkerProcess(pid,workerFile){
 if(!pid||!Number.isInteger(pid))return false
 const argv=cmdline(pid)
 return !!argv&&argv[0]?.endsWith('node')&&argv.some(part=>part===workerFile)
}
function processAlive(pid){
 if(!pid||!Number.isInteger(pid))return false
 try{
  const stat=readFileSync(`/proc/${pid}/stat`,'utf8')
  if(stat.split(/\s+/)[2]==='Z')return false
 }catch{
  return false
 }
 try{process.kill(pid,0);return true}catch{return false}
}
async function waitHeartbeat(file,after=0,timeoutMs=2500){
 const start=Date.now()
 while(Date.now()-start<timeoutMs){
  try{if(statSync(file).mtimeMs>after)return true}catch{}
  await sleep(80)
 }
 return false
}
export async function rehearseProcessControlPlane({out='runtime/control-plane-process-rehearsal'}={}){
 const liveOut=out
 out=`${liveOut}.work-${process.pid}`
 rmSync(out,{recursive:true,force:true})
 mkdirSync(out,{recursive:true})
 mkdirSync(liveOut,{recursive:true})
 const workerFile=join(out,'scratch-worker.mjs')
 const heartbeatFile=join(out,'heartbeat.txt')
 const pidFile=join(out,'scratch-worker.pid')
 const ownershipFile=join(out,'ownership.json')
 writeFileSync(workerFile,`import {writeFileSync} from 'node:fs'\nsetInterval(()=>writeFileSync(${JSON.stringify(heartbeatFile)},new Date().toISOString()),150)\n`)
 writeJson(ownershipFile,{ownerId:'control-plane-fixture',ownershipGeneration:1,fixtureOnly:true,noProductionControl:true})
 const events=[]
 function record(step,status,detail={}){events.push({at:new Date().toISOString(),step,status,...detail})}
 async function startWorker(step,{ownerId='control-plane-fixture',generation=1}={}){
  const ownership=readJson(ownershipFile)
  if(ownership.ownerId!==ownerId){record(step,'rejected',{reason:'wrong ownership fence'});return {status:'rejected'}}
  if(ownership.ownershipGeneration!==generation){record(step,'rejected',{reason:'stale ownership generation'});return {status:'rejected'}}
  let pid=null
  try{pid=Number(readFileSync(pidFile,'utf8').trim())||null}catch{}
  if(validWorkerProcess(pid,workerFile)&&processAlive(pid)){
   record(step,'adopted',{pid})
   return {status:'adopted',pid}
  }
  const child=spawn(process.execPath,[workerFile],{detached:true,stdio:'ignore'})
  child.unref()
  writeFileSync(pidFile,String(child.pid))
  const alive=await waitHeartbeat(heartbeatFile,Date.now()-1000)
  if(!alive){record(step,'failed',{pid:child.pid,reason:'heartbeat not observed'});return {status:'failed',pid:child.pid}}
  record(step,'started',{pid:child.pid})
  return {status:'started',pid:child.pid}
 }
 async function stopWorker(step,{signal='SIGTERM'}={}){
  let pid=null
  try{pid=Number(readFileSync(pidFile,'utf8').trim())||null}catch{}
  if(!validWorkerProcess(pid,workerFile)){record(step,'already-stopped',{pid});return {status:'already-stopped',pid}}
  try{process.kill(pid,signal)}catch{}
  const start=Date.now()
  while(processAlive(pid)&&Date.now()-start<2500)await sleep(80)
  const stopped=!processAlive(pid)
  record(step,stopped?'stopped':'stop-failed',{pid,signal})
  return {status:stopped?'stopped':'stop-failed',pid}
 }
 const first=await startWorker('initial-start',{generation:1})
 const duplicate=await startWorker('duplicate-adoption',{generation:1})
 const wrongOwner=await startWorker('wrong-owner-fence',{ownerId:'bliss-cockpit',generation:1})
 await stopWorker('graceful-stop')
 const second=await startWorker('restart-after-clean-stop',{generation:1})
 if(validWorkerProcess(second.pid,workerFile))try{process.kill(second.pid,'SIGKILL')}catch{}
 await sleep(350)
 const crashed=!processAlive(second.pid)
 record('external-crash-detection',crashed?'crashed-detected':'crash-missed',{pid:second.pid,signal:'SIGKILL'})
 const ownership=readJson(ownershipFile)
 ownership.ownershipGeneration=2
 writeJson(ownershipFile,ownership)
 const stale=await startWorker('stale-generation-fence',{generation:1})
 const third=await startWorker('restart-after-crash-current-generation',{generation:2})
 await stopWorker('final-stop')
 const verification={
  format:'bliss-process-control-plane-rehearsal/v0',
  generatedAt:new Date().toISOString(),
  fixtureOnly:true,
  noProductionControl:true,
  events,
  checks:{
   initialStarted:first.status==='started',
   duplicateAdopted:duplicate.status==='adopted'&&duplicate.pid===first.pid,
   wrongOwnerRejected:wrongOwner.status==='rejected',
   restartAfterCleanStop:second.status==='started'&&second.pid!==first.pid,
   crashDetected:crashed,
   staleGenerationRejected:stale.status==='rejected',
   restartAfterCrash:third.status==='started'&&third.pid!==second.pid,
   finalStopped:!processAlive(third.pid),
  },
 }
 verification.passed=verification.fixtureOnly&&verification.noProductionControl&&Object.values(verification.checks).every(Boolean)
 verification.errors=Object.entries(verification.checks).filter(([,value])=>!value).map(([key])=>`check failed: ${key}`)
 if(!verification.fixtureOnly||!verification.noProductionControl)verification.errors.push('production-control boundary marker missing')
 const tmpVerification=join(liveOut,'verification.json.tmp')
 writeJson(tmpVerification,verification)
 renameSync(tmpVerification,join(liveOut,'verification.json'))
 rmSync(out,{recursive:true,force:true})
 return verification
}
if(import.meta.url===`file://${process.argv[1]}`){
 const result=await rehearseProcessControlPlane({out:process.argv[2]||'runtime/control-plane-process-rehearsal'})
 console.log(JSON.stringify(result,null,2))
 if(!result.passed)process.exit(1)
}
