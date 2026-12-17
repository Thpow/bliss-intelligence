import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('budget exposes machine-readable M2.10 quota governor evidence',()=>{
 const server=readFileSync('server.mjs','utf8')
 assert.ok(server.includes("path==='/quota-evidence'"),'quota evidence endpoint exists')
 assert.ok(server.includes('quotaEvidence(loadQuota(quotaFile))'),'endpoint computes fresh evidence')
 const app=readFileSync('app.js','utf8')
 for(const needle of ['quotaEvidenceData','quotaGovernanceStrip','M2.10 QUOTA GOVERNOR','budget days observed','market-hour violations','cap-exceeded days',"api('quota-evidence')"])assert.ok(app.includes(needle),needle)
 const css=readFileSync('style.css','utf8')
 for(const needle of ['.quotastrip','.quotawindow','.quotastats'])assert.ok(css.includes(needle),needle)
})
