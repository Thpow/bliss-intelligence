import test from 'node:test'
import assert from 'node:assert/strict'
import {eventDecision,mindstreamReport,signalSource} from '../mindstream.mjs'

const jobs=[
 {id:'a',eventId:'pulse:x',role:'Research',provider:'omni',worker:'rules',brief:'Research pulse: alpha. Fresh signals: Fed shock v2.1 / oil / rates',status:'complete',grade:{score:8,offTask:false,reasons:['evidence']},created:3},
 {id:'b',eventId:'pulse:y',role:'Strategy',provider:'omni',brief:'test',status:'complete',grade:{score:2,offTask:true,reasons:['off task']},created:2},
 {id:'c',eventId:'sweep:z',role:'Risk',provider:'omni',brief:'test',status:'running',created:1,outlet:'signal-brief',symbol:'KXBTC'}
]
test('mindstream exposes source grade and decision for live cards',()=>{
 assert.equal(signalSource(jobs[0]),'Fed shock v2.1 / oil / rates')
 assert.equal(eventDecision(jobs[0]),'accepted')
 assert.equal(eventDecision(jobs[1]),'retry-required')
 assert.equal(eventDecision(jobs[2]),'in-flight')
 assert.equal(eventDecision({status:'cancelled',grade:{score:1,offTask:true}}),'cancelled')
 assert.equal(eventDecision({status:'failed',grade:{score:1,offTask:true}}),'failed')
 assert.equal(signalSource(jobs[2]),'signal-brief')
 const report=mindstreamReport(jobs)
 assert.equal(report.events.length,3)
 assert.equal(report.events[0].source,'Fed shock v2.1 / oil / rates')
 assert.equal(report.counts.accepted,1)
 assert.equal(report.counts['retry-required'],1)
 assert.equal(report.counts['in-flight'],1)
})

test('mindstream merges ingested signal events ahead of stale job cards',()=>{
 const report=mindstreamReport(jobs,{signalEvents:[{id:'sig_1',at:'2026-12-14T12:30:00Z',centerId:'PC4',mode:'paper',source:'kalshi-market',sourceRef:'kalshi:1',symbol:'BTC',direction:'bullish',confidence:.82,thesis:'BTC up'}]})
 assert.equal(report.events[0].id,'sig_1')
 assert.equal(report.events[0].decision,'high-confidence')
 assert.equal(report.events[0].role,'Signal')
 assert.equal(report.counts['high-confidence'],1)
 assert.equal(report.counts.observed,0)
})
