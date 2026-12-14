import {createHash} from 'node:crypto'
import {basename} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {upsertAccount,upsertCashflow,upsertCenter,upsertFill,upsertOrder} from './index.mjs'

const source='compositum-evolute'
const centerId='PC4'

function cents(value){
 const parsed=Number(value)
 return Number.isFinite(parsed)?parsed/100:0
}

function isoSeconds(seconds){
 return new Date(Number(seconds)*1000).toISOString()
}

function stableId(prefix,value){
 return `${prefix}-${createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0,24)}`
}

function modeFromRun(run){
 return run?.source==='live'?'live':'paper'
}

function ensureCenterAndAccount(db,mode,sourceRef){
 upsertCenter(db,{id:centerId,name:'PC4 — Kalshi Maker',source,sourceRef})
 upsertAccount(db,{id:`mooney-${mode}`,centerId,mode,source,sourceRef,broker:'kalshi',name:`mooney ${mode}`})
}

function importPaperExecution(db,record,mode,sourceRef,summary){
 if(record.type!=='paper_fill')return
 const key={...record,sourceRef}
 const orderId=stableId('mooney-paper-order',key)
 const side=record.side==='no'?'no':'yes'
 upsertOrder(db,{
  id:orderId,centerId,mode,source,sourceRef,accountId:`mooney-${mode}`,broker:'kalshi',
  symbol:`${record.ticker}:${side}`,side:'buy',quantity:Number(record.count),orderType:'market',status:'filled',
  placedAt:isoSeconds(record.timestamp),updatedAt:isoSeconds(record.timestamp),raw:record
 })
 upsertFill(db,{
  id:stableId('mooney-paper-fill',key),centerId,mode,source,sourceRef,orderId,
  price:cents(record.price_cents),quantity:Number(record.count),fee:cents(record.fee_cents),filledAt:isoSeconds(record.timestamp),raw:record
 })
 summary.orders+=1
 summary.fills+=1
}

function importBenchmarkCashflow(db,record,mode,sourceRef,summary){
 const realized=Number(record.realized_pnl_cents)
 if(!Number.isFinite(realized))return
 upsertCashflow(db,{
  id:stableId('mooney-benchmark-pnl',{sourceRef,mode,realized:record.realized_pnl_cents,finishedAt:record.finished_at}),
  centerId,mode,source,sourceRef,accountId:`mooney-${mode}`,amount:realized/100,kind:'pnl',occurredAt:isoSeconds(record.finished_at||record.started_at||Date.now()/1000),raw:{
   realized_pnl_cents:record.realized_pnl_cents,equity_cents:record.equity_cents,initial_cash_cents:record.initial_cash_cents,settlement_count:record.settlement_count
  }
 })
 summary.cashflows+=1
 summary.realizedPnlCents=(summary.realizedPnlCents||0)+realized
 summary.benchmarks+=1
}

function importLiveFill(db,record,sourceRef,summary){
 const data=record.data||{}
 const symbol=`${data.ticker}:${data.side}`
 const order=db.prepare("SELECT id,limit_price FROM orders WHERE center_id='PC4' AND mode='live' AND symbol=? ORDER BY updated_at DESC LIMIT 1").get(symbol)
 if(!order||!(order.limit_price>0)||!(Number(data.count)>0))return
 const key={type:'live_fill',data,sourceRef}
 upsertFill(db,{
  id:stableId('mooney-live-fill',key),centerId,mode:'live',source,sourceRef,orderId:order.id,
  price:order.limit_price,quantity:Number(data.count),fee:0,filledAt:isoSeconds(record.received_at),raw:{...data,priceInferredFromOrderLimit:true}
 })
 summary.fills+=1
}

export function importMooneyJournal(db,records,{sourceRef='journal.jsonl'}={}){
 if(!Array.isArray(records))throw Error('journal records must be an array')
 const run=records.find(record=>record.kind==='run')
 const mode=modeFromRun(run)
 ensureCenterAndAccount(db,mode,sourceRef)
 const summary={mode,orders:0,fills:0,cashflows:0,benchmarks:0,realizedPnlCents:0}
 db.exec('BEGIN IMMEDIATE')
 try{
  for(const record of records){
   if(record.kind==='execution')importPaperExecution(db,record,mode,sourceRef,summary)
   if(record.kind==='input'&&record.type==='live_fill')importLiveFill(db,record,sourceRef,summary)
   if(record.kind==='summary'||record.kind==='live_summary')importBenchmarkCashflow(db,record,mode,sourceRef,summary)
  }
  db.exec('COMMIT')
 }catch(error){
  db.exec('ROLLBACK')
  throw error
 }
 return summary
}

function liveStatus(state){
 return {pending:'queued',acknowledged:'confirmed',unknown:'unconfirmed',cancel_requested:'queued',terminal:'confirmed',rejected:'rejected'}[state]||'unconfirmed'
}

export function importMooneyLiveState(db,sqliteFile,{sourceRef=basename(sqliteFile)}={}){
 const stateDb=new DatabaseSync(sqliteFile,{readOnly:true})
 try{
  ensureCenterAndAccount(db,'live',sourceRef)
  const rows=stateDb.prepare('SELECT client_id,state,order_id,quote,created_at FROM intents').all()
  const summary={mode:'live',orders:0,fills:0,cashflows:0,benchmarks:0,realizedPnlCents:0}
  db.exec('BEGIN IMMEDIATE')
  try{
   for(const row of rows){
    const quote=JSON.parse(row.quote)
    upsertOrder(db,{
     id:String(row.order_id||row.client_id),centerId,mode:'live',source,sourceRef,accountId:'mooney-live',broker:'kalshi',
     symbol:`${quote.ticker}:${quote.side}`,side:'buy',quantity:Number(quote.count),orderType:'limit',limitPrice:cents(quote.price),status:liveStatus(row.state),
     placedAt:isoSeconds(row.created_at),updatedAt:isoSeconds(row.created_at),raw:{clientId:row.client_id,state:row.state,quote}
    })
    summary.orders+=1
   }
   db.exec('COMMIT')
  }catch(error){
   db.exec('ROLLBACK')
   throw error
  }
  return summary
 }finally{
  stateDb.close()
 }
}

export function mooneySettlementPnlCents(db,mode){
 const rows=db.prepare("SELECT amount FROM cashflows WHERE center_id='PC4' AND mode=? AND kind='pnl'").all(mode)
 return rows.reduce((sum,row)=>sum+row.amount*100,0)
}
