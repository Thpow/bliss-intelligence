import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('overview sense step uses mindstream production truth rather than pulse-only zeros',()=>{
 const app=readFileSync('app.js','utf8')
 assert.ok(app.includes("api('mindstream'),api('mindstream-ingest')"),'overview loads mindstream event and ingest truth')
 for(const needle of ['mindstreamData?.events','sourcesFlowing','`${signalCount} signals`','lanes flowing'])assert.ok(app.includes(needle),needle)
 assert.ok(!app.includes('`${state.pulse?.newCount??0} new`'),'pulse new-count no longer masquerades as total signal flow')
})
