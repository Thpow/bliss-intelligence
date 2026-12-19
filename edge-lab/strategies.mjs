
export const EDGE_STRESS_SCENARIOS=[
 {id:'double-cost',description:'transaction costs double (Kalshi: twice the standard quadratic maker coefficient)',options:{costMultiplier:2,makerFeeCoefficient:.035}},
 {id:'adverse-fill',description:'asset-specific adverse fills: 2 probability points Kalshi, 20bp spread cost options, 5bp SPY',options:{kalshiAdverseMove:.02,spreadAdverseMove:.002,priceAdverseMove:.0005}},
 {id:'sparse-liquidity',description:'only every second observation is available',rowStride:2,options:{}},
 {id:'submission-latency',description:'conservative maker fill evidence must occur inside the five-second resting-order lifetime after a five-second submission delay',options:{fillLatencySeconds:5}},
 {id:'maker-fee',description:'standard quadratic maker fee is charged even though the current KXBTC15M plain-quadratic schedule charges resting makers nothing',options:{makerFeeCoefficient:.0175}}
]

export const DEFAULT_EVIDENCE_GATE=Object.freeze({minOutOfSampleTrades:30,minOutOfSampleDays:10})
const USD_MODEL_UNIT=Object.freeze({net:'USD-model',expectancy:'USD-model/trade',drawdown:'USD-model'})
const FRACTIONAL_RETURN_UNIT=Object.freeze({net:'fractional-return',expectancy:'fractional-return/trade',drawdown:'fractional-return'})

function num(value){
 if(value===null||value===undefined||value==='')return null
 const n=Number(value)
 return Number.isFinite(n)?n:null
}

function price01(value){
 const n=num(value)
 if(n===null)return null
 return n>1?n/100:n
}

export function walkForwardSplit(rows,{trainFraction=.7,timeField='at'}={}){
 if(!Array.isArray(rows)||rows.length<2)throw Error('walk-forward evaluation requires at least two rows')
 const fraction=Math.min(.95,Math.max(.05,Number(trainFraction)||.7))
 const sorted=rows.map((row,index)=>({row,index})).sort((a,b)=>{
  const ta=Date.parse(a.row?.[timeField])
  const tb=Date.parse(b.row?.[timeField])
  if(Number.isFinite(ta)&&Number.isFinite(tb)&&ta!==tb)return ta-tb
  return a.index-b.index
 }).map(item=>item.row)
 const cut=Math.min(sorted.length-1,Math.max(1,Math.floor(sorted.length*fraction)))
 return {train:sorted.slice(0,cut),outOfSample:sorted.slice(cut)}
}

export function summarizeTrades(trades){
 const values=(trades||[]).map(trade=>num(typeof trade==='object'?trade.pnl:trade)).filter(value=>value!==null)
 const wins=values.filter(value=>value>0)
 const losses=values.filter(value=>value<0)
 const netPnl=values.reduce((sum,value)=>sum+value,0)
 let equity=0,peak=0,maxDrawdown=0
 for(const value of values){
  equity+=value
  peak=Math.max(peak,equity)
  maxDrawdown=Math.max(maxDrawdown,peak-equity)
 }
 const grossWin=wins.reduce((sum,value)=>sum+value,0)
 const grossLoss=Math.abs(losses.reduce((sum,value)=>sum+value,0))
 return {
  trades:values.length,
  netPnl,
  expectancy:values.length?netPnl/values.length:0,
  winRate:values.length?wins.length/values.length:0,
  profitFactor:grossLoss?grossWin/grossLoss:null,
  maxDrawdown
 }
}

export function validateMetrics(metrics){
 const required=['trades','netPnl','expectancy','winRate','maxDrawdown']
 for(const key of required){
  if(metrics?.[key]===undefined||metrics[key]===null||!Number.isFinite(Number(metrics[key])))throw Error(`invalid metrics field ${key}`)
 }
 if(!Number.isInteger(metrics.trades)||metrics.trades<0)throw Error('metrics trades must be a nonnegative integer')
 if(metrics.winRate<0||metrics.winRate>1)throw Error('metrics winRate must be between zero and one')
 if(metrics.maxDrawdown<0)throw Error('metrics maxDrawdown must be nonnegative')
 if(metrics.profitFactor!==null&&(!Number.isFinite(Number(metrics.profitFactor))||Number(metrics.profitFactor)<0))throw Error('metrics profitFactor must be null or a nonnegative finite number')
 if(metrics.diagnostics!==undefined){
  if(!metrics.diagnostics||typeof metrics.diagnostics!=='object'||Array.isArray(metrics.diagnostics))throw Error('metrics diagnostics must be an object')
  for(const [key,value] of Object.entries(metrics.diagnostics))if(!Number.isFinite(Number(value)))throw Error(`invalid diagnostics field ${key}`)
 }
 return {...metrics,trades:metrics.trades,netPnl:Number(metrics.netPnl),expectancy:Number(metrics.expectancy),winRate:Number(metrics.winRate),maxDrawdown:Number(metrics.maxDrawdown),profitFactor:metrics.profitFactor===null?null:Number(metrics.profitFactor)}
}

function tStat(values){
 const count=(values||[]).filter(value=>Number.isFinite(value))
 if(count.length<2)return null
 const avg=count.reduce((sum,value)=>sum+value,0)/count.length
 const variance=count.reduce((sum,value)=>sum+(value-avg)**2,0)/(count.length-1)
 const deviation=Math.sqrt(variance)
 return deviation>0?avg/(deviation/Math.sqrt(count.length)):null
}

function clusteredTradeDiagnostics(trades){
 const rows=(trades||[]).filter(trade=>Number.isFinite(Number(trade?.pnl)))
 const byDay=new Map()
 for(const row of rows){
  const time=Date.parse(row?.at)
  const day=Number.isFinite(time)?new Date(time).toISOString().slice(0,10):'unknown'
  if(!byDay.has(day))byDay.set(day,[])
  byDay.get(day).push(row)
 }
 const dayGroups=[...byDay.values()]
 const dayNets=dayGroups.map(group=>group.reduce((sum,row)=>sum+row.pnl,0))
 const diagnostics={
  expectancyTStat:tStat(rows.map(row=>row.pnl)),
  utcDayExpectancyTStat:tStat(dayGroups.map(group=>group.reduce((sum,row)=>sum+row.pnl,0)/group.length)),
  utcDays:dayNets.length,
  positiveUtcDays:dayNets.filter(net=>net>1e-9).length,
  negativeUtcDays:dayNets.filter(net=>net<-1e-9).length,
  flatUtcDays:dayNets.filter(net=>Math.abs(net)<=1e-9).length,
  worstUtcDayNet:dayNets.length?Math.min(...dayNets):0,
  bestUtcDayNet:dayNets.length?Math.max(...dayNets):0
 }
 return Object.fromEntries(Object.entries(diagnostics).filter(([,value])=>Number.isFinite(value)))
}

