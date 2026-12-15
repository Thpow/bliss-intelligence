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
 appendEntry(corpusDir,{at:'2026-12-15T00:00:00Z',body:'Edge lab verdict: rejected; adapter spy-rules; OOS trades 0',provenance:'machine',sourceRefs:['edge-lab:test','edge-lab-adapter:spy-rules']})
 const result=edgeEvidenceSummary({dataDir,corpusDir,now:new Date('2026-12-15T00:00:00Z')})
 const spy=result.datasets.find(row=>row.id==='spy-rules')
 assert.equal(spy.rows,2)
 assert.equal(spy.missing,false)
 assert.equal(result.datasets.find(row=>row.id==='options-spread').missing,true)
 assert.equal(result.verdicts.length,1)
 assert.match(result.verdicts[0].body,/adapter spy-rules/)
})
