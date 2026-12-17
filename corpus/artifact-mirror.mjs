import Ajv from 'ajv'
import addFormats from 'ajv-formats'
import {createHash} from 'node:crypto'
import {closeSync,existsSync,fsyncSync,mkdirSync,openSync,readdirSync,readFileSync,renameSync,rmSync,statSync,writeFileSync,writeSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const HASH=/^[a-f0-9]{64}$/
const REQUIRED=['schemaVersion','artifactType','streamId','runtimeGeneration','sequence','artifactId','payloadHash','prevArtifactHash','observedAt','sourceUpdatedAt','emittedAt','producer','payload']
const FORBIDDEN_KEY_PARTS=['authorization','cookie','secret','token','credential','password','accountnumber','apikey','accesskey','privatekey']
const ALLOWED_KEY_NAMES=new Set(['accountfingerprint'])
const ARTIFACT_TYPES=new Set(['policy-version','decision-point-snapshot','order-intent','broker-order-transition','broker-position-observation','broker-position-instance','market-evidence-snapshot','execution-lifecycle-event','reconciliation-event','runtime-ownership-event','operator-control-event','exit-decision-event'])
const ECONOMIC_KEY=/(?:amount|price|quantity|premium|strike|pnl|profit|cost|notional|balance|fee|money|decimal)/i
const pause=new Int32Array(new SharedArrayBuffer(4))
const schemaRoot=fileURLToPath(new URL('../contracts/sas-artifact/v1/',import.meta.url))

function loadSasArtifactValidators(){
 const ajv=new Ajv({allErrors:true,strict:false})
 addFormats(ajv)
 const schemas=readdirSync(schemaRoot).filter(file=>file.endsWith('.schema.json')).map(file=>JSON.parse(readFileSync(join(schemaRoot,file),'utf8')))
 for(const schema of schemas)ajv.addSchema(schema)
 const validators=new Map()
 for(const type of ARTIFACT_TYPES){
  const validate=ajv.getSchema(`${type}.schema.json`)
  if(!validate)throw Error(`missing sas artifact schema for ${type}`)
  validators.set(type,validate)
 }
 return validators
}
const SAS_ARTIFACT_VALIDATORS=loadSasArtifactValidators()
function verifySasArtifactSchema(artifact){
 const validate=SAS_ARTIFACT_VALIDATORS.get(artifact.artifactType)
 if(!validate(artifact)){
  const detail=(validate.errors||[]).slice(0,4).map(error=>`${error.instancePath||'/'} ${error.message}`).join('; ')
  throw new ArtifactMirrorError('payload-schema-violation',`${artifact.artifactType} failed sas artifact contract v1 validation: ${detail}`)
 }
}

export class ArtifactMirrorError extends Error{
 constructor(reason,message){super(message);this.name='ArtifactMirrorError';this.reason=reason}
}

export function canonicalJson(value){
 if(value===null||typeof value==='string'||typeof value==='boolean')return JSON.stringify(value)
 if(typeof value==='number'){
  if(!Number.isFinite(value))throw new ArtifactMirrorError('invalid-json-value','artifact contains a non-finite number')
  return JSON.stringify(value)
 }
 if(Array.isArray(value))return `[${value.map(canonicalJson).join(',')}]`
 if(value&&typeof value==='object'){
  return `{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`
 }
 throw new ArtifactMirrorError('invalid-json-value','artifact contains a non-JSON value')
}

function sha256(value){return createHash('sha256').update(value,'utf8').digest('hex')}
function safeInspect(value,parentKey=''){
 if(Array.isArray(value)){
  for(const item of value)safeInspect(item,parentKey)
  return
 }
 if(!value||typeof value!=='object'){
  if(typeof value==='number'&&ECONOMIC_KEY.test(parentKey))throw new ArtifactMirrorError('economic-number','economic decimal values must be strings')
  if(typeof value==='number'&&!Number.isFinite(value))throw new ArtifactMirrorError('invalid-json-value','artifact contains a non-finite number')
  return
 }
 for(const [key,child] of Object.entries(value)){
  if(forbiddenKey(key))throw new ArtifactMirrorError('unsafe-field','artifact contains a forbidden secret, account, or token key')
  safeInspect(child,key)
 }
}

function nonempty(value){return typeof value==='string'&&value.trim().length>0}
function validTimestamp(value){return nonempty(value)&&!Number.isNaN(Date.parse(value))}
function validGeneration(value){return Number.isSafeInteger(value)&&value>=0}
function normalizedKey(key){return String(key).toLowerCase().replace(/[^a-z0-9]/g,'')}
function forbiddenKey(key){const normalized=normalizedKey(key);return !ALLOWED_KEY_NAMES.has(normalized)&&FORBIDDEN_KEY_PARTS.some(part=>normalized.includes(part))}

export function artifactIdentity(artifact){
 return canonicalJson([artifact.streamId,artifact.runtimeGeneration])
}

export function verifyArtifact(artifact){
 if(!artifact||typeof artifact!=='object'||Array.isArray(artifact))throw new ArtifactMirrorError('invalid-envelope','artifact must be a JSON object')
 for(const field of REQUIRED)if(!Object.hasOwn(artifact,field))throw new ArtifactMirrorError('invalid-envelope',`artifact is missing ${field}`)
 if(!(nonempty(artifact.schemaVersion)||(Number.isSafeInteger(artifact.schemaVersion)&&artifact.schemaVersion>0)))throw new ArtifactMirrorError('invalid-envelope','schemaVersion must be a non-empty string or positive integer')
 if(!ARTIFACT_TYPES.has(artifact.artifactType))throw new ArtifactMirrorError('invalid-envelope','artifactType is not part of trading artifact contract v1')
 if(!nonempty(artifact.streamId)||!validGeneration(artifact.runtimeGeneration)||!nonempty(artifact.artifactId))throw new ArtifactMirrorError('invalid-envelope','artifact stream, generation, and id must be valid')
 if(!Number.isSafeInteger(artifact.sequence)||artifact.sequence<0)throw new ArtifactMirrorError('invalid-envelope','sequence must be a non-negative safe integer')
 if(!HASH.test(artifact.payloadHash))throw new ArtifactMirrorError('invalid-envelope','payloadHash must be a lowercase sha256 hash')
 if(artifact.prevArtifactHash!==null&&!HASH.test(artifact.prevArtifactHash))throw new ArtifactMirrorError('invalid-envelope','prevArtifactHash must be null or a lowercase sha256 hash')
 for(const field of ['observedAt','emittedAt'])if(!validTimestamp(artifact[field]))throw new ArtifactMirrorError('invalid-envelope',`${field} must be a parseable date-time`)
 if(artifact.sourceUpdatedAt!==null&&!validTimestamp(artifact.sourceUpdatedAt))throw new ArtifactMirrorError('invalid-envelope','sourceUpdatedAt must be null or a parseable date-time')
 if(Date.parse(artifact.emittedAt)<Date.parse(artifact.observedAt))throw new ArtifactMirrorError('invalid-envelope','emittedAt cannot precede observedAt')
 if(artifact.sourceUpdatedAt!==null&&Date.parse(artifact.sourceUpdatedAt)>Date.parse(artifact.observedAt))throw new ArtifactMirrorError('invalid-envelope','sourceUpdatedAt cannot follow observedAt')
 if(!(nonempty(artifact.producer)||(artifact.producer&&typeof artifact.producer==='object'&&!Array.isArray(artifact.producer))))throw new ArtifactMirrorError('invalid-envelope','producer must be a non-empty string or object')
 if(artifact.payload===undefined)throw new ArtifactMirrorError('invalid-envelope','payload must be present')
 safeInspect(artifact)
 verifySasArtifactSchema(artifact)
 const payloadHash=sha256(canonicalJson(artifact.payload))
 if(payloadHash!==artifact.payloadHash)throw new ArtifactMirrorError('payload-hash-mismatch','payloadHash does not match canonical payload')
 const {prevArtifactHash,...withoutPrevious}=artifact
 return {identity:artifactIdentity(artifact),artifactHash:sha256(canonicalJson(withoutPrevious))}
}

function paths(dir){return {artifacts:join(dir,'artifacts.jsonl'),events:join(dir,'events.jsonl'),lock:join(dir,'.mirror-lock')}}
function lineFile(file){
 if(!existsSync(file))return []
 const text=readFileSync(file,'utf8')
 if(text&&!text.endsWith('\n'))throw new ArtifactMirrorError('partial-journal-line',`${file.split(/[\\/]/).pop()} has a trailing partial line`)
 if(!text)return []
 return text.slice(0,-1).split('\n').map((line,index)=>{
  try{return JSON.parse(line)}catch{throw new ArtifactMirrorError('invalid-journal-json',`${file.split(/[\\/]/).pop()} line ${index+1} is invalid JSON`)}
 })
}

function lockIsStale(lockDir){
 try{
  const age=Date.now()-statSync(lockDir).mtimeMs
  if(age<30000)return false
  let owner
  try{owner=JSON.parse(readFileSync(join(lockDir,'owner'),'utf8'))}catch{return true}
  if(!Number.isSafeInteger(owner?.pid))return true
  try{process.kill(owner.pid,0);return false}catch(error){return error.code==='ESRCH'}
 }catch{return false}
}

function reclaimStaleLock(lock){
 const reclaimed=`${lock}.reclaim-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`
 try{
  renameSync(lock,reclaimed)
  rmSync(reclaimed,{recursive:true,force:true})
  return true
 }catch{
  return false
 }
}

function withLock(dir,work){
 mkdirSync(dir,{recursive:true})
 const {lock}=paths(dir)
 const started=Date.now()
 for(;;){
  try{
   mkdirSync(lock)
   writeFileSync(join(lock,'owner'),JSON.stringify({pid:process.pid,at:new Date().toISOString()}),{mode:0o600})
   break
  }catch(error){
   if(error.code!=='EEXIST')throw error
   if(lockIsStale(lock)&&reclaimStaleLock(lock))continue
   if(Date.now()-started>5000)throw new ArtifactMirrorError('lock-timeout','timed out waiting for artifact mirror lock')
   Atomics.wait(pause,0,0,5)
  }
 }
 try{return work()}finally{rmSync(lock,{recursive:true,force:true})}
}

function appendDurable(file,value){
 const fd=openSync(file,'a',0o600)
 const bytes=Buffer.from(`${canonicalJson(value)}\n`,'utf8')
 try{
  let offset=0
  while(offset<bytes.length)offset+=writeSync(fd,bytes,offset,bytes.length-offset)
  fsyncSync(fd)
 }finally{closeSync(fd)}
}

function sealEvent(fields,prevEventHash){
 const signed={...fields,prevEventHash}
 const eventId=sha256(canonicalJson(signed))
 return {...signed,eventId}
}
function readEvents(dir){
 const {events}=paths(dir)
 let previous=null
 return lineFile(events).map((event,index)=>{
  if(!event||typeof event!=='object'||typeof event.eventId!=='string')throw new ArtifactMirrorError('invalid-event-journal',`events.jsonl line ${index+1} is invalid`)
  const {eventId,prevEventHash,...fields}=event
  if(prevEventHash!==previous)throw new ArtifactMirrorError('event-chain-break',`events.jsonl line ${index+1} has a chain break`)
  if(sha256(canonicalJson({...fields,prevEventHash}))!==eventId)throw new ArtifactMirrorError('event-hash-mismatch',`events.jsonl line ${index+1} failed its hash check`)
  previous=eventId
  return event
 })
}
function writeEvent(dir,fields){
 const existing=readEvents(dir)
 const event=sealEvent(fields,existing.at(-1)?.eventId??null)
 appendDurable(paths(dir).events,event)
 return event
}
function eventBase(type,fields={}){
 return {at:new Date().toISOString(),type,...fields}
}

function loadArtifacts(dir){
 const state={byIdentity:new Map(),heads:new Map(),records:[]}
 for(const [index,record] of lineFile(paths(dir).artifacts).entries()){
  const line=index+1
  if(!record||typeof record!=='object'||!record.artifact||typeof record.artifactHash!=='string')throw new ArtifactMirrorError('invalid-artifact-journal',`artifacts.jsonl line ${line} is invalid`)
  let verified
  try{verified=verifyArtifact(record.artifact)}catch(error){throw new ArtifactMirrorError('stored-artifact-corruption',`artifacts.jsonl line ${line} failed ${error.reason||'verification'}`)}
  if(verified.artifactHash!==record.artifactHash)throw new ArtifactMirrorError('stored-artifact-corruption',`artifacts.jsonl line ${line} artifact hash mismatch`)
  const {identity}=verified
  const key=sequenceKey(identity,record.artifact.sequence)
  const existing=state.byIdentity.get(key)
  if(existing)throw new ArtifactMirrorError('stored-artifact-corruption',`artifacts.jsonl line ${line} reuses a stored sequence`)
  const head=state.heads.get(identity)
  const expected=head?head.sequence+1:0
  if(record.artifact.sequence!==expected)throw new ArtifactMirrorError('stored-artifact-corruption',`artifacts.jsonl line ${line} has a sequence gap`)
  if(record.artifact.prevArtifactHash!==(head?.artifactHash??null))throw new ArtifactMirrorError('stored-artifact-corruption',`artifacts.jsonl line ${line} has a hash-chain break`)
  state.byIdentity.set(key,{artifact:record.artifact,artifactHash:record.artifactHash})
  state.heads.set(identity,{streamId:record.artifact.streamId,runtimeGeneration:record.artifact.runtimeGeneration,sequence:record.artifact.sequence,artifactHash:record.artifactHash})
  state.records.push(record)
 }
 return state
}

function sequenceKey(identity,sequence){return `${identity}\u0000${sequence}`}
function loadWithAudit(dir){
 const events=readEvents(dir)
 try{
  const state=loadArtifacts(dir)
  repairCommittedArtifactAudit(dir,events,state)
  return {events,state}
 }catch(error){
  if(error.reason==='stored-artifact-corruption'||error.reason==='partial-journal-line'||error.reason==='invalid-journal-json'||error.reason==='invalid-artifact-journal'){
   writeEvent(dir,eventBase('divergence',{reason:'stored-artifact-corruption',line:error.message.match(/line (\d+)/)?.[1]||null}))
  }
  throw error
 }
}

function divergence(dir,artifact,reason,fields={}){
 const event=eventBase('divergence',{
  reason,
  streamId:typeof artifact?.streamId==='string'?artifact.streamId:null,
  runtimeGeneration:validGeneration(artifact?.runtimeGeneration)?artifact.runtimeGeneration:null,
  sequence:Number.isSafeInteger(artifact?.sequence)?artifact.sequence:null,
  ...fields
 })
 writeEvent(dir,event)
}

function unresolved(events){
 const resolved=new Set(events.filter(event=>event.type==='reconciliation').map(event=>event.resolves))
 return events.filter(event=>event.type==='divergence'&&!resolved.has(event.eventId))
}

function ensureGenerationStartEvent(dir,state,events,artifact){
 if(artifact.sequence!==0)return
 if(events.some(event=>event.type==='generation-start'&&event.streamId===artifact.streamId&&canonicalJson(event.runtimeGeneration)===canonicalJson(artifact.runtimeGeneration)))return
 const priorGeneration=[...state.heads.values()].find(item=>item.streamId===artifact.streamId&&canonicalJson(item.runtimeGeneration)!==canonicalJson(artifact.runtimeGeneration))
 if(!priorGeneration)return
 events.push(writeEvent(dir,eventBase('generation-start',{streamId:artifact.streamId,previousGeneration:priorGeneration.runtimeGeneration,runtimeGeneration:artifact.runtimeGeneration,sequence:artifact.sequence})))
}

function recordReconciliations(dir,events,artifact,artifactHash){
 for(const event of unresolved(events)){
  if(!['sequence-gap','payload-hash-mismatch','hash-chain-break'].includes(event.reason))continue
  if(event.streamId!==artifact.streamId||canonicalJson(event.runtimeGeneration)!==canonicalJson(artifact.runtimeGeneration)||event.sequence!==artifact.sequence)continue
  const reconciliation=writeEvent(dir,eventBase('reconciliation',{
   resolves:event.eventId,
   streamId:artifact.streamId,
   runtimeGeneration:artifact.runtimeGeneration,
   sequence:artifact.sequence,
   artifactHash,
   method:'verified-replay'
  }))
  events.push(reconciliation)
 }
}

function repairCommittedArtifactAudit(dir,events,state){
 for(const record of state.records){
  ensureGenerationStartEvent(dir,state,events,record.artifact)
  recordReconciliations(dir,events,record.artifact,record.artifactHash)
 }
}

export function highWater(dir){
 return withLock(dir,()=>{
  const {state}=loadWithAudit(dir)
  return [...state.heads.values()].sort((a,b)=>a.streamId.localeCompare(b.streamId)||canonicalJson(a.runtimeGeneration).localeCompare(canonicalJson(b.runtimeGeneration)))
 })
}

export function mirrorEvents(dir){
 return withLock(dir,()=>readEvents(dir))
}

export function verifyMirror(dir){
 return withLock(dir,()=>{
  const {state,events}=loadWithAudit(dir)
  return {ok:true,artifactCount:state.records.length,highWater:[...state.heads.values()],unresolvedDivergences:unresolved(events).length}
 })
}

function previewScalar(value){
 if(value===null||['string','number','boolean'].includes(typeof value))return value
 if(Array.isArray(value)&&value.length<=6&&value.every(item=>item===null||['string','number','boolean'].includes(typeof item)))return value.join(', ')
 return undefined
}
function pickPreview(target,key,value){
 const scalar=previewScalar(value)
 if(scalar!==undefined&&scalar!=='')target[key]=scalar
}
function payloadPreview(type,payload){
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return {}
 const preview={}
 const pick=(key,alias=key)=>pickPreview(preview,alias,payload[key])
 switch(type){
  case 'runtime-ownership-event':{
   pick('event');pick('reasonCode');pick('brokerTruthHealth')
   const recovery=payload.recovery
   if(recovery&&typeof recovery==='object'&&!Array.isArray(recovery)){
    const count=typeof recovery.eventCount==='number'?recovery.eventCount:1
    const bytes=typeof recovery.truncatedBytes==='number'?`${recovery.truncatedBytes} bytes`:'unknown bytes'
    if(typeof recovery.event==='string')preview.recovery=`${recovery.event} · ${bytes}${count>1?` · ${count} events`:''}`
   }
   break
  }
  case 'decision-point-snapshot':{
   pick('decisionId');pick('candidateId');pick('action');pick('decisionState');pick('decidedBy');pick('theoryId');pick('policyId');pick('policyVersion');pick('reasonCodes');pick('decidedAt')
   if(Array.isArray(payload.marketEvidenceIds))preview.marketEvidenceCount=payload.marketEvidenceIds.length
   if(Array.isArray(payload.inputArtifactIds))preview.inputArtifactCount=payload.inputArtifactIds.length
   if(Array.isArray(payload.memoryCitations))preview.memoryCitationCount=payload.memoryCitations.length
   const portfolio=payload.portfolioSnapshot&&typeof payload.portfolioSnapshot==='object'&&!Array.isArray(payload.portfolioSnapshot)?payload.portfolioSnapshot:null
   if(portfolio){
    pickPreview(preview,'openPremiumUsd',portfolio.openPremiumUsd)
    pickPreview(preview,'dailyPremiumUsd',portfolio.dailyPremiumUsd)
    pickPreview(preview,'positionCount',portfolio.positionCount)
    pickPreview(preview,'workingOrderCount',portfolio.workingOrderCount)
    pickPreview(preview,'externalExposureUsd',portfolio.externalExposureUsd)
    if(Array.isArray(portfolio.openFamilies))pickPreview(preview,'openFamilies',portfolio.openFamilies)
   }
   const override=payload.override&&typeof payload.override==='object'&&!Array.isArray(payload.override)?payload.override:null
   if(override){
    pickPreview(preview,'overrideType',override.type)
    pickPreview(preview,'overrideReason',override.reason)
   }
   if(typeof payload.policySchemaHash==='string'&&payload.policySchemaHash)preview.policySchemaHash=payload.policySchemaHash.slice(0,14)
   break
  }
  case 'order-intent':{
   pick('orderIntentId');pick('decisionId');pick('theoryId');pick('policyId');pick('positionEffect');pick('quantity');pick('limitPrice');pick('expectedMaxLossUsd');pick('timeInForce');pick('marketHoursOnly');pick('reasonCodes');pick('createdAt')
   const instrument=payload.instrumentSpec&&typeof payload.instrumentSpec==='object'&&!Array.isArray(payload.instrumentSpec)?payload.instrumentSpec:null
   if(instrument){
    pickPreview(preview,'underlying',instrument.underlying)
    pickPreview(preview,'structure',instrument.structure)
    pickPreview(preview,'expiration',instrument.expiration)
    if(Array.isArray(instrument.legs))preview.legCount=instrument.legs.length
   }
   if(Array.isArray(payload.closeTargets))preview.closeTargetCount=payload.closeTargets.length
   break
  }
  case 'broker-order-transition':{
   pick('brokerOrderId');pick('brokerRefId');pick('clientOrderId');pick('correlationKey');pick('orderIntentId');pick('state');pick('previousState');pick('positionEffect');pick('direction');pick('origin');pick('orderClass');pick('orderType');pick('quantity');pick('pendingQuantity');pick('processedQuantity');pick('canceledQuantity');pick('limitPrice');pick('processedPremium');pick('transitionSource')
   if(Array.isArray(payload.legs))preview.legCount=payload.legs.length
   if(Array.isArray(payload.executions))preview.executionCount=payload.executions.length
   if(Array.isArray(payload.unknowns))preview.unknownCount=payload.unknowns.length
   if(payload.brokerProvenance&&typeof payload.brokerProvenance==='object'&&!Array.isArray(payload.brokerProvenance))pickPreview(preview,'agentInitiated',payload.brokerProvenance.agentInitiated)
   break
  }
  case 'broker-position-observation':{
   pick('source');pick('retrievedAt')
   const coverage=payload.coverage&&typeof payload.coverage==='object'&&!Array.isArray(payload.coverage)?payload.coverage:null
   if(coverage){
    pickPreview(preview,'coverageState',coverage.state)
    pickPreview(preview,'requestedNonzero',coverage.requestedNonzero)
    pickPreview(preview,'returnedPositionCount',coverage.returnedPositionCount)
    pickPreview(preview,'coverageTruncated',coverage.truncated)
    if(coverage.nextCursor)preview.nextCursor='present'
    if(Array.isArray(coverage.unknowns))preview.coverageUnknownCount=coverage.unknowns.length
   }
   if(Array.isArray(payload.positions)){
    preview.positionCount=payload.positions.length
    const rows=payload.positions.slice(0,3).map(position=>[position.chainSymbol,position.quantity,position.positionType,position.expiration].filter(value=>value!==null&&value!==undefined&&value!=='').join(' ')).filter(Boolean)
    if(rows.length)preview.positionRows=rows.join(' / ')
    const unknownCount=payload.positions.reduce((sum,position)=>sum+(Array.isArray(position?.unknowns)?position.unknowns.length:0),0)
    if(unknownCount)preview.positionUnknownCount=unknownCount
   }
   if(Array.isArray(payload.unknowns))preview.unknownCount=payload.unknowns.length
   break
  }
  case 'broker-position-instance':{
   pick('positionInstanceId');pick('status');pick('structure');pick('underlying');pick('groupId');pick('units');pick('costBasisPerUnit');pick('costBasisTotal');pick('multiplier');pick('origin');pick('openingAttribution');pick('managementAttribution');pick('policyId');pick('decisionId');pick('openedAt');pick('closedAt');pick('projectionRevision')
   if(Array.isArray(payload.openingOrderIds))preview.openingOrderCount=payload.openingOrderIds.length
   if(Array.isArray(payload.closingOrderIds))preview.closingOrderCount=payload.closingOrderIds.length
   if(Array.isArray(payload.legs))preview.legCount=payload.legs.length
   if(Array.isArray(payload.unknowns))preview.unknownCount=payload.unknowns.length
   const closure=payload.disappearanceClosure&&typeof payload.disappearanceClosure==='object'&&!Array.isArray(payload.disappearanceClosure)?payload.disappearanceClosure:null
   if(closure){
    pickPreview(preview,'closureCause',closure.cause)
    pickPreview(preview,'closureCoverage',closure.coverageState)
    if(Array.isArray(closure.evidenceArtifactIds))preview.closureEvidenceCount=closure.evidenceArtifactIds.length
   }
   break
  }
  case 'market-evidence-snapshot':{
   pick('symbol');pick('marketHours');pickPreview(preview,'triggerState',payload.trigger?.state);pickPreview(preview,'catalystState',payload.catalyst?.state)
   pickPreview(preview,'underlyingPrice',payload.underlying?.price)
   const chain=payload.chain&&typeof payload.chain==='object'&&!Array.isArray(payload.chain)?payload.chain:null
   if(chain){
    pickPreview(preview,'expiration',chain.expiration)
    pickPreview(preview,'chainCoverage',chain.coverage?.state)
    pickPreview(preview,'chainRequested',chain.coverage?.requestedOptionCount)
    pickPreview(preview,'chainReturned',chain.coverage?.returnedOptionCount)
    pickPreview(preview,'chainUnknowns',chain.coverage?.unknowns)
    if(Array.isArray(chain.quotes))preview.quoteCount=chain.quotes.length
   }
   if(Array.isArray(payload.sources)&&payload.sources.length){
    const stale=payload.sources.filter(source=>source?.fresh===false).length
    preview.sourceFreshness=stale?`${payload.sources.length-stale}/${payload.sources.length} fresh`:`${payload.sources.length}/${payload.sources.length} fresh`
   }
   break
  }
  case 'execution-lifecycle-event':
   pick('orderIntentId');pick('brokerOrderId');pick('event');pick('reasonCode');pick('fromState');pick('toState');pick('createdAt')
   if(Array.isArray(payload.inputArtifactIds))preview.inputArtifactCount=payload.inputArtifactIds.length
   if(payload.details&&typeof payload.details==='object'&&!Array.isArray(payload.details))preview.detailKeys=Object.keys(payload.details).slice(0,6).join(', ')
   break
  case 'reconciliation-event':{
   pick('reconciliationId');pick('kind');pick('severity');pick('resolutionState');pick('operatorVisible');pick('subjectType');pick('createdAt');pick('resolvedAt')
   if(Array.isArray(payload.subjectIds)){
    preview.subjectCount=payload.subjectIds.length
    if(payload.subjectIds.length)preview.subjectRows=payload.subjectIds.slice(0,3).join(' / ')
   }
   const summarizeDiff=(value)=>{
    if(!value||typeof value!=='object'||Array.isArray(value))return null
    const rows=[]
    for(const [key,inner] of Object.entries(value)){
     if(/authorization|cookie|token|secret|password|apikey|privatekey/i.test(key))continue
     if(['string','number','boolean'].includes(typeof inner)||inner===null)rows.push(`${key}=${inner}`)
     if(rows.length>=4)break
    }
    return rows.join(' / ')||null
   }
   pickPreview(preview,'expectedSummary',summarizeDiff(payload.expected))
   pickPreview(preview,'observedSummary',summarizeDiff(payload.observed))
   if(payload.expected&&typeof payload.expected==='object'&&!Array.isArray(payload.expected))preview.expectedFieldCount=Object.keys(payload.expected).length
   if(payload.observed&&typeof payload.observed==='object'&&!Array.isArray(payload.observed))preview.observedFieldCount=Object.keys(payload.observed).length
   break
  }
  case 'operator-control-event':
   pick('controlId');pick('actor');pick('action');pick('fromMode');pick('toMode');pick('entriesPaused');pick('automationPaused');pick('reasonCode');pick('createdAt')
   if(typeof payload.controlConfigHash==='string'&&payload.controlConfigHash)preview.controlConfigHash=payload.controlConfigHash.slice(0,14)
   break
  case 'exit-decision-event':{
   pick('decision');pick('decidedBy');pick('reasonCodes')
   const plan=payload.counterfactualPlan
   const inputs=plan&&typeof plan==='object'&&!Array.isArray(plan)?plan.evaluationInputs:null
   if(plan&&typeof plan==='object'&&!Array.isArray(plan))pickPreview(preview,'exitMode',plan.exitMode)
   if(inputs&&typeof inputs==='object'&&!Array.isArray(inputs)){
    pickPreview(preview,'symbol',inputs.symbol)
    pickPreview(preview,'pnlPct',inputs.pnlPct)
    pickPreview(preview,'dte',inputs.dte)
    pickPreview(preview,'proposedLimit',inputs.proposedLimit)
   }
   break
  }
  case 'policy-version':{
   pick('policyId');pick('policyVersion');pick('theoryId');pick('createdAt')
   const instrument=payload.instrument&&typeof payload.instrument==='object'&&!Array.isArray(payload.instrument)?payload.instrument:null
   const structure=instrument?.structure&&typeof instrument.structure==='object'&&!Array.isArray(instrument.structure)?instrument.structure:null
   if(instrument){
    pickPreview(preview,'underlying',instrument.underlying)
    pickPreview(preview,'direction',instrument.direction)
   }
   if(structure){
    pickPreview(preview,'expiration',structure.expiration)
    pickPreview(preview,'optionType',structure.optionType)
    if(Array.isArray(structure.legs)){
     preview.legCount=structure.legs.length
     const legs=structure.legs.slice(0,4).map(leg=>[leg?.side,leg?.strike].filter(value=>value!==null&&value!==undefined&&value!=='').join(' ')).filter(Boolean)
     if(legs.length)preview.structureLegs=legs.join(' / ')
    }
   }
   const validity=payload.validity&&typeof payload.validity==='object'&&!Array.isArray(payload.validity)?payload.validity:null
   if(validity){
    pickPreview(preview,'validThrough',validity.validThrough)
    pickPreview(preview,'registryState',validity.registryStateAtCapture)
    pickPreview(preview,'catalystName',validity.catalyst?.name)
   }
   const trigger=Array.isArray(payload.triggers)?payload.triggers[0]:null
   const rule=trigger?.rule&&typeof trigger.rule==='object'&&!Array.isArray(trigger.rule)?trigger.rule:null
   if(rule){
    pickPreview(preview,'triggerKind',rule.kind??rule.type)
    pickPreview(preview,'triggerLevel',rule.level)
    pickPreview(preview,'triggerDirection',rule.direction)
   }
   const invalidation=payload.invalidation&&typeof payload.invalidation==='object'&&!Array.isArray(payload.invalidation)?payload.invalidation:null
   if(invalidation){
    pickPreview(preview,'invalidationType',invalidation.type)
    pickPreview(preview,'invalidationLevel',invalidation.level)
   }
   if(Array.isArray(payload.chainGates))preview.chainGateCount=payload.chainGates.length
   const portfolio=payload.portfolio&&typeof payload.portfolio==='object'&&!Array.isArray(payload.portfolio)?payload.portfolio:null
   if(portfolio){
    pickPreview(preview,'confidence',portfolio.confidence)
    pickPreview(preview,'factorTags',portfolio.factorTags)
   }
   const operator=payload.operator&&typeof payload.operator==='object'&&!Array.isArray(payload.operator)?payload.operator:null
   if(operator){
    pickPreview(preview,'approvedBy',operator.approvedBy)
    pickPreview(preview,'approvedAt',operator.approvedAt)
   }
   pickPreview(preview,'previousPolicyHashState',payload.lifecycle?.previousPolicyHashState)
   break
  }
 }
 return preview
}
function artifactSummary(record){
 const {artifact,artifactHash}=record
 return {
  artifactId:artifact.artifactId,
  artifactType:artifact.artifactType,
  streamId:artifact.streamId,
  runtimeGeneration:artifact.runtimeGeneration,
  sequence:artifact.sequence,
  observedAt:artifact.observedAt,
  sourceUpdatedAt:artifact.sourceUpdatedAt,
  emittedAt:artifact.emittedAt,
  payloadHash:artifact.payloadHash,
  prevArtifactHash:artifact.prevArtifactHash,
  payloadPreview:payloadPreview(artifact.artifactType,artifact.payload),
  artifactHash
 }
}

export function mirrorSnapshot(dir,{artifactLimit=120,eventLimit=120}={}){
 return withLock(dir,()=>{
  const {state,events}=loadWithAudit(dir)
  const records=state.records.map(artifactSummary)
  const generations=new Map()
  for(const artifact of records){
   const key=artifactIdentity(artifact)
   const generation=generations.get(key)||{streamId:artifact.streamId,runtimeGeneration:artifact.runtimeGeneration,artifactCount:0,artifactTypes:{},firstObservedAt:artifact.observedAt,lastObservedAt:artifact.observedAt,highSequence:-1}
   generation.artifactCount++
   generation.artifactTypes[artifact.artifactType]=(generation.artifactTypes[artifact.artifactType]||0)+1
   generation.highSequence=Math.max(generation.highSequence,artifact.sequence)
   if(Date.parse(artifact.observedAt)<Date.parse(generation.firstObservedAt))generation.firstObservedAt=artifact.observedAt
   if(Date.parse(artifact.observedAt)>Date.parse(generation.lastObservedAt))generation.lastObservedAt=artifact.observedAt
   generations.set(key,generation)
  }
  const high=[...state.heads.values()].sort((a,b)=>a.streamId.localeCompare(b.streamId)||canonicalJson(a.runtimeGeneration).localeCompare(canonicalJson(b.runtimeGeneration)))
  return {
   ok:true,
   artifactCount:records.length,
   unresolvedDivergences:unresolved(events).length,
   highWater:high,
   generations:[...generations.values()].sort((a,b)=>a.streamId.localeCompare(b.streamId)||canonicalJson(a.runtimeGeneration).localeCompare(canonicalJson(b.runtimeGeneration))),
   recentArtifacts:records.slice(-Math.max(1,artifactLimit)),
   recentEvents:events.slice(-Math.max(1,eventLimit)).map(({eventId,prevEventHash,...event})=>({...event,eventId,prevEventHash}))
  }
 })
}

export function ingestArtifact(dir,artifact){
 return withLock(dir,()=>{
  const {events,state}=loadWithAudit(dir)
  let verified
  try{verified=verifyArtifact(artifact)}catch(error){
   if(nonempty(artifact?.streamId)&&validGeneration(artifact?.runtimeGeneration)&&Number.isSafeInteger(artifact?.sequence)){
    const candidateIdentity=artifactIdentity(artifact)
    const existing=state.byIdentity.get(sequenceKey(candidateIdentity,artifact.sequence))
    if(existing&&canonicalJson(existing.artifact)===canonicalJson(artifact)){
     ensureGenerationStartEvent(dir,state,events,artifact)
     recordReconciliations(dir,events,artifact,existing.artifactHash)
     return {status:'duplicate',artifactHash:existing.artifactHash,highWater:state.heads.get(candidateIdentity)}
    }
   }
   divergence(dir,artifact,error.reason||'invalid-envelope')
   throw error
  }
  const identity=verified.identity
  const key=sequenceKey(identity,artifact.sequence)
  const existing=state.byIdentity.get(key)
  if(existing){
   if(canonicalJson(existing.artifact)===canonicalJson(artifact)){
    ensureGenerationStartEvent(dir,state,events,artifact)
    recordReconciliations(dir,events,artifact,existing.artifactHash)
    return {status:'duplicate',artifactHash:existing.artifactHash,highWater:state.heads.get(identity)}
   }
   divergence(dir,artifact,'sequence-conflict',{storedArtifactHash:existing.artifactHash,receivedArtifactHash:verified.artifactHash})
   throw new ArtifactMirrorError('sequence-conflict','sequence was already used by a different artifact')
  }
  const head=state.heads.get(identity)
  const expected=head?head.sequence+1:0
  if(artifact.sequence!==expected){
   divergence(dir,artifact,'sequence-gap',{expectedSequence:expected,previousHighWater:head?.sequence??null})
   throw new ArtifactMirrorError('sequence-gap',`expected sequence ${expected}, received ${artifact.sequence}`)
  }
  if(artifact.prevArtifactHash!==(head?.artifactHash??null)){
   divergence(dir,artifact,'hash-chain-break',{expectedPreviousHash:head?.artifactHash??null,receivedPreviousHash:artifact.prevArtifactHash})
   throw new ArtifactMirrorError('hash-chain-break','prevArtifactHash does not match the verified high-water artifact')
  }
  appendDurable(paths(dir).artifacts,{artifact,artifactHash:verified.artifactHash})
  state.heads.set(identity,{streamId:artifact.streamId,runtimeGeneration:artifact.runtimeGeneration,sequence:artifact.sequence,artifactHash:verified.artifactHash})
  state.byIdentity.set(key,{artifact,artifactHash:verified.artifactHash})
  ensureGenerationStartEvent(dir,state,events,artifact)
  recordReconciliations(dir,events,artifact,verified.artifactHash)
  return {status:'appended',artifactHash:verified.artifactHash,highWater:state.heads.get(identity)}
 })
}

export function createJsonlFixturePuller(file){
 return {async pull({highWater:watermarks=[]}={}){
  if(!Array.isArray(watermarks))throw new TypeError('highWater must be an array')
  const text=readFileSync(file,'utf8')
  const artifacts=text.split(/\r?\n/).filter(line=>line.trim()).map((line,index)=>{
   try{return JSON.parse(line)}catch{throw new ArtifactMirrorError('invalid-fixture-json',`fixture line ${index+1} is invalid JSON`)}
  })
  const heads=new Map(watermarks.map(item=>[artifactIdentity(item),item.sequence]))
  return artifacts.filter(artifact=>artifact.sequence>(heads.get(artifactIdentity(artifact))??-1))
 }}
}

export function createJsonResponsePuller(response){
 return {async pull(){
  const body=typeof response?.json==='function'?await response.json():(typeof response==='string'?JSON.parse(response):response)
  if(Array.isArray(body))return body
  if(body&&Array.isArray(body.artifacts))return body.artifacts
  if(body&&typeof body==='object')return [body]
  throw new ArtifactMirrorError('invalid-json-response','JSON response must contain an artifact or artifact array')
 }}
}

export function defaultMirrorDirectory(root=process.cwd()){
 return join(root,'runtime','artifact-mirror')
}
