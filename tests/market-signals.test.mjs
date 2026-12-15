import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('market geo intelligence renders structured signal cards with factor evidence',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 for(const needle of ['function signalCard','signalhead','confbar','factorchips','desk.signalDetails'])assert.ok(app.includes(needle),needle)
 for(const needle of ['.signalcard','.signalhead','.confbar','.factorchips','--conf'])assert.ok(css.includes(needle),needle)
 assert.ok(app.includes('cards||fallback'),'structured cards must preserve raw-signal fallback')
 assert.ok(!app.includes('desk.signals.map(s=>`<div class="line">${esc(s)}</div>`).join'),'raw wall should be fallback-only')
})
