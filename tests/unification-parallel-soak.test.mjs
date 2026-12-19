import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluateParallelSoak} from '../tools/verify-unification-parallel-soak.mjs'

const now=new Date()
const iso=new Date(now.getTime()-60_000).toISOString()
function fixture(){
 return {
  deskState:{desk:{date:iso,source:'/tmp/latest.md'}},
  deskText:`# Intelligence snapshot — ${iso}\n`,
  deskPath:'/tmp/latest.md',
  deskMtimeAgeMinutes:1,
  reconciliation:{passed:true,verifiedAt:iso},
  blissProcess:{running:true,pid:123,secretLikeEnvKeys:[]},
  inventory:{owners:[{id:'wwv-live-runtime',current:true,brokerMutationAuthority:true}],mutationSurfaces:[{id:'orders',blissAccess:'prohibited'}]}
 }
}

test('parallel soak passes fresh observation-only unified state',()=>{
 const result=evaluateParallelSoak(fixture())
 assert.deepEqual(result.errors,[])
 assert.equal(result.checks.reconciliationPassed,true)
})

test('parallel soak permits small file-versus-endpoint transport race',()=>{
 const row=fixture()
 row.deskState.desk.date=new Date(Date.parse(iso)+75_000).toISOString()
 const result=evaluateParallelSoak(row)
 assert.deepEqual(result.errors,[])
})

test('parallel soak rejects stale desk state, credential exposure, and write-capable surfaces',()=>{
 const bad=fixture()
 bad.deskMtimeAgeMinutes=20
 bad.blissProcess.secretLikeEnvKeys=['WWV_PASSWORD']
 bad.inventory.mutationSurfaces.push({id:'broker-orders',blissAccess:'write'})
 const result=evaluateParallelSoak(bad)
 assert.match(result.errors.join('\n'),/mtime is stale/)
 assert.match(result.errors.join('\n'),/credential\/broker-like keys/)
 assert.match(result.errors.join('\n'),/write-capable/)
})
