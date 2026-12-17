import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {defaultMirrorDirectory,highWater,ingestArtifact} from './artifact-mirror.mjs'
import {fetchWwvService} from '../wwv-service.mjs'
import {projectShadowDataGate} from './shadow-data-gate.mjs'

const DEFAULT_LIMIT=500
const DEFAULT_MAX_STREAMS=16
const DEFAULT_MAX_PAGES_PER_STREAM=10
let running=false

function truthy(value){return ['1','true','on','yes'].includes(String(value||'').trim().toLowerCase())}
export function sasMirrorConnectorEnabled(env=process.env){return truthy(env.SAS_MIRROR_CONNECTOR)}
function atomicWrite(file,value){
 mkdirSync(dirname(file),{recursive:true})
 writeFileSync(`${file}.tmp`,value)
 renameSync(`${file}.tmp`,file)
}
function readStatus(file){
 try{return existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{}}
 catch{return {state:'error',lastError:'connector status file unreadable'}}
}
function redactedError(error,secret){
 let message=String(error?.message||error||'unknown connector error').split('\n')[0].slice(0,240)
 if(secret)message=message.split(secret).join('[redacted]')
 return message
}
function safeBaseUrl(baseUrl){
 try{
  const url=new URL(baseUrl)
  return `${url.protocol}//${url.host}`
 }catch{return 'invalid'}
}
function latestHighWater(watermarks,streamId){
 let latest=null
 for(const item of watermarks||[]){
  if(item?.streamId!==streamId)continue
  if(!Number.isSafeInteger(item.runtimeGeneration)||!Number.isSafeInteger(item.sequence))continue
  if(!latest||item.runtimeGeneration>latest.runtimeGeneration||(item.runtimeGeneration===latest.runtimeGeneration&&item.sequence>latest.sequence))latest=item
 }
 return latest
}
function artifactStreamPath({streamId,cursor,limit}){
 const params=new URLSearchParams({streamId,limit:String(limit)})
 if(cursor){
  params.set('afterGeneration',String(cursor.runtimeGeneration))
  params.set('afterSequence',String(cursor.sequence))
 }
 return `/api/service/artifact/stream?${params}`
}
function safeCount(value){
 return Number.isSafeInteger(value)&&value>=0?Math.min(value,1e12):0
}
function sanitizeWriterHealth(value,secret){
 if(!value||typeof value!=='object')return null
 const lastError=value.lastError?redactedError(value.lastError,secret):null
 return {
  enabled:!!value.enabled,
  workerRunning:!!value.workerRunning,
  dropped:safeCount(value.dropped),
  written:safeCount(value.written),
  deduped:safeCount(value.deduped),
  lastError,
 }
}
function sanitizeEndpointHealth(value){
 if(!value||typeof value!=='object')return null
 return {
  artifactAvailable:value.state==='ok'||!!value.artifactAvailable,
  writerEnabled:!!value.writerEnabled,
  integrityViolations:safeCount(value.integrityViolations),
  invalidLines:safeCount(value.invalidLines),
  orderingViolations:safeCount(value.orderingViolations),
 }
}

