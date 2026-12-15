import {createHash,createHmac,timingSafeEqual} from 'node:crypto'
import {appendFileSync,existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {validateContract,writeContractRecord} from '../contracts/index.mjs'
import {fetchMarketIntelligence} from '../wwv-service.mjs'

const hash=text=>createHash('sha256').update(String(text)).digest('hex')
const number=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value))
const jsonHeaders={'content-type':'application/json'}

function iso(value){
 const date=new Date(value)
 return Number.isNaN(+date)?null:date.toISOString()
}
function clone(value){return JSON.parse(JSON.stringify(value))}
function writeJson(file,value){
 writeFileSync(`${file}.tmp`,JSON.stringify(value,null,2)+'\n')
 renameSync(`${file}.tmp`,file)
}

export function loadSourcePolicy(file=new URL('./redistributable-sources.json',import.meta.url)){
 return JSON.parse(readFileSync(file,'utf8'))
}

export function sourcePolicyEntry(policy,pluginId){
 return policy?.sources?.[pluginId]||null
}

export function makeAlert({at,centerId='PC2',mode='paper',source='atlas-alerts',sourceRef,severity='info',message,entityRefs=[]}){
 const eventAt=iso(at)
 return {
  schemaVersion:1,
  id:`alert_${hash(sourceRef).slice(0,24)}`,
  at:eventAt,
  centerId,
  mode,
  source,
  sourceRef,
  severity:['info','warning','critical'].includes(severity)?severity:'info',
  message:String(message||'').slice(0,1200),
  entityRefs:[...new Set((entityRefs||[]).filter(ref=>typeof ref==='string'&&ref.trim()).map(ref=>ref.slice(0,160)))]
 }
}

function isProductAlertSource(pluginId){
 return /^earth\.sec-current-nt10[kq]-late-filings$/.test(pluginId||'')
  ||/^earth\.(ercot|caiso|nyiso|isone|miso)-real-time-power-prices$/.test(pluginId||'')
  ||pluginId==='earth.tradingview-global-economic-calendar'
  ||pluginId==='earth.hormuz-transit-crossings'
}

const secLateFilingAliases={
 formType:['formType','form_type','form'],
 eventType:['eventType','event_type'],
 accessionNumber:['accessionNumber','accession_number','accession'],
 companyName:['companyName','company_name','issuerName','issuer_name'],
 cik:['cik','CIK'],
 ticker:['ticker','symbol'],
 filingDate:['filingDate','filing_date','filedAt','filed_at']
}

function cleanText(value,maxLength=160){
 if(typeof value==='number'||typeof value==='boolean')return String(value)
 if(typeof value!=='string')return null
 const text=value.replace(/\s+/g,' ').trim()
 return text?text.slice(0,maxLength):null
}

function aliasedFact(event,aliases,maxLength=160){
 const facts=event?.facts&&typeof event.facts==='object'?event.facts:{}
 for(const key of aliases){
  const value=cleanText(facts[key],maxLength)
  if(value)return value
 }
 for(const key of aliases){
  const value=cleanText(event?.[key],maxLength)
  if(value)return value
 }
 return null
}

export function normalizeSecLateFilingInput(event){
 const normalized={}
 for(const [key,aliases] of Object.entries(secLateFilingAliases)){
  const value=aliasedFact(event,aliases,key==='companyName'?120:160)
  if(value)normalized[key]=value
 }
 return normalized
}

const hormuzTransitAliases={
 direction:['direction','transitDirection','transit_direction'],
 gapHours:['gapHours','gap_hours','zoneTransitionGapHours','zone_transition_gap_hours'],
 deadweightTonnage:['deadweightTonnage','deadweight_tonnage','dwt']
}
function aliasedNumber(event,aliases){
 const value=aliasedFact(event,aliases,80)
 if(value===null)return null
 const numericValue=Number(value)
 return Number.isFinite(numericValue)?numericValue:null
}
export function normalizeHormuzTransitInput(event){
 const normalized={}
 const direction=aliasedFact(event,hormuzTransitAliases.direction,80)
 const gapHours=aliasedNumber(event,hormuzTransitAliases.gapHours)
 const deadweightTonnage=aliasedNumber(event,hormuzTransitAliases.deadweightTonnage)
 if(direction)normalized.direction=direction
 if(gapHours!==null)normalized.gapHours=gapHours
 if(deadweightTonnage!==null)normalized.deadweightTonnage=deadweightTonnage
 return normalized
}

