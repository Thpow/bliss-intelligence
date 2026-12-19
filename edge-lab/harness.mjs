import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {appendEntries,canonical,readEntries} from '../corpus/sealed.mjs'
import {updateLivingNoteFile} from '../corpus/living.mjs'
import {DEFAULT_EVIDENCE_GATE,EDGE_STRESS_SCENARIOS,validateMetrics,walkForwardSplit} from './strategies.mjs'

function round(value,places=6){
 return Number(Number(value).toFixed(places))
}

function roundNullable(value){
 return value===null?null:round(value)
}

function distinctUtcDays(rows){
 return new Set((rows||[]).map(row=>{
  const time=Date.parse(row?.at)
  return Number.isFinite(time)?new Date(time).toISOString().slice(0,10):null
 }).filter(Boolean)).size
}

function evidenceGateResult(adapter,outOfSampleRows,oosMetrics){
 const configured=adapter?.evidenceGate||adapter?.genome?.evidenceGate||DEFAULT_EVIDENCE_GATE
 const minTrades=Number.isFinite(Number(configured.minOutOfSampleTrades))?Number(configured.minOutOfSampleTrades):0
 const minDays=Number.isFinite(Number(configured.minOutOfSampleDays))?Number(configured.minOutOfSampleDays):0
 const minDayTStat=Number.isFinite(Number(configured.minUtcDayExpectancyTStat))?Number(configured.minUtcDayExpectancyTStat):null
 const diagnosticDays=Number(oosMetrics?.diagnostics?.utcDays)
 const days=Number.isFinite(diagnosticDays)?diagnosticDays:distinctUtcDays(outOfSampleRows)
 const reasons=[]
 if(oosMetrics.trades<minTrades)reasons.push(`out-of-sample trades ${oosMetrics.trades} below minimum ${minTrades}`)
 if(days<minDays)reasons.push(`out-of-sample independent UTC days with realized trades ${days} below minimum ${minDays}`)
 if(minDayTStat!==null){
  const dayTStat=Number(oosMetrics?.diagnostics?.utcDayExpectancyTStat)
  if(!Number.isFinite(dayTStat)||dayTStat<minDayTStat)reasons.push(`UTC-day expectancy t-stat ${Number.isFinite(dayTStat)?round(dayTStat):'unmeasured'} below minimum ${minDayTStat}`)
 }
 return {status:reasons.length?'insufficient':'satisfied',minOutOfSampleTrades:minTrades||null,minOutOfSampleDays:minDays||null,minUtcDayExpectancyTStat:minDayTStat,outOfSampleTrades:oosMetrics.trades,outOfSampleDays:days,reasons}
}

function windowOf(rows){
 return {start:rows[0]?.at||'unknown',end:rows.at(-1)?.at||'unknown'}
}

function segmentWindow(rows){
 return {...windowOf(rows),rows:rows.length}
}

function roundMetrics(metrics){
 return {...metrics,netPnl:round(metrics.netPnl),expectancy:round(metrics.expectancy),winRate:round(metrics.winRate),maxDrawdown:round(metrics.maxDrawdown),profitFactor:roundNullable(metrics.profitFactor)}
}

function diagnosticsText(metrics){
 if(!metrics?.diagnostics||typeof metrics.diagnostics!=='object')return ''
 const text=Object.entries(metrics.diagnostics).filter(([,value])=>value!==null&&value!==undefined&&Number.isFinite(Number(value))).map(([key,value])=>`${key}=${round(value)}`).join(', ')
 return text?`; diagnostics ${text}`:''
}

