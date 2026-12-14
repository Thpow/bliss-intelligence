import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmp} from './helpers/tmp.mjs'
import {assertWorkerPath,prepareWorkerWorkspace,scopedWorkerEnvironment,teardownWorkerWorkspace,validateScopedSecretKeys} from '../worker-isolation.mjs'

test('worker workspaces are clean, confined and verifiably torn down',()=>{
 const runtime=mkdtempSync(join(tmp(),'worker-runtime-'))
 mkdirSync(runtime,{recursive:true})
 const cwd=join(runtime,'job-1')
 mkdirSync(cwd,{recursive:true})
 writeFileSync(join(cwd,'stale.txt'),'stale')
 prepareWorkerWorkspace(cwd,{runtimeRoot:runtime})
 assert.equal(existsSync(join(cwd,'stale.txt')),false)
 writeFileSync(join(cwd,'artifact.txt'),'artifact')
 const record=teardownWorkerWorkspace(cwd,{jobId:'job-1',status:'complete',runtimeRoot:runtime,auditFile:join(runtime,'audit.jsonl')})
 assert.equal(record.removed,true)
 assert.equal(existsSync(cwd),false)
 const audit=JSON.parse(readFileSync(join(runtime,'audit.jsonl'),'utf8').trim())
 assert.equal(audit.jobId,'job-1')
 assert.equal(audit.status,'complete')
 assert.equal(audit.removed,true)
})

test('worker paths reject escapes outside the runtime root',()=>{
 const runtime=mkdtempSync(join(tmp(),'worker-runtime-'))
 assert.throws(()=>assertWorkerPath(join(runtime,'..','outside'),runtime),/inside runtime/)
 assert.throws(()=>assertWorkerPath(join(runtime,'nested','job'),runtime),/inside runtime/)
 assert.throws(()=>assertWorkerPath(join(runtime,'bad.name'),runtime),/Invalid worker workspace name/)
 assert.throws(()=>teardownWorkerWorkspace(join(runtime,'..','outside'),{jobId:'x',status:'failed',runtimeRoot:runtime}),/inside runtime/)
})

test('worker environment is scrubbed and scopes only explicitly requested secrets',t=>{
 const cwd=join(mkdtempSync(join(tmp(),'worker-env-')),'job')
 process.env.WORKER_TEST_SECRET='secret-value'
 process.env.MERIDIAN_JOB_SECRET_ALLOWLIST='WORKER_TEST_SECRET'
 process.env.WORKER_TEST_UNSCOPED='must-not-leak'
 t.after(()=>{delete process.env.WORKER_TEST_SECRET;delete process.env.WORKER_TEST_UNSCOPED;delete process.env.MERIDIAN_JOB_SECRET_ALLOWLIST})
 const env=scopedWorkerEnvironment({cwd,kind:'devin',secretKeys:['WORKER_TEST_SECRET']})
 assert.equal(env.WORKER_TEST_SECRET,'secret-value')
 assert.equal(env.WORKER_TEST_UNSCOPED,undefined)
 assert.equal(env.HOME,cwd)
 assert.equal(env.TEMP,cwd)
 assert.equal(env.JCODE_NO_TELEMETRY,'1')
 assert.throws(()=>scopedWorkerEnvironment({cwd,kind:'devin',secretKeys:['worker_test_secret']}),/Invalid scoped/)
 assert.throws(()=>scopedWorkerEnvironment({cwd,kind:'devin',secretKeys:['WORKER_TEST_MISSING']}),/not granted/)
 assert.throws(()=>scopedWorkerEnvironment({cwd,kind:'devin',secretKeys:['ATLAS_OPERATOR_TOKEN']}),/not granted/)
})

test('server wires worker preparation scoped secrets and teardown into the router contract',()=>{
 const source=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 assert.ok(source.includes("prepareWorkerWorkspace(resolve('runtime',id))"))
 assert.ok(source.includes('scopedWorkerEnvironment({cwd,kind,secretKeys:job.secretKeys||[]})'))
 assert.ok(source.includes('teardownJobWorkspace(job,status)'))
 assert.ok(source.includes("finish(j,'cancelled','Cancelled by operator',{cleanup:false})"))
 assert.ok(source.includes('secretKeys'))
 assert.ok(source.includes('validateScopedSecretKeys(secretKeys)'))
 assert.ok(source.includes('catch(error){\n      fail(kind,error)'))
 assert.ok(source.includes('worker did not exit before teardown timeout'))
 assert.ok(source.includes('Vault write failed:'))
})

test('scoped secret validation fails closed before quota or workspace use',t=>{
 process.env.WORKER_TEST_SECRET='secret-value'
 process.env.MERIDIAN_JOB_SECRET_ALLOWLIST='WORKER_TEST_SECRET'
 t.after(()=>{delete process.env.WORKER_TEST_SECRET;delete process.env.MERIDIAN_JOB_SECRET_ALLOWLIST})
 assert.equal(validateScopedSecretKeys(['WORKER_TEST_SECRET']),null)
 assert.match(validateScopedSecretKeys(['ATLAS_OPERATOR_TOKEN']),/not granted/)
 assert.match(validateScopedSecretKeys(['WORKER_TEST_MISSING']),/not granted/)
 process.env.MERIDIAN_JOB_SECRET_ALLOWLIST='WORKER_TEST_MISSING'
 assert.match(validateScopedSecretKeys(['WORKER_TEST_MISSING']),/unavailable/)
})
