import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {contractNames,loadValidators,validateContract,writeContractRecord} from '../contracts/index.mjs'

const base={
 schemaVersion:1,
 id:'event-1',
 at:'2026-12-14T05:00:00.000Z',
 centerId:'ops',
 mode:'paper',
 source:'test',
 sourceRef:'test-contract'
}

const valid={
 Signal:{...base,symbol:'SPY',direction:'bullish',confidence:0.75},
 Alert:{...base,severity:'warning',message:'heartbeat stale'},
 AlertLabel:{...base,alertId:'alert-1',label:'true_positive',operator:'operator:test'},
 Theory:{...base,title:'Volatility expansion',hypothesis:'SPY volatility rises after compression',invalidation:'No expansion after five sessions'},
 Grade:{...base,subjectRef:'theory-1',score:82,rubric:'evidence'},
 Order:{...base,broker:'paper',symbol:'SPY',side:'buy',quantity:1,orderType:'limit',limitPrice:1.25,status:'staged'},
 Fill:{...base,orderId:'order-1',price:1.25,quantity:1,fee:0.01},
 JournalEntry:{...base,author:'risk',provenance:'machine',body:'Daily review complete'},
 Deliverable:{...base,title:'Weekly brief',status:'draft'},
 CashFlow:{...base,accountId:'paper-main',amount:-1.25,currency:'USD',kind:'pnl'},
 MemoryEntry:{
  kind:'memory-entry',at:'2026-12-14T05:00:00.000Z',provenance:'machine',body:'memory',
  sourceRefs:['test'],parents:[],prev:null,
  id:'0'.repeat(64),hash:'0'.repeat(64)
 }
}

test('contract registry contains every event contract',()=>{
 assert.deepEqual(contractNames(),['Alert','AlertLabel','CashFlow','Deliverable','Fill','Grade','JournalEntry','MemoryEntry','Order','Signal','Theory','UnifiedControlPlaneActionRequest','UnifiedControlPlaneActionResult','UnifiedExecutionIntent','WwvExecutionOrders','WwvExecutionPositions','WwvExecutionStatus','WwvTheoryRegistry'])
})

test('valid examples pass every schema',()=>{
 const validators=loadValidators()
 for(const [name,payload] of Object.entries(valid)){
  const result=validateContract(name,payload,validators)
  assert.equal(result.valid,true,`${name}: ${result.errors.join('; ')}`)
 }
})

test('missing required mode is rejected for ledger/event contracts',()=>{
 for(const name of Object.keys(valid)){
  if(name==='MemoryEntry')continue
  const payload={...valid[name]}
  delete payload.mode
  const result=validateContract(name,payload)
  assert.equal(result.valid,false,`${name} should require mode`)
  assert.ok(result.errors.some(error=>error.includes('mode')),`${name}: ${result.errors}`)
 }
})

test('sealed memory entries require hash-shaped ids',()=>{
 const payload={...valid.MemoryEntry,id:'not-a-hash'}
 const result=validateContract('MemoryEntry',payload)
 assert.equal(result.valid,false)
})

test('invalid writes are quarantined instead of written',()=>{
 const dir=mkdtempSync(join(tmpdir(),'bliss-contracts-'))
 try{
  const good=writeContractRecord({dir,name:'Signal',payload:valid.Signal,at:valid.Signal.at})
  assert.equal(good.quarantined,false)
  assert.ok(existsSync(join(dir,'Signal.jsonl')))
  const badPayload={...valid.Signal,confidence:2}
  const bad=writeContractRecord({dir,name:'Signal',payload:badPayload,at:valid.Signal.at})
  assert.equal(bad.quarantined,true)
  const quarantine=readFileSync(join(dir,'quarantine','Signal.jsonl'),'utf8')
  assert.match(quarantine,/confidence/)
  assert.equal(readFileSync(join(dir,'Signal.jsonl'),'utf8').trim().split('\n').length,1)
 }finally{
  rmSync(dir,{recursive:true,force:true})
 }
})