function fillTruthText(diagnostics={}){
 const values=['fillEligibleTrades','fillLatencyExcluded','fillCapacityEvidenceInsufficient','fillTouchedOnly','fillNone','fillUnmeasured'].map(key=>Number(diagnostics[key])||0)
 const [eligible,latency,capacity,touched,none,unmeasured]=values
 const measured=eligible+latency+touched+none+unmeasured
 if(measured===0&&capacity===0)return ''
 return `fill ${eligible}/${measured} eligible · timing ${latency} · capacity ${capacity} · touch ${touched} · none ${none} · unmeasured ${unmeasured}`
}
function stressFillSuffix(metrics){
 const text=fillTruthText(metrics?.diagnostics||{})
 return text?` (${text})`:''
}

function prospectiveTradesFrom(adapter,rows,minimum){
 const start=Date.parse(adapter?.prospectiveStart||'')
 if(!Number.isFinite(start))return minimum
 const index=(rows||[]).findIndex(row=>{
  const at=Date.parse(row?.at)
  return Number.isFinite(at)&&at>=start
 })
 return index>=0?index:(rows||[]).length
}

function stressInput(rows,scenario,tradesFrom=0){
 const stride=Math.max(1,Number(scenario.rowStride)||1)
 if(stride===1)return rows
 const warmup=rows.slice(0,tradesFrom)
 const stressedEvidence=rows.slice(tradesFrom).filter((_,index)=>index%stride===0)
 return [...warmup,...stressedEvidence]
}

function assertTradesHaveDecisions(adapter,metrics,audit,context){
 if(metrics.trades>0&&audit.decisions===0)throw Error(`${adapter.id||'strategy adapter'} ${context} returned trades without causal decisions`)
}

function maturityDiagnostic(causalDecisions,realizedTrades){
 if(realizedTrades>causalDecisions)return 'inconsistent-trade-decision-count'
 if(causalDecisions===0)return 'no-admission-decisions'
 if(realizedTrades===0)return 'no-matured-outcomes'
 if(realizedTrades<causalDecisions)return 'partially-matured'
 return 'matured'
}

export function outcomeMaturityForEvaluation(metrics,audit){
 if(!metrics||!audit||!Number.isFinite(audit.decisions))return null
 const causalDecisions=audit.decisions
 const realizedTrades=metrics.trades
 const unmaturedDecisions=Math.max(0,causalDecisions-realizedTrades)
 return {
  causalDecisions,
  realizedTrades,
  unmaturedDecisions,
  realizedCoverage:causalDecisions?round(realizedTrades/causalDecisions):null,
  realizedExpectancy:realizedTrades>0&&Number.isFinite(metrics.expectancy)?round(metrics.expectancy):null,
  realizedExpectancySign:realizedTrades===0||!Number.isFinite(metrics.expectancy)?null:metrics.expectancy<0?'negative':metrics.expectancy>0?'positive':'zero',
  diagnostic:maturityDiagnostic(causalDecisions,realizedTrades)
 }
}

export function outcomeMaturityForResult(result){
 if(!result)return null
 const train=outcomeMaturityForEvaluation(result.trainMetrics,result.causalAudit?.train)
 const outOfSample=outcomeMaturityForEvaluation(result.outOfSampleMetrics,result.causalAudit?.outOfSample)
 if(!train&&!outOfSample)return null
 return {version:'edge-outcome-maturity-v1',train,outOfSample}
}

function evaluateStress(adapter,rows,{tradesFrom=0}={},scenarios=EDGE_STRESS_SCENARIOS){
 return scenarios.map(scenario=>{
  const input=Object.freeze(stressInput(rows,scenario,tradesFrom))
  const causalAudit=auditNoLookahead(adapter,input,{stress:scenario.options||{},tradesFrom})
  const metrics=validateMetrics(adapter.evaluate(input,{stress:scenario.options||{},tradesFrom}))
  assertTradesHaveDecisions(adapter,metrics,causalAudit,`stress ${scenario.id}`)
  return {id:scenario.id,description:scenario.description,metrics:roundMetrics(metrics),ruined:metrics.netPnl<0,causalAudit}
 })
}

function noteFileName(runId){
 return `Edge lab ${String(runId).replace(/[^0-9A-Za-z._-]+/g,'-')}.md`
}

