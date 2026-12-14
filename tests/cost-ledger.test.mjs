import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openLedger,rows} from '../ledger/index.mjs'
import {importCostCsv,importCostRows,monthlyCosts,parseCsv,providerApiRows} from '../ledger/costs.mjs'

function ledgerTest(fn){
 const dir=mkdtempSync(join(tmpdir(),'bliss-cost-ledger-'))
 const db=openLedger(join(dir,'ledger.sqlite'))
 try{fn(db)}finally{db.close();rmSync(dir,{recursive:true,force:true})}
}

test('csv costs become negative cashflows and unattributed costs default to OPS',()=>ledgerTest(db=>{
 const csv='date,provider,cost_type,amount,center,description\n2026-12-01,OpenAI,llm,12.34,PC5,"strategy experiments"\n2026-12-03,Hetzner,hosting,4.56,,bliss server\n'
 const imported=importCostCsv(db,csv,'costs.csv')
 assert.equal(imported.length,2)
 assert.equal(imported[0].centerId,'PC5')
 assert.equal(imported[1].centerId,'OPS')
 assert.equal(imported[0].amount,-12.34)
 const flows=rows(db,'cashflows')
 assert.equal(flows.length,2)
 assert.equal(flows[0].kind,'fee')
 assert.equal(JSON.parse(flows[0].raw_json).costType,'llm')
 const centers=rows(db,'centers').map(row=>row.id)
 assert.ok(centers.includes('PC5')&&centers.includes('OPS'))
}))

test('cost imports are idempotent and monthly costs group by center/provider/type',()=>ledgerTest(db=>{
 const csv='date,provider,cost_type,amount,center\n2026-11-30,OpenAI,llm,10,PC1\n2026-12-01,OpenAI,llm,2.50,PC1\n2026-12-02,AWS,hosting,3,OPS\n'
 importCostCsv(db,csv,'costs.csv')
 importCostCsv(db,csv,'costs.csv')
 assert.equal(rows(db,'cashflows').length,3)
 assert.deepEqual(monthlyCosts(db),[
  {month:'2026-11',centerId:'PC1',mode:'live',provider:'openai',costType:'llm',amount:10,currency:'USD',count:1},
  {month:'2026-12',centerId:'OPS',mode:'live',provider:'aws',costType:'hosting',amount:3,currency:'USD',count:1},
  {month:'2026-12',centerId:'PC1',mode:'live',provider:'openai',costType:'llm',amount:2.5,currency:'USD',count:1}
 ])
}))

test('provider API response rows normalize into the same import path',()=>ledgerTest(db=>{
 const payload={data:[{id:'cost-1',date:'2026-12-01',amount_usd:7.89,line_item:'api inference',metadata:{center:'PC2'}}]}
 const apiRows=providerApiRows(payload,'openai')
 assert.equal(apiRows.length,1)
 assert.equal(apiRows[0].source_ref,'cost-1')
 const imported=importCostRows(db,apiRows,'provider-api')
 assert.equal(imported[0].centerId,'PC2')
 assert.equal(monthlyCosts(db)[0].amount,7.89)
}))

test('csv parser handles quoted commas and escaped quotes',()=>{
 assert.deepEqual(parseCsv('a,b\n"x,y","he said ""hi"""\n')[0],{rowNumber:2,a:'x,y',b:'he said "hi"'})
})
