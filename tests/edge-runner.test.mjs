import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {scanEdgeEvidence} from '../edge-lab/runner.mjs'

function tempdir(){return mkdtempSync(join(tmpdir(),'edge-runner-'))}
function rows(count=6){
 return Array.from({length:count},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index}))
}

test('continuous edge scan seals changed datasets once and skips unchanged hashes',()=>{
 const dir=tempdir()
 try{
  const dataDir=join(dir,'data');mkdirSync(dataDir)
  writeFileSync(join(dataDir,'spy-rules.json'),JSON.stringify(rows()))
  const options={dataDir,corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),stateFile:join(dir,'runner.json'),now:new Date('2026-02-01T00:00:00Z')}
  const first=scanEdgeEvidence(options)
  assert.equal(first.ran.length,1)
  assert.equal(first.ran[0].id,'spy-rules')
  assert.equal(first.missing.length,2)
  const second=scanEdgeEvidence({...options,now:new Date('2026-02-01T01:00:00Z')})
  assert.equal(second.ran.length,0)
  assert.equal(second.skipped[0].reason,'unchanged')
  const skippedState=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8'))
  assert.equal(skippedState.datasets['spy-rules'].dataQualityAt,'2026-02-01T01:00:00.000Z')
  assert.equal(skippedState.datasets['spy-rules'].dataQuality.timestamps.validRows,6)
  assert.equal(skippedState.datasets['spy-rules'].dataQuality.coverage.decisionInputRows,6)
  writeFileSync(join(dataDir,'spy-rules.json'),JSON.stringify(rows(7)))
  const third=scanEdgeEvidence({...options,now:new Date('2026-02-01T02:00:00Z')})
  assert.equal(third.ran.length,1)
  const state=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8'))
  assert.equal(state.datasets['spy-rules'].rows,7)
  assert.equal(state.datasets['spy-rules'].dataQualityAt,'2026-02-01T02:00:00.000Z')
  assert.equal(state.datasets['spy-rules'].dataQuality.coverage.realizedOutcomeRows,6)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('server schedules continuous evidence scans and exposes runner state',()=>{
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 for(const needle of ['scanEdgeEvidence','runEdgeEvidenceCycle','edgeRunnerState','setInterval(()=>runEdgeEvidenceCycle(),900e3)'])assert.ok(server.includes(needle),needle)
})

test('kalshi evidence falls back to the read-only recorder mount',()=>{
 const server=readFileSync(new URL('../edge-evidence.mjs',import.meta.url),'utf8')
 const runner=readFileSync(new URL('../edge-lab/runner.mjs',import.meta.url),'utf8')
 assert.ok(server.includes("recorderFile:'/mooney-recorder/kalshi-maker.json'"))
 assert.ok(runner.includes('edgeDatasetFile(meta,dataDir)'))
 assert.ok(runner.includes('KALSHI_MAKER_DATA'))
})


test('harness methodology version invalidates unchanged data hashes exactly once',()=>{
 const dir=tempdir()
 try{
  const dataDir=join(dir,'data');mkdirSync(dataDir)
  writeFileSync(join(dataDir,'spy-rules.json'),JSON.stringify(rows()))
  const options={dataDir,corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),stateFile:join(dir,'runner.json'),now:new Date('2026-02-01T00:00:00Z')}
  const first=scanEdgeEvidence(options)
  assert.equal(first.harnessVersion,'causal-audit-v1')
  const state=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8'))
  assert.equal(state.datasets['spy-rules'].harnessVersion,'causal-audit-v1')
  state.datasets['spy-rules'].harnessVersion='pre-stress'
  writeFileSync(join(dir,'runner.json'),JSON.stringify(state))
  const second=scanEdgeEvidence({...options,now:new Date('2026-02-01T01:00:00Z')})
  assert.equal(second.ran.length,1)
  const third=scanEdgeEvidence({...options,now:new Date('2026-02-01T02:00:00Z')})
  assert.equal(third.ran.length,0)
  assert.equal(third.skipped[0].reason,'unchanged')
 }finally{rmSync(dir,{recursive:true,force:true})}
})
