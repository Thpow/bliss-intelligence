import test from 'node:test'
import assert from 'node:assert/strict'
import {reconcileWwvTruth} from '../tools/verify-wwv-unification-reconciliation.mjs'

const status={
 config:{mode:'robinhood',autonomyEnabled:false,exitMode:'live',maxPremiumUsd:200,maxDailyPremiumUsd:450,maxOpenPositions:6,maxContractsPerSignal:1,maxSpreadPercent:25,minOpenInterest:50},
 state:{connectionStatus:'connected',buyingPower:1788.63,buyingPowerUpdatedAt:'2026-12-19T06:00:00Z',openPositions:1,portfolioReadComplete:true,orders:[{status:'filled'},{status:'working'}],audit:[],lastError:null,updatedAt:'2026-12-19T06:00:00Z'},
 shadowRuntime:{currentlyDegraded:false,coverageLossObserved:false,status:'healthy'}
}
const positions={
 exitMode:'live',rules:{stopLossPct:50,takeProfitPct:400,minDte:7,spreadCapturePct:80},portfolioReadComplete:true,positionOrderLineageIssues:[],positions:[],unmanaged:[],workingOrders:[{id:'working-1'}],
 spreads:[{groupId:'spread-1',theoryId:'T-2026-060',symbol:'XLE',optionType:'call',expiration:'2027-01-15',longStrike:61,shortStrike:65,units:1,costBasisPerUnit:74,valuePerUnit:83,pnlPct:12.1,dte:27}]
}
const orders={
 count:2,
 orders:[
  {id:'order-filled',broker:'robinhood',underlying:'XLE',optionType:'call',strategy:'long_call_spread',quantity:1,status:'filled',mode:'robinhood'},
  {id:'order-working',broker:'robinhood',underlying:'IBIT',optionType:'put',strategy:'long_put_spread',quantity:1,status:'working',mode:'robinhood'}
 ]
}
const registry={
 count:1,
 theories:[{theory_id:'T-2026-097',version:2,state:'armed',direction:'bearish',underlying:'IBIT',structure:{kind:'long_put_spread',legs:[{side:'buy',strike:23},{side:'sell',strike:22}],quantity:1,expiration:'2027-01-15'},trigger:{conditions:[{kind:'two_completed_15m_closes'}]},invalidation:{conditions:['hard_expiry']},constraints:{quantity:1},confidence:0.72,created_at:'2026-12-19T04:20:09Z',updated_at:'2026-12-19T04:20:12Z'}]
}

test('consistent WWV truth passes migration reconciliation',()=>{
 const result=reconcileWwvTruth({status,positions,registry,orders,now:'2026-12-19T06:00:30Z'})
 assert.deepEqual(result.errors,[])
 assert.equal(result.passed,true)
 assert.equal(result.checks.positionCounts.reconstructedTotal,1)
 assert.equal(result.checks.workingOrderCounts.positions,1)
})

test('reconciliation rejects mismatched open positions and working orders',()=>{
 const badStatus=structuredClone(status)
 badStatus.state.openPositions=2
 badStatus.state.orders.push({status:'working'})
 const errors=reconcileWwvTruth({status:badStatus,positions,registry,orders,now:'2026-12-19T06:00:30Z'}).errors.join('\n')
 assert.match(errors,/open position count mismatch/)
 assert.match(errors,/working order count mismatch/)
})

test('reconciliation rejects incomplete portfolio reads, lineage issues, and autonomy on',()=>{
 const badStatus=structuredClone(status)
 badStatus.config.autonomyEnabled=true
 badStatus.state.portfolioReadComplete=false
 const badPositions=structuredClone(positions)
 badPositions.portfolioReadComplete=false
 badPositions.positionOrderLineageIssues.push({kind:'missing-order'})
 const errors=reconcileWwvTruth({status:badStatus,positions:badPositions,registry,orders,now:'2026-12-19T06:00:30Z'}).errors.join('\n')
 assert.match(errors,/autonomyEnabled is not false/)
 assert.match(errors,/portfolioReadComplete mismatch|portfolio read is incomplete/)
 assert.match(errors,/lineage issues/)
})

test('reconciliation rejects duplicate theory versions',()=>{
 const badRegistry=structuredClone(registry)
 badRegistry.count=2
 badRegistry.theories.push(structuredClone(badRegistry.theories[0]))
 const errors=reconcileWwvTruth({status,positions,registry:badRegistry,orders,now:'2026-12-19T06:00:30Z'}).errors.join('\n')
 assert.match(errors,/duplicate registry theory version/)
})


test('reconciliation rejects order ledger count and working-count mismatches',()=>{
 const badOrders=structuredClone(orders)
 badOrders.count=3
 const countErrors=reconcileWwvTruth({status,positions,registry,orders:badOrders,now:'2026-12-19T06:00:30Z'}).errors.join('\n')
 assert.match(countErrors,/order ledger count mismatch/)
 const missingWorking=structuredClone(orders)
 missingWorking.orders=missingWorking.orders.filter(order=>order.status!=='working')
 missingWorking.count=1
 const workingErrors=reconcileWwvTruth({status,positions,registry,orders:missingWorking,now:'2026-12-19T06:00:30Z'}).errors.join('\n')
 assert.match(workingErrors,/ledger=0 positions=1/)
})


test('reconciliation emits sanitized bounded truth evidence without request/response payload nesting',()=>{
 const result=reconcileWwvTruth({status,positions,registry,orders,now:'2026-12-19T06:00:30Z'})
 assert.equal(result.evidence.spreads[0].symbol,'XLE')
 assert.equal(result.evidence.armedTheories[0].theoryId,'T-2026-097')
 assert.equal(result.evidence.recentOrders.length,2)
 assert.equal(Object.hasOwn(result.evidence.recentOrders[0],'request'),false)
 assert.equal(Object.hasOwn(result.evidence.recentOrders[0],'response'),false)
})


test('reconciliation rejects stale torn and duplicate truth rows',()=>{
 const stale=structuredClone(status)
 stale.state.updatedAt='2026-12-19T05:00:00Z'
 const staleErrors=reconcileWwvTruth({status:stale,positions,registry,orders,now:'2026-12-19T06:00:30Z'}).errors.join('\n')
 assert.match(staleErrors,/stale/)
 const malformedTime=structuredClone(status)
 malformedTime.state.updatedAt='not-a-time'
 assert.match(reconcileWwvTruth({status:malformedTime,positions,registry,orders,now:'2026-12-19T06:00:30Z'}).errors.join('\n'),/updatedAt is missing or malformed/)
 const tornPositions=structuredClone(positions)
 tornPositions.spreads[0].shortStrike=tornPositions.spreads[0].longStrike
 assert.match(reconcileWwvTruth({status,positions:tornPositions,registry,orders,now:'2026-12-19T06:00:30Z'}).errors.join('\n'),/torn\/zero-width/)
 const duplicatePositions=structuredClone(positions)
 duplicatePositions.spreads.push(structuredClone(duplicatePositions.spreads[0]))
 duplicatePositions.positionOrderLineageIssues=[]
 assert.match(reconcileWwvTruth({status,positions:duplicatePositions,registry,orders,now:'2026-12-19T06:00:30Z'}).errors.join('\n'),/duplicate reconstructed spread/)
})
