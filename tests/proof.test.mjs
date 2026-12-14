import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {copyFileSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {dailyMerkle,exportProof,merkleProof,merkleRoot,sha256Hex} from '../corpus/proof.mjs'
import {appendEntries,readEntries} from '../corpus/sealed.mjs'

function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'bliss-proof-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const corpus=join(dir,'corpus')
 appendEntries(corpus,[
  {body:'first day first',at:'2026-12-10T10:00:00Z',provenance:'human'},
  {body:'first day second',at:'2026-12-10T11:00:00Z',provenance:'machine'},
  {body:'second day',at:'2026-12-11T10:00:00Z',provenance:'mixed'}
 ])
 return {dir,corpus,entries:readEntries(corpus)}
}

function run(script,args,options={}){
 return execFileSync(process.execPath,[script,...args],{encoding:'utf8',...options})
}

test('merkle trees duplicate odd leaves and produce verifiable paths',()=>{
 const ids=['a','b','c'].map(item=>sha256Hex(item))
 const root=merkleRoot(ids)
 for(const [index,id] of ids.entries()){
  const proof=merkleProof(ids,index)
  assert.equal(proof.root,root)
  let current=id
  for(const step of proof.path)current=step.side==='left'?sha256Hex(`${step.hash}${current}`):sha256Hex(`${current}${step.hash}`)
  assert.equal(current,root)
 }
})

test('daily merkle roots group entries by UTC day',t=>{
 const {entries}=fixture(t)
 const days=dailyMerkle(entries)
 assert.equal(days.length,2)
 assert.equal(days[0].day,'2026-12-10')
 assert.equal(days[0].count,2)
 assert.equal(days[1].day,'2026-12-11')
 assert.equal(days[1].count,1)
 assert.match(days[0].root,/^[0-9a-f]{64}$/)
})

test('proof exports verify standalone and corrupted copies fail',t=>{
 const {dir,corpus,entries}=fixture(t)
 const target=entries[1]
 const proofFile=join(dir,'proof.json')
 const verifierCopy=join(dir,'clean-verify-proof.mjs')
 copyFileSync('tools/verify-proof.mjs',verifierCopy)
 run('tools/export-proof.mjs',[`--corpus=${corpus}`,`--entry=${target.id.slice(0,12)}`,`--out=${proofFile}`])
 const output=run(verifierCopy,[proofFile])
 assert.match(output,new RegExp(`proof ok: entry=${target.id}`))
 const proof=JSON.parse(readFileSync(proofFile,'utf8'))
 assert.equal(proof.day.date,'2026-12-10')
 assert.equal(proof.chain.suffix.length,1)
 proof.day.date='2026-12-11'
 writeFileSync(proofFile,JSON.stringify(proof,null,2))
 assert.throws(()=>run(verifierCopy,[proofFile],{stdio:'pipe'}),/day date mismatch|Command failed/)
 proof.day.date='2026-12-10'
 proof.entry.body='corrupted copy'
 writeFileSync(proofFile,JSON.stringify(proof,null,2))
 assert.throws(()=>run(verifierCopy,[proofFile],{stdio:'pipe'}),/proof verification failed|Command failed/)
})

test('daily roots export matches proof day root',t=>{
 const {dir,corpus,entries}=fixture(t)
 const rootsFile=join(dir,'daily-roots.json')
 const proofFile=join(dir,'proof.json')
 run('tools/export-proof.mjs',[`--corpus=${corpus}`,`--roots-out=${rootsFile}`,`--entry=${entries[0].id}`,`--out=${proofFile}`])
 const roots=JSON.parse(readFileSync(rootsFile,'utf8'))
 const proof=JSON.parse(readFileSync(proofFile,'utf8'))
 assert.equal(roots.format,'bliss-corpus-daily-roots/v1')
 assert.equal(roots.days.find(day=>day.day===proof.day.date).root,proof.day.merkleRoot)
})

test('ambiguous and unknown entry prefixes are rejected',t=>{
 const {entries}=fixture(t)
 assert.throws(()=>exportProof(entries,''),/ambiguous entry prefix/)
 assert.throws(()=>exportProof(entries,'f'.repeat(64)),/entry not found/)
})
