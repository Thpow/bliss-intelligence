import {appendEntry,readEntries} from './sealed.mjs'

const MARKER='master-plan:gate-status'

function compact(text,max=120){
 const clean=String(text||'').replace(/\s+/g,' ').trim()
 return clean.length>max?`${clean.slice(0,max-1).replace(/\s+\S*$/,'')}…`:clean
}

function liveAuthority(task){
 return String(task.notes||'').match(/^Live .*authority at \S+:\s*([^;.]+)/)?.[1]?.trim()||null
}

function taskLine(task){
 return `${task.id} ${task.status==='human_required'?'human required':task.status}: ${compact(task.title,90)}`
}

export function masterPlanDigest(mission){
 const tasks=mission.tasks||[]
 const total=Number(mission.total??tasks.length)
 const completed=Number(mission.completed??tasks.filter(task=>task.status==='completed').length)
 const incomplete=tasks.filter(task=>task.status!=='completed')
 const next=incomplete[0]
 const human=incomplete.filter(task=>task.status==='human_required')
 const active=incomplete.filter(task=>task.status==='in_progress')
 const blocked=incomplete.filter(task=>task.status==='blocked')
 const pending=incomplete.filter(task=>task.status==='pending')
 const firstBlocked=blocked[0]
 const firstActive=active[0]
 const live=tasks.map(task=>({task,authority:liveAuthority(task)})).filter(item=>item.authority)
 const summary=`Master-plan gate status: ${completed}/${total} complete; next incomplete gate ${next?taskLine(next):'none — all gates complete'}; blocked gates ${blocked.length?blocked.slice(0,8).map(task=>task.id).join(', '):'none'}; human-required gates ${human.length?human.map(task=>task.id).join(', '):'none'}; in-progress gates ${active.length?active.map(task=>task.id).join(', '):'none'}.`
 const details=[
  firstActive?`Current active work: ${taskLine(firstActive)}.`:null,
  firstBlocked?`First blocked gate: ${taskLine(firstBlocked)}${firstBlocked.blockedBy?.length?`; dependency blockage ${firstBlocked.blockedBy.join(', ')}`:''}.`:null,
  pending[0]?`First pending gate: ${taskLine(pending[0])}.`:null,
  live.length?`Live authority states: ${live.map(({task,authority})=>`${task.id} ${authority}`).join('; ')}.`:null,
  `This machine-generated plan evidence mirrors the mission graph status only; it is not trading authority, hosted-CI status, or a claim that human-required gates are complete.`
 ].filter(Boolean)
 return `${summary}\n${details.join('\n')}`
}

export function syncMasterPlanEvidence({mission,corpusDir='runtime/corpus',at=new Date().toISOString()}={}){
 if(!mission||!Array.isArray(mission.tasks))return {added:false,reason:'missing mission tasks'}
 const body=masterPlanDigest(mission)
 const entries=readEntries(corpusDir)
 const latest=[...entries].reverse().find(entry=>(entry.sourceRefs||[]).includes(MARKER))
 if(latest?.body===body)return {added:false,duplicate:true,entry:latest}
 const entry=appendEntry(corpusDir,{at,body,provenance:'machine',sourceRefs:[MARKER,'master-plan','mission-graph']})
 return {added:true,entry}
}
