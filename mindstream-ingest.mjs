import {createHash} from 'node:crypto'
import {appendFileSync,closeSync,existsSync,fstatSync,mkdirSync,openSync,readdirSync,readFileSync,readSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {loadValidators,validateContract,writeContractRecord} from './contracts/index.mjs'
import {fetchMarketIntelligence} from './wwv-service.mjs'

const hash=text=>createHash('sha256').update(String(text)).digest('hex')
const stable=value=>{
 if(Array.isArray(value))return value.map(stable)
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])]))
 return value
}
const stableJson=value=>JSON.stringify(stable(value))
export function signalSemanticFingerprint(signal){
 return hash(stableJson({centerId:signal?.centerId,mode:signal?.mode,source:signal?.source,symbol:signal?.symbol,direction:signal?.direction,confidence:signal?.confidence,thesis:signal?.thesis}))
}
export function semanticValidityIndex(events){
 const index=new Map()
 for(const signal of events||[]){
  const fingerprint=signalSemanticFingerprint(signal)
  const endMs=+new Date(signal?.expiresAt||signal?.at)
  if(!Number.isFinite(endMs))continue
  index.set(fingerprint,Math.max(index.get(fingerprint)??-Infinity,endMs))
 }
 return index
}

export function deskInputFingerprint(text){
 const withoutGeneratedSignals=String(text||'').replace(/^[^\n]*\d{4}-\d\d-\d\dT[\d:.]+Z[^\n]*\n/,'').replace(/\n## Option signals\n[\s\S]*?(?=\n## |$)/,'\n')
 return hash(withoutGeneratedSignals)
}
export function wwvInputFingerprint(payload){
 return hash(stableJson({quotes:payload?.quotes||[],news:payload?.news||[],worldEvents:payload?.worldEvents||[]}))
}
export function readInputFingerprintIndex(dir){
 const file=join(dir,'Signal.input-fingerprints.jsonl')
 const index=new Map()
 if(!existsSync(file))return index
 for(const line of readFileSync(file,'utf8').split('\n').filter(Boolean)){
  try{
   const row=JSON.parse(line)
   if(row?.source&&row?.fingerprint&&row?.firstSeenAt){
    const key=`${row.source}:${row.fingerprint}`
    if(!index.has(key))index.set(key,row)
   }
  }catch{}
 }
 return index
}
export function appendInputFingerprintObservation(dir,batch,{at,index}={}){
 if(!batch?.inputFingerprint)return {fingerprint:null,novel:null,state:'not-applicable'}
 const key=`${batch.name}:${batch.inputFingerprint}`
 const existing=index?.get(key)
 if(existing)return {fingerprint:batch.inputFingerprint,novel:false,state:'input-carryover',firstSeenAt:existing.firstSeenAt}
 const row={source:batch.name,fingerprint:batch.inputFingerprint,firstSeenAt:at}
 appendFileSync(join(dir,'Signal.input-fingerprints.jsonl'),`${JSON.stringify(row)}\n`)
 index?.set(key,row)
 return {fingerprint:batch.inputFingerprint,novel:true,state:'input-novel',firstSeenAt:at}
}
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
const cleanSymbol=(value,fallback='MKT')=>String(value||fallback).toUpperCase().replace(/[^A-Z0-9._-]+/g,'').slice(0,24)||fallback
export const MINDSTREAM_SOURCE_NAMES=['sas-desk','pulse-feed','wwv-ai','kalshi-market','polymarket-market']
export const MINDSTREAM_SEMANTIC_FRESHNESS_SOURCES=['sas-desk','wwv-ai']
export const MINDSTREAM_SOURCE_FRESHNESS={
 'sas-desk':{model:'declared signal validity',maxWindowMs:2*3600e3,basis:'sas desk signals carry an explicit two-hour expiresAt validity horizon'},
 'pulse-feed':{model:'burst event age',windowMs:120e3,basis:'only a fresh upstream post proves flow; no publication cadence is fabricated'},
 'wwv-ai':{model:'generated event age',windowMs:120e3,basis:'generated market-intelligence evidence must be current; trading horizon is not input freshness'},
 'kalshi-market':{model:'observation snapshot',windowMs:120e3,basis:'the REST response is an order-book snapshot observed at collection time'},
 'polymarket-market':{model:'observation snapshot',windowMs:120e3,basis:'the REST response is a market snapshot observed at collection time'}
}
const direction=value=>['bullish','bearish','volatility','neutral'].includes(value)?value:'neutral'
function dateIso(value,fallback){
 const parse=input=>{
  if(input===null||input===undefined||input==='')return null
  const time=new Date(input)
  return Number.isNaN(+time)?null:time.toISOString()
 }
 return parse(value)||parse(fallback)
}
export function makeSignal({at,centerId='PC2',mode='paper',source,sourceRef,symbol,direction:dir='neutral',confidence=.5,thesis='',expiresAt}){
 const eventAt=dateIso(at)
 return {
  schemaVersion:1,
  id:`sig_${hash(sourceRef).slice(0,24)}`,
  at:eventAt,
  centerId,
  mode,
  source,
  sourceRef,
  symbol:cleanSymbol(symbol),
  direction:direction(dir),
  confidence:clamp(Number(confidence)||0,0,1),
  thesis:String(thesis||'').slice(0,700),
  ...(dateIso(expiresAt)?{expiresAt:dateIso(expiresAt)}:{})
 }
}
export function readSignalEvents(dir){
 const file=join(dir,'Signal.jsonl')
 if(!existsSync(file))return []
 return readFileSync(file,'utf8').split('\n').filter(Boolean).map(line=>{
  try{return JSON.parse(line)}catch{return null}
 }).filter(Boolean)
}
export function readSignalEventsTail(dir,maxLines=500){
 const file=join(dir,'Signal.jsonl')
 if(!existsSync(file))return []
 const fd=openSync(file,'r')
 try{
  let position=fstatSync(fd).size
  let tail=Buffer.alloc(0)
  let newlineCount=0
  const chunkSize=65536
  while(position>0){
   const readStart=Math.max(0,position-chunkSize)
   const length=position-readStart
   const chunk=Buffer.alloc(length)
   readSync(fd,chunk,0,length,readStart)
   let cut=-1
   for(let index=length-1;index>=0;index--){
    if(chunk[index]!==10)continue
    newlineCount++
    if(newlineCount>maxLines){cut=index+1;break}
   }
   tail=Buffer.concat([cut>=0?chunk.subarray(cut):chunk,tail])
   if(cut>=0)break
   position=readStart
  }
  return tail.toString('utf8').split('\n').filter(Boolean).map(line=>{
   try{return JSON.parse(line)}catch{return null}
  }).filter(Boolean)
 }finally{closeSync(fd)}
}
export function readSignalFirstSeenIndex(dir){
 const file=join(dir,'Signal.first-seen.jsonl')
 const index=new Map()
 if(!existsSync(file))return index
 for(const line of readFileSync(file,'utf8').split('\n').filter(Boolean)){
  try{
   const row=JSON.parse(line)
   if(row?.sourceRef&&row?.firstSeenAt&&!index.has(row.sourceRef)&&!Number.isNaN(+new Date(row.firstSeenAt)))index.set(row.sourceRef,{firstSeenAt:row.firstSeenAt,sourceAt:row.sourceAt||null})
  }catch{}
 }
 return index
}
function readQuarantinedSignalHashes(dir){
 const file=join(dir,'quarantine','Signal.jsonl')
 if(!existsSync(file))return new Set()
 return new Set(readFileSync(file,'utf8').split('\n').filter(Boolean).map(line=>{
  try{return hash(JSON.stringify(JSON.parse(line).payload))}catch{return null}
 }).filter(Boolean))
}
export function appendSignalEvents(dir,signals,{at=new Date().toISOString(),seen:sharedSeen,validators:sharedValidators,firstSeen:sharedFirstSeen,semanticSeen:sharedSemanticSeen}={}){
 mkdirSync(dir,{recursive:true})
 const file=join(dir,'Signal.jsonl')
 const firstSeenFile=join(dir,'Signal.first-seen.jsonl')
 const seen=sharedSeen||new Set(readSignalEvents(dir).map(signal=>signal.sourceRef))
 const firstSeen=sharedFirstSeen||readSignalFirstSeenIndex(dir)
 const semanticSeen=sharedSemanticSeen||semanticValidityIndex(readSignalEvents(dir))
 const quarantinedHashes=readQuarantinedSignalHashes(dir)
 const validators=sharedValidators||(signals.length?loadValidators():null)
 const result={rows:signals.length,valid:0,invalid:0,added:0,deduped:0,quarantined:0,semanticNovel:0,semanticCarryover:0,events:[],validSignals:[]}
 for(const signal of signals){
  const validation=validateContract('Signal',signal,validators)
  if(!validation.valid){
   result.invalid++
   const payloadHash=hash(JSON.stringify(signal))
   if(quarantinedHashes.has(payloadHash)){result.deduped++;continue}
   writeContractRecord({dir,name:'Signal',payload:signal,at})
   quarantinedHashes.add(payloadHash)
   result.quarantined++
   continue
  }
  result.valid++
  const semanticFingerprint=signalSemanticFingerprint(signal)
  const eventMs=+new Date(signal.at)
  const expiryMs=+new Date(signal.expiresAt)
  const priorValidityEndMs=semanticSeen.get(semanticFingerprint)
  const semanticNovel=!semanticSeen.has(semanticFingerprint)||(Number.isFinite(priorValidityEndMs)&&Number.isFinite(eventMs)&&priorValidityEndMs<eventMs)
  if(semanticNovel)result.semanticNovel++
  else result.semanticCarryover++
  const validityEndMs=Number.isFinite(expiryMs)?expiryMs:eventMs
  semanticSeen.set(semanticFingerprint,Math.max(Number.isFinite(priorValidityEndMs)?priorValidityEndMs:-Infinity,validityEndMs))
  const alreadySeen=seen.has(signal.sourceRef)
  const firstSeenRow=firstSeen.get(signal.sourceRef)
  let firstSeenAt=firstSeenRow?.firstSeenAt||null
  let firstSourceAt=firstSeenRow?.sourceAt||null
  if(alreadySeen)result.deduped++
  else{
   appendFileSync(file,`${JSON.stringify(signal)}\n`)
   if(!firstSeenAt){
    firstSeenAt=at
    firstSourceAt=signal.at
    appendFileSync(firstSeenFile,`${JSON.stringify({sourceRef:signal.sourceRef,firstSeenAt:at,sourceAt:signal.at})}\n`)
    firstSeen.set(signal.sourceRef,{firstSeenAt,sourceAt:firstSourceAt})
   }
   seen.add(signal.sourceRef)
   result.added++
   result.events.push(signal)
  }
  result.validSignals.push({signal,firstSeenAt,firstSourceAt,added:!alreadySeen,semanticFingerprint,semanticNovel})
 }
 return result
}
export function deskFileSignals(path){
 if(!existsSync(path))return []
 const text=readFileSync(path,'utf8')
 const date=text.split('\n')[0].match(/\d{4}-\d\d-\d\dT[\d:.]+Z/)?.[0]
 const section=text.split('## Option signals')[1]?.split('\n##')[0]||''
 return section.split('\n').map(line=>line.match(/^- ([A-Z]+) (bullish|bearish|volatility|neutral) (\S+) conf=([\d.]+) score=([\d.]+) \| (.+)$/)).filter(Boolean).map(match=>{
  const [,symbol,dir,structure,confidence,score,summary]=match
  const at=dateIso(date,statSync(path).mtime)
  return makeSignal({
   at,centerId:'PC3',mode:'live',source:'sas-desk',symbol,direction:dir,confidence:+confidence,
   sourceRef:`sas-desk:${date}:${symbol}:${structure}:${hash(summary).slice(0,12)}`,
   thesis:`${structure}: ${summary}`,
   expiresAt:new Date(+new Date(at)+2*3600e3)
  })
 })
}
export function pulseFeedSignals(vaultDir,{limit}={}){
 if(!existsSync(vaultDir))return []
 return readdirSync(vaultDir).filter(file=>file.endsWith('.md')).map(file=>{
  const text=readFileSync(join(vaultDir,file),'utf8')
  const value=key=>text.match(new RegExp(`^${key}:\\s*(.+)$`,'m'))?.[1]?.trim()
  const discovered=text.match(/Filed by pulse\.mjs on ([^\s]+)/)?.[1]
  const date=dateIso(discovered,value('date')||statSync(join(vaultDir,file)).mtime)
  return {file,text,date,title:text.match(/^# (.+)$/m)?.[1]||file,source:value('source')||'pulse',url:value('url')||file,points:+value('points')||0}
 }).filter(item=>item.date).sort((a,b)=>+new Date(b.date)-+new Date(a.date)).slice(0,limit||undefined).map(item=>makeSignal({
  at:item.date,centerId:'PC2',mode:'paper',source:`pulse-${item.source}`,sourceRef:`pulse:${item.url}`,
  symbol:item.source,direction:'neutral',confidence:clamp(.35+item.points/50,.35,.9),
  thesis:item.title
 }))
}
const wwvVolatileRefKeys=new Set(['id','signalId','signal_id','generatedAt','generated_at','createdAt','created_at','updatedAt','updated_at','timestamp'])
function wwvSourceRef(signal,generated){
 const id=signal.id||signal.signalId||signal.signal_id
 const at=signal.generatedAt||signal.generated_at||generated
 if(id)return `wwv:option:${id}:${at}`
 const fingerprint=Object.fromEntries(Object.entries(signal).filter(([key])=>!wwvVolatileRefKeys.has(key)))
 return `wwv:option:fp-${hash(stableJson(fingerprint)).slice(0,20)}`
}
export function wwvOptionSignals(payload){
 const generated=payload?.generatedAt||payload?.generated_at
 return (payload?.optionSignals||payload?.option_signals||[]).map(signal=>{
  const at=signal.generatedAt||signal.generated_at||generated
  return makeSignal({
   at,centerId:'PC3',mode:'live',source:'wwv-ai',
   sourceRef:wwvSourceRef(signal,generated),
   symbol:signal.underlying||signal.symbol||signal.ticker,direction:signal.direction||signal.bias,confidence:signal.confidence,
   thesis:`${signal.strategy||signal.structure||'option'}: ${signal.thesis||signal.summary||''}`,
   expiresAt:+new Date(at)+(Number(signal.timeframeDays||signal.timeframe_days)||1)*864e5
  })
 }).filter(Boolean)
}
function marketDirection(price){
 if(price>=.55)return 'bullish'
 if(price<=.45)return 'bearish'
 return 'neutral'
}
export function latestMarketRefs(events,prefix){
 const latest=new Map()
 for(const event of events||[]){
  const parts=String(event.sourceRef||'').split(':')
  if(parts[0]===prefix&&parts[1])latest.set(parts[1],event.sourceRef)
 }
 return latest
}
export function kalshiMarketSignals(markets,{observedAt,parents=new Map()}={}){
 return (markets||[]).map(market=>{
  const yes=Number(market.yes_bid_dollars??market.last_price_dollars??market.yes_ask_dollars??0)
  const version=market.updated_time||market.created_time
  const at=observedAt||version
  const underlying=market.ticker?.match(/^KX(BTC|ETH|SOL)/)?.[1]||market.event_ticker||market.ticker
  const parent=parents instanceof Map?parents.get(market.ticker):parents?.[market.ticker]
  const baseRef=`kalshi:${market.ticker}:${version}:${yes.toFixed(4)}`
  const sourceRef=parent===baseRef||parent?.startsWith(`${baseRef}:`)?parent:`${baseRef}:${parent?hash(parent).slice(0,8):'genesis'}`
  return makeSignal({
   at,centerId:'PC4',mode:'paper',source:'kalshi-market',sourceRef,
   symbol:underlying,direction:marketDirection(yes),confidence:clamp(.35+Math.abs(yes-.5),.35,.95),
   thesis:`${market.title||market.ticker} · yes ${yes||'—'} · volume ${market.volume_fp||market.volume_24h_fp||'—'}`,
   expiresAt:market.close_time
  })
 })
}
export function polymarketMarketSignals(markets,{observedAt}={}){
 return (markets||[]).map(market=>{
  let yes=Number(market.lastTradePrice)
  try{
   const prices=typeof market.outcomePrices==='string'?JSON.parse(market.outcomePrices):market.outcomePrices
   if(Array.isArray(prices)&&prices.length)yes=Number(prices[0])
  }catch{}
  const version=market.updatedAt||market.acceptingOrdersTimestamp||market.createdAt
  const at=observedAt||version
  const symbol=(String(market.question||'').match(/\b[A-Z]{3,5}\b/)||['POLY'])[0]
  return makeSignal({
   at,centerId:'PC4',mode:'paper',source:'polymarket-market',sourceRef:`polymarket:${market.id}:${version}`,
   symbol,direction:marketDirection(yes),confidence:clamp(.3+Math.abs(yes-.5)*.8,.3,.9),
   thesis:`${market.question||market.slug} · yes ${Number.isFinite(yes)?yes:'—'} · liquidity ${market.liquidity||market.liquidityNum||'—'}`,
   expiresAt:market.endDate||market.endDateIso
  })
 })
}
async function fetchJson(fetchImpl,url){
 const response=await fetchImpl(url,{signal:AbortSignal.timeout(6000),headers:{accept:'application/json'}})
 if(!response.ok)throw Error(`HTTP ${response.status}`)
 return response.json()
}
function localSignalBatch(name,work,missingError){
 try{
  const output=work()
  const signals=Array.isArray(output)?output:output?.signals||[]
  return {name,signals,inputFingerprint:output?.inputFingerprint||null,error:signals.length?null:missingError()}
 }catch(error){return {name,signals:[],inputFingerprint:null,error:error?.message||String(error)}}
}
const finitePositiveNumber=value=>{
 const number=Number(value)
 return Number.isFinite(number)&&number>0?number:null
}
export function mindstreamProducerProfile(name,{ingestPollIntervalMs=90e3,pulseIntervalMs,deskSyncLoopMinutes}={}){
 const ingestCadenceMs=finitePositiveNumber(ingestPollIntervalMs)||90e3
 if(name==='sas-desk'){
  const rawMinutes=deskSyncLoopMinutes??process.env.SAS_DESK_PRODUCER_MINUTES??process.env.DESK_SYNC_LOOP_MINUTES
  const minutes=finitePositiveNumber(rawMinutes)
  return {
   producerOutputModel:'continuously regenerated analysis snapshot',
   producerCadenceMs:minutes?Math.round(minutes*60e3):null,
   producerCadenceBasis:minutes?'desk-sync loop interval is visible to Bliss through the runtime producer configuration':'desk-sync producer cadence is not visible to Bliss; no cadence is fabricated'
  }
 }
 if(name==='pulse-feed'){
  const raw=pulseIntervalMs??process.env.PULSE_MS
  const numeric=Number(raw)
  const cadenceMs=Math.max(120e3,Number.isFinite(numeric)&&numeric?numeric:1800e3)
  return {
   producerOutputModel:'opportunistic publication from scheduled polling; zero new feed items can be normal',
   producerCadenceMs:cadenceMs,
   producerCadenceBasis:'server pulse scheduler cadence from PULSE_MS/default; this is poll cadence, not guaranteed publication cadence'
  }
 }
 if(name==='wwv-ai')return {
  producerOutputModel:'externally generated option intelligence',
  producerCadenceMs:null,
  producerCadenceBasis:'wwv generation cadence is not exposed through the market-intelligence interface; no cadence is fabricated'
 }
 if(name==='kalshi-market'||name==='polymarket-market')return {
  producerOutputModel:'consumer observation snapshot',
  producerCadenceMs:ingestCadenceMs,
  producerCadenceBasis:'snapshot is produced by the Mindstream collector at the ingest poll interval; this is collection cadence, not an upstream publisher cadence'
 }
 return {producerOutputModel:'unknown producer model',producerCadenceMs:null,producerCadenceBasis:'producer cadence is unknown; no cadence is fabricated'}
}
export function mindstreamNextAction(source){
 const action=(kind,summary)=>({kind,summary})
 const cadenceLabel=ms=>ms===null||ms===undefined?null:ms<120e3?`${Math.round(ms/1000)}s`:`${Math.round(ms/60000)}m`
 const cadence=source?cadenceLabel(source.producerCadenceMs):null
 if(source?.pending)return action('await-first-ingest','await the first ingest cycle')
 if(source?.error){
  if(['sas-desk','pulse-feed'].includes(source.name)&&/missing|enoent|enotdir|not a directory/i.test(source.error))return action('restore-input',`restore the producer input or configured path; ${cadence?`visible producer cadence is ${cadence}`:'producer cadence is not visible'}; if the first scheduled run has not arrived, verify that schedule instead of editing data`)
  return action('inspect-source-error','inspect source connectivity, credentials, and configuration')
 }
 if(!source?.rows)return action('check-producer-output',source.name==='pulse-feed'?`pulse input is reachable but emitted no rows; poll cadence is ${cadence||'unknown'} and zero newly discovered items can be normal because publication is opportunistic`:`producer input is reachable but emitted no rows; check upstream output, selection, or expected sparse publication schedule${cadence?` (visible cadence ${cadence})`:''}`)
 if(!source.valid)return action('inspect-quarantine','all rows are quarantined or invalid; inspect schema drift before expecting flow')
 if(source.sourceDataStale)return action('restore-fresh-production',`newest evidence is outside the ${source.freshnessModel||'configured'} freshness window; check producer and upstream freshness using visible cadence ${cadence||'unknown'}; cadence is diagnostic, not proof the producer ran`)
 if(source.latencyMeasurementBasis==='unknown-provenance')return action('reobserve-provenance','wait for a fresh unrecognized row to establish first-seen provenance; do not fabricate backfill latency')
 if(source.newestPipelineLatencyMs===null||source.newestPipelineLatencyMs===undefined)return action('unknown-latency','pipeline latency is unknown; collect fresh provenance before judging acceptance')
 if(source.newestPipelineLatencyMs>=120e3)return action('investigate-latency-gap','first-seen latency exceeds two minutes; check producer timestamp, ingest scheduling, and clock skew')
 if(!source.freshProduction)return action('restore-fresh-production',`newest evidence is valid carryover older than two minutes; check producer and upstream freshness using visible cadence ${cadence||'unknown'} before expecting continuous fresh-production acceptance`)
 return action('none','no action; evidence is flowing within its freshness model')
}
export async function collectMindstreamSignals({
 now=new Date(),wwvUrl,kalshiParents=new Map(),deskPath=process.env.SAS_DESK_LATEST||'../sas-geo-intelligence/trading-desk/intelligence/latest.md',vaultDir='vault/feed',fetchImpl=fetch,remote=true
}={}){
 const batches=[]
 batches.push(localSignalBatch('sas-desk',()=>({signals:deskFileSignals(deskPath),inputFingerprint:existsSync(deskPath)?deskInputFingerprint(readFileSync(deskPath,'utf8')):null}),()=>existsSync(deskPath)?null:`sas desk snapshot missing: ${deskPath}`))
 batches.push(localSignalBatch('pulse-feed',()=>pulseFeedSignals(vaultDir),()=>existsSync(vaultDir)?null:`pulse feed directory missing: ${vaultDir}`))
 if(remote){
  const jobs=[
   ['wwv-ai',async()=>{const payload=await fetchMarketIntelligence({baseUrl:wwvUrl||process.env.WWV_API_URL||'http://127.0.0.1:8080',fetchImpl});return {signals:wwvOptionSignals(payload),inputFingerprint:wwvInputFingerprint(payload)}}],
   ['kalshi-market',async()=>{
    const groups=await Promise.allSettled(['KXBTC15M','KXETH15M','KXSOL15M'].map(series=>fetchJson(fetchImpl,`https://api.elections.kalshi.com/trade-api/v2/markets?series_ticker=${series}&status=open&limit=3`)))
    const markets=groups.filter(group=>group.status==='fulfilled').flatMap(group=>group.value.markets||[])
    if(!groups.some(group=>group.status==='fulfilled'))throw groups[0]?.reason||Error('Kalshi unavailable')
    return kalshiMarketSignals(markets,{observedAt:now,parents:kalshiParents})
   }],
   ['polymarket-market',async()=>polymarketMarketSignals(await fetchJson(fetchImpl,'https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=8'),{observedAt:now})]
  ]
  const settled=await Promise.allSettled(jobs.map(([,work])=>work()))
  jobs.forEach(([name],index)=>{
   const item=settled[index]
   if(item.status!=='fulfilled')batches.push({name,signals:[],inputFingerprint:null,error:item.reason?.message||String(item.reason)})
   else{
    const output=item.value
    batches.push({name,signals:Array.isArray(output)?output:output?.signals||[],inputFingerprint:output?.inputFingerprint||null,error:null})
   }
  })
 }
 return batches
}
export async function ingestMindstream({dir='runtime/mindstream-events',now=new Date(),ingestPollIntervalMs=90e3,pulseIntervalMs,deskSyncLoopMinutes,...options}={}){
 const priorEvents=readSignalEvents(dir)
 const batches=await collectMindstreamSignals({now,kalshiParents:latestMarketRefs(priorEvents,'kalshi'),...options})
 const seen=new Set(priorEvents.map(signal=>signal.sourceRef))
 const firstSeen=readSignalFirstSeenIndex(dir)
 const semanticSeen=semanticValidityIndex(priorEvents)
 const inputFingerprints=readInputFingerprintIndex(dir)
 const validators=batches.some(batch=>batch.signals.length)?loadValidators():null
 const sources=[]
 let totals={rows:0,valid:0,invalid:0,added:0,deduped:0,quarantined:0}
 for(const batch of batches){
  let result={rows:batch.signals.length,valid:0,invalid:0,added:0,deduped:0,quarantined:0,events:[],validSignals:[]}
  let batchError=batch.error
  let inputObservation={fingerprint:null,novel:null,state:'not-applicable'}
  try{
   result=appendSignalEvents(dir,batch.signals,{at:now.toISOString(),seen,validators,firstSeen,semanticSeen})
   inputObservation=appendInputFingerprintObservation(dir,batch,{at:now.toISOString(),index:inputFingerprints})
  }catch(error){batchError=batchError?`${batchError}; ${error.message}`:error.message}
  for(const key of ['rows','valid','invalid','added','deduped','quarantined'])totals[key]+=result[key]
  const observations=(result.validSignals||[]).map(({signal,firstSeenAt,firstSourceAt,semanticFingerprint,semanticNovel})=>{
   const eventMs=+new Date(signal.at)
   const expiryMs=+new Date(signal.expiresAt)
   const firstSourceMs=+new Date(firstSourceAt||signal.at)
   const firstObservedSourceMs=firstSourceAt?+new Date(firstSourceAt):null
   const firstSeenMs=firstSeenAt?+new Date(firstSeenAt):null
   return {
    firstSeenAt,
    firstSeenMs:Number.isFinite(firstSeenMs)?firstSeenMs:null,
    measuredThisCycle:Number.isFinite(firstSeenMs)&&firstSeenMs===+now,
    firstSeenToNowMs:Number.isFinite(firstSeenMs)?Math.max(0,+now-firstSeenMs):null,
    firstObservedSourceAgeMs:Number.isFinite(firstObservedSourceMs)?Math.max(0,+now-firstObservedSourceMs):null,
    sourceAgeMs:Number.isFinite(eventMs)?Math.max(0,+now-eventMs):null,
    pipelineLatencyMs:Number.isFinite(firstSourceMs)&&Number.isFinite(firstSeenMs)?Math.max(0,firstSeenMs-firstSourceMs):null,
    declaredValidityMs:Number.isFinite(eventMs)&&Number.isFinite(expiryMs)?Math.max(0,expiryMs-eventMs):null,
    semanticFingerprint,
    semanticNovel,
    inputNovel:inputObservation.novel
   }
  }).filter(observation=>observation.sourceAgeMs!==null)
  const newest=observations.sort((a,b)=>a.sourceAgeMs-b.sourceAgeMs)[0]||null
  const firstSeenTimes=observations.map(({firstSeenMs})=>firstSeenMs).filter(time=>Number.isFinite(time))
  const newestSourceAgeMs=newest?newest.sourceAgeMs:null
  const newestPipelineLatencyMs=newest?newest.pipelineLatencyMs:null
  const newestSinceFirstSeenMs=newest?newest.firstSeenToNowMs:null
  const newestFirstObservedSourceAgeMs=newest?newest.firstObservedSourceAgeMs:null
  const latencyMeasurementBasis=!result.valid||!newest?'no-valid-evidence':newestPipelineLatencyMs===null?'unknown-provenance':newest.measuredThisCycle?'measured-this-cycle':'first-seen-carryover'
  const freshnessPolicy=MINDSTREAM_SOURCE_FRESHNESS[batch.name]||{model:'event age',windowMs:120e3,basis:'default two-minute evidence freshness window'}
  const freshnessWindowMs=freshnessPolicy.model==='declared signal validity'?Math.min(freshnessPolicy.maxWindowMs,newest?.declaredValidityMs??freshnessPolicy.maxWindowMs):freshnessPolicy.windowMs
  const noNewEvidence=result.valid>0&&result.added===0
  const sourceDataStale=newestSourceAgeMs!==null&&newestSourceAgeMs>=freshnessWindowMs
  const evidenceState=!result.valid?'no-valid-evidence':result.added?sourceDataStale?'stale-input':'new-evidence':sourceDataStale?'stale-no-new-evidence':'deduped-no-new-evidence'
  const semanticFreshnessRequired=MINDSTREAM_SEMANTIC_FRESHNESS_SOURCES.includes(batch.name)
  const newestSemanticNovel=newest?newest.semanticNovel:null
  const newestInputNovel=newest?newest.inputNovel:null
  const semanticProductionState=!result.valid||!newest?'no-valid-evidence':newestSemanticNovel?'semantic-novel':'semantic-carryover'
  const generatedProductionNovel=!semanticFreshnessRequired||newestSemanticNovel===true||newestInputNovel===true
  const freshProduction=result.valid>0&&!batchError&&!sourceDataStale&&newestSourceAgeMs!==null&&newestSourceAgeMs<120e3
  const freshProductionUnder2Min=freshProduction&&newestPipelineLatencyMs!==null&&newestPipelineLatencyMs<120e3
  const producerProfile=mindstreamProducerProfile(batch.name,{ingestPollIntervalMs,pulseIntervalMs,deskSyncLoopMinutes})
  const source={name:batch.name,...result,events:undefined,validSignals:undefined,error:batchError,newestLatencyMs:newestPipelineLatencyMs,newestPipelineLatencyMs,newestSourceAgeMs,newestSinceFirstSeenMs,newestFirstObservedSourceAgeMs,latencyMeasurementBasis,latestFirstSeenAt:firstSeenTimes.length?new Date(Math.max(...firstSeenTimes)).toISOString():null,noNewEvidence,sourceDataStale,evidenceState,freshnessModel:freshnessPolicy.model,freshnessWindowMs,freshnessBasis:freshnessPolicy.basis,...producerProfile,semanticFreshnessRequired,newestSemanticNovel,newestInputNovel,inputFingerprint:batch.inputFingerprint||null,inputFingerprintState:inputObservation.state,semanticProductionState,generatedProductionNovel,freshProduction,freshProductionUnder2Min,flowing:result.valid>0&&!batchError&&!sourceDataStale}
  source.nextAction=mindstreamNextAction(source)
  sources.push(source)
 }
 const flowingRows=sources.filter(source=>source.flowing)
 const freshProductionRows=flowingRows.filter(source=>source.freshProductionUnder2Min)
 const flowing=flowingRows.length
 const latencyMeasurement={measuredThisCycle:0,firstSeenCarryover:0,unknownProvenance:0}
 const productionEvidence={fresh:0,validityCarryover:0,unknown:0}
 const semanticProduction={novel:0,carryover:0,notApplicable:0}
 const inputProduction={novel:0,carryover:0,notApplicable:0}
 const latencyUnder2Min=flowingRows.length>0&&flowingRows.every(source=>source.newestPipelineLatencyMs!==null&&source.newestPipelineLatencyMs<120e3)
 for(const source of flowingRows){
  if(source.latencyMeasurementBasis==='measured-this-cycle')latencyMeasurement.measuredThisCycle++
  else if(source.latencyMeasurementBasis==='first-seen-carryover')latencyMeasurement.firstSeenCarryover++
  else if(source.latencyMeasurementBasis==='unknown-provenance')latencyMeasurement.unknownProvenance++
  if(source.newestSourceAgeMs===null)productionEvidence.unknown++
  else if(source.newestSourceAgeMs<120e3)productionEvidence.fresh++
  else productionEvidence.validityCarryover++
  if(!source.semanticFreshnessRequired)semanticProduction.notApplicable++
  else if(source.newestSemanticNovel===true)semanticProduction.novel++
  else semanticProduction.carryover++
  if(!source.semanticFreshnessRequired)inputProduction.notApplicable++
  else if(source.newestInputNovel===true)inputProduction.novel++
  else inputProduction.carryover++
 }
 return {generatedAt:now.toISOString(),dir,sources,totals,sourcesFlowing:flowing,acceptance:{atLeastFourSources:flowing>=4,latencyUnder2Min,freshProductionSources:freshProductionRows.length,freshProductionUnder2Min:latencyUnder2Min&&freshProductionRows.length>=4,latencyMeasurement,productionEvidence,semanticProduction,inputProduction}}
}
