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
export function mindstreamReport(jobs=[],{limit=18,now=new Date(),signalEvents=[]}={}){
 const jobEvents=jobs.filter(job=>job.eventId).map(job=>({
  id:job.id,
  eventId:job.eventId,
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
 const events=[...signalEvents.map(signalEventCard),...jobEvents].filter(event=>Number.isFinite(event.created)).sort((a,b)=>b.created-a.created).slice(0,limit).map((event,index)=>({...event,orbit:index}))
 const keys=['in-flight','accepted','review','retry-required','ungraded','high-confidence','observed']
 return {generatedAt:now.toISOString(),events,counts:Object.fromEntries(keys.map(decision=>[decision,events.filter(event=>event.decision===decision).length]))}
}
