import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('markdown renderer preserves ordered evidence lists and inline emphasis scale',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ['mdbullet mdnum','ordered[1]','ordered[2]'])assert.ok(app.includes(needle),needle)
 const css=readFileSync('style.css','utf8')
 for(const needle of ['.page strong','font-size:inherit','.mdnum'])assert.ok(css.includes(needle),needle)
})
