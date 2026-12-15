#!/usr/bin/env node
import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const mainComposeFile=path.join(root,'infra','docker-compose.yml')
const evidenceComposeFile=path.join(root,'infra','docker-compose.restart-evidence.yml')
const project='bliss-restart-evidence'
const canaryService='restart-canary'
const expectedCanaryImage='alpine:latest'
export const requiredRuntimeServices=['postgres','redis','wwv-server','underlying-bars','mooney-recorder','mooney-paper','desk-sync','bliss-server','slack-bridge']
export const optionalRuntimeServices=['cloudflared']
export const acceptedRestartPolicies=new Set(['unless-stopped','always','on-failure'])

function sleep(ms){
 return new Promise(resolve=>setTimeout(resolve,ms))
}

function scalar(section,key){
 const prefix=`    ${key}:`
const line=section.split('\n').find(row=>row.startsWith(prefix))
 if(!line)return null
 const value=line.slice(prefix.length).trim().split(/\s+/)[0]
 return value?value.replace(/^['"]|['"]$/g,''):null
}

export function composeServiceSections(text){
 const normalized=text.replace(/\r\n/g,'\n')
 const servicesMatch=/^services:\s*$/m.exec(normalized)
 if(!servicesMatch)throw Error('compose services section missing')
 let end=normalized.length
 const topLevel=/^(networks|volumes|configs|secrets):\s*$/gm
 let topMatch
 while((topMatch=topLevel.exec(normalized))){
  if(topMatch.index>servicesMatch.index)end=Math.min(end,topMatch.index)
 }
 const body=normalized.slice(servicesMatch.index+servicesMatch[0].length,end)
 const sections={}
 let current=null
 for(const line of body.split('\n')){
  const match=line.match(/^  ([A-Za-z0-9_-]+):\s*$/)
  if(match){
   current=match[1]
   sections[current]=`${line}\n`
  }else if(current)sections[current]+=`${line}\n`
 }
 return sections
}

export function inspectRestartPolicies(text,{required=requiredRuntimeServices,optional=optionalRuntimeServices}={}){
 const sections=composeServiceSections(text)
 const services={}
 for(const service of [...required,...optional]){
  const section=sections[service]||''
  const restartPolicy=scalar(section,'restart')
  services[service]={
   present:Boolean(section),
   restartPolicy:restartPolicy||'missing',
   accepted:acceptedRestartPolicies.has(restartPolicy),
   optional:optional.includes(service),
  }
 }
 const requiredPass=required.every(service=>services[service].present&&services[service].accepted)
 const optionalPass=optional.every(service=>!services[service].present||services[service].accepted)
 return {pass:requiredPass&&optionalPass,requiredPass,optionalPass,services}
}

export function inspectCanaryCompose(text){
 const sections=composeServiceSections(text)
 const section=sections[canaryService]||''
 return {
  present:Boolean(section),
  onlyService:Object.keys(sections).length===1&&Boolean(sections[canaryService]),
  image:scalar(section,'image'),
  restartPolicy:scalar(section,'restart'),
  profileScoped:section.includes('profiles:')&&section.includes('- restart-evidence'),
  exitsNonzero:/process\.exit\(1\)|exit\s+1/.test(section),
  networkModeNone:/^    network_mode:\s*none\s*$/m.test(section),
  readOnly:/^    read_only:\s*true\s*$/m.test(section),
  noNewPrivileges:section.includes('no-new-privileges:true'),
 }
}

function composeArgs(){
 return ['compose','--project-name',project,'-f',evidenceComposeFile,'--profile','restart-evidence']
}

function createDockerRunner(){
 return async args=>{
  const result=spawnSync('docker',args,{cwd:root,env:process.env,encoding:'utf8',maxBuffer:8*1024*1024,stdio:'pipe'})
  if(result.error)return {status:127,stdout:'',stderr:String(result.error.message||result.error)}
  return {status:result.status??1,stdout:result.stdout||'',stderr:result.stderr||''}
 }
}

async function inspectCanary(runner,baseArgs){
 const ps=await runner([...baseArgs,'ps','--all','--quiet',canaryService])
 const id=ps.stdout.trim().split(/\s+/).filter(Boolean)[0]
 if(ps.status!==0||!id)return {inspected:false,restartCount:0}
 const result=await runner(['inspect',id])
 if(result.status!==0)return {inspected:false,restartCount:0}
 try{
  const parsed=JSON.parse(result.stdout)[0]||{}
  return {
   inspected:true,
   restartCount:Number(parsed.RestartCount||0),
   restartPolicy:parsed.HostConfig?.RestartPolicy?.Name||'missing',
   stateStatus:parsed.State?.Status||'missing',
   exitCode:Number.isInteger(parsed.State?.ExitCode)?parsed.State.ExitCode:null,
  }
 }catch{
  return {inspected:false,restartCount:0}
 }
}

async function waitForRestart(runner,baseArgs,timeoutMs,pollMs){
 const deadline=Date.now()+timeoutMs
 let latest={inspected:false,restartCount:0}
 do{
  latest=await inspectCanary(runner,baseArgs)
  if(latest.restartCount>0)return {...latest,waitTimedOut:false}
  if(Date.now()<deadline)await sleep(pollMs)
 }while(Date.now()<deadline)
 return {...latest,waitTimedOut:true}
}

export async function runRestartEvidence({out=path.join(root,'runtime','m2-2-restart-evidence.json'),timeoutMs=45000,pollMs=1000,runner=createDockerRunner(),composeText,evidenceComposeText}={}){
 const staticRestart=inspectRestartPolicies(composeText??readFileSync(mainComposeFile,'utf8'))
 const canaryConfig=inspectCanaryCompose(evidenceComposeText??readFileSync(evidenceComposeFile,'utf8'))
 const baseArgs=composeArgs()
 const cleanup={attempted:false,preCleanExitCode:null,stopExitCode:null,rmExitCode:null}
 const canary={service:canaryService,image:canaryConfig.image,attempted:true,profile:'restart-evidence',project,networkMode:'none'}
 let imagePrecached=false
 let upExitCode=null
 let inspection={inspected:false,restartCount:0}
 let infrastructureError=null
 try{
  const image=await runner(['image','inspect',canaryConfig.image||expectedCanaryImage])
  imagePrecached=image.status===0
  const preClean=await runner([...baseArgs,'rm','--force','--stop',canaryService])
  cleanup.preCleanExitCode=preClean.status
  const up=await runner([...baseArgs,'up','--no-build','--no-deps','--pull','never','-d',canaryService])
  upExitCode=up.status
  if(up.status===0)inspection=await waitForRestart(runner,baseArgs,timeoutMs,pollMs)
 }catch(error){
  infrastructureError=error instanceof Error?error.name:String(error)
 }finally{
  cleanup.attempted=true
  try{
   const stop=await runner([...baseArgs,'stop',canaryService])
   cleanup.stopExitCode=stop.status
   const rm=await runner([...baseArgs,'rm','--force',canaryService])
   cleanup.rmExitCode=rm.status
  }catch(error){
   cleanup.error=error instanceof Error?error.name:String(error)
  }
 }
 const restartCount=Number(inspection.restartCount||0)
 Object.assign(canary,{
  imagePrecached,
  upExitCode,
  inspected:inspection.inspected===true,
  restartCount,
  restartPolicy:inspection.restartPolicy||'missing',
  stateStatus:inspection.stateStatus||'missing',
  exitCode:inspection.exitCode??null,
  waitTimedOut:inspection.waitTimedOut===true,
 })
 const checks={
  staticRequiredRestartPoliciesAccepted:staticRestart.requiredPass,
  staticOptionalRestartPoliciesAccepted:staticRestart.optionalPass,
  canaryOnlyServiceInEvidenceProject:canaryConfig.onlyService,
  canaryProfileScoped:canaryConfig.profileScoped,
  canaryUsesLocalCachedImage:canaryConfig.image===expectedCanaryImage,
  canaryExitsNonzeroByConfig:canaryConfig.exitsNonzero,
  canaryNetworkNone:canaryConfig.networkModeNone,
  canaryStaticRestartPolicyAccepted:canaryConfig.restartPolicy==='on-failure',
  canaryImagePrecached:imagePrecached,
  canaryStarted:upExitCode===0,
  canaryRestartObserved:restartCount>0,
  canaryRuntimeRestartPolicyObserved:canary.restartPolicy==='on-failure',
  canaryStopped:cleanup.stopExitCode===0,
  canaryRemoved:cleanup.rmExitCode===0,
  noInfrastructureError:infrastructureError===null,
 }
 const pass=Object.values(checks).every(Boolean)
 const evidence={
  schema:'bliss.m2-2-restart-evidence/v1',
  generatedAt:new Date().toISOString(),
  pass,
  isolation:{
   evidenceProject:project,
   evidenceProfile:'restart-evidence',
   productionServicesTargeted:false,
   productionDataVolumesMounted:false,
   networkMode:'none',
  },
  staticRestart,
  canary,
  cleanup,
  checks,
  commandPlan:[
   'docker compose --project-name bliss-restart-evidence -f infra/docker-compose.restart-evidence.yml --profile restart-evidence rm --force --stop restart-canary',
   'docker compose --project-name bliss-restart-evidence -f infra/docker-compose.restart-evidence.yml --profile restart-evidence up --no-build --no-deps --pull never -d restart-canary',
   'docker compose --project-name bliss-restart-evidence -f infra/docker-compose.restart-evidence.yml --profile restart-evidence ps/inspect until restartCount > 0',
   'docker compose --project-name bliss-restart-evidence -f infra/docker-compose.restart-evidence.yml --profile restart-evidence stop restart-canary',
   'docker compose --project-name bliss-restart-evidence -f infra/docker-compose.restart-evidence.yml --profile restart-evidence rm --force restart-canary',
  ],
  notes:[
   'The canary uses the small alpine:latest image from the local cache; --pull never makes missing-cache failure explicit instead of depending on the network.',
   'Only service-scoped restart-canary commands are run in the separate bliss-restart-evidence compose project. Production services are not started, stopped, inspected, or removed.',
   'No environment values, logs, container inspect output, or secret-bearing fields are embedded. Only exit codes, restart counts, restart policy names, and container state summaries are recorded.',
   'Static restart-policy inspection proves the required production services are configured with accepted restart policies; the canary proves restart-on-failure behavior without touching those services.',
  ],
 }
 if(infrastructureError)evidence.infrastructureError=infrastructureError
 const outputPath=path.resolve(root,out)
 mkdirSync(path.dirname(outputPath),{recursive:true})
 writeFileSync(outputPath,`${JSON.stringify(evidence,null,2)}\n`)
 return evidence
}

function usage(){
 console.error('usage: node infra/restart-evidence.mjs [--timeout seconds] [--out path]')
 process.exit(2)
}

function parseArgs(argv){
 const options={}
 for(let index=0;index<argv.length;index++){
  if(argv[index]==='--timeout'){
   options.timeoutMs=Number(argv[++index])*1000
   if(!Number.isFinite(options.timeoutMs)||options.timeoutMs<1000)usage()
  }else if(argv[index]==='--out'){
   options.out=argv[++index]
   if(!options.out)usage()
  }else usage()
 }
 return options
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 const options=parseArgs(process.argv.slice(2))
 try{
  const evidence=await runRestartEvidence(options)
  console.log(`${evidence.pass?'PASS':'FAIL'}: M2.2 restart evidence written to ${path.resolve(root,options.out||'runtime/m2-2-restart-evidence.json')}`)
  process.exitCode=evidence.pass?0:1
 }catch(error){
  console.error(error instanceof Error?error.message:String(error))
  process.exitCode=1
 }
}
