import test from 'node:test'
import assert from 'node:assert/strict'
import {kalshiMakerAdapter} from '../edge-lab/strategies.mjs'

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
