import {existsSync,readFileSync,mkdirSync,writeFileSync,renameSync} from 'node:fs'
import {dirname} from 'node:path'
import {withinMarketHours} from '../quota.mjs'

export const staleAfterMs=5*60e3
export const watchTargets=[
 {desk:'PC3',loop:'exit-engine',label:'PC3 exit engine'},
 {desk:'PC3',loop:'desk_loop',label:'PC3 desk loop'}
]

function iso(value){
 const time=new Date(value)
 if(Number.isNaN(time))throw Error('loop heartbeat at must be a date')
 return time.toISOString()
}
function slackEscape(value){
 return String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
}
function validLoop(loop){
 if(!/^(exit-engine|desk_loop)$/.test(loop))throw Error('unknown loop')
}
function validDesk(desk){
 if(!/^PC[1-5]$/.test(desk))throw Error('unknown desk')
}
export function readLoopHeartbeats(file){
 if(!existsSync(file))return {loops:{}}
 const parsed=JSON.parse(readFileSync(file,'utf8'))
 return parsed&&typeof parsed==='object'&&parsed.loops&&typeof parsed.loops==='object'?parsed:{loops:{}}
}
export function writeLoopHeartbeats(file,data){
 mkdirSync(dirname(file),{recursive:true})
 writeFileSync(file+'.tmp',JSON.stringify(data,null,2))
 renameSync(file+'.tmp',file)
}
export function recordLoopHeartbeat(file,{desk,loop,detail='',state='active',at}){
 validDesk(desk)
 validLoop(loop)
 if(!['active','idle','blocked'].includes(state))throw Error('unknown loop state')
 const data=readLoopHeartbeats(file)
 const key=`${desk}:${loop}`
 data.loops[key]={desk,loop,at:iso(at||new Date()),state,detail:String(detail).slice(0,240)}
 writeLoopHeartbeats(file,data)
 return data.loops[key]
}
export function watchdogStatus({heartbeats={loops:{}},now=new Date(),staleMs=staleAfterMs,timeZone='America/New_York'}={}){
 const nowMs=+now
 const targets=watchTargets.map(target=>{
  const key=`${target.desk}:${target.loop}`
  const heartbeat=heartbeats.loops?.[key]
  const at=heartbeat?.at||null
  const age=at?nowMs-+new Date(at):null
  const future=age!==null&&age<-30e3
  const stale=!at||future||age>staleMs
  return {...target,key,at,age,state:heartbeat?.state||'missing',detail:heartbeat?.detail||'',future,stale}
 })
 for(const target of targets)target.alertable=target.stale||target.state==='blocked'
 return {generatedAt:now.toISOString(),marketHours:withinMarketHours(now,timeZone),staleMs,targets}
}
export function createWatchdog({file,post,operator,now=()=>new Date(),staleMs=staleAfterMs}){
 const alerted=new Map()
 const missingSince=new Map()
 let ticking=false
 async function tick(){
  if(ticking)return {status:null,posted:[],skipped:true}
  ticking=true
  try{
   const current=now()
   const status=watchdogStatus({heartbeats:readLoopHeartbeats(file),now:current,staleMs})
   const posted=[]
   for(const target of status.targets){
    if(!target.alertable){
     alerted.delete(target.key)
     missingSince.delete(target.key)
     continue
    }
    if(target.age===null){
     if(!missingSince.has(target.key))missingSince.set(target.key,+current)
     if(+current-missingSince.get(target.key)<staleMs)continue
    }else missingSince.delete(target.key)
    if(!status.marketHours||alerted.has(target.key))continue
    const age=target.state==='blocked'?'reported blocked':target.age===null?'no heartbeat recorded':target.future?'heartbeat timestamp is in the future':`stale ${Math.floor(target.age/60000)}m ${Math.floor((target.age%60000)/1000)}s`
    const detail=target.detail?` · ${slackEscape(target.detail.slice(0,120))}`:''
    await post(undefined,`PAGE ${operator?`<@${operator}> `:''}· ${target.label}: ${age}${detail}`)
    alerted.set(target.key,status.generatedAt)
    posted.push(target.key)
   }
   return {status,posted,skipped:false}
  }finally{ticking=false}
 }
 return {tick,alerted}
}
