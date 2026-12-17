import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('operator shell presents Bliss as the unified product without renaming internal protocol/data',()=>{
 const html=readFileSync('index.html','utf8')
 for(const needle of ['Bliss Intelligence / Command deck','Bliss Intelligence</strong>','BLISS INTELLIGENCE','Evidence before scale','No broker execution authority'])assert.ok(html.includes(needle),needle)
 assert.ok(!html.includes('>Meridian</strong>'),'legacy donor name is not the product brand')
 const app=readFileSync('app.js','utf8')
 assert.ok(app.includes('BLISS  /  '),'heading stamp uses Bliss')
 assert.ok(!app.includes('MERIDIAN  /  '),'heading stamp no longer uses donor name')
 const css=readFileSync('style.css','utf8')
 assert.ok(css.includes('grid-template-columns:repeat(10,minmax(0,1fr));'),'19 cockpit destinations fit two desktop rows')
 assert.ok(readFileSync('server.mjs','utf8').includes("req.headers['x-meridian']!=='desk'"),'internal wire protocol remains stable')
})
