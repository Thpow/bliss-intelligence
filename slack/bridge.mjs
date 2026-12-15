import {SocketModeClient} from '@slack/socket-mode'
import {WebClient} from '@slack/web-api'
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import path from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import {createTeam} from './team.mjs'
import {createWatchdog} from '../pipeline/watchdog.mjs'

const url=process.env.MERIDIAN_URL||'http://127.0.0.1:4317'
if(!/^https?:\/\/[A-Za-z0-9.-]+(?::\d+)?$/.test(url))throw Error('Invalid MERIDIAN_URL')
async function desk(path,body){
  const response=await fetch(`${url}/${path}`,{
    method:body?'POST':'GET',headers:{'X-Meridian':'desk','Content-Type':'application/json',Origin:url},
    body:JSON.stringify(body),signal:AbortSignal.timeout(12000),redirect:'error'
  })
  if(!response.ok)throw Error('Desk unavailable')
  return response.json()
}
async function main(){
  process.chdir(import.meta.dirname)
  const {SLACK_CHANNEL:channel,SLACK_OPERATOR:user,SLACK_BOT_TOKEN,SLACK_APP_TOKEN}=process.env
  if(!/^[CG][A-Z0-9]{7,}$/.test(channel)||!/^U[A-Z0-9]{7,}$/.test(user)||!SLACK_APP_TOKEN?.startsWith('xapp-')||!SLACK_BOT_TOKEN?.startsWith('xoxb-'))throw Error('Invalid configuration')
  const web=new WebClient(SLACK_BOT_TOKEN)
  const socket=new SocketModeClient({appToken:SLACK_APP_TOKEN})
  delete process.env.SLACK_APP_TOKEN
  delete process.env.SLACK_BOT_TOKEN
  await desk('jobs')
  const auth=await web.auth.test()
  const file=`../runtime/slack-${auth.team_id}-${channel}-${user}.json`
  const threads=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{}
  function save(){
    writeFileSync(file+'.tmp',JSON.stringify(threads))
    renameSync(file+'.tmp',file)
  }
  const post=(thread_ts,text)=>web.chat.postMessage({
    channel,thread_ts,text,mrkdwn:false,parse:'none',unfurl_links:false,unfurl_media:false,
    blocks:[{type:'section',text:{type:'plain_text',text}}]
  })
  const team=createTeam({channel,user,bot:auth.user_id,desk,post,threads,save})
  const pagePost=(thread_ts,text)=>web.chat.postMessage({
    channel,thread_ts,text,mrkdwn:true,unfurl_links:false,unfurl_media:false,
    blocks:[{type:'section',text:{type:'mrkdwn',text}}]
  })
  const watchdog=createWatchdog({file:'../runtime/loop-heartbeats.json',post:pagePost,operator:user})
  const heartbeatFile=process.env.SLACK_BRIDGE_HEARTBEAT_FILE||path.resolve(import.meta.dirname,'../runtime/slack-bridge-heartbeat.json')
  function writeHeartbeat(detail){
    try{
      const at=new Date().toISOString()
      const socketModeConnected=socket.websocket?.isActive()===true
      mkdirSync(path.dirname(heartbeatFile),{recursive:true})
      writeFileSync(heartbeatFile+'.tmp',JSON.stringify({
        at,
        lastHeartbeatAt:at,
        state:socketModeConnected?'active':'reconnecting',
        detail,
        socketModeConnected,
        validationScope:'process liveness plus current Socket Mode websocket readiness; Slack event delivery is not proven by this heartbeat'
      }))
      renameSync(heartbeatFile+'.tmp',heartbeatFile)
    }catch{console.error('Could not write Slack bridge heartbeat.')}
  }
  watchdog.tick().catch(()=>console.error('Heartbeat watchdog check failed; retrying.'))
  setInterval(()=>watchdog.tick().catch(()=>console.error('Heartbeat watchdog check failed; retrying.')),30000)
  let queue=Promise.resolve()
  socket.on('app_mention',async({event,ack,body})=>{
    try{
      await ack()
      if(body.team_id!==auth.team_id)return
      queue=queue.then(()=>team.handle(event)).catch(()=>console.error('Mention failed. Check the desk, queue, ticker and Slack access.'))
    }catch{console.error('Could not acknowledge Slack event.')}
  })
  socket.on('slack_event',({type,body})=>console.log(`Socket event: ${type}/${body?.event?.type||'none'}`))
  socket.on('error',()=>console.error('Socket error. Check Slack connectivity.'))
  await socket.start()
  console.log('Meridian connected. Only approved mentions in the configured channel start jobs. Ctrl+C to stop.')
  writeHeartbeat('Slack socket connected')
  while(true){
    await sleep(3000)
    writeHeartbeat('Slack bridge loop alive')
    try{await team.flush()}catch{console.error('Report delivery failed; retrying in 30 seconds.');await sleep(30000)}
  }
}
main().catch(()=>{console.error('Unable to start Slack. Check local server, channel, user, tokens and scopes.');process.exit(1)})
