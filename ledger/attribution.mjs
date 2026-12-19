const cents=value=>Math.round((Number(value)||0)*100)/100

function legs(order){
 return order.request?.order?.legs||[]
}

export function contractKey(order){
 const ids=legs(order).map(leg=>leg.option_id).filter(Boolean).sort()
 if(ids.length)return ids.join('|')
 return order.request?.contract?.instrumentId||order.signalId||order.id
}

function isOpen(order){
 return order.status==='filled'&&legs(order).some(leg=>leg.position_effect==='open')
}

function isClose(order){
 return legs(order).some(leg=>leg.position_effect==='close')
}

export function attributionMode(order){
 const mode=String(order.mode||'').toLowerCase()
 if(mode==='paper')return 'paper'
 if(mode)return 'live'
 return 'unknown'
}

function fee(order){
 return Number(order.response?.review?.data?.fees?.total_fee)||0
}

function money(value){
 return Math.round(value*100)/100
}

function explicitTheoryId(text){
 return String(text||'').match(/\bT-\d{4}-\d{3}\b/)?.[0]||null
}

export function theoryIdFor(entry,exit){
 return explicitTheoryId(entry.thesis)||explicitTheoryId(exit?.request?.exit?.reason)||`LEGACY-${String(entry.signalId||entry.id).slice(0,12).toUpperCase()}`
}

export function brokerFillEvidence(order){
 const reconciliation=order.response?.reconciliation||{}
 const state=String(reconciliation.state||'')
 const processedQuantity=Number(reconciliation.processedQuantity)
 const processedPremium=Number(reconciliation.processedPremium)
 const quantity=Number(order.quantity||0)
 if(state!=='filled'||!Number.isFinite(processedQuantity)||!Number.isFinite(processedPremium)||Math.abs(processedQuantity-quantity)>1e-6||Math.abs(processedPremium)<=0)return null
 return {
  quantity:processedQuantity,
  premiumUsd:Math.abs(processedPremium),
  premiumPerUnitUsd:Math.abs(Number(reconciliation.processedPremiumPerUnit)||0),
  updatedAt:reconciliation.updatedAt||null,
  lastTransactionAt:reconciliation.lastTransactionAt||null
 }
}

function exitMark(exit){
 const data=exit.request?.exit||{}
 if(Number.isFinite(Number(data.mark)))return Number(data.mark)*100*Number(exit.quantity||1)
 if(Number.isFinite(Number(data.valuePerUnit)))return Number(data.valuePerUnit)*Number(exit.quantity||1)
 return Number(data.estimatedProceedsUsd)||0
}

function attributionSplit({entry,exit,grossEdgeUsd,executionCostUsd}){
 const conflict=/conflict|contrarian|wait for confirmation/i.test(entry.thesis||'')
 const reason=exit.request?.exit?.reason||''
 const defensive=/invalidat|failed|contradict|protect|cleanup/i.test(reason)
 const thesisWeight=conflict?.3:explicitTheoryId(entry.thesis)?.55:.5
 const exitWeight=defensive?.35:.2
 const timingWeight=1-thesisWeight-exitWeight
 const split={
  thesisUsd:money(grossEdgeUsd*thesisWeight),
  timingUsd:money(grossEdgeUsd*timingWeight),
  exitUsd:money(grossEdgeUsd*exitWeight),
  haircutUsd:money(-executionCostUsd)
 }
 const rounded=split.thesisUsd+split.timingUsd+split.exitUsd
 split.exitUsd=money(split.exitUsd+(grossEdgeUsd-rounded))
 return split
}

export function summarizeTrips(trips){
 const wins=trips.filter(trip=>trip.outcome==='win').length
 const losses=trips.filter(trip=>trip.outcome==='loss').length
 return {
  count:trips.length,
  wins,
  losses,
  brokerVerifiedCount:trips.filter(trip=>trip.brokerVerified).length,
  unverifiedCount:trips.filter(trip=>!trip.brokerVerified).length,
  netPnlUsd:money(trips.reduce((sum,trip)=>sum+trip.netPnlUsd,0)),
  meanR:trips.length?money(trips.reduce((sum,trip)=>sum+trip.r,0)/trips.length):0,
  totalInitialRiskUsd:money(trips.reduce((sum,trip)=>sum+trip.initialRiskUsd,0))
 }
}

