import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('outlets cockpit exposes the vigil letter draft as an approval-gated preview',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ['letterPreviewData','letter/preview','Vigil Letter press proof','DRAFT PREVIEW ONLY','PUBLICATION REQUIRES EXPLICIT OPERATOR APPROVAL','GRADED RESEARCH','SIGNAL DIGEST','THEORY LEDGER'])assert.ok(app.includes(needle),needle)
 const css=readFileSync('style.css','utf8')
 for(const needle of ['.letterpreviewpanel','.letterstats','.letterflow','.letterdraftwrap'])assert.ok(css.includes(needle),needle)
})

test('letter preview can file only an approval-gated publish review request',()=>{
 const app=readFileSync('app.js','utf8')
 assert.ok(app.includes('letter.disclaimer'))
 assert.ok(!app.includes('data-letter-publish'))
 for(const needle of ['data-letter-file','letter/file','Creates an approval-inbox item only','No send, publication, spend, or trade occurred','autoSend false'])assert.ok(app.includes(needle),needle)
})
