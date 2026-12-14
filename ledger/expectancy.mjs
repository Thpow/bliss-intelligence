import {createHash} from 'node:crypto'
import {requestApproval} from '../approvals.mjs'

function money(value){return Math.round((Number(value)||0)*100)/100}
function round(value,places=4){return Number((Number(value)||0).toFixed(places))}

function seedFor(key){
 return createHash('sha256').update(key).digest().readUInt32LE(0)
}

function mulberry32(seed){
 return function(){
  seed|=0;seed=seed+0x6D2B79F5|0
  let t=Math.imul(seed^seed>>>15,1|seed)
  t=t+Math.imul(t^t>>>7,61|t)^t
  return ((t^t>>>14)>>>0)/4294967296
 }
}

export function bootstrapMeanCi(values,{iterations=2000,confidence=.9,key='expectancy'}={}){
 if(!values.length)return {low:0,high:0,mean:0,iterations:0,confidence}
 const random=mulberry32(seedFor(key))
 const means=[]
 for(let index=0;index<iterations;index++){
  let sum=0
  for(let draw=0;draw<values.length;draw++)sum+=values[Math.floor(random()*values.length)]
  means.push(sum/values.length)
 }
 means.sort((a,b)=>a-b)
 const tail=(1-confidence)/2
 const pick=quantile=>means[Math.min(means.length-1,Math.max(0,Math.floor(quantile*means.length)))]
 return {low:round(pick(tail)),high:round(pick(1-tail)),mean:round(values.reduce((sum,value)=>sum+value,0)/values.length),iterations,confidence}
}

export function expectancyVerdicts(trips,{minTrades=5,confidence=.9,iterations=2000}={}){
 const groups=new Map()
 for(const trip of trips){
  const key=`${trip.centerId||'PC3'}|${trip.strategy||'unknown'}`
  if(!groups.has(key))groups.set(key,{centerId:trip.centerId||'PC3',strategy:trip.strategy||'unknown',trips:[]})
  groups.get(key).trips.push(trip)
 }
 const verdicts=[...groups.values()].map(group=>{
  const rs=group.trips.map(trip=>Number(trip.r)||0)
  const ci=bootstrapMeanCi(rs,{iterations,confidence,key:`${group.centerId}|${group.strategy}`})
  const excludesZero=ci.low>0||ci.high<0
  const promotionRecommended=group.trips.length>=minTrades&&ci.low>0
  const verdict=group.trips.length<minTrades?'insufficient-sample':ci.low>0?'promotable-edge':ci.high<0?'negative-expectancy':'inconclusive'
  return {
   centerId:group.centerId,
   strategy:group.strategy,
   tradeCount:group.trips.length,
   wins:group.trips.filter(trip=>trip.outcome==='win').length,
   losses:group.trips.filter(trip=>trip.outcome==='loss').length,
   netPnlUsd:money(group.trips.reduce((sum,trip)=>sum+trip.netPnlUsd,0)),
   meanR:ci.mean,
   ci90R:[ci.low,ci.high],
   excludesZero,
   verdict,
   promotionRecommended,
   promotionRule:`promote only when tradeCount>=${minTrades} and the ${Math.round(confidence*100)}% bootstrap CI for mean R is entirely above zero; never auto-apply`,
   theoryIds:[...new Set(group.trips.map(trip=>trip.theoryId))].sort(),
   bootstrap:{iterations,confidence,method:'deterministic percentile bootstrap over per-round-trip R'}
  }
 }).sort((a,b)=>a.centerId.localeCompare(b.centerId)||a.strategy.localeCompare(b.strategy))
 return {generatedAt:new Date().toISOString(),minTrades,verdicts}
}

export function expectancyApprovalPayload(verdict){
 return {
  kind:'clamp-change',
  actionRef:`expectancy:${verdict.centerId}:${verdict.strategy}`,
  title:`Review promotion: ${verdict.centerId} ${verdict.strategy}`,
  detail:`${verdict.centerId} ${verdict.strategy}: mean R ${verdict.meanR}, 90% CI [${verdict.ci90R.join(', ')}] over ${verdict.tradeCount} round trips. Recommendation only; no clamp or autonomy change is auto-applied.`,
  payload:{
   reason:'positive expectancy bootstrap CI excludes zero',
   centerId:verdict.centerId,
   strategy:verdict.strategy,
   tradeCount:verdict.tradeCount,
   meanR:verdict.meanR,
   ci90R:verdict.ci90R,
   netPnlUsd:verdict.netPnlUsd,
   promotionRule:verdict.promotionRule,
   autoApply:false
  }
 }
}

export function fileExpectancyRecommendations(approvalFile,corpusDir,report,options={}){
 const requests=[]
 for(const verdict of report.verdicts.filter(item=>item.promotionRecommended)){
  requests.push(requestApproval(approvalFile,corpusDir,expectancyApprovalPayload(verdict),options))
 }
 return requests
}
