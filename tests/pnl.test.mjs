import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openLedger,upsertCenter,upsertCashflow} from '../ledger/index.mjs'
import {centerPnl} from '../ledger/pnl.mjs'

function ledgerTest(fn){
 const dir=mkdtempSync(join(tmpdir(),'bliss-pnl-'))
 const db=openLedger(join(dir,'ledger.sqlite'))
 try{fn(db)}finally{db.close();rmSync(dir,{recursive:true,force:true})}
}
function cashflow(id,over={}){
 return {id,centerId:'PC3',mode:'live',source:'test',sourceRef:'cashflows',amount:0,kind:'pnl',occurredAt:'2026-12-14T00:00:00Z',...over}
}

test('center P&L reconciles operating ledger cashflows to the cent',()=>ledgerTest(db=>{
 upsertCenter(db,{id:'PC3',name:'Options Desk',source:'test',sourceRef:'center'})
 upsertCashflow(db,cashflow('win',{amount:10.01,kind:'pnl'}))
 upsertCashflow(db,cashflow('loss',{amount:-2.02,kind:'pnl'}))
 upsertCashflow(db,cashflow('cost',{amount:-1.99,kind:'fee'}))
 upsertCashflow(db,cashflow('deposit',{amount:100,kind:'deposit'}))
 const row=centerPnl(db).entries.find(entry=>entry.centerId==='PC3'&&entry.mode==='live')
 assert.equal(row.revenue,10.01)
 assert.equal(row.cost,4.01)
 assert.equal(row.net,6)
 assert.equal(row.capitalNet,100)
 assert.equal(row.reconciles,true)
 assert.equal(Math.round((row.revenue-row.cost)*100),Math.round(row.net*100))
}))

test('paper and live center P&L stay separated and global totals roll up by mode',()=>ledgerTest(db=>{
 upsertCenter(db,{id:'PC4',name:'Kalshi Maker',source:'test',sourceRef:'center'})
 upsertCashflow(db,cashflow('paper-win',{centerId:'PC4',mode:'paper',amount:5,kind:'pnl'}))
 upsertCashflow(db,cashflow('live-loss',{centerId:'PC4',mode:'live',amount:-3,kind:'pnl'}))
 const result=centerPnl(db)
 const rows=Object.fromEntries(result.entries.filter(entry=>entry.centerId==='PC4').map(entry=>[entry.mode,entry]))
 assert.equal(rows.paper.net,5)
 assert.equal(rows.live.net,-3)
 const totals=Object.fromEntries(result.totals.map(entry=>[entry.mode,entry]))
 assert.equal(totals.paper.net,5)
 assert.equal(totals.live.net,-3)
}))

test('legacy lowercase center ids roll into canonical uppercase centers',()=>ledgerTest(db=>{
 upsertCenter(db,{id:'pc4',name:'Legacy Kalshi Maker',source:'test',sourceRef:'center'})
 upsertCenter(db,{id:'PC4',name:'Kalshi Maker',source:'test',sourceRef:'center'})
 upsertCashflow(db,cashflow('legacy-cost',{centerId:'pc4',mode:'paper',amount:-1.25,kind:'fee'}))
 const rows=centerPnl(db).entries.filter(entry=>entry.centerId==='PC4')
 assert.equal(rows.length,2)
 assert.equal(rows.find(entry=>entry.mode==='paper').cost,1.25)
}))
