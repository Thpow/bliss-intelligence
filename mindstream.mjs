export function eventDecision(job){
 if(job.status==='cancelled'||job.status==='failed')return job.status
 if(['queued','waiting','running'].includes(job.status))return 'in-flight'
 if(job.grade?.offTask||Number(job.grade?.score??10)<4)return 'retry-required'
 if(job.grade&&job.grade.score>=7)return 'accepted'
 if(job.grade)return 'review'
 return job.status==='complete'?'ungraded':job.status
}

export function signalSource(job){
 const fresh=String(job.brief||'').match(/Fresh signals:\s*([^.\n]+)/i)?.[1]
 return fresh||job.outlet||job.symbol||'operator mission'
}

export function mindstreamReport(jobs=[],{limit=18,now=new Date()}={}){
 const events=jobs.filter(job=>job.eventId).sort((a,b)=>b.created-a.created).slice(0,limit).map((job,index)=>({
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
  created:job.created,
  orbit:index
 }))
 return {generatedAt:now.toISOString(),events,counts:Object.fromEntries(['in-flight','accepted','review','retry-required','ungraded'].map(decision=>[decision,events.filter(event=>event.decision===decision).length]))}
}