function percentile(values,ratio){
 const ordered=(values||[]).filter(value=>Number.isFinite(value)).sort((a,b)=>a-b)
 if(!ordered.length)return null
 const index=Math.min(ordered.length-1,Math.max(0,(ordered.length-1)*ratio))
 const lower=Math.floor(index),upper=Math.ceil(index)
 return ordered[lower]+(ordered[upper]-ordered[lower])*(index-lower)
}

function kalshiDiagnostics(diagnosticRows,uniqueKeyPrefix='row'){
 const mean=(rows,key)=>rows.length?rows.reduce((sum,row)=>sum+row[key],0)/rows.length:0
 const uniqueMarkets=new Map()
 for(const row of diagnosticRows){
  const key=`${row.side}:${row.ticker||uniqueKeyPrefix}`
  if(!uniqueMarkets.has(key))uniqueMarkets.set(key,row)
 }
 const uniqueRows=[...uniqueMarkets.values()]
 const uniqueWinRate=uniqueRows.length?uniqueRows.reduce((sum,row)=>sum+row.win,0)/uniqueRows.length:0
 const uniqueModelMean=mean(uniqueRows,'modelProbability')
 const realizedWinRate=diagnosticRows.length?diagnosticRows.reduce((sum,row)=>sum+row.win,0)/diagnosticRows.length:0
 const base={
  modelProbabilityMean:mean(diagnosticRows,'modelProbability'),
  marketPriceMean:mean(diagnosticRows,'marketPrice'),
  quotedEdgeMean:mean(diagnosticRows,'quotedEdge'),
  realizedWinRate,
  calibrationGap:mean(diagnosticRows,'modelProbability')-realizedWinRate,
  uniqueMarkets:uniqueRows.length,
  uniqueMarketWinRate:uniqueWinRate,
  uniqueMarketCalibrationGap:uniqueModelMean-uniqueWinRate
 }
 for(const side of ['yes','no']){
  const rows=diagnosticRows.filter(row=>row.side===side)
  const wins=rows.length?rows.reduce((sum,row)=>sum+row.win,0)/rows.length:0
  base[`${side}Trades`]=rows.length
  base[`${side}NetPnl`]=rows.reduce((sum,row)=>sum+row.pnl,0)
  base[`${side}WinRate`]=wins
  base[`${side}CalibrationGap`]=rows.length?mean(rows,'modelProbability')-wins:0
 }
 base.expectancyTStat=tStat(diagnosticRows.map(row=>row.pnl))
 const byDay=new Map()
 for(const row of diagnosticRows){
  const time=Date.parse(row?.at)
  const day=Number.isFinite(time)?new Date(time).toISOString().slice(0,10):'unknown'
  if(!byDay.has(day))byDay.set(day,[])
  byDay.get(day).push(row)
 }
 const dayNets=[...byDay.values()].map(rows=>rows.reduce((sum,row)=>sum+row.pnl,0))
 base.utcDayExpectancyTStat=tStat([...byDay.values()].map(rows=>rows.reduce((sum,row)=>sum+row.pnl,0)/rows.length))
 base.utcDays=dayNets.length
 base.positiveUtcDays=dayNets.filter(net=>net>1e-9).length
 base.negativeUtcDays=dayNets.filter(net=>net<-1e-9).length
 base.flatUtcDays=dayNets.filter(net=>Math.abs(net)<=1e-9).length
 base.worstUtcDayNet=dayNets.length?Math.min(...dayNets):0
 base.bestUtcDayNet=dayNets.length?Math.max(...dayNets):0
 const volatilityValues=diagnosticRows.map(row=>row.volatilityPerSecond).filter(value=>Number.isFinite(value))
 const volatilityMedian=percentile(volatilityValues,.5)
 const volatilityLowRows=volatilityMedian===null?[]:diagnosticRows.filter(row=>Number.isFinite(row.volatilityPerSecond)&&row.volatilityPerSecond<=volatilityMedian)
 const volatilityHighRows=volatilityMedian===null?[]:diagnosticRows.filter(row=>Number.isFinite(row.volatilityPerSecond)&&row.volatilityPerSecond>volatilityMedian)
 const regime=(rows)=>{
  const net=rows.reduce((sum,row)=>sum+row.pnl,0)
  return {trades:rows.length,net,wins:rows.length?rows.reduce((sum,row)=>sum+row.win,0)/rows.length:0}
 }
 const lowVolatility=regime(volatilityLowRows),highVolatility=regime(volatilityHighRows)
 base.volatilityMeasuredTrades=volatilityValues.length
 base.volatilityMedianPerSecond=volatilityMedian??0
 base.lowVolatilityTrades=lowVolatility.trades
 base.lowVolatilityNetPnl=lowVolatility.net
 base.lowVolatilityWinRate=lowVolatility.wins
 base.highVolatilityTrades=highVolatility.trades
 base.highVolatilityNetPnl=highVolatility.net
 base.highVolatilityWinRate=highVolatility.wins
 base.volatilityRegimeNetGap=lowVolatility.net-highVolatility.net
 const depthValues=diagnosticRows.map(row=>row.visibleDepthContracts).filter(value=>Number.isFinite(value))
 base.depthMeasuredTrades=depthValues.length
 base.depthBelowModeledContracts=diagnosticRows.filter(row=>Number.isFinite(row.visibleDepthContracts)&&Number.isFinite(row.modeledContracts)&&row.visibleDepthContracts<row.modeledContracts).length
 base.depthMinContracts=depthValues.length?Math.min(...depthValues):0
 base.depthP10Contracts=percentile(depthValues,.1)
 base.depthMedianContracts=percentile(depthValues,.5)
 base.depthMeanContracts=depthValues.length?depthValues.reduce((sum,value)=>sum+value,0)/depthValues.length:0
 const coverageRows=diagnosticRows.filter(row=>Number.isFinite(row.tapeCoverageUpper))
 base.tapeCoverageMeasuredTrades=coverageRows.length
 base.tapeCoverageLowerMedian=percentile(coverageRows.map(row=>row.tapeCoverageLower),.5)
 base.tapeCoverageUpperMedian=percentile(coverageRows.map(row=>row.tapeCoverageUpper),.5)
 base.tapeCoverageUpperGte1Trades=coverageRows.filter(row=>row.tapeCoverageUpper>=1).length
 const orderedCoverage=coverageRows.slice().sort((a,b)=>a.tapeCoverageUpper-b.tapeCoverageUpper)
 const coverageTerciles=[0,1,2].map(index=>{
  const start=Math.floor(index*orderedCoverage.length/3)
  const end=Math.floor((index+1)*orderedCoverage.length/3)
  return orderedCoverage.slice(start,end)
 })
 for(const [index,label] of [[0,'Low'],[1,'Middle'],[2,'High']]){
  const rows=coverageTerciles[index]
  base[`tapeCoverage${label}Trades`]=rows.length
  base[`tapeCoverage${label}NetPnl`]=rows.reduce((sum,row)=>sum+row.pnl,0)
  base[`tapeCoverage${label}WinRate`]=rows.length?rows.reduce((sum,row)=>sum+row.win,0)/rows.length:0
 }
 for(const horizon of [30,60,120]){
  const label=`postEntry${horizon}`
  const deltas=[]
  let adverse=0
  for(const row of diagnosticRows){
   const mark=row.entryMarks?.[`plus${horizon}`]
   const bidCents=num(mark?.bidCents)
   const entryCents=num(row.marketPrice)
   if(!Number.isFinite(bidCents)||!Number.isFinite(entryCents))continue
   const delta=bidCents-entryCents*100
   deltas.push(delta)
   if(delta<0)adverse++
  }
  base[`${label}MeasuredTrades`]=deltas.length
  base[`${label}MeanDeltaCents`]=deltas.length?deltas.reduce((sum,value)=>sum+value,0)/deltas.length:null
  base[`${label}MedianDeltaCents`]=percentile(deltas,.5)
  base[`${label}AdverseRatio`]=deltas.length?adverse/deltas.length:null
 }
 const latencyRows=diagnosticRows.filter(row=>row.postLatencyLiquidity&&typeof row.postLatencyLiquidity==='object')
 base.postLatencyEvidenceTrades=latencyRows.length
 base.postLatencyMissingTrades=diagnosticRows.length-latencyRows.length
 const latencyObserved=latencyRows.filter(row=>Number.isFinite(num(row.postLatencyLiquidity.observedAfterSeconds)))
 base.postLatencyMeasuredTrades=latencyObserved.filter(row=>num(row.postLatencyLiquidity.observedAfterSeconds)<=10).length
 base.postLatencyStaleTrades=latencyObserved.filter(row=>num(row.postLatencyLiquidity.observedAfterSeconds)>10).length
 for(const [state,label] of [['maintained-or-better','Maintained'],['worse','Worse'],['empty','Empty'],['unmeasured','Unmeasured']]){
  base[`postLatency${label}Trades`]=latencyRows.filter(row=>row.postLatencyLiquidity.state===state).length
 }
 const latencyWorseDeltas=latencyRows.map(row=>{
  const evidence=row.postLatencyLiquidity
  const reference=num(evidence.referenceBidCents)
  const best=num(evidence.bestBidCents)
  return evidence.state==='worse'&&reference!==null&&best!==null?reference-best:null
 }).filter(value=>value!==null)
 base.postLatencyWorseMeanAdverseCents=latencyWorseDeltas.length?latencyWorseDeltas.reduce((sum,value)=>sum+value,0)/latencyWorseDeltas.length:null
 base.postLatencyQuantityInsufficientTrades=latencyRows.filter(row=>{
  const quantity=num(row.postLatencyLiquidity.quantityAtOrAboveReference)
  return quantity!==null&&Number.isFinite(row.modeledContracts)&&quantity+1e-9<row.modeledContracts
 }).length

 const exposureEvents=[]
 for(const row of diagnosticRows){
  const start=Date.parse(row?.at)
  const seconds=num(row?.secondsToClose)
  if(!Number.isFinite(start)||!Number.isFinite(seconds)||!Number.isFinite(row?.capitalAtRisk))continue
  const end=start+Math.max(0,seconds)*1000
  exposureEvents.push({at:start,kind:'enter',capital:row.capitalAtRisk,symbol:row.symbol||'unknown'},{at:end,kind:'exit',capital:row.capitalAtRisk,symbol:row.symbol||'unknown'})
 }
 exposureEvents.sort((a,b)=>a.at-b.at||(a.kind==='exit'?-1:1)-(b.kind==='exit'?-1:1))
 let openPositions=0,openCapital=0
 const openCapitalBySymbol=new Map()
 const maxCapitalBySymbol=new Map()
 base.maxConcurrentPositions=0
 base.maxConcurrentCapitalAtRisk=0
 for(const event of exposureEvents){
  if(event.kind==='exit'){
   openPositions=Math.max(0,openPositions-1)
   openCapital=Math.max(0,openCapital-event.capital)
   openCapitalBySymbol.set(event.symbol,Math.max(0,(openCapitalBySymbol.get(event.symbol)||0)-event.capital))
  }else{
   openPositions++
   openCapital+=event.capital
   const symbolCapital=(openCapitalBySymbol.get(event.symbol)||0)+event.capital
   openCapitalBySymbol.set(event.symbol,symbolCapital)
   maxCapitalBySymbol.set(event.symbol,Math.max(maxCapitalBySymbol.get(event.symbol)||0,symbolCapital))
   base.maxConcurrentPositions=Math.max(base.maxConcurrentPositions,openPositions)
   base.maxConcurrentCapitalAtRisk=Math.max(base.maxConcurrentCapitalAtRisk,openCapital)
  }
 }
 for(const [symbol,capital] of maxCapitalBySymbol)base[`maxConcurrent${symbol.replace(/[^a-z0-9]/gi,'')}CapitalAtRisk`]=capital
 return base
}

