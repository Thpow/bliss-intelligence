import assert from 'node:assert/strict'
import {createHash,createHmac} from 'node:crypto'
import test from 'node:test'
import {deskFromIntelligence} from '../market.mjs'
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
