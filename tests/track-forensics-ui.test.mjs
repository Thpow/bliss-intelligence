import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('track record exposes clickable round-trip forensic evidence',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ['Round-trip forensics','data-track-trip','ECONOMIC RECONSTRUCTION','BROKER EVIDENCE','unverified reconstruction','uncertainty / reconciliation haircut'])assert.ok(app.includes(needle),needle)
 assert.ok(app.includes('[data-track-trip]'),'event delegation includes track-trip')
 const css=readFileSync('style.css','utf8')
 for(const needle of ['.tripaudit','.tripgrid','.tripchip'])assert.ok(css.includes(needle),needle)
})
