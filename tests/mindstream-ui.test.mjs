import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'


test('mindstream exposes ingest source health and dedupe truthfully',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 for(const needle of ['mindstream-ingest','ingeststatus','sourcepills','sources flowing','source.valid','source.deduped','source.quarantined','no schema-valid rows','V${source.valid','D${source.deduped','Q${source.quarantined','M2.9','latency green','newestLatencyMs'])assert.ok(app.includes(needle),needle)
 for(const needle of ['.ingeststatus','.sourcepill.flowing','.sourcepill.blocked','.sourcepill i'])assert.ok(css.includes(needle),needle)
})

test('mindstream ring uses curved animated evidence filaments',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['quadraticCurveTo(qx,qy,event.x,event.y)','const u=(now/2200+index*.173)%1','shadowBlur=10'])assert.ok(app.includes(needle),needle)
})
