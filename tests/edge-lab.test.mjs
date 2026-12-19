import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {appendEntry,readEntries,verifyCorpus} from '../corpus/sealed.mjs'
import {runEdgeLab} from '../edge-lab/harness.mjs'
import {defaultEdgeAdapters,kalshiMakerAdapter,kalshiMakerBandAdapter,kalshiTakerBandAdapter,kalshiTakerBlindAdapter,summarizeTrades,validateMetrics,walkForwardSplit} from '../edge-lab/strategies.mjs'

function tempdir(){return mkdtempSync(join(tmpdir(),'edge-lab-'))}

function causalTestDecisions(rows,{tradesFrom=0}={}){
 return rows.length>tradesFrom?[{index:tradesFrom,at:rows[tradesFrom]?.at,action:'test-entry'}]:[]
}

function corruptFutureRows(rows,index){
 return rows.map((row,rowIndex)=>{
  if(rowIndex<=index)return row
  const corrupted={}
  for(const [key,value] of Object.entries(row)){
   if(key==='at')corrupted[key]=value
   else if(typeof value==='number')corrupted[key]=-(value+17.31)
   else if(typeof value==='boolean')corrupted[key]=!value
   else if(typeof value==='string')corrupted[key]=`${value}::corrupted`
   else if(value===null)corrupted[key]=-17.31
   else corrupted[key]=value
  }
  return corrupted
 })
}

function expectFutureMutationInvariant(adapter,rows,tradesFrom){
 const baseline=adapter.decisions(rows,{tradesFrom})
 assert.ok(baseline.length>0,`${adapter.id} fixture must produce decisions`)
 for(const decision of baseline){
  const mutated=adapter.decisions(corruptFutureRows(rows,decision.index),{tradesFrom})
  assert.deepEqual(mutated.filter(item=>item.index<=decision.index),baseline.filter(item=>item.index<=decision.index),`${adapter.id} decision ${decision.index}`)
 }
}

test('walk-forward split is chronological and non-overlapping',()=>{
 const rows=[
  {at:'2026-01-03T00:00:00Z',v:3},
  {at:'2026-01-01T00:00:00Z',v:1},
  {at:'2026-01-04T00:00:00Z',v:4},
  {at:'2026-01-02T00:00:00Z',v:2}
 ]
 const split=walkForwardSplit(rows,{trainFraction:.5})
 assert.deepEqual(split.train.map(row=>row.v),[1,2])
 assert.deepEqual(split.outOfSample.map(row=>row.v),[3,4])
 assert.equal(new Set([...split.train,...split.outOfSample]).size,4)
})

test('trade metrics summarize expectancy drawdown and invalid metrics fail closed',()=>{
 const metrics=validateMetrics(summarizeTrades([{pnl:4},{pnl:-3},{pnl:5}]))
 assert.equal(metrics.trades,3)
 assert.equal(metrics.netPnl,6)
 assert.equal(metrics.expectancy,2)
 assert.equal(metrics.winRate,2/3)
 assert.equal(metrics.maxDrawdown,3)
 assert.throws(()=>validateMetrics({trades:1,netPnl:0/0,expectancy:0,winRate:0,maxDrawdown:0}),/netPnl/)
 assert.throws(()=>validateMetrics({trades:1,netPnl:Infinity,expectancy:0,winRate:0,maxDrawdown:0}),/netPnl/)
 assert.throws(()=>validateMetrics({trades:1,netPnl:0,expectancy:-Infinity,winRate:0,maxDrawdown:0}),/expectancy/)
 assert.throws(()=>validateMetrics({trades:1,netPnl:0,expectancy:0,winRate:0,maxDrawdown:Infinity}),/maxDrawdown/)
 assert.throws(()=>validateMetrics({trades:1,netPnl:0,expectancy:0,winRate:1.2,maxDrawdown:0}),/winRate/)
})

