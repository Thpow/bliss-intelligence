import test from 'node:test'
import assert from 'node:assert/strict'
import {validateShadowTarget,verifyManifestFiles} from '../tools/rehearse-unification-shadow-restore.mjs'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'

test('shadow target validation refuses production and non-loopback targets',()=>{
 assert.deepEqual(validateShadowTarget({host:'127.0.0.1',port:'55433',database:'wwv_unification_shadow'}),[])
 assert.match(validateShadowTarget({host:'127.0.0.1',port:'55432',database:'wwv_unification_shadow'}).join('\n'),/production/)
 assert.match(validateShadowTarget({host:'10.0.0.2',port:'55433',database:'wwv_unification_shadow'}).join('\n'),/loopback/)
 assert.match(validateShadowTarget({host:'127.0.0.1',port:'55433',database:'wwv'}).join('\n'),/shadow|rehearsal/)
})

test('manifest file verification checks bytes and sha256 exactly',()=>{
 const dir=mkdtempSync(join(tmpdir(),'bliss-shadow-manifest-'))
 try{
  const payload=Buffer.from('shadow backup fixture')
  writeFileSync(join(dir,'fixture.dump'),payload)
  const sha=createHash('sha256').update(payload).digest('hex')
  const manifest={files:[{name:'fixture.dump',bytes:payload.length,sha256:sha}]}
  const good=verifyManifestFiles(manifest,dir)
  assert.deepEqual(good.errors,[])
  assert.equal(good.rows[0].passed,true)
  const bad=verifyManifestFiles({files:[{name:'fixture.dump',bytes:payload.length+1,sha256:sha}]},dir)
  assert.match(bad.errors.join('\n'),/mismatch/)
 }finally{rmSync(dir,{recursive:true,force:true})}
})
