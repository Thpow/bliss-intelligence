const DAY=86400000
const MAX_RESEARCH_RENDER_POINTS=4000
const money=value=>Math.round((Number(value)||0)*100)/100

function timeMs(value){
 const numeric=Number(value)||0
 return numeric<1e12?numeric*1000:numeric
}

export function nebulaReport({orders=[],cashflows=[],research=[],now=new Date()}={}){
 const points=orders.map((order,index)=>{
  const at=timeMs(order.timestamp??order.createdAt??order.placedAt)
  const price=Number(order.price_cents??order.priceCents??order.price??0)/(order.price_cents!=null||order.priceCents!=null?100:1)
  const count=Number(order.count??order.quantity??1)||1
  const side=String(order.side||'yes').toLowerCase()
  return {id:order.trade_id||order.id||`order-${index}`,ticker:order.ticker||order.symbol||'unknown',side,at,price,count,fee:Number(order.fee_cents??0)/100,notionalUsd:money(price*count),index}
 }).filter(point=>point.at).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id))
 const researchPoints=(research||[]).map((row,index)=>{
  const at=Date.parse(row.at)
  const yesPrice=Number(row.yesPrice)
  const fair=Number(row.fairProbability)
  if(!Number.isFinite(at)||!Number.isFinite(yesPrice)||!Number.isFinite(fair))return null
  const edge=fair-yesPrice
  return {id:`research-${row.ticker||'unknown'}-${row.at}`,ticker:row.ticker||'unknown',side:edge>=0?'yes':'no',at,price:yesPrice,count:1,fee:0,notionalUsd:money(yesPrice),index,kind:'research',symbol:row.symbol||'',fairProbability:fair,edge,settledYes:row.settledYes===true,secondsToClose:Number(row.secondsToClose)||null,model:row.model||''}
 }).filter(Boolean).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id))
 const researchTotal=researchPoints.length
 const renderedResearch=researchTotal>MAX_RESEARCH_RENDER_POINTS
  ?Array.from({length:MAX_RESEARCH_RENDER_POINTS},(_,index)=>researchPoints[Math.floor(index*(researchTotal-1)/(MAX_RESEARCH_RENDER_POINTS-1))])
  :researchPoints
 const flowByDay=new Map()
 for(const flow of cashflows.filter(flow=>flow.kind==='pnl')){
  const day=new Date(flow.occurred_at||flow.occurredAt||0).toISOString().slice(0,10)
  if(day==='1970-01-01')continue
  flowByDay.set(day,(flowByDay.get(day)||0)+Number(flow.amount||0))
 }
 const dayNames=new Set([...points.map(point=>new Date(point.at).toISOString().slice(0,10)),...flowByDay.keys()])
 const days=[...dayNames].sort().map(day=>({day,pointCount:points.filter(point=>new Date(point.at).toISOString().slice(0,10)===day).length,pnlUsd:money(flowByDay.get(day)||0)}))
 return {generatedAt:now.toISOString(),points,researchPoints:renderedResearch,days,summary:{pointCount:points.length,researchCount:researchTotal,researchRenderedCount:renderedResearch.length,positiveResearchEdgeCount:researchPoints.filter(point=>point.edge>=0).length,dayCount:days.length,grossNotionalUsd:money(points.reduce((sum,point)=>sum+point.notionalUsd,0)),realizedPnlUsd:money(cashflows.filter(flow=>flow.kind==='pnl').reduce((sum,flow)=>sum+Number(flow.amount||0),0))}}
}