function kalshiExecutionFeeDollars(config,price,stress){
 const configuredFixed=num(config.feePerContract)
 if(configuredFixed!==null)return configuredFixed*(Number(stress.costMultiplier)||1)*config.contracts
 const explicitStress=num(stress.makerFeeCoefficient)
 const configuredTaker=num(config.takerFeeCoefficient)
 const baseCoefficient=configuredTaker??num(config.makerFeeCoefficient)??0
 const coefficient=configuredTaker!==null?baseCoefficient*(Number(stress.costMultiplier)||1):(explicitStress??baseCoefficient)
 if(coefficient<=0)return 0
 const multiplier=configuredTaker!==null?1:(explicitStress===null?(Number(stress.costMultiplier)||1):1)
 const rawDollars=coefficient*config.contracts*price*(1-price)
 return Math.ceil(rawDollars*100)/100*multiplier
}

function kalshiEvaluation({decisions,config},rows,options={}){
 const stress=options.stress||{}
 const series=rows||[]
 const trades=[]
 const diagnosticRows=[]
 const fillEvidencePresent=series.some(row=>row?.yesFillEvidence||row?.noFillEvidence)
 const fillDiagnostics={fillEvidenceRows:0,fillEligibleTrades:0,fillTouchedOnly:0,fillNone:0,fillUnmeasured:0,fillLatencyExcluded:0,fillCapacityEvidenceInsufficient:0}
 for(const decision of decisions(series,options)){
  const row=series[decision.index]
  const outcomeText=typeof row?.outcome==='string'?row.outcome.toLowerCase():''
  const outcomeKnown=typeof row?.settledYes==='boolean'||['yes','no'].includes(outcomeText)
  if(!outcomeKnown)continue
  let selectedThroughEvent=null
  if(fillEvidencePresent){
   const fillState=decision.side==='no'?row?.noFillEvidence:row?.yesFillEvidence
   if(fillState)fillDiagnostics.fillEvidenceRows++
   const fillAt=Date.parse((decision.side==='no'?row?.noFillAt:row?.yesFillAt)||'')
   const decisionAt=Date.parse(row?.at||'')
   const latencySeconds=num(options?.stress?.fillLatencySeconds)||0
   const fillPrefix=decision.side==='no'?'noFill':'yesFill'
   const milestoneKey=`${fillPrefix}ThroughAfter5s`
   const hasLatencyMilestone=latencySeconds===5&&row&&typeof row==='object'&&Object.prototype.hasOwnProperty.call(row,milestoneKey)
   const throughEvents=Array.isArray(row?.[`${fillPrefix}ThroughEvents`])?row[`${fillPrefix}ThroughEvents`]:null
   const orderLifetimeSeconds=num(config.orderLifetimeSeconds)??5
   const activeWindowEnd=latencySeconds+orderLifetimeSeconds
   if(fillState==='through'&&hasLatencyMilestone){
    const milestone=row[milestoneKey]
    const eventAt=Date.parse(milestone?.at||'')
    const eventLatency=Number.isFinite(eventAt)&&Number.isFinite(decisionAt)?(eventAt-decisionAt)/1000:null
    selectedThroughEvent=milestone&&Number.isFinite(eventLatency)&&eventLatency>=latencySeconds&&eventLatency<=activeWindowEnd?milestone:null
   }else if(fillState==='through'&&throughEvents?.length){
    selectedThroughEvent=throughEvents.find(event=>{
     const eventAt=Date.parse(event?.at||'')
     if(!Number.isFinite(eventAt)||!Number.isFinite(decisionAt))return false
     const eventLatency=(eventAt-decisionAt)/1000
     return eventLatency>=latencySeconds&&eventLatency<=activeWindowEnd
    })||null
   }
   const firstFillLatency=Number.isFinite(fillAt)&&Number.isFinite(decisionAt)?(fillAt-decisionAt)/1000:null
   const firstFillOutsideWindow=fillState==='through'&&Number.isFinite(firstFillLatency)&&(firstFillLatency<latencySeconds||firstFillLatency>activeWindowEnd)
   const latencyExcluded=fillState==='through'&&(hasLatencyMilestone?!selectedThroughEvent:throughEvents?.length?!selectedThroughEvent:firstFillOutsideWindow)
   if(fillState==='through'&&!latencyExcluded)fillDiagnostics.fillEligibleTrades++
   else if(fillState==='through'&&latencyExcluded)fillDiagnostics.fillLatencyExcluded++
   else if(fillState==='touched-only')fillDiagnostics.fillTouchedOnly++
   else if(fillState==='none')fillDiagnostics.fillNone++
   else fillDiagnostics.fillUnmeasured++
   if(fillState!=='through'||latencyExcluded)continue
   const capacityPrefix=decision.side==='no'?'noFill':'yesFill'
   const visibleDepth=num(decision.side==='no'?row?.bestNoBidQuantity:row?.bestYesBidQuantity)
   const quantityAtBid=selectedThroughEvent?num(selectedThroughEvent.quantityAtBidObserved):num(row?.[`${capacityPrefix}QuantityAtBidObserved`])
   const requiredQuantity=Number.isFinite(visibleDepth)&&Number.isFinite(num(config.contracts))?visibleDepth+num(config.contracts):null
   const observedAtBidQuantity=Number.isFinite(quantityAtBid)?quantityAtBid:null
   if(!Number.isFinite(requiredQuantity)||!Number.isFinite(observedAtBidQuantity)||observedAtBidQuantity+1e-9<requiredQuantity){
    fillDiagnostics.fillCapacityEvidenceInsufficient=(fillDiagnostics.fillCapacityEvidenceInsufficient||0)+1
    continue
   }
  }
  const settledYes=row.settledYes===true||outcomeText==='yes'
  const outcome=decision.side==='no'?settledYes===false:settledYes===true
  const fillPrice=Math.min(.99,decision.price+(Number(stress.kalshiAdverseMove??stress.adversePriceMove)||0))
  const cost=fillPrice*config.contracts
  const payout=outcome?config.contracts:0
  const fee=kalshiExecutionFeeDollars(config,fillPrice,stress)
  const pnl=payout-cost-fee
  trades.push({at:row?.at,pnl})
  const fillPrefix=decision.side==='no'?'noFill':'yesFill'
  const visibleDepthContracts=num(decision.side==='no'?row?.bestNoBidQuantity:row?.bestYesBidQuantity)
  const fillQuantityAtBidObserved=selectedThroughEvent?num(selectedThroughEvent.quantityAtBidObserved):num(row?.[`${fillPrefix}QuantityAtBidObserved`])
  const fillThroughTradeQuantity=selectedThroughEvent?num(selectedThroughEvent.throughTradeQuantity):num(row?.[`${fillPrefix}ThroughTradeQuantity`])
  const coverageDenominator=Number.isFinite(visibleDepthContracts)&&Number.isFinite(num(config.contracts))?visibleDepthContracts+num(config.contracts):null
  const tapeCoverageLower=Number.isFinite(fillQuantityAtBidObserved)&&coverageDenominator>0?fillQuantityAtBidObserved/coverageDenominator:null
  const tapeCoverageUpper=Number.isFinite(fillQuantityAtBidObserved)&&Number.isFinite(fillThroughTradeQuantity)&&coverageDenominator>0?(fillQuantityAtBidObserved+fillThroughTradeQuantity)/coverageDenominator:null
  diagnosticRows.push({at:row?.at,ticker:row?.ticker||`row-${decision.index}`,symbol:row?.symbol,secondsToClose:num(row?.secondsToClose),volatilityPerSecond:num(row?.volatilityPerSecond),capitalAtRisk:cost+fee,side:decision.side,marketPrice:decision.price,modelProbability:decision.fairProbability,quotedEdge:decision.edge,visibleDepthContracts,modeledContracts:num(config.contracts),fillQuantityAtBidObserved,fillThroughTradeQuantity,tapeCoverageLower,tapeCoverageUpper,entryMarks:row.postEntryMarks?.[decision.side],win:outcome?1:0,pnl})
 }
 const metrics=summarizeTrades(trades)
 return {...metrics,diagnostics:{...kalshiDiagnostics(diagnosticRows),...fillDiagnostics}}
}

