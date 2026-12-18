import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {eventDecision,mindstreamReport,mindstreamTrace,signalSource} from '../mindstream.mjs'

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

test('ingested signal quality changes visible grade and decision',()=>{
 const base={id:'sig_q',at:'2026-12-14T12:30:00Z',centerId:'PC4',mode:'paper',source:'kalshi-market',sourceRef:'kalshi:q',symbol:'BTC',direction:'bullish',confidence:.82,expiresAt:'2026-12-14T13:00:00Z'}
 const richThesis='BTC yes price 0.67 with volume 1,240 contracts and rising implied probability; bullish momentum vs prior market price'
 const rich=mindstreamReport([],{signalEvents:[{...base,thesis:richThesis}]}).events[0]
 const thin=mindstreamReport([],{signalEvents:[{...base,id:'sig_t',sourceRef:'kalshi:t',thesis:'BTC up'}]}).events[0]
 const empty=mindstreamReport([],{signalEvents:[{...base,id:'sig_e',sourceRef:'kalshi:e',thesis:''}]}).events[0]
 assert.equal(rich.decision,'high-confidence')
 assert.ok(rich.grade.score>=7)
 assert.equal(thin.decision,'observed')
 assert.equal(empty.decision,'review')
 assert.ok(empty.grade.score<5)
 const prefixed=mindstreamReport([],{signalEvents:[{...base,id:'sig_p',sourceRef:'kalshi:p',thesis:'put spread: '}]}).events[0]
 assert.equal(prefixed.decision,'observed')
 assert.ok(prefixed.grade.score<7)
 assert.ok(prefixed.grade.reasons.includes('thin thesis evidence')||prefixed.grade.reasons.includes('missing thesis evidence'))
 const expired=mindstreamReport([],{signalEvents:[{...base,id:'sig_x',sourceRef:'kalshi:x',expiresAt:base.at,thesis:richThesis}]}).events[0]
 assert.equal(expired.grade.dimensions.horizon,0)
 assert.ok(expired.grade.reasons.includes('expiry does not follow observation time'))
})

test('mindstream signal decisions have visible card and legend colors',()=>{
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 for(const decision of ['high-confidence','observed']){
  assert.match(css,new RegExp(`\.alertcard\.${decision}`))
  assert.match(css,new RegExp(`\.streamcounts \.${decision}`))
 }
})


test('mindstream reserves the newest card for each provider before filling by recency',()=>{
 const signal=(id,source,symbol,hour)=>({id,at:`2026-12-14T${String(hour).padStart(2,'0')}:30:00Z`,centerId:'PC4',mode:'paper',source,sourceRef:`${source}:${id}`,symbol,direction:'bullish',confidence:.82,thesis:`${symbol} yes price 0.67 with volume 1,240 contracts and rising implied probability; bullish momentum vs prior market price`,expiresAt:`2026-12-14T${String(Math.min(23,hour+2)).padStart(2,'0')}:30:00Z`})
 const dense=Array.from({length:20},(_,index)=>signal(`k${index}`,'kalshi-market','BTC',20))
 const sas=signal('sas1','sas-desk','SPY',12)
 const wwv=signal('wwv1','wwv-ai','QQQ',10)
 const report=mindstreamReport([],{signalEvents:[...dense,sas,wwv],limit:18})
 assert.equal(report.events.length,18)
 const providers=new Set(report.events.map(event=>event.provider))
 assert.ok(providers.has('kalshi-market'))
 assert.ok(providers.has('sas-desk'))
 assert.ok(providers.has('wwv-ai'))
 assert.ok(report.events.some(event=>event.id==='sas1'))
 assert.ok(report.events.some(event=>event.id==='wwv1'))
 for(let index=1;index<report.events.length;index++)assert.ok(report.events[index-1].created>=report.events[index].created)
})

test('mindstream merges ingested signal events ahead of stale job cards',()=>{
 const report=mindstreamReport(jobs,{signalEvents:[{id:'sig_1',at:'2026-12-14T12:30:00Z',centerId:'PC4',mode:'paper',source:'kalshi-market',sourceRef:'kalshi:1',symbol:'BTC',direction:'bullish',confidence:.82,thesis:'BTC yes price 0.67 with volume 1,240 contracts and rising implied probability; bullish momentum vs prior market price',expiresAt:'2026-12-14T13:00:00Z'}]})
 assert.equal(report.events[0].id,'sig_1')
 assert.equal(report.events[0].decision,'high-confidence')
 assert.equal(report.events[0].role,'Signal')
 assert.equal(report.counts['high-confidence'],1)
 assert.equal(report.counts.observed,0)
})

test('mindstream trace exposes exact lineage and missing chain stages honestly',()=>{
 const report=mindstreamReport([...jobs,{id:'d',eventId:'pulse:x',role:'Strategy',provider:'omni',brief:'followup',status:'complete',grade:{score:7,offTask:false,reasons:[]},created:4}],{limit:20})
 const trace=mindstreamTrace(report.events,'a')
 assert.equal(trace.focus.id,'a')
 assert.deepEqual(trace.chain.map(event=>event.id),['a','d'])
 assert.equal(trace.stages.find(stage=>stage.key==='ai-decision').state,'exact')
 assert.equal(trace.stages.find(stage=>stage.key==='ingest').state,'missing')
 assert.equal(trace.stages.find(stage=>stage.key==='execution').state,'missing')
 assert.equal(trace.stages.find(stage=>stage.key==='outcome').state,'missing')
 assert.equal(mindstreamTrace(report.events,'missing'),null)
})

test('mindstream trace ui and endpoint are wired without inferred causality',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 for(const needle of ['data-stream-id','openStreamTrace','tracepulse','paintMindstream'])assert.ok(app.includes(needle),needle)
 for(const needle of ['/mindstream-trace','mindstreamTrace','No exact order or execution linkage'])assert.ok(server.includes(needle)||readFileSync(new URL('../mindstream.mjs',import.meta.url),'utf8').includes(needle),needle)
 assert.match(app,/Missing links are shown rather than inferred/)
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 for(const needle of ['.tracestage.exact','.tracestage.missing','.alertcard.tracepulse'])assert.ok(css.includes(needle),needle)
})
