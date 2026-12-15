import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {appendSignalEvents,ingestMindstream,kalshiMarketSignals,pulseFeedSignals,makeSignal,polymarketMarketSignals,readSignalEvents,readSignalFirstSeenIndex,wwvOptionSignals} from '../mindstream-ingest.mjs'
import {validateContract} from '../contracts/index.mjs'

function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'mindstream-ingest-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 return dir
}
function response(payload){
 return {ok:true,json:async()=>payload}
}
const now=new Date('2026-12-14T12:30:20.000Z')

test('signal event storage dedupes by source ref and quarantines invalid payloads',t=>{
 const dir=fixture(t)
 const valid=makeSignal({at:'2026-12-14T12:30:00Z',source:'unit',sourceRef:'unit:1',symbol:'SPY',direction:'bullish',confidence:.7,thesis:'fresh evidence'})
 const first=appendSignalEvents(dir,[valid])
 assert.equal(first.added,1)
 const second=appendSignalEvents(dir,[valid])
 assert.equal(second.added,0)
 assert.equal(second.deduped,1)
 const invalid={...valid,sourceRef:'unit:bad',confidence:2}
 const third=appendSignalEvents(dir,[invalid])
 assert.equal(third.quarantined,1)
 assert.equal(readSignalEvents(dir).length,1)
 const quarantine=readFileSync(join(dir,'quarantine','Signal.jsonl'),'utf8')
 assert.match(quarantine,/unit:bad/)
 assert.equal(validateContract('Signal',valid).valid,true)
})

test('quarantined duplicates dedupe without blocking a corrected payload',t=>{
 const dir=fixture(t)
 const valid=makeSignal({at:'2026-12-14T12:30:00Z',source:'unit',sourceRef:'unit:repair',symbol:'SPY',direction:'bullish',confidence:.7,thesis:'fresh evidence'})
 const invalid={...valid,confidence:2}
 const first=appendSignalEvents(dir,[invalid])
 assert.equal(first.quarantined,1)
 const repeat=appendSignalEvents(dir,[invalid])
 assert.equal(repeat.quarantined,0)
 assert.equal(repeat.deduped,1)
 const changedInvalid={...invalid,thesis:'changed malformed payload'}
 const changed=appendSignalEvents(dir,[changedInvalid])
 assert.equal(changed.quarantined,1)
 const repaired=appendSignalEvents(dir,[valid])
 assert.equal(repaired.added,1)
 assert.equal(readSignalEvents(dir).length,1)
 const quarantineLines=readFileSync(join(dir,'quarantine','Signal.jsonl'),'utf8').trim().split('\n')
 assert.equal(quarantineLines.length,2)
})

test('signal storage counts schema validity separately from duplicate disposition',t=>{
 const dir=fixture(t)
 const firstValid=makeSignal({at:'2026-12-14T12:30:00Z',source:'unit',sourceRef:'unit:valid-1',symbol:'SPY',confidence:.7})
 const secondValid=makeSignal({at:'2026-12-14T12:30:01Z',source:'unit',sourceRef:'unit:valid-2',symbol:'QQQ',confidence:.6})
 const invalid={...firstValid,sourceRef:'unit:invalid',confidence:2}
 const first=appendSignalEvents(dir,[firstValid,secondValid,invalid])
 assert.deepEqual({rows:first.rows,valid:first.valid,invalid:first.invalid,added:first.added,deduped:first.deduped,quarantined:first.quarantined},{rows:3,valid:2,invalid:1,added:2,deduped:0,quarantined:1})
 const repeat=appendSignalEvents(dir,[firstValid,secondValid,invalid])
 assert.deepEqual({rows:repeat.rows,valid:repeat.valid,invalid:repeat.invalid,added:repeat.added,deduped:repeat.deduped,quarantined:repeat.quarantined},{rows:3,valid:2,invalid:1,added:0,deduped:3,quarantined:0})
 const conflictingMalformedVersion=appendSignalEvents(dir,[{...firstValid,confidence:2}])
 assert.deepEqual({rows:conflictingMalformedVersion.rows,valid:conflictingMalformedVersion.valid,invalid:conflictingMalformedVersion.invalid,added:conflictingMalformedVersion.added,deduped:conflictingMalformedVersion.deduped,quarantined:conflictingMalformedVersion.quarantined},{rows:1,valid:0,invalid:1,added:0,deduped:0,quarantined:1})
 const sameInvalid={...invalid,sourceRef:'unit:invalid-twice'}
 const sameInvalidTwice=appendSignalEvents(dir,[sameInvalid,sameInvalid])
 assert.deepEqual({rows:sameInvalidTwice.rows,valid:sameInvalidTwice.valid,invalid:sameInvalidTwice.invalid,added:sameInvalidTwice.added,deduped:sameInvalidTwice.deduped,quarantined:sameInvalidTwice.quarantined},{rows:2,valid:0,invalid:2,added:0,deduped:1,quarantined:1})
})

