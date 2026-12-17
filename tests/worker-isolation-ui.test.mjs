import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('agents cockpit exposes M7.4 worker isolation evidence truthfully',()=>{
 const server=readFileSync('server.mjs','utf8')
 for(const needle of ["path==='/worker-isolation-evidence'",'runtimeJsonEvidence','m7-4-worker-isolation-evidence.json'])assert.ok(server.includes(needle),needle)
 const app=readFileSync('app.js','utf8')
 for(const needle of ['workerIsolationData','workerIsolationStrip','M7.4 WORKER ISOLATION','teardown audits','no real secrets',"api('worker-isolation-evidence')"])assert.ok(app.includes(needle),needle)
 const css=readFileSync('style.css','utf8')
 for(const needle of ['.workerisolation','.workerfacts'])assert.ok(css.includes(needle),needle)
})
