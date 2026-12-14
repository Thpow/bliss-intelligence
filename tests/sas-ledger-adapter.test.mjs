import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openLedger,rows} from '../ledger/index.mjs'
import {importSasOrders,reconcileSasStatus} from '../ledger/sas-adapter.mjs'

function sasOrder(index,status){
 const close=status==='unconfirmed'
 return {
  id:`order-${index}`,refId:`ref-${index}`,signalId:`signal-${index}`,broker:'robinhood',underlying:'XLE',optionType:'call',strategy:close?'exit_agent_cleanup':'long_call',quantity:1,limitPrice:0.71,estimatedPremiumUsd:71,status,mode:'robinhood',thesis:'fixture',
  request:{order:{legs:[{side:close?'sell':'buy',option_id:`option-${index}`,ratio_quantity:1,position_effect:close?'close':'open'}],type:'limit',price:'0.71',quantity:'1',chain_symbol:'XLE',account_number:'123456789'},contract:{type:'call',strike:'65.0000',expiration:'2026-12-31',instrumentId:`option-${index}`}},
  response:{review:{data:{fees:{total_fee:'0.04'}}}},
  error:null,createdAt:`2026-11-30T13:${String(index%60).padStart(2,'0')}:00.000Z`,updatedAt:`2026-11-30T14:${String(index%60).padStart(2,'0')}:00.000Z`
 }
}

export function historicalFixture(){
 return Array.from({length:32},(_,index)=>sasOrder(index+1,index<3?'cancelled':index<18?'unconfirmed':'filled'))
}

function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'bliss-sas-ledger-'))
 const db=openLedger(join(dir,'ledger.sqlite'))
 try{fn(db,dir)}finally{db.close();rmSync(dir,{recursive:true,force:true})}
}

test('historical sas orders import idempotently with correct statuses and modes',()=>fixture(db=>{
 const orders=historicalFixture()
 const first=importSasOrders(db,orders)
 const second=importSasOrders(db,orders)
 assert.deepEqual(first.statuses,{cancelled:3,unconfirmed:15,filled:14})
 assert.deepEqual(second.statuses,{cancelled:3,unconfirmed:15,filled:14})
 assert.deepEqual(first.modes,{live:32})
 assert.equal(rows(db,'orders').length,32)
 assert.equal(rows(db,'fills').length,14)
 assert.equal(rows(db,'accounts').length,1)
 assert.equal(rows(db,'centers')[0].id,'pc3')
 for(const row of rows(db,'orders')){
  assert.equal(row.center_id,'pc3')
  assert.equal(row.mode,'live')
  assert.equal(row.source,'sas-geo-intelligence')
  assert.equal(row.source_ref,'trading-desk/performance/orders.json')
 }
}))

test('reconciliation reports broker truth differences for the operator',()=>fixture(db=>{
 const orders=historicalFixture()
 importSasOrders(db,orders)
 const truth=orders.map(order=>({...order}))
 truth[0]={...truth[0],status:'filled'}
 truth.push({...sasOrder(99,'filled')})
 const report=reconcileSasStatus(db,{state:{orders:truth}})
 assert.equal(report.localCount,32)
 assert.equal(report.brokerTruthCount,33)
 assert.ok(report.diffs.some(diff=>diff.kind==='status_or_mode_mismatch'&&diff.orderId==='order-1'))
 assert.ok(report.diffs.some(diff=>diff.kind==='missing_in_ledger'&&diff.orderId==='order-99'))
}))

test('CLI imports orders and writes the reconciliation report without secrets',()=>{
 const dir=mkdtempSync(join(tmpdir(),'bliss-sas-cli-'))
 try{
  const ordersFile=join(dir,'orders.json')
  const ledgerFile=join(dir,'ledger.sqlite')
  const reportFile=join(dir,'operator-report.json')
  const orders=historicalFixture()
  writeFileSync(ordersFile,JSON.stringify(orders))
  writeFileSync(join(dir,'status.json'),JSON.stringify({state:{orders}}))
  const output=execFileSync(process.execPath,['tools/import-sas-ledger.mjs',`--orders=${ordersFile}`,`--ledger=${ledgerFile}`,`--status-json=${join(dir,'status.json')}`,`--operator-out=${reportFile}`],{cwd:new URL('..',import.meta.url).pathname,encoding:'utf8'})
  const result=JSON.parse(output)
  assert.equal(result.summary.orders,32)
  assert.equal(result.ledgerCounts.orders,32)
  assert.equal(result.reconciliation.diffCount,0)
  const report=JSON.parse(readFileSync(reportFile,'utf8'))
  assert.equal(report.diffs.length,0)
  assert.ok(!readFileSync(reportFile,'utf8').includes('123456789'))
 }finally{rmSync(dir,{recursive:true,force:true})}
})
