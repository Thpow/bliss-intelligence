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
 const opens=sorted.filter(order=>isOpen(order)&&(!through||String(order.createdAt)<=through))
 const closes=sorted.filter(isClose)
 const trips=[]
 for(const entry of opens){
  const key=contractKey(entry)
  const candidates=closes.filter(order=>contractKey(order)===key&&attributionMode(order)===attributionMode(entry)&&String(order.createdAt)>=String(entry.createdAt))
  if(!candidates.length)continue
  const exit=candidates.at(-1)
  const exitReason=exit.request?.exit?.reason||''
  const theoryDriven=String(entry.signalId||'').startsWith('agent-')||Boolean(explicitTheoryId(entry.thesis))
  const rollMigration=/roll_into/i.test(exitReason)
  if(theoryAudit&&(!theoryDriven||rollMigration))continue
  const quantity=Number(entry.quantity||1)
  const entryEvidence=brokerFillEvidence(entry)
  const exitEvidence=brokerFillEvidence(exit)
  const entryDebitUsd=entryEvidence?entryEvidence.premiumUsd:(Number(entry.estimatedPremiumUsd)||Number(entry.limitPrice)*100*quantity)
  const exitProceedsUsd=exitEvidence?exitEvidence.premiumUsd:(Number(exit.request?.exit?.estimatedProceedsUsd)||Number(exit.limitPrice)*100*quantity)
  const feesUsd=fee(entry)+fee(exit)
  const markValueUsd=exitMark(exit)
  const grossEdgeUsd=money(markValueUsd-entryDebitUsd)
  const executionCostUsd=money(markValueUsd-exitProceedsUsd+feesUsd)
  const netPnlUsd=money(exitProceedsUsd-entryDebitUsd-feesUsd)
  const riskUsd=money(entryDebitUsd+fee(entry))
  const r=riskUsd?money(netPnlUsd/riskUsd):0
  trips.push({
   id:`${entry.id}->${exit.id}`,
   centerId,
   mode:attributionMode(entry),
   theoryId:theoryIdFor(entry,exit),
   underlying:entry.underlying,
   strategy:entry.strategy,
   openedAt:entry.createdAt,
   closedAt:exit.createdAt,
   entryOrderId:entry.id,
   exitOrderId:exit.id,
   entryDebitUsd:money(entryDebitUsd),
   exitProceedsUsd:money(exitProceedsUsd),
   markValueUsd:money(markValueUsd),
   feesUsd:money(feesUsd),
   netPnlUsd,
   initialRiskUsd:riskUsd,
   r,
   outcome:netPnlUsd>0?'win':netPnlUsd<0?'loss':'flat',
   exitReason:exit.request?.exit?.reason||'close',
   evidence:entryEvidence&&exitEvidence?'broker-verified-round-trip':exitEvidence?'broker-verified-close; entry fill evidence missing':`${exit.status}-close-intent reconstructed for audit`,
   brokerVerified:Boolean(entryEvidence&&exitEvidence),
   brokerEvidence:{entry:entryEvidence,exit:exitEvidence},
   attribution:attributionSplit({entry,exit,grossEdgeUsd,executionCostUsd}),
   thesis:entry.thesis||''
  })
 }
 return {
  generatedAt:new Date().toISOString(),
  trips,
  summary:summarizeTrips(trips),
  theoryAudit,
  methodology:'Historical exits are reconstructed from the latest close order per contract. Most sas close records are unconfirmed, so values are conservative order-intent audits unless both orders carry exact broker reconciliation snapshots with matching filled quantity and nonzero processed premium. Gross edge is mark value minus entry debit; haircut is execution shortfall plus recorded review fees; thesis/timing/exit split the gross edge with transparent deterministic weights and reconcile exactly to net P&L.'
 }
}