const kalshiRowTimeCache=new WeakMap()
function kalshiRowTimeSeconds(row){
 if(!row||typeof row!=='object')return Date.parse(row?.at||'')/1000
 let cached=kalshiRowTimeCache.get(row)
 if(cached===undefined){
  cached=Date.parse(row?.at||'')/1000
  kalshiRowTimeCache.set(row,cached)
 }
 return cached
}

function kalshiPositionTracker(config){
 const maxPositions=Math.max(1,Math.floor(Number(config.maxOpenPositionsPerMarket)||1))
 const active=new Map()
 const expire=at=>{
  for(const [ticker,until] of active)if(Number.isFinite(at)&&at>=until)active.delete(ticker)
 }
 return {
  blocked(row){
   const ticker=row?.ticker
   if(!ticker)return false
   const at=kalshiRowTimeSeconds(row)
   expire(at)
   return (active.get(ticker)?1:0)>=maxPositions
  },
  enter(row){
   const ticker=row?.ticker
   if(!ticker)return
   const at=kalshiRowTimeSeconds(row)
   const seconds=num(row?.secondsToClose)
   active.set(ticker,Number.isFinite(at)&&Number.isFinite(seconds)?at+Math.max(0,seconds):Infinity)
  }
 }
}

function kalshiSideEnabled(config,side){
 const configured=String(config.entrySides||'both')
 return configured==='both'||configured===side
}