test('pulse files fall back to valid metadata when discovered text is malformed',t=>{
 const root=fixture(t)
 const vault=join(root,'feed')
 mkdirSync(vault)
 writeFileSync(join(vault,'item.md'),'# Fallback date item\n\nsource: lobsters\nurl: https://example.test/fallback\npoints: 2\ndate: 2026-12-14T12:29:40Z\n\nFiled by pulse.mjs on not-a-date\n')
 const signals=pulseFeedSignals(vault)
 assert.equal(signals.length,1)
 assert.equal(signals[0].at,'2026-12-14T12:29:40.000Z')
})

test('missing expiration remains absent rather than becoming epoch',()=>{
 const signal=makeSignal({at:'2026-12-14T12:30:00Z',source:'unit',sourceRef:'unit:no-expiry',symbol:'SPY',expiresAt:null})
 assert.equal('expiresAt' in signal,false)
 assert.equal(validateContract('Signal',signal).valid,true)
})

test('first-seen latency survives dedupe while declared desk validity remains current',async t=>{
 const dir=fixture(t)
 const root=fixture(t)
 const desk=join(root,'latest.md')
 writeFileSync(desk,'2026-12-14T12:30:00Z\n\n## Option signals\n- SPY bullish call-spread conf=0.740 score=8.2 | Fresh first observation\n')
 const vault=join(root,'feed')
 mkdirSync(vault)
 const fetchImpl=async()=>{throw Error('offline')}
 const first=await ingestMindstream({dir,now,deskPath:desk,vaultDir:vault,fetchImpl,remote:false})
 const firstSas=first.sources.find(source=>source.name==='sas-desk')
 assert.equal(firstSas.newestPipelineLatencyMs,20000)
 assert.equal(firstSas.newestLatencyMs,20000)
 assert.equal(firstSas.newestSourceAgeMs,20000)
 assert.equal(firstSas.freshnessModel,'declared signal validity')
 assert.equal(firstSas.freshnessWindowMs,2*3600e3)
 assert.equal(firstSas.evidenceState,'new-evidence')
 assert.equal(firstSas.noNewEvidence,false)
 assert.equal(firstSas.flowing,true)
 assert.equal(first.acceptance.latencyUnder2Min,true)
 const firstSeen=readSignalFirstSeenIndex(dir)
 const stored=readSignalEvents(dir)[0]
 assert.equal(firstSeen.get(stored.sourceRef).firstSeenAt,now.toISOString())
 assert.equal(firstSeen.get(stored.sourceRef).sourceAt,stored.at)
 assert.equal('firstSeenAt' in stored,false)
 assert.equal(validateContract('Signal',stored).valid,true)
 const later=new Date(+now+10*60e3)
 const second=await ingestMindstream({dir,now:later,deskPath:desk,vaultDir:vault,fetchImpl,remote:false})
 const secondSas=second.sources.find(source=>source.name==='sas-desk')
 assert.equal(secondSas.added,0)
 assert.equal(secondSas.deduped,1)
 assert.equal(secondSas.newestPipelineLatencyMs,20000)
 assert.equal(secondSas.newestLatencyMs,20000)
 assert.equal(secondSas.newestSourceAgeMs,620000)
 assert.equal(secondSas.evidenceState,'deduped-no-new-evidence')
 assert.equal(secondSas.noNewEvidence,true)
 assert.equal(secondSas.sourceDataStale,false)
 assert.equal(secondSas.flowing,true)
 assert.equal(second.acceptance.latencyUnder2Min,true)
 const afterExpiry=new Date(+now+130*60e3)
 const third=await ingestMindstream({dir,now:afterExpiry,deskPath:desk,vaultDir:vault,fetchImpl,remote:false})
 const thirdSas=third.sources.find(source=>source.name==='sas-desk')
 assert.equal(thirdSas.evidenceState,'stale-no-new-evidence')
 assert.equal(thirdSas.sourceDataStale,true)
 assert.equal(thirdSas.flowing,false)
})

