import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,readFileSync,rmSync,utimesSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,relative} from 'node:path'
import test from 'node:test'
import {
 gitHistoryRecords,
 importObsidianVault,
 importRecords,
 obsidianRecords,
 sessionLogRecords,
 slackExportRecords,
 watchObsidianVault,
 webChatRecords
} from '../corpus/importers.mjs'
import {readEntries,verifyCorpus} from '../corpus/sealed.mjs'

function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'bliss-import-'))
 return {dir,corpus:join(dir,'corpus'),cleanup:()=>rmSync(dir,{recursive:true,force:true})}
}

function write(path,text){
 mkdirSync(join(path,'..'),{recursive:true})
 writeFileSync(path,text)
 return path
}

function latestByImportRef(entries,ref){
 return [...entries].reverse().find(entry=>entry.sourceRefs.includes(ref))
}

test('Claude and Codex session logs preserve roles, timestamps and revision parents',t=>{
 const {dir,corpus,cleanup}=fixture()
 t.after(cleanup)
 const claude=write(join(dir,'claude.jsonl'),[
  JSON.stringify({uuid:'u1',timestamp:'2026-12-01T10:00:00Z',type:'user',message:{role:'user',content:'operator question'}}),
  JSON.stringify({uuid:'a1',timestamp:'2026-12-01T10:01:00Z',type:'assistant',message:{role:'assistant',content:[{type:'text',text:'machine answer'}]}})
 ].join('\n'))
 const codex=write(join(dir,'codex.jsonl'),JSON.stringify({
  id:'c1',timestamp:'2026-12-01T10:02:00Z',payload:{role:'assistant',content:[{type:'input_text',text:'codex answer'}]}
 })+'\n')
 const claudeRecords=sessionLogRecords(claude,'claude')
 const codexRecords=sessionLogRecords(codex,'codex')
 assert.equal(claudeRecords.length,2)
 assert.equal(claudeRecords[0].provenance,'human')
 assert.equal(claudeRecords[1].provenance,'machine')
 assert.equal(claudeRecords[0].at,'2026-12-01T10:00:00.000Z')
 assert.equal(codexRecords[0].body,'codex answer')
 let result=importRecords(corpus,'claude',claudeRecords)
 assert.equal(result.imported,2)
 result=importRecords(corpus,'codex',codexRecords)
 assert.equal(result.imported,1)
 assert.deepEqual(verifyCorpus(corpus).count,3)
 result=importRecords(corpus,'claude',claudeRecords)
 assert.deepEqual([result.imported,result.revised,result.skipped],[0,0,2])
 const changed=claudeRecords.map(record=>record.id==='a1'?{...record,body:'machine answer revised'}:record)
 result=importRecords(corpus,'claude',changed)
 assert.equal(result.revised,1)
 const entries=readEntries(corpus)
 const original=latestByImportRef(entries.filter(entry=>entry.body==='machine answer'),'import:claude:a1')
 const revision=latestByImportRef(entries.filter(entry=>entry.body==='machine answer revised'),'import:claude:a1')
 assert.deepEqual(revision.parents,[original.id])
 assert.deepEqual(verifyCorpus(corpus).count,4)
})

test('tool results inside user session messages keep machine provenance',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const file=write(join(dir,'claude.jsonl'),JSON.stringify({
  uuid:'tool-1',timestamp:'2026-12-01T10:03:00Z',type:'user',
  message:{role:'user',content:[{type:'tool_result',content:'command output'}]}
 })+'\n')
 const records=sessionLogRecords(file,'claude')
 assert.equal(records.length,1)
 assert.equal(records[0].body,'command output')
 assert.equal(records[0].provenance,'machine')
})

