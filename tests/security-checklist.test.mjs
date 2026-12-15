import test from 'node:test'
import assert from 'node:assert/strict'
import {runSecurityChecklist} from '../tools/security-checklist.mjs'

test('security checklist proves runtime APIs fail closed without operator credentials',async()=>{
 const result=await runSecurityChecklist({port:48000+process.pid%700})
 assert.equal(result.ok,true,JSON.stringify(result.checks.filter(check=>!check.pass),null,2))
 assert.ok(result.total>=14)
 assert.equal(result.passed,result.total)
})
