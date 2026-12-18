import assert from 'node:assert/strict'
import test from 'node:test'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {defaultEdgeAdapters,kalshiMakerAdapter} from '../edge-lab/strategies.mjs'
import {runEdgeLab} from '../edge-lab/harness.mjs'
import {readEntries} from '../corpus/sealed.mjs'

test('kalshi diagnostics expose calibration gap and unique-market truth',()=>{
 const mark=bid=>({yes:{plus30:{bidCents:bid},plus60:{bidCents:44},plus120:null}})
 const rows=[
  {at:'2026-01-01T00:00:00Z',ticker:'A',yesPrice:.4,fairProbability:.55,settledYes:false,postEntryMarks:mark(36),volatilityPerSecond:.00008,yesFillEvidence:'through',bestYesBidQuantity:50,yesFillQuantityAtBidObserved:20,yesFillThroughTradeQuantity:5},
  {at:'2026-01-01T00:01:00Z',ticker:'A',yesPrice:.4,fairProbability:.55,settledYes:false,postEntryMarks:mark(36),volatilityPerSecond:.00008,yesFillEvidence:'through',bestYesBidQuantity:50,yesFillQuantityAtBidObserved:20,yesFillThroughTradeQuantity:5},
  {at:'2026-01-02T00:00:00Z',ticker:'B',yesPrice:.4,fairProbability:.55,settledYes:true,postEntryMarks:mark(36),volatilityPerSecond:.00018,yesFillEvidence:'through',bestYesBidQuantity:50,yesFillQuantityAtBidObserved:20,yesFillThroughTradeQuantity:5}
 ]
 const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,maxOpenPositionsPerMarket:Infinity,entrySides:'both',maxVolatilityPerSecond:null})
 const metrics=adapter.evaluate(rows)
 assert.equal(metrics.diagnostics.calibrationGap,.21666666666666673)
 assert.equal(metrics.diagnostics.uniqueMarkets,2)
 assert.equal(metrics.diagnostics.uniqueMarketWinRate,.5)
 assert.equal(metrics.diagnostics.uniqueMarketCalibrationGap,.050000000000000044)
 assert.equal(metrics.diagnostics.utcDays,2)
 assert.equal(metrics.diagnostics.negativeUtcDays,1)
 assert.equal(metrics.diagnostics.positiveUtcDays,1)
 assert.ok(metrics.diagnostics.worstUtcDayNet<0)
 assert.ok(metrics.diagnostics.bestUtcDayNet>0)
 assert.equal(metrics.diagnostics.maxConcurrentPositions,0)
 assert.equal(metrics.diagnostics.maxConcurrentCapitalAtRisk,0)
 assert.ok(Number.isFinite(metrics.diagnostics.expectancyTStat))
 assert.ok(Number.isFinite(metrics.diagnostics.utcDayExpectancyTStat))
 assert.equal(metrics.diagnostics.postEntry30MeasuredTrades,3)
 assert.ok(Math.abs(metrics.diagnostics.postEntry30MeanDeltaCents+4)<1e-8)
 assert.equal(metrics.diagnostics.postEntry30AdverseRatio,1)
 assert.ok(Math.abs(metrics.diagnostics.postEntry60MeanDeltaCents-4)<1e-8)
 assert.equal(metrics.diagnostics.postEntry60AdverseRatio,0)
 assert.equal(metrics.diagnostics.postEntry120MeasuredTrades,0)
 assert.equal(metrics.diagnostics.postEntry120MeanDeltaCents,null)
 assert.equal(metrics.diagnostics.volatilityMeasuredTrades,3)
 assert.equal(metrics.diagnostics.volatilityMedianPerSecond,.00008)
 assert.equal(metrics.diagnostics.lowVolatilityTrades,2)
 assert.equal(metrics.diagnostics.highVolatilityTrades,1)
 assert.ok(metrics.diagnostics.lowVolatilityNetPnl<0)
 assert.ok(metrics.diagnostics.highVolatilityNetPnl>0)
 assert.ok(metrics.diagnostics.volatilityRegimeNetGap<0)
 assert.equal(metrics.diagnostics.tapeCoverageMeasuredTrades,3)
 assert.ok(Math.abs(metrics.diagnostics.tapeCoverageLowerMedian-20/60)<1e-8)
 assert.ok(Math.abs(metrics.diagnostics.tapeCoverageUpperMedian-25/60)<1e-8)
 assert.equal(metrics.diagnostics.tapeCoverageUpperGte1Trades,0)
 assert.equal(metrics.diagnostics.tapeCoverageLowTrades,1)
 assert.equal(metrics.diagnostics.tapeCoverageMiddleTrades,1)
 assert.equal(metrics.diagnostics.tapeCoverageHighTrades,1)
})

test('sealed verdict includes win rate profit factor and machine-readable diagnostics',()=>{
 const dir=mkdtempSync(join(tmpdir(),'edge-diag-'))
 try{
  const rows=Array.from({length:8},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,ticker:`T${index}`,yesPrice:.4,fairProbability:.55,settledYes:index%2===0}))
  const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,entrySides:'both',prospectiveStart:null,maxVolatilityPerSecond:null})
  runEdgeLab({strategies:[adapter],datasets:{'kalshi-maker':rows},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),at:'2026-02-01T00:00:00Z'})
  const body=readEntries(join(dir,'corpus')).at(-1).body
  assert.match(body,/; win rate [\d.]+, profit factor [\d.]+; diagnostics /)
  assert.match(body,/calibrationGap=-?[\d.]+/)
  assert.match(body,/volatilityMedianPerSecond=-?[\d.]+/)
  assert.match(body,/uniqueMarketCalibrationGap=-?[\d.]+/)
  assert.ok(!body.includes('postEntry120MeanDeltaCents=0'))
 }finally{rmSync(dir,{recursive:true,force:true})}
})