export function recorderCaptureGate(acceptance={}){
 const window=acceptance&&typeof acceptance.acceptanceWindow==='object'?acceptance.acceptanceWindow:{}
 const gapParts=[window.heartbeatGapCount,window.bookGapCount,window.spotGapCount].map(Number).filter(Number.isFinite)
 const storage=acceptance&&typeof acceptance.storage==='object'?acceptance.storage:{}
 const settlements=acceptance&&typeof acceptance.settlementCoverage==='object'?acceptance.settlementCoverage:{}
 return {
  status:acceptance?.status||'unobserved',
  accepted:acceptance?.accepted===true,
  continuousSeconds:Number.isFinite(Number(acceptance?.continuousCapture?.seconds))?Number(acceptance.continuousCapture.seconds):null,
  requiredSeconds:30*24*60*60,
  errorCount:Number.isFinite(Number(window.errorCount))?Number(window.errorCount):null,
  captureCriticalErrorCount:Number.isFinite(Number(window.captureCriticalErrorCount))?Number(window.captureCriticalErrorCount):(Number.isFinite(Number(window.errorCount))?Number(window.errorCount):null),
  maintenanceErrorCount:Number.isFinite(Number(window.maintenanceErrorCount))?Number(window.maintenanceErrorCount):null,
  missingSettlementCount:Number.isFinite(Number(settlements.missingSettlementCount))?Number(settlements.missingSettlementCount):null,
  missingSettlementWindowCount:Number.isFinite(Number(settlements.missingSettlementCountInAcceptanceWindow))?Number(settlements.missingSettlementCountInAcceptanceWindow):null,
  pendingSettlementCount:Number.isFinite(Number(settlements.pendingSettlementCount))?Number(settlements.pendingSettlementCount):null,
  settledCount:Number.isFinite(Number(settlements.settledCount))?Number(settlements.settledCount):null,
  marketsTracked:Number.isFinite(Number(settlements.marketsTracked))?Number(settlements.marketsTracked):null,
  latestFinalMinuteSpotSamples:Number.isFinite(Number(settlements.finalMinutePublicSpotCapture?.recent20SettledMarkets?.latestSettledMarketSpotSamples))?Number(settlements.finalMinutePublicSpotCapture.recent20SettledMarkets.latestSettledMarketSpotSamples):null,
  recentFinalMinuteSpotSamplesMedian:Number.isFinite(Number(settlements.finalMinutePublicSpotCapture?.recent20SettledMarkets?.spotSamplesMedian))?Number(settlements.finalMinutePublicSpotCapture.recent20SettledMarkets.spotSamplesMedian):null,
  coverageGapCount:gapParts.length?gapParts.reduce((sum,count)=>sum+count,0):null,
  latestCaptureAgeSeconds:Number.isFinite(Number(acceptance?.latestCapture?.ageSeconds))?Number(acceptance.latestCapture.ageSeconds):null,
  projectedBytesPerMonth:Number.isFinite(Number(storage.projectedBytesPerMonth))?Number(storage.projectedBytesPerMonth):null,
  budgetBytesPerMonth:Number.isFinite(Number(storage.budgetBytesPerMonth))?Number(storage.budgetBytesPerMonth):null
 }
}

export function torusSurfacePoint(phaseTurns,minor,{width,height,rotation=0}={}){
 const phase=(phaseTurns+rotation)*Math.PI*2
 const cx=width/2,cy=height/2,R=Math.min(width,height)*.305,r=Math.min(width,height)*.128
 const x0=(R+r*Math.cos(minor))*Math.cos(phase)
 const y0=(R+r*Math.cos(minor))*Math.sin(phase)
 const z=r*Math.sin(minor)
 const scale=Math.min(width,height)*.7/(Math.min(width,height)*.7+z+R*.18)
 return {x:cx+x0*scale,y:cy+(y0*.58+z*.72)*scale,z,scale,phase,minorRadius:r}
}

export function torusPoint(point,{width,height,rotation=0}={}){
 const minor=(point.side==='yes'?1:-1)*Math.PI/2+point.index*.173
 return torusSurfacePoint((point.at%900000)/900000,minor,{width,height,rotation})
}

export function spiralPoint(point,{width,height,dayIndex=0,dayCount=1}={}){
 const dayStart=Math.floor(point.at/DAY)*DAY
 const fraction=(point.at-dayStart)/DAY
 const angle=-Math.PI/2+fraction*Math.PI*2
 const base=Math.min(width,height)*.17
 const size=Math.min(width,height)
 const baseSpacing=size*.052
 const spacing=Math.min(baseSpacing,(size*.44-base)/(Math.max(1,dayCount-1)+.72))
 const radius=base+dayIndex*spacing+fraction*spacing*.72
 return {x:width/2+Math.cos(angle)*radius,y:height/2+Math.sin(angle)*radius,angle,radius}
}

export function projectMany(points,projector,options){
 return points.map(point=>projector(point,options))
}
