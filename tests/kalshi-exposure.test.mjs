import assert from 'node:assert/strict'
import test from 'node:test'
import {kalshiMakerAdapter} from '../edge-lab/strategies.mjs'

test('kalshi diagnostics expose concurrent positions and capital at risk',()=>{
 const rows=[
  {at:'2026-01-01T00:00:00Z',ticker:'A',yesPrice:.8,bestNoBidCents:40,fairProbability:.2,settledYes:false,secondsToClose:600},
  {at:'2026-01-01T00:01:00Z',ticker:'B',yesPrice:.8,bestNoBidCents:40,fairProbability:.2,settledYes:false,secondsToClose:600},
  {at:'2026-01-01T00:12:00Z',ticker:'C',yesPrice:.8,bestNoBidCents:40,fairProbability:.2,settledYes:false,secondsToClose:-10}
 ]
 const metrics=kalshiMakerAdapter({entrySides:'both'}).evaluate(rows)
 assert.equal(metrics.diagnostics.maxConcurrentPositions,2)
 assert.equal(metrics.diagnostics.maxConcurrentCapitalAtRisk,8.2)
})
