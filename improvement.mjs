const round=value=>Number((Number(value)||0).toFixed(4))

function providersByName(report){
 if(!report||!Array.isArray(report.providers))throw Error('eval report missing providers')
 return new Map(report.providers.map(provider=>[provider.provider,provider]))
}

function suiteById(report){
 const suite=new Map()
 for(const row of report?.rows||[]){
  if(!row.inputHash)throw Error('eval report rows must include inputHash; regenerate baseline and candidate with the current grader-eval tool')
  if(!suite.has(row.id))suite.set(row.id,{type:row.type,inputHash:row.inputHash})
 }
 return suite
}

function suiteMismatch(baseline,candidate){
 const before=suiteById(baseline)
 const after=suiteById(candidate)
 const differences=[]
 for(const [id,row] of before){
  const next=after.get(id)
  if(!next)differences.push({id,missing:true})
  else if(next.type!==row.type||next.inputHash!==row.inputHash)differences.push({id,changed:true})
 }
 for(const id of after.keys())if(!before.has(id))differences.push({id,added:true})
 return differences
}

export function compareEvalReports(baseline,candidate){
 if(!baseline?.frozenEvalCount||baseline.frozenEvalCount!==candidate?.frozenEvalCount)throw Error('baseline and candidate must use the same frozen eval set')
 const mismatches=suiteMismatch(baseline,candidate)
 if(mismatches.length)return {generatedAt:new Date().toISOString(),passed:false,providers:[],regressions:[{suiteMismatch:mismatches}],suiteMismatch:mismatches,gate:'candidate must use the identical frozen eval inputs; median/mean score may not decrease, off-task rate may not increase, and evaluated providers may not be dropped'}
 const base=providersByName(baseline)
 const providers=[]
 const regressions=[]
 for(const current of candidate.providers){
  const prior=base.get(current.provider)
  if(!prior)continue
  const row={
   provider:current.provider,
   baselineMedian:prior.medianScore,
   candidateMedian:current.medianScore,
   medianDelta:round(current.medianScore-prior.medianScore),
   baselineMean:prior.meanScore,
   candidateMean:current.meanScore,
   meanDelta:round(current.meanScore-prior.meanScore),
   baselineOffTaskRate:prior.offTaskRate,
   candidateOffTaskRate:current.offTaskRate,
   offTaskDelta:round(current.offTaskRate-prior.offTaskRate)
  }
  providers.push(row)
  if(row.medianDelta<0||row.meanDelta<0||row.offTaskDelta>0||current.count!==prior.count)regressions.push({
   provider:current.provider,
   medianDelta:row.medianDelta,
   meanDelta:row.meanDelta,
   offTaskDelta:row.offTaskDelta,
   countDelta:current.count-prior.count
  })
 }
 for(const prior of baseline.providers){
  if(!candidate.providers.some(current=>current.provider===prior.provider))regressions.push({provider:prior.provider,missing:true})
 }
 return {generatedAt:new Date().toISOString(),passed:regressions.length===0,providers,regressions,gate:'candidate must use the identical frozen eval inputs; median/mean score may not decrease, off-task rate may not increase, and evaluated providers may not be dropped'}
}

const reasonGuidance=[
 [/does not overlap enough|off-task/i,'Tighten the role prompt around the assigned brief terms and require omission of unrelated market narrative.'],
 [/missing required eval terms/i,'Tighten the prompt contract so every required evaluation term appears naturally in the artifact.'],
 [/weak evidence/i,'Require one concrete source, date, number, ledger row, benchmark or sealed-corpus citation in every artifact.'],
 [/missing .* structure/i,'Restate the artifact-type skeleton in the role prompt before generation.'],
 [/no concrete next step/i,'Require an explicit verification step, owner-visible next action and stop criterion.'],
 [/no risk or invalidation/i,'Require invalidation, staleness, drawdown or no-live-action risk language.']
]

export function improvementProposals(report,{limit=5}={}){
 const counts=new Map()
 for(const row of report?.rows||[]){
  for(const reason of row.grade?.reasons||[])counts.set(reason,(counts.get(reason)||0)+1)
 }
 const proposals=[...counts.entries()]
  .sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))
  .slice(0,limit)
  .map(([reason,count])=>{
   const guidance=reasonGuidance.find(([pattern])=>pattern.test(reason))?.[1]||'Add a focused regression fixture and adjust the smallest prompt or interface that caused this failure mode.'
   return {reason,count,proposal:guidance,autoApply:false}
  })
 if(proposals.length)return proposals
 const fallback=[]
 const providers=report?.providers||[]
 if(providers.length===1&&providers[0]?.provider==='rules')fallback.push({reason:'only the deterministic rules provider is represented',count:0,proposal:'When a local or cloud inference provider is available, run the identical frozen inputs through it and compare the eval delta before any prompt or router improvement is merged.',autoApply:false})
 if(providers.some(provider=>provider.medianScore>=10&&provider.offTaskRate===0))fallback.push({reason:'frozen eval is saturated at perfect deterministic scores',count:0,proposal:'Add one adversarial frozen brief with ambiguous scope, missing evidence, or conflicting instructions so future regressions remain measurable instead of hiding behind a perfect baseline.',autoApply:false})
 fallback.push({reason:'no frozen-eval failure reasons in this report',count:0,proposal:'Keep the loop honest: select the smallest operator-visible reliability or artifact-quality improvement, capture baseline and candidate eval reports, and merge only when the delta shows no regression.',autoApply:false})
 return fallback.slice(0,limit)
}

export function evalDeltaMarkdown(comparison,proposals=[]){
 const lines=[
  '# Self-improvement eval delta','',
  `generated: ${comparison.generatedAt}`,
  `gate: ${comparison.gate}`,
  `status: ${comparison.passed?'PASS — no regression':'FAIL — regression detected'}`,'',
  '| provider | median Δ | mean Δ | off-task Δ |',
  '| --- | ---: | ---: | ---: |',
  ...comparison.providers.map(row=>`| ${row.provider} | ${row.medianDelta} | ${row.meanDelta} | ${row.offTaskDelta} |`)
 ]
 if(proposals.length){
  lines.push('','## Next proposals','')
  for(const proposal of proposals)lines.push(`- ${proposal.reason} (${proposal.count} rows): ${proposal.proposal} autoApply=false`)
 }
 return lines.join('\n')+'\n'
}