function isCanonicalSecLateFiling(input){
 const form=String(input.formType||'').toUpperCase().replace(/\s+/g,' ').trim()
 if(['NT 10-K','NT 10-Q','NT 10-K/A','NT 10-Q/A'].includes(form))return true
 const eventType=String(input.eventType||'').toLowerCase().replace(/[ _]+/g,'-')
 return !form&&eventType==='late-filing-notification'
}

function referencePart(value,fallback='unreferenced'){
 return String(value||'').replace(/[^A-Za-z0-9_-]/g,'').slice(0,80)||fallback
}

function recordSkip(skipped,detector,reason){
 skipped[reason]=(skipped[reason]||0)+1
 skipped.byDetector??={}
 skipped.byDetector[detector]??={}
 skipped.byDetector[detector][reason]=(skipped.byDetector[detector][reason]||0)+1
}

export function deriveAtlasAlerts(snapshot,{policy=loadSourcePolicy(),minEventSeverity=.7,minCorrelationStrength=.75}={}){
 const alerts=[]
 const skipped={notRedistributable:0,belowThreshold:0,unverifiable:0,byDetector:{}}
 const worldEvents=snapshot?.worldEvents||snapshot?.world_events||[]
 const correlations=snapshot?.correlations||[]
 const eventsById=new Map()
 for(const event of worldEvents){
  const pluginId=event.pluginId||event.plugin_id
  const entityId=event.entityId||event.entity_id
  if(entityId)eventsById.set(`${pluginId||''}:${entityId}`,{...event,pluginId,entityId})
 }
 for(const event of eventsById.values()){
  if(isProductAlertSource(event.pluginId))continue
  const policyEntry=sourcePolicyEntry(policy,event.pluginId)
  if(!policyEntry){recordSkip(skipped,'world-event','notRedistributable');continue}
  const severity=clamp(number(event.severity),0,1)
  if(severity<minEventSeverity){recordSkip(skipped,'world-event','belowThreshold');continue}
  const at=iso(event.timestamp)||iso(snapshot?.generatedAt||snapshot?.generated_at)
  const entityId=event.entityId
  const sourceRef=`wwv:world:${event.pluginId}:${entityId}:${at||'undated'}:${severity.toFixed(2)}`
  alerts.push(makeAlert({
   at,centerId:'PC2',mode:'paper',sourceRef,
   severity:severity>=.85?'critical':'warning',
   message:`Derived geospatial risk alert: ${event.label||entityId} shows ${event.kind||'event'} severity ${severity.toFixed(2)}. This is a derived signal, not redistributed source content. Attribution: ${policyEntry.attribution}`,
   entityRefs:[entityId,event.pluginId]
  }))
 }
 for(const correlation of correlations){
  const entityId=correlation.entityId||correlation.entity_id
  const claimedPluginId=correlation.pluginId||correlation.plugin_id
  let event=null
  let pluginId=claimedPluginId
  if(pluginId)event=eventsById.get(`${pluginId}:${entityId}`)
  else{
   const matches=[...eventsById.values()].filter(item=>item.entityId===entityId)
   if(matches.length===1){
    event=matches[0]
    pluginId=event.pluginId
   }
  }
  if(!event||!pluginId){recordSkip(skipped,'correlation','unverifiable');continue}
  const policyEntry=sourcePolicyEntry(policy,pluginId)
  if(!policyEntry){recordSkip(skipped,'correlation','notRedistributable');continue}
  const strength=clamp(number(correlation.strength),0,1)
  if(strength<minCorrelationStrength){recordSkip(skipped,'correlation','belowThreshold');continue}
  const newsId=correlation.newsId||correlation.news_id
  const at=iso(event?.timestamp)||iso(snapshot?.generatedAt||snapshot?.generated_at)
  const sourceRef=`wwv:correlation:${pluginId}:${newsId}:${entityId}:${strength.toFixed(2)}`
  alerts.push(makeAlert({
   at,centerId:'PC2',mode:'paper',sourceRef,
   severity:strength>=.9?'critical':'warning',
   message:`Derived catalyst correlation: ${correlation.entityLabel||correlation.entity_label||entityId} corroborates a market-moving geospatial catalyst (${correlation.reason||'derived evidence overlap'}, strength ${strength.toFixed(2)}). This alert intentionally omits the underlying headline and raw source payload. Attribution: ${policyEntry.attribution}`,
   entityRefs:[entityId,pluginId,newsId].filter(Boolean)
  }))
 }
 return {alerts,skipped}
}

