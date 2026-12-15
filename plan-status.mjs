import {readFileSync,existsSync} from 'fs'

export function parseTaskGraph(html){
 const match=String(html).match(/<script type="application\/json" id="task-graph">([\s\S]*?)<\/script>/)
 if(!match)throw Error('task graph missing from master plan')
 return JSON.parse(match[1])
}

export function missionStatus({planHtml,statusJson,now=new Date()}={}){
 const graph=parseTaskGraph(planHtml)
 const status=JSON.parse(statusJson)
 const tasks=(graph.tasks||[]).map(task=>{
  const state=status.tasks?.[task.id]||{status:'pending',notes:'',updated:null}
  const blocked=(task.deps||[]).filter(dep=>status.tasks?.[dep]?.status!=='completed')
  return {...task,status:state.status||'pending',notes:state.notes||'',updated:state.updated,blockedBy:blocked}
 })
 const groups={}
 for(const task of tasks){
  groups[task.ms]??={id:task.ms,total:0,completed:0,inProgress:0,pending:0,humanRequired:0,blocked:0}
  const group=groups[task.ms]
  group.total++
  if(task.status==='completed')group.completed++
  else if(task.status==='in_progress')group.inProgress++
  else if(task.status==='human_required')group.humanRequired++
  else group.pending++
  if(task.blockedBy.length&&task.status!=='completed')group.blocked++
 }
 return {
  generatedAt:now.toISOString(),
  version:status.version||graph.meta?.version||'unknown',
  updated:status.updated||null,
  total:tasks.length,
  completed:tasks.filter(task=>task.status==='completed').length,
  groups:Object.values(groups).sort((a,b)=>a.id.localeCompare(b.id)),
  tasks
 }
}

export function readMissionStatus({planPath='docs/master-plan.html',statusPath='docs/plan-status.json'}={}){
 if(!existsSync(planPath)||!existsSync(statusPath))return {error:'plan files unavailable',tasks:[],groups:[],total:0,completed:0}
 try{return missionStatus({planHtml:readFileSync(planPath,'utf8'),statusJson:readFileSync(statusPath,'utf8')})}
 catch(err){return {error:err.message,tasks:[],groups:[],total:0,completed:0}}
}