test('late-ingested declared-valid input exposes pipeline latency without falsifying input age',async t=>{
 const dir=fixture(t)
 const root=fixture(t)
 const desk=join(root,'latest.md')
 writeFileSync(desk,'2026-12-14T12:00:00Z\n\n## Option signals\n- SPY bullish call-spread conf=0.740 score=8.2 | Older backfill\n')
 const vault=join(root,'feed')
 mkdirSync(vault)
 const fetchImpl=async()=>{throw Error('offline')}
 const first=await ingestMindstream({dir,now,deskPath:desk,vaultDir:vault,fetchImpl,remote:false})
 const firstSas=first.sources.find(source=>source.name==='sas-desk')
 assert.equal(firstSas.newestPipelineLatencyMs,1820000)
 assert.equal(firstSas.newestSourceAgeMs,1820000)
 assert.equal(firstSas.evidenceState,'new-evidence')
 assert.equal(firstSas.flowing,true)
 assert.equal(first.acceptance.latencyUnder2Min,false)
 const later=new Date(+now+10*60e3)
 const second=await ingestMindstream({dir,now:later,deskPath:desk,vaultDir:vault,fetchImpl,remote:false})
 const secondSas=second.sources.find(source=>source.name==='sas-desk')
 assert.equal(secondSas.newestPipelineLatencyMs,1820000)
 assert.equal(secondSas.newestSourceAgeMs,2420000)
 assert.equal(secondSas.evidenceState,'deduped-no-new-evidence')
 assert.equal(secondSas.flowing,true)
})

test('generated-event sources still use the conservative two-minute freshness window',async t=>{
 const dir=fixture(t)
 const root=fixture(t)
 mkdirSync(join(root,'feed'))
 const payload={generatedAt:'2026-12-14T12:25:00Z',optionSignals:[{id:'stale-generated',underlying:'SPY',direction:'bullish',strategy:'call spread',confidence:.7,generatedAt:'2026-12-14T12:25:00Z',timeframeDays:1,thesis:'stale generated evidence'}]}
 assert.equal(wwvOptionSignals(payload)[0].expiresAt,'2026-12-15T12:25:00.000Z')
 const fetchImpl=async url=>{
  if(String(url).includes('market-intelligence'))return response(payload)
  if(String(url).includes('KXBTC15M')||String(url).includes('KXETH15M')||String(url).includes('KXSOL15M'))return response({markets:[]})
  if(String(url).includes('polymarket'))return response([])
  throw Error('unexpected '+url)
 }
 const result=await ingestMindstream({dir,now,deskPath:join(root,'missing-latest.md'),vaultDir:join(root,'feed'),fetchImpl,wwvUrl:'http://wwv.test'})
 const wwv=result.sources.find(source=>source.name==='wwv-ai')
 assert.equal(wwv.freshnessModel,'generated event age')
 assert.equal(wwv.freshnessWindowMs,120e3)
 assert.equal(wwv.newestSourceAgeMs,320000)
 assert.equal(wwv.evidenceState,'stale-input')
 assert.equal(wwv.flowing,false)
})

