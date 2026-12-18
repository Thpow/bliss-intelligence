import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'


test('mindstream exposes ingest source health and dedupe truthfully',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 for(const needle of ['mindstream-ingest','ingeststatus','sourcepills','sources flowing','source.valid','source.deduped','source.quarantined','no schema-valid rows','V${source.valid','D${source.deduped','Q${source.quarantined','M2.9','first-seen latency green','pipeline first-seen latency','source-data age','newestPipelineLatencyMs','newestSourceAgeMs','newestSinceFirstSeenMs','newestFirstObservedSourceAgeMs','first-observed age','latencyMeasurementBasis','since first seen','latency proof','productionEvidence','production ${productionEvidence.fresh','carryover','freshProductionUnder2Min','fresh-production ${freshProductionGreen','production+latency under 2m','ingestPollIntervalMs','ingestEvidenceFresh','ingest evidence','nextAction','sourceactions','sourceaction','freshnessWindowMs','freshnessBasis','freshness model','producerCadenceMs','producerOutputModel','producerCadenceBasis','producer cadence ${durationLabel','semanticProduction','semanticProductionState','SEMANTIC CARRYOVER','semantic ${semanticProduction.novel','evidenceState','STALE NO NEW','pipe ${durationLabel','age ${durationLabel'])assert.ok(app.includes(needle),needle)
 for(const needle of ['.ingeststatus','.sourcepill.flowing','.sourcepill.blocked','.sourcepill i','.sourcepill var','.sourcepill strong','.sourcepill strong{display:inline;color:#ffe0ad;font-size:9px','.sourceactions','.sourceaction'])assert.ok(css.includes(needle),needle)
})

test('mindstream ring uses curved animated evidence filaments',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['quadraticCurveTo(qx,qy,event.x,event.y)','const u=(now/2200+index*.173)%1','shadowBlur=10'])assert.ok(app.includes(needle),needle)
})

test('mindstream symbol labels face outward and skip collisions',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['diverseCards','seenCardProviders','const labelSide=Math.cos(event.angle)<0?-1:1','event.x+labelSide*8','const eventLabel=String(event.symbol||event.provider||','c.fillText(eventLabel,labelX,event.y+3)',"c.textAlign=labelSide<0?'right':'left'",'labelBoxes.some(box=>labelBox.left<box.right'])assert.ok(app.includes(needle),needle)
})


test('mobile mindstream probe wraps and hub labels have readable separation',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.ok(app.includes("c.fillText('AI HUB',cx,cy-8)"))
 assert.ok(app.includes('c.fillText(`${report.events.length} EVENTS`,cx,cy+14)'))
 assert.ok(css.lastIndexOf('@media(max-width:980px){#streamprobe{height:auto')>css.indexOf('#streamprobe{display:block'))
 assert.ok(css.includes('white-space:normal;overflow:visible;text-overflow:clip'))
})
