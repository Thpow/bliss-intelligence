import {existsSync,readFileSync,mkdirSync,writeFileSync,renameSync} from 'node:fs'
import {dirname} from 'node:path'
import {rows} from '../ledger/index.mjs'

export const stations=['listener','grader','filter','sizer','executor','exit-manager']
export const stationLabels={listener:'LISTENER',grader:'GRADER',filter:'FILTER',sizer:'SIZER',executor:'EXECUTOR','exit-manager':'EXIT MGR'}
export const desks={PC3:'Options desk',PC4:'Kalshi maker'}
const activeMs=10e3,blockedMs=5*60e3

function iso(value){
 const time=new Date(value)
 if(Number.isNaN(time))throw Error('heartbeat at must be a date')
 return time.toISOString()
}
export function readHeartbeats(file){
 if(!existsSync(file))return {desks:{}}
 const parsed=JSON.parse(readFileSync(file,'utf8'))
 return parsed&&typeof parsed==='object'&&parsed.desks?parsed:{desks:{}}
}
export function writeHeartbeats(file,data){
 mkdirSync(dirname(file),{recursive:true})
 writeFileSync(file+'.tmp',JSON.stringify(data,null,2))
 renameSync(file+'.tmp',file)
}
export function recordHeartbeat(file,{desk,station,detail='',state='active',at}){
 if(!desks[desk])throw Error('unknown desk')
 if(!stations.includes(station))throw Error('unknown station')
 if(!['active','idle','blocked'].includes(state))throw Error('unknown station state')
 const data=readHeartbeats(file)
 data.desks[desk]??={stations:{}}
 data.desks[desk].stations[station]={at:iso(at||new Date()),state,detail:String(detail).slice(0,240)}
 writeHeartbeats(file,data)
 return data.desks[desk].stations[station]
}
function newestLedgerActivity(db,desk){
 if(!db)return null
 try{
  const times=[]
  for(const table of ['orders','fills','cashflows']){
   for(const row of rows(db,table).filter(row=>row.center_id===desk)){
    times.push(row.updated_at||row.filled_at||row.occurred_at||row.placed_at)
   }
  }
  const newest=times.filter(Boolean).sort().at(-1)
  return newest?new Date(newest).toISOString():null
 }catch{return null}
}
export function stationState({heartbeat,ledgerActivity,now=new Date()}){
 const nowMs=+now
 if(heartbeat?.at){
  const age=nowMs-+new Date(heartbeat.at)
  if(age<-30e3)return {state:'idle',age,detail:'heartbeat timestamp is in the future; not live runtime evidence',at:heartbeat.at}
  if(age<=activeMs)return {state:heartbeat.state==='blocked'?'blocked':heartbeat.state==='idle'?'idle':'active',age,detail:heartbeat.detail||'live heartbeat',at:heartbeat.at}
  if(heartbeat.state==='blocked'||age>blockedMs)return {state:'blocked',age,detail:heartbeat.detail||`heartbeat stale ${Math.round(age/1000)}s`,at:heartbeat.at}
  return {state:'idle',age,detail:heartbeat.detail||`heartbeat idle ${Math.round(age/1000)}s`,at:heartbeat.at}
 }
 if(ledgerActivity){
  const age=nowMs-+new Date(ledgerActivity)
  if(age<-30e3)return {state:'idle',age,detail:'latest ledger activity is dated in the future; not live runtime evidence',at:ledgerActivity}
  if(age<=activeMs)return {state:'active',age,detail:'ledger activity within 10s',at:ledgerActivity}
  return {state:'idle',age,detail:'no live heartbeat; latest ledger activity is older than 10s',at:ledgerActivity}
 }
 return {state:'idle',age:null,detail:'no heartbeat or ledger activity yet',at:null}
}
export function pipelineStatus({heartbeats={desks:{}},db=null,now=new Date()}={}){
 const result={generatedAt:now.toISOString(),desks:{}}
 for(const desk of Object.keys(desks)){
  const ledgerActivity=newestLedgerActivity(db,desk)
  result.desks[desk]={label:desks[desk],stations:{}}
  for(const station of stations){
   const heartbeat=heartbeats.desks?.[desk]?.stations?.[station]
   result.desks[desk].stations[station]={label:stationLabels[station],...stationState({heartbeat,ledgerActivity:['listener','executor','exit-manager'].includes(station)?ledgerActivity:null,now})}
  }
 }
 return result
}
