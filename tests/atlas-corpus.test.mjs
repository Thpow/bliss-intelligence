import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('atlas entity clicks are wired to bounded sealed-corpus recall',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 for(const needle of ['openAtlasEntity','click for corpus evidence','corpus-recall','No sealed corpus entries matched'])assert.ok(app.includes(needle),needle)
assert.ok(app.includes('entity.ticker,entity.theme,entity.city,entity.title,entity.source'),'atlas corpus recall includes exact source id')
 for(const needle of ['/corpus-recall','packRecall(readEntries','Query must be 1-300 characters','Math.min(1600'])assert.ok(server.includes(needle),needle)
 assert.match(app,/not causal proof/)
})

test('every located atlas event has a keyboard-focusable evidence control',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.ok(app.includes('class="line atlasentity" data-atlas-entity'))
 assert.ok(app.includes('openAtlasEntity(state.desk.events[+b.atlasEntity])'))
 assert.match(css,/button\.line:focus-visible/)
})
