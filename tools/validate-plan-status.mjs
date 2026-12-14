#!/usr/bin/env node
import {readFileSync} from 'node:fs'

const planPath=new URL('../docs/master-plan.html',import.meta.url)
const statusPath=new URL('../docs/plan-status.json',import.meta.url)
const html=readFileSync(planPath,'utf8')
const match=html.match(/<script[^>]*id="task-graph"[^>]*>\s*(\{[\s\S]*?\})\s*<\/script>/)
if(!match)throw Error('task-graph script not found in docs/master-plan.html')
const graph=JSON.parse(match[1])
const status=JSON.parse(readFileSync(statusPath,'utf8'))
const valid=new Set(['pending','in_progress','completed','blocked','human_required','not_applicable'])
const tasks=graph.tasks.map(t=>t.id)
const entries=status.tasks
const errors=[]
if(status.version!==graph.meta.version)errors.push(`version ${status.version} != task graph ${graph.meta.version}`)
if(!entries||typeof entries!=='object'||Array.isArray(entries))errors.push('tasks must be an object keyed by task id')
else{
 for(const id of tasks){
  const entry=entries[id]
  if(!entry){errors.push(`${id}: missing`);continue}
  if(!valid.has(entry.status))errors.push(`${id}: invalid status ${entry.status}`)
  if(entry.notes!==undefined&&typeof entry.notes!=='string')errors.push(`${id}: notes must be a string`)
  if(entry.updated!==undefined&&Number.isNaN(Date.parse(entry.updated)))errors.push(`${id}: updated must be an ISO date-time`)
 }
 for(const id of Object.keys(entries))if(!tasks.includes(id))errors.push(`${id}: not present in task graph`)
 for(const task of graph.tasks){
  const entry=entries[task.id]
  if(!entry||!['in_progress','completed'].includes(entry.status))continue
  const incomplete=(task.deps||[]).filter(dep=>entries[dep]?.status!=='completed')
  if(incomplete.length)errors.push(`${task.id}: ${entry.status} with incomplete deps ${incomplete.join(', ')}`)
 }
}
if(errors.length){
 console.error(errors.map(e=>`plan-status: ${e}`).join('\n'))
 process.exit(1)
}
console.log(`plan-status: ${tasks.length} tasks valid against graph v${graph.meta.version}`)