function kalshiYesOnlyDecisions(config){
 return (rows,{tradesFrom=0}={})=>{
  const series=rows||[]
  const output=[]
  const positions=kalshiPositionTracker(config)
  for(let index=0;index<series.length;index++){
   const row=series[index]
   const price=price01(row?.yesPrice??row?.price)
   const fair=price01(row?.fairProbability??row?.modelProbability)
   if(price===null||fair===null||fair-price<config.minEdge||positions.blocked(row))continue
   if(index>=Math.max(0,tradesFrom))output.push({index,at:row?.at,action:'buy-yes',side:'yes',price,fairProbability:fair,edge:fair-price})
   positions.enter(row)
  }
  return output
 }
}

function kalshiTwoSidedDecisions(config){
 return (rows,{tradesFrom=0}={})=>{
  const series=rows||[]
  const output=[]
  const positions=kalshiPositionTracker(config)
  for(let index=0;index<series.length;index++){
   const row=series[index]
   const yesFair=price01(row?.fairProbability??row?.modelProbability)
   const volatility=num(row?.volatilityPerSecond)
   const volatilityLimit=num(config.maxVolatilityPerSecond)
   if(yesFair===null||positions.blocked(row))continue
   if(volatilityLimit!==null&&(volatility===null||volatility>volatilityLimit))continue
   const yesPrice=price01(row?.yesPrice??row?.price)
   const noPrice=price01(row?.bestNoBidCents??row?.noPrice)
   const candidates=[]
   if(yesPrice!==null&&kalshiSideEnabled(config,'yes')&&yesFair-yesPrice>=config.minEdge)candidates.push({side:'yes',price:yesPrice,fairProbability:yesFair,edge:yesFair-yesPrice})
   if(noPrice!==null&&kalshiSideEnabled(config,'no')){
    const noFair=1-yesFair
    const secondsToClose=num(row?.secondsToClose)
    const maxSecondsToClose=num(config.maxSecondsToClose)
    const minNoPrice=num(config.minNoPrice)
    const maxNoPrice=num(config.maxNoPrice)
    const minPreEntryTrades30=num(config.minPreEntryTrades30)
    const preEntryTrades30=num(row?.preEntryFlow?.horizon30?.trades)
    const openingWindowBlocked=maxSecondsToClose!==null&&(secondsToClose===null||secondsToClose>maxSecondsToClose)
    const priceBlocked=(minNoPrice!==null&&noPrice<minNoPrice)||(maxNoPrice!==null&&noPrice>=maxNoPrice)
    const liquidityBlocked=minPreEntryTrades30!==null&&minPreEntryTrades30>0&&(preEntryTrades30===null||preEntryTrades30<minPreEntryTrades30)
    if(!openingWindowBlocked&&!priceBlocked&&!liquidityBlocked&&noFair-noPrice>=config.minEdge)candidates.push({side:'no',price:noPrice,fairProbability:noFair,edge:noFair-noPrice})
   }
   if(!candidates.length)continue
   const selected=candidates.sort((a,b)=>b.edge-a.edge)[0]
   if(index>=Math.max(0,tradesFrom))output.push({index,at:row?.at,action:`buy-${selected.side}`,...selected})
   positions.enter(row)
  }
  return output
 }
}

function kalshiNoTakerDecisions(config){
 return (rows,{tradesFrom=0}={})=>{
  const series=rows||[]
  const output=[]
  const positions=kalshiPositionTracker(config)
  for(let index=0;index<series.length;index++){
   const row=series[index]
   const yesFair=price01(row?.fairProbability??row?.modelProbability)
   const volatility=num(row?.volatilityPerSecond)
   const volatilityLimit=num(config.maxVolatilityPerSecond)
   if(yesFair===null||positions.blocked(row))continue
   if(volatilityLimit!==null&&(volatility===null||volatility>volatilityLimit))continue
   const yesBid=price01(row?.bestYesBidCents)
   const noAsk=yesBid===null?null:1-yesBid
   const visibleAskQuantity=num(row?.bestYesBidQuantity)
   const contracts=num(config.contracts)
   if(noAsk===null||!kalshiSideEnabled(config,'no'))continue
   const noFair=1-yesFair
   const secondsToClose=num(row?.secondsToClose)
   const maxSecondsToClose=num(config.maxSecondsToClose)
   const minNoPrice=num(config.minNoPrice)
   const maxNoPrice=num(config.maxNoPrice)
   const minPreEntryTrades30=num(config.minPreEntryTrades30)
   const preEntryTrades30=num(row?.preEntryFlow?.horizon30?.trades)
   const openingWindowBlocked=maxSecondsToClose!==null&&(secondsToClose===null||secondsToClose>maxSecondsToClose)
   const priceBlocked=(minNoPrice!==null&&noAsk<minNoPrice)||(maxNoPrice!==null&&noAsk>=maxNoPrice)
   const flowBlocked=minPreEntryTrades30!==null&&minPreEntryTrades30>0&&(preEntryTrades30===null||preEntryTrades30<minPreEntryTrades30)
   const snapshotCapacityBlocked=contracts!==null&&(!Number.isFinite(visibleAskQuantity)||visibleAskQuantity+1e-9<contracts)
   if(openingWindowBlocked||priceBlocked||flowBlocked||snapshotCapacityBlocked||noFair-noAsk<config.minEdge)continue
   const selected={side:'no',price:noAsk,fairProbability:noFair,edge:noFair-noAsk,visibleAskQuantity}
   if(index>=Math.max(0,tradesFrom))output.push({index,at:row?.at,action:'buy-no-taker',...selected})
   positions.enter(row)
  }
  return output
 }
}


