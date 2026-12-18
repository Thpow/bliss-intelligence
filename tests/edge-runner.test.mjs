import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {outcomeMaturityForResult} from '../edge-lab/harness.mjs'
import {EDGE_HARNESS_VERSION,EDGE_QUALITY_HISTORY_LIMIT,scanEdgeEvidence} from '../edge-lab/runner.mjs'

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
  assert.equal(first.missing.length,5)
  const firstState=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8'))
  assert.equal(firstState.datasets['spy-rules'].dataQualityTrend.entries,1)
  assert.equal(firstState.datasets['spy-rules'].dataQualityTrend.deltaFromPrevious,null)
  assert.equal(firstState.datasets['spy-rules'].outcomeMaturity.version,'edge-outcome-maturity-v1')
  assert.equal(firstState.datasets['spy-rules'].outcomeMaturity.outOfSample.causalDecisions,1)
  assert.equal(firstState.datasets['spy-rules'].outcomeMaturity.outOfSample.realizedTrades,0)
  assert.equal(firstState.datasets['spy-rules'].outcomeMaturity.outOfSample.diagnostic,'no-matured-outcomes')
  delete firstState.datasets['spy-rules'].outcomeMaturity
  writeFileSync(join(dir,'runner.json'),JSON.stringify(firstState))
  const second=scanEdgeEvidence({...options,now:new Date('2026-02-01T01:00:00Z')})
  assert.equal(second.ran.length,0)
  assert.equal(second.skipped[0].reason,'unchanged')
  const skippedState=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8'))
  assert.equal(skippedState.datasets['spy-rules'].dataQualityAt,'2026-02-01T01:00:00.000Z')
  assert.equal(skippedState.datasets['spy-rules'].dataQuality.timestamps.validRows,6)
  assert.equal(skippedState.datasets['spy-rules'].dataQuality.coverage.decisionInputRows,6)
  assert.equal(skippedState.datasets['spy-rules'].dataQualityTrend.entries,1)
  assert.equal(skippedState.datasets['spy-rules'].dataQualityTrend.observedThroughAt,'2026-02-01T01:00:00.000Z')
  assert.equal(skippedState.datasets['spy-rules'].outcomeMaturity.outOfSample.diagnostic,'no-matured-outcomes')
  writeFileSync(join(dataDir,'spy-rules.json'),JSON.stringify(rows(7)))
  const third=scanEdgeEvidence({...options,now:new Date('2026-02-01T02:00:00Z')})
  assert.equal(third.ran.length,1)
  const state=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8'))
  assert.equal(state.datasets['spy-rules'].rows,7)
  assert.equal(state.datasets['spy-rules'].dataQualityAt,'2026-02-01T02:00:00.000Z')
  assert.equal(state.datasets['spy-rules'].dataQuality.coverage.realizedOutcomeRows,6)
  assert.equal(state.datasets['spy-rules'].dataQualityTrend.entries,2)
  assert.equal(state.datasets['spy-rules'].dataQualityTrend.version,'edge-quality-history-v1')
  assert.equal(state.datasets['spy-rules'].dataQualityTrend.deltaFromPrevious.rows,1)
  assert.equal(state.datasets['spy-rules'].dataQualityTrend.deltaFromPrevious.decisionInputRows,1)
  assert.equal(state.datasets['spy-rules'].qualityHistory.length,2)
 }finally{rmSync(dir,{recursive:true,force:true})}
})


test('outcome maturity distinguishes no decisions, pending outcomes, partial maturity, and maturity',()=>{
 const result={
  trainMetrics:{trades:0},
  outOfSampleMetrics:{trades:1},
  causalAudit:{train:{decisions:0},outOfSample:{decisions:2}}
 }
 const maturity=outcomeMaturityForResult(result)
 assert.equal(maturity.train.diagnostic,'no-admission-decisions')
 assert.equal(maturity.outOfSample.diagnostic,'partially-matured')
 assert.equal(maturity.outOfSample.realizedCoverage,.5)
 assert.equal(outcomeMaturityForResult({trainMetrics:{trades:1},causalAudit:{train:{decisions:1}}}).train.diagnostic,'matured')
 assert.equal(outcomeMaturityForResult({trainMetrics:{trades:0},causalAudit:{train:{decisions:2}}}).train.diagnostic,'no-matured-outcomes')
 assert.equal(outcomeMaturityForResult({trainMetrics:{trades:2},causalAudit:{train:{decisions:1}}}).train.diagnostic,'inconsistent-trade-decision-count')
 assert.equal(outcomeMaturityForResult({trainMetrics:{trades:1},causalAudit:{train:{decisions:0}}}).train.diagnostic,'inconsistent-trade-decision-count')
})

