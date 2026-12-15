import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('strata empty state explains the truthful trade-memory lifecycle without fabricating trips',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 for(const needle of ['AWAITING FIRST CLOSED ROUND TRIP','CAPTURE','ATTRIBUTE','COACH','REVIEW','strataempty'])assert.ok(app.includes(needle),needle)
 assert.ok(css.includes('.strataempty'))
 assert.ok(app.includes('if(!trips.length)'),'empty-field art must only render when there are no real trips')
})
