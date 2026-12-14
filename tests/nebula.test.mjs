import test from 'node:test'
import assert from 'node:assert/strict'
import {nebulaReport,projectMany,spiralPoint,torusPoint} from '../nebula.mjs'

const orders=[
 {trade_id:'a',ticker:'KXBTC15M-SIM-0',side:'yes',count:2,price_cents:'40',fee_cents:'2',timestamp:1800000000},
 {trade_id:'b',ticker:'KXBTC15M-SIM-0',side:'no',count:1,price_cents:'55',fee_cents:'1',timestamp:1800000060}
]
test('nebula derives 15m crypto points and daily pnl loops',()=>{
 const report=nebulaReport({orders,cashflows:[{kind:'pnl',amount:-3.65,occurred_at:new Date(1800000000*1000).toISOString()},{kind:'pnl',amount:2,occurred_at:new Date((1800000000+86400)*1000).toISOString()},{kind:'fee',amount:-9,occurred_at:new Date((1800000000+172800)*1000).toISOString()}]})
 assert.equal(report.points.length,2)
 assert.equal(report.points[0].notionalUsd,.8)
 assert.equal(report.summary.realizedPnlUsd,-1.65)
 assert.equal(report.days.length,2)
 assert.equal(report.days[1].pointCount,0)
 assert.equal(report.days[1].pnlUsd,2)
 const torus=torusPoint(report.points[0],{width:600,height:500})
 const spiral=spiralPoint(report.points[0],{width:600,height:500,dayIndex:0,dayCount:1})
 assert.ok(Number.isFinite(torus.x)&&Number.isFinite(torus.y))
 assert.ok(Number.isFinite(spiral.x)&&Number.isFinite(spiral.y))
 const day0=spiralPoint({at:1800000000*1000},{width:600,height:500,dayIndex:0,dayCount:2})
 const day1=spiralPoint({at:(1800000000+86400)*1000},{width:600,height:500,dayIndex:1,dayCount:2})
 assert.ok(day1.radius>day0.radius)
 const packed=spiralPoint({at:(1800000000+7*86400+6*3600)*1000},{width:300,height:500,dayIndex:7,dayCount:8})
 assert.ok(packed.x<=300&&packed.x>=0,`packed x ${packed.x}`)
})
test('5k hand-projected points stay in animation-frame budget',()=>{
 const many=Array.from({length:5000},(_,index)=>({...orders[0],trade_id:String(index),timestamp:1800000000+index,index}))
 const start=performance.now()
 for(let frame=0;frame<60;frame++)projectMany(many,torusPoint,{width:900,height:700,rotation:frame/60})
 const elapsed=(performance.now()-start)/60
 assert.ok(elapsed<8,`mean frame projection ${elapsed}ms`)
})
