import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {runRemoteAccessEvidence} from '../tools/verify-remote-access.mjs'

test('remote-access evidence harness proves fail-closed behavior against the real server',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'remote-access-evidence-'))
 const out=join(dir,'evidence.json')
 try{
  const evidence=await runRemoteAccessEvidence({out,port:48000+process.pid%1000})
  assert.equal(evidence.pass,true,JSON.stringify(evidence.checks.filter(c=>!c.pass),null,2))
  const ids=evidence.checks.map(c=>c.id)
  for(const expected of [
   'local-shell-unaffected',
   'remote-no-token-403',
   'remote-malformed-token-403',
   'remote-tampered-signature-403',
   'remote-expired-token-403',
   'remote-wrong-audience-403',
   'remote-wrong-issuer-403',
   'remote-unknown-key-id-403',
   'remote-wrong-signing-key-403',
   'remote-valid-viewer-read-200',
   'remote-readonly-post-passes-gate',
   'remote-viewer-mutation-403',
   'remote-viewer-approval-403',
   'remote-operator-approval-passes-gate',
   'remote-operator-other-mutation-403',
   'remote-cross-origin-403',
   'unknown-host-403',
   'cert-verification-path-exercised',
  ])assert.ok(ids.includes(expected),expected)
  assert.equal(evidence.checks.every(c=>c.pass),true)
  assert.equal(evidence.scope.productionTunnelActivated,false)
  assert.equal(evidence.scope.realSecretsUsed,false)
  assert.equal(evidence.scope.mutationsExecuted,false)
  const saved=JSON.parse(readFileSync(out,'utf8'))
  assert.equal(saved.pass,true)
  assert.equal(saved.schema,'bliss.m4-12-remote-access-evidence/v1')
  const serialized=JSON.stringify(saved)
  assert.equal(serialized.includes('privateKey'),false)
  assert.equal(serialized.includes('BEGIN'),false)
 }finally{rmSync(dir,{recursive:true,force:true})}
})
