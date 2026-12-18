import assert from 'node:assert/strict'
import test from 'node:test'
import {kalshiMakerAdapter} from '../edge-lab/strategies.mjs'

test('submission latency stress conservatively excludes too-fast first-through evidence',()=>{
 const row={at:'2026-01-01T00:00:00Z',ticker:'T',yesPrice:.8,bestNoBidCents:40,fairProbability:.2,volatilityPerSecond:.00005,settledYes:false,noFillEvidence:'through',bestNoBidQuantity:5,noFillQuantityAtBidObserved:15,noFillAt:'2026-01-01T00:00:03Z',secondsToClose:600}
 const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null})
 assert.equal(adapter.evaluate([row]).trades,1)
 const stressed=adapter.evaluate([row],{stress:{fillLatencySeconds:5}})
 assert.equal(stressed.trades,0)
 assert.equal(stressed.diagnostics.fillLatencyExcluded,1)
 assert.equal(adapter.evaluate([{...row,noFillAt:'2026-01-01T00:00:05Z'}],{stress:{fillLatencySeconds:5}}).trades,1)
})
