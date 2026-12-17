import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('engines exposes the truthful allocation loop payload and cockpit',()=>{
 const server=readFileSync('server.mjs','utf8')
 const app=readFileSync('app.js','utf8')
 const css=readFileSync('style.css','utf8')
 assert.ok(server.includes('const allocation=allocationReport();return res.end(JSON.stringify({engines:enginesData(allocation.rows),allocation'))
 for(const needle of ['Allocation loop','AGENT-TIME APPORTIONING','allocation.rows','data-allocation-outlet','NOT SPEND AUTHORITY','operator mailbox multipliers are visible before use'])assert.ok(app.includes(needle),needle)
 for(const needle of ['.allocationpanel','.allocationring','conic-gradient','.allocationrows','.allocationempty'])assert.ok(css.includes(needle),needle)
})

test('allocation cockpit renders actionable rationale without implying authority',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ['Allocation rationale','Operator override','does not authorize spending, publishing, live trading, or clamp changes','gateProgress'])assert.ok(app.includes(needle),needle)
})