function fingerprint(value){
 return createHash('sha256').update(canonical(value)).digest('hex')
}

function manifestFile(corpusDir){
 return join(corpusDir,'edge-lab-manifest.json')
}

function readRunManifest(corpusDir){
 const file=manifestFile(corpusDir)
 if(!existsSync(file))return {version:1,runs:[]}
 const parsed=JSON.parse(readFileSync(file,'utf8'))
 if(!parsed||!Array.isArray(parsed.runs))throw Error('edge lab manifest is malformed')
 return {version:1,runs:parsed.runs}
}

function writeJsonAtomic(file,value){
 mkdirSync(dirname(file),{recursive:true})
 const tmp=`${file}.tmp-${process.pid}-${Date.now()}`
 writeFileSync(tmp,`${JSON.stringify(value,null,2)}\n`)
 renameSync(tmp,file)
}

function upsertRunManifest(corpusDir,record){
 const manifest=readRunManifest(corpusDir)
 const index=manifest.runs.findIndex(run=>run.runId===record.runId&&run.inputFingerprint===record.inputFingerprint)
 const prior=index>=0?manifest.runs[index]:null
 const next={...record,createdAt:prior?.createdAt||record.createdAt}
 if(index>=0)manifest.runs[index]=next
 else manifest.runs.push(next)
 writeJsonAtomic(manifestFile(corpusDir),manifest)
 return next
}

function rowsForFingerprint(rows){
 const times=rows.map(row=>Date.parse(row?.at))
 if(times.some(time=>!Number.isFinite(time))||new Set(times).size!==times.length)return rows
 return rows.map((row,index)=>({row,index})).sort((left,right)=>times[left.index]-times[right.index]).map(item=>item.row)
}

function inputFingerprintFor(adapterInputs,trainFraction,datasetHashes={}){
 return fingerprint({
  harness:'edge-lab-causal-v1',
  trainFraction,
  stressScenarios:EDGE_STRESS_SCENARIOS,
  adapters:adapterInputs.map(({adapter,data})=>({
   id:adapter.id,
   genome:adapter.genome||{},
   hypothesis:adapter.hypothesis||`${adapter.id} has a testable positive edge`,
   coachProposalId:adapter.coachProposalId||null,
   coachSetup:adapter.coachSetup||null,
   evaluate:String(adapter.evaluate),
   decisions:String(adapter.decisions),
   incumbent:adapter.incumbent?{id:adapter.incumbent.id||null,genome:adapter.incumbent.genome||{},hypothesis:adapter.incumbent.hypothesis||null,evaluate:String(adapter.incumbent.evaluate),decisions:String(adapter.incumbent.decisions)}:null,
   rows:datasetHashes[adapter.id]?{sourceHash:datasetHashes[adapter.id]}:rowsForFingerprint(data)
  }))
 })
}

function freezeDeep(value,seen=new Set()){
 if(!value||typeof value!=='object'||seen.has(value)||Object.isFrozen(value))return value
 seen.add(value)
 for(const child of Object.values(value))freezeDeep(child,seen)
 return Object.freeze(value)
}

function frozenRows(rows){
 return freezeDeep(structuredClone(rows))
}

function mutateFutureValue(value,key){
 if(key==='at')return value
 if(Array.isArray(value))return value.map(item=>mutateFutureValue(item))
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([childKey,child])=>[childKey,mutateFutureValue(child,childKey)]))
 if(typeof value==='number')return Number.isFinite(value)?-(value+1.61803398875):value
 if(typeof value==='boolean')return !value
 if(typeof value==='string')return `${value}::future-row-mutated`
 if(value===null)return -1.61803398875
 return value
}

