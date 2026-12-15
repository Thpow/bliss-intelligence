import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {appendAlertEvents,appendAlertLabel,alertLabelAudit,alertLabelQueue,alertPrecision,alertType,atlasAlertsReport,authorizeApiKey,createRateLimiter,deriveAtlasAlerts,deriveProductAlerts,deliverAlertWebhooks,ingestAtlasAlerts,normalizeHormuzTransitInput,normalizeSecLateFilingInput,parseApiKeys,authorizeOperatorToken,readAlertEvents,readAlertLabels,webhookSignature} from '../atlas/alerts.mjs'
import {validateContract} from '../contracts/index.mjs'

const policy={default:'deny',sources:{'earth.hormuz-crossings':{license:'CC BY 4.0',attribution:'Fixture attribution'}}}
const allowedEvent={entityId:'entity-1',pluginId:'earth.hormuz-crossings',label:'Hormuz crossing anomaly',latitude:26,longitude:56,timestamp:'2026-12-14T12:00:00Z',kind:'conflict',severity:.91}
const deniedEvent={entityId:'entity-2',pluginId:'earth.coinbase-bitcoin-orderbook',label:'Restricted market source',latitude:0,longitude:0,timestamp:'2026-12-14T12:00:00Z',kind:'market',severity:1}

function tmpdirPath(){
 return mkdtempSync(join(tmpdir(),'atlas-alerts-'))
}

test('derived alerts use only redistributable sources and omit raw headlines',()=>{
 const result=deriveAtlasAlerts({
  generatedAt:'2026-12-14T12:05:00Z',
  worldEvents:[allowedEvent,deniedEvent,{...allowedEvent,entityId:'entity-low',severity:.2}],
  correlations:[{newsId:'news-1',newsTitle:'COPYRIGHTED HEADLINE',entityId:'entity-1',entityLabel:'Hormuz crossing anomaly',pluginId:'earth.hormuz-crossings',reason:'shared location/event terminology',strength:.95}]
 },{policy})
 assert.equal(result.alerts.length,2)
 assert.equal(result.skipped.notRedistributable,1)
 assert.equal(result.skipped.belowThreshold,1)
 assert.deepEqual(result.skipped.byDetector,{
  'world-event':{notRedistributable:1,belowThreshold:1}
 })
 assert.ok(result.alerts.every(alert=>alert.centerId==='PC2'&&alert.mode==='paper'))
 assert.ok(result.alerts.some(alert=>alert.severity==='critical'))
 assert.ok(result.alerts.every(alert=>alert.message.includes('Attribution: Fixture attribution')))
 assert.ok(!JSON.stringify(result.alerts).includes('COPYRIGHTED HEADLINE'))
})

test('correlations cannot borrow an allowed license or collapse cross-plugin entities',()=>{
 const sharedPolicy={default:'deny',sources:{'earth.hormuz-crossings':{license:'CC BY 4.0',attribution:'Allowed attribution'},'earth.allowed-market':{license:'CC0',attribution:'Market attribution'}}}
 const second={...allowedEvent,entityId:'shared',pluginId:'earth.allowed-market'}
 const deniedShared={...deniedEvent,entityId:'shared'}
 const distinct=deriveAtlasAlerts({worldEvents:[{...allowedEvent,entityId:'shared'},second],correlations:[]},{policy:sharedPolicy})
 assert.equal(distinct.alerts.length,2)
 assert.ok(distinct.alerts.some(alert=>alert.entityRefs.includes('earth.hormuz-crossings')))
 assert.ok(distinct.alerts.some(alert=>alert.entityRefs.includes('earth.allowed-market')))
 const laundering=deriveAtlasAlerts({worldEvents:[deniedShared],correlations:[{entityId:'shared',pluginId:'earth.hormuz-crossings',newsId:'news-x',strength:.95}]},{policy:sharedPolicy})
 assert.equal(laundering.alerts.length,0)
 assert.equal(laundering.skipped.notRedistributable,1)
 assert.equal(laundering.skipped.unverifiable,1)
 const ambiguous=deriveAtlasAlerts({worldEvents:[{...allowedEvent,entityId:'shared'},second],correlations:[{entityId:'shared',newsId:'news-y',strength:.95}]},{policy:sharedPolicy})
 assert.equal(ambiguous.skipped.unverifiable,1)
 assert.equal(ambiguous.alerts.length,2)
})

test('product detector sources do not duplicate as generic world alerts',()=>{
 const secPolicy={default:'deny',sources:{'earth.sec-current-nt10q-late-filings':{license:'SEC public filing data',attribution:'SEC attribution'}}}
 const event={entityId:'sec-1',pluginId:'earth.sec-current-nt10q-late-filings',label:'Example NT 10-Q filing',timestamp:'2026-12-15T00:00:00Z',severity:.9}
 const result=deriveAtlasAlerts({worldEvents:[event],correlations:[]},{policy:secPolicy})
 assert.equal(result.alerts.length,0)
})

