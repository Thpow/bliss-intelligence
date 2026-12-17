import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,mkdirSync,readFileSync,rmSync,utimesSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {
 artifactIdentity,canonicalJson,createJsonlFixturePuller,createJsonResponsePuller,
 highWater,ingestArtifact,mirrorEvents,mirrorSnapshot,verifyArtifact,verifyMirror
} from '../corpus/artifact-mirror.mjs'
import {createHash} from 'node:crypto'

function hash(value){return createHash('sha256').update(canonicalJson(value),'utf8').digest('hex')}
const writerArtifacts=readFileSync(new URL('./fixtures/sas-writer-stream.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse)
function payloadFor(type){return structuredClone(writerArtifacts.find(artifact=>artifact.artifactType===type).payload)}
function ownershipPayload(overrides={}){return {...payloadFor('runtime-ownership-event'),...overrides}}
function makeArtifact(sequence,prevArtifactHash=null,{streamId='paper:acct-opaque-42:orders',runtimeGeneration=7,payload=ownershipPayload(),...extra}={}){
 return {
  schemaVersion:1,artifactType:'runtime-ownership-event',streamId,runtimeGeneration,sequence,
  artifactId:`${runtimeGeneration}-${sequence}`,payloadHash:hash(payload),prevArtifactHash,
  observedAt:'2026-12-15T12:00:00.000Z',sourceUpdatedAt:null,
  emittedAt:'2026-12-15T12:00:01.000Z',producer:{service:'fixture',build:'test',hostClass:'test'},payload,...extra
 }
}
function next(previous,options={}){
 return makeArtifact(previous.sequence+1,verifyArtifact(previous).artifactHash,options)
}
function tempMirror(){
 const root=mkdtempSync(join(tmpdir(),'bliss-artifact-mirror-'))
 return {root,dir:join(root,'mirror'),cleanup:()=>rmSync(root,{recursive:true,force:true})}
}
function jsonl(file){return readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line))}
function allKeys(value,result=[]){
 if(Array.isArray(value)){for(const item of value)allKeys(item,result)}
 else if(value&&typeof value==='object')for(const [key,child] of Object.entries(value)){result.push(key);allKeys(child,result)}
 return result
}

test('exact sas writer artifacts pass payload schema validation across a generation restart',()=>{
 const {dir,cleanup}=tempMirror()
 try{
  for(const artifact of writerArtifacts)assert.equal(ingestArtifact(dir,artifact).status,'appended')
  assert.equal(verifyMirror(dir).artifactCount,20)
  assert.equal(highWater(dir).length,2)
 }finally{cleanup()}
})

test('schema-valid runtime recovery evidence is accepted and curated without copying the payload',()=>{
 const recoveryEvent={truncatedBytes:13,tailHash:'536ae2a8cfc0a23b5cbbd6bc2bfeee92c8ebd46ae930987c9673e2cb0e6d6d22'}
 const artifact=makeArtifact(0)
 artifact.payload=ownershipPayload({event:'restart',previousGeneration:0,newGeneration:7,recovery:{event:'torn-tail-truncated',truncatedBytes:13,eventCount:1,events:[recoveryEvent]}})
 artifact.payloadHash=hash(artifact.payload)
 assert.match(verifyArtifact(artifact).artifactHash,/^[a-f0-9]{64}$/)
 const {dir,cleanup}=tempMirror()
 try{
  assert.equal(ingestArtifact(dir,artifact).status,'appended')
  const snapshot=mirrorSnapshot(dir)
  assert.equal(snapshot.recentArtifacts[0].payloadPreview.recovery,'torn-tail-truncated · 13 bytes')
  assert.equal(Object.hasOwn(snapshot.recentArtifacts[0],'payload'),false)
 }finally{cleanup()}
})

test('exit decision evidence is curated with bounded rule inputs and no raw payload copy',()=>{
 const ownership=makeArtifact(0)
 const exitPayload={
  exitDecisionId:'exit-decision-fixture',positionInstanceId:'posinst-fixture',policyId:null,
  decision:'exit',reasonCodes:['stop_loss'],inputArtifactIds:[],marketEvidenceIds:[],
  counterfactualPlan:{type:'rule-evaluation',exitMode:'dry_run',evaluationInputs:{symbol:'XLE',pnlPct:'-51.2',dte:12,proposedLimit:'0.44'}},
  decidedBy:'automation',decidedAt:'2026-12-15T15:00:00Z'
 }
 const exitArtifact=next(ownership,{artifactType:'exit-decision-event',payload:exitPayload})
 exitArtifact.payloadHash=hash(exitPayload)
 const {dir,cleanup}=tempMirror()
 try{
  assert.equal(ingestArtifact(dir,ownership).status,'appended')
  assert.equal(ingestArtifact(dir,exitArtifact).status,'appended')
  const preview=mirrorSnapshot(dir).recentArtifacts.find(artifact=>artifact.artifactType==='exit-decision-event').payloadPreview
  assert.equal(preview.decision,'exit')
  assert.equal(preview.exitMode,'dry_run')
  assert.equal(preview.symbol,'XLE')
  assert.equal(preview.pnlPct,'-51.2')
  assert.equal(preview.proposedLimit,'0.44')
  assert.equal(Object.hasOwn(preview,'counterfactualPlan'),false)
  assert.equal(Object.hasOwn(mirrorSnapshot(dir).recentArtifacts[1],'payload'),false)
 }finally{cleanup()}
})