export function deriveProductAlerts(snapshot,{policy=loadSourcePolicy(),powerSpikePrice=150,powerNegativePrice=-10,powerCongestionSpread=75,macroSurprisePct=20,hormuzGapHours=12}={}){
 const alerts=[]
 const skipped={notRedistributable:0,belowThreshold:0,unsupported:0,byDetector:{}}
 const worldEvents=snapshot?.worldEvents||snapshot?.world_events||[]
 const fact=(event,key)=>event?.facts?.[key]
 const numeric=(event,key)=>Number.isFinite(Number(fact(event,key)))?Number(fact(event,key)):null
 for(const event of worldEvents){
  const pluginId=event.pluginId||event.plugin_id
  const policyEntry=sourcePolicyEntry(policy,pluginId)
  if(!isProductAlertSource(pluginId))continue
  const isSecLate=/^earth\.sec-current-nt10[kq]-late-filings$/.test(pluginId||'')
  const isPower=/^earth\.(ercot|caiso|nyiso|isone|miso)-real-time-power-prices$/.test(pluginId||'')
  const isMacro=pluginId==='earth.tradingview-global-economic-calendar'
  const isHormuz=pluginId==='earth.hormuz-transit-crossings'
  if(!isSecLate&&!isPower&&!isMacro&&!isHormuz)continue
  const detector=isSecLate?'sec-late-filing':isPower?'grid-power':isMacro?'macro-surprise':'hormuz-transit'
  if(!policyEntry){recordSkip(skipped,detector,'notRedistributable');continue}
  const at=iso(event.timestamp)||iso(snapshot?.generatedAt||snapshot?.generated_at)
  const entityId=event.entityId||event.entity_id
  if(!entityId){recordSkip(skipped,detector,'unsupported');continue}
  if(isSecLate){
   const input=normalizeSecLateFilingInput(event)
   if(!isCanonicalSecLateFiling(input)){recordSkip(skipped,detector,'unsupported');continue}
   const form=String(input.formType||'').toUpperCase().replace(/\s+/g,' ').trim()
   const annual=form.includes('10-K')
   const accessionRef=input.accessionNumber?referencePart(input.accessionNumber):''
   const sourceIdentity=accessionRef&&!String(entityId).includes(accessionRef)?`${entityId}:${accessionRef}`:String(entityId)
   const subject=input.companyName||(input.cik?`issuer CIK ${input.cik}`:input.accessionNumber?`accession ${input.accessionNumber}`:'a watched issuer')
   alerts.push(makeAlert({
    at,centerId:'PC2',mode:'paper',sourceRef:`atlas:product:sec-late-filing:${pluginId}:${sourceIdentity}`,
    severity:annual?'critical':'warning',
    message:`SEC late-filing alert: ${subject} filed ${form||'a 12b-25 late-filing notification'}. This is a derived corporate-disclosure risk signal; the filing narrative, headlines, links and raw source payload are intentionally omitted. Attribution: ${policyEntry.attribution}`,
    entityRefs:[entityId,pluginId,input.accessionNumber,input.cik,input.ticker].filter(Boolean)
   }))
   continue
  }
  if(isMacro){
   const surprise=numeric(event,'surpriseVsForecastPct')
   const importance=numeric(event,'importanceScore')
   const actual=numeric(event,'actualValue')??numeric(event,'actualRaw')
   if(surprise===null||actual===null||importance===null){recordSkip(skipped,detector,'unsupported');continue}
   if(Math.abs(surprise)<macroSurprisePct||importance<2){recordSkip(skipped,detector,'belowThreshold');continue}
   const direction=String(fact(event,'surpriseDirection')||(surprise>=0?'above-forecast':'below-forecast'))
   alerts.push(makeAlert({
    at,centerId:'PC2',mode:'paper',sourceRef:`atlas:product:macro-surprise:${pluginId}:${entityId}`,
    severity:Math.abs(surprise)>=macroSurprisePct*2.5?'critical':'warning',
    message:`Macro release surprise alert: ${event.label||fact(event,'eventTitle')||entityId} printed ${direction} by ${Math.abs(surprise).toFixed(1)}% versus forecast. This is a derived numeric surprise signal; the source narrative and raw payload are intentionally omitted. Attribution: ${policyEntry.attribution}`,
    entityRefs:[entityId,pluginId,String(fact(event,'country')||'')].filter(Boolean)
   }))
   continue
  }
  if(isHormuz){
   const input=normalizeHormuzTransitInput(event)
   const gap=input.gapHours
   const tonnage=input.deadweightTonnage
   if(gap===undefined){recordSkip(skipped,detector,'unsupported');continue}
   if(gap<hormuzGapHours){recordSkip(skipped,detector,'belowThreshold');continue}
   const direction=input.direction||'unclassified'
   alerts.push(makeAlert({
    at,centerId:'PC2',mode:'paper',sourceRef:`atlas:product:hormuz-transit:${pluginId}:${entityId}`,
    severity:gap>=hormuzGapHours*2?'critical':'warning',
    message:`Hormuz chokepoint transit alert: a ${direction} crossing shows a ${gap.toFixed(1)}h zone-transition gap${tonnage?` with about ${Math.round(tonnage).toLocaleString()} DWT`:''}. This is a derived shipping-flow disruption signal; vessel-identifying raw payload fields are intentionally omitted. Attribution: ${policyEntry.attribution}`,
    entityRefs:[entityId,pluginId,direction].filter(Boolean)
   }))
   continue
  }
  const price=numeric(event,'currentRealTimePrice')
  const spread=numeric(event,'crossHubPriceSpread')
  const changePct=numeric(event,'priceChangePct')
  const spiked=price!==null&&price>=powerSpikePrice
  const negative=price!==null&&price<=powerNegativePrice
  const congested=spread!==null&&spread>=powerCongestionSpread
  if(price===null&&spread===null){recordSkip(skipped,detector,'unsupported');continue}
  if(!spiked&&!negative&&!congested){recordSkip(skipped,detector,'belowThreshold');continue}
  const driver=spiked?`real-time price $${price.toFixed(2)}/MWh`:negative?`negative real-time price $${price.toFixed(2)}/MWh`:`cross-hub congestion spread $${spread.toFixed(2)}/MWh`
  alerts.push(makeAlert({
   at,centerId:'PC2',mode:'paper',sourceRef:`atlas:product:grid-power:${pluginId}:${entityId}:${String(fact(event,'operatingDate')||(at||'undated').slice(0,10))}`,
   severity:(price!==null&&(price>=powerSpikePrice*2||price<=powerNegativePrice*3))?'critical':'warning',
   message:`Grid power-market alert: ${event.label||entityId} shows ${driver}${changePct===null?'':` after a ${(changePct*100).toFixed(1)}% operating-day move`}. This is a derived market-structure signal, not redistributed source content. Attribution: ${policyEntry.attribution}`,
   entityRefs:[entityId,pluginId,String(fact(event,'hubKey')||'')].filter(Boolean)
  }))
 }
 return {alerts,skipped}
}


