import {existsSync,readFileSync} from 'node:fs'
import {rows} from './index.mjs'

export const defaultBudgets={
 PC3:{
  label:'Options desk',
  live:{perTrade:200,daily:450},
  paper:{perTrade:200,daily:450}
 },
 PC4:{
  label:'Kalshi maker',
  live:{perTrade:2,daily:25},
  paper:{perTrade:25,daily:100}
 }
}
const activeStatuses=new Set(['staged','queued','unconfirmed','confirmed','partially_filled','filled'])
const inactiveStatuses=new Set(['cancelled','failed'])

export function loadBudgets(file='runtime/budgets.json'){
 if(!existsSync(file))return defaultBudgets
 const custom=JSON.parse(readFileSync(file,'utf8'))
 const merged=structuredClone(defaultBudgets)
 for(const [center,modes] of Object.entries(custom.centers||custom)) {
  merged[center]={label:modes.label||merged[center]?.label||center,...merged[center],...modes}
 }
 return merged
}
export function orderCost(order){
 const raw=JSON.parse(order.raw_json||'{}')
 if(Number.isFinite(Number(raw.estimatedPremiumUsd)))return round(Number(raw.estimatedPremiumUsd))
 if(Number.isFinite(Number(raw.premium)))return round(Number(raw.premium))
 if(Number.isFinite(Number(raw.price_cents)))return round(Number(raw.price_cents)/100*Number(order.quantity))
 if(Number.isFinite(Number(order.limit_price))){
  const multiplier=order.broker==='robinhood'||/option|call|put/i.test(order.symbol)?100:1
  return round(Number(order.limit_price)*Number(order.quantity)*multiplier)
 }
 return 0
}
function round(n){return Math.round(n*100)/100}
function dayKey(at){return new Date(at).toISOString().slice(0,10)}
function isFilterRejection(order){
 return order.status==='rejected'
}
function summarizeMode(orders,cap,now){
 if(!now){const latest=orders.map(order=>order.updated_at||order.placed_at).filter(Boolean).sort().at(-1);now=latest?new Date(latest):new Date()}
 const today=dayKey(now)
 const todays=orders.filter(order=>dayKey(order.placed_at||order.updated_at)===today)
 const counting=todays.filter(order=>activeStatuses.has(order.status)&&order.side==='buy').sort((a,b)=>String(a.placed_at).localeCompare(String(b.placed_at)))
 let used=0
 const trades=counting.map(order=>{
  const cost=orderCost(order)
  const before=used
  used=round(used+cost)
  return {id:order.id,symbol:order.symbol,status:order.status,mode:order.mode,cost,before,after:used,placedAt:order.placed_at,overPerTrade:cost>cap.perTrade,wouldExceedDaily:used>cap.daily&&before<cap.daily}
 })
 const couldntAfford=trades.filter(order=>order.overPerTrade||order.wouldExceedDaily)
 const skipped=orders.filter(isFilterRejection).map(order=>({id:order.id,symbol:order.symbol,status:order.status,cost:orderCost(order),mode:order.mode,placedAt:order.placed_at,reason:JSON.parse(order.raw_json||'{}').reason||'filter rejection'}))
 return {cap:{...cap},used:round(used),remaining:round(Math.max(0,cap.daily-used)),trades,couldntAfford,skipped,skippedCount:skipped.length,filterRejectionCount:skipped.length,date:today}
}
export function budgetStatus(db,{budgets=defaultBudgets,now}={}){
 const all=rows(db,'orders')
 const centers={}
 for(const [center,modes] of Object.entries(budgets)){
  centers[center]={label:modes.label||center,modes:{}}
  for(const mode of ['paper','live']){
   const cap=modes[mode]
   if(!cap)continue
   centers[center].modes[mode]=summarizeMode(all.filter(order=>order.center_id===center&&order.mode===mode),cap,now)
  }
 }
 return {generatedAt:new Date().toISOString(),centers}
}