test('market evidence is curated with chain coverage and source freshness without copying the payload',()=>{
 const ownership=makeArtifact(0)
 const marketPayload={
  symbol:'XLE',asOf:'2026-12-15T15:00:00Z',marketHours:'unknown',
  underlying:{price:'100.00',bid:'99.90',ask:'100.10',bar:null,sourceTimestamp:null,ageSeconds:null},
  chain:{retrievedAt:'2026-12-15T14:59:59Z',expiration:'2027-01-15',quotes:[{optionInstrumentId:'opt-fixture',strike:'95',optionType:'put',bid:'1.00',ask:'1.20',mark:'1.10',delta:'-0.30',volume:'10',openInterest:'200',quoteTimestamp:null,ageSeconds:null}],coverage:{state:'partial',requestedOptionCount:null,returnedOptionCount:1,truncated:true,unknowns:['optionQuoteAges','unusableQuoteRows']}},
  trigger:{ruleId:null,state:'unknown',level:null,confirmations:0,requiredConfirmations:0,lastCompletedBarEnd:null},
  catalyst:{id:null,name:null,scheduledAt:null,consensus:{},actual:{},state:'unknown'},
  sources:[{name:'chain',fresh:true,timestamp:'2026-12-15T14:59:59Z'},{name:'quotes',fresh:false,timestamp:null}]
 }
 const marketArtifact=next(ownership,{artifactType:'market-evidence-snapshot',payload:marketPayload})
 marketArtifact.payloadHash=hash(marketPayload)
 const {dir,cleanup}=tempMirror()
 try{
  assert.equal(ingestArtifact(dir,ownership).status,'appended')
  assert.equal(ingestArtifact(dir,marketArtifact).status,'appended')
  const preview=mirrorSnapshot(dir).recentArtifacts.find(artifact=>artifact.artifactType==='market-evidence-snapshot').payloadPreview
  assert.equal(preview.symbol,'XLE')
  assert.equal(preview.underlyingPrice,'100.00')
  assert.equal(preview.chainCoverage,'partial')
  assert.equal(preview.quoteCount,1)
  assert.equal(preview.chainReturned,1)
  assert.equal(preview.chainUnknowns,'optionQuoteAges, unusableQuoteRows')
  assert.equal(preview.sourceFreshness,'1/2 fresh')
  assert.equal(Object.hasOwn(preview,'chain'),false)
  assert.equal(Object.hasOwn(mirrorSnapshot(dir).recentArtifacts[1],'payload'),false)
 }finally{cleanup()}
})

