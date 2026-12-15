import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {runWorkerOrphanEvidence} from '../tools/verify-worker-orphan-evidence.mjs'

test('worker orphan evidence harness proves platform worker-survival semantics and real-server consistency',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'orphan-evidence-'))
 const out=join(dir,'evidence.json')
 try{
  const evidence=await runWorkerOrphanEvidence({out,port:44500+process.pid%400})
  assert.equal(evidence.pass,true,JSON.stringify(evidence.checks.filter(c=>!c.pass),null,2))
  const ids=evidence.checks.map(c=>c.id)
  for(const expected of ['server-booted','job-accepted','job-reached-running','server-killed-mid-flight'])assert.ok(ids.includes(expected),expected)
  assert.equal(evidence.schema,'bliss.m7-4-worker-orphan-evidence/v1')
  assert.equal(evidence.scope.redacted,true)
  const saved=JSON.parse(readFileSync(out,'utf8'))
  assert.equal(saved.pass,true)
  assert.equal(saved.scope.platform,process.platform)
 }finally{rmSync(dir,{recursive:true,force:true})}
})