test('seven adapters pass the same harness and write cited living-note verdicts',()=>{
 const dir=tempdir()
 try{
  const corpusDir=join(dir,'corpus')
  const vaultDir=join(dir,'vault')
  const kalshi=Array.from({length:90},(_,index)=>({
   at:new Date(Date.UTC(2026,0,1+index)).toISOString(),
   yesPrice:.8,
   bestNoBidCents:40,
   bestYesBidCents:50,
   bestYesBidQuantity:25,
   fairProbability:.28,volatilityPerSecond:.00005,
   settledYes:index%10===9
  }))
  const options=Array.from({length:90},(_,index)=>({
   at:new Date(Date.UTC(2026,0,1+index)).toISOString(),
   expectedMovePct:.08,
   atmIvPct:.05,
   spreadPct:.01,
   returnPct:.025,
   direction:'long',
   directionalReturnPct:.025
  }))
  const vertical=Array.from({length:90},(_,index)=>({
   at:new Date(Date.UTC(2026,0,1+index)).toISOString(),
   direction:'long',
   signedMomentumPct:.01,
   rewardRiskRatio:2.5,
   entryCostPctOfWidth:.35,
   returnPct:.02+(index%3)*.005,
   conservativeFrictionPctOfDebit:0
  }))
  const spy=Array.from({length:90},(_,index)=>({
   at:new Date(Date.UTC(2026,0,1+index)).toISOString(),
   close:100+index*1.2
  }))
  const result=runEdgeLab({
   strategies:defaultEdgeAdapters().map(adapter=>adapter.id==='kalshi-maker'?kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,prospectiveStart:null}):adapter.id==='kalshi-maker-band'?kalshiMakerBandAdapter({maxSecondsToClose:null,minPreEntryTrades30:null,prospectiveStart:null}):adapter.id==='kalshi-taker-band'?kalshiTakerBandAdapter({maxSecondsToClose:null,minPreEntryTrades30:null,prospectiveStart:null}):adapter.id==='kalshi-taker-blind'?kalshiTakerBlindAdapter({maxSecondsToClose:null,minPreEntryTrades30:null,prospectiveStart:null}):adapter),
   datasets:{'kalshi-maker':kalshi,'kalshi-maker-band':kalshi,'kalshi-taker-band':kalshi,'kalshi-taker-blind':kalshi,'options-spread':options,'vertical-spreads':vertical,'spy-rules':spy},
   corpusDir,
   vaultDir,
   at:'2026-02-01T00:00:00Z',
   runId:'test-run',
   trainFraction:.6
  })
  assert.equal(result.results.length,7)
  for(const row of result.results){
   assert.ok(row.outOfSampleMetrics.trades>0,row.adapterId)
   assert.equal(row.outOfSampleMetrics.trades,row.adapterId==='spy-rules'?35:36,row.adapterId)
   assert.equal(row.verdict,'research-accepted')
   assert.equal(row.evidenceGate.status,'satisfied')
   assert.equal(row.evidenceGate.outOfSampleTrades,row.outOfSampleMetrics.trades)
   assert.ok(row.evidenceGate.outOfSampleDays>=10)
   assert.ok(row.hypothesis.length>10)
   assert.ok(row.dataWindow.start<row.dataWindow.end)
   assert.equal(row.dataWindow.train.rows+row.dataWindow.outOfSample.rows,row.dataWindow.rows)
   assert.ok(row.dataWindow.train.end<=row.dataWindow.outOfSample.start)
   assert.equal(row.causalAudit.train.status,'passed')
   assert.equal(row.causalAudit.outOfSample.status,'passed')
   assert.equal(row.outcomeMaturity.version,'edge-outcome-maturity-v1')
   assert.equal(row.outcomeMaturity.outOfSample.realizedTrades,row.outOfSampleMetrics.trades)
   assert.equal(row.outcomeMaturity.outOfSample.realizedExpectancy,row.outOfSampleMetrics.expectancy)
   assert.equal(row.outcomeMaturity.outOfSample.realizedExpectancySign,'positive')
   if(row.adapterId==='spy-rules'){
    assert.equal(row.outcomeMaturity.outOfSample.diagnostic,'partially-matured')
    assert.equal(row.outcomeMaturity.outOfSample.unmaturedDecisions,1)
   }else{
    assert.equal(row.outcomeMaturity.outOfSample.diagnostic,'matured')
    assert.equal(row.outcomeMaturity.outOfSample.unmaturedDecisions,0)
   }
   assert.ok(row.causalAudit.outOfSample.probes>0)
   assert.ok(row.stressMetrics.every(stress=>stress.causalAudit.status==='passed'))
  }
  assert.equal(verifyCorpus(corpusDir).count,7)
  const note=readFileSync(join(vaultDir,'Edge lab test-run.md'),'utf8')
  assert.equal((note.match(/\[entry:[0-9a-f]{64}\]/g)||[]).length,7)
  assert.match(note,/hypothesis/)
  assert.match(note,/OOS trades/)
  assert.match(note,/window 2026-01-01/)
  assert.match(note,/train window 2026-01-01T00:00:00\.000Z\.\.2026-02-23T00:00:00\.000Z/)
  assert.match(note,/final OOS holdout window 2026-02-24T00:00:00\.000Z\.\.2026-03-31T00:00:00\.000Z/)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('harness rejects missing datasets instead of fabricating a verdict',()=>{
 const dir=tempdir()
 try{
  assert.throws(()=>runEdgeLab({strategies:defaultEdgeAdapters(),datasets:{},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault')}),/missing dataset/)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('harness writes no partial verdict when a later adapter fails validation',()=>{
 const dir=tempdir()
 try{
  const rows=[{at:'2026-01-01T00:00:00Z'},{at:'2026-01-02T00:00:00Z'}]
  const valid={id:'valid',decisions:causalTestDecisions,evaluate(){return {trades:1,netPnl:1,expectancy:1,winRate:1,maxDrawdown:0,profitFactor:null}}}
  const invalid={id:'invalid',decisions:causalTestDecisions,evaluate(){return {trades:1,netPnl:Infinity,expectancy:0,winRate:0,maxDrawdown:0,profitFactor:null}}}
  assert.throws(()=>runEdgeLab({strategies:[valid,invalid],datasets:{valid:rows,invalid:rows},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault')}),/netPnl/)
  assert.equal(verifyCorpus(join(dir,'corpus')).count,0)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('harness fails closed when admission decisions use future rows',()=>{
 const dir=tempdir()
 try{
  const corpusDir=join(dir,'corpus')
  const rows=Array.from({length:8},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index}))
  const cheating={
   id:'spy-rules',
   decisions(rows,{tradesFrom=0}={}){
    const output=[]
    for(let index=tradesFrom;index<rows.length;index++){
     if(rows[index+1]&&Number(rows[index+1].close)>Number(rows[index].close))output.push({index,at:rows[index].at,action:'long'})
    }
    return output
   },
   evaluate(){return {trades:1,netPnl:1,expectancy:1,winRate:1,maxDrawdown:0,profitFactor:null}}
  }
  assert.throws(()=>runEdgeLab({strategies:[cheating],datasets:{'spy-rules':rows},corpusDir,vaultDir:join(dir,'vault'),runId:'lookahead-run',trainFraction:.5}),/lookahead/)
  assert.equal(verifyCorpus(corpusDir).count,0)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('harness rejects decisions emitted before the tradesFrom boundary',()=>{
 const dir=tempdir()
 try{
  const corpusDir=join(dir,'corpus')
  const rows=Array.from({length:8},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index}))
  const adapter={
   id:'spy-rules',
   decisions(rows){return [{index:0,at:rows[0]?.at,action:'early'}]},
   evaluate(){return {trades:1,netPnl:1,expectancy:1,winRate:1,maxDrawdown:0,profitFactor:null}}
  }
  assert.throws(()=>runEdgeLab({strategies:[adapter],datasets:{'spy-rules':rows},corpusDir,vaultDir:join(dir,'vault'),runId:'boundary-run',trainFraction:.5}),/before tradesFrom/)
  assert.equal(verifyCorpus(corpusDir).count,0)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('harness rejects positive trades when the causal decision log is empty',()=>{
 const dir=tempdir()
 try{
  const corpusDir=join(dir,'corpus')
  const rows=Array.from({length:8},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index}))
  const adapter={
   id:'spy-rules',
   decisions(){return []},
   evaluate(){return {trades:1,netPnl:1,expectancy:1,winRate:1,maxDrawdown:0,profitFactor:null}}
  }
  assert.throws(()=>runEdgeLab({strategies:[adapter],datasets:{'spy-rules':rows},corpusDir,vaultDir:join(dir,'vault'),runId:'empty-decisions-run',trainFraction:.5}),/without causal decisions/)
  assert.equal(verifyCorpus(corpusDir).count,0)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('harness passes deeply frozen rows and arrays to adapters',()=>{
 const dir=tempdir()
 try{
  const rows=Array.from({length:8},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index,meta:{sequence:index}}))
  const observations=[]
  const adapter={
   id:'spy-rules',
   decisions(rows,{tradesFrom=0}={}){
    let immutable=false
    try{rows[tradesFrom].close=-999}catch{immutable=true}
    observations.push({array:Object.isFrozen(rows),row:Object.isFrozen(rows[tradesFrom]),nested:Object.isFrozen(rows[tradesFrom]?.meta),immutable})
    return causalTestDecisions(rows,{tradesFrom})
   },
   evaluate(){return {trades:1,netPnl:1,expectancy:1,winRate:1,maxDrawdown:0,profitFactor:null}}
  }
  runEdgeLab({strategies:[adapter],datasets:{'spy-rules':rows},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),runId:'frozen-run',trainFraction:.5})
  assert.ok(observations.length>0)
  assert.ok(observations.slice(0,2).every(observation=>observation.array&&observation.row&&observation.nested))
  assert.ok(observations.every(observation=>observation.immutable))
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('harness fails closed when an adapter mutates evaluation rows',()=>{
 const dir=tempdir()
 try{
  const corpusDir=join(dir,'corpus')
  const rows=Array.from({length:8},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index}))
  const adapter={
   id:'spy-rules',
   decisions(rows,{tradesFrom=0}={}){
    rows[tradesFrom].close=999
    return causalTestDecisions(rows,{tradesFrom})
   },
   evaluate(){return {trades:1,netPnl:1,expectancy:1,winRate:1,maxDrawdown:0,profitFactor:null}}
  }
  assert.throws(()=>runEdgeLab({strategies:[adapter],datasets:{'spy-rules':rows},corpusDir,vaultDir:join(dir,'vault'),runId:'mutation-run',trainFraction:.5}),TypeError)
  assert.equal(verifyCorpus(corpusDir).count,0)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('same-input reruns are idempotent and recover a missing living note',()=>{
 const dir=tempdir()
 try{
  const corpusDir=join(dir,'corpus')
  const vaultDir=join(dir,'vault')
  const rows=Array.from({length:8},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index}))
  const adapter={id:'spy-rules',decisions:causalTestDecisions,evaluate(){return {trades:1,netPnl:1,expectancy:1,winRate:1,maxDrawdown:0,profitFactor:null}}}
  const options={strategies:[adapter],datasets:{'spy-rules':rows},corpusDir,vaultDir,trainFraction:.5,runId:'repeat-run'}
  const first=runEdgeLab({...options,at:'2026-02-01T00:00:00.000Z'})
  assert.equal(verifyCorpus(corpusDir).count,1)
  rmSync(first.noteFile)
  const second=runEdgeLab({...options,datasets:{'spy-rules':[...rows].reverse()},at:'2026-02-02T00:00:00.000Z'})
  assert.deepEqual(second.entries,first.entries)
  assert.equal(second.deduplicated,true)
  assert.equal(second.recoveredNote,true)
  assert.equal(verifyCorpus(corpusDir).count,1)
  const note=readFileSync(second.noteFile,'utf8')
  assert.equal((note.match(/^- /gm)||[]).length,1,note)
  assert.ok(note.includes(first.entries[0]))
  const manifest=JSON.parse(readFileSync(join(corpusDir,'edge-lab-manifest.json'),'utf8'))
  const record=manifest.runs.find(run=>run.runId==='repeat-run')
  assert.equal(record.status,'completed')
  assert.equal(record.inputFingerprint.length,64)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('same run id with a changed input fingerprint refreshes its note scope',()=>{
 const dir=tempdir()
 try{
  const corpusDir=join(dir,'corpus')
  const vaultDir=join(dir,'vault')
  const rows=Array.from({length:8},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index}))
  const adapter={id:'spy-rules',decisions:causalTestDecisions,evaluate(){return {trades:1,netPnl:1,expectancy:1,winRate:1,maxDrawdown:0,profitFactor:null}}}
  const options={strategies:[adapter],corpusDir,vaultDir,trainFraction:.5,runId:'evolving-run',at:'2026-02-01T00:00:00.000Z'}
  const first=runEdgeLab({...options,datasets:{'spy-rules':rows}})
  const changed=rows.map((row,index)=>index===4?{...row,close:150}:row)
  const second=runEdgeLab({...options,datasets:{'spy-rules':changed},at:'2026-02-02T00:00:00.000Z'})
  assert.notEqual(second.inputFingerprint,first.inputFingerprint)
  assert.equal(verifyCorpus(corpusDir).count,2)
  const note=readFileSync(second.noteFile,'utf8')
  assert.equal((note.match(/^- /gm)||[]).length,1,note)
  assert.ok(note.includes(second.entries[0]))
  assert.ok(!note.includes(first.entries[0]))
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('entries-appended outbox recovers after an interrupted note write',()=>{
 const dir=tempdir()
 try{
  const corpusDir=join(dir,'corpus')
  const blockedVault=join(dir,'blocked-vault')
  writeFileSync(blockedVault,'occupied')
  const rows=Array.from({length:8},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index}))
  const adapter={id:'spy-rules',decisions:causalTestDecisions,evaluate(){return {trades:1,netPnl:1,expectancy:1,winRate:1,maxDrawdown:0,profitFactor:null}}}
  const options={strategies:[adapter],datasets:{'spy-rules':rows},corpusDir,trainFraction:.5,runId:'crash-run'}
  assert.throws(()=>runEdgeLab({...options,vaultDir:blockedVault,at:'2026-02-01T00:00:00.000Z'}))
  assert.equal(verifyCorpus(corpusDir).count,1)
  const interrupted=JSON.parse(readFileSync(join(corpusDir,'edge-lab-manifest.json'),'utf8'))
  assert.equal(interrupted.runs[0].status,'entries-appended')
  const recovered=runEdgeLab({...options,vaultDir:join(dir,'vault'),at:'2026-02-02T00:00:00.000Z'})
  assert.equal(recovered.deduplicated,true)
  assert.equal(recovered.recoveredNote,true)
  assert.equal(verifyCorpus(corpusDir).count,1)
  assert.equal((readFileSync(recovered.noteFile,'utf8').match(/^- /gm)||[]).length,1)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('exact entries are reusable when the outbox update itself was interrupted',()=>{
 const dir=tempdir()
 try{
  const corpusDir=join(dir,'corpus')
  const vaultDir=join(dir,'vault')
  const rows=Array.from({length:8},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index}))
  const adapter={id:'spy-rules',decisions:causalTestDecisions,evaluate(){return {trades:1,netPnl:1,expectancy:1,winRate:1,maxDrawdown:0,profitFactor:null}}}
  const options={strategies:[adapter],datasets:{'spy-rules':rows},corpusDir,vaultDir,trainFraction:.5,runId:'interrupted-outbox',at:'2026-02-01T00:00:00.000Z'}
  const first=runEdgeLab(options)
  const file=join(corpusDir,'edge-lab-manifest.json')
  const manifest=JSON.parse(readFileSync(file,'utf8'))
  manifest.runs[0]={...manifest.runs[0],status:'pending',entryIds:[],results:[]}
  writeFileSync(file,JSON.stringify(manifest,null,2)+'\n')
  rmSync(first.noteFile)
  const second=runEdgeLab({...options,at:'2026-02-02T00:00:00.000Z'})
  assert.deepEqual(second.entries,first.entries)
  assert.equal(verifyCorpus(corpusDir).count,1)
  assert.equal((readFileSync(second.noteFile,'utf8').match(/^- /gm)||[]).length,1)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('regenerated notes suppress exact duplicate verdict lines',()=>{
 const dir=tempdir()
 try{
  const corpusDir=join(dir,'corpus')
  const vaultDir=join(dir,'vault')
  const rows=Array.from({length:8},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index}))
  const adapter={id:'spy-rules',decisions:causalTestDecisions,evaluate(){return {trades:1,netPnl:1,expectancy:1,winRate:1,maxDrawdown:0,profitFactor:null}}}
  const options={strategies:[adapter],datasets:{'spy-rules':rows},corpusDir,vaultDir,trainFraction:.5,runId:'duplicate-run',at:'2026-02-01T00:00:00.000Z'}
  const first=runEdgeLab(options)
  const original=readEntries(corpusDir)[0]
  appendEntry(corpusDir,{at:'2026-02-03T00:00:00.000Z',body:original.body,provenance:original.provenance,sourceRefs:original.sourceRefs})
  const manifestFile=join(corpusDir,'edge-lab-manifest.json')
  const manifest=JSON.parse(readFileSync(manifestFile,'utf8'))
  delete manifest.runs[0].results[0].outcomeMaturity
  writeFileSync(manifestFile,JSON.stringify(manifest,null,2)+'\n')
  rmSync(first.noteFile)
  const second=runEdgeLab({...options,at:'2026-02-02T00:00:00.000Z'})
  assert.equal(second.results[0].outcomeMaturity.outOfSample.diagnostic,'matured')
  assert.equal(verifyCorpus(corpusDir).count,2)
  const note=readFileSync(second.noteFile,'utf8')
  assert.equal((note.match(/^- /gm)||[]).length,1,note)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('options adapter skips explicit null inputs instead of treating them as zero',()=>{
 const row={at:'2026-01-01T00:00:00Z',expectedMovePct:.1,atmIvPct:.02,spreadPct:null,returnPct:.03}
 const adapter=defaultEdgeAdapters().find(item=>item.id==='options-spread')
 assert.equal(adapter.evaluate([row]).trades,0)
})


test('options adapter scales annualized iv into the measurement horizon',()=>{
 const adapter=defaultEdgeAdapters().find(item=>item.id==='options-spread')
 const row={at:'2026-12-14T20:01:53Z',expectedMovePct:.008,atmIvPct:.2756,spreadPct:.02,returnPct:.01,direction:'long',directionalReturnPct:.01,horizonHours:1}
 assert.equal(adapter.evaluate([row]).trades,1)
 assert.equal(adapter.evaluate([{...row,expectedMovePct:.003}]).trades,0)
})



test('options adapter uses directional realized outcome when exported',()=>{
 const adapter=defaultEdgeAdapters().find(item=>item.id==='options-spread')
 const base={at:'2026-12-14T20:01:53Z',expectedMovePct:.08,atmIvPct:.05,spreadPct:.01,returnPct:-.03,horizonHours:24}
 const shortWin={...base,direction:'short',directionalReturnPct:.03}
 const longLoss={...base,direction:'long',directionalReturnPct:-.03}
 assert.equal(adapter.evaluate([shortWin]).trades,1)
 assert.ok(Math.abs(adapter.evaluate([shortWin]).netPnl-.02)<1e-12)
 assert.ok(Math.abs(adapter.evaluate([longLoss]).netPnl+.04)<1e-12)
 assert.equal(adapter.decisions([shortWin])[0].direction,'short')
})


test('options adapter requires an explicit long or short direction',()=>{
 const adapter=defaultEdgeAdapters().find(item=>item.id==='options-spread')
 const row={at:'2026-12-14T20:01:53Z',expectedMovePct:.08,atmIvPct:.05,spreadPct:.01,returnPct:.025,directionalReturnPct:.025,horizonHours:24}
 assert.equal(adapter.evaluate([row]).trades,0)
 assert.equal(adapter.evaluate([{...row,direction:'flat'}]).trades,0)
 assert.equal(adapter.evaluate([{...row,direction:'long'}]).trades,1)
})


test('vertical spreads adapter requires causal momentum-aligned decision inputs',()=>{
 const adapter=defaultEdgeAdapters().find(item=>item.id==='vertical-spreads')
 const row={at:'2026-12-18T15:00:00Z',direction:'long',signedMomentumPct:.01,rewardRiskRatio:2.5,entryCostPctOfWidth:.35,returnPct:.2,conservativeFrictionPctOfDebit:.1}
 assert.equal(adapter.decisions([row]).length,1)
 assert.equal(adapter.evaluate([row]).trades,1)
 assert.equal(adapter.evaluate([{...row,signedMomentumPct:null}]).trades,0)
 assert.equal(adapter.evaluate([{...row,direction:'short'}]).trades,0)
 assert.equal(adapter.evaluate([{...row,direction:'flat'}]).trades,0)
 assert.equal(adapter.evaluate([{...row,rewardRiskRatio:0}]).trades,0)
 assert.equal(adapter.evaluate([{...row,entryCostPctOfWidth:1}]).trades,0)
})

test('vertical spreads adapter uses fractional units and clustered-day evidence gate',()=>{
 const adapter=defaultEdgeAdapters().find(item=>item.id==='vertical-spreads')
 assert.equal(adapter.pnlUnit.net,'fractional-return')
 assert.equal(adapter.evidenceGate.minUtcDayExpectancyTStat,2)
})

test('vertical spreads adapter stress subtracts only duplicated embedded friction',()=>{
 const adapter=defaultEdgeAdapters().find(item=>item.id==='vertical-spreads')
 const row={at:'2026-12-18T15:00:00Z',direction:'long',signedMomentumPct:.01,rewardRiskRatio:2.5,entryCostPctOfWidth:.35,returnPct:.2,conservativeFrictionPctOfDebit:.1}
 assert.ok(Math.abs(adapter.evaluate([row]).netPnl-.2)<1e-12)
 assert.ok(Math.abs(adapter.evaluate([row],{stress:{costMultiplier:2}}).netPnl-.1)<1e-12)
 assert.ok(Math.abs(adapter.evaluate([row],{stress:{costMultiplier:2,verticalAdverseMove:.05}}).netPnl-.05)<1e-12)
})

test('kalshi adapter skips unsettled contracts instead of booking losses',()=>{
 const adapter=defaultEdgeAdapters().find(item=>item.id==='kalshi-maker')
 const row={at:'2026-01-01T00:00:00Z',yesPrice:.8,bestNoBidCents:60,fairProbability:.2,volatilityPerSecond:.00005,secondsToClose:600,preEntryFlow:{horizon30:{trades:100}}}
 assert.equal(adapter.evaluate([row]).trades,0)
 assert.equal(adapter.evaluate([{...row,outcome:'no'}]).trades,1)
 assert.equal(adapter.evaluate([{...row,outcome:['yes']}]).trades,0)
})

test('default adapter admission decisions ignore future-row mutations',()=>{
 const adapters=defaultEdgeAdapters()
 const at=index=>`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`
 const kalshi=Array.from({length:9},(_,index)=>({at:at(index),yesPrice:.8,bestNoBidCents:60,fairProbability:.2,volatilityPerSecond:.00005,secondsToClose:600,preEntryFlow:{horizon30:{trades:100}},settledYes:index%2===0}))
 const options=Array.from({length:9},(_,index)=>({at:at(index),expectedMovePct:.08,atmIvPct:.05,spreadPct:.01,returnPct:.025,direction:'long',directionalReturnPct:.025}))
 const vertical=Array.from({length:9},(_,index)=>({at:at(index),direction:'long',signedMomentumPct:.01,rewardRiskRatio:2.5,entryCostPctOfWidth:.35,returnPct:.025,conservativeFrictionPctOfDebit:.1}))
 const spy=Array.from({length:12},(_,index)=>({at:at(index),close:100+index*1.3}))
 for(const [adapter,rows,tradesFrom] of [
  [adapters.find(item=>item.id==='kalshi-maker'),kalshi,4],
  [adapters.find(item=>item.id==='options-spread'),options,4],
  [adapters.find(item=>item.id==='vertical-spreads'),vertical,4],
  [adapters.find(item=>item.id==='spy-rules'),spy,6]
 ])expectFutureMutationInvariant(adapter,rows,tradesFrom)
})

test('admission decisions are separate from missing realized outcomes',()=>{
 const adapters=defaultEdgeAdapters()
 const kalshi=adapters.find(item=>item.id==='kalshi-maker')
 const options=adapters.find(item=>item.id==='options-spread')
 const kalshiRow={at:'2026-01-01T00:00:00Z',yesPrice:.8,bestNoBidCents:60,fairProbability:.2,volatilityPerSecond:.00005,secondsToClose:600,preEntryFlow:{horizon30:{trades:100}}}
 const optionRow={at:'2026-01-01T00:00:00Z',expectedMovePct:.08,atmIvPct:.05,spreadPct:.01,returnPct:null,direction:'long'}
 assert.equal(kalshi.decisions([kalshiRow]).length,1)
 assert.equal(kalshi.evaluate([kalshiRow]).trades,0)
 assert.equal(options.decisions([optionRow]).length,1)
 assert.equal(options.evaluate([optionRow]).trades,0)
})

test('spy future outcome omission changes settlement but not the current admission decision',()=>{
 const adapter=defaultEdgeAdapters().find(item=>item.id==='spy-rules')
 const rows=Array.from({length:12},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index}))
 const baseline=adapter.decisions(rows,{tradesFrom:6})
 const missingOutcome=rows.map((row,index)=>index===7?{...row,close:null}:row)
 const mutated=adapter.decisions(missingOutcome,{tradesFrom:6})
 assert.deepEqual(mutated.filter(decision=>decision.index<=6),baseline.filter(decision=>decision.index<=6))
 assert.ok(adapter.evaluate(rows,{tradesFrom:6}).trades>adapter.evaluate(missingOutcome,{tradesFrom:6}).trades)
})

test('invalid spy warm-up rows do not shift out-of-sample decision indexes',()=>{
 const adapter=defaultEdgeAdapters().find(item=>item.id==='spy-rules')
 const rows=Array.from({length:14},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index}))
 const corrupt=rows.map((row,index)=>index===2?{...row,close:null}:row)
 assert.equal(adapter.evaluate(rows,{tradesFrom:8}).trades,5)
 assert.equal(adapter.evaluate(corrupt,{tradesFrom:8}).trades,5)
})

test('coach verdict notes preserve millisecond data windows despite long context',()=>{
 const dir=tempdir()
 try{
  const rows=Array.from({length:8},(_,index)=>({
   at:`2026-01-${String(index+1).padStart(2,'0')}T12:34:56.789Z`,
   close:100+index
  }))
  const adapter={
   id:'spy-rules',
   hypothesis:'long coach hypothesis '+'x'.repeat(180),
   coachProposalId:'proposal-'+'y'.repeat(90),
   decisions:causalTestDecisions,
   evaluate(rows){return {trades:1,netPnl:1,expectancy:1,winRate:1,maxDrawdown:0,profitFactor:null}}
  }
  runEdgeLab({strategies:[adapter],datasets:{'spy-rules':rows},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),at:'2026-02-01T00:00:00.000Z',runId:'full-window',trainFraction:.5})
  const note=readFileSync(join(dir,'vault','Edge lab full-window.md'),'utf8')
  assert.ok(note.includes('window 2026-01-01T12:34:56.789Z..2026-01-08T12:34:56.789Z'),note)
  assert.ok(note.includes(adapter.hypothesis))
 }finally{rmSync(dir,{recursive:true,force:true})}
})


test('small positive samples are insufficient evidence rather than research validation',()=>{
 const dir=tempdir()
 try{
  const rows=Array.from({length:14},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index*1.2}))
  const adapter=defaultEdgeAdapters().find(item=>item.id==='spy-rules')
  const result=runEdgeLab({strategies:[adapter],datasets:{'spy-rules':rows},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),runId:'small-sample-run',trainFraction:.6})
  const verdict=result.results[0]
  assert.ok(verdict.outOfSampleMetrics.netPnl>0)
  assert.equal(verdict.verdict,'insufficient-evidence')
  assert.equal(verdict.evidenceGate.status,'insufficient')
  assert.ok(verdict.evidenceGate.reasons.some(reason=>reason.includes('below minimum 30')))
 }finally{rmSync(dir,{recursive:true,force:true})}
})



test('kalshi evidence gate counts realized trade days and requires day-level statistical significance',()=>{
 const dir=tempdir()
 try{
  const rows=[]
  for(let index=0;index<40;index++)rows.push({
   at:new Date(Date.UTC(2026,0,1+index)).toISOString(),
   ticker:`T${index}`,
   yesPrice:.8,
   bestNoBidCents:40,
   fairProbability:.28,volatilityPerSecond:.00005,
   settledYes:false,
   secondsToClose:600
  })
  // Continuous input rows span many days, but realized trades stop after day 20.
  for(let index=40;index<80;index++)rows.push({
   at:new Date(Date.UTC(2026,0,1+index)).toISOString(),
   ticker:`U${index}`,
   yesPrice:.8,
   bestNoBidCents:60,
   fairProbability:.8,volatilityPerSecond:.00005,
   settledYes:true,
   secondsToClose:600
  })
  const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,prospectiveStart:null})
  const result=runEdgeLab({strategies:[adapter],datasets:{'kalshi-maker':rows},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),runId:'day-truth-run',trainFraction:.25})
  const verdict=result.results[0]
  assert.equal(verdict.evidenceGate.outOfSampleDays,20)
  assert.equal(verdict.evidenceGate.status,'insufficient')
  assert.ok(verdict.evidenceGate.reasons.some(reason=>reason.includes('t-stat')))
 }finally{rmSync(dir,{recursive:true,force:true})}
})


test('prospective freeze excludes diagnostic-motivated formation rows from kalshi evidence',()=>{
 const dir=tempdir()
 try{
  const rows=[]
  for(let index=0;index<8;index++)rows.push({
   at:new Date(Date.UTC(2026,11,18,18,5+index*8)).toISOString(),
   ticker:`P${index}`,
   yesPrice:.8,
   bestNoBidCents:40,
   fairProbability:.28,volatilityPerSecond:.00005,
   settledYes:index>=5,
   secondsToClose:600
  })
  const result=runEdgeLab({strategies:[kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null})],datasets:{'kalshi-maker':rows},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),runId:'prospective-run',trainFraction:.25})
  const verdict=result.results[0]
  assert.equal(verdict.prospectiveEvidence.tradesFrom,5)
  assert.equal(verdict.outOfSampleMetrics.trades,3)
  assert.equal(verdict.formationOutOfSampleMetrics.trades,3)
  assert.ok(verdict.formationOutOfSampleMetrics.netPnl>verdict.outOfSampleMetrics.netPnl)
  const note=readFileSync(join(dir,'vault','Edge lab prospective-run.md'),'utf8')
  assert.ok(note.includes('prospective evidence starts'))
  assert.ok(note.includes('formation OOS trades 3'))
  assert.ok(note.includes('diagnostic-motivated; excluded from acceptance'))
  assert.ok(note.includes('formation stress '))
  assert.ok(note.includes('maxVolatilityPerSecond=0.0001'))
  assert.ok(note.includes('entrySides="no"'))
  for(const stress of verdict.stressMetrics)assert.ok(stress.metrics.trades<=3,`${stress.id} must not count formation trades`)
  assert.equal(verdict.formationStressMetrics.length,5)
  const formationStressById=Object.fromEntries(verdict.formationStressMetrics.map(stress=>[stress.id,stress]))
  assert.equal(formationStressById['adverse-fill'].metrics.trades,3)
  assert.equal(formationStressById['sparse-liquidity'].metrics.trades,2)
  assert.ok(verdict.formationStressMetrics.every(stress=>stress.metrics.trades<=3))
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('kalshi capacity evidence requires same-price tape to cover visible queue plus full modeled size',()=>{
 const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,prospectiveStart:null})
 const base={
  at:'2026-12-18T18:00:00Z',ticker:'CAP',yesPrice:.4,bestNoBidCents:54,fairProbability:.4,volatilityPerSecond:.00005,secondsToClose:600,
  settledYes:false,bestNoBidQuantity:5,noFillEvidence:'through',noFillAt:'2026-12-18T18:00:05Z',noFillThroughTradeQuantity:100
 }
 assert.equal(adapter.evaluate([{...base,noFillQuantityAtBidObserved:14.99}]).trades,0)
 assert.equal(adapter.evaluate([{...base,noFillQuantityAtBidObserved:14.99}]).diagnostics.fillCapacityEvidenceInsufficient,1)
 assert.equal(adapter.evaluate([{...base,noFillQuantityAtBidObserved:15}]).trades,1)
 assert.equal(adapter.evaluate([{...base,noFillQuantityAtBidObserved:null}]).trades,0)
 assert.equal(adapter.evaluate([{...base,bestNoBidQuantity:null,noFillQuantityAtBidObserved:100}]).trades,0)
})

test('kalshi taker band uses complement ask capacity fees and latency protection cost',()=>{
 const adapter=kalshiTakerBandAdapter({maxSecondsToClose:null,minPreEntryTrades30:null})
 const base={
  at:'2026-12-18T20:30:00Z',ticker:'TAKER',yesPrice:.4,bestYesBidCents:50,bestYesBidQuantity:25,bestNoBidCents:48,bestNoBidQuantity:25,fairProbability:.4,volatilityPerSecond:.00005,secondsToClose:600,settledYes:false,
  postLatencyLiquidity:{buyNo:{state:'maintained-or-better',observedAfterSeconds:5.1,referenceBidCents:50,referenceQuantity:25,bestBidCents:51,bestBidQuantity:22,quantityAtOrAboveReference:29},buyYes:{state:'worse',observedAfterSeconds:5.1,referenceBidCents:48,referenceQuantity:25,bestBidCents:46,bestBidQuantity:20,quantityAtOrAboveReference:0}}
 }
 const result=adapter.evaluate([base])
 assert.equal(result.trades,1)
 assert.equal(result.netPnl,4.82)
 assert.equal(adapter.evaluate([{...base,bestYesBidQuantity:9.99}]).trades,0)
 assert.equal(adapter.evaluate([{...base,bestYesBidCents:61}]).trades,0)
 assert.equal(adapter.evaluate([{...base,bestYesBidCents:25}]).trades,0)
 assert.equal(adapter.evaluate([{...base,fairProbability:.53}]).trades,0)
 assert.equal(adapter.evaluate([base],{stress:{kalshiAdverseMove:.02}}).netPnl,4.62)
 assert.equal(adapter.evaluate([base],{stress:{fillLatencySeconds:5}}).netPnl,4.32)
 assert.equal(adapter.evaluate([base],{stress:{costMultiplier:2,makerFeeCoefficient:.035}}).netPnl,4.65)
 assert.equal(adapter.evaluate([base],{stress:{makerFeeCoefficient:.0175}}).netPnl,4.82)
 assert.ok(adapter.incumbent)
 const yesWin=adapter.incumbent.evaluate([{...base,fairProbability:.62,settledYes:true}])
 assert.equal(yesWin.trades,1)
 assert.ok(yesWin.netPnl>4.5)
 assert.equal(adapter.incumbent.evaluate([{...base,fairProbability:.62,settledYes:false}]).netPnl<0,true)
 assert.equal(adapter.incumbent.evaluate([{...base,fairProbability:.62,bestNoBidQuantity:9.99}]).trades,0)
 assert.equal(result.diagnostics.postLatencyEvidenceTrades,1)
 assert.equal(result.diagnostics.postLatencyMeasuredTrades,1)
 assert.equal(result.diagnostics.postLatencyMaintainedTrades,1)
 assert.equal(result.diagnostics.postLatencyQuantityInsufficientTrades,0)
 assert.equal(adapter.evaluate([{...base,postLatencyLiquidity:null}]).diagnostics.postLatencyMissingTrades,1)
 const worse=adapter.evaluate([{...base,postLatencyLiquidity:{buyNo:{state:'worse',observedAfterSeconds:30,referenceBidCents:50,bestBidCents:47,quantityAtOrAboveReference:3}}}])
 assert.equal(worse.diagnostics.postLatencyWorseTrades,1)
 assert.equal(worse.diagnostics.postLatencyWorseMeanAdverseCents,3)
 assert.equal(worse.diagnostics.postLatencyStaleTrades,1)
 assert.equal(worse.diagnostics.postLatencyQuantityInsufficientTrades,1)
 const prospectiveBase={...base,at:'2026-12-18T21:03:00Z'}
 assert.equal(adapter.evaluate([{...prospectiveBase,postLatencyLiquidity:null}]).trades,0)
 assert.equal(adapter.evaluate([{...prospectiveBase,postLatencyLiquidity:null}]).diagnostics.postLatencyMissingEvidenceExcluded,1)
 assert.equal(adapter.evaluate([{...prospectiveBase,postLatencyLiquidity:{buyNo:{state:'worse',observedAfterSeconds:5,referenceBidCents:50,bestBidCents:47,quantityAtOrAboveReference:25}}}]).trades,0)
 assert.equal(adapter.evaluate([{...prospectiveBase,postLatencyLiquidity:{buyNo:{state:'worse',observedAfterSeconds:5,referenceBidCents:50,bestBidCents:47,quantityAtOrAboveReference:25}}}]).diagnostics.postLatencyDeterioratedExcluded,1)
 assert.equal(adapter.evaluate([{...prospectiveBase,postLatencyLiquidity:{buyNo:{state:'maintained-or-better',observedAfterSeconds:5,referenceBidCents:50,bestBidCents:50,quantityAtOrAboveReference:9}}}]).trades,0)
 assert.equal(adapter.evaluate([{...prospectiveBase,postLatencyLiquidity:{buyNo:{state:'maintained-or-better',observedAfterSeconds:5,referenceBidCents:50,bestBidCents:50,quantityAtOrAboveReference:9}}}]).diagnostics.postLatencyCapacityExcluded,1)
 const staleProspective=adapter.evaluate([{...prospectiveBase,postLatencyLiquidity:{buyNo:{state:'maintained-or-better',observedAfterSeconds:9,referenceBidCents:50,bestBidCents:50,quantityAtOrAboveReference:25}}}])
 assert.equal(staleProspective.trades,0)
 assert.equal(staleProspective.diagnostics.postLatencyStaleEvidenceExcluded,1)
 assert.equal(adapter.evaluate([prospectiveBase]).trades,1)
 assert.equal(adapter.prospectiveStart,'2026-12-18T21:00:00Z')
 assert.equal(result.diagnostics.blindBandTrades,1)
 assert.equal(typeof result.diagnostics.blindBandNet,'number')
 assert.equal(typeof result.diagnostics.blindBandWinRate,'number')
 const noEdge=adapter.evaluate([{...base,fairProbability:.53}])
 assert.equal(noEdge.trades,0)
 assert.equal(noEdge.diagnostics.blindBandTrades,1)
})

test('prospective freeze boundary does not retreat as later rows enlarge the train split',()=>{
 const dir=tempdir()
 try{
  const rows=[]
  for(let index=0;index<8;index++)rows.push({
   at:new Date(Date.UTC(2026,11,18,18,5+index*8)).toISOString(),
   ticker:`B${index}`,
   yesPrice:.8,
   bestNoBidCents:40,
   fairProbability:.28,volatilityPerSecond:.00005,
   settledYes:index>=2,
   secondsToClose:600
  })
  const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,prospectiveStart:'2026-12-18T18:20:00Z'})
  const result=runEdgeLab({strategies:[adapter],datasets:{'kalshi-maker':rows},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),runId:'freeze-boundary-run',trainFraction:.75})
  const verdict=result.results[0]
  assert.equal(verdict.prospectiveEvidence.tradesFrom,2)
  assert.equal(verdict.outOfSampleMetrics.trades,6)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('edge verdict exposes formation fill eligibility timing and capacity truth',()=>{
 const dir=tempdir()
 try{
  const rows=[]
  for(let index=0;index<4;index++){
   const at=new Date(Date.UTC(2026,11,18,18,index)).toISOString()
   const fillAt=new Date(Date.UTC(2026,11,18,18,index,1)).toISOString()
   const milestoneAt=new Date(Date.UTC(2026,11,18,18,index,6)).toISOString()
   rows.push({at,ticker:`F${index}`,yesPrice:.8,bestNoBidCents:40,bestNoBidQuantity:5,fairProbability:.28,volatilityPerSecond:.00005,secondsToClose:600,settledYes:false,noFillEvidence:'through',noFillAt:fillAt,noFillQuantityAtBidObserved:15,noFillThroughTradeQuantity:20,noFillThroughAfter5s:{at:milestoneAt,price:.39,throughTradeQuantity:20,quantityAtBidObserved:15,tradesAtBidObserved:1}})
  }
  const result=runEdgeLab({strategies:[kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null})],datasets:{'kalshi-maker':rows},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),runId:'fill-truth-run',trainFraction:.25})
  assert.equal(result.results[0].formationOutOfSampleMetrics.diagnostics.fillEligibleTrades,3)
  const note=readFileSync(join(dir,'vault','Edge lab fill-truth-run.md'),'utf8')
  assert.ok(note.includes('formation fill 3/3 eligible · timing 0 · capacity 0'))
  assert.ok(note.includes('submission-latency net'))
  assert.ok(note.includes('(fill 3/3 eligible · timing 0 · capacity 0'))
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('latency stress uses the first through event after modeled submission delay with matching capacity evidence',()=>{
 const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,prospectiveStart:null})
 const base={
  at:'2026-12-18T18:00:00Z',ticker:'LAT',yesPrice:.4,bestNoBidCents:54,fairProbability:.4,volatilityPerSecond:.00005,secondsToClose:600,
  settledYes:false,bestNoBidQuantity:5,noFillEvidence:'through',noFillAt:'2026-12-18T18:00:01Z',noFillQuantityAtBidObserved:0,noFillThroughTradeQuantity:100,
  noFillThroughEvents:[
   {at:'2026-12-18T18:00:01Z',price:.53,throughTradeQuantity:100,quantityAtBidObserved:0,tradesAtBidObserved:0},
   {at:'2026-12-18T18:00:06Z',price:.53,throughTradeQuantity:20,quantityAtBidObserved:15,tradesAtBidObserved:2}
  ]
 }
 assert.equal(adapter.evaluate([base],{stress:{fillLatencySeconds:5}}).trades,1)
 assert.equal(adapter.evaluate([{...base,noFillThroughEvents:[base.noFillThroughEvents[0]]}],{stress:{fillLatencySeconds:5}}).trades,0)
 assert.equal(adapter.evaluate([{...base,noFillThroughEvents:[{...base.noFillThroughEvents[1],quantityAtBidObserved:14.99}]}],{stress:{fillLatencySeconds:5}}).trades,0)
 assert.equal(adapter.evaluate([{...base,noFillThroughEvents:undefined}],{stress:{fillLatencySeconds:5}}).trades,0)
 const milestone={at:'2026-12-18T18:00:06Z',price:.53,throughTradeQuantity:20,quantityAtBidObserved:15,tradesAtBidObserved:2}
 assert.equal(adapter.evaluate([{...base,noFillThroughEvents:undefined,noFillThroughAfter5s:milestone}],{stress:{fillLatencySeconds:5}}).trades,1)
 assert.equal(adapter.evaluate([{...base,noFillThroughEvents:undefined,noFillThroughAfter5s:{...milestone,quantityAtBidObserved:14.99}}],{stress:{fillLatencySeconds:5}}).trades,0)
 assert.equal(adapter.evaluate([{...base,noFillThroughEvents:undefined,noFillThroughAfter5s:null}],{stress:{fillLatencySeconds:5}}).trades,0)
 assert.equal(adapter.evaluate([{...base,noFillAt:'2026-12-18T18:00:06Z',noFillQuantityAtBidObserved:15,noFillThroughEvents:undefined,noFillThroughAfter5s:undefined}]).trades,0)
 assert.equal(adapter.evaluate([{...base,noFillAt:'2026-12-18T18:00:04.999Z',noFillQuantityAtBidObserved:15,noFillThroughEvents:undefined,noFillThroughAfter5s:undefined}]).trades,1)
})

test('stress gates reject a positive backtest that adverse fills ruin',()=>{
 const dir=tempdir()
 try{
  const rows=Array.from({length:100},(_,index)=>({
   at:new Date(Date.UTC(2026,0,1+index)).toISOString(),
   yesPrice:.95,
   fairProbability:.98,volatilityPerSecond:.00005,
   settledYes:index<60||index%10!==9
  }))
  const adapter=kalshiMakerAdapter({minNoPrice:null,maxSecondsToClose:null,minPreEntryTrades30:null,entrySides:'both',prospectiveStart:null})
  const result=runEdgeLab({strategies:[adapter],datasets:{'kalshi-maker':rows},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),runId:'stress-run',trainFraction:.6})
  assert.equal(result.results[0].stressMetrics.length,5)
  assert.equal(result.results[0].verdict,'rejected')
  assert.ok(result.results[0].stressMetrics.some(stress=>stress.ruined))
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('incumbent comparison blocks candidates that do not improve out-of-sample replay',()=>{
 const dir=tempdir()
 try{
  const rows=Array.from({length:8},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,close:100+index}))
  const evaluate=rows=>({trades:1,netPnl:2,expectancy:2,winRate:1,maxDrawdown:0,profitFactor:null})
  const decisions=causalTestDecisions
  const candidate={id:'spy-rules',genome:{variant:'candidate'},evidenceGate:{minOutOfSampleTrades:1,minOutOfSampleDays:1},incumbent:{evaluate,decisions},evaluate,decisions,stressProof:true}
  const result=runEdgeLab({strategies:[candidate],datasets:{'spy-rules':rows},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),runId:'incumbent-run',trainFraction:.5})
  assert.equal(result.results[0].beatsIncumbent,false)
  assert.equal(result.results[0].verdict,'rejected')
  assert.equal(result.results[0].incumbentMetrics.netPnl,2)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('engines cockpit exposes report-only chain quality without implying filtering',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['Q PASS','WARN','HIGH','CRIT','REPORT-ONLY','dataset.quality','qualityLabel'])assert.ok(app.includes(needle),needle)
})