test('broker position artifacts are curated with coverage truth and no raw payload copy',()=>{
 const ownership=makeArtifact(0)
 const legs=[
  {brokerLegId:'leg-long',expiration:'2027-01-15',optionInstrumentId:'opt-long',optionType:'put',quantity:'0',ratio:1,side:'buy',strike:'57.5'},
  {brokerLegId:'leg-short',expiration:'2027-01-15',optionInstrumentId:'opt-short',optionType:'put',quantity:'0',ratio:1,side:'sell',strike:'55'}
 ]
 const instancePayload={positionInstanceId:'posinst-fixture',accountFingerprint:'fixture-account-fingerprint',status:'closed',structure:'debit_put_vertical',underlying:'XLE',groupId:null,openingOrderIds:['open-spread'],closingOrderIds:['close-spread'],legs,units:'0',costBasisPerUnit:null,costBasisTotal:'0',multiplier:100,origin:'desk',openingAttribution:'unknown',managementAttribution:'unknown',policyId:null,decisionId:null,openedAt:'2026-12-15T14:00:00Z',closedAt:'2026-12-15T15:00:00Z',disappearanceClosure:null,supersedesPositionInstanceId:null,projectionRevision:0,unknowns:['costBasisPerUnit','managementAttribution','openingAttribution']}
 const observedPosition={optionInstrumentId:'opt-long',chainId:null,chainSymbol:'XLE',positionType:'long',quantity:'1',pendingExpirationQuantity:null,pendingAssignmentQuantity:null,pendingExerciseQuantity:null,pendingSellQuantity:null,pendingBuyQuantity:null,intradayAverageOpenPrice:null,intradayQuantity:null,averagePrice:'163',tradeValueMultiplier:100,expiration:'2027-01-15',openedAt:'2026-12-15T14:00:00Z',rawPositionHash:'e'.repeat(64),unknowns:['intradayQuantity','pendingSellQuantity']}
 const observationPayload={broker:'robinhood',accountFingerprint:'fixture-account-fingerprint',source:'poll',retrievedAt:'2026-12-17T16:37:28Z',coverage:{state:'complete',requestedNonzero:true,returnedPositionCount:1,truncated:false,nextCursor:null,unknowns:[]},positions:[observedPosition],rawResponseHash:'f'.repeat(64),unknowns:[]}
 const {dir,cleanup}=tempMirror()
 try{
  let previous=ownership
  assert.equal(ingestArtifact(dir,previous).status,'appended')
  for(const [artifactType,payload] of [['broker-position-instance',instancePayload],['broker-position-observation',observationPayload]]){
   const artifact=next(previous,{artifactType,payload})
   artifact.payloadHash=hash(payload)
   assert.equal(ingestArtifact(dir,artifact).status,'appended')
   previous=artifact
  }
  const snapshot=mirrorSnapshot(dir)
  const instance=snapshot.recentArtifacts.find(artifact=>artifact.artifactType==='broker-position-instance').payloadPreview
  assert.equal(instance.positionInstanceId,'posinst-fixture')
  assert.equal(instance.status,'closed')
  assert.equal(instance.structure,'debit_put_vertical')
  assert.equal(instance.openingOrderCount,1)
  assert.equal(instance.closingOrderCount,1)
  assert.equal(instance.legCount,2)
  assert.equal(instance.unknownCount,3)
  const observation=snapshot.recentArtifacts.find(artifact=>artifact.artifactType==='broker-position-observation').payloadPreview
  assert.equal(observation.coverageState,'complete')
  assert.equal(observation.returnedPositionCount,1)
  assert.equal(observation.positionCount,1)
  assert.equal(observation.coverageTruncated,false)
  assert.equal(observation.positionRows,'XLE 1 long 2027-01-15')
  assert.equal(observation.positionUnknownCount,2)
  assert.equal(Object.hasOwn(instance,'legs'),false)
  assert.equal(Object.hasOwn(observation,'positions'),false)
  assert.equal(Object.hasOwn(snapshot.recentArtifacts[1],'payload'),false)
 }finally{cleanup()}
})

test('reconciliation artifacts are curated with scalar difference truth and no raw payload copy',()=>{
 const ownership=makeArtifact(0)
 const payload=payloadFor('reconciliation-event')
 const {dir,cleanup}=tempMirror()
 try{
  assert.equal(ingestArtifact(dir,ownership).status,'appended')
  const artifact=next(ownership,{artifactType:'reconciliation-event',payload})
  artifact.payloadHash=hash(payload)
  assert.equal(ingestArtifact(dir,artifact).status,'appended')
  const preview=mirrorSnapshot(dir).recentArtifacts.find(item=>item.artifactType==='reconciliation-event').payloadPreview
  assert.equal(preview.reconciliationId,payload.reconciliationId)
  assert.equal(preview.kind,payload.kind)
  assert.equal(preview.severity,payload.severity)
  assert.equal(preview.resolutionState,payload.resolutionState)
  assert.equal(preview.subjectType,payload.subjectType)
  assert.equal(preview.subjectCount,1)
  assert.equal(preview.subjectRows,'client-ref-uncertain')
  assert.ok(preview.expectedSummary.includes('blindRetry=false'))
  assert.ok(preview.observedSummary.includes('errorClass=timeout'))
  assert.equal(preview.expectedFieldCount,2)
  assert.equal(preview.observedFieldCount,4)
  assert.equal(Object.hasOwn(preview,'expected'),false)
  assert.equal(Object.hasOwn(preview,'observed'),false)
 }finally{cleanup()}
})

