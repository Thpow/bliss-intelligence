import assert from 'node:assert/strict'
import test from 'node:test'
import {kalshiMakerAdapter} from '../edge-lab/strategies.mjs'

test('kalshi candidate trades both underpriced sides and compares against yes-only incumbent',()=>{
 const rows=[
  {at:'2026-01-01T00:00:00Z',ticker:'Y',yesPrice:.4,bestNoBidCents:80,fairProbability:.72,volatilityPerSecond:.00005,settledYes:true},
  {at:'2026-01-01T00:01:00Z',ticker:'N',yesPrice:.8,bestNoBidCents:40,fairProbability:.28,volatilityPerSecond:.00005,settledYes:false}
 ]
 const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,entrySides:'both'})
 const decisions=adapter.decisions(rows)
 assert.deepEqual(decisions.map(row=>row.side),['yes','no'])
 const metrics=adapter.evaluate(rows)
 assert.equal(metrics.trades,2)
 assert.equal(metrics.netPnl,12)
 assert.equal(metrics.diagnostics.yesTrades,1)
 assert.equal(metrics.diagnostics.noTrades,1)
 assert.equal(metrics.diagnostics.yesNetPnl,6)
 assert.equal(metrics.diagnostics.noNetPnl,6)
 const incumbentMetrics=adapter.incumbent.evaluate(rows)
 assert.equal(incumbentMetrics.trades,1)
 assert.equal(incumbentMetrics.netPnl,6)
 assert.ok(metrics.netPnl>incumbentMetrics.netPnl)
})

test('missing no-bid truth skips no-side rather than fabricating a complement',()=>{
 const rows=[{at:'2026-01-01T00:00:00Z',yesPrice:.8,fairProbability:.1,volatilityPerSecond:.00005,settledYes:false}]
 const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,entrySides:'both'})
 assert.equal(adapter.decisions(rows).length,0)
 assert.equal(adapter.evaluate(rows).trades,0)
})

test('default kalshi candidate is NO-side only because YES calibration is adverse',()=>{
 const rows=[
  {at:'2026-01-01T00:00:00Z',ticker:'Y',yesPrice:.4,bestNoBidCents:80,fairProbability:.72,volatilityPerSecond:.00005,settledYes:true},
  {at:'2026-01-01T00:01:00Z',ticker:'N',yesPrice:.8,bestNoBidCents:60,fairProbability:.2,volatilityPerSecond:.00005,settledYes:false,secondsToClose:600,preEntryFlow:{horizon30:{trades:100}}}
 ]
 const adapter=kalshiMakerAdapter()
 assert.deepEqual(adapter.decisions(rows).map(row=>row.side),['no'])
})


test('base kalshi maker economics use zero plain-quadratic maker fee while stress applies rounded quadratic fees',()=>{
 const rows=[{at:'2026-01-01T00:00:00Z',ticker:'Y',yesPrice:.4,fairProbability:.72,volatilityPerSecond:.00005,settledYes:true}]
 const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,entrySides:'yes'})
 assert.equal(adapter.evaluate(rows).netPnl,6)
 const stressed=adapter.evaluate(rows,{stress:{makerFeeCoefficient:.0175}})
 assert.equal(stressed.netPnl,5.95)
})
