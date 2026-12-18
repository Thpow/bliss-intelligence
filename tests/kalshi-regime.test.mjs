import test from 'node:test'
import assert from 'node:assert/strict'
import {kalshiMakerAdapter,kalshiMakerBandAdapter} from '../edge-lab/strategies.mjs'

function row(overrides){return {at:'2026-01-01T00:00:00Z',ticker:'T',yesPrice:.8,bestNoBidCents:60,fairProbability:.2,settledYes:false,secondsToClose:600,preEntryFlow:{horizon30:{trades:100}},...overrides}}

test('kalshi low-volatility candidate fails closed on high or unknown volatility regimes',()=>{
 const adapter=kalshiMakerAdapter()
 assert.equal(adapter.decisions([row({volatilityPerSecond:.00005})]).length,1)
 assert.equal(adapter.decisions([row({volatilityPerSecond:.0002})]).length,0)
 assert.equal(adapter.decisions([row({})]).length,0)
 assert.equal(adapter.decisions([row({volatilityPerSecond:null})]).length,0)
 assert.equal(kalshiMakerAdapter({maxVolatilityPerSecond:null}).decisions([row({})]).length,1)
})

test('kalshi low-volatility candidate fails closed on opening quiet or low-price NO rows',()=>{
 const adapter=kalshiMakerAdapter()
 assert.equal(adapter.decisions([row({volatilityPerSecond:.00005})]).length,1)
 assert.equal(adapter.decisions([row({volatilityPerSecond:.00005,secondsToClose:841})]).length,0)
 assert.equal(adapter.decisions([row({volatilityPerSecond:.00005,secondsToClose:840})]).length,1)
 assert.equal(adapter.decisions([row({volatilityPerSecond:.00005,bestNoBidCents:53})]).length,0)
 assert.equal(adapter.decisions([row({volatilityPerSecond:.00005,bestNoBidCents:54})]).length,1)
 assert.equal(adapter.decisions([row({volatilityPerSecond:.00005,preEntryFlow:{horizon30:{trades:69}}})]).length,0)
 assert.equal(adapter.decisions([row({volatilityPerSecond:.00005,preEntryFlow:{horizon30:{trades:70}}})]).length,1)
 assert.equal(adapter.decisions([row({volatilityPerSecond:.00005,preEntryFlow:null})]).length,0)
})

test('kalshi band candidate excludes longshots and low-payoff prices before the prospective freeze',()=>{
 const adapter=kalshiMakerBandAdapter()
 const base={at:'2026-12-18T19:20:00Z',ticker:'BAND',yesPrice:.5,bestNoBidCents:50,fairProbability:.4,volatilityPerSecond:.00005,secondsToClose:600,preEntryFlow:{horizon30:{trades:100}}}
 assert.equal(adapter.id,'kalshi-maker-band')
 assert.equal(adapter.genome.minNoPrice,.4)
 assert.equal(adapter.genome.maxNoPrice,.75)
 assert.equal(adapter.decisions([{...base,bestNoBidCents:39}]).length,0)
 assert.equal(adapter.decisions([{...base,bestNoBidCents:40,fairProbability:.3}]).length,1)
 assert.equal(adapter.decisions([{...base,bestNoBidCents:74,fairProbability:.2}]).length,1)
 assert.equal(adapter.decisions([{...base,bestNoBidCents:75,fairProbability:.2}]).length,0)
 assert.equal(adapter.prospectiveStart,'2026-12-18T19:30:00Z')
})