test('execution order artifacts are curated with lineage facts and no raw payload copy',()=>{
 const ownership=makeArtifact(0)
 const legs=[
  {brokerLegId:null,expiration:'2027-01-15',optionInstrumentId:'opt-long',optionType:'put',quantity:'1',ratio:1,side:'buy',strike:'57.5'},
  {brokerLegId:null,expiration:'2027-01-15',optionInstrumentId:'opt-short',optionType:'put',quantity:'1',ratio:1,side:'sell',strike:'55'}
 ]
 const intentPayload={orderIntentId:'client-ref-spread',decisionId:'fixture-decision-open-spread',theoryId:'T-FIXTURE',policyId:null,instrumentSpec:{underlying:'XLE',structure:'debit_put_vertical',expiration:'2027-01-15',legs},quantity:'1',limitPrice:'0.89',timeInForce:'gfd',marketHoursOnly:true,notBefore:null,expiresAt:'2026-12-15T22:00:01Z',reasonCodes:['fixture-open-validation'],expectedMaxLossUsd:'89',createdAt:'2026-12-15T14:00:00Z',positionEffect:'open',closeTargets:[]}
 const transitionPayload={broker:'robinhood',accountFingerprint:'fixture-account-fingerprint',brokerOrderId:null,brokerRefId:'client-ref-spread',clientOrderId:'client-ref-spread',correlationKey:'client-ref-spread',orderIntentId:'client-ref-spread',origin:'desk',state:'queued',previousState:null,positionEffect:'open',direction:'debit',brokerProvenance:{placedAgent:null,agentInitiated:null},orderClass:'multileg',orderType:'limit',timeInForce:'gfd',quantity:'1',pendingQuantity:'1',processedQuantity:'0',canceledQuantity:'0',limitPrice:'0.89',processedPremium:'89',legs,executions:[],rawResponseHash:'d'.repeat(64),transitionSource:'submit_response',observedSequence:null,unknowns:['brokerOrderId','observedSequence'],sourceFields:{state:'queued',orderType:'limit',timeInForce:'gfd',direction:'debit'}}
 const lifecyclePayload={orderIntentId:'client-ref-uncertain',brokerOrderId:null,event:'error',reasonCode:'submit-outcome-unknown',fromState:null,toState:'unknown',inputArtifactIds:['input-artifact-1'],details:{errorClass:'timeout',submissionUncertainty:true},createdAt:'2026-12-15T14:00:02Z'}
 const {dir,cleanup}=tempMirror()
 try{
  let previous=ownership
  assert.equal(ingestArtifact(dir,previous).status,'appended')
  for(const [artifactType,payload] of [['order-intent',intentPayload],['broker-order-transition',transitionPayload],['execution-lifecycle-event',lifecyclePayload]]){
   const artifact=next(previous,{artifactType,payload})
   artifact.payloadHash=hash(payload)
   assert.equal(ingestArtifact(dir,artifact).status,'appended')
   previous=artifact
  }
  const snapshot=mirrorSnapshot(dir)
  const intent=snapshot.recentArtifacts.find(artifact=>artifact.artifactType==='order-intent').payloadPreview
  assert.equal(intent.orderIntentId,'client-ref-spread')
  assert.equal(intent.underlying,'XLE')
  assert.equal(intent.structure,'debit_put_vertical')
  assert.equal(intent.legCount,2)
  assert.equal(intent.marketHoursOnly,true)
  const transition=snapshot.recentArtifacts.find(artifact=>artifact.artifactType==='broker-order-transition').payloadPreview
  assert.equal(transition.correlationKey,'client-ref-spread')
  assert.equal(transition.state,'queued')
  assert.equal(transition.processedQuantity,'0')
  assert.equal(transition.legCount,2)
  assert.equal(transition.unknownCount,2)
  const lifecycle=snapshot.recentArtifacts.find(artifact=>artifact.artifactType==='execution-lifecycle-event').payloadPreview
  assert.equal(lifecycle.orderIntentId,'client-ref-uncertain')
  assert.equal(lifecycle.event,'error')
  assert.equal(lifecycle.inputArtifactCount,1)
  assert.equal(lifecycle.detailKeys,'errorClass, submissionUncertainty')
  assert.equal(Object.hasOwn(intent,'instrumentSpec'),false)
  assert.equal(Object.hasOwn(transition,'legs'),false)
  assert.equal(Object.hasOwn(lifecycle,'details'),false)
  assert.equal(Object.hasOwn(snapshot.recentArtifacts[1],'payload'),false)
 }finally{cleanup()}
})

test('decision snapshots are curated with lineage facts and no raw payload copy',()=>{
 const ownership=makeArtifact(0)
 const decisionPayload={
  decisionId:'decision-fixture-1',candidateId:'candidate-fixture-1',theoryId:'T-FIXTURE',policyId:'desk-theory-T-FIXTURE',policyVersion:2,
  theoryMarkdownHash:'b'.repeat(64),policySchemaHash:'c'.repeat(64),action:'enter',decisionState:'accepted',reasonCodes:['trigger_confirmed','chain_liquid'],
  marketEvidenceIds:['market-evidence-fixture'],inputArtifactIds:['policy-artifact-fixture'],
  portfolioSnapshot:{openFamilies:['energy'],openPremiumUsd:'120.5',dailyPremiumUsd:'40.25',positionCount:2,workingOrderCount:1,externalExposureUsd:'0'},
  memoryCitations:[{artifactId:'memory-artifact',reference:'note:fixture',claim:'evidence supports setup'}],
  override:{type:'none',reason:null},decidedBy:'desk-agent',decidedAt:'2026-12-17T15:30:00Z'
 }
 const decisionArtifact=next(ownership,{artifactType:'decision-point-snapshot',payload:decisionPayload})
 decisionArtifact.payloadHash=hash(decisionPayload)
 const {dir,cleanup}=tempMirror()
 try{
  assert.equal(ingestArtifact(dir,ownership).status,'appended')
  assert.equal(ingestArtifact(dir,decisionArtifact).status,'appended')
  const snapshot=mirrorSnapshot(dir)
  const preview=snapshot.recentArtifacts.find(artifact=>artifact.artifactType==='decision-point-snapshot').payloadPreview
  assert.equal(preview.decisionId,'decision-fixture-1')
  assert.equal(preview.action,'enter')
  assert.equal(preview.decisionState,'accepted')
  assert.equal(preview.policyId,'desk-theory-T-FIXTURE')
  assert.equal(preview.policyVersion,2)
  assert.equal(preview.marketEvidenceCount,1)
  assert.equal(preview.inputArtifactCount,1)
  assert.equal(preview.memoryCitationCount,1)
  assert.equal(preview.openPremiumUsd,'120.5')
  assert.equal(preview.positionCount,2)
  assert.equal(preview.openFamilies,'energy')
  assert.equal(preview.overrideType,'none')
  assert.equal(preview.policySchemaHash,'cccccccccccccc')
  assert.equal(Object.hasOwn(preview,'portfolioSnapshot'),false)
  assert.equal(Object.hasOwn(snapshot.recentArtifacts[1],'payload'),false)
 }finally{cleanup()}
})

