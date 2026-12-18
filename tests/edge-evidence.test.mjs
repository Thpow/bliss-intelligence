import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,mkdirSync,utimesSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {appendEntry} from '../corpus/sealed.mjs'
import {edgeEvidenceSummary} from '../edge-evidence.mjs'

test('edge evidence summarizes real datasets and sealed verdicts without fabrication',()=>{
 const root=mkdtempSync(join(tmpdir(),'edge-evidence-'))
 const dataDir=join(root,'data'),corpusDir=join(root,'corpus')
 mkdirSync(dataDir,{recursive:true})
 writeFileSync(join(dataDir,'spy-rules.json'),JSON.stringify([{at:'2026-12-08T14:30:00Z',close:700},{at:'2026-12-08T14:35:00Z',close:701}]))
 writeFileSync(join(dataDir,'options-spread.json'),JSON.stringify([
  {at:'2026-12-14T10:00:00Z',expectedMovePct:.02,atmIvPct:.2,spreadPct:.01,returnPct:.01,dataQuality:{severity:'pass',flags:[]},qualityPolicy:'report-only-not-filtered'},
  {at:'2026-12-14T11:00:00Z',expectedMovePct:.02,atmIvPct:1.2,spreadPct:.01,returnPct:.01,dataQuality:{severity:'high',flags:['atm-iv-over-100pct']},qualityPolicy:'report-only-not-filtered'}
 ]))
 appendEntry(corpusDir,{at:'2026-12-15T00:00:00Z',body:'Edge lab verdict: rejected; adapter spy-rules; OOS trades 0',provenance:'machine',sourceRefs:['edge-lab:test','edge-lab-adapter:spy-rules']})
 const result=edgeEvidenceSummary({dataDir,corpusDir,now:new Date('2026-12-15T00:00:00Z')})
 const spy=result.datasets.find(row=>row.id==='spy-rules')
 assert.equal(spy.rows,2)
 assert.equal(spy.missing,false)
 assert.match(spy.hash,/^[0-9a-f]{64}$/)
 const options=result.datasets.find(row=>row.id==='options-spread')
 assert.equal(options.missing,false)
 assert.equal(options.quality.rowsWithQuality,2)
 assert.equal(options.quality.severities.pass,1)
 assert.equal(options.quality.severities.high,1)
 assert.equal(options.quality.flags['atm-iv-over-100pct'],1)
 assert.equal(options.quality.reportOnlyRows,2)
 assert.equal(result.verdicts.length,1)
 assert.match(result.verdicts[0].body,/adapter spy-rules/)
})

test('edge evidence exposes timestamp integrity and adapter input coverage as machine-readable data quality',()=>{
 const root=mkdtempSync(join(tmpdir(),'edge-quality-'))
 const dataDir=join(root,'data'),corpusDir=join(root,'corpus')
 mkdirSync(dataDir,{recursive:true})
 writeFileSync(join(dataDir,'spy-rules.json'),JSON.stringify([
  {at:'2026-01-01T00:00:00Z',close:100},
  {at:'not-a-time',close:101},
  {at:'2026-01-01T00:00:00Z',close:102},
  {at:'2025-12-31T23:59:00Z',close:103},
  {at:'2026-01-01T00:10:00Z',close:null},
  {at:'2026-01-01T00:20:00Z',close:104},
  'bad'
 ]))
 writeFileSync(join(dataDir,'kalshi-maker.json'),JSON.stringify([
  {at:'2026-01-01T00:00:00Z',yesPrice:.4,fairProbability:.8,outcome:'yes'},
  {at:'2026-01-01T00:01:00Z',yesPrice:.4},
  {at:'2026-01-01T00:02:00Z',yesPrice:.4,settledYes:false}
 ]))
 writeFileSync(join(dataDir,'options-spread.json'),JSON.stringify([
  {at:'2026-01-01T00:00:00Z',expectedMovePct:.08,atmIvPct:.05,spreadPct:.01,returnPct:.02},
  {at:'2026-01-01T00:01:00Z',expectedMovePct:.08,atmIvPct:.05,returnPct:.01}
 ]))
 const result=edgeEvidenceSummary({dataDir,corpusDir,now:new Date('2026-01-01T00:30:00Z')})
 const spy=result.datasets.find(row=>row.id==='spy-rules')
 assert.equal(spy.integrity.version,'edge-data-quality-v1')
 assert.equal(spy.integrity.objectRows,6)
 assert.equal(spy.integrity.nonObjectRows,1)
 assert.deepEqual({
  validRows:spy.integrity.timestamps.validRows,
  invalidRows:spy.integrity.timestamps.invalidRows,
  duplicateTimestamps:spy.integrity.timestamps.duplicateTimestamps,
  duplicateTimestampRows:spy.integrity.timestamps.duplicateTimestampRows,
  outOfOrderRows:spy.integrity.timestamps.outOfOrderRows,
  medianGapSeconds:spy.integrity.timestamps.medianGapSeconds,
  largestGapSeconds:spy.integrity.timestamps.largestGapSeconds
 },{validRows:5,invalidRows:2,duplicateTimestamps:1,duplicateTimestampRows:1,outOfOrderRows:1,medianGapSeconds:600,largestGapSeconds:600})
 assert.equal(spy.integrity.coverage.decisionInputRows,5)
 assert.equal(spy.integrity.coverage.realizedOutcomeRows,3)
 assert.equal(spy.integrity.coverage.realizedOutcomeEligibleRows,6)
 const kalshi=result.datasets.find(row=>row.id==='kalshi-maker')
 assert.equal(kalshi.integrity.coverage.decisionInputRows,1)
 assert.equal(kalshi.integrity.coverage.realizedOutcomeRows,2)
 assert.equal(kalshi.integrity.coverage.decisionInputCoverage,1/3)
 const options=result.datasets.find(row=>row.id==='options-spread')
 assert.equal(options.integrity.coverage.decisionInputRows,1)
 assert.equal(options.integrity.coverage.realizedOutcomeRows,2)
 assert.equal(options.integrity.coverage.realizedOutcomeCoverage,1)
})

test('edge evidence dataset cache refreshes only when file identity or content metadata changes',()=>{
 const root=mkdtempSync(join(tmpdir(),'edge-cache-'))
 const dataDir=join(root,'data'),corpusDir=join(root,'corpus')
 mkdirSync(dataDir,{recursive:true})
 const file=join(dataDir,'kalshi-maker.json')
 const row=at=>({at,yesPrice:.4,fairProbability:.8,outcome:'yes'})
 writeFileSync(file,JSON.stringify([row('2026-01-01T00:00:00Z')]))
 utimesSync(file,new Date('2026-01-01T00:00:00Z'),new Date('2026-01-01T00:00:00Z'))
 const first=edgeEvidenceSummary({dataDir,corpusDir}).datasets.find(row=>row.id==='kalshi-maker')
 const second=edgeEvidenceSummary({dataDir,corpusDir}).datasets.find(row=>row.id==='kalshi-maker')
 assert.equal(first.rows,1)
 assert.equal(second.rows,1)
 assert.equal(second.hash,first.hash)
 writeFileSync(file,JSON.stringify([row('2026-01-01T00:00:00Z'),row('2026-01-01T00:01:00Z')]))
 utimesSync(file,new Date('2026-01-01T00:00:01Z'),new Date('2026-01-01T00:00:01Z'))
 const third=edgeEvidenceSummary({dataDir,corpusDir}).datasets.find(row=>row.id==='kalshi-maker')
 assert.equal(third.rows,2)
 assert.notEqual(third.hash,first.hash)
})
