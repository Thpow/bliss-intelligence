import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {runWatchdogIntegrationEvidence} from '../tools/verify-watchdog-integration.mjs'

test('post-capture harness proves watchdog paging semantics without slack delivery',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'m23-integration-test-'))
 try{
  const out=join(dir,'evidence.json')
  const evidence=await runWatchdogIntegrationEvidence({out})
  assert.equal(evidence.pass,true,JSON.stringify(evidence.checks,null,2))
  const saved=JSON.parse(readFileSync(out,'utf8'))
  assert.equal(saved.pass,true)
  assert.equal(saved.harness.type,'post-capture')
  assert.equal(saved.harness.realSlackDelivery,false)
  assert.equal(saved.harness.secretsUsed,false)
  assert.equal(saved.counts.preStalePosts,0)
  assert.equal(saved.counts.firstStallPosts,1)
  assert.equal(saved.counts.stalledPostTotal,1)
  assert.equal(saved.counts.recoveryPosts,0)
  assert.equal(saved.counts.rearmPosts,1)
  assert.equal(saved.counts.offhoursPosts,0)
  assert.equal(saved.scenario.firstPageAfterSeconds,330)
  assert.equal(saved.capturedPages.length,2)
  assert.match(saved.capturedPages[0].text,/^PAGE <@U12345678> · PC3 exit engine: stale 5m 30s/)
  assert.equal(saved.capturedPages.every(page=>page.text.includes('PC3 desk loop')),false)
  assert.equal(JSON.stringify(saved).includes('xoxb-'),false)
  assert.equal(JSON.stringify(saved).includes('xapp-'),false)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('slack bridge uses the same production watchdog post factory as the harness',()=>{
 const bridge=readFileSync('slack/bridge.mjs','utf8')
 const factory=readFileSync('slack/watchdog-post.mjs','utf8')
 assert.ok(bridge.includes("import {createSlackHeartbeatWatchdog} from './watchdog-post.mjs'"))
 assert.ok(bridge.includes("createSlackHeartbeatWatchdog({web,channel,file:'../runtime/loop-heartbeats.json',operator:user})"))
 assert.ok(bridge.includes('setInterval(()=>watchdog.tick()'))
 assert.equal(bridge.includes('const pagePost='),false)
 assert.ok(factory.includes('web.chat.postMessage'))
 assert.ok(factory.includes('createWatchdog({file,post:createSlackPagePost({web,channel}),operator,now,staleMs})'))
})