test('operator controls are curated with control-plane facts and no raw payload copy',()=>{
 const ownership=makeArtifact(0)
 const controlPayload={
  controlId:'control-fixture-1',actor:'operator',action:'pause_entries',fromMode:null,toMode:null,
  entriesPaused:true,automationPaused:false,controlConfigHash:'a'.repeat(64),reasonCode:'autonomy_disabled',createdAt:'2026-12-17T15:00:00Z'
 }
 const controlArtifact=next(ownership,{artifactType:'operator-control-event',payload:controlPayload})
 controlArtifact.payloadHash=hash(controlPayload)
 const {dir,cleanup}=tempMirror()
 try{
  assert.equal(ingestArtifact(dir,ownership).status,'appended')
  assert.equal(ingestArtifact(dir,controlArtifact).status,'appended')
  const snapshot=mirrorSnapshot(dir)
  const preview=snapshot.recentArtifacts.find(artifact=>artifact.artifactType==='operator-control-event').payloadPreview
  assert.equal(preview.controlId,'control-fixture-1')
  assert.equal(preview.actor,'operator')
  assert.equal(preview.action,'pause_entries')
  assert.equal(preview.entriesPaused,true)
  assert.equal(preview.automationPaused,false)
  assert.equal(preview.controlConfigHash,'aaaaaaaaaaaaaa')
  assert.equal(preview.reasonCode,'autonomy_disabled')
  assert.equal(Object.hasOwn(preview,'payload'),false)
  assert.equal(Object.hasOwn(snapshot.recentArtifacts[1],'payload'),false)
 }finally{cleanup()}
})

test('policy versions are curated with registry facts and no raw payload copy',()=>{
 const ownership=makeArtifact(0)
 const policyPayload={
  policyVersion:2,policyId:'desk-theory-T-FIXTURE',theoryId:'T-FIXTURE',
  instrument:{underlying:'XLE',direction:'bearish',structure:{expiration:'2027-01-15',optionType:'put',legs:[{side:'buy',strike:'57.5'},{side:'sell',strike:'55'}]}},
  validity:{validThrough:'2026-12-23T21:00:00Z',registryStateAtCapture:'armed',catalyst:{name:'inventory report'}},
  triggers:[{type:'registry-trigger',rule:{kind:'level_break',level:'58.2',direction:'below',barMinutes:15,confirmations:2}}],
  invalidation:{type:'close_above',level:'59.1'},
  chainGates:[{field:'debit',comparator:'maximum',value:'0.8',sourceConstraint:'maxDebit'}],
  portfolio:{constraints:{onFactorOverlap:'block'},factorTags:['energy'],confidence:'0.74',constraintCoverage:'fixture'},
  lifecycle:{registryCreatedAt:'2026-12-16T13:00:00Z',registryVersionCreatedAt:'2026-12-16T14:30:00Z',previousPolicyHashState:'unavailableInCurrentRegistryRow'},
  operator:{approvalRequired:null,approvedBy:'desk-operator',approvedAt:'2026-12-16T14:00:00Z',approvalSource:'fixture'},
  createdAt:'2026-12-16T14:30:00Z',previousPolicyHash:null
 }
 const policyArtifact=next(ownership,{artifactType:'policy-version',payload:policyPayload})
 policyArtifact.payloadHash=hash(policyPayload)
 const {dir,cleanup}=tempMirror()
 try{
  assert.equal(ingestArtifact(dir,ownership).status,'appended')
  assert.equal(ingestArtifact(dir,policyArtifact).status,'appended')
  const snapshot=mirrorSnapshot(dir)
  const preview=snapshot.recentArtifacts.find(artifact=>artifact.artifactType==='policy-version').payloadPreview
  assert.equal(preview.policyId,'desk-theory-T-FIXTURE')
  assert.equal(preview.policyVersion,2)
  assert.equal(preview.underlying,'XLE')
  assert.equal(preview.registryState,'armed')
  assert.equal(preview.structureLegs,'buy 57.5 / sell 55')
  assert.equal(preview.legCount,2)
  assert.equal(preview.triggerKind,'level_break')
  assert.equal(preview.triggerLevel,'58.2')
  assert.equal(preview.invalidationType,'close_above')
  assert.equal(preview.chainGateCount,1)
  assert.equal(preview.confidence,'0.74')
  assert.equal(preview.factorTags,'energy')
  assert.equal(preview.approvedBy,'desk-operator')
  assert.equal(Object.hasOwn(preview,'instrument'),false)
  assert.equal(Object.hasOwn(preview,'payload'),false)
  assert.equal(Object.hasOwn(snapshot.recentArtifacts[1],'payload'),false)
 }finally{cleanup()}
})