test('server schedules continuous evidence scans and exposes runner state',()=>{
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 for(const needle of ['edge-lab/scan-worker.mjs','runEdgeEvidenceCycle','edgeRunnerState','setInterval(()=>runEdgeEvidenceCycle(),900e3)'])assert.ok(server.includes(needle),needle)
})

test('kalshi evidence falls back to the read-only recorder mount',()=>{
 const server=readFileSync(new URL('../edge-evidence.mjs',import.meta.url),'utf8')
 const runner=readFileSync(new URL('../edge-lab/runner.mjs',import.meta.url),'utf8')
 assert.ok(server.includes("recorderFile:'/mooney-recorder/kalshi-maker.json'"))
 assert.ok(runner.includes('edgeDatasetFile(meta,dataDir)'))
 assert.ok(runner.includes('KALSHI_MAKER_DATA'))
})



test('methodology version derives from evaluator source and changes with measurement semantics',()=>{
 assert.match(EDGE_HARNESS_VERSION,/^causal-audit-v2-[0-9a-f]{12}$/)
 assert.notEqual(EDGE_HARNESS_VERSION,'causal-audit-v2-evidence-gate')
})

test('harness methodology version invalidates unchanged data hashes exactly once',()=>{
 const dir=tempdir()
 try{
  const dataDir=join(dir,'data');mkdirSync(dataDir)
  writeFileSync(join(dataDir,'spy-rules.json'),JSON.stringify(rows()))
  const options={dataDir,corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),stateFile:join(dir,'runner.json'),now:new Date('2026-02-01T00:00:00Z')}
  const first=scanEdgeEvidence(options)
  assert.equal(first.harnessVersion,EDGE_HARNESS_VERSION)
  const state=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8'))
  assert.equal(state.datasets['spy-rules'].harnessVersion,EDGE_HARNESS_VERSION)
  state.datasets['spy-rules'].harnessVersion='pre-stress'
  writeFileSync(join(dir,'runner.json'),JSON.stringify(state))
  const second=scanEdgeEvidence({...options,now:new Date('2026-02-01T01:00:00Z')})
  assert.equal(second.ran.length,1)
  const third=scanEdgeEvidence({...options,now:new Date('2026-02-01T02:00:00Z')})
  assert.equal(third.ran.length,0)
  assert.equal(third.skipped[0].reason,'unchanged')
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('quality history exposes factual regression deltas without pass-fail cadence policy',()=>{
 const dir=tempdir()
 try{
  const dataDir=join(dir,'data');mkdirSync(dataDir)
  writeFileSync(join(dataDir,'spy-rules.json'),JSON.stringify(rows()))
  const options={dataDir,corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),stateFile:join(dir,'runner.json'),now:new Date('2026-02-01T00:00:00Z')}
  scanEdgeEvidence(options)
  const changed=rows(7)
  changed[2]={...changed[2],at:'bad'}
  changed[3]={...changed[3],close:null}
  writeFileSync(join(dataDir,'spy-rules.json'),JSON.stringify(changed))
  const scan=scanEdgeEvidence({...options,now:new Date('2026-02-01T01:00:00Z')})
  assert.deepEqual(scan.errors,[])
  const state=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8'))
  const trend=state.datasets['spy-rules'].dataQualityTrend
  assert.equal(trend.entries,2)
  assert.equal(trend.deltaFromPrevious.rows,1)
  assert.equal(trend.deltaFromPrevious.invalidTimestampRows,1)
  assert.equal(trend.deltaFromPrevious.decisionInputCoverage,-0.142857)
  assert.equal(trend.deltaFromPrevious.realizedOutcomeCoverage,-0.333333)
  assert.match(trend.explanation,/row count increased from 6 to 7/)
  assert.match(trend.explanation,/invalid timestamp rows increased from 0 to 1/)
  assert.match(trend.explanation,/decision-input coverage fell from 100\.0% to 85\.7%/)
  assert.match(trend.explanation,/realized-outcome coverage fell from 100\.0% to 66\.7%/)
  assert.equal('severity' in trend,false)
  assert.equal('cadence' in trend,false)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('quality transition history is bounded while unchanged scans do not duplicate entries',()=>{
 const dir=tempdir()
 try{
  const dataDir=join(dir,'data');mkdirSync(dataDir)
  writeFileSync(join(dataDir,'spy-rules.json'),JSON.stringify(rows()))
  const options={dataDir,corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),stateFile:join(dir,'runner.json'),now:new Date('2026-02-01T00:00:00Z')}
  scanEdgeEvidence(options)
  const state=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8'))
  state.datasets['spy-rules'].qualityHistory=Array.from({length:EDGE_QUALITY_HISTORY_LIMIT},(_,index)=>({at:`2026-01-01T00:${String(index%60).padStart(2,'0')}:00Z`,hash:`synthetic-${index}`,rows:index,nonObjectRows:0,invalidTimestampRows:0,duplicateTimestampRows:0,outOfOrderRows:0,medianGapSeconds:null,largestGapSeconds:null,decisionInputRows:index,decisionInputCoverage:1,realizedOutcomeRows:0,realizedOutcomeEligibleRows:0,realizedOutcomeCoverage:null}))
  writeFileSync(join(dir,'runner.json'),JSON.stringify(state))
  scanEdgeEvidence({...options,now:new Date('2026-02-01T01:00:00Z')})
  const bounded=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8'))
  const history=bounded.datasets['spy-rules'].qualityHistory
  assert.equal(history.length,EDGE_QUALITY_HISTORY_LIMIT)
  assert.equal(history[0].rows,1)
  scanEdgeEvidence({...options,now:new Date('2026-02-01T02:00:00Z')})
  const unchanged=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8'))
  assert.equal(unchanged.datasets['spy-rules'].qualityHistory.length,EDGE_QUALITY_HISTORY_LIMIT)
  assert.equal(unchanged.datasets['spy-rules'].qualityHistory.at(-1).at,'2026-02-01T01:00:00.000Z')
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('quality history survives harness failure without marking the failed input as verdict-complete',()=>{
 const dir=tempdir()
 try{
  const dataDir=join(dir,'data');mkdirSync(dataDir)
  writeFileSync(join(dataDir,'spy-rules.json'),JSON.stringify(rows()))
  const corpusFile=join(dir,'corpus-file')
  writeFileSync(corpusFile,'not a directory')
  const options={dataDir,corpusDir:corpusFile,vaultDir:join(dir,'vault'),stateFile:join(dir,'runner.json'),now:new Date('2026-02-01T00:00:00Z')}
  const first=scanEdgeEvidence(options)
  assert.equal(first.errors.length,1)
  const state=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8'))
  const dataset=state.datasets['spy-rules']
  assert.equal(dataset.observedHash.length,64)
  assert.equal(dataset.hash,undefined)
  assert.equal(dataset.harnessVersion,undefined)
  assert.equal(dataset.dataQualityTrend.entries,1)
  assert.match(dataset.lastError,/EEXIST|mkdir/)
  const second=scanEdgeEvidence({...options,now:new Date('2026-02-01T01:00:00Z')})
  assert.equal(second.errors.length,1)
  const retry=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8')).datasets['spy-rules']
  assert.equal(retry.dataQualityTrend.entries,1)
  assert.equal(retry.dataQualityAt,'2026-02-01T01:00:00.000Z')
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('failed changed input keeps prior verdict namespaced instead of mixing it with current quality',()=>{
 const dir=tempdir()
 try{
  const dataDir=join(dir,'data');mkdirSync(dataDir)
  writeFileSync(join(dataDir,'spy-rules.json'),JSON.stringify(rows()))
  const base={dataDir,vaultDir:join(dir,'vault'),stateFile:join(dir,'runner.json'),now:new Date('2026-02-01T00:00:00Z')}
  const success=scanEdgeEvidence({...base,corpusDir:join(dir,'corpus')})
  assert.equal(success.ran.length,1)
  const completedHash=success.ran[0].hash
  writeFileSync(join(dataDir,'spy-rules.json'),JSON.stringify(rows(7)))
  const corpusFile=join(dir,'corpus-file')
  writeFileSync(corpusFile,'not a directory')
  const failure=scanEdgeEvidence({...base,corpusDir:corpusFile,now:new Date('2026-02-01T01:00:00Z')})
  assert.equal(failure.errors.length,1)
  const dataset=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8')).datasets['spy-rules']
  assert.notEqual(dataset.observedHash,completedHash)
  assert.equal(dataset.hash,undefined)
  assert.equal(dataset.verdict,undefined)
  assert.equal(dataset.lastCompletedRun.hash,completedHash)
  assert.equal(dataset.lastCompletedRun.harnessVersion,EDGE_HARNESS_VERSION)
  assert.equal(dataset.rows,7)
  assert.equal(dataset.qualityHistory.at(-1).rows,7)
  const retry=scanEdgeEvidence({...base,corpusDir:corpusFile,now:new Date('2026-02-01T02:00:00Z')})
  assert.equal(retry.errors.length,1)
  const retried=JSON.parse(readFileSync(join(dir,'runner.json'),'utf8')).datasets['spy-rules']
  assert.equal(retried.qualityHistory.length,2)
  assert.equal(retried.lastCompletedRun.hash,completedHash)
 }finally{rmSync(dir,{recursive:true,force:true})}
})