function kalshiYesTakerDecisions(config){
 return (rows,{tradesFrom=0}={})=>{
  const series=rows||[]
  const output=[]
  const positions=kalshiPositionTracker(config)
  for(let index=0;index<series.length;index++){
   const row=series[index]
   const yesFair=price01(row?.fairProbability??row?.modelProbability)
   const volatility=num(row?.volatilityPerSecond)
   const volatilityLimit=num(config.maxVolatilityPerSecond)
   if(yesFair===null||positions.blocked(row))continue
   if(volatilityLimit!==null&&(volatility===null||volatility>volatilityLimit))continue
   const noBid=price01(row?.bestNoBidCents)
   const yesAsk=noBid===null?null:1-noBid
   const visibleAskQuantity=num(row?.bestNoBidQuantity)
   const contracts=num(config.contracts)
   if(yesAsk===null||!kalshiSideEnabled(config,'yes'))continue
   const secondsToClose=num(row?.secondsToClose)
   const maxSecondsToClose=num(config.maxSecondsToClose)
   const minYesPrice=num(config.minYesPrice)
   const maxYesPrice=num(config.maxYesPrice)
   const minPreEntryTrades30=num(config.minPreEntryTrades30)
   const preEntryTrades30=num(row?.preEntryFlow?.horizon30?.trades)
   const openingWindowBlocked=maxSecondsToClose!==null&&(secondsToClose===null||secondsToClose>maxSecondsToClose)
   const priceBlocked=(minYesPrice!==null&&yesAsk<minYesPrice)||(maxYesPrice!==null&&yesAsk>=maxYesPrice)
   const flowBlocked=minPreEntryTrades30!==null&&minPreEntryTrades30>0&&(preEntryTrades30===null||preEntryTrades30<minPreEntryTrades30)
   const snapshotCapacityBlocked=contracts!==null&&(!Number.isFinite(visibleAskQuantity)||visibleAskQuantity+1e-9<contracts)
   if(openingWindowBlocked||priceBlocked||flowBlocked||snapshotCapacityBlocked||yesFair-yesAsk<config.minEdge)continue
   const selected={side:'yes',price:yesAsk,fairProbability:yesFair,edge:yesFair-yesAsk,visibleAskQuantity}
   if(index>=Math.max(0,tradesFrom))output.push({index,at:row?.at,action:'buy-yes-taker',...selected})
   positions.enter(row)
  }
  return output
 }
}

function kalshiTakerEvaluation({decisions,blindDecisions,config},rows,options={}){
 const stress=options.stress||{}
 const series=rows||[]
 const trades=[]
 const diagnosticRows=[]
 const diagnostics={snapshotLiquidityDecisions:0}
 for(const decision of decisions(series,options)){
  const row=series[decision.index]
  const outcomeText=typeof row?.outcome==='string'?row.outcome.toLowerCase():''
  const outcomeKnown=typeof row?.settledYes==='boolean'||['yes','no'].includes(outcomeText)
  if(!outcomeKnown)continue
  diagnostics.snapshotLiquidityDecisions++
  const rowTime=Date.parse(row?.at)
  const prospectiveStartTime=Date.parse(config.prospectiveStart||'')
  if(Number.isFinite(rowTime)&&Number.isFinite(prospectiveStartTime)&&rowTime>=prospectiveStartTime){
   const latencyEvidence=decision.side==='yes'?row.postLatencyLiquidity?.buyYes:row.postLatencyLiquidity?.buyNo
   const observedAfter=num(latencyEvidence?.observedAfterSeconds)
   const maxObservedAfter=num(config.maxPostLatencyObservedAfterSeconds)??10
   if(observedAfter===null){
    diagnostics.postLatencyMissingEvidenceExcluded=(diagnostics.postLatencyMissingEvidenceExcluded||0)+1
    continue
   }
   if(observedAfter>maxObservedAfter){
    diagnostics.postLatencyStaleEvidenceExcluded=(diagnostics.postLatencyStaleEvidenceExcluded||0)+1
    continue
   }
   if(latencyEvidence?.state!=='maintained-or-better'){
    diagnostics.postLatencyDeterioratedExcluded=(diagnostics.postLatencyDeterioratedExcluded||0)+1
    continue
   }
   const persistedQuantity=num(latencyEvidence?.quantityAtOrAboveReference)
   if(persistedQuantity===null||persistedQuantity+1e-9<config.contracts){
    diagnostics.postLatencyCapacityExcluded=(diagnostics.postLatencyCapacityExcluded||0)+1
    continue
   }
  }
  const latencySeconds=num(options?.stress?.fillLatencySeconds)||0
  const adverseMove=Number(stress.kalshiAdverseMove??stress.adversePriceMove)||0
  const latencyProtectionMove=latencySeconds>0?(num(config.latencyProtectionMove)??.05):0
  const fillPrice=Math.min(.99,decision.price+adverseMove+latencyProtectionMove)
  const cost=fillPrice*config.contracts
  const yesOutcome=row.settledYes===true||outcomeText==='yes'
  const outcome=decision.side==='yes'?yesOutcome:!yesOutcome
  const payout=outcome?config.contracts:0
  const fee=kalshiExecutionFeeDollars(config,fillPrice,stress)
  const pnl=payout-cost-fee
  trades.push({at:row?.at,pnl})
  const postLatencyLiquidity=decision.side==='yes'?row.postLatencyLiquidity?.buyYes:row.postLatencyLiquidity?.buyNo
  diagnosticRows.push({at:row?.at,ticker:row?.ticker||`row-${decision.index}`,symbol:row?.symbol,secondsToClose:num(row?.secondsToClose),volatilityPerSecond:num(row?.volatilityPerSecond),capitalAtRisk:cost+fee,side:decision.side,marketPrice:decision.price,modelProbability:decision.fairProbability,quotedEdge:decision.edge,visibleDepthContracts:num(decision.visibleAskQuantity),modeledContracts:num(config.contracts),entryMarks:row.postEntryMarks?.no,postLatencyLiquidity,win:outcome?1:0,pnl})
 }
 if(typeof blindDecisions==='function'){
  const blindTrades=[]
  for(const decision of blindDecisions(series,options)){
   const row=series[decision.index]
   const outcomeText=typeof row?.outcome==='string'?row.outcome.toLowerCase():''
   const outcomeKnown=typeof row?.settledYes==='boolean'||['yes','no'].includes(outcomeText)
   if(!outcomeKnown)continue
   const cost=decision.price*config.contracts
   const yesOutcome=row.settledYes===true||outcomeText==='yes'
   const outcome=decision.side==='yes'?yesOutcome:!yesOutcome
   const payout=outcome?config.contracts:0
   blindTrades.push({at:row?.at,pnl:payout-cost-kalshiExecutionFeeDollars(config,decision.price,{})})
  }
  const blind=summarizeTrades(blindTrades)
  diagnostics.blindBandTrades=blind.trades
  diagnostics.blindBandNet=blind.netPnl
  diagnostics.blindBandWinRate=blind.winRate
 }
 const metrics=summarizeTrades(trades)
 return {...metrics,diagnostics:{...kalshiDiagnostics(diagnosticRows),...diagnostics}}
}

