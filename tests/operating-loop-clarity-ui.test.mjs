import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('operating loop labels remain bounded truthful and non-capital-claiming',()=>{
 const app=readFileSync('app.js','utf8')
 assert.ok(app.includes('>TRUTH</text><text class="hubsub"'),'compact hub label fits the rendered core')
 assert.ok(app.includes('Agent time follows gates'),'allocation card does not imply capital movement')
 assert.ok(!app.includes('Capital follows gates'),'capital claim removed')
 assert.ok(app.includes('bounded · ${lanesFlowing}/'),'signal count is explicitly a bounded view')
})