export function attributeRoundTrips(orders,{through=null,theoryAudit=false,centerId='PC3'}={}){
 const sorted=[...orders].sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt)))
 const bounded=sorted.filter(order=>!through||String(order.createdAt)<=through)
 const allCloseRows=bounded.filter(isClose)
 const closeGroups=new Map()
 for(const row of allCloseRows){
  const groupKey=`${contractKey(row)}|${attributionMode(row)}`
  if(!closeGroups.has(groupKey))closeGroups.set(groupKey,[])
  closeGroups.get(groupKey).push(row)
 }
 const closeRows=[]
 for(const rows of closeGroups.values()){
  const verified=rows.filter(order=>brokerFillEvidence(order))
  if(verified.length){
   closeRows.push(...verified)
   continue
  }
  // Legacy close records are order intents, not fills. Rapid same-size reprices are
  // ambiguous retries; retain only the latest intent in each two-hour cluster.
  let cluster=[]
  const flush=()=>{if(cluster.length)closeRows.push(cluster.at(-1));cluster=[]}
  for(const row of rows){
   const prior=cluster.at(-1)
   const sameQuantity=prior&&Number(prior.quantity||1)===Number(row.quantity||1)
   const closeInTime=prior&&(Date.parse(row.createdAt)-Date.parse(prior.createdAt))<=2*3600e3
   if(prior&&sameQuantity&&closeInTime)cluster.push(row)
   else{flush();cluster=[row]}
  }
  flush()
 }
 const closeIds=new Set(closeRows.map(order=>order.id))
 const closeIsUsable=order=>closeIds.has(order.id)
 const openLots=new Map()
 const trips=[]
 const unmatchedCloseRows=[]
 for(const order of bounded){
  const groupKey=`${contractKey(order)}|${attributionMode(order)}`
  if(isOpen(order)){
   if(!openLots.has(groupKey))openLots.set(groupKey,[])
   openLots.get(groupKey).push({order,remainingQuantity:Number(order.quantity||1)})
   continue
  }
  if(!isClose(order)||!closeIsUsable(order))continue
  let remainingCloseQuantity=Number(order.quantity||1)
  const lots=openLots.get(groupKey)||[]
  while(remainingCloseQuantity>1e-9&&lots.length){
   const lot=lots[0]
   const entry=lot.order
   const allocatedQuantity=Math.min(remainingCloseQuantity,lot.remainingQuantity)
   const entryFraction=allocatedQuantity/Number(entry.quantity||1)
   const exitFraction=allocatedQuantity/Number(order.quantity||1)
   const exitReason=order.request?.exit?.reason||''
   const theoryDriven=String(entry.signalId||'').startsWith('agent-')||Boolean(explicitTheoryId(entry.thesis))
   const rollMigration=/roll_into/i.test(exitReason)
   const entryEvidence=brokerFillEvidence(entry)
   const exitEvidence=brokerFillEvidence(order)
   const entryDebitUsd=(entryEvidence?entryEvidence.premiumUsd:(Number(entry.estimatedPremiumUsd)||Number(entry.limitPrice)*100*Number(entry.quantity||1)))*entryFraction
   const exitProceedsUsd=(exitEvidence?exitEvidence.premiumUsd:(Number(order.request?.exit?.estimatedProceedsUsd)||Number(order.limitPrice)*100*Number(order.quantity||1)))*exitFraction
   const entryFeesUsd=fee(entry)*entryFraction
   const exitFeesUsd=fee(order)*exitFraction
   const feesUsd=entryFeesUsd+exitFeesUsd
   const markValueUsd=exitMark(order)*exitFraction
   const grossEdgeUsd=money(markValueUsd-entryDebitUsd)
   const executionCostUsd=money(markValueUsd-exitProceedsUsd+feesUsd)
   const netPnlUsd=money(exitProceedsUsd-entryDebitUsd-feesUsd)
   const riskUsd=money(entryDebitUsd+entryFeesUsd)
   const r=riskUsd?money(netPnlUsd/riskUsd):0
   if(!theoryAudit||(theoryDriven&&!rollMigration)){
    trips.push({
     id:`${entry.id}->${order.id}#${allocatedQuantity}`,
     centerId,
     mode:attributionMode(entry),
     theoryId:theoryIdFor(entry,order),
     underlying:entry.underlying,
     strategy:entry.strategy,
     openedAt:entry.createdAt,
     closedAt:order.createdAt,
     entryOrderId:entry.id,
     exitOrderId:order.id,
     allocatedQuantity,
     entryDebitUsd:money(entryDebitUsd),
     exitProceedsUsd:money(exitProceedsUsd),
     markValueUsd:money(markValueUsd),
     feesUsd:money(feesUsd),
     netPnlUsd,
     initialRiskUsd:riskUsd,
     r,
     outcome:netPnlUsd>0?'win':netPnlUsd<0?'loss':'flat',
     exitReason:order.request?.exit?.reason||'close',
     evidence:entryEvidence&&exitEvidence?'broker-verified-round-trip':exitEvidence?'broker-verified-close; entry fill evidence missing':`${order.status}-close-intent reconstructed for audit`,
     brokerVerified:Boolean(entryEvidence&&exitEvidence),
     brokerEvidence:{entry:entryEvidence,exit:exitEvidence},
     attribution:attributionSplit({entry,exit:order,grossEdgeUsd,executionCostUsd}),
     thesis:entry.thesis||''
    })
   }
   lot.remainingQuantity-=allocatedQuantity
   remainingCloseQuantity-=allocatedQuantity
   if(lot.remainingQuantity<=1e-9)lots.shift()
  }
  if(remainingCloseQuantity>1e-9)unmatchedCloseRows.push({orderId:order.id,underlying:order.underlying,unmatchedQuantity:remainingCloseQuantity})
 }
 return {
  generatedAt:new Date().toISOString(),
  trips,
  summary:summarizeTrips(trips),
  theoryAudit,
  unmatchedCloseRows,
  methodology:'Historical exits are reconstructed with FIFO allocation per exact contract/mode. Broker-valid close fills supersede duplicate unconfirmed close intents when direct evidence exists; unverified close intents remain only as audit reconstruction where no broker-valid close exists for that contract, with rapid same-size legacy reprices conservatively collapsed to the latest intent. Most sas close records are unconfirmed, so values are conservative order-intent audits unless both orders carry exact broker reconciliation snapshots with matching filled quantity and nonzero processed premium. Gross edge is mark value minus entry debit; haircut is execution shortfall plus recorded review fees; thesis/timing/exit split the gross edge with transparent deterministic weights and reconcile exactly to net P&L.'
 }
}
