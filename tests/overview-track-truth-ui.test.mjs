import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('overview prove step uses reconstructed live track record instead of empty center totals',()=>{
 const app=readFileSync('app.js','utf8')
 assert.ok(app.includes("api('track-record')]"),'overview loads track record evidence')
 for(const needle of ['trackRecordData?.attribution?.summary','trackSummary.netPnlUsd','unverified trips · mean','`${usd(liveNet)} live`'])assert.ok(app.includes(needle),needle)
 assert.ok(!app.includes('`${usd(total(\'live\').net??0)} live`'),'live truth no longer collapses to center-total zero')
})
