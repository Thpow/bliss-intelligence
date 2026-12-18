import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'

const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
const brain=readFileSync(new URL('../brain.js',import.meta.url),'utf8')

test('brain exposes region lenses and defaults the reader to the latest visible memory',()=>{
 assert.ok(brain.includes('data-brain-region'))
 assert.ok(brain.includes('lens ${esc(activeRegion)}'))
 assert.ok(app.includes('brainView(brain,brainRegion)'))
 assert.ok(app.includes('filteredBrain?.entries.at(-1)'))
 assert.ok(app.includes("brainRegion=button.dataset.brainRegion||'all'"))
})

test('workspace prompts surface the sealed mindstream signal memory lane',()=>{
 assert.ok(app.includes('What volatility signal is SPY showing?'))
})