export function alertType(sourceRef){
 const ref=String(sourceRef||'')
 for(const type of ['sec-late-filing','grid-power','macro-surprise','hormuz-transit'])if(ref.includes(`atlas:product:${type}:`))return type
 if(ref.startsWith('wwv:correlation:'))return 'correlation'
 if(ref.startsWith('wwv:world:'))return 'world-event'
 return 'other'
}

export function readAlertLabels(dir){
 const file=join(dir,'labels.jsonl')
 if(!existsSync(file))return []
 return readFileSync(file,'utf8').split('\n').filter(Boolean).map(line=>{
  try{return JSON.parse(line)}catch{return null}
 }).filter(Boolean)
}

export function latestAlertLabels(labels){
 const latest=new Map()
 for(const row of labels||[])if(row?.alertId)latest.set(row.alertId,row)
 return latest
}

export function appendAlertLabel(dir,{alertId,label,operator='operator:web',at=new Date().toISOString()}={}){
 const alert=readAlertEvents(dir).find(item=>item.id===alertId)
 if(!alert)throw Error('atlas alert not found')
 if(!['true_positive','false_positive','unclear'].includes(label))throw Error('label must be true_positive, false_positive or unclear')
 mkdirSync(dir,{recursive:true})
 const row={
  schemaVersion:1,
  id:`label_${hash(`${alertId}:${label}:${at}`).slice(0,24)}`,
  at,
  centerId:alert.centerId,
  mode:alert.mode,
  source:'atlas-alert-labeler',
  sourceRef:`atlas-alert:${alertId}`,
  alertId,
  label,
  operator:String(operator||'operator:web').slice(0,120)
 }
 const validation=validateContract('AlertLabel',row)
 if(!validation.valid)throw Error(`invalid alert label: ${validation.errors.join('; ')}`)
 appendFileSync(join(dir,'labels.jsonl'),`${JSON.stringify(row)}\n`)
 return row
}