test('product alerts derive SEC late filings and power spikes without raw payloads',()=>{
 const productPolicy={default:'deny',sources:{'earth.sec-current-nt10k-late-filings':{license:'SEC public filing data',attribution:'SEC attribution'},'earth.ercot-real-time-power-prices':{license:'ERCOT public market data',attribution:'ERCOT attribution'},'earth.tradingview-global-economic-calendar':{license:'fixture macro license',attribution:'Macro attribution'},'earth.hormuz-transit-crossings':{license:'fixture maritime license',attribution:'Maritime attribution'}}}
 const result=deriveProductAlerts({generatedAt:'2026-12-15T00:05:00Z',worldEvents:[
  {entityId:'0001',pluginId:'earth.sec-current-nt10k-late-filings',label:'Example Co NT 10-K filing',timestamp:'2026-12-15T00:00:00Z',facts:{formType:'NT 10-K',eventType:'late-filing-notification',accessionNumber:'0001',summary:'RAW NARRATIVE'}},
  {entityId:'hub-west',pluginId:'earth.ercot-real-time-power-prices',label:'ERCOT West Real-Time Power Price',timestamp:'2026-12-15T00:01:00Z',facts:{currentRealTimePrice:310.5,crossHubPriceSpread:90,priceChangePct:1.4,hubKey:'hbWest'}},
  {entityId:'quiet',pluginId:'earth.ercot-real-time-power-prices',label:'ERCOT North',timestamp:'2026-12-15T00:01:00Z',facts:{currentRealTimePrice:30,crossHubPriceSpread:10}},
  {entityId:'macro-1',pluginId:'earth.tradingview-global-economic-calendar',label:'US Nonfarm Payrolls',timestamp:'2026-12-15T00:02:00Z',facts:{actualValue:120,forecastValue:90,surpriseVsForecastPct:33.3,surpriseDirection:'above-forecast',importanceScore:3,country:'US'}},
  {entityId:'crossing-1',pluginId:'earth.hormuz-transit-crossings',label:'Vessel — outbound Hormuz transit',timestamp:'2026-12-15T00:03:00Z',facts:{direction:'outbound',gapHours:14.5,deadweightTonnage:150000,shipCategory:'crude oil tanker'}}
 ]},{policy:productPolicy})
 assert.equal(result.alerts.length,4)
 assert.equal(result.skipped.belowThreshold,1)
 assert.deepEqual(result.skipped.byDetector,{'grid-power':{belowThreshold:1}})
 assert.equal(result.alerts[0].severity,'critical')
 assert.equal(result.alerts[1].severity,'critical')
 assert.ok(result.alerts.every(alert=>alert.message.includes('Attribution:')))
 assert.ok(!JSON.stringify(result.alerts).includes('RAW NARRATIVE'))
 const unsupported=deriveProductAlerts({worldEvents:[{entityId:'x',pluginId:'earth.sec-current-nt10k-late-filings',label:'x',facts:{formType:'8-K'}}]},{policy:productPolicy})
 assert.equal(unsupported.skipped.unsupported,1)
})


test('product candidates are diagnosed once and malformed facts are unsupported',()=>{
 const productPolicy={default:'deny',sources:{'earth.ercot-real-time-power-prices':{license:'fixture market license',attribution:'Power attribution'},'earth.tradingview-global-economic-calendar':{license:'fixture macro license',attribution:'Macro attribution'}}}
 const worldEvents=[
  {entityId:'power-quiet',pluginId:'earth.ercot-real-time-power-prices',timestamp:'2026-12-15T00:01:00Z',facts:{currentRealTimePrice:25,crossHubPriceSpread:5}},
  {entityId:'power-malformed',pluginId:'earth.ercot-real-time-power-prices',timestamp:'2026-12-15T00:02:00Z',facts:{}},
  {entityId:'macro-malformed',pluginId:'earth.tradingview-global-economic-calendar',timestamp:'2026-12-15T00:03:00Z',facts:{actualValue:120,surpriseVsForecastPct:40}}
 ]
 const product=deriveProductAlerts({worldEvents},{policy:productPolicy})
 assert.deepEqual(product.skipped.byDetector,{
  'grid-power':{belowThreshold:1,unsupported:1},
  'macro-surprise':{unsupported:1}
 })
 const generic=deriveAtlasAlerts({worldEvents,correlations:[]},{policy:productPolicy})
 assert.deepEqual(generic.skipped,{notRedistributable:0,belowThreshold:0,unverifiable:0,byDetector:{}})
})

