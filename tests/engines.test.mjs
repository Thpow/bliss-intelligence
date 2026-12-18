import test from 'node:test'
import assert from 'node:assert/strict'
import {engineCockpits,outletProgress} from '../engines.mjs'

test('outlet progress increases when a holdout passes',()=>{
 const base={id:'replay-pro',target:15,deliverables:0}
 assert.ok(outletProgress({...base,status:'armed'})>outletProgress({...base,status:'holdout'}))
})

test('engine cockpits expose health and gate progress per profit center',()=>{
 const rows=engineCockpits({
  outlets:[{id:'signal-brief',centerId:'PC1',status:'armed',target:10,deliverables:5,gate:'3 readers'},{id:'replay-pro',centerId:'PC3',status:'holdout',target:15,deliverables:0,gate:'oos positive'},{id:'desk-kit',centerId:'PC5',status:'draft',target:8,deliverables:0,gate:'setup'},{id:'shuffle-calc',centerId:'PC5',status:'draft',target:25,deliverables:2,gate:'sessions'}],
  pnlEntries:[{centerId:'PC1',mode:'paper',currency:'USD',net:5,cost:2,revenue:7,cashflowCount:2},{centerId:'PC1',mode:'live',currency:'USD',net:-4,cost:6,revenue:2,cashflowCount:2},{centerId:'PC3',mode:'paper',currency:'USD',net:-10,cost:12,revenue:2,cashflowCount:0}],
  allocationRows:[{centerId:'PC1',share:.2},{centerId:'PC3',share:.1}],
  mindstream:{events:[...Array.from({length:6},(_,index)=>({role:'Research',eventId:`pulse:${index}`,decision:index<2?'accepted':'review'})),{role:'Builder',eventId:'sweep:other',decision:'accepted'}]},
  letter:{week:'2026-W51',disclaimer:'mandatory disclaimer',sources:{gradedResearch:['a','b','c'],digestBullets:5,theoryCount:10}},
  strata:{summary:{count:12,meanR:-.07,netPnlUsd:-74,unverifiedCount:12}},
  nebula:{summary:{pointCount:42,realizedPnlUsd:-3.65},edgeVerdict:{verdict:'rejected',oosTrades:1466,evidenceGate:{status:'insufficient',trades:1466,minTrades:30,days:3,minDays:10}}},
  deskSnapshot:{openCount:2,openPnlPct:36.2},
  recorder:{generatedAt:Date.now()/1000-10,compressedBytes:2400000,counts:{book:600,error:2},gapCount:1,acceptanceWindow:{captureCriticalErrorCount:2,maintenanceErrorCount:1,heartbeatGapCount:1,bookGapCount:2,spotGapCount:4}},
  atlasAlerts:{precision:[{type:'sec-late-filing',alerts:8,truePositive:4,falsePositive:1,unclear:0,unlabeled:2,precision:.8,evidenceState:'insufficient-history',acceptanceMet:false},{type:'grid-power',alerts:4,truePositive:1,falsePositive:1,unclear:0,unlabeled:2,precision:.5,evidenceState:'insufficient-labels',acceptanceMet:false}]},
  plan:{tasks:[{id:'M5.2',status:'blocked'},{id:'M5.3',status:'blocked'},{id:'M5.5',status:'human_required'}]},
  edge:{
   datasets:[{id:'options-spread',hash:'new-options'},{id:'spy-rules',hash:'same-spy'}],
   runner:{datasets:{
    'options-spread':{hash:'old-options',verdict:'insufficient-evidence',outOfSampleTrades:0},
    'spy-rules':{hash:'same-spy',verdict:'insufficient-evidence',outOfSampleTrades:5}
   }}
  }
 })
 assert.equal(rows.length,5)
 const pc1=rows.find(row=>row.centerId==='PC1')
 const pc3=rows.find(row=>row.centerId==='PC3')
 assert.equal(pc1.net,-4)
 assert.equal(pc1.pnlBuckets.length,2)
 assert.ok(pc1.progress>0&&pc1.progress<=1)
 assert.equal(pc1.metric,'2026-W51 draft · 3 research · 5 digest · 10 theories')
 assert.match(pc1.next,/publication remains operator-gated/)

 assert.match(pc3.metric,/12 round trips · mean -0.07R · 2 open \(\+36\.2% unrlzd\)/)
 assert.match(pc3.next,/negative expectancy/)
 assert.equal(pc3.edgeTruth,'options reeval pending · verticals unobserved · SPY insufficient · 5 OOS')
 assert.match(pc3.edgeTruthDetail,/input changed since the sealed verdict/)
 assert.equal(pc3.net,-74)
 assert.equal(pc3.economicTruthDetail,'reconstructed track record · 12/12 unverified')
 assert.ok(['healthy','progressing','attention','idle'].includes(pc3.state))

 const pc2=rows.find(row=>row.centerId==='PC2')
 assert.equal(pc2.metric,'M6.3 0/2 types · 7/12 labels · evidence insufficient')
 assert.match(pc2.next,/sec-late-filing insufficient-history · grid-power insufficient-labels/)
 assert.ok(pc2.progress>0&&pc2.progress<1)
 const pc5=rows.find(row=>row.centerId==='PC5')
 assert.equal(pc5.metric,'M5 0/3 · 0 kit packages · 2 companion artifacts')
 assert.match(pc5.next,/M5.2 blocked · M5.3 blocked · M5.5 human/)
 const pc4=rows.find(row=>row.centerId==='PC4')
 assert.equal(pc4.metric,'M3.2 rejected · 42 fills · 2 critical · 7 gaps/30d')
 assert.match(pc4.next,/M3.2 replay rejected/)
 assert.match(pc4.next,/Trade count satisfied; independent-day evidence is 3\/10 UTC days/)
 assert.equal(pc4.replayVerdict.verdict,'rejected')
})

test('desk metric uses an em dash rather than a fake zero mean before round trips',()=>{
 const rows=engineCockpits({strata:{summary:{count:0,meanR:0}}})
 const pc3=rows.find(row=>row.centerId==='PC3')
 assert.match(pc3.metric,/0 round trips · mean —R · 0 open/)
 assert.equal(pc3.economicTruthDetail,'conservative minimum across cash-flow modes')
})

test('pc4 renders truthful unobserved replay truth when no sealed verdict exists',()=>{
 const rows=engineCockpits({nebula:{summary:{pointCount:0}},recorder:{counts:{book:5},compressedBytes:1}})
 const pc4=rows.find(row=>row.centerId==='PC4')
 assert.equal(pc4.metric,'M3.2 unobserved · 0 fills · 0 critical · 0 gaps/30d')
 assert.match(pc4.next,/keep the 30-day continuous capture soaking/)
})