test('pulse bursts larger than one page are not skipped before dedupe',t=>{
 const root=fixture(t)
 const vault=join(root,'feed')
 mkdirSync(vault)
 for(let index=0;index<30;index++)writeFileSync(join(vault,`item-${index}.md`),`# item ${index}\n\nsource: lobsters\nurl: https://example.test/${index}\npoints: 1\ndate: 2026-12-14T12:29:${String(index).padStart(2,'0')}Z\n`)
 assert.equal(pulseFeedSignals(vault).length,30)
 assert.equal(pulseFeedSignals(vault,{limit:25}).length,25)
})

test('remote source normalizers emit schema-valid signal events',()=>{
 const wwv=wwvOptionSignals({generatedAt:'2026-12-14T12:30:00Z',optionSignals:[{id:'os-1',underlying:'SPY',direction:'bullish',strategy:'call debit spread',confidence:.74,generatedAt:'2026-12-14T12:29:55Z',timeframeDays:2,thesis:'rate shock evidence'}]})
 const kalshi=kalshiMarketSignals([{ticker:'KXBTC15M-1',event_ticker:'KXBTC15M',title:'BTC up at noon',yes_bid_dollars:'0.67',volume_fp:'100',updated_time:'2026-12-14T12:30:00Z',close_time:'2026-12-14T12:45:00Z'}])
 const poly=polymarketMarketSignals([{id:'p1',question:'Will BTC close higher today?',outcomePrices:'["0.62","0.38"]',liquidity:'10000',updatedAt:'2026-12-14T12:30:00Z',endDate:'2026-12-15T00:00:00Z'}])
 for(const signal of [...wwv,...kalshi,...poly])assert.equal(validateContract('Signal',signal).valid,true,JSON.stringify(signal))
 assert.equal(wwv[0].mode,'live')
 assert.equal(wwv[0].centerId,'PC3')
 assert.equal(kalshi[0].direction,'bullish')
 assert.equal(poly[0].source,'polymarket-market')
 const changed=kalshiMarketSignals([{ticker:'KXBTC15M-1',title:'BTC up',yes_bid_dollars:'0.68',updated_time:'2026-12-14T12:30:00Z'}],{parents:new Map([['KXBTC15M-1',kalshi[0].sourceRef]])})
 assert.notEqual(changed[0].sourceRef,kalshi[0].sourceRef)
 const unchanged=kalshiMarketSignals([{ticker:'KXBTC15M-1',title:'BTC up',yes_bid_dollars:'0.67',updated_time:'2026-12-14T12:30:00Z'}],{parents:new Map([['KXBTC15M-1',kalshi[0].sourceRef]])})
 assert.equal(unchanged[0].sourceRef,kalshi[0].sourceRef)
 const reversal=kalshiMarketSignals([{ticker:'KXBTC15M-1',title:'BTC up',yes_bid_dollars:'0.67',updated_time:'2026-12-14T12:30:00Z'}],{parents:new Map([['KXBTC15M-1',changed[0].sourceRef]])})
 assert.notEqual(reversal[0].sourceRef,kalshi[0].sourceRef)
 assert.notEqual(reversal[0].sourceRef,changed[0].sourceRef)
})

