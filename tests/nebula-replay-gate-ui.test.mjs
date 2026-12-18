import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('nebula exposes the authoritative kalshi replay verdict beside the capture gate',()=>{
 const server=readFileSync('server.mjs','utf8')
 for(const needle of ['latestEdgeLabVerdict','adapter ${adapterId};','evidence gate insufficient','beats incumbent','report.edgeVerdict'])assert.ok(server.includes(needle),needle)
 const app=readFileSync('app.js','utf8')
 for(const needle of ['M3.2 REPLAY VERDICT','OOS RESULT','EVIDENCE GATE','STRESS / INCUMBENT','minimum evidence before positive validation','walk-forward replay only · no execution authority','incumbent n/a','edgePanel'])assert.ok(app.includes(needle),needle)
 assert.ok(app.indexOf('${edgePanel}')<app.indexOf('nebulatruth'),'replay verdict precedes the visual execution field')
 const css=readFileSync('style.css','utf8')
 for(const needle of ['.nebulaedge','.nebulaedge.fail','.nebulaedge.watch','@media(max-width:620px)'])assert.ok(css.includes(needle),needle)
})