function mutateFutureValueLazy(value,key,cache){
 if(key==='at')return value
 if(Array.isArray(value)||(value&&typeof value==='object')){
  if(cache.has(value))return cache.get(value)
  const shallowTarget=Array.isArray(value)?[...value]:{...value}
  const proxy=new Proxy(shallowTarget,{
   get(target,property){
    const child=target[property]
    if(property==='at'||(Array.isArray(target)&&property==='length')||typeof property==='symbol'||typeof child==='function')return child
    return mutateFutureValueLazy(child,property,cache)
   },
   set(){
    throw TypeError('lookahead audit probe inputs are immutable')
   },
   defineProperty(){
    throw TypeError('lookahead audit probe inputs are immutable')
   },
   deleteProperty(){
    throw TypeError('lookahead audit probe inputs are immutable')
   }
  })
  cache.set(value,proxy)
  return proxy
 }
 return mutateFutureValue(value,key)
}

function mutateFutureRows(rows,index){
 const cache=new WeakMap()
 return rows.map((row,rowIndex)=>rowIndex<=index?row:mutateFutureValueLazy(row,null,cache))
}

function normalizeDecisionLog(adapter,rows,decisions,tradesFrom=0){
 const label=adapter?.id||'strategy adapter'
 if(!Array.isArray(decisions))throw Error(`${label} decisions must return an array`)
 let prior=-1
 return decisions.map((decision,position)=>{
  if(!decision||typeof decision!=='object'||Array.isArray(decision))throw Error(`${label} decision ${position} must be an object`)
  if(!Number.isInteger(decision.index)||decision.index<0||decision.index>=rows.length)throw Error(`${label} decision ${position} has an invalid row index`)
  if(decision.index<tradesFrom)throw Error(`${label} decision ${position} is before tradesFrom`)
  if(decision.index<prior)throw Error(`${label} decisions must be chronological`)
  prior=decision.index
  return decision
 })
}

function decisionSnapshot(decisions,index){
 return decisions.filter(decision=>decision.index<=index).map(decision=>canonical(decision))
}

function probeIndexes(decisions){
 const indexes=[...new Set(decisions.map(decision=>decision.index))]
 if(indexes.length<=3)return indexes
 return [...new Set([indexes[0],indexes[Math.floor((indexes.length-1)/2)],indexes.at(-1)])]
}

export function auditNoLookahead(adapter,rows,options={}){
 const label=adapter?.id||'strategy adapter'
 const tradesFrom=options.tradesFrom??0
 if(!Number.isInteger(tradesFrom)||tradesFrom<0)throw Error('tradesFrom must be a nonnegative integer row index')
 const baseline=normalizeDecisionLog(adapter,rows,adapter.decisions(rows,options),tradesFrom)
 const probes=probeIndexes(baseline)
 for(const index of probes){
  const expected=decisionSnapshot(baseline,index)
  const probeInputs=[
   ['truncation',freezeDeep(rows.slice(0,index+1))],
   ['future-mutation',mutateFutureRows(rows,index)]
  ]
  for(const [kind,probeRows] of probeInputs){
   let probed
   try{
    probed=normalizeDecisionLog(adapter,probeRows,adapter.decisions(probeRows,options),tradesFrom)
   }catch(error){
    throw Error(`lookahead audit failed for ${label} at decision index ${index} during ${kind}: ${error.message}`)
   }
   if(canonical(decisionSnapshot(probed,index))!==canonical(expected))throw Error(`lookahead detected for ${label} at decision index ${index} during ${kind}`)
  }
 }
 return {status:'passed',decisions:baseline.length,probes:probes.length,checks:probes.length*2}
}

function sameSourceRefs(left,right){
 return left.length===right.length&&left.every(ref=>right.includes(ref))
}

function entryMatchesInput(entry,input){
 return entry.body===input.body&&entry.provenance===input.provenance&&sameSourceRefs(entry.sourceRefs,input.sourceRefs)
}

