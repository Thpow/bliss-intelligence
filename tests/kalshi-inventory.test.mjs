import assert from 'node:assert/strict'
import test from 'node:test'
import {kalshiMakerAdapter} from '../edge-lab/strategies.mjs'

test('kalshi decisions cap overlapping positions per market until close',()=>{
 const rows=[
  {at:'2026-01-01T00:00:00Z',ticker:'T',yesPrice:.4,bestNoBidCents:80,fairProbability:.72,volatilityPerSecond:.00005,secondsToClose:600},
  {at:'2026-01-01T00:01:00Z',ticker:'T',yesPrice:.4,bestNoBidCents:80,fairProbability:.72,volatilityPerSecond:.00005,secondsToClose:540},
  {at:'2026-01-01T00:11:00Z',ticker:'T',yesPrice:.4,bestNoBidCents:80,fairProbability:.72,volatilityPerSecond:.00005,secondsToClose:-10}
 ]
 const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,entrySides:'both'})
 const decisions=adapter.decisions(rows)
 assert.equal(decisions.length,2)
 assert.equal(decisions[0].index,0)
 assert.equal(decisions[1].index,2)
})

test('position state is reconstructed causally before tradesFrom without emitting train decisions',()=>{
 const rows=[
  {at:'2026-01-01T00:00:00Z',ticker:'T',yesPrice:.4,fairProbability:.72,volatilityPerSecond:.00005,secondsToClose:600},
  {at:'2026-01-01T00:01:00Z',ticker:'T',yesPrice:.4,fairProbability:.72,volatilityPerSecond:.00005,secondsToClose:540}
 ]
 const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,entrySides:'both'})
 assert.equal(adapter.decisions(rows,{tradesFrom:1}).length,0)
})