export function alertPrecision(alerts,labels){
 const latest=latestAlertLabels(labels)
 const alertTypes=new Map((alerts||[]).map(alert=>[alert.id,alertType(alert.sourceRef)]))
 const activity=new Map()
 for(const row of labels||[]){
  const type=alertTypes.get(row?.alertId)
  const at=iso(row?.at)
  if(!type||!at||!['true_positive','false_positive','unclear'].includes(row?.label))continue
  if(!activity.has(type))activity.set(type,{firstLabelAt:at,lastLabelAt:at,days:new Set()})
  const item=activity.get(type)
  if(at<item.firstLabelAt)item.firstLabelAt=at
  if(at>item.lastLabelAt)item.lastLabelAt=at
  item.days.add(at.slice(0,10))
 }
 const byType={}
 for(const alert of alerts||[]){
  const type=alertTypes.get(alert.id)
  if(!byType[type])byType[type]={type,alerts:0,labeled:0,unlabeled:0,truePositive:0,falsePositive:0,unclear:0,precision:null,coverage:null,firstLabelAt:null,lastLabelAt:null,labelSpanDays:0,distinctLabelDays:0,twoWeeksOfLabels:false,precisionAtLeast70:false,evidenceState:'insufficient-labels',acceptanceMet:false}
  const bucket=byType[type]
  bucket.alerts++
  const label=latest.get(alert.id)?.label
  if(label==='true_positive')bucket.truePositive++
  else if(label==='false_positive')bucket.falsePositive++
  else if(label==='unclear')bucket.unclear++
  else bucket.unlabeled++
  if(['true_positive','false_positive','unclear'].includes(label))bucket.labeled++
 }
 for(const bucket of Object.values(byType)){
  const decided=bucket.truePositive+bucket.falsePositive
  const span=activity.get(bucket.type)
  bucket.decided=decided
  bucket.precision=decided?bucket.truePositive/decided:null
  bucket.coverage=bucket.alerts?bucket.labeled/bucket.alerts:null
  if(span){
   bucket.firstLabelAt=span.firstLabelAt
   bucket.lastLabelAt=span.lastLabelAt
   bucket.labelSpanDays=(+new Date(span.lastLabelAt)-+new Date(span.firstLabelAt))/864e5
   bucket.distinctLabelDays=span.days.size
  }
  bucket.twoWeeksOfLabels=bucket.labelSpanDays>=14
  bucket.precisionAtLeast70=bucket.precision!==null&&bucket.precision>=.7
  bucket.evidenceState=!bucket.labeled?'insufficient-labels':!decided?'insufficient-decided-labels':!bucket.twoWeeksOfLabels?'insufficient-history':bucket.precisionAtLeast70?'acceptance-evidence':'below-precision-target'
  bucket.acceptanceMet=bucket.evidenceState==='acceptance-evidence'
 }
 return Object.values(byType).sort((a,b)=>a.type.localeCompare(b.type))
}

function alertEvidencePacket(alert,type=alertType(alert.sourceRef)){
 return {
  type,
  sourceRef:alert.sourceRef,
  at:alert.at,
  severity:alert.severity,
  centerId:alert.centerId,
  mode:alert.mode,
  source:alert.source,
  entityRefs:[...(alert.entityRefs||[])],
  message:alert.message
 }
}

export function alertLabelQueue(alerts,labels,{limit=null}={}){
 const latest=latestAlertLabels(labels)
 const severityOrder={critical:0,warning:1,info:2}
 const typeOrder=type=>['sec-late-filing','grid-power','macro-surprise','hormuz-transit'].includes(type)?0:type==='correlation'?1:type==='world-event'?2:3
 const rows=[]
 for(const alert of alerts||[]){
  const latestLabel=latest.get(alert.id)?.label
  if(latestLabel==='true_positive'||latestLabel==='false_positive')continue
  const type=alertType(alert.sourceRef)
  const state=latestLabel==='unclear'?'unclear':'unlabeled'
  rows.push({
   sort:{
    state:state==='unlabeled'?0:1,
    severity:severityOrder[alert.severity]??3,
    type:typeOrder(type),
    at:+new Date(alert.at)||0,
    sourceRef:String(alert.sourceRef||'')
   },
   alertId:alert.id,
   type,
   label:state,
   priorityReason:state==='unclear'?'unclear label needs resolution; higher severity and older evidence first':'unlabeled alert; higher severity and older evidence first',
   evidencePacket:alertEvidencePacket(alert,type)
  })
 }
 rows.sort((a,b)=>a.sort.state-b.sort.state||a.sort.severity-b.sort.severity||a.sort.type-b.sort.type||a.sort.at-b.sort.at||a.sort.sourceRef.localeCompare(b.sort.sourceRef))
 const limited=Number.isFinite(limit)?rows.slice(0,Math.max(0,limit)):rows
 return limited.map(({sort,...row},index)=>({...row,queueRank:index+1}))
}

