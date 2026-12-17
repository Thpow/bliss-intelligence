import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('approval inbox prioritizes pending decisions and renders publish drafts readably',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ['Review exact formatted draft before deciding','approvaldraft','draftMarkdown','payloadRest'])assert.ok(app.includes(needle),needle)
 assert.ok(app.indexOf('<div class="approvallist">')<app.indexOf('<form id="approvalrequest"'),'approval list must come before manual request form')
 const css=readFileSync('style.css','utf8')
 for(const needle of ['.approvaldraft','.approvaldraft summary'])assert.ok(css.includes(needle),needle)
})
