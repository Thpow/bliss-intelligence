import assert from 'node:assert/strict'
import test from 'node:test'
import {kalshiMakerAdapter} from '../edge-lab/strategies.mjs'

test('kalshi diagnostics expose concurrent positions and capital at risk',()=>{
 const rows=[
  {at:'2026-01-01T00:00:00Z',ticker:'A',symbol:'BTC',yesPrice:.8,bestNoBidCents:40,fairProbability:.2,volatilityPerSecond:.00005,settledYes:false,secondsToClose:600},
  {at:'2026-01-01T00:01:00Z',ticker:'B',symbol:'BTC',yesPrice:.8,bestNoBidCents:40,fairProbability:.2,volatilityPerSecond:.00005,settledYes:false,secondsToClose:600},
  {at:'2026-01-01T00:12:00Z',ticker:'C',symbol:'ETH',yesPrice:.8,bestNoBidCents:40,fairProbability:.2,volatilityPerSecond:.00005,settledYes:false,secondsToClose:-10}
 ]
 const metrics=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,entrySides:'both'}).evaluate(rows)
 assert.equal(metrics.diagnostics.maxConcurrentPositions,2)
 assert.equal(metrics.diagnostics.maxConcurrentCapitalAtRisk,8)
 assert.equal(metrics.diagnostics.maxConcurrentBTCCapitalAtRisk,8)
})


test('kalshi diagnostics expose visible depth capacity without treating it as availability proof',()=>{
 const rows=[
  {at:'2026-01-01T00:00:00Z',ticker:'A',yesPrice:.8,bestNoBidCents:40,bestNoBidQuantity:5,fairProbability:.2,volatilityPerSecond:.00005,settledYes:false,secondsToClose:600},
  {at:'2026-01-01T00:01:00Z',ticker:'B',yesPrice:.8,bestNoBidCents:40,bestNoBidQuantity:100,fairProbability:.2,volatilityPerSecond:.00005,settledYes:false,secondsToClose:600}
 ]
 const metrics=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,entrySides:'no'}).evaluate(rows)
 assert.equal(metrics.diagnostics.depthMeasuredTrades,2)
 assert.equal(metrics.diagnostics.depthBelowModeledContracts,1)
 assert.equal(metrics.diagnostics.depthMinContracts,5)
 assert.equal(metrics.diagnostics.depthMedianContracts,52.5)
})
