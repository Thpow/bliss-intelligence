import test from 'node:test'
import assert from 'node:assert/strict'
import {validateContract} from '../contracts/index.mjs'

const status={
 config:{mode:'robinhood',autonomyEnabled:false,exitMode:'live',maxPremiumUsd:200,maxDailyPremiumUsd:450,maxOpenPositions:6,maxContractsPerSignal:1,maxSpreadPercent:25,minOpenInterest:50},
 state:{connectionStatus:'connected',buyingPower:1788.63,buyingPowerUpdatedAt:'2026-12-19T06:00:00Z',openPositions:1,portfolioReadComplete:true,orders:[],audit:[],lastError:null,updatedAt:'2026-12-19T06:00:00Z'},
 shadowRuntime:{currentlyDegraded:false,coverageLossObserved:false,status:'healthy'}
}
const positions={
 exitMode:'live',rules:{stopLossPct:50,takeProfitPct:400,minDte:7,spreadCapturePct:80},portfolioReadComplete:true,positionOrderLineageIssues:[],positions:[],unmanaged:[],workingOrders:[],
 spreads:[{groupId:'spread-1',theoryId:'T-2026-060',symbol:'XLE',optionType:'call',expiration:'2027-01-15',longStrike:61,shortStrike:65,units:1,costBasisPerUnit:74,valuePerUnit:83,pnlPct:12.1,dte:27}]
}
const orders={
 count:2,
 orders:[
  {id:'order-filled',broker:'robinhood',underlying:'XLE',optionType:'call',strategy:'long_call_spread',quantity:1,status:'filled',mode:'robinhood',theoryId:'T-2026-060'},
  {id:'order-working',broker:'robinhood',underlying:'IBIT',optionType:'put',strategy:'long_put_spread',quantity:1,status:'working',mode:'robinhood',theoryId:null}
 ]
}
const registry={
 count:1,
 theories:[{theory_id:'T-2026-097',version:2,state:'armed',direction:'bearish',underlying:'IBIT',structure:{kind:'long_put_spread',legs:[{side:'buy',strike:23},{side:'sell',strike:22}],quantity:1,expiration:'2027-01-15'},trigger:{conditions:[{kind:'two_completed_15m_closes'}]},invalidation:{conditions:['hard_expiry']},constraints:{quantity:1},confidence:0.72,created_at:'2026-12-19T04:20:09Z',updated_at:'2026-12-19T04:20:12Z'}]
}

test('WWV execution status, positions, and registry fixtures pass contracts',()=>{
 for(const [name,payload] of [['WwvExecutionStatus',status],['WwvExecutionPositions',positions],['WwvTheoryRegistry',registry],['WwvExecutionOrders',orders]]){
  const result=validateContract(name,payload)
  assert.equal(result.valid,true,`${name}: ${result.errors.join('; ')}`)
 }
})

test('WWV contracts reject missing truth fields and malformed registry identity',()=>{
 const badStatus=structuredClone(status)
 delete badStatus.state.portfolioReadComplete
 assert.equal(validateContract('WwvExecutionStatus',badStatus).valid,false)
 const badPositions=structuredClone(positions)
 delete badPositions.positionOrderLineageIssues
 assert.equal(validateContract('WwvExecutionPositions',badPositions).valid,false)
 const badRegistry=structuredClone(registry)
 badRegistry.theories[0].theory_id='bad-id'
 assert.equal(validateContract('WwvTheoryRegistry',badRegistry).valid,false)
})

test('WWV contracts reject impossible autonomy/type states rather than coercing them',()=>{
 const badStatus=structuredClone(status)
 badStatus.config.autonomyEnabled='false'
 assert.equal(validateContract('WwvExecutionStatus',badStatus).valid,false)
 const badPositions=structuredClone(positions)
 badPositions.portfolioReadComplete='true'
 assert.equal(validateContract('WwvExecutionPositions',badPositions).valid,false)
 const badRegistry=structuredClone(registry)
 badRegistry.theories[0].state='active'
 assert.equal(validateContract('WwvTheoryRegistry',badRegistry).valid,false)
})


test('WWV execution orders reject malformed status and missing identity',()=>{
 const bad=structuredClone(orders)
 bad.orders[0].status='active'
 assert.equal(validateContract('WwvExecutionOrders',bad).valid,false)
 const missing=structuredClone(orders)
 delete missing.orders[0].id
 assert.equal(validateContract('WwvExecutionOrders',missing).valid,false)
})
