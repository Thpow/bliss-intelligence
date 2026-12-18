import {gradeSignalEvent} from './grader.mjs'

export function eventDecision(job){
 if(job.status==='cancelled'||job.status==='failed')return job.status
 if(['queued','waiting','running'].includes(job.status))return 'in-flight'
 if(job.grade?.offTask||Number(job.grade?.score??10)<4)return 'retry-required'
 if(job.grade&&job.grade.score>=7)return 'accepted'
 if(job.grade)return 'review'
 return job.status==='complete'?'ungraded':job.status
}

export function signalSource(job){
 const fresh=String(job.brief||'').match(/Fresh signals:\s*([^\n]+)/i)?.[1]
 return fresh||job.outlet||job.symbol||'operator mission'
}

export function signalDecision(signal,grade){
 if(grade.offTask||grade.score<5)return 'review'
 if(Number(signal.confidence)>=.7&&grade.score>=7)return 'high-confidence'
 return 'observed'
}

export function signalEventCard(signal){
 const confidence=Number(signal.confidence)||0
 const grade=gradeSignalEvent(signal)
 return {
  id:signal.id,
  eventId:signal.sourceRef,
  centerId:signal.centerId,
  mode:signal.mode,
  symbol:signal.symbol,
  role:'Signal',
  provider:signal.source,
  worker:null,
  source:`${signal.source} · ${signal.symbol}`,
  brief:signal.thesis||signal.sourceRef,
  status:'observed',
  decision:signalDecision(signal,grade),
  grade,
  created:+new Date(signal.at),
  confidence
 }
}
export function mindstreamTrace(events=[],id){
 const focus=(events||[]).find(event=>event.id===id)
 if(!focus)return null
 const chain=events.filter(event=>event.eventId===focus.eventId).sort((a,b)=>a.created-b.created)
 const jobs=chain.filter(event=>event.role!=='Signal')
 const hasSignal=chain.some(event=>event.role==='Signal')
 const graded=jobs.filter(event=>event.grade)
 const stages=[
  {key:'ingest',label:'Ingest',state:hasSignal?'exact':'missing',detail:hasSignal?'A schema-valid Signal contract carries this event reference.':'No linked Signal contract is present; upstream ingest is not exported for this event.'},
  {key:'ai-decision',label:'AI decision',state:jobs.length?'exact':'missing',detail:jobs.length?`${jobs.length} downstream agent job${jobs.length===1?'':'s'} carry this exact event reference.`:'No downstream agent job carries this exact event reference.'},
  {key:'execution',label:'Order / execution',state:'missing',detail:'No exact order or execution linkage is recorded yet.'},
  {key:'outcome',label:'Payout / P&L',state:'missing',detail:'No exact payout or ledger linkage is recorded yet.'}
 ]
 return {focus,chain,stages,summary:{eventId:focus.eventId,jobCount:jobs.length,gradedJobCount:graded.length,exactStages:stages.filter(stage=>stage.state==='exact').length,totalStages:stages.length}}
}


export function diverseEventSelection(events=[],limit=18,candidateLimit=240){
 const sorted=(events||[]).filter(event=>Number.isFinite(event.created)).sort((a,b)=>b.created-a.created).slice(0,candidateLimit)
 const selected=[]
 const selectedIds=new Set()
 const providers=new Set()
 for(const event of sorted){
  if(selected.length>=limit)break
  const provider=event.provider||event.source||'unknown'
  if(providers.has(provider))continue
  providers.add(provider)
  selected.push(event)
  selectedIds.add(event.id)
 }
 for(const event of sorted){
  if(selected.length>=limit)break
  if(selectedIds.has(event.id))continue
  selected.push(event)
  selectedIds.add(event.id)
 }
 return selected.sort((a,b)=>b.created-a.created)
}

export function mindstreamReport(jobs=[],{limit=18,now=new Date(),signalEvents=[]}={}){
 const jobEvents=jobs.filter(job=>job.eventId).map(job=>({
  id:job.id,
  eventId:job.eventId,
  centerId:null,
  mode:null,
  symbol:job.symbol||null,
  role:job.role,
  provider:job.provider,
  worker:job.worker||null,
  source:signalSource(job),
  brief:job.brief,
  status:job.status,
  decision:eventDecision(job),
  grade:job.grade?{score:job.grade.score,offTask:job.grade.offTask,reasons:job.grade.reasons||[]}:null,
  created:job.created
 }))
 const events=diverseEventSelection([...signalEvents.map(signalEventCard),...jobEvents],limit).map((event,index)=>({...event,orbit:index}))
 const keys=['in-flight','accepted','review','retry-required','ungraded','high-confidence','observed']
 return {generatedAt:now.toISOString(),events,counts:Object.fromEntries(keys.map(decision=>[decision,events.filter(event=>event.decision===decision).length]))}
}
