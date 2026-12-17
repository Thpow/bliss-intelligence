import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('track record exposes approval-only expectancy recommendation filing',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ['data-expectancy-file','expectancy/file-recommendations','File scale-review recommendations','never changes clamps, autonomy, sizing, or live trading','No clamp, autonomy, sizing, order, or live-trading change occurred'])assert.ok(app.includes(needle),needle)
 const css=readFileSync('style.css','utf8')
 assert.ok(css.includes('.scaleaction'))
})