export function kalshiMakerAdapter(genome={}){
 const config={minEdge:.03,contracts:10,makerFeeCoefficient:0,maxOpenPositionsPerMarket:1,orderLifetimeSeconds:5,entrySides:'no',maxVolatilityPerSecond:.0001,maxSecondsToClose:840,minNoPrice:.54,minPreEntryTrades30:70,prospectiveStart:'2026-12-18T18:45:00Z',...genome}
 const decisions=kalshiTwoSidedDecisions(config)
 const evaluate=(rows,options={})=>kalshiEvaluation({decisions,config},rows,options)
 const incumbentDecisions=kalshiYesOnlyDecisions(config)
 return {
  id:'kalshi-maker',
  genome:config,
  hypothesis:'inventory-capped NO-side maker underpricing edge survives only in low-volatility regimes (at most one basis point per second), outside the first opening minute, with active pre-entry tape, and at NO prices of at least 54 cents after a five-second resting-order lifetime, conservative trade-through fill eligibility, minimum same-price tape capacity evidence for the full modeled size, standard maker-fee stress, and adverse-fill stress; opening, quiet, high-volatility, and low-price rows are excluded because formation evidence associated them with weaker outcomes',
  pnlUnit:USD_MODEL_UNIT,
  evidenceGate:{...DEFAULT_EVIDENCE_GATE,minUtcDayExpectancyTStat:2},
  prospectiveStart:config.prospectiveStart,
  decisions,
  evaluate,
  incumbent:{
   id:'kalshi-maker-yes-only-incumbent',
   decisions:incumbentDecisions,
   evaluate:(rows,options={})=>kalshiEvaluation({decisions:incumbentDecisions,config},rows,options)
  }
 }
}

export function optionSpreadAdapter(genome={}){
 const config={ivMultiple:1,maxSpreadPct:.02,...genome}
 const annualEquityHours=252*6.5
 const decisions=(rows,{tradesFrom=0}={})=>{
  const series=rows||[]
  const output=[]
  for(let index=Math.max(0,tradesFrom);index<series.length;index++){
   const row=series[index]
   const expected=num(row?.expectedMovePct)
   const iv=num(row?.atmIvPct??row?.ivPct)
   const spread=num(row?.spreadPct)
   if(expected===null||iv===null||spread===null)continue
   if(!['long','short'].includes(row?.direction))continue
   const horizonIv=iv*Math.sqrt((num(row?.horizonHours)||24)/annualEquityHours)
   if(expected<=horizonIv*config.ivMultiple||spread>config.maxSpreadPct)continue
   output.push({index,at:row?.at,action:'enter-spread',direction:row?.direction||'long',expectedMovePct:expected,horizonIv,spreadPct:spread})
  }
  return output
 }
 const evaluate=(rows,options={})=>{
  const stress=options.stress||{}
  const series=rows||[]
  const trades=[]
  for(const decision of decisions(series,options)){
   const row=series[decision.index]
   const realized=num(row?.directionalReturnPct??row?.returnPct)
   if(realized===null)continue
   const stressedSpread=decision.spreadPct*(Number(stress.costMultiplier)||1)+(Number(stress.spreadAdverseMove??stress.adversePriceMove)||0)
   trades.push({at:row?.at,pnl:realized-stressedSpread})
  }
  return summarizeTrades(trades)
 }
 return {
  id:'options-spread',
  genome:config,
  hypothesis:'directional expected-move edge survives realized spread cost',
  pnlUnit:FRACTIONAL_RETURN_UNIT,
  evidenceGate:DEFAULT_EVIDENCE_GATE,
  decisions,
  evaluate
 }
}

export function verticalSpreadsAdapter(genome={}){
 const config={minAbsMomentumPct:0,minRewardRiskRatio:0,maxEntryCostPctOfWidth:1,...genome}
 const decisions=(rows,{tradesFrom=0}={})=>{
  const series=rows||[]
  const output=[]
  for(let index=Math.max(0,tradesFrom);index<series.length;index++){
   const row=series[index]
   const momentum=num(row?.signedMomentumPct)
   const rewardRisk=num(row?.rewardRiskRatio)
   const costOfWidth=num(row?.entryCostPctOfWidth)
   if(momentum===null||rewardRisk===null||costOfWidth===null)continue
   if(!['long','short'].includes(row?.direction))continue
   if(row.direction==='long'&&momentum<=0)continue
   if(row.direction==='short'&&momentum>=0)continue
   if(Math.abs(momentum)<config.minAbsMomentumPct)continue
   if(rewardRisk<=0||costOfWidth<=0||costOfWidth>=1)continue
   if(rewardRisk<config.minRewardRiskRatio||costOfWidth>config.maxEntryCostPctOfWidth)continue
   output.push({index,at:row?.at,action:'enter-vertical',direction:row.direction,signedMomentumPct:momentum,rewardRiskRatio:rewardRisk,entryCostPctOfWidth:costOfWidth})
  }
  return output
 }
 const evaluate=(rows,options={})=>{
  const stress=options.stress||{}
  const series=rows||[]
  const trades=[]
  for(const decision of decisions(series,options)){
   const row=series[decision.index]
   const realized=num(row?.returnPct)
   if(realized===null)continue
   const embeddedFriction=num(row?.conservativeFrictionPctOfDebit)||0
   const costMultiplier=Number(stress.costMultiplier)||1
   const adverseMove=Number(stress.verticalAdverseMove??stress.spreadAdverseMove??stress.adversePriceMove)||0
   trades.push({at:row?.at,pnl:realized-Math.max(0,costMultiplier-1)*embeddedFriction-adverseMove})
  }
  return {...summarizeTrades(trades),diagnostics:clusteredTradeDiagnostics(trades)}
 }
 return {
  id:'vertical-spreads',
  genome:config,
  hypothesis:'momentum-aligned fixed-strike verticals survive conservative bid/ask reconstruction',
  pnlUnit:FRACTIONAL_RETURN_UNIT,
  evidenceGate:{...DEFAULT_EVIDENCE_GATE,minUtcDayExpectancyTStat:2},
  decisions,
  evaluate
 }
}

