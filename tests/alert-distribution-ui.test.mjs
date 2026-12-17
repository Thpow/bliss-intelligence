import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('atlas alert console exposes approval-gated distribution truthfully',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ['PC2 DISTRIBUTION LOOP','data-alert-publish','atlas-alerts/publish','data-alert-deliver','atlas-alerts/deliver','No webhook delivery or external publication occurred','Unapproved alerts were not sent'])assert.ok(app.includes(needle),needle)
 const server=readFileSync('server.mjs','utf8')
 for(const needle of ['atlasDeliveryStatus','loadDeliveries','delivery:atlasDeliveryStatus()','ATLAS_WEBHOOK_SECRET'])assert.ok(server.includes(needle),needle)
 assert.ok(!server.includes('webhookSecret:process.env.ATLAS_WEBHOOK_SECRET'),'secret is never projected')
 const css=readFileSync('style.css','utf8')
 for(const needle of ['.alertdistribution','.publishbtn'])assert.ok(css.includes(needle),needle)
})
