import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('atlas entity clicks are wired to bounded sealed-corpus recall',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 for(const needle of ['openAtlasEntity','click for corpus evidence','corpus-recall','No sealed corpus entries matched'])assert.ok(app.includes(needle),needle)
 for(const needle of ['/corpus-recall','packRecall(readEntries','Query must be 1-300 characters','Math.min(1600'])assert.ok(server.includes(needle),needle)
 assert.match(app,/not causal proof/)
})
