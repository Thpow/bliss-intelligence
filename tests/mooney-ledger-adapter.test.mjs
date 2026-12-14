import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {openLedger,rows} from '../ledger/index.mjs'
import {importMooneyJournal,importMooneyLiveState,mooneySettlementPnlCents} from '../ledger/mooney-adapter.mjs'

function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'bliss-mooney-ledger-'))
 const db=openLedger(join(dir,'ledger.sqlite'))
 try{fn(db,dir)}finally{db.close();rmSync(dir,{recursive:true,force:true})}
}

function paperJournal(){
 return [
  {kind:'run',cash_cents:'100000',source:'public_data_paper'},
  {kind:'execution',type:'paper_fill',timestamp:1765716000,ticker:'KXBTC-TEST',side:'yes',count:10,price_cents:'40',fee_cents:'2',trade_id:'trade-1'},
  {kind:'execution',type:'paper_fill',timestamp:1765716001,ticker:'KXBTC-TEST',side:'no',count:4,price_cents:'45',fee_cents:'1',trade_id:'trade-2'},
  {kind:'summary',started_at:1765716000,finished_at:1765716900,source:'public_data_paper',initial_cash_cents:'100000',equity_cents:'100125',realized_pnl_cents:'125',settlement_count:1}
 ]
}

test('paper journal fills import idempotently and benchmark pnl matches within one cent',()=>fixture(db=>{
 const first=importMooneyJournal(db,paperJournal(),{sourceRef:'paper-run.jsonl'})
 const second=importMooneyJournal(db,paperJournal(),{sourceRef:'paper-run.jsonl'})
 assert.equal(first.mode,'paper')
 assert.equal(second.orders,2)
 assert.equal(rows(db,'orders').length,2)
 assert.equal(rows(db,'fills').length,2)
 assert.equal(rows(db,'cashflows').length,1)
 assert.equal(rows(db,'orders')[0].mode,'paper')
 assert.ok(Math.abs(mooneySettlementPnlCents(db,'paper')-125)<0.01)
}))

test('live journal and live sqlite rows are separated from paper rows',()=>fixture((db,dir)=>{
 importMooneyJournal(db,paperJournal(),{sourceRef:'paper-run.jsonl'})
 importMooneyJournal(db,[
  {kind:'run',cash_cents:'100000',source:'live'},
  {kind:'live_summary',started_at:1765716000,finished_at:1765716900,source:'live',initial_cash_cents:'100000',equity_cents:'99980',realized_pnl_cents:'-20',settlement_count:1}
 ],{sourceRef:'live-run.jsonl'})
 const sqliteFile=join(dir,'live.sqlite3')
 const state=new DatabaseSync(sqliteFile)
 state.exec("CREATE TABLE metadata (id INTEGER PRIMARY KEY CHECK(id=1), schema_version INTEGER NOT NULL CHECK(schema_version=1), identity_hash TEXT NOT NULL)")
 state.exec("CREATE TABLE intents (client_id TEXT PRIMARY KEY NOT NULL, state TEXT NOT NULL, order_id TEXT, quote TEXT NOT NULL, created_at REAL NOT NULL)")
 state.exec("CREATE TABLE audit (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, payload TEXT NOT NULL, created_at REAL NOT NULL)")
 state.exec("CREATE TABLE risk (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL)")
 state.prepare('INSERT INTO intents(client_id,state,order_id,quote,created_at) VALUES (?,?,?,?,?)').run('client-1','acknowledged','order-live-1',JSON.stringify({ticker:'KXBTC-LIVE',side:'yes',price:'41',count:3,queue_ahead:'0',created_at:1765716000,expires_at:1765716005,entry_probability:0.6,is_exit:false}),1765716000)
 state.close()
 const summary=importMooneyLiveState(db,sqliteFile)
 assert.equal(summary.orders,1)
 const liveFill=importMooneyJournal(db,[
  {kind:'run',cash_cents:'100000',source:'live'},
  {kind:'input',type:'live_fill',received_at:1765716002,data:{ticker:'KXBTC-LIVE',side:'yes',count:2,position_count:3}}
 ],{sourceRef:'live-fill-run.jsonl'})
 assert.equal(liveFill.fills,1)
 assert.equal(rows(db,'fills').filter(row=>row.mode==='live').length,1)
 assert.equal(rows(db,'orders').filter(row=>row.mode==='paper').length,2)
 assert.equal(rows(db,'orders').filter(row=>row.mode==='live').length,1)
 assert.ok(Math.abs(mooneySettlementPnlCents(db,'paper')-125)<0.01)
 assert.ok(Math.abs(mooneySettlementPnlCents(db,'live')+20)<0.01)
}))

test('live sqlite import is idempotent',()=>fixture((db,dir)=>{
 const sqliteFile=join(dir,'live.sqlite3')
 const state=new DatabaseSync(sqliteFile)
 state.exec("CREATE TABLE intents (client_id TEXT PRIMARY KEY NOT NULL, state TEXT NOT NULL, order_id TEXT, quote TEXT NOT NULL, created_at REAL NOT NULL)")
 state.prepare('INSERT INTO intents(client_id,state,order_id,quote,created_at) VALUES (?,?,?,?,?)').run('client-1','unknown',null,JSON.stringify({ticker:'KXBTC-LIVE',side:'no',price:'55',count:1,queue_ahead:'0',created_at:1765716000,expires_at:1765716005}),1765716000)
 state.close()
 importMooneyLiveState(db,sqliteFile)
 importMooneyLiveState(db,sqliteFile)
 assert.equal(rows(db,'orders').length,1)
 assert.equal(rows(db,'orders')[0].status,'unconfirmed')
}))