export function alertLabelAudit(alerts,labels){
 const alertTypes=new Map((alerts||[]).map(alert=>[alert.id,alertType(alert.sourceRef)]))
 const history=new Map()
 for(const row of labels||[]){
  if(!alertTypes.has(row?.alertId)||!['true_positive','false_positive','unclear'].includes(row?.label))continue
  if(!history.has(row.alertId))history.set(row.alertId,[])
  history.get(row.alertId).push(row)
 }
 const byType={}
 const contradictions=[]
 for(const alert of alerts||[]){
  const type=alertTypes.get(alert.id)
  if(!byType[type])byType[type]={type,alerts:0,labeledAlerts:0,labelRows:0,multiLabelAlerts:0,contradictoryAlerts:0,unresolvedContradictoryAlerts:0,everUnclearAlerts:0,latestUnclearAlerts:0}
  const bucket=byType[type]
  bucket.alerts++
  const rows=history.get(alert.id)||[]
  if(!rows.length)continue
  const counts={truePositive:0,falsePositive:0,unclear:0}
  let transitions=0
  for(const [index,row] of rows.entries()){
   if(row.label==='true_positive')counts.truePositive++
   else if(row.label==='false_positive')counts.falsePositive++
   else if(row.label==='unclear')counts.unclear++
   if(index&&rows[index-1].label!==row.label)transitions++
  }
  const latestLabel=rows.at(-1)?.label||null
  bucket.labeledAlerts++
  bucket.labelRows+=rows.length
  if(rows.length>1)bucket.multiLabelAlerts++
  if(counts.unclear)bucket.everUnclearAlerts++
  if(latestLabel==='unclear')bucket.latestUnclearAlerts++
  if(counts.truePositive&&counts.falsePositive){
   const needsResolution=latestLabel==='unclear'
   bucket.contradictoryAlerts++
   if(needsResolution)bucket.unresolvedContradictoryAlerts++
   contradictions.push({
    alertId:alert.id,
    type,
    latestLabel,
    needsResolution,
    reviewState:needsResolution?'needs-resolution':'latest-decided',
    labelRows:rows.length,
    truePositive:counts.truePositive,
    falsePositive:counts.falsePositive,
    unclear:counts.unclear,
    firstLabelAt:iso(rows[0]?.at),
    lastLabelAt:iso(rows.at(-1)?.at),
    transitions,
    labelSequence:rows.slice(-6).map(row=>({label:row.label,at:iso(row.at)})),
    evidencePacket:alertEvidencePacket(alert,type)
   })
  }
 }
 contradictions.sort((a,b)=>(b.needsResolution?1:0)-(a.needsResolution?1:0)||(+new Date(b.lastLabelAt)||0)-(+new Date(a.lastLabelAt)||0)||a.alertId.localeCompare(b.alertId))
 return {byType:Object.values(byType).sort((a,b)=>a.type.localeCompare(b.type)),contradictions}
}

export function readAlertEvents(dir){
 const file=join(dir,'Alert.jsonl')
 if(!existsSync(file))return []
 return readFileSync(file,'utf8').split('\n').filter(Boolean).map(line=>{
  try{return JSON.parse(line)}catch{return null}
 }).filter(Boolean)
}

export function appendAlertEvents(dir,alerts,{at=new Date().toISOString(),seen:sharedSeen}={}){
 mkdirSync(dir,{recursive:true})
 const file=join(dir,'Alert.jsonl')
 const seen=sharedSeen||new Set(readAlertEvents(dir).map(alert=>alert.sourceRef))
 const result={rows:alerts.length,added:0,deduped:0,quarantined:0,events:[]}
 for(const alert of alerts){
  if(seen.has(alert.sourceRef)){result.deduped++;continue}
  const validation=validateContract('Alert',alert)
  if(!validation.valid){
   writeContractRecord({dir,name:'Alert',payload:alert,at})
   result.quarantined++
   continue
  }
  appendFileSync(file,`${JSON.stringify(alert)}\n`)
  seen.add(alert.sourceRef)
  result.added++
  result.events.push(alert)
 }
 return result
}

async function fetchJson(fetchImpl,url){
 const response=await fetchImpl(url,{signal:AbortSignal.timeout(10e3)})
 if(!response.ok)throw Error(`GET ${url} failed ${response.status}`)
 return response.json()
}

