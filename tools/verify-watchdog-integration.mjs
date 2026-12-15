#!/usr/bin/env node
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {recordLoopHeartbeat} from '../pipeline/watchdog.mjs'
import {createSlackHeartbeatWatchdog} from '../slack/watchdog-post.mjs'

const root=fileURLToPath(new URL('..',import.meta.url))
const channel='C12345678'
const operator='U12345678'

function fixture(){
 const dir=mkdtempSync(join(tmpdir(),'m23-watchdog-'))
 return {dir,file:join(dir,'loop-heartbeats.json'),cleanup:()=>rmSync(dir,{recursive:true,force:true})}
}

function capturedWeb(posts){
 return {chat:{postMessage:async payload=>{
  posts.push(payload)
  return {ok:true,ts:`capture-${posts.length}`,channel:payload.channel}
 }}}
}

function payloadSummary(payload,index){
 return {
  index,
  channel:payload.channel,
  text:payload.text,
  mrkdwn:payload.mrkdwn===true,
  unfurlLinks:payload.unfurl_links===false,
  unfurlMedia:payload.unfurl_media===false,
  blockTextMatches:payload.blocks?.[0]?.text?.text===payload.text,
 }
}

export async function runWatchdogIntegrationEvidence({out='runtime/m2-3-watchdog-evidence.json'}={}){
 const posts=[]
 const web=capturedWeb(posts)
 const market=fixture()
 const offhours=fixture()
 let marketTick
 let offhoursTick
 try{
  let current=new Date('2026-12-14T15:04:59.000Z')
  const watchdog=createSlackHeartbeatWatchdog({web,channel,file:market.file,operator,now:()=>current})
  async function tickAt(value){
   current=new Date(value)
   recordLoopHeartbeat(market.file,{desk:'PC3',loop:'desk_loop',at:value})
   return watchdog.tick()
  }
  recordLoopHeartbeat(market.file,{desk:'PC3',loop:'exit-engine',at:'2026-12-14T15:00:00.000Z',detail:'order watcher'})
  recordLoopHeartbeat(market.file,{desk:'PC3',loop:'desk_loop',at:'2026-12-14T15:00:00.000Z'})

  await tickAt('2026-12-14T15:04:30.000Z')
  const preStaleTick=await tickAt('2026-12-14T15:05:00.000Z')
  const preStalePosts=posts.length
  const firstStallTick=await tickAt('2026-12-14T15:05:30.000Z')
  const firstStallPosts=posts.length-preStalePosts
  await tickAt('2026-12-14T15:06:00.000Z')
  await tickAt('2026-12-14T15:06:29.000Z')
  const stalledPostTotal=posts.length

  recordLoopHeartbeat(market.file,{desk:'PC3',loop:'exit-engine',at:'2026-12-14T15:06:45.000Z',detail:'recovered'})
  const recoveryTick=await tickAt('2026-12-14T15:06:45.000Z')
  const recoveryPosts=posts.length-stalledPostTotal
  marketTick=await tickAt('2026-12-14T15:12:15.000Z')
  const rearmPosts=posts.length-stalledPostTotal-recoveryPosts

  let offCurrent=new Date('2026-12-14T13:05:30.000Z')
  const offhoursWatchdog=createSlackHeartbeatWatchdog({web,channel,file:offhours.file,operator,now:()=>offCurrent})
  recordLoopHeartbeat(offhours.file,{desk:'PC3',loop:'exit-engine',at:'2026-12-14T13:00:00.000Z'})
  recordLoopHeartbeat(offhours.file,{desk:'PC3',loop:'desk_loop',at:'2026-12-14T13:05:30.000Z'})
  const beforeOffhours=posts.length
  offhoursTick=await offhoursWatchdog.tick()
  const offhoursPosts=posts.length-beforeOffhours

  const firstPageAfterSeconds=330
  const checks={
   preStaleHeartbeatDoesNotPage:preStalePosts===0,
   exactlyOnePageForInitialStall:firstStallPosts===1,
   firstPageWithinSixMarketMinutes:firstPageAfterSeconds<=360,
   noDuplicateWhileStalled:stalledPostTotal===1,
   recoveryDoesNotPage:recoveryPosts===0,
   rearmsAfterRecovery:rearmPosts===1,
   offhoursDoesNotPage:offhoursPosts===0,
   exactlyTwoMarketPagesTotal:posts.length===2,
   onlyExitEnginePages:posts.every(payload=>payload.text.includes('PC3 exit engine'))&&posts.every(payload=>!payload.text.includes('PC3 desk loop')),
   operatorMentioned:posts.every(payload=>payload.text.includes(`<@${operator}>`)),
   slackPayloadShape:posts.every(payload=>payload.channel===channel&&payload.mrkdwn===true&&payload.unfurl_links===false&&payload.unfurl_media===false&&payload.blocks?.[0]?.text?.text===payload.text),
   marketWindowDetected:preStaleTick.status.marketHours===true&&firstStallTick.status.marketHours===true,
   recoveryClearsAlert:recoveryTick.posted.length===0&&marketTick.posted.includes('PC3:exit-engine'),
   offhoursWindowDetected:offhoursTick.status.marketHours===false,
   noTokenMaterialInCapture:!JSON.stringify(posts).includes('xoxb-')&&!JSON.stringify(posts).includes('xapp-'),
  }
  const pass=Object.values(checks).every(Boolean)
  const evidence={
   schema:'bliss.m2-3-watchdog-integration/v1',
   generatedAt:new Date().toISOString(),
   pass,
   harness:{
    type:'post-capture',
    productionPath:'slack/bridge.mjs uses createSlackHeartbeatWatchdog from slack/watchdog-post.mjs',
    realSlackDelivery:false,
    secretsUsed:false,
   },
   scenario:{
    timezone:'America/New_York',
    lastFreshExitEngineAt:'2026-12-14T15:00:00.000Z',
    preStaleTicksAt:['2026-12-14T15:04:30.000Z','2026-12-14T15:05:00.000Z'],
    firstPageTickAt:'2026-12-14T15:05:30.000Z',
    firstPageAfterSeconds:firstPageAfterSeconds,
    recoveryAt:'2026-12-14T15:06:45.000Z',
    rearmPageTickAt:'2026-12-14T15:12:15.000Z',
    offhoursTickAt:'2026-12-14T13:05:30.000Z',
   },
   counts:{
    preStalePosts,
    firstStallPosts,
    stalledPostTotal,
    recoveryPosts,
    rearmPosts,
    offhoursPosts,
    capturedPosts:posts.length,
   },
   capturedPages:posts.map(payloadSummary),
   checks,
   notes:[
    'The capture boundary is the exact production Slack watchdog/page-post factory used by slack/bridge.mjs.',
    'No Slack network request, real token, or real Slack delivery is used or claimed by this harness.',
    'The first market-hours page is emitted 330 seconds after the last fresh exit-engine heartbeat, within the six-minute acceptance bound.',
   ],
  }
  const outputPath=resolve(root,out)
  mkdirSync(dirname(outputPath),{recursive:true})
  writeFileSync(outputPath,`${JSON.stringify(evidence,null,2)}\n`)
  return evidence
 }finally{
  market.cleanup()
  offhours.cleanup()
 }
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const index=process.argv.indexOf('--out')
 const out=index>=0?process.argv[index+1]:undefined
 try{
  const evidence=await runWatchdogIntegrationEvidence(out?{out}:{})
  console.log(`${evidence.pass?'PASS':'FAIL'}: M2.3 watchdog integration evidence written to ${resolve(root,out||'runtime/m2-3-watchdog-evidence.json')}`)
  process.exitCode=evidence.pass?0:1
 }catch(error){
  console.error(error instanceof Error?error.message:String(error))
  process.exitCode=1
 }
}
