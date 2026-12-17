import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('overview leads with the unified operating loop and labels donor replay as baseline',()=>{
 const app=readFileSync('app.js','utf8')
 assert.ok(app.includes('${operatingLoop()}${flow()}'),'operating loop precedes donor signal replay')
 assert.ok(app.includes('Legacy signal flow'),'legacy donor hero is explicitly framed')
 assert.ok(app.includes('DONOR BASELINE · HISTORICAL REPLAY'),'replay cannot be mistaken for live truth')
 assert.ok(app.includes('Evidence operating constellation'),'real operating constellation remains present')
})
