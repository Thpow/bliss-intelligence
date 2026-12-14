import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {bootstrapMeanCi,expectancyVerdicts,fileExpectancyRecommendations} from '../ledger/expectancy.mjs'
import {verifyCorpus} from '../corpus/sealed.mjs'

function trip(r,strategy='test-strategy',centerId='PC3'){
 return {centerId,strategy,r,netPnlUsd:r*100,outcome:r>0?'win':'loss',theoryId:`T-test-${String(r).replace('.','-')}`}
}

test('bootstrap CI is deterministic and brackets the mean',()=>{
 const first=bootstrapMeanCi([.8,1,1.2],{key:'x'})
 const second=bootstrapMeanCi([.8,1,1.2],{key:'x'})
 assert.deepEqual(first,second)
 assert.ok(first.low<=first.mean&&first.mean<=first.high)
})
test('promotion is recommended only when count and positive CI gate pass',()=>{
 const report=expectancyVerdicts([trip(.8),trip(1),trip(1.2),trip(.9),trip(1.1)])
 const verdict=report.verdicts[0]
 assert.equal(verdict.verdict,'promotable-edge')
 assert.equal(verdict.promotionRecommended,true)
 assert.ok(verdict.ci90R[0]>0)
 const small=expectancyVerdicts([trip(1),trip(1),trip(1),trip(1)]).verdicts[0]
 assert.equal(small.promotionRecommended,false)
 assert.equal(small.verdict,'insufficient-sample')
 const negative=expectancyVerdicts([trip(-.8),trip(-1),trip(-1.2),trip(-.9),trip(-1.1)]).verdicts[0]
 assert.equal(negative.promotionRecommended,false)
 assert.equal(negative.verdict,'negative-expectancy')
 assert.ok(negative.excludesZero)
})
test('promotions become sealed approval requests and are never auto-applied',()=>{
 const dir=mkdtempSync(join(tmpdir(),'expectancy-'))
 const file=join(dir,'approvals.json')
 const corpus=join(dir,'corpus')
 const report=expectancyVerdicts([trip(.8),trip(1),trip(1.2),trip(.9),trip(1.1)])
 const requests=fileExpectancyRecommendations(file,corpus,report)
 assert.equal(requests.length,1)
 assert.equal(requests[0].approval.status,'pending')
 assert.equal(requests[0].approval.kind,'clamp-change')
 assert.equal(requests[0].approval.payload.autoApply,false)
 assert.equal(JSON.parse(readFileSync(file,'utf8')).length,1)
 assert.equal(verifyCorpus(corpus).ok,true)
 const again=fileExpectancyRecommendations(file,corpus,report)
 assert.equal(again[0].created,false)
 assert.equal(JSON.parse(readFileSync(file,'utf8')).length,1)
})
