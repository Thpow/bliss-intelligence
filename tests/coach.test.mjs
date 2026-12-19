import test from 'node:test'
import assert from 'node:assert/strict'
import {appendFileSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {readEntries,verifyCorpus} from '../corpus/sealed.mjs'
import {filterDatasetForProposal,mineSetupPatterns,proposeCoachExperiment,runCoachExperiment} from '../coach.mjs'

function tempdir(){return mkdtempSync(join(tmpdir(),'coach-'))}
function trip(index,pnl,r){
 return {
  underlying:'SPY',strategy:'put_spread',centerId:'PC3',outcome:pnl>0?'win':'loss',netPnlUsd:pnl,r,
  closedAt:`2026-01-${String(index).padStart(2,'0')}T00:00:00Z`,
  attribution:{thesisUsd:pnl*.5,timingUsd:pnl*.2,exitUsd:pnl*.3,haircutUsd:-1}
 }
}

test('coach mines setup patterns deterministically and proposes a conservative experiment',()=>{
 const attribution={trips:[trip(1,-20,-.5),trip(2,-10,-.25),trip(3,8,.2)]}
 const patterns=mineSetupPatterns(attribution.trips)
 assert.equal(patterns.length,1)
 assert.equal(patterns[0].setup,'SPY put spread')
 assert.equal(patterns[0].tradeCount,3)
 const mined=proposeCoachExperiment(attribution,{now:new Date('2026-02-02T00:00:00Z')})
 assert.equal(mined.proposal.adapterId,'options-spread')
 assert.equal(mined.proposal.baseline.losses,2)
 assert.equal(mined.proposal.autoApply,false)
 assert.match(mined.proposal.hypothesis,/tighten entry selection/)
})



test('coach ignores unverified close-intent reconstructions',()=>{
 const attribution={trips:[{...trip(1,-20,-.5),brokerVerified:false},{...trip(2,-10,-.25),brokerVerified:false}]}
 const mined=proposeCoachExperiment(attribution,{now:new Date('2026-02-02T00:00:00Z')})
 assert.equal(mined.status,'insufficient-evidence')
 assert.equal(mined.proposal,null)
})

test('coach week, adapter routing, setup labels, and small R values stay precise',()=>{
 const boundaryTrips=[
  {...trip(1,-.02,-.004)},
  {...trip(2,-.02,-.004)}
 ]
 const mined=proposeCoachExperiment({trips:boundaryTrips},{now:new Date('2022-01-01T00:00:00Z')})
 assert.equal(mined.proposal.week,'2021-W52')
 assert.equal(mined.proposal.baseline.meanR,-0.004)
 assert.match(mined.proposal.hypothesis,/tighten entry selection/)
 const spyTrips=[{...trip(1,-20,-.5),strategy:'spy_rules'},{...trip(2,-10,-.25),strategy:'spy_rules'}]
 assert.equal(proposeCoachExperiment({trips:spyTrips},{now:new Date('2026-02-02T00:00:00Z')}).proposal.adapterId,'spy-rules')
 const proposal={underlying:'SPY',strategy:'put_spread',setup:'SPY put spread'}
 assert.equal(filterDatasetForProposal([{underlying:'SPY',setup:'SPY call spread',strategy:'put_spread'}],proposal).length,0)
 assert.equal(filterDatasetForProposal([{underlying:'SPY',setup:'SPY put spread'}],proposal).length,1)
 assert.equal(filterDatasetForProposal([{underlying:'SPY',setup:'put spread'}],proposal).length,1)
 assert.equal(filterDatasetForProposal([{underlying:'SPY',setup:'call spread'}],proposal).length,0)
})

test('coach proposal runs through edge lab and writes a cited verdict note',()=>{
 const dir=tempdir()
 try{
  const attribution={trips:[trip(1,-20,-.5),trip(2,-10,-.25)]}
  const options=Array.from({length:10},(_,index)=>({
   at:`2026-01-${String(index+1).padStart(2,'0')}T12:34:56.789Z`,
   expectedMovePct:.08,
   atmIvPct:.05,
   spreadPct:.01,
   returnPct:.025,
   direction:'long',
   directionalReturnPct:.025,
   underlying:'SPY',
   strategy:'put_spread'
  }))
  const unrelated=options.map(row=>({...row,underlying:'QQQ'}))
  const result=runCoachExperiment({attribution,datasets:{'options-spread':[...options,...unrelated]},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),now:new Date('2026-02-02T00:00:00Z')})
  assert.equal(result.status,'tested')
  assert.equal(result.edgeLab.results.length,1)
  assert.equal(result.edgeLab.results[0].dataWindow.rows,10)
  assert.equal(result.edgeLab.results[0].beatsIncumbent,false)
  assert.ok(result.edgeLab.results[0].incumbentMetrics)
  assert.equal(verifyCorpus(join(dir,'corpus')).count,1)
  const note=readFileSync(result.edgeLab.noteFile,'utf8')
  assert.match(note,new RegExp(result.proposal.id))
  assert.match(note,/OOS trades/)
  const generatedLine=note.split('\n').find(line=>line.startsWith('- '))
  assert.ok(generatedLine.includes('insufficient-evidence'))
  assert.ok(generatedLine.indexOf('insufficient-evidence')<60)
  assert.match(note,/\[entry:[0-9a-f]{64}\]/)
  const sealedBody=readEntries(join(dir,'corpus')).at(-1).body
  assert.match(sealedBody,/SPY put spread/)
  assert.match(sealedBody,/without hiding the observed journal loss\/behavior/)
  assert.ok(readEntries(join(dir,'corpus')).at(-1).sourceRefs.includes(`coach-proposal:${result.proposal.id}`))
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('coach never fabricates a verdict when the adapter dataset is absent',()=>{
 const dir=tempdir()
 try{
  const attribution={trips:[trip(1,-20,-.5),trip(2,-10,-.25)]}
  const result=runCoachExperiment({attribution,datasets:{},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),now:new Date('2026-02-02T00:00:00Z')})
  assert.equal(result.status,'missing-dataset')
  assert.equal(result.missingDataset,'options-spread')
  assert.equal(verifyCorpus(join(dir,'corpus')).count,0)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('same-week coach reruns preserve operator annotations outside the generated block',()=>{
 const dir=tempdir()
 try{
  const attribution={trips:[trip(1,-20,-.5),trip(2,-10,-.25)]}
  const rows=Array.from({length:10},(_,index)=>({at:`2026-01-${String(index+1).padStart(2,'0')}T00:00:00Z`,expectedMovePct:.08,atmIvPct:.05,spreadPct:.01,returnPct:.025,underlying:'SPY',strategy:'put_spread'}))
  const options={attribution,datasets:{'options-spread':rows},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),now:new Date('2026-02-02T00:00:00Z')}
  const first=runCoachExperiment(options)
  appendFileSync(first.edgeLab.noteFile,'\nOperator annotation: review before promotion.\n')
  const second=runCoachExperiment(options)
  const note=readFileSync(second.edgeLab.noteFile,'utf8')
  assert.equal(first.edgeLab.noteFile,second.edgeLab.noteFile)
  assert.match(note,/Operator annotation: review before promotion/)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('coach fails closed when rows do not match the proposed setup',()=>{
 const dir=tempdir()
 try{
  const attribution={trips:[trip(1,-20,-.5),trip(2,-10,-.25)]}
  const rows=Array.from({length:4},(_,index)=>({at:`2026-01-${index+1}`,expectedMovePct:.08,atmIvPct:.05,spreadPct:.01,returnPct:.025,underlying:'QQQ',strategy:'put_spread'}))
  const result=runCoachExperiment({attribution,datasets:{'options-spread':rows},corpusDir:join(dir,'corpus'),vaultDir:join(dir,'vault'),now:new Date('2026-02-02T00:00:00Z')})
  assert.equal(result.status,'missing-setup-dataset')
  assert.equal(result.matchedRows,0)
  assert.equal(verifyCorpus(join(dir,'corpus')).count,0)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('server wires weekly coach cycle and strata exposes the experiment',()=>{
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 for(const needle of ['runCoachCycle','loadEdgeLabDatasets','/coach/run',"path==='/coach'",'edgeCoach'])assert.ok(server.includes(needle),needle)
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes('Edge Lab experiment'))
})
