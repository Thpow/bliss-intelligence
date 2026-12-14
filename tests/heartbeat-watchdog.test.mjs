import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {createWatchdog,readLoopHeartbeats,recordLoopHeartbeat,watchdogStatus} from '../pipeline/watchdog.mjs'

function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'watchdog-'))
 return {dir,file:join(dir,'loop-heartbeats.json'),cleanup:()=>rmSync(dir,{recursive:true,force:true})}
}

test('simulated stall pages once within six market minutes and repages after recovery',async()=>{
 const {dir,file,cleanup}=fixture()
 try{
  const sent=[]
  const now=[new Date('2026-12-14T15:05:30.000Z')]
  recordLoopHeartbeat(file,{desk:'PC3',loop:'exit-engine',at:'2026-12-14T15:00:00.000Z',detail:'order watcher'})
  recordLoopHeartbeat(file,{desk:'PC3',loop:'desk_loop',at:'2026-12-14T15:00:00.000Z'})
  const watchdog=createWatchdog({file,operator:'U1',now:()=>now[0],post:async(root,text)=>sent.push({root,text})})
  const first=await watchdog.tick()
  assert.equal(first.status.marketHours,true)
  assert.deepEqual(first.posted.sort(),['PC3:desk_loop','PC3:exit-engine'])
  assert.equal(sent.length,2)
  assert.match(sent[0].text,/PAGE <@U1> · PC3/)
  assert.match(sent[0].text,/stale 5m/)
  const second=await watchdog.tick()
  assert.deepEqual(second.posted,[])
  assert.equal(sent.length,2)
  recordLoopHeartbeat(file,{desk:'PC3',loop:'exit-engine',at:'2026-12-14T15:06:00.000Z'})
  await watchdog.tick()
  now[0]=new Date('2026-12-14T15:12:01.000Z')
  const third=await watchdog.tick()
  assert.deepEqual(third.posted,['PC3:exit-engine'])
  assert.equal(sent.length,3)
 }finally{cleanup()}
})

test('overlapping watchdog ticks are serialized without duplicate pages',async()=>{
 const {file,cleanup}=fixture()
 try{
  recordLoopHeartbeat(file,{desk:'PC3',loop:'exit-engine',at:'2026-12-14T15:00:00.000Z'})
  recordLoopHeartbeat(file,{desk:'PC3',loop:'desk_loop',at:'2026-12-14T15:00:00.000Z'})
  let release
  const gate=new Promise(resolve=>{release=resolve})
  let calls=0
  const post=async(root,text)=>{
   calls++
   if(calls===1)await gate
  }
  const watchdog=createWatchdog({file,now:()=>new Date('2026-12-14T15:06:00.000Z'),post})
  const first=watchdog.tick()
  const skipped=await watchdog.tick()
  assert.equal(skipped.skipped,true)
  release()
  const done=await first
  assert.deepEqual(done.posted.sort(),['PC3:desk_loop','PC3:exit-engine'])
  assert.equal(calls,2)
  const after=await watchdog.tick()
  assert.deepEqual(after.posted,[])
  assert.equal(calls,2)
 }finally{cleanup()}
})

test('off-hours and fresh heartbeats do not page',async()=>{
 const {file,cleanup}=fixture()
 try{
  const sent=[]
  const now=[new Date('2026-12-14T13:05:31.000Z')]
  recordLoopHeartbeat(file,{desk:'PC3',loop:'exit-engine',at:'2026-12-14T13:00:00.000Z'})
  const watchdog=createWatchdog({file,now:()=>now[0],post:async(root,text)=>sent.push({root,text})})
  const offhours=await watchdog.tick()
  assert.equal(offhours.status.marketHours,false)
  assert.deepEqual(offhours.posted,[])
  now[0]=new Date('2026-12-14T15:02:00.000Z')
  recordLoopHeartbeat(file,{desk:'PC3',loop:'exit-engine',at:'2026-12-14T15:02:00.000Z'})
  recordLoopHeartbeat(file,{desk:'PC3',loop:'desk_loop',at:'2026-12-14T15:02:00.000Z'})
  const fresh=await watchdog.tick()
  assert.equal(fresh.status.targets.every(target=>!target.stale),true)
  assert.equal(sent.length,0)
 }finally{cleanup()}
})