test('wwv signals without upstream ids use stable distinct content fingerprints',t=>{
 const dir=fixture(t)
 const options=[
  {underlying:'SPY',direction:'bullish',strategy:'call spread',confidence:.7,timeframeDays:2,thesis:'fed evidence'},
  {underlying:'QQQ',direction:'bearish',strategy:'put spread',confidence:.66,timeframeDays:1,thesis:'chip weakness'}
 ]
 const first=wwvOptionSignals({generatedAt:'2026-12-14T12:30:00Z',optionSignals:options})
 assert.notEqual(first[0].sourceRef,first[1].sourceRef)
 assert.ok(!first.some(signal=>signal.sourceRef.includes('undefined')))
 for(const signal of first)assert.equal(validateContract('Signal',signal).valid,true,JSON.stringify(signal))
 const later=wwvOptionSignals({generatedAt:'2026-12-14T12:31:30Z',optionSignals:options})
 assert.deepEqual(later.map(signal=>signal.sourceRef),first.map(signal=>signal.sourceRef))
 assert.equal(appendSignalEvents(dir,first).added,2)
 const repeat=appendSignalEvents(dir,later)
 assert.equal(repeat.added,0)
 assert.equal(repeat.deduped,2)
 const reordered=wwvOptionSignals({generatedAt:'2026-12-14T12:32:00Z',optionSignals:[{thesis:'fed evidence',timeframeDays:2,confidence:.7,strategy:'call spread',direction:'bullish',underlying:'SPY'}]})
 assert.equal(reordered[0].sourceRef,first[0].sourceRef)
 const changed=wwvOptionSignals({generatedAt:'2026-12-14T12:31:30Z',optionSignals:[{...options[0],confidence:.71}]})
 assert.notEqual(changed[0].sourceRef,first[0].sourceRef)
})

test('pre-sidecar duplicate evidence keeps pipeline latency unknown instead of fabricating it',async t=>{
 const dir=fixture(t)
 const root=fixture(t)
 mkdirSync(join(root,'feed'))
 const payload={generatedAt:'2026-12-14T12:30:00Z',optionSignals:[{id:'legacy-1',underlying:'SPY',direction:'bullish',strategy:'call spread',confidence:.7,generatedAt:'2026-12-14T12:29:58Z',timeframeDays:1,thesis:'pre-sidecar evidence'}]}
 const [legacySignal]=wwvOptionSignals(payload)
 writeFileSync(join(dir,'Signal.jsonl'),`${JSON.stringify(legacySignal)}\n`)
 const fetchImpl=async url=>{
  if(String(url).includes('market-intelligence'))return response(payload)
  if(String(url).includes('KXBTC15M')||String(url).includes('KXETH15M')||String(url).includes('KXSOL15M'))return response({markets:[]})
  if(String(url).includes('polymarket'))return response([])
  throw Error('unexpected '+url)
 }
 const result=await ingestMindstream({dir,now,deskPath:join(root,'missing-latest.md'),vaultDir:join(root,'feed'),fetchImpl,wwvUrl:'http://wwv.test'})
 const wwv=result.sources.find(source=>source.name==='wwv-ai')
 assert.equal(wwv.valid,1)
 assert.equal(wwv.deduped,1)
 assert.equal(wwv.newestPipelineLatencyMs,null)
 assert.equal(wwv.newestLatencyMs,null)
 assert.equal(wwv.newestSourceAgeMs,22000)
 assert.equal(wwv.latestFirstSeenAt,null)
 assert.equal(wwv.evidenceState,'deduped-no-new-evidence')
 assert.equal(existsSync(join(dir,'Signal.first-seen.jsonl')),false)
})

test('all-invalid rows do not count as flowing source evidence',async t=>{
 const dir=fixture(t)
 const root=fixture(t)
 mkdirSync(join(root,'feed'))
 const fetchImpl=async url=>{
  if(String(url).includes('market-intelligence'))return response({optionSignals:[{underlying:'SPY',direction:'bullish',strategy:'call spread',confidence:.7,timeframeDays:1,thesis:'missing event time'}]})
  if(String(url).includes('KXBTC15M')||String(url).includes('KXETH15M')||String(url).includes('KXSOL15M'))return response({markets:[]})
  if(String(url).includes('polymarket'))return response([])
  throw Error('unexpected '+url)
 }
 const result=await ingestMindstream({dir,now,deskPath:join(root,'missing-latest.md'),vaultDir:join(root,'feed'),fetchImpl,wwvUrl:'http://wwv.test'})
 const wwv=result.sources.find(source=>source.name==='wwv-ai')
 assert.equal(wwv.rows,1)
 assert.equal(wwv.valid,0)
 assert.equal(wwv.invalid,1)
 assert.equal(wwv.quarantined,1)
 assert.equal(wwv.flowing,false)
 assert.equal(wwv.newestLatencyMs,null)
 assert.equal(result.totals.valid,0)
 assert.equal(result.totals.invalid,1)
 assert.equal(result.acceptance.atLeastFourSources,false)
})

