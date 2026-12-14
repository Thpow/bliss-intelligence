const stopwords=new Set('about after against alert analysis brief catalyst compare context could daily data deliverable evidence every fixture from grade grader historical impact into live market merit order paper produce report research risk should signal simulation terms test that theory this trading using with without'.split(' '))
const typeExpectations={
 signal:['source','timestamp','direction','confidence'],
 theory:['thesis','invalidation','evidence'],
 deliverable:['file','interface','verification']
}
const actionable=/\b(next|test|verify|validate|measure|ship|file|stop|monitor|re-run|collect|compare)\b/i
const riskAware=/\b(risk|caveat|invalidat|stop|drawdown|loss|uncertain|stale|no live|not proof|contradict)\b/i
const evidencePattern=/(\b\d{4}-\d{2}-\d{2}\b|\b\d+(?:\.\d+)?%|\$\d|\[\[[^\]]+\]\]|\[entry:[0-9a-f]{8,}\]|\b(source|evidence|ledger|benchmark|fill|order|dataset)\b)/i

export function tokens(text){
 return String(text||'').toLowerCase().match(/[a-z0-9][a-z0-9-]{2,}/g)?.filter(token=>!stopwords.has(token))||[]
}
function unique(values){return [...new Set(values)]}
function coverage(required,text){
 const haystack=new Set(tokens(text))
 const terms=unique(required.flatMap(tokens))
 if(!terms.length)return 1
 return terms.filter(term=>haystack.has(term)).length/terms.length
}
function bounded(value,max){return Math.max(0,Math.min(max,value))}
export function gradeArtifact({type='deliverable',brief='',text='',requiredTerms=[]}={}){
 if(typeof text!=='string'||!text.trim())return {score:0,offTask:true,dimensions:{relevance:0,evidence:0,typeFit:0,actionability:0,risk:0},reasons:['empty response']}
 const briefCoverage=coverage(unique(tokens(brief)),text)
 const requiredCoverage=coverage(requiredTerms,text)
 const relevance=bounded(Math.round((briefCoverage*.45+requiredCoverage*.55)*3),3)
 const evidenceHits=[evidencePattern.test(text),/\b\d+(?:\.\d+)?\b/.test(text),/\b(because|therefore|however|vs\.?|versus|compared)\b/i.test(text)].filter(Boolean).length
 const evidence=bounded(evidenceHits,2)
 const expectations=typeExpectations[type]||typeExpectations.deliverable
 const typeHits=expectations.filter(word=>new RegExp(`\\b${word}`,'i').test(text)).length
 const typeFit=typeHits>=2?2:typeHits
 const actionability=actionable.test(text)?2:/\b(plan|step|checklist|metric)\b/i.test(text)?1:0
 const risk=riskAware.test(text)?1:0
 const offTask=requiredCoverage<.25||briefCoverage<.06
 const score=bounded(relevance+evidence+typeFit+actionability+risk-(offTask?3:0),10)
 const reasons=[]
 if(offTask)reasons.push('response does not overlap enough with the assigned brief')
 if(requiredCoverage<1)reasons.push('missing required eval terms')
 if(!evidence)reasons.push('weak evidence')
 if(!typeFit)reasons.push(`missing ${type} structure`)
 if(!actionability)reasons.push('no concrete next step')
 if(!risk)reasons.push('no risk or invalidation language')
 return {score,offTask,dimensions:{relevance,evidence,typeFit,actionability,risk},coverage:{brief:briefCoverage,required:requiredCoverage},reasons}
}
export function summarizeGrades(rows){
 const byProvider=new Map()
 for(const row of rows){
  if(!byProvider.has(row.provider))byProvider.set(row.provider,[])
  byProvider.get(row.provider).push(row)
 }
 const median=values=>values.slice().sort((a,b)=>a-b)[Math.floor((values.length-1)/2)]
 return [...byProvider.entries()].map(([provider,items])=>({
  provider,
  count:items.length,
  medianScore:median(items.map(item=>item.grade.score)),
  meanScore:items.reduce((sum,item)=>sum+item.grade.score,0)/items.length,
  offTaskCount:items.filter(item=>item.grade.offTask).length,
  offTaskRate:items.filter(item=>item.grade.offTask).length/items.length
 }))
}

export function gradeSignalEvent(signal={}){
 const thesis=String(signal.thesis||'')
 const evidenceText=thesis.replace(/^\s*[a-z][a-z ]{1,40}:\s*/i,'')
 const confidence=Number(signal.confidence)
 const direction=String(signal.direction||'')
 const atMs=Date.parse(signal.at)
 const expiryMs=signal.expiresAt?Date.parse(signal.expiresAt):NaN
 const reasons=[]
 let completeness=0
 if(signal.id&&signal.source&&signal.sourceRef)completeness+=1
 if(signal.symbol&&['bullish','bearish','volatility','neutral'].includes(direction))completeness+=1
 if(Number.isFinite(confidence)&&confidence>=0&&confidence<=1&&Number.isFinite(atMs))completeness+=1
 let evidence=0
 if(evidenceText.trim().length>=100)evidence+=1.5
 else if(evidenceText.trim().length>=35)evidence+=1
 else if(evidenceText.trim().length>=10)evidence+=.5
 if(/\b\d+(?:\.\d+)?\b/.test(evidenceText))evidence+=1
 if(/\b(volume|open interest|implied vol|iv|spread|bid|ask|price|probability|ledger|dataset|fill|order|source)\b/i.test(evidenceText))evidence+=.5
 evidence=bounded(evidence,3)
 let calibration=0
 if(Number.isFinite(confidence)&&confidence>=0&&confidence<=1){
  calibration+=.75
  if(confidence>=.2&&confidence<=.9)calibration+=.75
  else reasons.push('extreme confidence without corroboration')
  if(direction!=='neutral'||confidence<=.65)calibration+=.5
  else reasons.push('high-confidence neutral signal')
 }
 let horizon=0
 if(signal.expiresAt){
  if(Number.isFinite(expiryMs)){
   horizon+=.75
   if(Number.isFinite(atMs)&&expiryMs>atMs)horizon+=.75
   else reasons.push('expiry does not follow observation time')
   if(Number.isFinite(atMs)&&expiryMs-atMs<=14*864e5)horizon+=.5
   else reasons.push('signal horizon is too long for a live alert')
  }else reasons.push('invalid expiry timestamp')
 }else{
  horizon+=.75
  reasons.push('no explicit expiry')
 }
 const offTask=completeness<1.5
 if(completeness<3)reasons.push('incomplete signal structure')
 if(!thesis.trim())reasons.push('missing thesis evidence')
 else if(evidence<2)reasons.push('thin thesis evidence')
 let score=Math.round(completeness+evidence+calibration+horizon)
 if(evidence<2)score=Math.min(score,6)
 if(!thesis.trim())score=Math.min(score,4)
 if(offTask)score=Math.min(score,3)
 return {score:bounded(score,10),offTask,dimensions:{completeness,evidence,calibration,horizon},reasons:[...new Set(reasons)]}
}

export function artifactTypeForRole(role){
 if(role==='Research')return 'signal'
 if(role==='Strategy'||role==='Risk')return 'theory'
 return 'deliverable'
}
export function gradeJobOutput(job,text){
 return gradeArtifact({type:artifactTypeForRole(job.role),brief:job.brief,text})
}
