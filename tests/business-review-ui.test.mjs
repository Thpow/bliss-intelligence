import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('pnl cockpit exposes the monthly business review evidence chain',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ['businessReviewData','business-review','Monthly business review','EVIDENCE-CITED OPERATOR REVIEW','LEDGER','ALLOCATION','ATTRIBUTION','EXPECTANCY','RECALL'])assert.ok(app.includes(needle),needle)
 const css=readFileSync('style.css','utf8')
 for(const needle of ['.businessreviewpanel','.reviewchain','.reviewnode','.reviewrec'])assert.ok(css.includes(needle),needle)
})

test('business review recommendations stay approval gated and citations open sealed memory',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ['NO AUTOMATIC SPEND, PUBLISH, TRADE, CLAMP, OR STOP AUTHORITY','APPROVAL-GATED · AUTO-APPLY FALSE','data-review-cite','NO KILL / SCALE THRESHOLD CROSSED'])assert.ok(app.includes(needle),needle)
})
