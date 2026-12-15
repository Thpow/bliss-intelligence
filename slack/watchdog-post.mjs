import {createWatchdog} from '../pipeline/watchdog.mjs'

export function createSlackPagePost({web,channel}){
 return (thread_ts,text)=>web.chat.postMessage({
  channel,thread_ts,text,mrkdwn:true,unfurl_links:false,unfurl_media:false,
  blocks:[{type:'section',text:{type:'mrkdwn',text}}]
 })
}

export function createSlackHeartbeatWatchdog({web,channel,file,operator,now,staleMs}){
 return createWatchdog({file,post:createSlackPagePost({web,channel}),operator,now,staleMs})
}
