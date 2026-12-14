#!/usr/bin/env node
import {existsSync,readFileSync} from 'node:fs'
import {basename,resolve} from 'node:path'
import {openLedger,rows} from '../ledger/index.mjs'
import {importMooneyJournal,importMooneyLiveState,mooneySettlementPnlCents} from '../ledger/mooney-adapter.mjs'

function args(){
 const out={ledger:'runtime/ledger.sqlite'}
 for(const arg of process.argv.slice(2)){
  const [key,value]=arg.replace(/^--/,'').split('=')
  out[key]=value
 }
 return out
}

const opts=args()
if(!opts.journal&&!opts.sqlite){
 console.error('usage: node tools/import-mooney-ledger.mjs [--journal=/path/run.jsonl] [--sqlite=/path/live.sqlite3] [--ledger=runtime/ledger.sqlite]')
 process.exit(2)
}
const db=openLedger(resolve(opts.ledger))
try{
 const summaries=[]
 if(opts.journal){
  const file=resolve(opts.journal)
  if(!existsSync(file))throw Error(`journal not found: ${file}`)
  const records=readFileSync(file,'utf8').split('\n').filter(Boolean).map(line=>JSON.parse(line))
  summaries.push({input:basename(file),...importMooneyJournal(db,records,{sourceRef:basename(file)})})
 }
 if(opts.sqlite){
  const file=resolve(opts.sqlite)
  if(!existsSync(file))throw Error(`live sqlite state not found: ${file}`)
  summaries.push({input:basename(file),...importMooneyLiveState(db,file)})
 }
 console.log(JSON.stringify({summaries,ledgerCounts:{orders:rows(db,'orders').length,fills:rows(db,'fills').length,cashflows:rows(db,'cashflows').length},settlementPnlCents:{paper:mooneySettlementPnlCents(db,'paper'),live:mooneySettlementPnlCents(db,'live')}},null,2))
}finally{
 db.close()
}
