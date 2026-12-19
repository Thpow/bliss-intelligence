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
const registry={
 count:1,
 theories:[{theory_id:'T-2026-097',version:2,state:'armed',direction:'bearish',underlying:'IBIT',structure:{kind:'long_put_spread',legs:[{side:'buy',strike:23},{side:'sell',strike:22}],quantity:1,expiration:'2027-01-15'},trigger:{conditions:[{kind:'two_completed_15m_closes'}]},invalidation:{conditions:['hard_expiry']},constraints:{quantity:1},confidence:0.72,created_at:'2026-12-19T04:20:09Z',updated_at:'2026-12-19T04:20:12Z'}]
}

test('consistent WWV truth passes migration reconciliation',()=>{
 const result=reconcileWwvTruth({status,positions,registry})
 assert.deepEqual(result.errors,[])
 assert.equal(result.passed,true)
 assert.equal(result.checks.positionCounts.reconstructedTotal,1)
 assert.equal(result.checks.workingOrderCounts.positions,1)
})

test('reconciliation rejects mismatched open positions and working orders',()=>{
 const badStatus=structuredClone(status)
 badStatus.state.openPositions=2
 badStatus.state.orders.push({status:'working'})
 const errors=reconcileWwvTruth({status:badStatus,positions,registry}).errors.join('\n')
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
 const errors=reconcileWwvTruth({status:badStatus,positions:badPositions,registry}).errors.join('\n')
 assert.match(errors,/autonomyEnabled is not false/)
 assert.match(errors,/portfolioReadComplete mismatch|portfolio read is incomplete/)
 assert.match(errors,/lineage issues/)
})

test('reconciliation rejects duplicate theory versions',()=>{
 const badRegistry=structuredClone(registry)
 badRegistry.count=2
 badRegistry.theories.push(structuredClone(badRegistry.theories[0]))
 const errors=reconcileWwvTruth({status,positions,registry:badRegistry}).errors.join('\n')
 assert.match(errors,/duplicate registry theory version/)
})
