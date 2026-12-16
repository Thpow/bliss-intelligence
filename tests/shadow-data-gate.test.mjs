import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,utimesSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {shadowDataGateSnapshot} from '../corpus/shadow-data-gate.mjs'

const coverageRow={theoryId:'T1',inputKind:'market',expectedCompletedDays:20,measuredDays:19,capturedDays:15,unmeasuredDays:1,measurementCoverageRatio:.95,capturedCoverageRatio:.75,measurementSufficient:true,capturedSufficient:true}
const fixture={measurement:{inputMeasurementCoverageRatio:.95,inputCapturedCoverageRatio:.75,sparseCoverageDates:['2026-12-01'],unmeasuredDates:['2026-12-02'],inputCoverage:[coverageRow]},rungOneDataGate:{hiddenGateReady:false,inputCoverageSufficient:true,theoryCoverageSufficient:false,dataLayerReady:false,zeroEvaluableRatio:.25}}
function temp(t){const dir=mkdtempSync(join(tmpdir(),'shadow-gate-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return join(dir,'fixture.json')}

test('shadow data gate fixture is projected, bounded, and explicitly fixture only',t=>{
 const file=temp(t),now=Date.now()
 writeFileSync(file,JSON.stringify(fixture));utimesSync(file,now/1000,now/1000)
 const result=shadowDataGateSnapshot(file,{now})
 assert.equal(result.state,'fixture');assert.equal(result.source,'fixture')
 assert.deepEqual(result.data.measurement,fixture.measurement)
 assert.deepEqual(result.data.rungOneDataGate,fixture.rungOneDataGate)
 writeFileSync(file,JSON.stringify({...fixture,measurement:{...fixture.measurement,inputMeasurementCoverageRatio:2}}))
 assert.equal(shadowDataGateSnapshot(file,{now}).state,'unavailable')
 writeFileSync(file,JSON.stringify({...fixture,measurement:{...fixture.measurement,inputCoverage:[{date:'wrong-shape',coverageRatio:.5}]}}))
 assert.equal(shadowDataGateSnapshot(file,{now}).state,'unavailable')
})

test('null zero-evaluable ratio is truthful unknown, not malformed readiness',t=>{
 const file=temp(t),now=Date.now()
 writeFileSync(file,JSON.stringify({...fixture,rungOneDataGate:{...fixture.rungOneDataGate,zeroEvaluableRatio:null}}))
 const result=shadowDataGateSnapshot(file,{now})
 assert.equal(result.state,'fixture')
 assert.equal(result.data.rungOneDataGate.zeroEvaluableRatio,null)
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
 for(const needle of ['shadowDataGatePanel','inputMeasurementCoverageRatio','inputCapturedCoverageRatio','sparseCoverageDates','unmeasuredDates','inputCoverage','hiddenGateReady','inputCoverageSufficient','theoryCoverageSufficient','dataLayerReady','zeroEvaluableRatio','FIXTURE ONLY','UNAVAILABLE','STALE FIXTURE','NO LIVE BROKER READINESS CLAIM','sasConnectorBridge','connectorbridge','hash-chain replication','read-only projection'])assert.ok(app.includes(needle),needle)
 assert.ok(server.includes("path==='/sas-shadow-data-gate'"))
})
