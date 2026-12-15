import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,mkdirSync} from 'node:fs'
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