function dedupeRunEntries(entries,runId){
 const source=`edge-lab:${runId}`
 const seen=new Set()
 return entries.filter(entry=>{
  if(!entry.sourceRefs.includes(source))return true
  const inputRef=entry.sourceRefs.find(ref=>ref.startsWith('edge-lab-input:'))||''
  const key=`${inputRef}\0${entry.body}`
  if(seen.has(key))return false
  seen.add(key)
  return true
 })
}

function escapeRegExp(text){
 return String(text).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
}

export function writeEdgeLabVerdictNote({file,runId,entries,inputFingerprint}){
 mkdirSync(dirname(file),{recursive:true})
 const query=inputFingerprint?` query="${inputFingerprint}"`:''
 const generated=`<!-- bliss:generated source="edge-lab:${runId}"${query} limit="20" preview="full" -->\n<!-- /bliss:generated -->`
 if(!existsSync(file))writeFileSync(file,`# Edge lab verdict — ${runId}\n\n${generated}\n`)
 else{
  let current=readFileSync(file,'utf8')
  if(inputFingerprint){
   const scopePattern=new RegExp(`(source="edge-lab:${escapeRegExp(runId)}")(?:\\s+query="[^"]*")?`)
   const rescoped=current.replace(scopePattern,`$1 query="${inputFingerprint}"`)
   if(rescoped!==current){
    writeFileSync(file,rescoped)
    current=rescoped
   }
  }
  if(!current.includes('bliss:generated'))writeFileSync(file,`${current.trimEnd()}\n\n${generated}\n`)
 }
 return updateLivingNoteFile(file,dedupeRunEntries(entries,runId))
}