function writeConnectorStatus(file,status){
 const safe={
  ok:status.state!=='error',
  enabled:!!status.enabled,
  state:status.state||'idle',
  running:!!status.running,
  lastRun:status.lastRun||null,
  lastSuccess:status.lastSuccess||null,
  lastError:status.lastError||null,
  baseUrl:status.baseUrl||null,
  upstreamState:status.upstreamState||null,
  streams:Array.isArray(status.streams)?status.streams.slice(0,32):[],
  totals:status.totals||{appended:0,duplicates:0,pages:0,streams:0},
  shadowGateUpdated:!!status.shadowGateUpdated,
  backlogTruncated:!!status.backlogTruncated,
  streamsTruncated:!!status.streamsTruncated,
  writerHealth:status.writerHealth||null,
  endpointHealth:status.endpointHealth||null,
 }
 atomicWrite(file,JSON.stringify(safe,null,2))
 return safe
}
export function sasMirrorConnectorStatus({statusFile='runtime/sas-mirror-connector.json',enabled=sasMirrorConnectorEnabled(),baseUrl=process.env.WWV_API_URL||'http://127.0.0.1:8080'}={}){
 const stored=readStatus(statusFile)
 return {
  ok:stored.ok!==false,
  enabled,
  state:enabled?(stored.state||'idle'):'disabled',
  running,
  lastRun:stored.lastRun||null,
  lastSuccess:stored.lastSuccess||null,
  lastError:stored.lastError||null,
  baseUrl:stored.baseUrl||safeBaseUrl(baseUrl),
  upstreamState:stored.upstreamState||null,
  streams:Array.isArray(stored.streams)?stored.streams:[],
  totals:stored.totals||{appended:0,duplicates:0,pages:0,streams:0},
  shadowGateUpdated:!!stored.shadowGateUpdated,
  backlogTruncated:!!stored.backlogTruncated,
  streamsTruncated:!!stored.streamsTruncated,
  writerHealth:stored.writerHealth||null,
  endpointHealth:stored.endpointHealth||null,
  truth:'read-only sas evidence replication; not live broker readiness or execution authority',
 }
}
export async function syncSasArtifactMirror({
 baseUrl=process.env.WWV_API_URL||'http://127.0.0.1:8080',
 secret=process.env.CROSS_SERVICE_SECRET||'',
 fetchImpl=fetch,
 mirrorDir=defaultMirrorDirectory(),
 shadowFixture=process.env.SAS_SHADOW_DATA_GATE_FIXTURE||'runtime/sas-shadow-data-gate.json',
 statusFile='runtime/sas-mirror-connector.json',
 limit=DEFAULT_LIMIT,
 maxStreams=DEFAULT_MAX_STREAMS,
 maxPagesPerStream=DEFAULT_MAX_PAGES_PER_STREAM,
 enabled=sasMirrorConnectorEnabled(),
 now=()=>new Date(),
}={}){
 const base={enabled,baseUrl:safeBaseUrl(baseUrl),running:false,lastRun:now().toISOString()}
 if(!enabled)return writeConnectorStatus(statusFile,{...base,state:'disabled'})
 if(!secret)return writeConnectorStatus(statusFile,{...base,state:'error',lastError:'CROSS_SERVICE_SECRET missing; connector explicitly enabled but cannot authenticate'})
 if(running)return sasMirrorConnectorStatus({statusFile,enabled,baseUrl})
 running=true
 const totals={appended:0,duplicates:0,pages:0,streams:0}
 const streams=[]
 let backlogTruncated=false
 let streamsTruncated=false
 let upstreamState=null
 try{
  const discovery=await fetchWwvService(`/api/service/artifact/stream?limit=1`,{baseUrl,secret,fetchImpl})
  upstreamState=discovery.state||null
  var writerHealth=sanitizeWriterHealth(discovery.writerHealth,secret)
  var endpointHealth=sanitizeEndpointHealth(discovery)
  const discovered=Array.isArray(discovery.streamIds)?discovery.streamIds.filter(value=>typeof value==='string'&&value.trim()):[]
  const uniqueStreams=[...new Set(discovered)]
  const streamIds=uniqueStreams.slice(0,maxStreams)
  streamsTruncated=uniqueStreams.length>streamIds.length
  totals.streams=streamIds.length
  for(const streamId of streamIds){
   const stream={streamId,appended:0,duplicates:0,pages:0,error:null}
   streams.push(stream)
   for(let page=0;page<maxPagesPerStream;page++){
    const watermarks=highWater(mirrorDir)
    const cursor=latestHighWater(watermarks,streamId)
    const body=await fetchWwvService(artifactStreamPath({streamId,cursor,limit}),{baseUrl,secret,fetchImpl})
    const artifacts=Array.isArray(body.artifacts)?body.artifacts:[]
    if(!artifacts.length)break
    stream.pages++
    totals.pages++
    for(const artifact of artifacts){
     const result=ingestArtifact(mirrorDir,artifact)
     if(result.status==='duplicate'){stream.duplicates++;totals.duplicates++}
     else{stream.appended++;totals.appended++}
    }
    if(body.truncated!==true)break
    if(page===maxPagesPerStream-1)backlogTruncated=true
   }
  }
  const shadowGate=await fetchWwvService('/api/service/theories/shadow-data-gate?days=45',{baseUrl,secret,fetchImpl})
  const projectedGate=projectShadowDataGate(shadowGate)
  if(!projectedGate)throw new Error('shadow data gate response failed bounded fixture projection')
  atomicWrite(shadowFixture,JSON.stringify(projectedGate))
  return writeConnectorStatus(statusFile,{
   ...base,
   state:'ok',
   lastSuccess:now().toISOString(),
   upstreamState,
   streams,
   totals,
   shadowGateUpdated:true,
   backlogTruncated,
   streamsTruncated,
   writerHealth,
   endpointHealth,
  })
 }catch(error){
  return writeConnectorStatus(statusFile,{...base,state:'error',lastError:redactedError(error,secret),upstreamState,streams,totals,backlogTruncated,streamsTruncated,writerHealth:typeof writerHealth==='undefined'?null:writerHealth,endpointHealth:typeof endpointHealth==='undefined'?null:endpointHealth})
 }finally{running=false}
}