test('Hormuz transit detector uses explicit canonical facts without raw vessel identifiers',()=>{
 const nested=normalizeHormuzTransitInput({label:'RAW vessel identity',facts:{direction:'outbound',gapHours:'14.5',deadweightTonnage:'150000',mmsi:'123456789'}})
 assert.deepEqual(nested,{direction:'outbound',gapHours:14.5,deadweightTonnage:150000})
 const flattened=normalizeHormuzTransitInput({direction:'inbound',zone_transition_gap_hours:13.25,dwt:42000,vesselName:'RAW vessel name'})
 assert.deepEqual(flattened,{direction:'inbound',gapHours:13.25,deadweightTonnage:42000})
 const hormuzPolicy={default:'deny',sources:{'earth.hormuz-transit-crossings':{license:'fixture maritime license',attribution:'Maritime attribution'}}}
 const result=deriveProductAlerts({generatedAt:'2026-12-15T00:05:00Z',worldEvents:[{entityId:'crossing-flattened',pluginId:'earth.hormuz-transit-crossings',label:'RAW vessel MMSI 123456789',timestamp:'2026-12-15T00:03:00Z',direction:'inbound',zone_transition_gap_hours:13.25,dwt:42000,mmsi:'123456789',vesselName:'RAW vessel name'}]},{policy:hormuzPolicy})
 assert.equal(result.alerts.length,1)
 assert.ok(result.alerts[0].message.includes('inbound crossing shows a 13.3h zone-transition gap'))
 const serialized=JSON.stringify(result.alerts)
 for(const forbidden of ['RAW vessel','123456789','mmsi','vesselName'])assert.ok(!serialized.includes(forbidden),forbidden)
 const malformed=deriveProductAlerts({worldEvents:[{entityId:'crossing-malformed',pluginId:'earth.hormuz-transit-crossings',timestamp:'2026-12-15T00:03:00Z',facts:{direction:'inbound'}}]},{policy:hormuzPolicy})
 assert.deepEqual(malformed.skipped.byDetector,{'hormuz-transit':{unsupported:1}})
})

test('SEC late-filing detector uses canonical clean-room inputs and deterministic references',()=>{
 const fixture=JSON.parse(readFileSync(new URL('./fixtures/sec-late-filing-events.json',import.meta.url),'utf8'))
 const secPolicy={default:'deny',sources:{'earth.sec-current-nt10k-late-filings':{license:'SEC public filing data',attribution:'SEC attribution'},'earth.sec-current-nt10q-late-filings':{license:'SEC public filing data',attribution:'SEC attribution'}}}
 const normalized=normalizeSecLateFilingInput(fixture.worldEvents[0])
 assert.deepEqual(normalized,{formType:'NT 10-K',eventType:'late-filing-notification',accessionNumber:'0001234567-26-000001',companyName:'Fixture Example Co',cik:'0001234567'})
 const result=deriveProductAlerts(fixture,{policy:secPolicy})
 assert.equal(result.alerts.length,2)
 assert.equal(result.skipped.unsupported,1)
 assert.deepEqual(result.alerts.map(alert=>({severity:alert.severity,sourceRef:alert.sourceRef,message:alert.message,entityRefs:alert.entityRefs})),[
  {
   severity:'critical',
   sourceRef:'atlas:product:sec-late-filing:earth.sec-current-nt10k-late-filings:sec-fixture-issuer-1:0001234567-26-000001',
   message:'SEC late-filing alert: Fixture Example Co filed NT 10-K. This is a derived corporate-disclosure risk signal; the filing narrative, headlines, links and raw source payload are intentionally omitted. Attribution: SEC attribution',
   entityRefs:['sec-fixture-issuer-1','earth.sec-current-nt10k-late-filings','0001234567-26-000001','0001234567']
  },
  {
   severity:'warning',
   sourceRef:'atlas:product:sec-late-filing:earth.sec-current-nt10q-late-filings:sec-fixture-issuer-1:0001234567-26-000002',
   message:'SEC late-filing alert: Fixture Example Co filed NT 10-Q. This is a derived corporate-disclosure risk signal; the filing narrative, headlines, links and raw source payload are intentionally omitted. Attribution: SEC attribution',
   entityRefs:['sec-fixture-issuer-1','earth.sec-current-nt10q-late-filings','0001234567-26-000002','0001234567']
  }
 ])
 assert.ok(result.alerts.every(alert=>validateContract('Alert',alert).valid))
 const legacyEntity=deriveProductAlerts({...fixture,worldEvents:[{...fixture.worldEvents[0],entityId:'0001234567-26-000001'}]},{policy:secPolicy})
 assert.equal(legacyEntity.alerts[0].sourceRef,'atlas:product:sec-late-filing:earth.sec-current-nt10k-late-filings:0001234567-26-000001')
 const serialized=JSON.stringify(result.alerts)
 for(const forbidden of ['RAW EDGAR HEADLINE','ANOTHER RAW HEADLINE','RAW NARRATIVE','FLATTENED RAW NARRATIVE','example.invalid/raw-filing'])assert.ok(!serialized.includes(forbidden),forbidden)
})

