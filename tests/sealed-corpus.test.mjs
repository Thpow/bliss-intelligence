import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdirSync,mkdtempSync,readFileSync,rmSync,utimesSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {appendEntry,corpusFile,readEntries,verifyCorpus} from '../corpus/sealed.mjs'

function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'bliss-corpus-'))
 return {dir,cleanup:()=>rmSync(dir,{recursive:true,force:true})}
}

test('append-only entries are dated, provenance-tagged, sourced and hash-chained',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const first=appendEntry(dir,{body:'operator note',provenance:'human',sourceRefs:['vault/Mission control.md'],at:'2026-12-14T00:00:00.000Z'})
 const second=appendEntry(dir,{body:'machine summary',provenance:'machine',sourceRefs:['session:abc','vault/Mission control.md'],at:'2026-12-14T00:01:00.000Z'})
 assert.equal(first.prev,null)
 assert.equal(second.prev,first.hash)
 assert.equal(second.id,second.hash)
 assert.deepEqual(verifyCorpus(dir),{ok:true,count:2,head:second.hash})
 assert.deepEqual(readEntries(dir).map(e=>e.body),['operator note','machine summary'])
})

test('altering any byte of a past entry is detected',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 appendEntry(dir,{body:'first',provenance:'human'})
 appendEntry(dir,{body:'second',provenance:'machine'})
 const file=corpusFile(dir)
 const text=readFileSync(file,'utf8')
 const index=text.indexOf('first')
 writeFileSync(file,text.slice(0,index)+'FIRST'+text.slice(index+5))
 assert.throws(()=>verifyCorpus(dir),/hash mismatch|invalid JSON|chain link mismatch/)
})

test('edits are new versions pointing at parents; originals remain intact',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const original=appendEntry(dir,{body:'thesis v1',provenance:'human'})
 const revision=appendEntry(dir,{body:'thesis v2',provenance:'mixed',parents:[original.id],sourceRefs:['theory:spy']})
 const entries=readEntries(dir)
 assert.equal(entries.length,2)
 assert.equal(entries[0].body,'thesis v1')
 assert.deepEqual(entries[1].parents,[original.id])
 assert.equal(revision.prev,original.hash)
 assert.deepEqual(verifyCorpus(dir),{ok:true,count:2,head:revision.hash})
})

test('invalid provenance and unknown parents are rejected before append',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 assert.throws(()=>appendEntry(dir,{body:'x',provenance:'robot'}),/provenance/)
 assert.throws(()=>appendEntry(dir,{body:'x',parents:['0'.repeat(64)]}),/unknown parent/)
 assert.deepEqual(verifyCorpus(dir),{ok:true,count:0,head:null})
})

test('trailing partial lines are detected',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 appendEntry(dir,{body:'first'})
 writeFileSync(corpusFile(dir),'{"kind":"memory-entry"',{flag:'a'})
 assert.throws(()=>verifyCorpus(dir),/trailing partial line/)
})

test('append rejects a final valid entry missing only its newline',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 appendEntry(dir,{body:'first'})
 const file=corpusFile(dir)
 const intact=readFileSync(file,'utf8')
 writeFileSync(file,intact.trimEnd())
 assert.throws(()=>appendEntry(dir,{body:'second'}),/trailing partial line/)
 assert.equal(readFileSync(file,'utf8'),intact.trimEnd())
})

test('stale locks left by dead writers are reclaimed',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const lock=join(dir,'.append-lock')
 mkdirSync(lock,{recursive:true})
 writeFileSync(join(lock,'owner'),JSON.stringify({pid:99999999,at:'2026-01-01T00:00:00.000Z'}))
 utimesSync(lock,new Date('2026-01-01T00:00:00.000Z'),new Date('2026-01-01T00:00:00.000Z'))
 const entry=appendEntry(dir,{body:'recovered'})
 assert.equal(readEntries(dir)[0].id,entry.id)
})

test('stale locks are reclaimed when a pid was reused',t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const lock=join(dir,'.append-lock')
 mkdirSync(lock,{recursive:true})
 writeFileSync(join(lock,'owner'),JSON.stringify({pid:process.pid,startTime:'0',at:'2026-01-01T00:00:00.000Z'}))
 utimesSync(lock,new Date('2026-01-01T00:00:00.000Z'),new Date('2026-01-01T00:00:00.000Z'))
 const entry=appendEntry(dir,{body:'recovered after pid reuse'})
 assert.equal(readEntries(dir)[0].id,entry.id)
})

test('concurrent writers serialize onto one valid chain',async t=>{
 const {dir,cleanup}=fixture()
 t.after(cleanup)
 const worker=new URL('./helpers/append-worker.mjs',import.meta.url).pathname
 const run=label=>new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,[worker,dir,label,'8'],{stdio:['ignore','ignore','pipe']})
  let stderr=''
  child.stderr.on('data',part=>{stderr+=part})
  child.on('error',reject)
  child.on('exit',code=>code===0?resolve():reject(Error(`${label} exited ${code}: ${stderr}`)))
 })
 await Promise.all([run('one'),run('two'),run('three')])
 const entries=readEntries(dir)
 assert.equal(entries.length,24)
 assert.deepEqual(verifyCorpus(dir).count,24)
 assert.equal(new Set(entries.map(entry=>entry.id)).size,24)
})