test('semantic payload violations are rejected before persistence',()=>{
 const order=structuredClone(writerArtifacts.find(artifact=>artifact.artifactType==='order-intent'))
 delete order.payload.closeTargets
 order.payloadHash=hash(order.payload)
 assert.throws(()=>verifyArtifact(order),error=>error.reason==='payload-schema-violation')
 const ownership=structuredClone(writerArtifacts[0])
 ownership.payload.event='invented-event'
 ownership.payloadHash=hash(ownership.payload)
 assert.throws(()=>verifyArtifact(ownership),error=>error.reason==='payload-schema-violation')
})

test('canonical JSON recursively sorts keys and verifies payload and chain hashes',()=>{
 const first={z:{y:2,x:1},a:[{d:4,b:3}]}
 const second={a:[{b:3,d:4}],z:{x:1,y:2}}
 assert.equal(canonicalJson(first),canonicalJson(second))
 const artifact=makeArtifact(0)
 assert.equal(verifyArtifact(artifact).artifactHash,hash(Object.fromEntries(Object.entries(artifact).filter(([key])=>key!=='prevArtifactHash'))))
})

test('exact duplicate delivery is idempotent and high-water is durable',()=>{
 const {dir,cleanup}=tempMirror()
 try{
  const artifact=makeArtifact(0)
  assert.equal(ingestArtifact(dir,artifact).status,'appended')
  assert.equal(ingestArtifact(dir,artifact).status,'duplicate')
  assert.equal(jsonl(join(dir,'artifacts.jsonl')).length,1)
  assert.equal(highWater(dir)[0].sequence,0)
  assert.deepEqual(verifyMirror(dir),{ok:true,artifactCount:1,highWater:highWater(dir),unresolvedDivergences:0})
 }finally{cleanup()}
})

test('conflicting reuse of a stream-generation sequence is rejected and audited',()=>{
 const {dir,cleanup}=tempMirror()
 try{
  const original=makeArtifact(0)
  ingestArtifact(dir,original)
  const conflict=makeArtifact(0,null,{payload:ownershipPayload({reasonCode:'conflicting-copy'})})
  assert.throws(()=>ingestArtifact(dir,conflict),error=>error.reason==='sequence-conflict')
  assert.equal(jsonl(join(dir,'artifacts.jsonl')).length,1)
  assert.equal(highWater(dir)[0].sequence,0)
  assert.ok(mirrorEvents(dir).some(event=>event.type==='divergence'&&event.reason==='sequence-conflict'))
  assert.equal(verifyMirror(dir).unresolvedDivergences,1)
 }finally{cleanup()}
})

test('fixture puller resumes strictly after persisted high-water following an outage',async()=>{
 const {dir,root,cleanup}=tempMirror()
 try{
  const file=join(root,'fixture.jsonl')
  const a1=makeArtifact(0)
  const a2=next(a1)
  const a3=next(a2)
  writeFileSync(file,`${JSON.stringify(a1)}\n`)
  const puller=createJsonlFixturePuller(file)
  for(const artifact of await puller.pull())ingestArtifact(dir,artifact)
  writeFileSync(file,[a1,a2,a3].map(JSON.stringify).join('\n')+'\n')
  const resumed=await puller.pull({highWater:highWater(dir)})
  assert.deepEqual(resumed.map(item=>item.sequence),[1,2])
  for(const artifact of resumed)ingestArtifact(dir,artifact)
  assert.equal(highWater(dir)[0].sequence,2)
  assert.equal(verifyMirror(dir).artifactCount,3)
 }finally{cleanup()}
})

