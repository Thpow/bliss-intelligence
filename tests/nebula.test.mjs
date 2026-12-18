import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {nebulaReport,projectMany,recorderCaptureGate,spiralPoint,torusPoint,torusSurfacePoint} from '../nebula.mjs'

const orders=[
 {trade_id:'a',ticker:'KXBTC15M-SIM-0',side:'yes',count:2,price_cents:'40',fee_cents:'2',timestamp:1800000000},
 {trade_id:'b',ticker:'KXBTC15M-SIM-0',side:'no',count:1,price_cents:'55',fee_cents:'1',timestamp:1800000060}
]
test('nebula derives 15m crypto points and daily pnl loops',()=>{
 const report=nebulaReport({orders,cashflows:[{kind:'pnl',amount:-3.65,occurred_at:new Date(1800000000*1000).toISOString()},{kind:'pnl',amount:2,occurred_at:new Date((1800000000+86400)*1000).toISOString()},{kind:'fee',amount:-9,occurred_at:new Date((1800000000+172800)*1000).toISOString()}]})
 assert.equal(report.points.length,2)
 assert.equal(report.points[0].notionalUsd,.8)
 assert.equal(report.summary.realizedPnlUsd,-1.65)
 assert.equal(report.days.length,2)
 assert.equal(report.days[1].pointCount,0)
 assert.equal(report.days[1].pnlUsd,2)
 const torus=torusPoint(report.points[0],{width:600,height:500})
 const spiral=spiralPoint(report.points[0],{width:600,height:500,dayIndex:0,dayCount:1})
 assert.ok(Number.isFinite(torus.x)&&Number.isFinite(torus.y))
 assert.ok(Number.isFinite(spiral.x)&&Number.isFinite(spiral.y))
 const day0=spiralPoint({at:1800000000*1000},{width:600,height:500,dayIndex:0,dayCount:2})
 const day1=spiralPoint({at:(1800000000+86400)*1000},{width:600,height:500,dayIndex:1,dayCount:2})
 assert.ok(day1.radius>day0.radius)
 const packed=spiralPoint({at:(1800000000+7*86400+6*3600)*1000},{width:300,height:500,dayIndex:7,dayCount:8})
 assert.ok(packed.x<=300&&packed.x>=0,`packed x ${packed.x}`)
})
test('5k hand-projected points stay in animation-frame budget',()=>{
 const many=Array.from({length:5000},(_,index)=>({...orders[0],trade_id:String(index),timestamp:1800000000+index,index}))
 const start=performance.now()
 for(let frame=0;frame<60;frame++)projectMany(many,torusPoint,{width:900,height:700,rotation:frame/60})
 const elapsed=(performance.now()-start)/60
 assert.ok(elapsed<8,`mean frame projection ${elapsed}ms`)
})

test('torus data points and wireframe use the same hand projection',()=>{
 const point={side:'yes',index:0,at:225000}
 const rotated={width:600,height:500,rotation:.13}
 const data=torusPoint(point,rotated)
 const grid=torusSurfacePoint(.25,Math.PI/2,rotated)
 for(const key of ['x','y','z','scale','phase'])assert.ok(Math.abs(data[key]-grid[key])<1e-9,`${key}: ${data[key]} vs ${grid[key]}`)
})


test('nebula keeps recorder research observations separate from execution fills',()=>{
 const at='2026-12-15T10:00:00Z'
 const report=nebulaReport({research:[{at,ticker:'KXBTC15M-TEST',symbol:'BTC',yesPrice:.4,fairProbability:.49,settledYes:true,secondsToClose:600,model:'test proxy'}]})
 assert.equal(report.points.length,0)
 assert.equal(report.researchPoints.length,1)
 assert.equal(report.summary.pointCount,0)
 assert.equal(report.summary.researchCount,1)
 assert.equal(report.summary.positiveResearchEdgeCount,1)
 assert.equal(report.researchPoints[0].kind,'research')
 assert.equal(report.researchPoints[0].side,'yes')
 assert.ok(Math.abs(report.researchPoints[0].edge-.09)<1e-9)
})


