import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {evaluateUnificationCockpit} from '../tools/verify-unification-cockpit.mjs'

const now=Date.now()
const isoMinutesAgo=min=>new Date(now-min*60000).toISOString()
function fixture(){
 return {
  unification:{authorityBoundary:'observation-only reconciliation; WWV remains sole live broker mutation authority',wwvReconciliation:{passed:true,checks:{positionCounts:{spreads:1,flatPositions:0,reconstructedTotal:1},workingOrderCounts:{positions:0},orderLedger:{rowCount:9},registry:{armedCount:11}},evidence:{spreads:[{}],armedTheories:[{}],recentOrders:[{}]}},shadowRestore:{passed:true},parallelSoak:{passed:true},watcherHealth:{pass:true},backup:{state:'present',createdAtUtc:isoMinutesAgo(30),snapshot:'backup'},journal:{state:'present',modifiedAt:isoMinutesAgo(20),file:'2026-12-19.md'}},
  stateCore:{desk:{date:isoMinutesAgo(1)}},
  artifactMirror:{artifactCount:0,unresolvedDivergences:0},
  geoState:{desk:{events:[],eventCount:0}},
  shadowDataGate:{state:'fixture',data:{rungOneDataGate:{hiddenGateReady:false,inputCoverageSufficient:false,theoryCoverageSufficient:false,dataLayerReady:false}}}
 }
}

test('cockpit verification passes complete truthful inspection surfaces',()=>{
 const result=evaluateUnificationCockpit(fixture())
 assert.deepEqual(result.errors,[])
 assert.equal(result.checks.openPositions,1)
})

test('cockpit verification rejects stale evidence, secret exposure, and filled-order exposure confusion',()=>{
 const bad=fixture()
 bad.unification.backup.createdAtUtc=isoMinutesAgo(2000)
 bad.unification.wwvReconciliation.checks.workingOrderCounts.positions=9
 bad.stateCore.secretToken='x'
 bad.shadowDataGate.data=null
 const errors=evaluateUnificationCockpit(bad).errors.join('\n')
 assert.match(errors,/backup is stale/)
 assert.match(errors,/filled order ledger/)
 assert.match(errors,/secret-like object keys/)
 assert.match(errors,/shadow data gate evidence/)
})


test('embedded event-stream proxy handles stream errors without process crash',()=>{
 const source=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 assert.match(source,/upstreamBody\.on\('error',\(\)=>res\.destroy\(\)\)/)
 assert.match(source,/res\.on\('error',\(\)=>upstreamBody\.destroy\(\)\)/)
 assert.match(source,/res\.on\('close',\(\)=>upstreamBody\.destroy\(\)\)/)
})