test('missing or future heartbeats are stale during market hours',()=>{
 const now=new Date('2026-12-14T15:00:00.000Z')
 const missing=watchdogStatus({heartbeats:{loops:{}},now})
 assert.equal(missing.targets.every(target=>target.stale&&target.state==='missing'),true)
 const future=watchdogStatus({heartbeats:{loops:{'PC3:exit-engine':{at:'2026-12-14T15:01:00.000Z'},'PC3:desk_loop':{at:'2026-12-14T15:00:00.000Z'}}},now})
 assert.equal(future.targets.find(target=>target.loop==='exit-engine').stale,true)
})

test('missing heartbeats get a startup grace period and blocked loops page while fresh',async()=>{
 const {file,cleanup}=fixture()
 try{
  const sent=[]
  const now=[new Date('2026-12-14T15:00:00.000Z')]
  const watchdog=createWatchdog({file,now:()=>now[0],post:async(root,text)=>sent.push({root,text})})
  const first=await watchdog.tick()
  assert.deepEqual(first.posted,[])
  now[0]=new Date('2026-12-14T15:05:01.000Z')
  const second=await watchdog.tick()
  assert.deepEqual(second.posted.sort(),['PC3:desk_loop','PC3:exit-engine'])
  assert.equal(sent.length,2)
  recordLoopHeartbeat(file,{desk:'PC3',loop:'exit-engine',state:'blocked',at:'2026-12-14T15:05:01.000Z',detail:'cycle failed'})
  const blockedWatchdog=createWatchdog({file,now:()=>now[0],post:async(root,text)=>sent.push({root,text})})
  const third=await blockedWatchdog.tick()
  assert.deepEqual(third.posted,['PC3:exit-engine'])
  assert.match(sent.at(-1).text,/reported blocked/)
 }finally{cleanup()}
})

test('watchdog pages escape slack markup in heartbeat details',async()=>{
 const {file,cleanup}=fixture()
 try{
  const sent=[]
  recordLoopHeartbeat(file,{desk:'PC3',loop:'exit-engine',at:'2026-12-14T15:00:00.000Z',detail:'bad <!channel> & <@U2>'})
  recordLoopHeartbeat(file,{desk:'PC3',loop:'desk_loop',at:'2026-12-14T15:00:00.000Z'})
  const watchdog=createWatchdog({file,operator:'U1',now:()=>new Date('2026-12-14T15:06:00.000Z'),post:async(root,text)=>sent.push({root,text})})
  await watchdog.tick()
  const page=sent.find(item=>item.text.includes('exit engine')).text
  assert.match(page,/bad &lt;!channel&gt; &amp; &lt;@U2&gt;/)
  assert.doesNotMatch(page,/bad <!channel>/)
 }finally{cleanup()}
})

test('loop heartbeat validation and cli write atomic runtime state',()=>{
 const {dir,file,cleanup}=fixture()
 try{
  assert.throws(()=>recordLoopHeartbeat(file,{desk:'PC9',loop:'desk_loop'}),/unknown desk/)
  assert.throws(()=>recordLoopHeartbeat(file,{desk:'PC3',loop:'pipeline'}),/unknown loop/)
  execFileSync(process.execPath,['tools/loop-heartbeat.mjs','--desk=PC3','--loop=desk_loop','--detail=cli fixture','--file='+file])
  const saved=readLoopHeartbeats(file)
  assert.equal(saved.loops['PC3:desk_loop'].detail,'cli fixture')
  assert.equal(JSON.parse(readFileSync(file,'utf8')).loops['PC3:desk_loop'].desk,'PC3')
 }finally{cleanup()}
})
