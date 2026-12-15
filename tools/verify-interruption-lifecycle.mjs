import {spawn} from 'node:child_process'
import {cpSync,existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'

// Executable M7.4 interruption-lifecycle evidence: seeds an isolated runtime
// with a mid-flight running job (plus workspace containing canary secret
// material) and a queued dependent, boots the real server, and proves the
// boot path flips active jobs to interrupted, tears down orphaned workspaces,
// records teardown audit, and never leaks workspace material into persisted
// state or the audit trail. Redacted by construction: canary values are never
// serialized into the artifact — hit counts only.

const CANARY='interruption-canary-7f3d9a2b'

function copyRepo(dest){
 mkdirSync(dest,{recursive:true})
 for(const entry of readdirSync('.')){
  if(['.git','node_modules','runtime'].includes(entry))continue
  cpSync(entry,join(dest,entry),{recursive:true,dereference:true})
 }
 const type=process.platform==='win32'?'junction':'dir'
 symlinkSync(resolve('node_modules'),join(dest,'node_modules'),type)
}

function scanTree(root,needles){
 const hits=[]
 const walk=dir=>{
  for(const entry of readdirSync(dir,{withFileTypes:true})){
   const path=join(dir,entry.name)
   if(entry.isDirectory()){if(entry.name!=='node_modules')walk(path);continue}
   let text=''
   try{text=readFileSync(path,'utf8')}catch{continue}
   for(const needle of needles)if(text.includes(needle))hits.push({file:path.slice(root.length+1),needle:needles.indexOf(needle)})
  }
 }
 if(existsSync(root))walk(root)
 return hits
}

async function get(port,path){
 const response=await fetch(`http://127.0.0.1:${port}${path}`,{headers:{'x-meridian':'desk',origin:`http://127.0.0.1:${port}`}})
 return {status:response.status,body:await response.json().catch(()=>null)}
}

async function waitReady(port,child,timeoutMs=20000){
 const deadline=Date.now()+timeoutMs
 while(Date.now()<deadline){
  if(child.exitCode!==null)throw Error(`server exited during boot with code ${child.exitCode}`)
  try{
   const response=await fetch(`http://127.0.0.1:${port}/jobs`,{headers:{'x-meridian':'desk',origin:`http://127.0.0.1:${port}`}})
   if(response.ok)return
  }catch{}
  await new Promise(r=>setTimeout(r,200))
 }
 throw Error('server did not become ready in time')
}

export async function runInterruptionLifecycleEvidence({out=join('runtime','m7-4-interruption-lifecycle-evidence.json'),port=4310+process.pid%500}={}){
 const checks=[]
 const check=(id,pass,detail)=>{checks.push({id,pass:Boolean(pass),detail});return pass}
 const tempRoot=mkdtempSync(join(tmpdir(),'bliss-interruption-evidence-'))
 const dest=join(tempRoot,'repo')
 let child=null
 try{
  copyRepo(dest)
  // seed a mid-flight runtime: one running job with a live workspace holding
  // canary material, one queued dependent without a workspace, one completed
  // job that must survive untouched
  const runtimeDir=join(dest,'runtime')
  mkdirSync(runtimeDir,{recursive:true})
  const runningId='interruption-running-probe'
  const queuedId='interruption-queued-probe'
  const completedId='interruption-completed-probe'
  const workspace=join(runtimeDir,runningId)
  mkdirSync(workspace,{recursive:true})
  writeFileSync(join(workspace,'input.json'),JSON.stringify({prompt:'mid-flight work',secret:CANARY}))
  writeFileSync(join(workspace,'partial-output.txt'),`partial worker output ${CANARY}`)
  const jobs=[
   {id:runningId,status:'running',role:'research',provider:'rules',eventId:'pulse:interruption-running',createdAt:new Date().toISOString()},
   {id:queuedId,status:'queued',role:'risk',provider:'rules',eventId:'pulse:interruption-queued',createdAt:new Date().toISOString()},
   {id:completedId,status:'complete',role:'research',provider:'rules',eventId:'pulse:interruption-completed',createdAt:new Date().toISOString()},
  ]
  writeFileSync(join(runtimeDir,'state.json'),JSON.stringify({jobs,symbol:'SPY',window:20}))

  child=spawn(process.execPath,['server.mjs'],{cwd:dest,env:{
   PATH:process.env.PATH||'',
   HOME:process.env.HOME||'',
   NODE_ENV:'test',
   PORT:String(port),
   BIND_HOST:'127.0.0.1',
  },stdio:'ignore'})
  await waitReady(port,child)

  const jobsResponse=await get(port,'/jobs')
  const after=Object.fromEntries((jobsResponse.body?.jobs||jobsResponse.body||[]).map(j=>[j.id,j]))

  check('server-boots-with-seeded-state',jobsResponse.status===200,`GET /jobs -> ${jobsResponse.status}`)
  check('running-job-marked-interrupted',after[runningId]?.status==='interrupted',`running job status -> ${after[runningId]?.status}`)
  check('queued-job-marked-interrupted',after[queuedId]?.status==='interrupted',`queued job status -> ${after[queuedId]?.status}`)
  check('completed-job-untouched',after[completedId]?.status==='complete',`completed job status -> ${after[completedId]?.status}`)

  check('interrupted-workspace-removed',!existsSync(workspace),`workspace ${runningId} exists after boot -> ${existsSync(workspace)}`)

  const auditFile=join(runtimeDir,'worker-teardown.jsonl')
  const audit=existsSync(auditFile)?readFileSync(auditFile,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l)):[]
  const runningAudit=audit.find(r=>r.jobId===runningId&&r.status==='interrupted')
  check('interruption-teardown-audited',Boolean(runningAudit),runningAudit?`audit record present, removed=${runningAudit.removed}`:'no interruption audit record')
  check('teardown-audit-removed-workspace',runningAudit?.removed===true,runningAudit?`removed -> ${runningAudit.removed}`:'no record')

  const auditText=existsSync(auditFile)?readFileSync(auditFile,'utf8'):''
  check('teardown-audit-redacted',!auditText.includes(CANARY),`canary hits in audit -> ${auditText.includes(CANARY)?1:0}`)

  const persisted=readFileSync(join(runtimeDir,'state.json'),'utf8')
  check('persisted-state-redacted',!persisted.includes(CANARY),`canary hits in persisted state -> ${persisted.includes(CANARY)?1:0}`)
  const persistedParsed=JSON.parse(persisted)
  const persistedRunning=persistedParsed.jobs.find(j=>j.id===runningId)
  check('interruption-persisted',persistedRunning?.status==='interrupted',`persisted status -> ${persistedRunning?.status}`)

  const runtimeHits=scanTree(runtimeDir,[CANARY])
  check('runtime-tree-redacted',runtimeHits.length===0,`recursive runtime scan hits -> ${runtimeHits.length}`)
 }catch(error){
  check('harness-completed',false,error.message)
 }finally{
  if(child&&child.exitCode===null)child.kill()
  await new Promise(r=>setTimeout(r,300))
  rmSync(tempRoot,{recursive:true,force:true})
 }
 const evidence={
  schema:'bliss.m7-4-interruption-lifecycle-evidence/v1',
  generatedAt:new Date().toISOString(),
  pass:checks.length>0&&checks.every(c=>c.pass),
  passed:checks.filter(c=>c.pass).length,
  total:checks.length,
  checks,
  scope:{
   redacted:true,
   canaryValuesRecorded:false,
   isolatedTemporaryRuntime:true,
   note:'Proves boot-time interruption lifecycle: active jobs flip to interrupted, orphaned workspaces are torn down, teardown is audited, and canary workspace material never persists into state, audit, or the runtime tree. Hit counts only; canary values never serialized.',
  },
 }
 mkdirSync('runtime',{recursive:true})
 writeFileSync(out,JSON.stringify(evidence,null,2))
 return evidence
}

const isMain=process.argv[1]&&process.argv[1].endsWith('verify-interruption-lifecycle.mjs')
if(isMain){
 const evidence=await runInterruptionLifecycleEvidence()
 console.log(`interruption lifecycle evidence: ${evidence.pass?'PASS':'FAIL'} — ${evidence.passed}/${evidence.total} checks`)
 for(const c of evidence.checks)console.log(` ${c.pass?'PASS':'FAIL'} ${c.id}: ${c.detail}`)
 process.exit(evidence.pass?0:1)
}