test('sequence gaps and hash-chain breaks are explicit and repaired only by verified replay',()=>{
 const {dir,cleanup}=tempMirror()
 try{
  const a1=makeArtifact(0)
  const a2=next(a1)
  const a3=next(a2)
  ingestArtifact(dir,a1)
  assert.throws(()=>ingestArtifact(dir,a3),error=>error.reason==='sequence-gap')
  const broken={...a2,prevArtifactHash:null}
  assert.throws(()=>ingestArtifact(dir,broken),error=>error.reason==='hash-chain-break')
  ingestArtifact(dir,a2)
  ingestArtifact(dir,a3)
  const events=mirrorEvents(dir)
  assert.ok(events.some(event=>event.type==='divergence'&&event.reason==='sequence-gap'))
  assert.ok(events.some(event=>event.type==='divergence'&&event.reason==='hash-chain-break'))
  assert.equal(events.filter(event=>event.type==='reconciliation').length,2)
  assert.equal(verifyMirror(dir).unresolvedDivergences,0)
 }finally{cleanup()}
})

test('tampered payload is rejected and recorded without persisting the artifact',()=>{
 const {dir,cleanup}=tempMirror()
 try{
  const artifact=makeArtifact(0)
  artifact.payload.reasonCode='tampered-copy'
  assert.throws(()=>ingestArtifact(dir,artifact),error=>error.reason==='payload-hash-mismatch')
  assert.equal(existsSync(join(dir,'artifacts.jsonl')),false)
  assert.ok(mirrorEvents(dir).some(event=>event.type==='divergence'&&event.reason==='payload-hash-mismatch'))
 }finally{cleanup()}
})

test('stored journal tampering is detected and surfaced as a divergence',()=>{
 const {dir,cleanup}=tempMirror()
 try{
  ingestArtifact(dir,makeArtifact(0))
  const file=join(dir,'artifacts.jsonl')
  const record=jsonl(file)[0]
  record.artifact.payload.reasonCode='stored-tamper'
  writeFileSync(file,JSON.stringify(record)+'\n')
  assert.throws(()=>verifyMirror(dir),error=>error.reason==='stored-artifact-corruption')
  assert.ok(mirrorEvents(dir).some(event=>event.reason==='stored-artifact-corruption'))
 }finally{cleanup()}
})

test('event journal tampering breaks its sealed event chain',()=>{
 const {dir,cleanup}=tempMirror()
 try{
  const first=makeArtifact(0)
  ingestArtifact(dir,first)
  assert.throws(()=>ingestArtifact(dir,next(next(first))),error=>error.reason==='sequence-gap')
  const file=join(dir,'events.jsonl')
  const events=jsonl(file)
  events[0].reason='rewritten'
  writeFileSync(file,events.map(JSON.stringify).join('\n')+'\n')
  assert.throws(()=>mirrorEvents(dir),error=>error.reason==='event-hash-mismatch')
 }finally{cleanup()}
})

test('new runtime generation gets an independent sequence and hash-chain head',()=>{
 const {dir,cleanup}=tempMirror()
 try{
  ingestArtifact(dir,makeArtifact(0))
  ingestArtifact(dir,makeArtifact(0,null,{runtimeGeneration:8}))
  const watermarks=highWater(dir)
  assert.equal(watermarks.length,2)
  assert.deepEqual(watermarks.map(item=>item.runtimeGeneration).sort(),[7,8])
  assert.ok(mirrorEvents(dir).some(event=>event.type==='generation-start'&&event.runtimeGeneration===8))
 }finally{cleanup()}
})

test('HTTP JSON response adapter consumes injected data only, with mode/account namespace preserved',async()=>{
 const {dir,cleanup}=tempMirror()
 try{
  const artifact=makeArtifact(0)
  const puller=createJsonResponsePuller({json:async()=>({artifacts:[artifact]})})
  const [received]=await puller.pull()
  assert.equal(received.streamId,'paper:acct-opaque-42:orders')
  assert.equal(artifactIdentity(received),artifactIdentity(artifact))
  ingestArtifact(dir,received)
  assert.equal(highWater(dir)[0].streamId,'paper:acct-opaque-42:orders')
 }finally{cleanup()}
})

test('verified redelivery reconciles a prior tampered-copy divergence',()=>{
 const {dir,cleanup}=tempMirror()
 try{
  const artifact=makeArtifact(0)
  ingestArtifact(dir,artifact)
  const tampered=JSON.parse(JSON.stringify(artifact))
  tampered.payload.reasonCode='tampered-copy'
  assert.throws(()=>ingestArtifact(dir,tampered),error=>error.reason==='payload-hash-mismatch')
  assert.equal(mirrorEvents(dir).filter(event=>event.type==='divergence').length,1)
  assert.equal(mirrorEvents(dir).some(event=>event.type==='reconciliation'),false)
  assert.equal(ingestArtifact(dir,artifact).status,'duplicate')
  assert.equal(verifyMirror(dir).unresolvedDivergences,0)
  assert.ok(mirrorEvents(dir).some(event=>event.type==='reconciliation'&&event.method==='verified-replay'))
 }finally{cleanup()}
})

