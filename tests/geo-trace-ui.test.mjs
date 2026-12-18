import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'

test('geo intelligence cards expose exact live mindstream trace lineage when matched',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ['function signalTraceMatch(signal)','TRACE EXACT MINDSTREAM LINEAGE','No exact live Mindstream trace in the bounded snapshot','data-stream-id="${esc(trace.id)}"','if(view===\'Markets\')mindstreamData=await api(\'mindstream\')'])assert.ok(app.includes(needle),needle)
 const css=readFileSync('style.css','utf8')
 assert.ok(css.includes('.signalcard.traceable'))
})
