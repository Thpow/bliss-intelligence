import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {businessReview,businessReviewMarkdown,fileBusinessReview,monthlyCenterPnl,monthTrips,reviewMonthFor} from '../business-review.mjs'
import {openLedger,upsertCashflow,upsertCenter} from '../ledger/index.mjs'
import {loadApprovals} from '../approvals.mjs'
import {verifyCorpus} from '../corpus/sealed.mjs'

const entries=[{id:'a'.repeat(64),body:'monthly business review center pnl allocation expectancy evidence',sourceRefs:['test'],provenance:'machine',at:'2026-12-01T00:00:00Z'}]
function reviewInput(){
 const dir=mkdtempSync(join(tmpdir(),'review-db-'))
 const db=openLedger(join(dir,'ledger.sqlite'))
 upsertCenter(db,{id:'pc1',name:'Vigil Letter duplicate',source:'test',sourceRef:'center-old'})
 upsertCenter(db,{id:'PC1',name:'Vigil Letter',source:'test',sourceRef:'center'})
 upsertCashflow(db,{id:'cf-rev',centerId:'PC1',mode:'live',source:'test',sourceRef:'rev',amount:80,kind:'pnl',occurredAt:'2026-11-10T00:00:00Z'})
 upsertCashflow(db,{id:'cf-cost',centerId:'PC1',mode:'live',source:'test',sourceRef:'cost',amount:-140,kind:'fee',occurredAt:'2026-11-11T00:00:00Z'})
 return db
}
test('monthly center pnl is month-scoped and reconciled',()=>{
 const db=reviewInput()
 const rows=monthlyCenterPnl(db,'2026-11')
 db.close()
 assert.equal(rows.length,2)
 const live=rows.find(row=>row.mode==='live')
 assert.equal(live.centerId,'PC1')
 assert.equal(live.revenue,80)
 assert.equal(live.cost,140)
 assert.equal(live.net,-60)
 assert.equal(live.reconciles,true)
 assert.equal(rows.find(row=>row.mode==='paper').cashflowCount,0)
 assert.equal(reviewMonthFor(new Date('2026-12-01T00:00:00Z')),'2026-11')
})
test('trading evidence is scoped to closes inside the review month',()=>{
 const attribution={trips:[
  {closedAt:'2026-11-30T20:00:00Z',outcome:'loss',netPnlUsd:-10,r:-.2,initialRiskUsd:50},
  {closedAt:'2026-12-01T20:00:00Z',outcome:'win',netPnlUsd:20,r:.4,initialRiskUsd:50}
 ]}
 const scoped=monthTrips(attribution,'2026-11')
 assert.equal(scoped.summary.count,1)
 assert.equal(scoped.summary.losses,1)
 assert.equal(scoped.summary.netPnlUsd,-10)
})
test('paper and live cashflows are never combined in monthly review',()=>{
 const dir=mkdtempSync(join(tmpdir(),'review-modes-'))
 const db=openLedger(join(dir,'ledger.sqlite'))
 upsertCenter(db,{id:'PC1',name:'Vigil Letter',source:'test',sourceRef:'center'})
 upsertCashflow(db,{id:'paper-win',centerId:'PC1',mode:'paper',source:'test',sourceRef:'paper',amount:200,kind:'pnl',occurredAt:'2026-11-10T00:00:00Z'})
 upsertCashflow(db,{id:'live-loss',centerId:'PC1',mode:'live',source:'test',sourceRef:'live',amount:-80,kind:'pnl',occurredAt:'2026-11-10T00:00:00Z'})
 const rows=monthlyCenterPnl(db,'2026-11')
 assert.equal(rows.find(row=>row.mode==='paper').net,200)
 assert.equal(rows.find(row=>row.mode==='live').net,-80)
 const review=businessReview({db,allocation:{rows:[]},attribution:{summary:{}},expectancy:{verdicts:[]},entries,now:new Date('2026-12-01T00:00:00Z')})
 assert.equal(review.recommendations.length,1)
 assert.match(review.recommendations[0].reason,/live USD/)
 db.close()
})
test('business review cites corpus evidence and creates approval-gated recommendations',()=>{
 const db=reviewInput()
 const review=businessReview({db,allocation:{rows:[{outletId:'signal-brief',centerId:'PC1',share:.4,gate:'reader gate'}]},attribution:{summary:{count:12,wins:3,losses:9,netPnlUsd:-74,meanR:-.07}},expectancy:{verdicts:[]},entries,now:new Date('2026-12-01T00:00:00Z')})
 assert.equal(review.recommendations.length,1)
 assert.equal(review.recommendations[0].action,'kill-review')
 const markdown=businessReviewMarkdown(review)
 assert.match(markdown,/\[entry:a{64}\]/)
 assert.match(markdown,/kill\/pause/)
 assert.match(markdown,/autoApply=false/)
 const dir=mkdtempSync(join(tmpdir(),'review-file-'))
 const result=fileBusinessReview(join(dir,'Business review.md'),join(dir,'approvals.json'),join(dir,'corpus'),review,{now:new Date('2026-12-01T00:00:00Z')})
 assert.equal(result.created,true)
 assert.equal(result.requests.length,1)
 assert.equal(loadApprovals(join(dir,'approvals.json'))[0].payload.autoApply,false)
 assert.equal(verifyCorpus(join(dir,'corpus')).ok,true)
 assert.match(readFileSync(join(dir,'Business review.md'),'utf8'),/Monthly business review — 2026-11/)
 db.close()
})
test('multiple qualifying strategies each reach the approval inbox',()=>{
 const verdict=strategy=>({centerId:'PC3',strategy,promotionRecommended:true,meanR:.4,ci90R:[.1,.7],tradeCount:8,netPnlUsd:20,promotionRule:'test'})
 const review=businessReview({pnl:{entries:[]},allocation:{rows:[]},attribution:{summary:{}},expectancy:{verdicts:[verdict('long_put'),verdict('call_spread')]},entries,now:new Date('2026-12-01T00:00:00Z')})
 assert.equal(review.recommendations.length,2)
 const dir=mkdtempSync(join(tmpdir(),'review-scale-'))
 const result=fileBusinessReview(join(dir,'Business review.md'),join(dir,'approvals.json'),join(dir,'corpus'),review,{now:new Date('2026-12-01T00:00:00Z')})
 assert.equal(result.requests.length,2)
 const approvals=loadApprovals(join(dir,'approvals.json'))
 assert.equal(approvals.length,2)
 assert.notEqual(approvals[0].actionRef,approvals[1].actionRef)
})
test('automatic filing waits for the first of the month',()=>{
 const review=businessReview({pnl:{entries:[]},allocation:{rows:[]},attribution:{summary:{}},expectancy:{verdicts:[]},entries,now:new Date('2026-12-02T00:00:00Z')})
 const dir=mkdtempSync(join(tmpdir(),'review-wait-'))
 const result=fileBusinessReview(join(dir,'Business review.md'),join(dir,'approvals.json'),join(dir,'corpus'),review,{now:new Date('2026-12-02T00:00:00Z')})
 assert.equal(result.created,false)
 assert.equal(result.skipped,'not-first-of-month')
})