test('four mindstream sources flow end to end with fresh latency and rerun dedupe',async t=>{
 const dir=fixture(t)
 const root=fixture(t)
 const desk=join(root,'latest.md')
 writeFileSync(desk,'2026-12-14T12:29:50Z\n\n## Option signals\n- SPY bullish call-spread conf=0.740 score=8.2 | Fed shock confirmed\n\n## Quotes\n')
 const vault=join(root,'feed')
 mkdirSync(vault)
 writeFileSync(join(vault,'item.md'),'# Agent memory breakthrough\n\nsource: lobsters\nurl: https://example.test/item\npoints: 12\ndate: 2026-12-14T12:29:40Z\n')
 const fetchImpl=async url=>{
  if(String(url).includes('market-intelligence'))return response({generatedAt:'2026-12-14T12:30:00Z',optionSignals:[{id:'os-1',underlying:'QQQ',direction:'bearish',strategy:'put spread',confidence:.71,generatedAt:'2026-12-14T12:29:58Z',timeframeDays:1,thesis:'chip weakness'}]})
  if(String(url).includes('KXBTC15M'))return response({markets:[{ticker:'KXBTC15M-1',title:'BTC up',yes_bid_dollars:'0.67',updated_time:'2026-12-14T12:30:00Z',close_time:'2026-12-14T12:45:00Z'}]})
  if(String(url).includes('KXETH15M')||String(url).includes('KXSOL15M'))return response({markets:[]})
  if(String(url).includes('polymarket'))return response([{id:'p1',question:'Will BTC close higher today?',outcomePrices:'["0.62","0.38"]',updatedAt:'2026-12-14T12:30:00Z'}])
  throw Error('unexpected '+url)
 }
 const first=await ingestMindstream({dir,now,deskPath:desk,vaultDir:vault,fetchImpl,wwvUrl:'http://wwv.test'})
 assert.equal(first.sourcesFlowing>=4,true,JSON.stringify(first.sources,null,2))
 assert.equal(first.acceptance.atLeastFourSources,true)
 assert.equal(first.acceptance.latencyUnder2Min,true)
 assert.equal(first.totals.added>=5,true)
 assert.equal(existsSync(join(dir,'Signal.jsonl')),true)
 const later=new Date(+now+5*60e3)
 const second=await ingestMindstream({dir,now:later,deskPath:desk,vaultDir:vault,fetchImpl,wwvUrl:'http://wwv.test'})
 assert.equal(second.totals.added,0)
 assert.equal(second.totals.deduped,second.totals.rows)
 assert.equal(second.sourcesFlowing,3)
 assert.equal(second.acceptance.atLeastFourSources,false)
 assert.equal(second.acceptance.latencyUnder2Min,true)
 assert.ok(second.sources.filter(source=>source.flowing).every(source=>source.newestLatencyMs!==null))
 const duplicateWwv=second.sources.find(source=>source.name==='wwv-ai')
 assert.equal(duplicateWwv.valid,duplicateWwv.rows)
 assert.equal(duplicateWwv.deduped,duplicateWwv.rows)
 assert.equal(duplicateWwv.flowing,false)
 assert.equal(duplicateWwv.newestPipelineLatencyMs,22000)
 assert.equal(duplicateWwv.newestSourceAgeMs,322000)
 assert.equal(duplicateWwv.evidenceState,'stale-no-new-evidence')
 const duplicateSas=second.sources.find(source=>source.name==='sas-desk')
 assert.equal(duplicateSas.newestPipelineLatencyMs,30000)
 assert.equal(duplicateSas.newestSourceAgeMs,330000)
 assert.equal(duplicateSas.evidenceState,'deduped-no-new-evidence')
 assert.equal(duplicateSas.flowing,true)
 const duplicateKalshi=second.sources.find(source=>source.name==='kalshi-market')
 assert.equal(duplicateKalshi.newestPipelineLatencyMs,0)
 assert.equal(duplicateKalshi.evidenceState,'deduped-no-new-evidence')
 const sidecarLines=readFileSync(join(dir,'Signal.first-seen.jsonl'),'utf8').trim().split('\n')
 assert.equal(sidecarLines.length,5)
 const storedKalshi=readSignalEvents(dir).find(signal=>signal.source==='kalshi-market')
 assert.equal(readSignalFirstSeenIndex(dir).get(storedKalshi.sourceRef).sourceAt,now.toISOString())
})