test('an interrupted stale lock acquisition can be reclaimed',()=>{
 const {dir,cleanup}=tempMirror()
 try{
  mkdirSync(dir,{recursive:true})
  const lock=join(dir,'.mirror-lock')
  mkdirSync(lock)
  writeFileSync(join(lock,'owner'),'{incomplete')
  const stale=new Date(Date.now()-31000)
  utimesSync(lock,stale,stale)
  assert.equal(ingestArtifact(dir,makeArtifact(0)).status,'appended')
 }finally{cleanup()}
})


test('mirror snapshot summarizes verified chains without exposing artifact payloads',()=>{
 const {dir,cleanup}=tempMirror()
 try{
  const first=makeArtifact(0,null,{payload:ownershipPayload({runtimeId:'payload-content-not-exported'})})
  const second=next(first,{artifactType:'broker-order-transition',payload:payloadFor('broker-order-transition')})
  ingestArtifact(dir,first)
  ingestArtifact(dir,second)
  const snapshot=mirrorSnapshot(dir)
  assert.equal(snapshot.ok,true)
  assert.equal(snapshot.artifactCount,2)
  assert.equal(snapshot.unresolvedDivergences,0)
  assert.equal(snapshot.highWater[0].sequence,1)
  assert.equal(snapshot.generations[0].artifactCount,2)
  assert.equal(snapshot.generations[0].artifactTypes['runtime-ownership-event'],1)
  assert.equal(snapshot.generations[0].artifactTypes['broker-order-transition'],1)
  assert.deepEqual(snapshot.recentArtifacts.map(artifact=>artifact.artifactType),['runtime-ownership-event','broker-order-transition'])
  assert.equal(Object.hasOwn(snapshot.recentArtifacts[0],'payload'),false)
  assert.equal(JSON.stringify(snapshot).includes('payload-content-not-exported'),false)
  assert.equal(snapshot.recentArtifacts[0].payloadPreview.event,'start')
  assert.equal(Object.hasOwn(snapshot.recentArtifacts[0].payloadPreview,'runtimeId'),false)
  assert.equal(Object.hasOwn(snapshot.recentArtifacts[0].payloadPreview,'accountFingerprint'),false)
  assert.equal(snapshot.recentArtifacts[1].payloadPreview.state,'queued')
  assert.equal(snapshot.recentArtifacts[1].artifactHash,verifyArtifact(second).artifactHash)
 }finally{cleanup()}
})

test('empty mirror snapshot is truthful rather than synthetic',()=>{
 const {dir,cleanup}=tempMirror()
 try{
  const snapshot=mirrorSnapshot(dir)
  assert.equal(snapshot.ok,true)
  assert.equal(snapshot.artifactCount,0)
  assert.deepEqual(snapshot.highWater,[])
  assert.deepEqual(snapshot.generations,[])
  assert.deepEqual(snapshot.recentArtifacts,[])
  assert.equal(snapshot.unresolvedDivergences,0)
 }finally{cleanup()}
})

test('contract v1 rejects a nonzero generation start and unknown artifact types',()=>{
 const {dir,cleanup}=tempMirror()
 try{
  assert.throws(()=>ingestArtifact(dir,makeArtifact(1)),error=>error.reason==='sequence-gap')
  assert.throws(()=>ingestArtifact(dir,makeArtifact(0,null,{artifactType:'order-update'})),error=>error.reason==='invalid-envelope')
 }finally{cleanup()}
})

test('secret, account, and token keys are rejected and never persisted; economic decimals are strings',()=>{
 const {dir,cleanup}=tempMirror()
 try{
  const safe=makeArtifact(0,null,{payload:ownershipPayload({accountFingerprint:'fingerprint-allowed'})})
  ingestArtifact(dir,safe)
  const unsafe=makeArtifact(1,verifyArtifact(safe).artifactHash,{payload:{apiKey:'do-not-store',amount:'1.00'}})
  assert.throws(()=>ingestArtifact(dir,unsafe),error=>error.reason==='unsafe-field')
  const numeric=makeArtifact(1,verifyArtifact(safe).artifactHash,{payload:{amount:1.25}})
  assert.throws(()=>ingestArtifact(dir,numeric),error=>error.reason==='economic-number')
  const persisted=[...jsonl(join(dir,'artifacts.jsonl')),...jsonl(join(dir,'events.jsonl'))]
  assert.deepEqual(allKeys(persisted).filter(key=>key!=='accountFingerprint'&&/(?:secret|account|token|credential|password|api[_-]?key|access[_-]?key|private[_-]?key|authorization)/i.test(key)),[])
  assert.equal(JSON.stringify(persisted).includes('do-not-store'),false)
  assert.equal(highWater(dir)[0].streamId,'paper:acct-opaque-42:orders')
 }finally{cleanup()}
})
