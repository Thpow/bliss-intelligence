#!/usr/bin/env node
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {openLedger,rows} from '../ledger/index.mjs'
import {importSasOrders,reconcileSasStatus} from '../ledger/sas-adapter.mjs'

function args(){
 const out={ledger:'runtime/ledger.sqlite','operator-out':'runtime/sas-ledger-reconciliation.json'}
 for(const arg of process.argv.slice(2)){
  const [key,value]=arg.replace(/^--/,'').split('=')
  out[key]=value
 }
 return out
}

const opts=args()
if(!opts.orders){
 console.error('usage: node tools/import-sas-ledger.mjs --orders=/path/orders.json [--ledger=runtime/ledger.sqlite] [--status-json=/path/status.json|--status-url=http://host/api/ai/execution/status] [--operator-out=runtime/sas-ledger-reconciliation.json]')
 process.exit(2)
}
const ordersFile=resolve(opts.orders)
if(!existsSync(ordersFile))throw Error(`orders file not found: ${ordersFile}`)
const orders=JSON.parse(readFileSync(ordersFile,'utf8'))
const ledgerFile=resolve(opts.ledger)
const db=openLedger(ledgerFile)
try{
 const summary=importSasOrders(db,orders)
 let reconciliation=null
 let statusPayload=null
 if(opts['status-json'])statusPayload=JSON.parse(readFileSync(resolve(opts['status-json']),'utf8'))
 if(opts['status-url']){
  const headers={accept:'application/json'}
  if(process.env.SAS_API_TOKEN)headers.authorization=`Bearer ${process.env.SAS_API_TOKEN}`
  const response=await fetch(opts['status-url'],{headers})
  if(!response.ok)throw Error(`status endpoint returned ${response.status}`)
  statusPayload=await response.json()
 }
 if(statusPayload){
  reconciliation=reconcileSasStatus(db,statusPayload)
  const reportFile=resolve(opts['operator-out'])
  mkdirSync(dirname(reportFile),{recursive:true})
  writeFileSync(reportFile,`${JSON.stringify(reconciliation,null,2)}\n`)
 }
 console.log(JSON.stringify({summary,ledgerCounts:{orders:rows(db,'orders').length,fills:rows(db,'fills').length},reconciliation:reconciliation?{diffCount:reconciliation.diffs.length,operatorOut:resolve(opts['operator-out'])}:null},null,2))
}finally{
 db.close()
}
