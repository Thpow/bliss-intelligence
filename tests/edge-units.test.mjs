import assert from 'node:assert/strict'
import test from 'node:test'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {readEntries} from '../corpus/sealed.mjs'
import {defaultEdgeAdapters} from '../edge-lab/strategies.mjs'
import {runEdgeLab} from '../edge-lab/harness.mjs'

test('edge adapters declare native pnl units',()=>{
 const adapters=defaultEdgeAdapters()
 assert.equal(adapters.find(a=>a.id==='kalshi-maker').pnlUnit.net,'USD-model')
 assert.equal(adapters.find(a=>a.id==='options-spread').pnlUnit.net,'fractional-return')
 assert.equal(adapters.find(a=>a.id==='spy-rules').pnlUnit.net,'fractional-return')
})

test('sealed verdict text labels kalshi units instead of implying cross-adapter comparability',()=>{
 const rows=Array.from({length:12},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,yesPrice:.4,fairProbability:.8,volatilityPerSecond:.00005,settledYes:index%2===0}))
 const dir=mkdtempSync(join(tmpdir(),'edge-units-'))
 try{
  const adapter=defaultEdgeAdapters().find(a=>a.id==='kalshi-maker')
  runEdgeLab({strategies:[adapter],datasets:{'kalshi-maker':rows},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),at:'2026-02-01T00:00:00Z'})
  const body=readEntries(join(dir,'corpus')).at(-1).body
  assert.match(body,/net -?[\d.]+ USD-model/)
  assert.match(body,/expectancy -?[\d.]+ USD-model\/trade/)
  assert.match(body,/drawdown [\d.]+ USD-model/)
 }finally{rmSync(dir,{recursive:true,force:true})}
})