export async function ingestAtlasAlerts({dir='runtime/atlas-alerts',wwvUrl=process.env.WWV_API_URL||'http://127.0.0.1:8080',fetchImpl=fetch,policy=loadSourcePolicy(),now=new Date()}={}){
 const payload=await fetchMarketIntelligence({baseUrl:wwvUrl,fetchImpl})
 const derived=deriveAtlasAlerts(payload,{policy})
 const product=deriveProductAlerts(payload,{policy})
 const prior=readAlertEvents(dir)
 const result=appendAlertEvents(dir,[...derived.alerts,...product.alerts],{at:now.toISOString(),seen:new Set(prior.map(alert=>alert.sourceRef))})
 return {generatedAt:now.toISOString(),...result,skipped:{generic:derived.skipped,product:product.skipped},events:result.events}
}

export function hashApiKey(key){
 return hash(`atlas-api-key:${key}`)
}

export function parseApiKeys(value=process.env.ATLAS_API_KEYS||''){
 return new Set(String(value).split(',').map(key=>key.trim()).filter(Boolean).map(hashApiKey))
}

export function authorizeOperatorToken({configuredToken=process.env.ATLAS_OPERATOR_TOKEN||'',providedToken}={}){
 if(!configuredToken)return {ok:false,status:503,error:'atlas operator token is not configured'}
 if(!providedToken)return {ok:false,status:401,error:'missing atlas operator token'}
 const a=Buffer.from(hash(`atlas-operator:${providedToken}`))
 const b=Buffer.from(hash(`atlas-operator:${configuredToken}`))
 if(a.length===b.length&&timingSafeEqual(a,b))return {ok:true}
 return {ok:false,status:403,error:'invalid atlas operator token'}
}

export function authorizeApiKey({configuredKeys,providedKey}){
 if(!configuredKeys?.size)return {ok:false,status:503,error:'atlas api keys are not configured'}
 if(!providedKey)return {ok:false,status:401,error:'missing atlas api key'}
 const digest=hashApiKey(providedKey)
 for(const configured of configuredKeys){
  const a=Buffer.from(digest)
  const b=Buffer.from(configured)
  if(a.length===b.length&&timingSafeEqual(a,b))return {ok:true,keyHash:digest}
 }
 return {ok:false,status:403,error:'invalid atlas api key'}
}

export function createRateLimiter({limit=60,windowMs=60e3}={}){
 const buckets=new Map()
 return (key,{now=Date.now()}={})=>{
  const windowStart=Math.floor(now/windowMs)*windowMs
  const bucket=buckets.get(key)||{windowStart,count:0}
  if(bucket.windowStart!==windowStart){
   bucket.windowStart=windowStart
   bucket.count=0
  }
  bucket.count++
  buckets.set(key,bucket)
  if(buckets.size>128)for(const [bucketKey,item] of buckets)if(item.windowStart!==windowStart)buckets.delete(bucketKey)
  return {allowed:bucket.count<=limit,remaining:Math.max(0,limit-bucket.count),resetAt:new Date(windowStart+windowMs).toISOString(),count:bucket.count}
 }
}

export function loadDeliveries(file){
 if(!existsSync(file))return {}
 const parsed=JSON.parse(readFileSync(file,'utf8')||'{}')
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('delivery store must be an object')
 return parsed
}
export function saveDeliveries(file,deliveries){writeJson(file,deliveries)}

export function webhookSignature(secret,body,timestamp){
 return `sha256=${createHmac('sha256',secret).update(`${timestamp}.${body}`).digest('hex')}`
}

export function approvedPublishRefs(approvals,{now=new Date()}={}){
 return new Set((approvals||[]).filter(approval=>approval.kind==='publish'&&approval.status==='approved'&&+new Date(approval.expiresAt)>+now).map(approval=>approval.actionRef))
}

function approvedPublishExpiries(approvals,{now=new Date()}={}){
 return new Map((approvals||[]).filter(approval=>approval.kind==='publish'&&approval.status==='approved'&&+new Date(approval.expiresAt)>+now).map(approval=>[approval.actionRef,approval.expiresAt]))
}

