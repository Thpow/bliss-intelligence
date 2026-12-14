import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openLedger,upsertCenter,upsertOrder} from '../ledger/index.mjs'
import {pipelineStatus,readHeartbeats,recordHeartbeat} from '../pipeline/status.mjs'

const fileTest=fn=>{
 const dir=mkdtempSync(join(tmpdir(),'bliss-pipeline-'))
 try{fn(dir)}finally{rmSync(dir,{recursive:true,force:true})}
}

test('heartbeat writes atomically and round-trips per desk station',()=>fileTest(dir=>{
 const file=join(dir,'heartbeats.json')
 recordHeartbeat(file,{desk:'PC3',station:'executor',detail:'order ticket open',at:'2026-12-14T06:00:00Z'})
 const read=readHeartbeats(file)
 assert.equal(read.desks.PC3.stations.executor.detail,'order ticket open')
 assert.throws(()=>recordHeartbeat(file,{desk:'PC9',station:'executor'}),/unknown desk/)
}))

test('fresh heartbeats are active, explicit blocked stays blocked, stale heartbeats block',()=>{
 const now=new Date('2026-12-14T06:00:10Z')
 const heartbeats={desks:{PC3:{stations:{
  listener:{at:'2026-12-14T06:00:05Z',state:'active',detail:'listening'},
  grader:{at:'2026-12-14T06:00:05Z',state:'blocked',detail:'rubric failure'},
  filter:{at:'2026-12-14T05:50:00Z',state:'active',detail:'old'}
 }}}}
 const result=pipelineStatus({heartbeats,now}).desks.PC3.stations
 assert.equal(result.listener.state,'active')
 assert.equal(result.grader.state,'blocked')
 assert.equal(result.filter.state,'blocked')
 assert.match(result.filter.detail,/heartbeat stale|old/)
})

test('ledger activity within ten seconds marks execution stations active without fabricating grader state',()=>{
 const dir=mkdtempSync(join(tmpdir(),'bliss-pipeline-'))
 const db=openLedger(join(dir,'ledger.sqlite'))
 try{
  upsertCenter(db,{id:'PC3',name:'Options Desk',source:'test',sourceRef:'center'})
  upsertOrder(db,{id:'order-1',centerId:'PC3',mode:'live',source:'test',sourceRef:'orders',broker:'paper',symbol:'SPY',side:'buy',quantity:1,orderType:'market',status:'unconfirmed',updatedAt:'2026-12-14T06:00:09Z'})
  const result=pipelineStatus({db,now:new Date('2026-12-14T06:00:10Z')}).desks.PC3.stations
  assert.equal(result.executor.state,'active')
  assert.equal(result.listener.state,'active')
  assert.equal(result.grader.state,'idle')
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
})

test('future ledger timestamps are not treated as live runtime evidence',()=>{
 const dir=mkdtempSync(join(tmpdir(),'bliss-pipeline-'))
 const db=openLedger(join(dir,'ledger.sqlite'))
 try{
  upsertCenter(db,{id:'PC4',name:'Kalshi Maker',source:'test',sourceRef:'center'})
  upsertOrder(db,{id:'future-order',centerId:'PC4',mode:'paper',source:'test',sourceRef:'orders',broker:'kalshi',symbol:'KXBTC:yes',side:'buy',quantity:1,orderType:'market',status:'filled',updatedAt:'2027-01-15T00:00:00Z'})
  const result=pipelineStatus({db,now:new Date('2026-12-14T06:00:10Z')}).desks.PC4.stations
  assert.equal(result.executor.state,'idle')
  assert.match(result.executor.detail,/future/)
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
})
