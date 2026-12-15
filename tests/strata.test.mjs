import test from 'node:test'
import assert from 'node:assert/strict'
import {coachReview,gradeTrip,strataReport,theoryNote} from '../strata.mjs'

const trips=[
 {theoryId:'T-1',underlying:'TLT',strategy:'long_put',mode:'live',outcome:'win',netPnlUsd:20,r:.5,exitReason:'profit',evidence:'broker-filled-close',attribution:{thesisUsd:10,timingUsd:5,exitUsd:5,haircutUsd:0},thesis:'rates hedge'},
 {theoryId:'T-2',underlying:'XLE',strategy:'long_call_spread',mode:'live',outcome:'loss',netPnlUsd:-15,r:-.2,exitReason:'invalidation',evidence:'broker-filled-close',brokerVerified:true,attribution:{thesisUsd:-5,timingUsd:-5,exitUsd:-5,haircutUsd:0},thesis:'energy breakout'},
 {theoryId:'T-3',underlying:'XLE',strategy:'long_call_spread',mode:'live',outcome:'loss',netPnlUsd:-10,r:-.1,exitReason:'invalidation',evidence:'broker-filled-close',brokerVerified:true,attribution:{thesisUsd:-3,timingUsd:-4,exitUsd:-3,haircutUsd:0},thesis:'energy breakout'}
]
test('strata grades trades and derives a review-only coach proposal',()=>{
 assert.equal(gradeTrip(trips[0]),'A')
 assert.equal(gradeTrip(trips[2]),'C')
 const report=strataReport({attribution:{trips,summary:{count:3,wins:1,losses:2}},expectancy:{verdicts:[{strategy:'long_call_spread',verdict:'insufficient-sample'}]}})
 assert.equal(report.trips.length,3)
 assert.match(report.coach.proposal,/Pause fresh XLE long_call_spread/)
 assert.match(report.coach.verdict,/formal verdict insufficient-sample/)
 assert.equal(report.coach.autoApply,false)
})

test('unverified close intents do not drive coach proposals',()=>{
 const unverified=trips.map(trip=>({...trip,brokerVerified:false,evidence:'unconfirmed-close-intent reconstructed for audit'}))
 const report=strataReport({attribution:{trips:unverified,summary:{count:3}}})
 assert.equal(report.coach.verdict,'insufficient-evidence')
})

test('theory notes link every trade with attribution evidence',()=>{
 const note=theoryNote('T-2',strataReport({attribution:{trips}}).trips)
 assert.match(note,/# Theory T-2/)
 assert.match(note,/grade C/)
 assert.match(note,/attribution: thesis/)
 assert.equal(theoryNote('missing',trips),null)
})