test('local source failures are isolated and missing inputs are explicit',async t=>{
 const dir=fixture(t)
 const root=fixture(t)
 const feedFile=join(root,'feed-file')
 writeFileSync(feedFile,'not a directory')
 const fetchImpl=async url=>{
  if(String(url).includes('market-intelligence'))return response({generatedAt:'2026-12-14T12:30:00Z',optionSignals:[]})
  if(String(url).includes('KXBTC15M'))return response({markets:[{ticker:'KXBTC15M-1',title:'BTC up',yes_bid_dollars:'0.67',updated_time:'2026-12-14T12:30:00Z',close_time:'2026-12-14T12:45:00Z'}]})
  if(String(url).includes('KXETH15M')||String(url).includes('KXSOL15M'))return response({markets:[]})
  if(String(url).includes('polymarket'))return response([])
  throw Error('unexpected '+url)
 }
 const result=await ingestMindstream({dir,now,deskPath:join(root,'missing-latest.md'),vaultDir:feedFile,fetchImpl,wwvUrl:'http://wwv.test'})
 assert.match(result.sources.find(source=>source.name==='sas-desk').error,/sas desk snapshot missing/)
 assert.match(result.sources.find(source=>source.name==='pulse-feed').error,/not a directory|ENOTDIR/)
 assert.equal(result.sources.find(source=>source.name==='kalshi-market').rows,1)
 assert.equal(result.totals.rows,1)
})

test('SAS_DESK_LATEST override is part of the runtime ingest contract',()=>{
 const source=readFileSync(new URL('../mindstream-ingest.mjs',import.meta.url),'utf8')
 assert.ok(source.includes('process.env.SAS_DESK_LATEST'))
})

test('signal append precedes first-seen sidecar so a crash cannot invent provenance',()=>{
 const source=readFileSync(new URL('../mindstream-ingest.mjs',import.meta.url),'utf8')
 const signalAppend=source.indexOf('appendFileSync(file,`${JSON.stringify(signal)}')
 const sidecarAppend=source.indexOf('appendFileSync(firstSeenFile,`${JSON.stringify({sourceRef:signal.sourceRef')
 assert.ok(signalAppend>=0,'signal append exists')
 assert.ok(sidecarAppend>signalAppend,'sidecar is written only after the canonical signal row is appended')
})

test('server refreshes machine-readable mindstream evidence after each ingest cycle',()=>{
 const source=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 assert.ok(source.includes("runtime/m2-9-mindstream-evidence.json"))
 assert.ok(source.includes('writeMindstreamEvidence(result)'))
 assert.ok(source.includes('renameSync(temporary,file)'))
 assert.ok(source.includes('freshness:\'source age, pipeline latency, dedupe state, model and window are reported separately\''))
})