test('web chat exports parse ChatGPT mapping and Claude-style message arrays',t=>{
 const {dir,corpus,cleanup}=fixture()
 t.after(cleanup)
 const file=write(join(dir,'web.json'),JSON.stringify([
  {id:'gpt-chat',mapping:{n1:{message:{id:'m1',author:{role:'user'},create_time:1767220000,content:{parts:['hello web']}}}}},
  {id:'claude-chat',chat_messages:[{uuid:'cm1',sender:'assistant',created_at:'2026-12-02T11:00:00Z',text:'web answer'}]},
  {id:'gemini-chat',chatHistory:[{id:'gm1',role:'model',createTime:'2026-12-02T12:00:00Z',parts:[{text:'gemini answer'}]}]}
 ]))
 const records=webChatRecords(file)
 assert.equal(records.length,3)
 assert.equal(records[0].at,'2025-12-31T22:26:40.000Z')
 assert.deepEqual(records.map(record=>record.provenance).sort(),['human','machine','machine'])
 const result=importRecords(corpus,'web-chat',records)
 assert.equal(result.imported,3)
 assert.equal(importRecords(corpus,'web-chat',records).skipped,3)
})

test('Obsidian scan preserves note dates and provenance, and watch imports edits',async t=>{
 const {dir,corpus,cleanup}=fixture()
 t.after(cleanup)
 const vault=join(dir,'vault')
 const note=write(join(vault,'Research.md'),'---\ncreated: 2026-01-02T03:04:05Z\nprovenance: mixed\n---\nfirst note body\n')
 const records=obsidianRecords(vault)
 assert.equal(records.length,1)
 assert.equal(records[0].at,'2026-01-02T03:04:05.000Z')
 assert.equal(records[0].provenance,'mixed')
 assert.equal(importObsidianVault(corpus,vault).imported,1)
 const events=[]
 const watcher=watchObsidianVault(corpus,vault,{intervalMs:40,onImport:result=>events.push(result)})
 t.after(()=>watcher.stop())
 await new Promise(resolve=>setTimeout(resolve,70))
 writeFileSync(note,'---\ncreated: 2026-01-02T03:04:05Z\nprovenance: mixed\n---\nedited note body\n')
 await new Promise(resolve=>setTimeout(resolve,120))
 const entries=readEntries(corpus)
 const revision=latestByImportRef(entries.filter(entry=>entry.body.includes('edited note body')),`import:obsidian:${note}`)
 assert.ok(revision,'watch should import the edit')
 assert.deepEqual(verifyCorpus(corpus).count,2)
})

test('CRLF frontmatter preserves explicit dates and provenance',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const vault=join(dir,'vault')
 write(join(vault,'Windows.md'),'---\r\ncreated: 2026-01-04T05:06:07Z\r\nprovenance: machine\r\n---\r\nbody\r\n')
 const records=obsidianRecords(vault)
 assert.equal(records[0].at,'2026-01-04T05:06:07.000Z')
 assert.equal(records[0].provenance,'machine')
})

test('dated note headings may include titles without aborting import',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const vault=join(dir,'vault')
 write(join(vault,'Dated.md'),'# Notes\n\n## 2026-12-14 Research notes\nbody\n')
 const records=obsidianRecords(vault)
 assert.equal(records.length,1)
 assert.equal(records[0].at,'2026-12-14T00:00:00.000Z')
})

test('dated note headings preserve one-digit clock times',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const vault=join(dir,'vault')
 write(join(vault,'Timed.md'),'## 2026-12-14 9:30\nbody\n')
 const records=obsidianRecords(vault)
 assert.equal(records[0].at,new Date('2026-12-14 9:30').toISOString())
})

test('Obsidian imports are idempotent across relative and absolute vault paths',t=>{
 const corpus=mkdtempSync(join(tmpdir(),'bliss-import-corpus-'))
 const vault=mkdtempSync(join(process.cwd(),'tmp-vault-'))
 t.after(()=>{rmSync(corpus,{recursive:true,force:true});rmSync(vault,{recursive:true,force:true})})
 writeFileSync(join(vault,'Path spelling.md'),'same note either way')
 const rel=relative(process.cwd(),vault)
 assert.equal(importObsidianVault(corpus,rel).imported,1)
 assert.equal(importObsidianVault(corpus,vault).skipped,1)
})

