import {randomBytes} from 'node:crypto'
import {existsSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {appendEntry} from './corpus/sealed.mjs'

export const approvalKinds=['live-order','publish','clamp-change','migration-cutover']
export const approvalTtlMs=30*60*1000
const decisions=new Set(['approved','rejected'])

function iso(value,name){
 const date=value instanceof Date?value:new Date(value||Date.now())
 if(Number.isNaN(+date))throw Error(`${name} must be a date`)
 return date.toISOString()
}
function text(value,name,max){
 if(typeof value!=='string'||!value.trim()||value.length>max)throw Error(`${name} must be 1-${max} characters`)
 return value.trim()
}
function optionalText(value,name,max){
 if(value===undefined||value===null||value==='')return ''
 return text(value,name,max)
}
function clone(value){return JSON.parse(JSON.stringify(value))}
export function loadApprovals(file){
 if(!existsSync(file))return []
 const parsed=JSON.parse(readFileSync(file,'utf8')||'[]')
 if(!Array.isArray(parsed))throw Error('approval store must be an array')
 return parsed
}
export function saveApprovals(file,approvals){
 writeFileSync(file+'.tmp',JSON.stringify(approvals,null,2)+'\n','utf8')
 renameSync(file+'.tmp',file)
}
function canonical(value){
 if(Array.isArray(value))return `[${value.map(canonical).join(',')}]`
 if(value&&typeof value==='object')return `{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
 return JSON.stringify(value)
}
function newId(existing){
 for(;;){
  const id=`ap-${randomBytes(5).toString('hex')}`
  if(!existing.has(id))return id
 }
}
function redactSecrets(value,key=''){
 if(/secret|token|password|private.?key|api.?key/i.test(key))return '[redacted]'
 if(Array.isArray(value))return value.map(item=>redactSecrets(item))
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([name,item])=>[name,redactSecrets(item,name)]))
 return value
}
function validatePayload(payload){
 if(payload===undefined)return {}
 if(!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('payload must be an object')
 return redactSecrets(clone(payload))
}
export function refreshApprovals(file,{now=new Date()}={}){
 const approvals=loadApprovals(file)
 const nowMs=+now
 let changed=false
 for(const approval of approvals){
  if(approval.status==='pending'&&nowMs>=+new Date(approval.expiresAt)){
   approval.status='expired'
   approval.expiredAt=now.toISOString()
   changed=true
  }
 }
 if(changed)saveApprovals(file,approvals)
 return approvals
}
export function requestApproval(file,corpusDir,input,{now=new Date()}={}){
 const approvals=refreshApprovals(file,{now})
 const kind=text(input.kind,'kind',40)
 if(!approvalKinds.includes(kind))throw Error(`kind must be one of ${approvalKinds.join(', ')}`)
 const actionRef=optionalText(input.actionRef,'actionRef',160)
 const requestedAt=iso(now,'now')
 const payload=validatePayload(input.payload)
 const duplicate=actionRef?approvals.find(item=>item.actionRef===actionRef&&item.status==='pending'&&canonical(item.payload||{})===canonical(payload)):null
 if(duplicate)return {approval:duplicate,created:false}
 const approval={
  id:newId(new Set(approvals.map(item=>item.id))),
  kind,
  actionRef,
  title:text(input.title,'title',140),
  detail:optionalText(input.detail,'detail',2000),
  payload,
  requestedBy:optionalText(input.requestedBy,'requestedBy',120)||'system',
  requestedAt,
  expiresAt:new Date(+new Date(requestedAt)+approvalTtlMs).toISOString(),
  status:'pending'
 }
 appendEntry(corpusDir,{
  body:`# Approval request\n\n- approval: ${approval.id}\n- kind: ${approval.kind}\n- actionRef: ${approval.actionRef||'none'}\n- title: ${approval.title}\n- requestedBy: ${approval.requestedBy}\n- expiresAt: ${approval.expiresAt}\n\n${approval.detail}\n\n\`\`\`json\n${JSON.stringify(approval.payload,null,2)}\n\`\`\``,
  provenance:'machine',
  sourceRefs:[`approval:${approval.id}`],
  at:requestedAt
 })
 approvals.push(approval)
 saveApprovals(file,approvals)
 return {approval,created:true}
}
export function decideApproval(file,corpusDir,{id,decision,operator,note='',at}={},{now=new Date()}={}){
 const approvals=refreshApprovals(file,{now})
 const approval=approvals.find(item=>item.id===text(id,'id',40))
 if(!approval)throw Error('approval not found')
 decision=text(decision,'decision',20).toLowerCase()
 if(!decisions.has(decision))throw Error('decision must be approved or rejected')
 if(approval.status==='expired'||+now>=+new Date(approval.expiresAt))throw Error('approval expired')
 if(approval.status!=='pending')throw Error(`approval already ${approval.status}`)
 const decidedAt=iso(at||now,'at')
 const actor=text(operator,'operator',120)
 const entry=appendEntry(corpusDir,{
  body:`# Approval decision\n\n- approval: ${approval.id}\n- kind: ${approval.kind}\n- actionRef: ${approval.actionRef||'none'}\n- decision: ${decision}\n- operator: ${actor}\n- requestedAt: ${approval.requestedAt}\n- expiresAt: ${approval.expiresAt}\n- decidedAt: ${decidedAt}\n\n${optionalText(note,'note',1000)||'No operator note.'}`,
  provenance:'mixed',
  sourceRefs:[`approval:${approval.id}`],
  at:decidedAt
 })
 approval.status=decision
 approval.decision={decision,operator:actor,note:optionalText(note,'note',1000),at:decidedAt,corpusEntryId:entry.id}
 saveApprovals(file,approvals)
 return {approval,entry}
}
export function requireApproval(file,{id,kind,actionRef}={},{now=new Date()}={}){
 const approval=loadApprovals(file).find(item=>item.id===id)
 if(!approval)throw Error('live action requires an approval record')
 if(approval.status!=='approved')throw Error(`live action blocked: approval is ${approval.status}`)
 if(+now>=+new Date(approval.expiresAt))throw Error('live action blocked: approval expired')
 if(kind&&approval.kind!==kind)throw Error('live action blocked: approval kind mismatch')
 if(actionRef&&approval.actionRef!==actionRef)throw Error('live action blocked: approval action reference mismatch')
 return approval
}