test('alert append validates contracts and dedupes by sourceRef',()=>{
 const dir=tmpdirPath()
 try{
  const {alerts}=deriveAtlasAlerts({worldEvents:[allowedEvent],correlations:[]},{policy})
  const first=appendAlertEvents(dir,alerts,{at:'2026-12-14T12:10:00Z'})
  const second=appendAlertEvents(dir,alerts,{at:'2026-12-14T12:11:00Z'})
  assert.equal(first.added,1)
  assert.equal(first.quarantined,0)
  assert.equal(second.deduped,1)
  assert.equal(readAlertEvents(dir).length,1)
  const invalid={...alerts[0],id:'bad',sourceRef:'bad-ref',severity:'fatal'}
  const bad=appendAlertEvents(dir,[invalid],{at:'2026-12-14T12:12:00Z'})
  assert.equal(bad.quarantined,1)
  assert.ok(existsSync(join(dir,'quarantine','Alert.jsonl')))
 }finally{rmSync(dir,{recursive:true,force:true})}
})


test('operator labels append safely and compute per-type precision from latest labels',t=>{
 const dir=tmpdirPath()
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const productPolicy={default:'deny',sources:{'earth.sec-current-nt10q-late-filings':{license:'SEC public filing data',attribution:'SEC attribution'}}}
 const event={entityId:'sec-1',pluginId:'earth.sec-current-nt10q-late-filings',label:'Example NT 10-Q filing',timestamp:'2026-12-15T00:00:00Z',severity:.9,facts:{formType:'NT 10-Q',eventType:'late-filing-notification',accessionNumber:'0001'}}
 const {alerts}=deriveProductAlerts({worldEvents:[event],generatedAt:'2026-12-15T00:05:00Z'},{policy:productPolicy})
 appendAlertEvents(dir,alerts)
 assert.equal(alertType(alerts[0].sourceRef),'sec-late-filing')
 const first=appendAlertLabel(dir,{alertId:alerts[0].id,label:'false_positive',at:'2026-12-15T01:00:00Z'})
 const second=appendAlertLabel(dir,{alertId:alerts[0].id,label:'true_positive',at:'2026-12-15T01:05:00Z'})
 assert.notEqual(first.id,second.id)
 const report=atlasAlertsReport(dir)
 assert.equal(report.labelStates[alerts[0].id],'true_positive')
 const sec=report.precision.find(row=>row.type==='sec-late-filing')
 assert.equal(sec.truePositive,1)
 assert.equal(sec.falsePositive,0)
 assert.equal(sec.precision,1)
 assert.equal(sec.labeled,1)
 assert.equal(sec.decided,1)
 assert.equal(sec.coverage,1)
 assert.equal(sec.firstLabelAt,'2026-12-15T01:00:00.000Z')
 assert.equal(sec.lastLabelAt,'2026-12-15T01:05:00.000Z')
 assert.ok(sec.labelSpanDays>0&&sec.labelSpanDays<1)
 assert.equal(sec.distinctLabelDays,1)
 assert.equal(sec.twoWeeksOfLabels,false)
 assert.equal(sec.evidenceState,'insufficient-history')
 assert.equal(sec.acceptanceMet,false)
 assert.deepEqual(alertPrecision(report.alerts,[])[0].unlabeled,1)
 const labelRows=readAlertLabels(dir)
 assert.equal(validateContract('AlertLabel',labelRows.at(-1)).valid,true)
 assert.throws(()=>appendAlertLabel(dir,{alertId:alerts[0].id,label:'bad'}),/label must/)
 assert.throws(()=>appendAlertLabel(dir,{alertId:'missing',label:'unclear'}),/not found/)
 assert.throws(()=>appendAlertLabel(dir,{alertId:alerts[0].id,label:'true_positive',at:'not-a-date'}),/invalid alert label/)
})

test('label evidence requires a fourteen-day span and reports precision acceptance truthfully',t=>{
 const dir=tmpdirPath()
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const productPolicy={default:'deny',sources:{'earth.sec-current-nt10q-late-filings':{license:'SEC public filing data',attribution:'SEC attribution'}}}
 const makeEvent=index=>({entityId:`sec-${index}`,pluginId:'earth.sec-current-nt10q-late-filings',label:`Example ${index} NT 10-Q filing`,timestamp:'2026-12-15T00:00:00Z',severity:.9,facts:{formType:'NT 10-Q',eventType:'late-filing-notification',accessionNumber:`000${index}`}})
 const {alerts}=deriveProductAlerts({worldEvents:[makeEvent(1),makeEvent(2)],generatedAt:'2026-12-15T00:05:00Z'},{policy:productPolicy})
 appendAlertEvents(dir,alerts)
 appendAlertLabel(dir,{alertId:alerts[0].id,label:'true_positive',at:'2026-12-15T01:00:00Z'})
 appendAlertLabel(dir,{alertId:alerts[1].id,label:'true_positive',at:'2026-12-29T01:00:00Z'})
 const sec=atlasAlertsReport(dir).precision.find(row=>row.type==='sec-late-filing')
 assert.equal(sec.labeled,2)
 assert.equal(sec.decided,2)
 assert.equal(sec.coverage,1)
 assert.equal(sec.labelSpanDays,14)
 assert.equal(sec.distinctLabelDays,2)
 assert.equal(sec.twoWeeksOfLabels,true)
 assert.equal(sec.precisionAtLeast70,true)
 assert.equal(sec.evidenceState,'acceptance-evidence')
 assert.equal(sec.acceptanceMet,true)
 const acceptance=atlasAlertsReport(dir).labelAcceptance
 assert.equal(acceptance.evaluatedTypes,1)
 assert.equal(acceptance.acceptedTypes,1)
 assert.equal(acceptance.allTypesMet,true)
 assert.equal(acceptance.insufficientEvidence.length,0)
 appendAlertLabel(dir,{alertId:alerts[1].id,label:'false_positive',at:'2026-12-29T02:00:00Z'})
 const weakenedReport=atlasAlertsReport(dir)
 const weakened=weakenedReport.precision.find(row=>row.type==='sec-late-filing')
 assert.equal(weakened.precision,.5)
 assert.equal(weakened.evidenceState,'below-precision-target')
 assert.equal(weakened.acceptanceMet,false)
 assert.equal(weakenedReport.labelAcceptance.allTypesMet,false)
 assert.equal(weakenedReport.labelAcceptance.insufficientEvidence[0].evidenceState,'below-precision-target')
})

