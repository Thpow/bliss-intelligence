#!/usr/bin/env node
import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const composeFile=path.join(root,'infra','docker-compose.yml')
const envFile=path.join(root,'infra','stack.env')
const required=['postgres','redis','wwv-server','underlying-bars','mooney-recorder','mooney-paper','desk-sync','bliss-server','slack-bridge']
const optional=['cloudflared']
const acceptedRestartPolicies=new Set(['unless-stopped','always','on-failure'])

function usage(){
 console.error('usage: node infra/runtime-evidence.mjs [--no-up] [--timeout seconds] [--out path]')
 process.exit(2)
}

function parseArgs(argv){
 const options={up:true,timeout:480,out:path.join(root,'runtime','m2-2-runtime-evidence.json')}
 for(let index=0;index<argv.length;index++){
  const arg=argv[index]
  if(arg==='--no-up')options.up=false
  else if(arg==='--timeout'){
   options.timeout=Number(argv[++index])
   if(!Number.isFinite(options.timeout)||options.timeout<0)usage()
  }else if(arg==='--out'){
   options.out=path.resolve(root,argv[++index]||'')
  }else usage()
 }
 return options
}

function composeArgs(){
 const args=['compose']
 if(existsSync(envFile))args.push('--env-file',envFile)
 args.push('-f',composeFile)
 return args
}

function run(command,args,{allowFail=false,inherit=false}={}){
 const result=spawnSync(command,args,{cwd:root,env:process.env,encoding:'utf8',maxBuffer:16*1024*1024,stdio:inherit?'inherit':'pipe'})
 if(result.error)throw result.error
 if(result.status!==0&&!allowFail){
  const detail=(result.stderr||'').trim().slice(0,500)
  throw new Error(`${command} ${args.join(' ')} exited ${result.status}${detail?`: ${detail}`:''}`)
 }
 return result
}

function parseComposePs(text){
 const trimmed=text.trim()
 if(!trimmed)return []
 if(trimmed.startsWith('['))return JSON.parse(trimmed)
 return trimmed.split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line))
}

function psRows(){
 const result=run('docker',[...composeArgs(),'ps','--all','--format','json'])
 return parseComposePs(result.stdout)
}

function rowService(row){
 return String(row.Service??row.service??'')
}
function rowHealth(row){
 return String(row.Health??row.health??'').toLowerCase()
}
function sleep(ms){
 return new Promise(resolve=>setTimeout(resolve,ms))
}

function readSnapshots(rows){
 const byService=new Map(rows.map(row=>[rowService(row),row]))
 const services={}
 for(const service of [...required,...optional]){
  const row=byService.get(service)
  if(!row){
   services[service]={present:false,running:false,healthy:'missing',restartPolicy:'missing',optional:optional.includes(service)}
   continue
  }
  const inspected=inspectService(row)
  services[service]={
   present:true,
   running:inspected.running===true,
   healthy:inspected.health,
   restartPolicy:inspected.restartPolicy,
   optional:optional.includes(service),
  }
 }
 return services
}

function snapshotReady(service){
 return service?.present&&service.running&&service.healthy==='healthy'
}

async function waitForReady(timeoutSeconds){
 const deadline=Date.now()+timeoutSeconds*1000
 let services={}
 do{
  let rows=[]
  try{
   rows=psRows()
  }catch{
   rows=[]
  }
  services=readSnapshots(rows)
  if(required.every(service=>snapshotReady(services[service])))return services
  if(Date.now()<deadline)await sleep(5000)
 }while(Date.now()<deadline)
 return services
}

function inspectService(row){
 const id=String(row.ID??row.Id??row.id??'')
 if(!id)return {restartPolicy:'missing-container-id'}
 const result=run('docker',['inspect',id],{allowFail:true})
 if(result.status!==0)return {restartPolicy:'inspect-failed'}
 const parsed=JSON.parse(result.stdout)[0]||{}
 return {
  restartPolicy:parsed.HostConfig?.RestartPolicy?.Name||'',
  running:parsed.State?.Running===true,
  health:parsed.State?.Health?.Status||rowHealth(row)||'none',
 }
}

function commandJsonEvidence(service,command){
 const result=run('docker',[...composeArgs(),'exec','-T',service,...command],{allowFail:true})
 try{
  const line=result.stdout.trim().split(String.fromCharCode(10)).filter(Boolean).at(-1)
  const parsed=JSON.parse(line||'')
  return {available:result.status===0,...parsed}
 }catch{
  return {available:false,fresh:false}
 }
}

function underlyingBarsEvidence(){
 return commandJsonEvidence('underlying-bars',['python','/healthcheck-underlying-bars.py'])
}

