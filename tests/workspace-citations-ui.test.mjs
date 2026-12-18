import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'

const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')

test('workspace chat renders compact numbered citations backed by sealed entry ids',()=>{
 assert.ok(app.includes('function workspaceChatText(message)'))
 assert.ok(app.includes('Citations: entry:'))
 assert.ok(app.includes('[${index+1}] ${esc(id.slice(0,10))}'))
 assert.ok(app.includes('cite sealed entries'))
 assert.ok(!app.includes('cite full entry ids'))
})