test('Obsidian imports use committed file dates and machine provenance for generated trees',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const repo=join(dir,'repo')
 const vault=join(repo,'vault')
 mkdirSync(join(vault,'Graphify'),{recursive:true})
 const env={...process.env,GIT_AUTHOR_NAME:'Thomas',GIT_AUTHOR_EMAIL:'t@example.com',GIT_COMMITTER_NAME:'Thomas',GIT_COMMITTER_EMAIL:'t@example.com',GIT_AUTHOR_DATE:'2026-01-03T04:05:06Z',GIT_COMMITTER_DATE:'2026-01-03T04:05:06Z'}
 execFileSync('git',['init','-q'],{cwd:repo,env})
 writeFileSync(join(vault,'Plain note.md'),'dated only by git')
 writeFileSync(join(vault,'Graphify','Extracted.md'),'---\ntype: code\n---\nextracted body')
 execFileSync('git',['add','vault'],{cwd:repo,env})
 execFileSync('git',['commit','-qm','add vault'],{cwd:repo,env})
 const records=obsidianRecords(vault)
 assert.equal(records.length,2)
 assert.equal(records.find(record=>record.id.endsWith('Plain note.md')).at,'2026-01-03T04:05:06.000Z')
 assert.equal(records.find(record=>record.id.endsWith('Extracted.md')).provenance,'machine')
})

test('git history uses commit dates and human or machine authorship',t=>{
 const {dir,corpus,cleanup}=fixture()
 t.after(cleanup)
 const repo=join(dir,'repo')
 mkdirSync(repo,{recursive:true})
 const env={...process.env,GIT_AUTHOR_NAME:'Thomas',GIT_AUTHOR_EMAIL:'t@example.com',GIT_COMMITTER_NAME:'Thomas',GIT_COMMITTER_EMAIL:'t@example.com'}
 execFileSync('git',['init','-q'],{cwd:repo,env})
 writeFileSync(join(repo,'a.txt'),'one')
 execFileSync('git',['add','a.txt'],{cwd:repo,env})
 execFileSync('git',['commit','-qm','first memory'],{cwd:repo,env:{...env,GIT_AUTHOR_DATE:'2026-01-01T00:00:00Z',GIT_COMMITTER_DATE:'2026-01-01T00:00:00Z'}})
 writeFileSync(join(repo,'a.txt'),'two')
 execFileSync('git',['commit','-qam','agent memory'],{cwd:repo,env:{...env,GIT_AUTHOR_NAME:'Devin',GIT_AUTHOR_DATE:'2026-01-02T00:00:00Z',GIT_COMMITTER_DATE:'2026-01-02T00:00:00Z'}})
 const records=gitHistoryRecords(repo)
 assert.equal(records.length,2)
 assert.equal(records[0].at,'2026-01-01T00:00:00.000Z')
 assert.deepEqual(records.map(record=>record.provenance),['human','machine'])
 assert.equal(importRecords(corpus,'git',records).imported,2)
 assert.equal(importRecords(corpus,'git',records).skipped,2)
})

test('Slack exports preserve timestamps and separate human and bot provenance',t=>{
 const {dir,corpus,cleanup}=fixture()
 t.after(cleanup)
 const file=write(join(dir,'slack.json'),JSON.stringify([
  {channel:'C1',ts:'1767220000.000100',user:'U1',text:'operator slack note'},
  {channel:'C1',ts:'1767220060.000200',bot_id:'B1',subtype:'bot_message',text:'machine slack note'}
 ]))
 const records=slackExportRecords(file)
 assert.equal(records.length,2)
 assert.equal(records[0].at,'2025-12-31T22:26:40.000Z')
 assert.deepEqual(records.map(record=>record.provenance),['human','machine'])
 assert.equal(importRecords(corpus,'slack',records).imported,2)
 assert.equal(importRecords(corpus,'slack',records).skipped,2)
})