test('label queue prioritizes unresolved alerts with derived evidence packets',t=>{
 const dir=tmpdirPath()
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const row=(id,sourceRef,severity,at)=>({schemaVersion:1,id,at,centerId:'PC2',mode:'paper',source:'atlas-alerts',sourceRef,severity,message:`${id} derived alert evidence`,entityRefs:[`${id}-entity`]})
 const alerts=[
  row('sec-critical-old','atlas:product:sec-late-filing:fixture:a','critical','2026-12-01T00:00:00Z'),
  row('world-critical-new','wwv:world:fixture:b','critical','2026-12-02T00:00:00Z'),
  row('sec-warning-older','atlas:product:sec-late-filing:fixture:c','warning','2026-11-30T00:00:00Z'),
  row('macro-critical-unclear','atlas:product:macro-surprise:fixture:d','critical','2026-11-29T00:00:00Z'),
  row('sec-decided','atlas:product:sec-late-filing:fixture:e','critical','2026-11-28T00:00:00Z')
 ]
 appendAlertEvents(dir,alerts)
 appendAlertLabel(dir,{alertId:'macro-critical-unclear',label:'unclear',at:'2026-12-15T01:00:00Z'})
 appendAlertLabel(dir,{alertId:'sec-decided',label:'false_positive',at:'2026-12-15T01:01:00Z'})
 const queue=alertLabelQueue(readAlertEvents(dir),readAlertLabels(dir))
 assert.deepEqual(queue.map(item=>item.alertId),['sec-critical-old','world-critical-new','sec-warning-older','macro-critical-unclear'])
 assert.deepEqual(queue.map(item=>item.label),['unlabeled','unlabeled','unlabeled','unclear'])
 assert.equal(queue[0].queueRank,1)
 assert.equal(queue[0].priorityReason,'unlabeled alert; higher severity and older evidence first')
 assert.equal(queue[3].priorityReason,'unclear label needs resolution; higher severity and older evidence first')
 assert.deepEqual(Object.keys(queue[0].evidencePacket).sort(),['at','centerId','entityRefs','message','mode','severity','source','sourceRef','type'].sort())
 assert.equal(queue[0].evidencePacket.sourceRef,'atlas:product:sec-late-filing:fixture:a')
 assert.equal(queue[0].evidencePacket.message,'sec-critical-old derived alert evidence')
 assert.deepEqual(alertLabelQueue(readAlertEvents(dir),readAlertLabels(dir),{limit:2}).map(item=>item.alertId),['sec-critical-old','world-critical-new'])
 const report=atlasAlertsReport(dir)
 assert.deepEqual(report.labelQueueSummary,{unresolved:4,unlabeled:3,unclear:1,returned:4})
 assert.deepEqual(report.labelQueue.map(item=>item.alertId),queue.map(item=>item.alertId))
})

