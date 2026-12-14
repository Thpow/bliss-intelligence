#!/usr/bin/env node
import {readFileSync} from 'node:fs'
import {openLedger,rows} from '../ledger/index.mjs'
import {importCostCsv,importCostRows,monthlyCosts,providerApiRows} from '../ledger/costs.mjs'

function args(argv){
 const out={}
 for(const arg of argv){
  if(!arg.startsWith('--'))throw Error(`unexpected argument: ${arg}`)
  const [key,...value]=arg.slice(2).split('=')
  out[key]=value.join('=')||true
 }
 return out
}
const opts=args(process.argv.slice(2))
if(!opts.csv&&!opts['provider-json']&&!opts['provider-url']){
 console.error('usage: node tools/import-cost-ledger.mjs [--csv=costs.csv] [--provider-json=provider-costs.json --provider=openai] [--provider-url=https://provider.example/costs --provider=openai] [--ledger=runtime/ledger.sqlite]')
 process.exit(2)
}
const ledgerFile=opts.ledger||'runtime/ledger.sqlite'
const db=openLedger(ledgerFile)
const before=rows(db,'cashflows').length
const imported=[]
if(opts.csv)imported.push(...importCostCsv(db,readFileSync(opts.csv,'utf8'),opts.csv))
if(opts['provider-json']){
 const provider=opts.provider||'unknown'
 imported.push(...importCostRows(db,providerApiRows(JSON.parse(readFileSync(opts['provider-json'],'utf8')),provider),opts['provider-json']))
}
if(opts['provider-url']){
 const provider=opts.provider||'unknown'
 const keyName=`${provider.toUpperCase().replaceAll(/[^A-Z0-9]/g,'_')}_API_KEY`
 const headers=process.env[keyName]?{authorization:`Bearer ${process.env[keyName]}`}:{}
 const response=await fetch(opts['provider-url'],{headers})
 if(!response.ok)throw Error(`provider API failed: HTTP ${response.status}`)
 imported.push(...importCostRows(db,providerApiRows(await response.json(),provider),opts['provider-url']))
}
const after=rows(db,'cashflows').length
console.log(JSON.stringify({ledger:ledgerFile,rows:imported.length,newCashflows:after-before,monthlyCosts:monthlyCosts(db)},null,2))
db.close()
