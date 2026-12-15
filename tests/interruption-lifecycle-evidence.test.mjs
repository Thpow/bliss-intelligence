import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {runInterruptionLifecycleEvidence} from '../tools/verify-interruption-lifecycle.mjs'

test('interruption lifecycle evidence harness proves boot-time teardown and redaction',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'interruption-evidence-'))
 const out=join(dir,'evidence.json')
 try{
  const evidence=await runInterruptionLifecycleEvidence({out,port:43500+process.pid%400})
  assert.equal(evidence.pass,true,JSON.stringify(evidence.checks.filter(c=>!c.pass),null,2))
  const ids=evidence.checks.map(c=>c.id)
  for(const expected of [
   'server-boots-with-seeded-state',
   'running-job-marked-interrupted',
   'queued-job-marked-interrupted',
   'completed-job-untouched',
   'interrupted-workspace-removed',
   'interruption-teardown-audited',
   'teardown-audit-removed-workspace',
   'teardown-audit-redacted',
   'persisted-state-redacted',
   'interruption-persisted',
   'runtime-tree-redacted',
  ])assert.ok(ids.includes(expected),expected)
  assert.equal(evidence.schema,'bliss.m7-4-interruption-lifecycle-evidence/v1')
  assert.equal(evidence.scope.canaryValuesRecorded,false)
  const saved=JSON.parse(readFileSync(out,'utf8'))
  assert.equal(saved.pass,true)
  assert.equal(JSON.stringify(saved).includes('interruption-canary-7f3d9a2b'),false,'canary values must never appear in the artifact')
 }finally{rmSync(dir,{recursive:true,force:true})}
})
