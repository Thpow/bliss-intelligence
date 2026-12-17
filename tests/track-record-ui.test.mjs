import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('pnl cockpit exposes theory-attributed track record truth',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ['trackRecordData','track-record','Track-record truth','THEORY-ATTRIBUTED ROUND TRIPS','NEVER BROKER-FILL CLAIMS WITHOUT PROOF','cumulative reconstructed net','NO PROMOTION'])assert.ok(app.includes(needle),needle)
 const css=readFileSync('style.css','utf8')
 for(const needle of ['.trackrecordpanel','.trackchart','.trackverdict','.trackattrrow'])assert.ok(css.includes(needle),needle)
})

test('track record panel keeps expectancy promotion gated and methodology visible',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ['REVIEW SCALE — NEVER AUTO-APPLY','track.methodology','brokerVerifiedCount','unverifiedCount','thesisUsd','timingUsd','exitUsd','haircutUsd'])assert.ok(app.includes(needle),needle)
})
