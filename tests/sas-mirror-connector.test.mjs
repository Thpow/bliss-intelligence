import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {canonicalJson,highWater} from '../corpus/artifact-mirror.mjs'
import {shadowDataGateSnapshot} from '../corpus/shadow-data-gate.mjs'
import {sasMirrorConnectorStatus,syncSasArtifactMirror} from '../corpus/sas-mirror-connector.mjs'
import {serviceSignature} from '../wwv-service.mjs'

const secret='connector-test-secret'
const stream='paper:acct-opaque-42:orders'
const writerArtifacts=readFileSync(new URL('./fixtures/sas-writer-stream.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse)
function payloadFor(type){return structuredClone(writerArtifacts.find(artifact=>artifact.artifactType===type).payload)}
function sha(value){return createHash('sha256').update(value,'utf8').digest('hex')}
function makeArtifact(sequence,prevArtifactHash=null,{artifactType='runtime-ownership-event',payload=payloadFor('runtime-ownership-event')}={}){
 return {
  schemaVersion:1,artifactType,streamId:stream,runtimeGeneration:0,sequence,
  artifactId:`fixture-${sequence}`,payloadHash:sha(canonicalJson(payload)),prevArtifactHash,
  observedAt:'2026-12-16T12:00:00.000Z',sourceUpdatedAt:null,
  emittedAt:'2026-12-16T12:00:01.000Z',producer:{service:'fixture',build:'test',hostClass:'test'},payload
 }
}
function chainHash(artifact){
 const copy={...artifact}
 delete copy.prevArtifactHash
 return sha(canonicalJson(copy))
}
const first=makeArtifact(0)
const second=makeArtifact(1,chainHash(first),{artifactType:'broker-order-transition',payload:payloadFor('broker-order-transition')})
const third=makeArtifact(2,chainHash(second),{artifactType:'broker-position-observation',payload:payloadFor('broker-position-observation')})
const shadowFixtureBody={measurement:{inputMeasurementCoverageRatio:.95,inputCapturedCoverageRatio:.75,sparseCoverageDates:['2026-12-01'],unmeasuredDates:['2026-12-02'],inputCoverage:[{theoryId:'T1',inputKind:'market',expectedCompletedDays:20,measuredDays:19,capturedDays:15,unmeasuredDays:1,measurementCoverageRatio:.95,capturedCoverageRatio:.75,measurementSufficient:true,capturedSufficient:true}]},rungOneDataGate:{hiddenGateReady:false,inputCoverageSufficient:true,theoryCoverageSufficient:false,dataLayerReady:false,zeroEvaluableRatio:.25},runtimeHealth:{schemaVersion:1,scope:'current-runtime',status:'degraded',currentlyDegraded:false,coverageLossObserved:true,degraded:true,cyclesStarted:64,cyclesCompleted:64,cycleFailures:0,cycleConsecutiveFailures:0,lastCycleErrorKind:null,lastCycleFailureAt:null,overlapSkips:0,decisionEventsInserted:1,decisionDuplicates:63,decisionWriteFailures:0,decisionWriteConsecutiveFailures:0,lastDecisionWriteErrorKind:null,lastDecisionWriteFailureAt:null,measurementObservationsEnqueued:17,measurementObservationsWritten:17,measurementObservationsDroppedFull:47,measurementObservationsDroppedClosed:0,measurementWriteFailures:0,measurementWriteConsecutiveFailures:0,lastMeasurementWriteErrorKind:null,lastMeasurementWriteFailureAt:null}}
function workspace(t){
 const root=mkdtempSync(join(tmpdir(),'sas-mirror-connector-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 return {root,mirrorDir:join(root,'mirror'),shadowFixture:join(root,'shadow.json'),statusFile:join(root,'status.json')}
}
function ok(body){return {ok:true,json:async()=>body}}
function verifiedServiceHeaders(calls){
 for(const call of calls){
  const header=call.options.headers['x-service-signature']
  const params=Object.fromEntries(header.split(',').map(part=>part.split('=')))
  const pathname=new URL(call.url).pathname
  assert.equal(header,serviceSignature({secret,path:pathname,timestamp:Number(params.t),nonce:params.n,body:''}))
 }
}
function connectorFetch(calls){
 return async(url,options={})=>{
  calls.push({url,options})
  const parsed=new URL(url)
  if(parsed.pathname==='/api/service/theories/shadow-data-gate')return ok(shadowFixtureBody)
  if(parsed.pathname!=='/api/service/artifact/stream')throw Error(`unexpected endpoint ${parsed.pathname}`)
  if(!parsed.searchParams.get('streamId'))return ok({state:'ok',streamIds:[stream],artifacts:[],writerEnabled:true,artifactAvailable:true,integrityViolations:0,invalidLines:0,orderingViolations:0,writerHealth:{enabled:true,workerRunning:true,dropped:0,written:2,deduped:0,lastError:null}})
  if(!parsed.searchParams.has('afterGeneration'))return ok({state:'ok',streamIds:[stream],artifacts:[first,second,third],truncated:false})
  return ok({state:'ok',streamIds:[stream],artifacts:[],truncated:false})
 }
}

test('opt-in connector replicates verified artifacts and shadow gate without exposing the secret',async t=>{
 const space=workspace(t),calls=[]
 const result=await syncSasArtifactMirror({baseUrl:'http://sas.local',secret,fetchImpl:connectorFetch(calls),mirrorDir:space.mirrorDir,shadowFixture:space.shadowFixture,statusFile:space.statusFile,enabled:true})
 assert.equal(result.state,'ok')
 assert.equal(result.totals.appended,3)
 assert.equal(highWater(space.mirrorDir)[0].sequence,2)
 const gateSnapshot=shadowDataGateSnapshot(space.shadowFixture)
 assert.equal(gateSnapshot.state,'fixture')
 assert.equal(gateSnapshot.data.runtimeHealth.measurementObservationsDroppedFull,47)
 assert.equal(gateSnapshot.data.runtimeHealth.decisionDuplicates,63)
 assert.equal(calls.filter(call=>call.options.method&&call.options.method!=='GET').length,0)
 verifiedServiceHeaders(calls)
 assert.ok(calls[0].url.includes('/api/service/artifact/stream?limit=1'))
 assert.ok(calls[1].url.includes(`streamId=${encodeURIComponent(stream)}`))
 assert.ok(calls.at(-1).url.includes('/api/service/theories/shadow-data-gate?days=45'))
 const statusText=readFileSync(space.statusFile,'utf8')
 assert.ok(!statusText.includes(secret))
 assert.deepEqual(JSON.parse(statusText).totals,{appended:3,duplicates:0,pages:1,streams:1})
 assert.deepEqual(JSON.parse(statusText).writerHealth,{enabled:true,workerRunning:true,dropped:0,written:2,deduped:0,lastError:null})
 assert.deepEqual(JSON.parse(statusText).endpointHealth,{artifactAvailable:true,writerEnabled:true,integrityViolations:0,invalidLines:0,orderingViolations:0})

 const before=calls.length
 const secondRun=await syncSasArtifactMirror({baseUrl:'http://sas.local',secret,fetchImpl:connectorFetch(calls),mirrorDir:space.mirrorDir,shadowFixture:space.shadowFixture,statusFile:space.statusFile,enabled:true})
 assert.equal(secondRun.state,'ok')
 assert.ok(calls.slice(before).some(call=>call.url.includes('afterGeneration=0')&&call.url.includes('afterSequence=2')))
 assert.equal(highWater(space.mirrorDir)[0].sequence,2)
})

test('artifact rejection reports partial replication progress instead of zeroing it',async t=>{
 const space=workspace(t)
 const invalid=makeArtifact(2,chainHash(second),{artifactType:'not-in-contract-v1',payload:{kind:'invalid'}})
 const rejectingFetch=async(url,options={})=>{
  const parsed=new URL(url)
  if(parsed.pathname==='/api/service/theories/shadow-data-gate')return ok(shadowFixtureBody)
  if(!parsed.searchParams.get('streamId'))return ok({state:'ok',streamIds:[stream],artifacts:[]})
  return ok({state:'ok',streamIds:[stream],artifacts:[first,second,invalid],truncated:false})
 }
 const result=await syncSasArtifactMirror({baseUrl:'http://sas.local',secret,fetchImpl:rejectingFetch,mirrorDir:space.mirrorDir,shadowFixture:space.shadowFixture,statusFile:space.statusFile,enabled:true})
 assert.equal(result.state,'error')
 assert.match(result.lastError,/artifactType is not part/)
 assert.deepEqual(result.totals,{appended:2,duplicates:0,pages:1,streams:1})
 assert.equal(result.upstreamState,'ok')
 assert.equal(result.streams[0].streamId,stream)
 assert.equal(result.streams[0].appended,2)
 assert.equal(highWater(space.mirrorDir)[0].sequence,1)
 const stored=JSON.parse(readFileSync(space.statusFile,'utf8'))
 assert.deepEqual(stored.totals,result.totals)
})

test('pagination cap truth distinguishes exact-full completion from a truncated backlog',async t=>{
 const exact=workspace(t)
 const exactFullFetch=async(url)=>{
  const parsed=new URL(url)
  if(parsed.pathname==='/api/service/theories/shadow-data-gate')return ok(shadowFixtureBody)
  if(!parsed.searchParams.get('streamId'))return ok({state:'ok',streamIds:[stream],artifacts:[]})
  return ok({state:'ok',streamIds:[stream],artifacts:[first],truncated:false})
 }
 const exactResult=await syncSasArtifactMirror({baseUrl:'http://sas.local',secret,fetchImpl:exactFullFetch,mirrorDir:exact.mirrorDir,shadowFixture:exact.shadowFixture,statusFile:exact.statusFile,enabled:true,limit:1,maxPagesPerStream:1})
 assert.equal(exactResult.state,'ok')
 assert.equal(exactResult.backlogTruncated,false)
 assert.equal(exactResult.totals.appended,1)

 const capped=workspace(t)
 const truncatedFetch=async(url)=>{
  const parsed=new URL(url)
  if(parsed.pathname==='/api/service/theories/shadow-data-gate')return ok(shadowFixtureBody)
  if(!parsed.searchParams.get('streamId'))return ok({state:'ok',streamIds:[stream],artifacts:[]})
  if(!parsed.searchParams.has('afterGeneration'))return ok({state:'ok',streamIds:[stream],artifacts:[first],truncated:true})
  return ok({state:'ok',streamIds:[stream],artifacts:[second],truncated:false})
 }
 const cappedResult=await syncSasArtifactMirror({baseUrl:'http://sas.local',secret,fetchImpl:truncatedFetch,mirrorDir:capped.mirrorDir,shadowFixture:capped.shadowFixture,statusFile:capped.statusFile,enabled:true,limit:1,maxPagesPerStream:1})
 assert.equal(cappedResult.state,'ok')
 assert.equal(cappedResult.backlogTruncated,true)
 assert.equal(cappedResult.totals.appended,1)
 assert.equal(highWater(capped.mirrorDir)[0].sequence,0)
 const stored=JSON.parse(readFileSync(capped.statusFile,'utf8'))
 assert.equal(stored.backlogTruncated,true)

 const completed=workspace(t)
 const completedResult=await syncSasArtifactMirror({baseUrl:'http://sas.local',secret,fetchImpl:truncatedFetch,mirrorDir:completed.mirrorDir,shadowFixture:completed.shadowFixture,statusFile:completed.statusFile,enabled:true,limit:1,maxPagesPerStream:2})
 assert.equal(completedResult.state,'ok')
 assert.equal(completedResult.backlogTruncated,false)
 assert.equal(completedResult.totals.appended,2)
 assert.equal(highWater(completed.mirrorDir)[0].sequence,1)
})

test('disabled or missing-secret connector is explicit and performs no fetch',async t=>{
 const space=workspace(t)
 let fetched=0
 const fetchImpl=async()=>{fetched++;return ok({})}
 const disabled=await syncSasArtifactMirror({secret,fetchImpl,mirrorDir:space.mirrorDir,shadowFixture:space.shadowFixture,statusFile:space.statusFile,enabled:false})
 assert.equal(disabled.state,'disabled')
 assert.equal(fetched,0)
 const missing=await syncSasArtifactMirror({secret:'',fetchImpl,mirrorDir:space.mirrorDir,shadowFixture:space.shadowFixture,statusFile:space.statusFile,enabled:true})
 assert.equal(missing.state,'error')
 assert.match(missing.lastError,/CROSS_SERVICE_SECRET missing/)
 assert.equal(fetched,0)
 assert.equal(sasMirrorConnectorStatus({statusFile:space.statusFile,enabled:false}).state,'disabled')
})

test('sync failure is truthful, redacted, and preserves the prior shadow fixture',async t=>{
 const space=workspace(t)
 writeFileSync(space.shadowFixture,JSON.stringify(shadowFixtureBody))
 const failing=async()=>{throw new Error(`upstream failed using ${secret}`)}
 const result=await syncSasArtifactMirror({baseUrl:'http://sas.local',secret,fetchImpl:failing,mirrorDir:space.mirrorDir,shadowFixture:space.shadowFixture,statusFile:space.statusFile,enabled:true})
 assert.equal(result.state,'error')
 assert.equal(result.lastError,'upstream failed using [redacted]')
 assert.equal(shadowDataGateSnapshot(space.shadowFixture).state,'fixture')
 assert.ok(!readFileSync(space.statusFile,'utf8').includes(secret))
})

test('server wires connector status and explicit opt-in scheduler without implicit enablement',()=>{
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 for(const needle of ['sasMirrorConnectorEnabled','syncSasArtifactMirror','sasMirrorConnectorStatus',"path==='/sas-mirror-connector'",'SAS_MIRROR_SYNC_MS'])assert.ok(server.includes(needle),needle)
 assert.ok(server.includes('if(sasMirrorConnectorEnabled()){'),'scheduler must be explicitly opt-in')
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['sasMirrorConnectorData','read-only evidence replication','not execution authority','backlog capped, replication incomplete','replication bounds respected'])assert.ok(app.includes(needle),needle)
})
