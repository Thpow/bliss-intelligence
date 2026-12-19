import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash,createHmac} from 'node:crypto'
import test from 'node:test'
import {deskFromIntelligence,representativeEvents} from '../market.mjs'
import {syncAtlasSourceEvidence} from '../corpus/atlas-sources.mjs'
import {verifyCorpus} from '../corpus/sealed.mjs'
import {fetchEntitySnapshot,fetchMarketIntelligence,serviceSignature} from '../wwv-service.mjs'

test('cross-service signature matches the canonical wwv contract',()=>{
 const header=serviceSignature({secret:'secret',method:'GET',path:'/api/service/market-intelligence',timestamp:123,nonce:'abc',body:''})
 const bodyHash=createHash('sha256').update('').digest('hex')
 const expected=createHmac('sha256','secret').update(`GET\n/api/service/market-intelligence\n123\n${bodyHash}`).digest('hex')
 assert.equal(header,`t=123,n=abc,sig=${expected}`)
})

test('market intelligence fetch uses the signed service endpoint when configured',async t=>{
 const original=process.env.CROSS_SERVICE_SECRET
 process.env.CROSS_SERVICE_SECRET='secret'
 t.after(()=>{if(original===undefined)delete process.env.CROSS_SERVICE_SECRET;else process.env.CROSS_SERVICE_SECRET=original})
 const calls=[]
 const payload=await fetchMarketIntelligence({baseUrl:'http://wwv.test',fetchImpl:async(url,options)=>{
  calls.push({url,options})
  return {ok:true,json:async()=>({status:'ok'})}
 }})
 assert.deepEqual(payload,{status:'ok'})
 assert.equal(calls[0].url,'http://wwv.test/api/service/market-intelligence')
 assert.match(calls[0].options.headers['x-service-signature'],/^t=\d+,n=[0-9a-f-]+,sig=[0-9a-f]{64}$/)
})

test('entity snapshot fetch uses the signed service endpoint',async t=>{
 const original=process.env.CROSS_SERVICE_SECRET
 process.env.CROSS_SERVICE_SECRET='secret'
 t.after(()=>{if(original===undefined)delete process.env.CROSS_SERVICE_SECRET;else process.env.CROSS_SERVICE_SECRET=original})
 const payload=await fetchEntitySnapshot({baseUrl:'http://wwv.test',fetchImpl:async(url)=>({ok:true,json:async()=>({entities:[],url:String(url)})})})
 assert.equal(payload.url,'http://wwv.test/api/service/entities')
})

test('entity firehose shape converts into atlas events',()=>{
 const desk=deskFromIntelligence({
  generatedAt:'2026-12-14T12:00:00Z',
  worldEvents:[{entityId:'aircraft-1',pluginId:'earth.opensky-aircraft',label:'AAL123',latitude:40,longitude:-70,timestamp:'2026-12-14T11:59:00Z',kind:'aviation',severity:.4}],
  correlations:[],news:[],quotes:[],optionSignals:[],errors:[]
 })
 assert.equal(desk.events.length,1)
 assert.equal(desk.events[0].kind,'aviation')
 assert.equal(desk.events[0].source,'earth.opensky-aircraft')
})

test('atlas source evidence seeds deduplicated sealed corpus entries',()=>{
 const dir=mkdtempSync(join(tmpdir(),'atlas-source-corpus-'))
 try{
  const corpusDir=join(dir,'corpus')
  const desk={events:[{source:'earth.opensky-aircraft'},{source:'earth.opensky-aircraft'},{source:'earthquakes'}]}
  const catalog={sources:[{id:'earth.opensky-aircraft',name:'OpenSky Live Aircraft',category:'aviation',format:'json-mapped'}]}
  const first=syncAtlasSourceEvidence({desk,catalog,corpusDir,at:new Date('2026-12-14T12:00:00Z')})
  const second=syncAtlasSourceEvidence({desk,catalog,corpusDir,at:new Date('2026-12-14T12:01:00Z')})
  assert.deepEqual(first,{sources:2,added:2,existing:0})
  assert.deepEqual(second,{sources:2,added:0,existing:2})
  assert.equal(verifyCorpus(corpusDir).ok,true)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('uncorrelated entities remain honestly unmapped instead of defaulting to SPY',()=>{
 const desk=deskFromIntelligence({generatedAt:'2026-12-14T12:00:00Z',worldEvents:[{entityId:'aircraft-1',pluginId:'earth.opensky-aircraft',label:'AAL123',latitude:40,longitude:-70,timestamp:'2026-12-14T11:59:00Z',kind:'aviation',severity:.4}],correlations:[],news:[],quotes:[],optionSignals:[],errors:[]})
 assert.equal(desk.events[0].ticker,null)
})

test('desk conversion maps live world events quotes and signals without file assets',()=>{
 const desk=deskFromIntelligence({
  generatedAt:'2026-12-14T12:00:00Z',
  worldEvents:[{entityId:'e1',pluginId:'earthquakes',label:'M5 earthquake',latitude:10,longitude:20,timestamp:'2026-12-14T11:59:00Z',kind:'Geophysical',severity:.8}],
  correlations:[{entityId:'e1',newsId:'n1',strength:.8}],
  news:[{id:'n1',impactedAssets:['QQQ']}],
  quotes:[{symbol:'QQQ',price:500,changePercent:1.2}],
  optionSignals:[{underlying:'QQQ',direction:'bullish',strategy:'call spread',confidence:.7,score:8,thesis:'test thesis'}],
  errors:['degraded test']
 })
 assert.equal(desk.events.length,1)
 assert.deepEqual(desk.events[0].coords,[20,10])
 assert.equal(desk.events[0].ticker,'QQQ')
 assert.equal(desk.quotes[0].ticker,'QQQ')
 assert.equal(desk.signalDetails[0].structure,'call spread')
 assert.equal(desk.unmatched,0)
 assert.ok(desk.issues.includes('degraded test'))
})

test('server exposes signed substrate scale metrics with atlas state',()=>{
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 for(const needle of ['entityStats','storedEntities','signedSampleEntities','layerCount','truncated','function replicatedWwvDesk()','wwv:replicated-service-entity-index','replicationProvenance'])assert.ok(server.includes(needle),needle)
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes('atlasmetrics'))
 assert.ok(app.includes('Rendered<b>'))
})


test('representative atlas sampling preserves rare entity kinds before the render cap',()=>{
 const events=[
  ...Array.from({length:6000},(_,index)=>({kind:'aviation',entityId:`a${index}`})),
  ...Array.from({length:5000},(_,index)=>({kind:'maritime',entityId:`m${index}`})),
  ...Array.from({length:300},(_,index)=>({kind:'earthquake',entityId:`e${index}`})),
  ...Array.from({length:20},(_,index)=>({kind:'volcano',entityId:`v${index}`}))
 ]
 const selected=representativeEvents(events,10000)
 const counts=Object.groupBy(selected,event=>event.kind)
 assert.equal(selected.length,10000)
 assert.equal(counts.earthquake.length,300)
 assert.equal(counts.volcano.length,20)
 assert.ok(counts.aviation.length>=counts.maritime.length)
 assert.ok(counts.maritime.length>4000)
})


test('source discovery ranks curated active trading-relevant sources before generated noise',()=>{
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 for(const needle of ['sourceDiscoveryRank','active.has(source.id)?10000:0',"source.profile==='core'",'/\\btest\\b|^test|fixture|example/','generated','trading|correlation|news|weather|energy|conflict|maritime|aviation'])assert.ok(server.includes(needle),needle)
 assert.match(server,/sort\(\(a,b\)=>sourceDiscoveryRank/)
})
