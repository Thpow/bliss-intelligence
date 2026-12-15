import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openLedger,rows,upsertAccount,upsertCashflow,upsertCenter,upsertFill,upsertOrder,upsertPosition} from '../ledger/index.mjs'

function ledgerTest(fn){
 const dir=mkdtempSync(join(tmpdir(),'bliss-ledger-'))
 const db=openLedger(join(dir,'ledger.sqlite'))
 try{fn(db)}finally{db.close();rmSync(dir,{recursive:true,force:true})}
}

const center={id:'desk',name:'Trading desk',source:'test',sourceRef:'center'}
const account={id:'acct-paper',centerId:'desk',mode:'paper',source:'test',sourceRef:'account',broker:'paper',name:'main'}

test('ledger migration paths are decoded cross-platform file URLs',()=>{
 const source=readFileSync(new URL('../ledger/index.mjs',import.meta.url),'utf8')
 assert.ok(source.includes("fileURLToPath(new URL('./migrations',import.meta.url))"))
 assert.equal(source.includes("new URL('./migrations',import.meta.url).pathname"),false)
})

test('migrations create the unified ledger tables',()=>ledgerTest(db=>{
 assert.equal(rows(db,'schema_migrations').length,1)
 const tables=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row=>row.name))
 for(const table of ['centers','accounts','orders','fills','positions','cashflows'])assert.ok(tables.has(table),table)
}))

test('opening an existing database does not duplicate migrations',()=>{
 const dir=mkdtempSync(join(tmpdir(),'bliss-ledger-'))
 const file=join(dir,'ledger.sqlite')
 try{
  const first=openLedger(file)
  first.close()
  const second=openLedger(file)
  assert.equal(rows(second,'schema_migrations').length,1)
  second.close()
 }finally{rmSync(dir,{recursive:true,force:true})}
})

function seed(db){
 upsertCenter(db,center)
 upsertAccount(db,account)
}

test('accounts, orders, fills, positions and cashflows carry provenance and upsert idempotently',()=>ledgerTest(db=>{
 seed(db)
 upsertOrder(db,{id:'order-1',centerId:'desk',mode:'paper',source:'test',sourceRef:'order-import',accountId:'acct-paper',broker:'paper',symbol:'SPY',side:'buy',quantity:1,orderType:'limit',limitPrice:1.2,status:'queued',placedAt:'2026-12-14T00:00:00Z'})
 upsertOrder(db,{id:'order-1',centerId:'desk',mode:'paper',source:'test',sourceRef:'order-import',accountId:'acct-paper',broker:'paper',symbol:'SPY',side:'buy',quantity:1,orderType:'limit',limitPrice:1.2,status:'filled',placedAt:'2026-12-14T00:00:00Z',updatedAt:'2026-12-14T00:01:00Z'})
 assert.equal(rows(db,'orders').length,1)
 assert.equal(rows(db,'orders')[0].status,'filled')
 upsertOrder(db,{id:'order-unconfirmed',centerId:'desk',mode:'paper',source:'test',sourceRef:'order-import',broker:'paper',symbol:'SPY',side:'buy',quantity:1,orderType:'limit',status:'unconfirmed'})
 upsertFill(db,{id:'fill-1',centerId:'desk',mode:'paper',source:'test',sourceRef:'fill-import',orderId:'order-1',price:1.2,quantity:1,fee:0.01,filledAt:'2026-12-14T00:00:30Z'})
 upsertPosition(db,{id:'pos-1',centerId:'desk',mode:'paper',source:'test',sourceRef:'position-import',accountId:'acct-paper',symbol:'SPY',quantity:1,averagePrice:1.2})
 upsertCashflow(db,{id:'cash-1',centerId:'desk',mode:'paper',source:'test',sourceRef:'cash-import',accountId:'acct-paper',amount:-1.21,kind:'pnl',occurredAt:'2026-12-14T00:00:30Z'})
 for(const table of ['accounts','orders','fills','positions','cashflows']){
  const row=rows(db,table)[0]
  assert.ok(row.center_id&&row.mode&&row.source&&row.source_ref,table)
 }
}))

test('paper and live rows coexist independently',()=>ledgerTest(db=>{
 seed(db)
 upsertAccount(db,{...account,id:'acct-live',mode:'live',name:'live'})
 upsertPosition(db,{id:'pos-paper',centerId:'desk',mode:'paper',source:'test',sourceRef:'positions',accountId:'acct-paper',symbol:'SPY',quantity:1,averagePrice:1.2})
 upsertPosition(db,{id:'pos-live',centerId:'desk',mode:'live',source:'test',sourceRef:'positions',accountId:'acct-live',symbol:'SPY',quantity:2,averagePrice:1.1})
 assert.deepEqual(rows(db,'positions').map(row=>[row.mode,row.quantity]),[['paper',1],['live',2]])
}))

test('invalid mode and missing provenance fail before or inside SQLite',()=>ledgerTest(db=>{
 seed(db)
 assert.throws(()=>upsertPosition(db,{id:'bad',centerId:'desk',mode:'shadow',source:'test',sourceRef:'positions',symbol:'SPY',quantity:1,averagePrice:1}),/mode/)
 assert.throws(()=>upsertPosition(db,{id:'bad',centerId:'desk',mode:'paper',source:'',sourceRef:'positions',symbol:'SPY',quantity:1,averagePrice:1}),/source/)
}))

test('foreign keys and numeric constraints are enforced',()=>ledgerTest(db=>{
 seed(db)
 assert.throws(()=>upsertFill(db,{id:'orphan',centerId:'desk',mode:'paper',source:'test',sourceRef:'fills',orderId:'missing',price:1,quantity:1}),/FOREIGN KEY/)
 upsertOrder(db,{id:'order-ok',centerId:'desk',mode:'paper',source:'test',sourceRef:'orders',broker:'paper',symbol:'SPY',side:'buy',quantity:1,orderType:'market',status:'queued'})
 assert.throws(()=>upsertFill(db,{id:'bad-fill',centerId:'desk',mode:'paper',source:'test',sourceRef:'fills',orderId:'order-ok',price:0,quantity:1}),/CHECK/)
}))
