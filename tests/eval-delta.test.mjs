import test from 'node:test'
import assert from 'node:assert/strict'
import {compareEvalReports,evalDeltaMarkdown,improvementProposals} from '../improvement.mjs'

function report({median=9,mean=9,off=0,reasons=[]}={}){
 return {
  frozenEvalCount:20,
  providers:[{provider:'rules',count:20,medianScore:median,meanScore:mean,offTaskCount:off*20,offTaskRate:off}],
  rows:(reasons.length?reasons:['ok']).map((reason,index)=>({id:`row-${index}`,type:'signal',provider:'rules',inputHash:`hash-${index}`,grade:{score:8,reasons:reason==='ok'?[]:[reason]}}))
 }
}

test('eval delta passes unchanged or improved providers',()=>{
 const result=compareEvalReports(report({median:9,mean:9}),report({median:10,mean:9.5}))
 assert.equal(result.passed,true)
 assert.equal(result.providers[0].medianDelta,1)
 assert.equal(result.providers[0].meanDelta,.5)
 assert.deepEqual(result.regressions,[])
})

test('eval delta fails score or off-task regressions',()=>{
 const result=compareEvalReports(report({median:10,mean:9.5}),report({median:9,mean:9.4,off:.05}))
 assert.equal(result.passed,false)
 assert.equal(result.regressions.length,1)
 assert.equal(result.regressions[0].provider,'rules')
})

test('eval delta fails when a frozen eval input changes',()=>{
 const baseline=report()
 const candidate=report()
 candidate.rows=[{...candidate.rows[0],inputHash:'different-hash'}]
 const result=compareEvalReports(baseline,candidate)
 assert.equal(result.passed,false)
 assert.equal(result.regressions[0].suiteMismatch[0].changed,true)
})

test('eval delta fails when frozen eval rows are added or removed',()=>{
 const baseline=report()
 const removed=report()
 removed.rows=[]
 assert.equal(compareEvalReports(baseline,removed).passed,false)
 const added=report()
 added.rows.push({id:'row-extra',type:'signal',provider:'rules',inputHash:'hash-extra',grade:{score:10,reasons:[]}})
 assert.equal(compareEvalReports(baseline,added).passed,false)
})

test('eval delta fails when a provider evaluates fewer frozen rows',()=>{
 const baseline=report()
 const candidate=report({median:10,mean:10})
 candidate.providers[0].count=19
 const result=compareEvalReports(baseline,candidate)
 assert.equal(result.passed,false)
 assert.equal(result.regressions[0].countDelta,-1)
})

test('eval delta fails when a baseline provider is dropped',()=>{
 const baseline=report()
 const candidate=report()
 candidate.providers=[]
 const result=compareEvalReports(baseline,candidate)
 assert.equal(result.passed,false)
 assert.deepEqual(result.regressions,[{provider:'rules',missing:true}])
})

test('improvement proposals map grader failure modes without auto-apply',()=>{
 const proposals=improvementProposals(report({reasons:['no concrete next step','weak evidence']}))
 assert.equal(proposals.length,2)
 assert.ok(proposals.every(proposal=>proposal.autoApply===false))
 assert.match(proposals.map(p=>p.proposal).join('\n'),/verification step/)
 const markdown=evalDeltaMarkdown(compareEvalReports(report(),report()),proposals)
 assert.match(markdown,/Next proposals/)
 assert.match(markdown,/autoApply=false/)
})

test('perfect eval reports still produce honest non-empty improvement proposals',()=>{
 const proposals=improvementProposals({providers:[{provider:'rules',medianScore:10,offTaskRate:0}],rows:[{grade:{reasons:[]}}]})
 assert.ok(proposals.length>=2)
 assert.ok(proposals.every(proposal=>proposal.autoApply===false))
 assert.ok(proposals.some(proposal=>/adversarial frozen brief/.test(proposal.proposal)))
 assert.ok(proposals.some(proposal=>/identical frozen inputs/.test(proposal.proposal)))
})
