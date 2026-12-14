import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openLedger,upsertCenter,upsertOrder} from '../ledger/index.mjs'
import {budgetStatus,orderCost} from '../ledger/budgets.mjs'

function ledgerTest(fn){
 const dir=mkdtempSync(join(tmpdir(),'bliss-budget-'))
 const db=openLedger(join(dir,'ledger.sqlite'))
 try{fn(db)}finally{db.close();rmSync(dir,{recursive:true,force:true})}
}
function seed(db){
 upsertCenter(db,{id:'PC3',name:'Options Desk',source:'test',sourceRef:'center'})
 upsertCenter(db,{id:'PC4',name:'Kalshi Maker',source:'test',sourceRef:'center'})
}
function order(id,over={}){
 return {id,centerId:'PC3',mode:'live',source:'test',sourceRef:'orders',broker:'robinhood',symbol:'SPY 2026-12-31 600.0000call',side:'buy',quantity:1,orderType:'limit',limitPrice:1,status:'unconfirmed',placedAt:'2026-12-14T15:00:00Z',updatedAt:'2026-12-14T15:00:00Z',...over}
}

test('option order cost uses the option multiplier and explicit premium when present',()=>{
 assert.equal(orderCost({quantity:2,limit_price:1.25,broker:'robinhood',symbol:'SPY call',raw_json:'{}'}),250)
 assert.equal(orderCost({quantity:1,limit_price:1,broker:'kalshi',symbol:'KXBTC:yes',raw_json:'{"price_cents":"40"}'}),0.4)
})

test('budget usage matches ledger orders, cap breaches become could-not-afford cards, skips match filter rejections',()=>ledgerTest(db=>{
 seed(db)
 upsertOrder(db,order('one'))
 upsertOrder(db,order('two',{limitPrice:2.6,placedAt:'2026-12-14T16:00:00Z',updatedAt:'2026-12-14T16:00:00Z'}))
 upsertOrder(db,order('cancelled',{status:'cancelled',limitPrice:9}))
 upsertOrder(db,order('reject',{status:'rejected',raw:{reason:'per-trade cap'}}))
 const result=budgetStatus(db,{now:new Date('2026-12-14T20:00:00Z')}).centers.PC3.modes.live
 assert.equal(result.used,360)
 assert.equal(result.remaining,90)
 assert.equal(result.trades.length,2)
 assert.equal(result.couldntAfford.length,1)
 assert.equal(result.skippedCount,1)
 assert.equal(result.filterRejectionCount,result.skippedCount)
 assert.equal(result.skipped[0].reason,'per-trade cap')
}))

test('paper and live budget counters stay separate',()=>ledgerTest(db=>{
 seed(db)
 upsertOrder(db,order('live-order'))
 upsertOrder(db,order('paper-order',{mode:'paper'}))
 const center=budgetStatus(db,{now:new Date('2026-12-14T20:00:00Z')}).centers.PC3.modes
 assert.equal(center.live.used,100)
 assert.equal(center.paper.used,100)
 assert.equal(center.live.trades.length,1)
 assert.equal(center.paper.trades.length,1)
}))
