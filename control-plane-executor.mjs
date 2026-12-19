import {createHash} from 'node:crypto'
import {appendFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {appendEntry} from './corpus/sealed.mjs'
import {validateContract} from './contracts/index.mjs'
import {requireApproval} from './approvals.mjs'

const forbiddenMutationPattern=/order|broker|position|enter|exit|cancel|autonomy|credential|secret|token|password/i
const productionActions=new Set(['create-research-task','create-evidence-task'])
const allowedTargets={
 'create-research-task':{system:'bliss-cockpit',component:'mailbox-orchestration'},
 'create-evidence-task':{system:'bliss-cockpit',component:'artifact-evidence'}
}
const iso=value=>new Date(value).toISOString()
function compactJson(value){return JSON.stringify(value)}
function canonical(value){
 if(Array.isArray(value))return `[${value.map(canonical).join(',')}]`
 if(value&&typeof value==='object')return `{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
 return JSON.stringify(value)
}
function requestHash(request){return createHash('sha256').update(canonical(request)).digest('hex')}
function readResults(file){
 if(!existsSync(file))return []
 return readFileSync(file,'utf8').split('\n').filter(Boolean).map(line=>JSON.parse(line))
}
function appendResult(file,result){
 mkdirSync(dirname(file),{recursive:true})
 appendFileSync(file,JSON.stringify(result)+'\n')
}
function forbiddenPaths(value,path='',out=[]){
 if(Array.isArray(value))for(const [index,child] of value.entries())forbiddenPaths(child,`${path}[${index}]`,out)
 else if(value&&typeof value==='object')for(const [key,child] of Object.entries(value)){
  if(forbiddenMutationPattern.test(key))out.push(`${path}${key}`)
  forbiddenPaths(child,`${path}${key}.`,out)
 }else if(typeof value==='string'&&forbiddenMutationPattern.test(value))out.push(`${path}string-value`)
 return out
}
function baseResult(request,at,status){
 return {
  schemaVersion:1,
  id:`res-${request.id}`,
  at:iso(at),
  centerId:request.centerId,
  mode:request.mode,
  source:'control-plane-production-executor',
  sourceRef:'bounded-nonbroker-mailbox-actions',
  actionId:request.id,
  status,
  startedAt:null,
  finishedAt:null,
  evidenceRefs:[],
  error:null,
  rollback:null,
  idempotencyKey:request.idempotencyKey,
  requestHash:requestHash(request)
 }
}
function reject(request,at,error,evidenceRefs=[]){
 const row=baseResult(request,at,'rejected')
 row.finishedAt=iso(at)
 row.error=error
 row.evidenceRefs=evidenceRefs
 return row
}
function cleanText(value,name,max,fallback=''){
 if(value===undefined||value===null||value==='')return fallback
 if(typeof value!=='string'||!value.trim()||value.length>max)throw Error(`${name} must be 1-${max} characters`)
 return value.trim()
}
function safeFilePart(value){
 const text=String(value||'').toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80)
 if(!text)throw Error('request id cannot form a safe file name')
 return text
}
function mailboxTaskFile(root,request,now,kind){
 const stamp=iso(now).replace(/[:.]/g,'-')
 return join(root,'mailbox','inbox',`${stamp}-control-plane-${kind}-${safeFilePart(request.id)}.md`)
}
function taskMarkdown(request,kind){
 const params=request.parameters||{}
 const title=cleanText(params.title,'parameters.title',140,kind==='research'?'Control-plane research task':'Control-plane evidence task')
 const brief=cleanText(params.brief,'parameters.brief',1000,kind==='research'?'Inspect the requested research question and write a concise evidence note.':'Produce the requested verification/evidence artifact and report explicit pass/fail state.')
 const deliverable=cleanText(params.deliverable,'parameters.deliverable',80,kind==='research'?'research-note':'verification-artifact')
 return `priority: normal\nsource: control-plane\ncontrolPlaneAction: ${request.id}\nidempotencyKey: ${request.idempotencyKey}\n\n# ${title}\n\nDeliverable: ${deliverable}\n\n${brief}\n\nBoundary: evidence/research only; no live trading mutation, production process control, credential access, or authority promotion is created by this task.\n`
}
export function executeControlPlaneAction(request,{root='.',approvalFile='runtime/approvals.json',corpusDir='runtime/corpus',resultsFile='runtime/control-plane-production/results.jsonl',now=new Date()}={}){
 const contract=validateContract('UnifiedControlPlaneActionRequest',request)
 if(!contract.valid)throw Error(`invalid control-plane action request: ${contract.errors.join('; ')}`)
 const existing=readResults(resultsFile).find(row=>row.idempotencyKey===request.idempotencyKey)
 if(existing){
  if(existing.requestHash!==requestHash(request))return {...reject(request,now,'idempotency key was already used for a different request'),evidenceRefs:['control-plane-production:idempotency-guard']}
  return {...existing,deduped:true}
 }
 const forbidden=forbiddenPaths(request.parameters||{},'parameters.')
 if(request.mode!=='live'){const row=reject(request,now,'production executor requires mode=live');appendResult(resultsFile,row);return row}
 if(!productionActions.has(request.action)){const row=reject(request,now,'action outside bounded production executor boundary');appendResult(resultsFile,row);return row}
 const target=allowedTargets[request.action]
 if(request.target?.system!==target.system||request.target?.component!==target.component){const row=reject(request,now,'target outside bounded production executor boundary');appendResult(resultsFile,row);return row}
 if(forbidden.length){const row=reject(request,now,`forbidden mutation/credential-like content: ${forbidden.join(',')}`);appendResult(resultsFile,row);return row}
 if(request.approvalState!=='approved'){const row=reject(request,now,'request approvalState is not approved');appendResult(resultsFile,row);return row}
 if(Date.parse(request.expiresAt||'')<=+now){const row=reject(request,now,'request expired before execution');appendResult(resultsFile,row);return row}
 const approvalId=request.parameters?.approvalId
 if(typeof approvalId!=='string'||!approvalId.trim()){const row=reject(request,now,'parameters.approvalId is required');appendResult(resultsFile,row);return row}
 try{
  requireApproval(approvalFile,{id:approvalId,kind:'migration-cutover',actionRef:'migration-cutover:limited-control-plane'},{now})
 }catch(error){
  const row=reject(request,now,`approval requirement failed: ${error.message}`)
  appendResult(resultsFile,row)
  return row
 }
 const started=+now
 const row=baseResult(request,started,'executing')
 row.startedAt=iso(started)
 const kind=request.action==='create-research-task'?'research':'evidence'
 const file=mailboxTaskFile(root,request,started,kind)
 let recovered=false
 try{
  mkdirSync(join(root,'mailbox','inbox'),{recursive:true})
  writeFileSync(file,taskMarkdown(request,kind),{flag:'wx'})
 }catch(error){
  if(error.code==='EEXIST'&&existsSync(file))recovered=true
  else{
   row.status='failed'
   row.finishedAt=iso(Date.now())
   row.error=`mailbox task write failed: ${error.message}`
   row.evidenceRefs=['control-plane-production:mailbox-write']
   appendResult(resultsFile,row)
   return row
  }
 }
 row.evidenceRefs=[file,'control-plane-production:mailbox-orchestration']
 try{
  const entry=appendEntry(corpusDir,{
   body:`# Control-plane production action\n\n- action: ${request.id}\n- type: ${request.action}\n- approval: ${approvalId}\n- idempotencyKey: ${request.idempotencyKey}\n- mailbox evidence: ${file}\n- recovery: ${recovered?'existing task file adopted after prior interrupted attempt':'new task file created'}\n\nBounded non-broker mailbox/evidence orchestration only. This does not promote execution or process authority.`,
   provenance:'machine',
   sourceRefs:[`control-plane-action:${request.id}`,`approval:${approvalId}`],
   at:iso(started)
  })
  row.evidenceRefs.push(`corpus:${entry.id}`)
 }catch(error){
  row.status='unknown'
  row.finishedAt=iso(Date.now())
  row.error=`task file exists but sealed audit failed: ${error.message}`
  row.rollback={action:'inspect-mailbox-file-before-retry',file}
  appendResult(resultsFile,row)
  return row
 }
 row.status='succeeded'
 row.finishedAt=iso(Date.now())
 if(recovered)row.evidenceRefs.push('control-plane-production:idempotent-recovery')
 appendResult(resultsFile,row)
 return row
}