test('label audit surfaces contradictory and unclear history without changing latest labels',t=>{
 const dir=tmpdirPath()
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const row=(id,sourceRef)=>({schemaVersion:1,id,at:'2026-12-01T00:00:00Z',centerId:'PC2',mode:'paper',source:'atlas-alerts',sourceRef,severity:'warning',message:`${id} derived alert evidence`,entityRefs:[`${id}-entity`]})
 const alerts=[
  row('contradiction-sec','atlas:product:sec-late-filing:fixture:contradiction'),
  row('confirmed-sec','atlas:product:sec-late-filing:fixture:confirmed'),
  row('unclear-sec','atlas:product:sec-late-filing:fixture:unclear'),
  row('power-current-unclear','atlas:product:grid-power:fixture:unclear')
 ]
 appendAlertEvents(dir,alerts)
 appendAlertLabel(dir,{alertId:'contradiction-sec',label:'true_positive',at:'2026-12-01T01:00:00Z'})
 appendAlertLabel(dir,{alertId:'contradiction-sec',label:'false_positive',at:'2026-12-02T01:00:00Z'})
 appendAlertLabel(dir,{alertId:'confirmed-sec',label:'true_positive',at:'2026-12-01T02:00:00Z'})
 appendAlertLabel(dir,{alertId:'confirmed-sec',label:'true_positive',at:'2026-12-02T02:00:00Z'})
 appendAlertLabel(dir,{alertId:'unclear-sec',label:'unclear',at:'2026-12-01T03:00:00Z'})
 appendAlertLabel(dir,{alertId:'unclear-sec',label:'false_positive',at:'2026-12-02T03:00:00Z'})
 appendAlertLabel(dir,{alertId:'power-current-unclear',label:'true_positive',at:'2026-12-01T04:00:00Z'})
 appendAlertLabel(dir,{alertId:'power-current-unclear',label:'false_positive',at:'2026-12-01T04:30:00Z'})
 appendAlertLabel(dir,{alertId:'power-current-unclear',label:'unclear',at:'2026-12-01T05:00:00Z'})
 const audit=alertLabelAudit(readAlertEvents(dir),readAlertLabels(dir))
 const sec=audit.byType.find(item=>item.type==='sec-late-filing')
 assert.deepEqual(sec,{type:'sec-late-filing',alerts:3,labeledAlerts:3,labelRows:6,multiLabelAlerts:3,contradictoryAlerts:1,unresolvedContradictoryAlerts:0,everUnclearAlerts:1,latestUnclearAlerts:0})
 const power=audit.byType.find(item=>item.type==='grid-power')
 assert.equal(power.everUnclearAlerts,1)
 assert.equal(power.latestUnclearAlerts,1)
 assert.equal(power.contradictoryAlerts,1)
 assert.equal(power.unresolvedContradictoryAlerts,1)
 assert.equal(audit.contradictions.length,2)
 assert.deepEqual(audit.contradictions.map(item=>item.alertId),['power-current-unclear','contradiction-sec'])
 assert.equal(audit.contradictions[0].needsResolution,true)
 assert.equal(audit.contradictions[0].reviewState,'needs-resolution')
 const contradiction=audit.contradictions.find(item=>item.alertId==='contradiction-sec')
 assert.equal(contradiction.alertId,'contradiction-sec')
 assert.equal(contradiction.latestLabel,'false_positive')
 assert.equal(contradiction.needsResolution,false)
 assert.equal(contradiction.reviewState,'latest-decided')
 assert.equal(contradiction.truePositive,1)
 assert.equal(contradiction.falsePositive,1)
 assert.equal(contradiction.unclear,0)
 assert.equal(contradiction.lastLabelAt,'2026-12-02T01:00:00.000Z')
 assert.equal(contradiction.transitions,1)
 assert.deepEqual(contradiction.labelSequence,[
  {label:'true_positive',at:'2026-12-01T01:00:00.000Z'},
  {label:'false_positive',at:'2026-12-02T01:00:00.000Z'}
 ])
 assert.equal(contradiction.evidencePacket.sourceRef,'atlas:product:sec-late-filing:fixture:contradiction')
 const longLabels=Array.from({length:8},(_,index)=>({alertId:'contradiction-sec',label:index%2?'false_positive':'true_positive',at:`2026-12-0${index+1}T01:00:00Z`}))
 const longAudit=alertLabelAudit(readAlertEvents(dir),longLabels)
 assert.equal(longAudit.contradictions[0].transitions,7)
 assert.equal(longAudit.contradictions[0].labelSequence.length,6)
 assert.deepEqual(longAudit.contradictions[0].labelSequence.map(row=>row.label),['true_positive','false_positive','true_positive','false_positive','true_positive','false_positive'])
 const report=atlasAlertsReport(dir)
 assert.equal(report.labelStates['contradiction-sec'],'false_positive')
 assert.equal(report.labelAudit.contradictionCount,2)
 assert.equal(report.labelAudit.unresolvedContradictionCount,1)
 assert.equal(report.labelAudit.returnedContradictions,2)
 assert.deepEqual(report.labelAudit.contradictions.map(item=>item.alertId),['power-current-unclear','contradiction-sec'])
})