function slackBridgeEvidence(){
 const result=run('docker',[...composeArgs(),'exec','-T','slack-bridge','cat','/app/runtime/slack-bridge-heartbeat.json'],{allowFail:true})
 try{
  const parsed=JSON.parse(result.stdout)
  const at=Date.parse(parsed.at||'')
  const ageSeconds=Number.isFinite(at)?Math.round((Date.now()-at)/1000):null
  return {
   present:result.status===0,
   at:parsed.at||null,
   ageSeconds,
   socketModeConnected:parsed.socketModeConnected===true,
   validationScope:parsed.validationScope||'missing',
   fresh:ageSeconds!==null&&ageSeconds>=-30&&ageSeconds<=90,
  }
 }catch{
  return {present:false,fresh:false,socketModeConnected:false,validationScope:'missing'}
 }
}

async function probe(url,headers={}){
 try{
  const response=await fetch(url,{headers,signal:AbortSignal.timeout(5000),redirect:'error'})
  return {ok:response.ok,status:response.status}
 }catch{
  return {ok:false,status:0}
 }
}

function heartbeatEvidence(){
 const result=run('docker',[...composeArgs(),'exec','-T','wwv-server','cat','/app/runtime/loop-heartbeats.json'],{allowFail:true})
 if(result.status!==0)return {present:false,fresh:false,state:'missing'}
 try{
  const heartbeat=JSON.parse(result.stdout)
  const row=heartbeat?.loops?.['PC3:exit-engine']
  const at=Date.parse(row?.at||'')
  const ageSeconds=Number.isFinite(at)?Math.round((Date.now()-at)/1000):null
  return {
   present:Boolean(row),
   state:row?.state||'missing',
   at:row?.at||null,
   ageSeconds,
   fresh:ageSeconds!==null&&ageSeconds>=-30&&ageSeconds<=180,
  }
 }catch{
  return {present:false,fresh:false,state:'invalid-json'}
 }
}

async function main(){
 const options=parseArgs(process.argv.slice(2))
 const startup={attempted:options.up,ok:true}
 if(options.up){
  const result=run('bash',[path.join(root,'infra','stack.sh')],{inherit:true,allowFail:true})
  startup.ok=result.status===0
  if(!startup.ok)startup.exitCode=result.status
 }
 const services=await waitForReady(options.timeout)
 const blissPort=process.env.BLISS_PORT||'4317'
 const wwvPort=process.env.WWV_PORT||'8080'
 const [blissProbe,wwvProbe]=await Promise.all([
  probe(`http://127.0.0.1:${blissPort}/brain-summary`,{'X-Meridian':'desk'}),
  probe(`http://127.0.0.1:${wwvPort}/api/health`),
 ])
 const exitEngine=heartbeatEvidence()
 const underlyingBars=underlyingBarsEvidence()
 const slackBridge=slackBridgeEvidence()
 const servicesReady=required.every(service=>{
  const row=services[service]
  return row.present&&row.running&&row.healthy==='healthy'&&acceptedRestartPolicies.has(row.restartPolicy)
 })
 const optionalReady=optional.every(service=>{
  const row=services[service]
  return !row?.present||(row.running&&row.healthy==='healthy'&&acceptedRestartPolicies.has(row.restartPolicy))
 })
 const pass=startup.ok&&servicesReady&&optionalReady&&exitEngine.present&&exitEngine.fresh&&underlyingBars.fresh===true&&slackBridge.fresh&&slackBridge.socketModeConnected&&blissProbe.ok&&wwvProbe.ok
 const evidence={
  schema:'bliss.m2-2-runtime-evidence/v1',
  generatedAt:new Date().toISOString(),
  pass,
  startup,
  services,
  exitEngine,
  underlyingBars,
  slackBridge,
  probes:{blissBrainSummary:blissProbe,wwvHealth:wwvProbe},
  notes:[
   'Environment values and container inspect output are intentionally not embedded because they may contain secrets.',
   'A fresh exit-engine heartbeat demonstrates that the loop is executing inside wwv-server without an agent session.',
   'underlyingBars evidence covers freshness and JSON validity of the exported public-bar Edge Lab input files, not trading-edge completeness.',
   'slackBridge evidence reports current Socket Mode websocket readiness from inside the bridge; it does not prove end-to-end Slack event delivery, which cannot be validated with dummy tokens.',
   'cloudflared is optional because it belongs to the remote profile; when present it must also be running, healthy, and restartable for evidence to pass.',
  ],
 }
 mkdirSync(path.dirname(options.out),{recursive:true})
 writeFileSync(options.out,`${JSON.stringify(evidence,null,2)}\n`)
 console.log(`${pass?'PASS':'FAIL'}: M2.2 runtime evidence written to ${options.out}`)
 process.exit(pass?0:1)
}

main().catch(error=>{
 console.error(error instanceof Error?error.message:String(error))
 process.exit(1)
})
