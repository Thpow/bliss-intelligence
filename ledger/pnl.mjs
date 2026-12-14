import {rows} from './index.mjs'

const operatingKinds=new Set(['pnl','rebate','fee'])
const empty={revenueCents:0,costCents:0,netCents:0,cashflowCount:0,capitalNetCents:0}

function cents(amount){
 const n=Number(amount)
 if(!Number.isFinite(n))return 0
 return Math.round(n*100)
}
function money(centsValue){return centsValue/100}
function key(centerId,mode,currency){return `${centerId}|${mode}|${currency}`}
function addMoney(target,row){
 const value=cents(row.amount)
 if(operatingKinds.has(row.kind)){
  if(value>0)target.revenueCents+=value
  if(value<0)target.costCents-=value
  target.netCents+=value
  target.cashflowCount++
 }else{
  target.capitalNetCents+=value
 }
}
function present(target){
 return {
  revenue:money(target.revenueCents),
  cost:money(target.costCents),
  net:money(target.netCents),
  cashflowCount:target.cashflowCount,
  capitalNet:money(target.capitalNetCents),
  reconciles:target.netCents===target.revenueCents-target.costCents
 }
}
export function centerPnl(db){
 const canonical=id=>String(id).toUpperCase()
 const centerMap=new Map()
 for(const center of rows(db,'centers')){
  const id=canonical(center.id)
  if(!centerMap.has(id)||center.id===id)centerMap.set(id,{...center,id})
 }
 const centers=[...centerMap.values()]
 const cashflows=rows(db,'cashflows')
 const buckets=new Map()
 const globalBuckets=new Map()
 const knownCurrencies=new Set(['USD'])
 for(const row of cashflows)knownCurrencies.add(row.currency||'USD')
 for(const center of centers){
  for(const mode of ['paper','live'])for(const currency of knownCurrencies){
   buckets.set(key(center.id,mode,currency),{...empty})
  }
 }
 for(const row of cashflows){
  const currency=row.currency||'USD'
  const centerId=canonical(row.center_id)
  for(const mode of ['paper','live']){
   if(!buckets.has(key(centerId,mode,currency)))buckets.set(key(centerId,mode,currency),{...empty})
  }
  const centerBucket=buckets.get(key(centerId,row.mode,currency))
  addMoney(centerBucket,row)
  const globalKey=`${row.mode}|${currency}`
  if(!globalBuckets.has(globalKey))globalBuckets.set(globalKey,{...empty})
  addMoney(globalBuckets.get(globalKey),row)
 }
 const entries=[]
 for(const center of centers){
  for(const mode of ['paper','live'])for(const currency of knownCurrencies){
   const bucket=buckets.get(key(center.id,mode,currency))||{...empty}
   entries.push({centerId:center.id,centerName:center.name,mode,currency,...present(bucket)})
  }
 }
 const totals=[]
 for(const mode of ['paper','live'])for(const currency of knownCurrencies){
  totals.push({mode,currency,...present(globalBuckets.get(`${mode}|${currency}`)||{...empty})})
 }
 return {generatedAt:new Date().toISOString(),entries,totals,operatingKinds:[...operatingKinds],excludedCapitalKinds:['deposit','withdrawal','transfer']}
}