test('nebula deterministically downsamples research without hiding the total count',()=>{
 const research=Array.from({length:5001},(_,index)=>({at:new Date(1800000000000+index*1000).toISOString(),ticker:`T${index}`,yesPrice:.4,fairProbability:.5}))
 const report=nebulaReport({research})
 assert.equal(report.summary.researchCount,5001)
 assert.equal(report.summary.researchRenderedCount,4000)
 assert.equal(report.researchPoints.length,4000)
 assert.equal(report.researchPoints[0].ticker,'T0')
 assert.equal(report.researchPoints.at(-1).ticker,'T5000')
})


test('recorder capture gate compresses acceptance truth without fabricating missing evidence',()=>{
 const gate=recorderCaptureGate({status:'insufficient-history',accepted:false,continuousCapture:{seconds:9000},latestCapture:{ageSeconds:27.4},acceptanceWindow:{errorCount:2,heartbeatGapCount:1,bookGapCount:3,spotGapCount:4},storage:{projectedBytesPerMonth:6e8,budgetBytesPerMonth:1e9},settlementCoverage:{finalMinutePublicSpotCapture:{recent20SettledMarkets:{latestSettledMarketSpotSamples:32,spotSamplesMedian:9.5}}}})
 assert.equal(gate.status,'insufficient-history')
 assert.equal(gate.continuousSeconds,9000)
 assert.equal(gate.errorCount,2)
 assert.equal(gate.captureCriticalErrorCount,2)
 assert.equal(gate.maintenanceErrorCount,null)
 assert.equal(gate.coverageGapCount,8)
 assert.equal(gate.latestCaptureAgeSeconds,27.4)
 assert.equal(gate.projectedBytesPerMonth,6e8)
 assert.equal(gate.latestFinalMinuteSpotSamples,32)
 assert.equal(gate.recentFinalMinuteSpotSamplesMedian,9.5)
 const missing=recorderCaptureGate({})
 assert.equal(missing.status,'unobserved')
 assert.equal(missing.errorCount,null)
 assert.equal(missing.coverageGapCount,null)
})

test('nebula cockpit exposes the recorder capture gate strip',async()=>{
 const app=await import('node:fs').then(fs=>fs.readFileSync(new URL('../app.js',import.meta.url),'utf8'))
 for(const needle of ['nebulagate','M3.1 CAPTURE GATE','30D WINDOW','captureGate','pub spots'])assert.ok(app.includes(needle),needle)
})

test('recorder capture gate distinguishes capture-critical and maintenance errors when available',()=>{
 const gate=recorderCaptureGate({status:'insufficient-history',acceptanceWindow:{errorCount:255,captureCriticalErrorCount:89,maintenanceErrorCount:166,heartbeatGapCount:0,bookGapCount:0,spotGapCount:0}})
 assert.equal(gate.errorCount,255)
 assert.equal(gate.captureCriticalErrorCount,89)
 assert.equal(gate.maintenanceErrorCount,166)
})

test('recorder capture gate exposes settlement outcome coverage',()=>{
 const gate=recorderCaptureGate({settlementCoverage:{marketsTracked:642,settledCount:623,pendingSettlementCount:2,missingSettlementCount:16,missingSettlementCountInAcceptanceWindow:16}})
 assert.equal(gate.missingSettlementCount,16)
 assert.equal(gate.missingSettlementWindowCount,16)
 assert.equal(gate.pendingSettlementCount,2)
 assert.equal(gate.settledCount,623)
 assert.equal(gate.marketsTracked,642)
})

test('nebula exposes the separate frozen band candidate as research truth',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 for(const needle of ['edgeBandVerdict','BAND CANDIDATE','bandProspective','bandFormation','bandStress','edgeTakerVerdict','TAKER CANDIDATE','takerProspective','takerFormation','takerStress','takerIncumbent','vs YES','snapshot liquidity not fill proof','formationStressTruth','fillTruth','fillScenarioDetails','scenario fill timing/capacity','formationStressDetail','formationFillEligible','formationFillTimingExcluded','formationFillCapacityInsufficient','research only'])assert.ok(app.includes(needle)||server.includes(needle),needle)
 assert.ok(server.includes("latestEdgeLabVerdict('kalshi-maker-band')"))
 assert.ok(server.includes('maxNoPrice'))
 assert.ok(server.includes('formationStressCount'))
})
