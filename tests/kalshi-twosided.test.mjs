import assert from 'node:assert/strict'
import test from 'node:test'
import {kalshiMakerAdapter} from '../edge-lab/strategies.mjs'

test('kalshi candidate trades both underpriced sides and compares against yes-only incumbent',()=>{
 const rows=[
  {at:'2026-01-01T00:00:00Z',ticker:'Y',yesPrice:.4,bestNoBidCents:80,fairProbability:.72,settledYes:true},
  {at:'2026-01-01T00:01:00Z',ticker:'N',yesPrice:.8,bestNoBidCents:40,fairProbability:.28,settledYes:false}
 ]
 const adapter=kalshiMakerAdapter({entrySides:'both'})
 const decisions=adapter.decisions(rows)
 assert.deepEqual(decisions.map(row=>row.side),['yes','no'])
 const metrics=adapter.evaluate(rows)
 assert.equal(metrics.trades,2)
 assert.equal(metrics.netPnl,11.8)
 assert.equal(metrics.diagnostics.yesTrades,1)
 assert.equal(metrics.diagnostics.noTrades,1)
 assert.equal(metrics.diagnostics.yesNetPnl,5.9)
 assert.equal(metrics.diagnostics.noNetPnl,5.9)
 const incumbentMetrics=adapter.incumbent.evaluate(rows)
 assert.equal(incumbentMetrics.trades,1)
 assert.equal(incumbentMetrics.netPnl,5.9)
 assert.ok(metrics.netPnl>incumbentMetrics.netPnl)
})

test('missing no-bid truth skips no-side rather than fabricating a complement',()=>{
 const rows=[{at:'2026-01-01T00:00:00Z',yesPrice:.8,fairProbability:.1,settledYes:false}]
 const adapter=kalshiMakerAdapter({entrySides:'both'})
 assert.equal(adapter.decisions(rows).length,0)
 assert.equal(adapter.evaluate(rows).trades,0)
})

test('default kalshi candidate is NO-side only because YES calibration is adverse',()=>{
 const rows=[
  {at:'2026-01-01T00:00:00Z',ticker:'Y',yesPrice:.4,bestNoBidCents:80,fairProbability:.72,settledYes:true},
  {at:'2026-01-01T00:01:00Z',ticker:'N',yesPrice:.8,bestNoBidCents:40,fairProbability:.28,settledYes:false}
 ]
 const adapter=kalshiMakerAdapter()
 assert.deepEqual(adapter.decisions(rows).map(row=>row.side),['no'])
})
