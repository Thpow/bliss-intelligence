import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,utimesSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {shadowDataGateSnapshot} from '../corpus/shadow-data-gate.mjs'

const coverageRow={theoryId:'T1',inputKind:'market',expectedCompletedDays:20,measuredDays:19,capturedDays:15,unmeasuredDays:1,measurementCoverageRatio:.95,capturedCoverageRatio:.75,measurementSufficient:true,capturedSufficient:true,notYetApplicable:false,firstEligibleDay:null}
const runtimeHealth={schemaVersion:1,scope:'current-runtime',status:'degraded',currentlyDegraded:false,coverageLossObserved:true,degraded:true,cyclesStarted:64,cyclesCompleted:64,cycleFailures:0,cycleConsecutiveFailures:0,lastCycleErrorKind:null,lastCycleFailureAt:null,overlapSkips:0,decisionEventsInserted:1,decisionDuplicates:63,decisionWriteFailures:0,decisionWriteConsecutiveFailures:0,lastDecisionWriteErrorKind:null,lastDecisionWriteFailureAt:null,measurementObservationsEnqueued:17,measurementObservationsWritten:17,measurementObservationsDroppedFull:47,measurementObservationsDroppedClosed:0,measurementWriteFailures:0,measurementWriteConsecutiveFailures:0,lastMeasurementWriteErrorKind:null,lastMeasurementWriteFailureAt:null}
const fixture={measurement:{inputMeasurementCoverageRatio:.95,inputCapturedCoverageRatio:.75,sparseCoverageDates:['2026-12-01'],unmeasuredDates:['2026-12-02'],inputCoverage:[coverageRow]},rungOneDataGate:{hiddenGateReady:false,inputCoverageSufficient:true,theoryCoverageSufficient:false,dataLayerReady:false,zeroEvaluableRatio:.25}}
function temp(t){const dir=mkdtempSync(join(tmpdir(),'shadow-gate-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return join(dir,'fixture.json')}

test('shadow data gate fixture is projected, bounded, and explicitly fixture only',t=>{
 const file=temp(t),now=Date.now()
 writeFileSync(file,JSON.stringify(fixture));utimesSync(file,now/1000,now/1000)
 const result=shadowDataGateSnapshot(file,{now})
 assert.equal(result.state,'fixture');assert.equal(result.source,'fixture')
 assert.deepEqual(result.data.measurement,fixture.measurement)
 assert.deepEqual(result.data.rungOneDataGate,fixture.rungOneDataGate)
 assert.equal(result.data.runtimeHealth,null)
 writeFileSync(file,JSON.stringify({...fixture,measurement:{...fixture.measurement,inputMeasurementCoverageRatio:2}}))
 assert.equal(shadowDataGateSnapshot(file,{now}).state,'unavailable')
 writeFileSync(file,JSON.stringify({...fixture,measurement:{...fixture.measurement,inputCoverage:[{date:'wrong-shape',coverageRatio:.5}]}}))
 assert.equal(shadowDataGateSnapshot(file,{now}).state,'unavailable')
})

test('replicated service evidence is labeled current observation evidence, not a fake fixture',t=>{
 const file=temp(t),now=Date.now()
 writeFileSync(file,JSON.stringify(fixture));utimesSync(file,now/1000,now/1000)
 const result=shadowDataGateSnapshot(file,{now,provenance:'replicated-service-evidence'})
 assert.equal(result.state,'current')
 assert.equal(result.source,'replicated-service-evidence')
 assert.equal(result.data.rungOneDataGate.dataLayerReady,false)
})

test('zero-denominator inapplicable future theory truth remains available',t=>{
 const file=temp(t),now=Date.now()
 const futureRow={theoryId:'T2',inputKind:'market',expectedCompletedDays:0,measuredDays:0,capturedDays:0,unmeasuredDays:0,measurementCoverageRatio:null,capturedCoverageRatio:null,measurementSufficient:null,capturedSufficient:null,notYetApplicable:true,firstEligibleDay:'2026-12-17'}
 const futureFixture={
  measurement:{inputMeasurementCoverageRatio:null,inputCapturedCoverageRatio:null,expectedInputSlots:0,measuredInputSlots:0,capturedInputSlots:0,unmeasuredInputSlots:0,neverMeasuredTheoryIds:[],notYetExpectedTheoryIds:['T2'],sparseCoverageDates:[],unmeasuredDates:[],inputCoverage:[futureRow]},
  rungOneDataGate:{hiddenGateReady:false,inputCoverageSufficient:false,theoryCoverageSufficient:false,notYetExpectedTheoryCount:1,dataLayerReady:false,zeroEvaluableRatio:null},
 }
 writeFileSync(file,JSON.stringify(futureFixture));utimesSync(file,now/1000,now/1000)
 const result=shadowDataGateSnapshot(file,{now})
 assert.equal(result.state,'fixture')
 assert.equal(result.data.measurement.inputMeasurementCoverageRatio,null)
 assert.equal(result.data.measurement.expectedInputSlots,0)
 assert.deepEqual(result.data.measurement.notYetExpectedTheoryIds,['T2'])
 assert.equal(result.data.measurement.inputCoverage[0].notYetApplicable,true)
 assert.equal(result.data.measurement.inputCoverage[0].measurementCoverageRatio,null)
 assert.equal(result.data.rungOneDataGate.notYetExpectedTheoryCount,1)
})

test('null zero-evaluable ratio is truthful unknown, not malformed readiness',t=>{
 const file=temp(t),now=Date.now()
 writeFileSync(file,JSON.stringify({...fixture,rungOneDataGate:{...fixture.rungOneDataGate,zeroEvaluableRatio:null}}))
 const result=shadowDataGateSnapshot(file,{now})
 assert.equal(result.state,'fixture')
 assert.equal(result.data.rungOneDataGate.zeroEvaluableRatio,null)
})

test('current runtime health is preserved when valid and malformed health invalidates the fixture',t=>{
 const file=temp(t),now=Date.now()
 writeFileSync(file,JSON.stringify({...fixture,runtimeHealth}))
 const result=shadowDataGateSnapshot(file,{now})
 assert.equal(result.state,'fixture')
 assert.deepEqual(result.data.runtimeHealth,runtimeHealth)
 assert.equal(result.data.runtimeHealth.measurementObservationsDroppedFull,47)
 writeFileSync(file,JSON.stringify({...fixture,runtimeHealth:{...runtimeHealth,measurementObservationsDroppedFull:-1}}))
 assert.equal(shadowDataGateSnapshot(file,{now}).state,'unavailable')
 writeFileSync(file,JSON.stringify({...fixture,runtimeHealth:{...runtimeHealth,status:'healthy'}}))
 assert.equal(shadowDataGateSnapshot(file,{now}).state,'unavailable')
 writeFileSync(file,JSON.stringify({...fixture,runtimeHealth:{...runtimeHealth,lastMeasurementWriteFailureAt:'not-a-time'}}))
 assert.equal(shadowDataGateSnapshot(file,{now}).state,'unavailable')
})

test('missing, malformed, and old fixture states are never reported as ready',t=>{
 const file=temp(t),now=Date.now()
 assert.equal(shadowDataGateSnapshot(file,{now}).state,'unavailable')
 writeFileSync(file,'{')
 assert.equal(shadowDataGateSnapshot(file,{now}).state,'unavailable')
 writeFileSync(file,JSON.stringify(fixture));const old=new Date(now-6*60*1000);utimesSync(file,old,old)
 assert.equal(shadowDataGateSnapshot(file,{now}).state,'stale')
 const future=new Date(now+60*1000);utimesSync(file,future,future)
 assert.equal(shadowDataGateSnapshot(file,{now}).state,'unavailable')
})

test('oversize fixture input is unavailable rather than read into the cockpit',t=>{
 const file=temp(t),now=Date.now()
 writeFileSync(file,`{"measurement":${JSON.stringify(fixture.measurement)},"rungOneDataGate":${JSON.stringify(fixture.rungOneDataGate)},"pad":"${'x'.repeat(1024*1024)}"}`)
 assert.equal(shadowDataGateSnapshot(file,{now}).state,'unavailable')
})

test('evidence cockpit renders fixture-only shadow gate truth with unavailable and stale labels',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 for(const needle of ['shadowDataGatePanel','inputMeasurementCoverageRatio','inputCapturedCoverageRatio','sparseCoverageDates','unmeasuredDates','inputCoverage','not yet applicable — zero completed eligible days','no applicable slots','hiddenGateReady','inputCoverageSufficient','theoryCoverageSufficient','dataLayerReady','zeroEvaluableRatio','FIXTURE ONLY','UNAVAILABLE','STALE FIXTURE','LIVE-REPLICATED','NO LIVE BROKER READINESS CLAIM','NO EXECUTION AUTHORITY','sasConnectorBridge','connectorbridge','hash-chain replication','read-only projection','shadowRuntimeHealthPanel','runtimehealth','loud queue drops','coverage loss observed','current-runtime counters'])assert.ok(app.includes(needle),needle)
 assert.ok(server.includes("path==='/sas-shadow-data-gate'"))
})