test('atlas ingest fetches internal wwv intelligence and stores derived alerts',async()=>{
 const dir=tmpdirPath()
 try{
  const result=await ingestAtlasAlerts({dir,wwvUrl:'http://wwv.test/',policy,now:new Date('2026-12-14T12:20:00Z'),fetchImpl:async url=>{
   assert.equal(url,'http://wwv.test/api/ai/market-intelligence')
   return {ok:true,json:async()=>({generatedAt:'2026-12-14T12:19:00Z',worldEvents:[allowedEvent],correlations:[]})}
  }})
  assert.equal(result.added,1)
  assert.equal(atlasAlertsReport(dir).count,1)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('api keys use hashes and fixed-window per-key limits',()=>{
 const configured=parseApiKeys('alpha,beta')
 assert.equal(configured.size,2)
 assert.equal(authorizeApiKey({configuredKeys:configured,providedKey:'alpha'}).ok,true)
 assert.equal(authorizeApiKey({configuredKeys:configured,providedKey:'wrong'}).status,403)
 assert.equal(authorizeApiKey({configuredKeys:new Set(),providedKey:'alpha'}).status,503)
 const limiter=createRateLimiter({limit:2,windowMs:60e3})
 assert.equal(limiter('key-a',{now:0}).allowed,true)
 assert.equal(limiter('key-a',{now:1000}).allowed,true)
 assert.equal(limiter('key-a',{now:2000}).allowed,false)
 assert.equal(limiter('key-b',{now:2000}).allowed,true)
 assert.equal(limiter('key-a',{now:60e3}).allowed,true)
})

test('atlas operator token fails closed and compares digests',()=>{
 assert.equal(authorizeOperatorToken({configuredToken:'',providedToken:'x'}).status,503)
 assert.equal(authorizeOperatorToken({configuredToken:'correct',providedToken:''}).status,401)
 assert.equal(authorizeOperatorToken({configuredToken:'correct',providedToken:'wrong'}).status,403)
 assert.equal(authorizeOperatorToken({configuredToken:'correct',providedToken:'correct'}).ok,true)
})

test('webhook delivery waits for approval, signs HMAC, retries and stays idempotent',async()=>{
 const dir=tmpdirPath()
 try{
  const {alerts}=deriveAtlasAlerts({worldEvents:[allowedEvent],correlations:[]},{policy})
  const alert=alerts[0]
  const future='2099-01-01T00:00:00.000Z'
  const approved=[{kind:'publish',status:'approved',actionRef:`atlas-alert:${alert.id}`,expiresAt:future}]
  const now=new Date('2026-12-14T12:30:00Z')
  const unapproved=await deliverAlertWebhooks({dir,alerts,approvals:[],webhookUrl:'http://hook.test/path',secret:'shh',fetchImpl:async()=>({ok:true,status:200}),now})
  assert.equal(unapproved.attempted,0)
  const calls=[]
  const first=await deliverAlertWebhooks({dir,alerts,approvals:approved,webhookUrl:'http://hook.test/path',secret:'shh',now,clock:()=>now,fetchImpl:async(url,options)=>{
   calls.push({url,options})
   return {ok:true,status:200}
  }})
  assert.equal(first.delivered,1)
  assert.equal(calls.length,1)
  const body=calls[0].options.body
  assert.equal(calls[0].options.headers['x-atlas-signature'],webhookSignature('shh',body,now.toISOString()))
  assert.equal(JSON.parse(body).alert.id,alert.id)
  const second=await deliverAlertWebhooks({dir,alerts,approvals:approved,webhookUrl:'http://hook.test/path',secret:'shh',now:new Date('2026-12-14T12:31:00Z'),clock:()=>new Date('2026-12-14T12:31:00Z'),fetchImpl:async()=>({ok:true,status:200})})
  assert.equal(second.attempted,0)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('webhook failures backoff before retry and eventually succeed',async()=>{
 const dir=tmpdirPath()
 try{
  const {alerts}=deriveAtlasAlerts({worldEvents:[allowedEvent],correlations:[]},{policy})
  const alert=alerts[0]
  const approvals=[{kind:'publish',status:'approved',actionRef:`atlas-alert:${alert.id}`,expiresAt:'2099-01-01T00:00:00.000Z'}]
  let calls=0
  const fetchImpl=async()=>{calls++;return {ok:calls>1,status:calls>1?200:500}}
  const t0=new Date('2026-12-14T12:30:00Z')
  const first=await deliverAlertWebhooks({dir,alerts,approvals,webhookUrl:'http://hook.test',secret:'shh',fetchImpl,now:t0,clock:()=>t0,baseBackoffMs:1000})
  assert.equal(first.failed,1)
  const early=await deliverAlertWebhooks({dir,alerts,approvals,webhookUrl:'http://hook.test',secret:'shh',fetchImpl,now:new Date(+t0+500),clock:()=>new Date(+t0+500),baseBackoffMs:1000})
  assert.equal(early.deferred,1)
  const retry=await deliverAlertWebhooks({dir,alerts,approvals,webhookUrl:'http://hook.test',secret:'shh',fetchImpl,now:new Date(+t0+1000),clock:()=>new Date(+t0+1000),baseBackoffMs:1000})
  assert.equal(retry.delivered,1)
  assert.equal(calls,2)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('atlas cockpit exposes truthful operator labeling controls',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 const docs=readFileSync(new URL('../docs/atlas-alerts.md',import.meta.url),'utf8')
 for(const needle of ['alertConsole','atlas-alerts-cockpit','data-alert-label','TYPES AT M6.3 EVIDENCE','/14d','evidenceState','coverage','decided','true_positive','false_positive','unclear','labelQueue','evidence packet','queuepriority','aria-label','unresolved shown','labelAudit','CONTRADICTIONS AND UNCLEAR HISTORY','MANUAL REVIEW ONLY','contradictionrow','resolve contradictory','labelSequence','labelsequence','history ','unresolvedContradictionCount','needs resolution','latest decided','KEYS J/K MOVE','C/F/U LABEL','data-alert-row','data-focus-key="alert-label-','data-focus-key="audit-label-','nextAlert','e.repeat'])assert.ok(app.includes(needle),needle)
 for(const needle of ['.alertconsole','.alertrow','.labelbtn.active','.labelbtn:focus-visible','.auditrows','.contradictionrow'])assert.ok(css.includes(needle),needle)
 assert.ok(docs.includes('must not be marked complete from implementation alone'))
 assert.ok(docs.includes('without auto-labeling'))
 assert.ok(docs.includes('contradictory alerts'))
})

test('server wires atlas api, operator endpoints and scheduled delivery',()=>{
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 for(const needle of ['/api/atlas-alerts','/atlas-alerts-cockpit','/atlas-alerts/label','/atlas-alerts/publish','/atlas-alerts/deliver','runAtlasAlerts','x-atlas-operator'])assert.ok(server.includes(needle),needle)
 assert.ok(readFileSync(new URL('../atlas/alerts.mjs',import.meta.url),'utf8').includes('ATLAS_API_KEYS'))
 const docs=readFileSync(new URL('../docs/atlas-alerts.md',import.meta.url),'utf8')
 assert.match(docs,/default-deny/)
 assert.match(docs,/HMAC/)
 assert.match(docs,/60 requests per minute/)
 const compose=readFileSync(new URL('../infra/docker-compose.yml',import.meta.url),'utf8')
 for(const needle of ['ATLAS_API_KEYS','ATLAS_OPERATOR_TOKEN','ATLAS_WEBHOOK_URL','ATLAS_WEBHOOK_SECRET'])assert.ok(compose.includes(needle),needle)
})

test('approval expiry is rechecked immediately before each webhook post',async()=>{
 const dir=tmpdirPath()
 try{
  const {alerts}=deriveAtlasAlerts({worldEvents:[allowedEvent,{...allowedEvent,entityId:'entity-second'}],correlations:[]},{policy})
  assert.equal(alerts.length,2)
  const approvals=alerts.map(alert=>({kind:'publish',status:'approved',actionRef:`atlas-alert:${alert.id}`,expiresAt:'2026-12-14T12:30:01.000Z'}))
  let current=+new Date('2026-12-14T12:30:00.500Z')
  let posts=0
  const result=await deliverAlertWebhooks({dir,alerts,approvals,webhookUrl:'http://hook.test',secret:'shh',clock:()=>new Date(current),fetchImpl:async()=>{
   posts++
   current+=1500
   return {ok:true,status:200}
  }})
  assert.equal(posts,1)
  assert.equal(result.delivered,1)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('approved backlog outside the newest batch is drained oldest first',async()=>{
 const dir=tmpdirPath()
 try{
  const events=Array.from({length:25},(_,index)=>({...allowedEvent,entityId:`entity-${index}`}))
  const {alerts}=deriveAtlasAlerts({worldEvents:events,correlations:[]},{policy})
  const approvals=[{kind:'publish',status:'approved',actionRef:`atlas-alert:${alerts[0].id}`,expiresAt:'2026-12-14T13:00:00Z'}]
  let posts=0
  const result=await deliverAlertWebhooks({dir,alerts,approvals,webhookUrl:'http://hook.test',secret:'shh',clock:()=>new Date('2026-12-14T12:00:00Z'),limit:20,fetchImpl:async()=>{posts++;return {ok:true,status:200}}})
  assert.equal(posts,1)
  assert.equal(result.attempted,1)
  assert.equal(result.delivered,1)
  const stored=JSON.parse(readFileSync(join(dir,'deliveries.json'),'utf8'))
  assert.equal(stored[alerts[0].id].status,'delivered')
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('concurrent delivery runs are serialized and do not duplicate posts',async()=>{
 const dir=tmpdirPath()
 try{
  const {alerts}=deriveAtlasAlerts({worldEvents:[allowedEvent],correlations:[]},{policy})
  const alert=alerts[0]
  const approvals=[{kind:'publish',status:'approved',actionRef:`atlas-alert:${alert.id}`,expiresAt:'2099-01-01T00:00:00.000Z'}]
  let release
  const gate=new Promise(resolve=>{release=resolve})
  let posts=0
  const fetchImpl=async()=>{posts++;await gate;return {ok:true,status:200}}
  const first=deliverAlertWebhooks({dir,alerts,approvals,webhookUrl:'http://hook.test',secret:'shh',fetchImpl})
  const second=deliverAlertWebhooks({dir,alerts,approvals,webhookUrl:'http://hook.test',secret:'shh',fetchImpl})
  release()
  const results=await Promise.all([first,second])
  assert.equal(posts,1)
  assert.deepEqual(results.map(result=>result.delivered),[1,0])
 }finally{rmSync(dir,{recursive:true,force:true})}
})
