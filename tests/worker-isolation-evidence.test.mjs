import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {runWorkerIsolationEvidence} from '../tools/verify-worker-isolation.mjs'

test('worker isolation evidence harness proves lifecycle teardown and secret gating against the real server',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'worker-isolation-evidence-'))
 const out=join(dir,'evidence.json')
 try{
  const evidence=await runWorkerIsolationEvidence({out,port:44000+process.pid%1000})
  assert.equal(evidence.pass,true,JSON.stringify(evidence.checks.filter(c=>!c.pass),null,2))
  const ids=evidence.checks.map(c=>c.id)
  for(const expected of [
   'secret-gate-ungranted-rejected',
   'secret-gate-missing-rejected',
   'secret-gate-invalid-key-rejected',
   'secret-gate-granted-accepted',
   'completion-job-finished-complete',
   'completion-workspace-removed',
   'completion-teardown-audit-recorded',
   'cancellation-accepted',
   'cancellation-final-status',
   'cancellation-teardown-audit-recorded',
   'cancellation-workspace-removed',
   'cascade-dependent-blocked',
   'cascade-teardown-audit-recorded',
   'cascade-workspace-removed',
   'audit-log-redacted',
   'audit-record-fields-redacted',
   'vault-artifacts-cleaned',
  ])assert.ok(ids.includes(expected),expected)
  assert.equal(evidence.scope.rulesProviderOnly,true)
  assert.equal(evidence.scope.isolatedRuntimeCopy,true)
  assert.equal(evidence.scope.inheritedProcessEnv,false)
  assert.equal(evidence.scope.realSecretsUsed,false)
  assert.ok(evidence.teardownAuditRecords.length>0)
  const saved=JSON.parse(readFileSync(out,'utf8'))
  assert.equal(saved.pass,true)
  assert.equal(saved.schema,'bliss.m7-4-worker-isolation-evidence/v1')
  const serialized=JSON.stringify(saved)
  assert.equal(serialized.includes('canary-'),false,'canary secret values must never appear in evidence')
 }finally{rmSync(dir,{recursive:true,force:true})}
})