async function deliverAlertWebhooksUnlocked({dir='runtime/atlas-alerts',alerts,approvals,webhookUrl=process.env.ATLAS_WEBHOOK_URL,secret=process.env.ATLAS_WEBHOOK_SECRET,fetchImpl=fetch,now=new Date(),clock=()=>new Date(),limit=20,maxAttempts=4,baseBackoffMs=30e3}={}){
 const file=join(dir,'deliveries.json')
 const deliveries=loadDeliveries(file)
 const result={considered:0,approved:0,attempted:0,delivered:0,failed:0,deferred:0,skipped:false}
 if(!webhookUrl||!secret){result.skipped=true;return {...result,reason:'webhook url or secret not configured'}}
 const startedAt=clock()
 const approved=approvedPublishExpiries(approvals,{now:startedAt})
 const rows=alerts||[]
 result.considered=rows.length
 const candidates=rows.filter(alert=>{
  const actionRef=`atlas-alert:${alert.id}`
  if(!approved.has(actionRef))return false
  const current=deliveries[alert.id]||{status:'pending',attempts:0}
  if(current.status==='delivered'||current.status==='failed')return false
  if(current.nextAttemptAt&&+new Date(current.nextAttemptAt)>+startedAt){result.deferred++;return false}
  return true
 })
 result.approved=candidates.length
 for(const alert of candidates.slice(0,limit)){
  const actionRef=`atlas-alert:${alert.id}`
  const current=deliveries[alert.id]||{status:'pending',attempts:0}
  const attemptNow=clock()
  if(+new Date(approved.get(actionRef))<=+attemptNow)continue
  result.attempted++
  const timestamp=attemptNow.toISOString()
  const body=JSON.stringify({schemaVersion:1,type:'atlas-alert',approvalRef:actionRef,sentAt:timestamp,alert})
  try{
   const response=await fetchImpl(webhookUrl,{method:'POST',signal:AbortSignal.timeout(10e3),headers:{...jsonHeaders,'x-atlas-alert-id':alert.id,'x-atlas-timestamp':timestamp,'x-atlas-signature':webhookSignature(secret,body,timestamp)},body})
   if(!response.ok)throw Error(`webhook failed ${response.status}`)
   deliveries[alert.id]={status:'delivered',attempts:current.attempts+1,deliveredAt:timestamp,lastStatus:response.status}
   result.delivered++
  }catch(error){
   const attempts=current.attempts+1
   const exhausted=attempts>=maxAttempts
   deliveries[alert.id]={status:exhausted?'failed':'pending',attempts,lastError:String(error.message||error).slice(0,240),lastAttemptAt:timestamp,...(exhausted?{}:{nextAttemptAt:new Date(+attemptNow+baseBackoffMs*2**(attempts-1)).toISOString()})}
   result.failed++
  }
 }
 mkdirSync(dir,{recursive:true})
 saveDeliveries(file,deliveries)
 return result
}

let deliveryQueue=Promise.resolve()
export async function deliverAlertWebhooks(options={}){
 const run=deliveryQueue.then(()=>deliverAlertWebhooksUnlocked(options))
 deliveryQueue=run.catch(()=>{})
 return run
}

export function atlasAlertsReport(dir='runtime/atlas-alerts',{limit=100}={}){
 const allAlerts=readAlertEvents(dir)
 const alerts=allAlerts.slice(-limit).reverse()
 const labels=readAlertLabels(dir)
 const latest=latestAlertLabels(labels)
 const precision=alertPrecision(allAlerts,labels)
 const labelQueue=alertLabelQueue(allAlerts,labels)
 const labelAudit=alertLabelAudit(allAlerts,labels)
 return {
  generatedAt:new Date().toISOString(),
  alerts,
  count:alerts.length,
  totalAlerts:allAlerts.length,
  severities:alerts.reduce((acc,alert)=>({...acc,[alert.severity]:(acc[alert.severity]||0)+1}),{}),
  labelStates:Object.fromEntries([...latest.entries()].map(([alertId,row])=>[alertId,row.label])),
  precision,
  labelQueue:labelQueue.slice(0,24),
  labelQueueSummary:{
   unresolved:labelQueue.length,
   unlabeled:labelQueue.filter(row=>row.label==='unlabeled').length,
   unclear:labelQueue.filter(row=>row.label==='unclear').length,
   returned:Math.min(24,labelQueue.length)
  },
  labelAudit:{
   byType:labelAudit.byType,
   contradictionCount:labelAudit.contradictions.length,
   unresolvedContradictionCount:labelAudit.contradictions.filter(row=>row.needsResolution).length,
   contradictions:labelAudit.contradictions.slice(0,12),
   returnedContradictions:Math.min(12,labelAudit.contradictions.length)
  },
  labelAcceptance:{
   evaluatedTypes:precision.length,
   acceptedTypes:precision.filter(row=>row.acceptanceMet).length,
   allTypesMet:precision.length>0&&precision.every(row=>row.acceptanceMet),
   insufficientEvidence:precision.filter(row=>!row.acceptanceMet).map(row=>({type:row.type,evidenceState:row.evidenceState,coverage:row.coverage,decided:row.decided,labelSpanDays:row.labelSpanDays,precision:row.precision}))
  }
 }
}