export function spyMomentumAdapter(genome={}){
 const config={lookback:5,threshold:.01,costBps:2,...genome}
 const decisions=(rows,{tradesFrom=0}={})=>{
  const series=rows||[]
  const valid=value=>value!==null&&value>0
  const output=[]
  for(let index=Math.max(config.lookback,tradesFrom);index<series.length;index++){
   const basis=num(series[index-config.lookback]?.close)
   const current=num(series[index]?.close)
   if(!valid(basis)||!valid(current))continue
   const momentum=current/basis-1
   if(momentum<=config.threshold)continue
   output.push({index,at:series[index]?.at,action:'long',momentum})
  }
  return output
 }
 const evaluate=(rows,options={})=>{
  const stress=options.stress||{}
  const series=rows||[]
  const valid=value=>value!==null&&value>0
  const trades=[]
  for(const decision of decisions(series,options)){
   const current=num(series[decision.index]?.close)
   const next=num(series[decision.index+1]?.close)
   if(!valid(current)||!valid(next))continue
   const forward=next/current-1
   const cost=(config.costBps*(Number(stress.costMultiplier)||1))/10000+(Number(stress.priceAdverseMove??stress.adversePriceMove)||0)
   trades.push({at:series[decision.index]?.at,pnl:forward-cost})
  }
  return summarizeTrades(trades)
 }
 return {
  id:'spy-rules',
  genome:config,
  hypothesis:'short-horizon SPY momentum persists after explicit transaction cost',
  pnlUnit:FRACTIONAL_RETURN_UNIT,
  evidenceGate:DEFAULT_EVIDENCE_GATE,
  decisions,
  evaluate
 }
}

export function kalshiTakerBandAdapter(genome={}){
 const config={minEdge:.03,contracts:10,takerFeeCoefficient:.07,maxOpenPositionsPerMarket:1,entrySides:'no',maxVolatilityPerSecond:.0001,maxSecondsToClose:840,minNoPrice:.4,maxNoPrice:.75,minPreEntryTrades30:70,latencyProtectionMove:.05,maxPostLatencyObservedAfterSeconds:6,prospectiveStart:'2026-12-18T21:00:00Z',...genome}
 const decisions=kalshiNoTakerDecisions(config)
 const blindDecisions=kalshiNoTakerDecisions({...config,minEdge:-1})
 const evaluate=(rows,options={})=>kalshiTakerEvaluation({decisions,blindDecisions,config},rows,options)
 const incumbentConfig={...config,entrySides:'yes',minYesPrice:.4,maxYesPrice:.75}
 const incumbentDecisions=kalshiYesTakerDecisions(incumbentConfig)
 const incumbent={
  id:'kalshi-taker-yes-incumbent',
  genome:incumbentConfig,
  pnlUnit:USD_MODEL_UNIT,
  evidenceGate:{...DEFAULT_EVIDENCE_GATE,minUtcDayExpectancyTStat:2},
  prospectiveStart:config.prospectiveStart,
  decisions:incumbentDecisions,
  evaluate:(rows,options={})=>kalshiTakerEvaluation({decisions:incumbentDecisions,config:incumbentConfig},rows,options)
 }
 return {
  id:'kalshi-taker-band',
  genome:config,
  hypothesis:'inventory-capped NO-side taker edge survives in low-volatility active-tape markets when the complement-implied NO ask is inside the 40–75 cent risk/reward band, visible top-level ask liquidity covers the full modeled size, standard taker fees are charged at the 0.07 quadratic coefficient, and adverse-fill plus bounded five-second latency-protection cost stress is applied; it is compared with an analogous YES-side taker incumbent and a blind low-volatility band baseline (same filters, no model-edge requirement) that isolates the marginal contribution of the fair-value model; prospective entries are counted only when post-latency public book evidence captured at the five-second milestone (within six seconds) shows the crossed quote maintained-or-better with sufficient visible depth; this remains research-only and not execution authority',
  pnlUnit:USD_MODEL_UNIT,
  evidenceGate:{...DEFAULT_EVIDENCE_GATE,minUtcDayExpectancyTStat:2},
  prospectiveStart:config.prospectiveStart,
  decisions,
  evaluate,
  incumbent
 }
}

export function kalshiTakerBlindAdapter(genome={}){
 const base=kalshiTakerBandAdapter({minEdge:-1,prospectiveStart:'2026-12-19T02:15:00Z',...genome})
 return {
  ...base,
  id:'kalshi-taker-blind',
  hypothesis:'blind low-volatility active-tape NO-side taker entries inside the 40–75 cent band with no fair-value model edge requirement, frozen as a parallel baseline lane so pristine evidence can measure how much of the model-edge candidate result is the regime filter itself; identical fees, capacity, latency-milestone and stress rules as the model lane; research-only and not execution authority'
 }
}

export function kalshiMakerBandAdapter(genome={}){
 const base=kalshiMakerAdapter({minNoPrice:.4,maxNoPrice:.75,prospectiveStart:'2026-12-18T19:30:00Z',...genome})
 return {
  ...base,
  id:'kalshi-maker-band',
  hypothesis:'inventory-capped NO-side maker underpricing edge survives in low-volatility active-tape markets when the NO price is inside the 40–75 cent risk/reward band after a five-second resting-order lifetime, conservative trade-through fill eligibility, minimum same-price tape capacity evidence for the full modeled size, standard maker-fee stress, and adverse-fill stress; sub-40 cent longshots and above-75 cent low-payoff rows are excluded because formation evidence associated them with weaker or unstable outcomes'
 }
}

export function defaultEdgeAdapters(){
 return [kalshiMakerAdapter(),kalshiMakerBandAdapter(),kalshiTakerBandAdapter(),kalshiTakerBlindAdapter(),optionSpreadAdapter(),verticalSpreadsAdapter(),spyMomentumAdapter()]
}
