import assert from 'node:assert/strict'
import test from 'node:test'
import {kalshiMakerAdapter} from '../edge-lab/strategies.mjs'

function row(overrides){return {at:'2026-01-01T00:00:00Z',ticker:'T',yesPrice:.4,bestNoBidCents:80,fairProbability:.72,volatilityPerSecond:.00005,settledYes:true,...overrides}}

test('strict trade-through evidence is required when fill evidence exists',()=>{
 const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,entrySides:'both'})
 const through=adapter.evaluate([row({yesFillEvidence:'through',bestYesBidQuantity:5,yesFillQuantityAtBidObserved:15})])
 assert.equal(through.trades,1)
 assert.equal(through.diagnostics.fillEligibleTrades,1)
 const touched=adapter.evaluate([row({yesFillEvidence:'touched-only'})])
 assert.equal(touched.trades,0)
 assert.equal(touched.diagnostics.fillTouchedOnly,1)
 const none=adapter.evaluate([row({yesFillEvidence:'none'})])
 assert.equal(none.trades,0)
 assert.equal(none.diagnostics.fillNone,1)
})

test('legacy rows without tape evidence remain explicitly idealized instead of being silently discarded',()=>{
 const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,entrySides:'both'})
 const metrics=adapter.evaluate([row({})])
 assert.equal(metrics.trades,1)
 assert.equal(metrics.diagnostics.fillEvidenceRows,0)
})

test('mixed evidence fails closed for rows missing side-specific tape evidence',()=>{
 const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,entrySides:'both'})
 const metrics=adapter.evaluate([row({yesFillEvidence:'none'}),row({ticker:'T2'})])
 assert.equal(metrics.trades,0)
 assert.equal(metrics.diagnostics.fillUnmeasured,1)
})