export function runEdgeLab({strategies,datasets,datasetHashes={},corpusDir='runtime/corpus',vaultDir='vault',at=new Date().toISOString(),trainFraction=.7,runId=`${at.replace(/[:.]/g,'-')}`}={}){
 if(!Array.isArray(strategies)||!strategies.length)throw Error('edge lab requires at least one strategy adapter')
 const adapterInputs=strategies.map(adapter=>{
  if(!adapter||typeof adapter.id!=='string'||typeof adapter.evaluate!=='function'||typeof adapter.decisions!=='function')throw Error('strategy adapter requires id, evaluate(rows), and causal decisions(rows)')
  if(adapter.incumbent&&(typeof adapter.incumbent.evaluate!=='function'||typeof adapter.incumbent.decisions!=='function'))throw Error(`incumbent for ${adapter.id} requires evaluate(rows) and causal decisions(rows)`)
  const data=datasets?.[adapter.id]
  if(!Array.isArray(data))throw Error(`missing dataset for ${adapter.id}`)
  return {adapter,data}
 })
 const inputFingerprint=inputFingerprintFor(adapterInputs,trainFraction,datasetHashes)
 const file=join(vaultDir,noteFileName(runId))
 const prior=readRunManifest(corpusDir).runs.find(run=>run.runId===runId&&run.inputFingerprint===inputFingerprint)
 if(prior?.entryIds?.length&&Array.isArray(prior.results)&&prior.results.length===adapterInputs.length){
  const allEntries=readEntries(corpusDir)
  const byId=new Map(allEntries.map(entry=>[entry.id,entry]))
  if(prior.entryIds.every(id=>byId.has(id))){
   const noteExisted=existsSync(file)
   writeEdgeLabVerdictNote({file,runId,entries:allEntries,inputFingerprint})
   upsertRunManifest(corpusDir,{...prior,status:'completed',noteFile:file,updatedAt:at})
   const results=prior.results.map(result=>({...result,outcomeMaturity:result.outcomeMaturity||outcomeMaturityForResult(result)}))
   return {runId,at:prior.at||at,results,noteFile:file,entries:prior.entryIds,inputFingerprint,deduplicated:true,recoveredNote:!noteExisted||prior.status!=='completed'}
  }
 }
 upsertRunManifest(corpusDir,{version:1,runId,inputFingerprint,status:'pending',createdAt:at,updatedAt:at,noteFile:file,entryIds:[],results:[]})
 const rows=[]
 const pendingEntries=[]
 for(const {adapter,data} of adapterInputs){
  const split=walkForwardSplit(data,{trainFraction})
  const trainRows=frozenRows(split.train)
  const outOfSampleRows=frozenRows(split.outOfSample)
  const evaluationRows=freezeDeep([...trainRows,...outOfSampleRows])
  const trainAudit=auditNoLookahead(adapter,trainRows)
  const evidenceTradesFrom=prospectiveTradesFrom(adapter,evaluationRows,trainRows.length)
  const outOfSampleAudit=auditNoLookahead(adapter,evaluationRows,{tradesFrom:evidenceTradesFrom})
  const trainMetrics=validateMetrics(adapter.evaluate(trainRows))
  assertTradesHaveDecisions(adapter,trainMetrics,trainAudit,'train evaluation')
  const oosMetrics=validateMetrics(adapter.evaluate(evaluationRows,{tradesFrom:evidenceTradesFrom}))
  assertTradesHaveDecisions(adapter,oosMetrics,outOfSampleAudit,'out-of-sample evaluation')
  const formationEvaluationRows=adapter?.prospectiveStart?freezeDeep(evaluationRows.slice(0,evidenceTradesFrom)):null
  const formationAudit=adapter?.prospectiveStart?auditNoLookahead(adapter,formationEvaluationRows,{tradesFrom:trainRows.length}):null
  const formationRawMetrics=adapter?.prospectiveStart?validateMetrics(adapter.evaluate(formationEvaluationRows,{tradesFrom:trainRows.length})):null
  if(formationRawMetrics)assertTradesHaveDecisions(adapter,formationRawMetrics,formationAudit,'formation out-of-sample evaluation')
  const stressMetrics=evaluateStress(adapter,evaluationRows,{tradesFrom:evidenceTradesFrom})
  const formationStressMetrics=adapter?.prospectiveStart?evaluateStress(adapter,formationEvaluationRows,{tradesFrom:trainRows.length}):null
  let incumbentRawMetrics=null
  let incumbentAudit=null
  let formationIncumbentRawMetrics=null
  if(adapter.incumbent){
   incumbentAudit=auditNoLookahead(adapter.incumbent,evaluationRows,{tradesFrom:evidenceTradesFrom})
   incumbentRawMetrics=validateMetrics(adapter.incumbent.evaluate(evaluationRows,{tradesFrom:evidenceTradesFrom}))
   assertTradesHaveDecisions(adapter.incumbent,incumbentRawMetrics,incumbentAudit,'incumbent evaluation')
   if(adapter?.prospectiveStart)formationIncumbentRawMetrics=validateMetrics(adapter.incumbent.evaluate(evaluationRows,{tradesFrom:trainRows.length}))
  }
  const incumbentMetrics=incumbentRawMetrics?roundMetrics(incumbentRawMetrics):null
  const formationIncumbentMetrics=formationIncumbentRawMetrics?roundMetrics(formationIncumbentRawMetrics):null
  const beatsIncumbent=!incumbentRawMetrics||oosMetrics.netPnl-incumbentRawMetrics.netPnl>1e-9
  const window=windowOf(evaluationRows)
  const trainWindow=segmentWindow(trainRows)
  const outOfSampleWindow=segmentWindow(outOfSampleRows)
  const evidenceGate=evidenceGateResult(adapter,outOfSampleRows,oosMetrics)
  const evidenceSatisfied=evidenceGate.status==='satisfied'
  const sampleSufficient=oosMetrics.trades>=(evidenceGate.minOutOfSampleTrades||0)&&Number(evidenceGate.outOfSampleDays)>=(evidenceGate.minOutOfSampleDays||0)
  const performancePositive=oosMetrics.trades>0&&oosMetrics.netPnl>0&&beatsIncumbent&&stressMetrics.every(stress=>!stress.ruined)
  const accepted=evidenceSatisfied&&performancePositive
  const verdict=accepted?'research-accepted':(sampleSufficient?'rejected':'insufficient-evidence')
  const result={
   adapterId:adapter.id,
   genome:adapter.genome||{},
   hypothesis:adapter.hypothesis||`${adapter.id} has a testable positive edge`,
   dataWindow:{...window,rows:data.length,trainRows:trainRows.length,outOfSampleRows:outOfSampleRows.length,train:trainWindow,outOfSample:outOfSampleWindow},
   prospectiveEvidence:adapter?.prospectiveStart?{start:adapter.prospectiveStart,tradesFrom:evidenceTradesFrom,formationRowsExcluded:Math.max(0,evidenceTradesFrom-trainRows.length)}:null,
   trainMetrics:roundMetrics(trainMetrics),
   outOfSampleMetrics:roundMetrics(oosMetrics),
   formationOutOfSampleMetrics:formationRawMetrics?roundMetrics(formationRawMetrics):null,
   stressMetrics,
   formationStressMetrics,
   incumbentMetrics,
   formationIncumbentMetrics,
   beatsIncumbent,
   evidenceGate,
   causalAudit:{train:trainAudit,outOfSample:outOfSampleAudit,incumbent:incumbentAudit},
   outcomeMaturity:null,
   verdict
  }
  result.outcomeMaturity=outcomeMaturityForResult(result)
  const context=[adapter.coachProposalId,adapter.coachSetup].filter(Boolean).join(' ')
  const contextText=context?` ${context}`:''
  const hypothesis=result.hypothesis.replace(/\s+/g,' ')
  const stressText=stressMetrics.map(stress=>`${stress.id} net ${round(stress.metrics.netPnl)}${stressFillSuffix(stress.metrics)}${stress.ruined?' ruined':' survived'}`).join(', ')
  const incumbentText=incumbentMetrics?`; incumbent net ${round(incumbentMetrics.netPnl)}; beats incumbent ${beatsIncumbent}`:''
  const unit=key=>adapter.pnlUnit?.[key]||'adapter-native-units'
  const formationDiagnostics=formationRawMetrics?.diagnostics||{}
  const formationRegimeText=Number.isFinite(formationDiagnostics.lowVolatilityNetPnl)&&Number.isFinite(formationDiagnostics.highVolatilityNetPnl)?`, formation low/high volatility net ${round(formationDiagnostics.lowVolatilityNetPnl)}/${round(formationDiagnostics.highVolatilityNetPnl)} ${unit('net')} (in-sample median split diagnostic)`:''
  const formationTapeText=Number.isFinite(formationDiagnostics.tapeCoverageLowNetPnl)&&Number.isFinite(formationDiagnostics.tapeCoverageMiddleNetPnl)&&Number.isFinite(formationDiagnostics.tapeCoverageHighNetPnl)?`, formation tape coverage low/middle/high net ${round(formationDiagnostics.tapeCoverageLowNetPnl)}/${round(formationDiagnostics.tapeCoverageMiddleNetPnl)}/${round(formationDiagnostics.tapeCoverageHighNetPnl)} ${unit('net')} (same-price tape tercile diagnostic; not queue-position proof)`:''
  const formationFill=fillTruthText(formationRawMetrics?.diagnostics||{})
  const formationFillText=formationFill?`, formation ${formationFill}`:''
  const formationText=result.formationOutOfSampleMetrics?`; formation OOS trades ${formationRawMetrics.trades}, net ${round(formationRawMetrics.netPnl)} ${unit('net')} (diagnostic-motivated; excluded from acceptance)${formationIncumbentMetrics?`, formation incumbent net ${round(formationIncumbentMetrics.netPnl)} ${unit('net')}`:''}${formationRegimeText}${formationTapeText}${formationFillText}`:''
  const formationStressText=formationStressMetrics?`; formation stress ${formationStressMetrics.map(stress=>`${stress.id} net ${round(stress.metrics.netPnl)} trades ${stress.metrics.trades}${stressFillSuffix(stress.metrics)}${stress.ruined?' ruined':' survived'}`).join(', ')}`:''
  const evidenceText=evidenceGate.status==='insufficient'?`; evidence gate insufficient (${evidenceGate.reasons.join('; ')})`:(evidenceGate.status==='satisfied'?`; evidence gate satisfied (${evidenceGate.outOfSampleTrades} trades across ${evidenceGate.outOfSampleDays} UTC days)`:'')
  const genomeText=adapter.genome?`; genome ${Object.entries(adapter.genome).map(([key,value])=>`${key}=${JSON.stringify(value)}`).join(' ')}`:''
  const body=`Edge lab verdict: ${result.verdict}; adapter ${adapter.id}${contextText}; train window ${trainWindow.start}..${trainWindow.end} (${trainWindow.rows} rows); final OOS holdout window ${outOfSampleWindow.start}..${outOfSampleWindow.end} (${outOfSampleWindow.rows} rows); train net ${round(trainMetrics.netPnl)} ${unit('net')}, train expectancy ${round(trainMetrics.expectancy)} ${unit('expectancy')}; OOS trades ${oosMetrics.trades}, net ${round(oosMetrics.netPnl)} ${unit('net')}, expectancy ${round(oosMetrics.expectancy)} ${unit('expectancy')}, drawdown ${round(oosMetrics.maxDrawdown)} ${unit('drawdown')}; win rate ${round(oosMetrics.winRate)}, profit factor ${roundNullable(oosMetrics.profitFactor)}${diagnosticsText(oosMetrics)}${formationText}${formationStressText}; stress ${stressText}${incumbentText}${evidenceText}${result.prospectiveEvidence?`; prospective evidence starts ${result.prospectiveEvidence.start} after ${result.prospectiveEvidence.formationRowsExcluded} formation rows`:''}${genomeText}; window ${window.start}..${window.end}; hypothesis ${hypothesis}`
  const sourceRefs=[`edge-lab:${runId}`,`edge-lab-input:${inputFingerprint}`,`edge-lab-adapter:${adapter.id}`]
  if(adapter.coachProposalId)sourceRefs.push(`coach-proposal:${adapter.coachProposalId}`)
  pendingEntries.push({
   at,
   body,
   provenance:'machine',
   sourceRefs
  })
  rows.push(result)
 }
 const existingEntries=readEntries(corpusDir)
 const usedEntries=new Set()
 const reusableEntries=pendingEntries.map(input=>{
  const match=existingEntries.find(entry=>!usedEntries.has(entry.id)&&entryMatchesInput(entry,input))
  if(match)usedEntries.add(match.id)
  return match||null
 })
 const missingInputs=pendingEntries.filter((_,index)=>!reusableEntries[index])
 const appendedEntries=appendEntries(corpusDir,missingInputs)
 let appendedIndex=0
 const verdictEntries=pendingEntries.map((_,index)=>reusableEntries[index]||appendedEntries[appendedIndex++])
 const results=rows.map((row,index)=>({...row,entryId:verdictEntries[index].id}))
 const entryIds=verdictEntries.map(entry=>entry.id)
 upsertRunManifest(corpusDir,{version:1,runId,inputFingerprint,status:'entries-appended',createdAt:at,updatedAt:at,noteFile:file,entryIds,results,at})
 const allEntries=[...readEntries(corpusDir)]
 writeEdgeLabVerdictNote({file,runId,entries:allEntries,inputFingerprint})
 upsertRunManifest(corpusDir,{version:1,runId,inputFingerprint,status:'completed',createdAt:at,updatedAt:at,noteFile:file,entryIds,results,at})
 return {runId,at,results,noteFile:file,entries:entryIds,inputFingerprint,deduplicated:appendedEntries.length===0,recoveredNote:false}
}
