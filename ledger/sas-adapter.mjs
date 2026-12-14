import {upsertAccount,upsertCenter,upsertFill,upsertOrder} from './index.mjs'

const source='sas-geo-intelligence'
const sourceRef='trading-desk/performance/orders.json'

function firstLeg(order){
 return order?.request?.order?.legs?.[0]||order?.response?.placed?.data?.order?.legs?.[0]||{}
}

function contractFor(order){
 return order?.request?.contract||order?.response?.review?.data?.contract||{}
}

function accountNumber(order){
 return order?.request?.order?.account_number||order?.response?.review?.data?.collateral?.cash?.account_number||'unknown'
}

function maskAccount(account){
 const text=String(account||'unknown')
 return `****${text.slice(-4)}`
}

export function sasMode(mode){
 if(mode==='paper')return 'paper'
 if(mode==='robinhood'||mode==='live')return 'live'
 throw Error(`unsupported sas order mode: ${mode}`)
}

function orderType(order){
 const type=order?.request?.order?.type||order?.response?.placed?.data?.order?.type
 return type==='market'?'market':'limit'
}

function numeric(value,fallback=0){
 const parsed=Number(value)
 return Number.isFinite(parsed)?parsed:fallback
}

function fillFee(order){
 return numeric(order?.response?.review?.data?.fees?.total_fee,0)
}

export function sasOrderToLedger(order){
 if(!order||typeof order!=='object')throw Error('order must be an object')
 const leg=firstLeg(order)
 const contract=contractFor(order)
 const account=maskAccount(accountNumber(order))
 const mode=sasMode(order.mode)
 const status=String(order.status||'').toLowerCase()
 const expiration=contract.expiration||leg.expiration_date||'undated'
 const instrument=contract.type||leg.option_type||order.optionType||'option'
 const strike=contract.strike||leg.strike_price||contract.width||'multi'
 const symbol=`${order.underlying} ${expiration} ${strike}${instrument}`.replace(/\s+/g,' ')
 return {
  account:{
   id:`sas-${order.broker||'broker'}-${account}`,
   centerId:'pc3',mode,source,sourceRef,
   broker:order.broker||'unknown',name:`${order.broker||'broker'} ${account}`
  },
  order:{
   id:order.id,centerId:'pc3',mode,source,sourceRef,
   accountId:`sas-${order.broker||'broker'}-${account}`,
   broker:order.broker||'unknown',symbol,
   side:leg.side==='sell'?'sell':'buy',quantity:numeric(order.quantity,0),orderType:orderType(order),
   limitPrice:order.limitPrice??null,status,theoryId:null,
   placedAt:order.createdAt,updatedAt:order.updatedAt,
   raw:order
  },
  fill:status==='filled'?{
   id:`sas-fill-${order.id}`,centerId:'pc3',mode,source,sourceRef,
   orderId:order.id,price:numeric(order.limitPrice),quantity:numeric(order.quantity,0),fee:fillFee(order),
   filledAt:order.updatedAt||order.createdAt,
   raw:{inferredFromOrderStatus:true,orderId:order.id}
  }:null
 }
}

export function importSasOrders(db,orders,{centerId='pc3'}={}){
 if(!Array.isArray(orders))throw Error('orders must be an array')
 upsertCenter(db,{id:centerId,name:'PC3 — Options Desk',source,sourceRef})
 const summary={orders:0,fills:0,statuses:{},modes:{}}
 db.exec('BEGIN IMMEDIATE')
 try{
  for(const input of orders){
   const converted=sasOrderToLedger(input)
   converted.account.centerId=centerId
   converted.order.centerId=centerId
   if(converted.fill)converted.fill.centerId=centerId
   upsertAccount(db,converted.account)
   upsertOrder(db,converted.order)
   if(converted.fill){
    upsertFill(db,converted.fill)
    summary.fills+=1
   }
   summary.orders+=1
   summary.statuses[converted.order.status]=(summary.statuses[converted.order.status]||0)+1
   summary.modes[converted.order.mode]=(summary.modes[converted.order.mode]||0)+1
  }
  db.exec('COMMIT')
 }catch(error){
  db.exec('ROLLBACK')
  throw error
 }
 return summary
}

function compareRows(localOrders,truthOrders){
 const local=new Map(localOrders.map(order=>[order.id,order]))
 const truth=new Map((truthOrders||[]).map(order=>[order.id,order]))
 const diffs=[]
 for(const [id,remote] of truth){
  const localOrder=local.get(id)
  if(!localOrder){
   diffs.push({orderId:id,kind:'missing_in_ledger',brokerStatus:remote.status,ledgerStatus:null})
   continue
  }
  const remoteMode=sasMode(remote.mode)
  if(localOrder.status!==remote.status||localOrder.mode!==remoteMode){
   diffs.push({orderId:id,kind:'status_or_mode_mismatch',brokerStatus:remote.status,ledgerStatus:localOrder.status,brokerMode:remoteMode,ledgerMode:localOrder.mode})
  }
 }
 for(const [id,localOrder] of local){
  if(!truth.has(id))diffs.push({orderId:id,kind:'missing_in_broker_truth',brokerStatus:null,ledgerStatus:localOrder.status})
 }
 return diffs
}

export function reconcileSasStatus(db,statusPayload){
 const localOrders=db.prepare("SELECT id,status,mode FROM orders WHERE center_id='pc3' AND source=? AND source_ref=?").all(source,sourceRef)
 const truthOrders=statusPayload?.state?.orders||statusPayload?.orders||[]
 const truth=truthOrders
 return {
  checkedAt:new Date().toISOString(),
  localCount:localOrders.length,
  brokerTruthCount:truth.length,
  diffs:compareRows(localOrders,truth)
 }
}
