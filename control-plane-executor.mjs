import {execFile} from 'node:child_process'
import {createHash} from 'node:crypto'
import {appendFileSync,createReadStream,createWriteStream,existsSync,mkdirSync,readFileSync,renameSync,rmSync,statSync,truncateSync,writeFileSync} from 'node:fs'
import {createGzip} from 'node:zlib'
import {pipeline} from 'node:stream/promises'
import {dirname,join} from 'node:path'
import {promisify} from 'node:util'
import {appendEntry} from './corpus/sealed.mjs'
import {validateContract} from './contracts/index.mjs'
import {requireApproval} from './approvals.mjs'

const execFileAsync=promisify(execFile)
const forbiddenMutationPattern=/order|broker|position|enter|exit|cancel|autonomy|credential|secret|token|password/i
const productionActions=new Set(['create-research-task','create-evidence-task','export-backup','refresh-desk-snapshot','rotate-log'])
const allowedTargets={
 'create-research-task':{system:'bliss-cockpit',component:'mailbox-orchestration'},
 'create-evidence-task':{system:'bliss-cockpit',component:'artifact-evidence'},
 'export-backup':{system:'wwv-observability',component:'backup-archive'},
 'refresh-desk-snapshot':{system:'wwv-observability',component:'desk-sync'},
 'rotate-log':{system:'wwv-observability',component:'log-continuity'}
}
const backupRateLimitMs=3600e3
const refreshRateLimitMs=60e3
const logRotateRateLimitMs=6*3600e3
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const iso=value=>new Date(value).toISOString()
function canonical(value){
 if(Array.isArray(value))return `[${value.map(canonical).join(',')}]`
 if(value&&typeof value==='object')return `{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
 return JSON.stringify(value)
}
function requestHash(request){return createHash('sha256').update(canonical(request)).digest('hex')}
function readResults(file){
 if(!existsSync(file))return []
 const rows=[]
 for(const line of readFileSync(file,'utf8').split('\n')){
  if(!line.trim())continue
  try{rows.push(JSON.parse(line))}catch{}
 }
 return rows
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
  sourceRef:'bounded-nonbroker-control-plane-actions',
  actionId:request.id,
  actionType:request.action,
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
function persistReject(resultsFile,request,at,error,evidenceRefs=[]){
 const row=reject(request,at,error,evidenceRefs)
 appendResult(resultsFile,row)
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
function tail(text,max=1000){
 return String(text||'').slice(-max)
}
function defaultBackupCommand(){
 return {
  file:'python3',
  args:[
   '/home/ubuntu/repos/sas-main-journal/trading-desk/tools/export_cloud_backup.py',
   '--repo-root','/home/ubuntu/repos/sas-main-journal',
   '--runtime-repo-root','/home/ubuntu/repos/sas-geo-intelligence',
   '--output-root','/home/ubuntu/backups'
  ],
  cwd:'/home/ubuntu/repos/sas-main-journal',
  timeoutMs:600000,
  maxBuffer:2*1024*1024
 }
}
async function defaultCommandRunner(spec){
 const options={cwd:spec.cwd,timeout:spec.timeoutMs,maxBuffer:spec.maxBuffer||1024*1024,windowsHide:true}
 const result=await execFileAsync(spec.file,spec.args,options)
 return {stdout:result.stdout,stderr:result.stderr,code:0}
}
function auditBody(request,approvalId,lines,boundary){
 return `# Control-plane production action\n\n- action: ${request.id}\n- type: ${request.action}\n- approval: ${approvalId}\n- idempotencyKey: ${request.idempotencyKey}\n${lines.map(line=>`- ${line}`).join('\n')}\n\n${boundary}`
}
async function executeMailboxTask(request,{root,corpusDir,resultsFile,started,row,approvalId}){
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
   body:auditBody(request,approvalId,[`mailbox evidence: ${file}`,`recovery: ${recovered?'existing task file adopted after prior interrupted attempt':'new task file created'}`],'Bounded non-broker mailbox/evidence orchestration only. This does not promote execution or process authority.'),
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
function recentSuccessfulBackup(results,now){
 return results
  .filter(row=>row.actionType==='export-backup'&&row.status==='succeeded'&&Date.parse(row.finishedAt||row.at||'')>now-backupRateLimitMs)
  .sort((a,b)=>String(b.finishedAt||b.at).localeCompare(String(a.finishedAt||a.at)))[0]
}
function recentSuccessfulRefresh(results,now){
 return results
  .filter(row=>row.actionType==='refresh-desk-snapshot'&&row.status==='succeeded'&&Date.parse(row.finishedAt||row.at||'')>now-refreshRateLimitMs)
  .sort((a,b)=>String(b.finishedAt||b.at).localeCompare(String(a.finishedAt||a.at)))[0]
}
function readManifestSnapshot(file){
 try{return JSON.parse(readFileSync(file,'utf8'))}catch{return null}
}
function atomicWriteJson(file,value){
 mkdirSync(dirname(file),{recursive:true})
 const tmp=`${file}.${process.pid}.tmp`
 writeFileSync(tmp,JSON.stringify(value)+'\n','utf8')
 renameSync(tmp,file)
}
function defaultLogRotationPaths(){
 return {
  'server-log':'/home/ubuntu/.desk/server.log',
  'pulse-log':'/home/ubuntu/.desk/pulse.log',
  'unified-dashboard-log':'/home/ubuntu/.desk/unified-dashboard.log',
  'desk-sync-log':'/home/ubuntu/.desk/unification-desk-sync.log'
 }
}
function recentSuccessfulLogRotation(results,now,logName){
 return results
  .filter(row=>row.actionType==='rotate-log'&&row.status==='succeeded'&&row.rotation?.logName===logName&&Date.parse(row.finishedAt||row.at||'')>now-logRotateRateLimitMs)
  .sort((a,b)=>String(b.finishedAt||b.at).localeCompare(String(a.finishedAt||a.at)))[0]
}
async function gzipCopy(source,destination){
 mkdirSync(dirname(destination),{recursive:true})
 await pipeline(createReadStream(source),createGzip({level:9}),createWriteStream(destination,{flags:'wx'}))
}
async function executeLogRotation(request,{corpusDir,resultsFile,started,row,approvalId,results,now,logRotationPaths,logArchiveDir}){
 const paths=logRotationPaths||defaultLogRotationPaths()
 const archiveDir=logArchiveDir||'/home/ubuntu/backups/log-archives'
 const logName=String(request.parameters?.logName||'server-log')
 const source=paths[logName]
 row.evidenceRefs=['control-plane-production:log-rotation']
 if(!source){
  row.status='rejected'
  row.finishedAt=iso(Date.now())
  row.error=`logName must be one of ${Object.keys(paths).join(', ')}`
  appendResult(resultsFile,row)
  return row
 }
 const recent=recentSuccessfulLogRotation(results,now,logName)
 if(recent){
  row.status='rejected'
  row.finishedAt=iso(Date.now())
  row.error=`log rotation rate limited for ${logName}; prior successful rotation finished at ${recent.finishedAt||recent.at}`
  row.evidenceRefs=recent.evidenceRefs||[]
  appendResult(resultsFile,row)
  return row
 }
 if(!existsSync(source)){
  row.status='failed'
  row.finishedAt=iso(Date.now())
  row.error=`fixed source log does not exist: ${source}`
  row.evidenceRefs.push(source)
  appendResult(resultsFile,row)
  return row
 }
 const beforeBytes=statSync(source).size
 const stamp=iso(started).replace(/[:.]/g,'-')
 const archive=join(archiveDir,`${logName}-${stamp}-${request.id}.log.gz`)
 try{
  await gzipCopy(source,archive)
 }catch(error){
  rmSync(archive,{force:true})
  row.status='failed'
  row.finishedAt=iso(Date.now())
  row.error=`log archive compression failed before source truncation: ${error.message}`
  row.evidenceRefs.push(source)
  appendResult(resultsFile,row)
  return row
 }
 row.evidenceRefs.push(source,archive)
 let afterBytes=null
 try{
  truncateSync(source,0)
  afterBytes=statSync(source).size
 }catch(error){
  row.status='unknown'
  row.finishedAt=iso(Date.now())
  row.error=`compressed archive exists but source truncation failed or is uncertain: ${error.message}`
  row.rollback={action:'inspect archive and source log before retrying',source,archive}
  appendResult(resultsFile,row)
  return row
 }
 try{
  const entry=appendEntry(corpusDir,{
   body:auditBody(request,approvalId,[`source log: ${source}`,`compressed archive: ${archive}`,`beforeBytes: ${beforeBytes}`,`afterBytes: ${afterBytes}`,'copy-truncate race window: possible concurrent lines between archive end and truncation are not preserved'],'Bounded non-broker observability log maintenance only. This does not promote execution, process control, restore, or broker authority.'),
   provenance:'machine',
   sourceRefs:[`control-plane-action:${request.id}`,`approval:${approvalId}`,'log-rotation'],
   at:iso(started)
  })
  row.evidenceRefs.push(`corpus:${entry.id}`)
 }catch(error){
  row.status='unknown'
  row.finishedAt=iso(Date.now())
  row.error=`log rotation completed but sealed audit failed: ${error.message}`
  row.rollback={action:'inspect compressed archive before retrying',source,archive}
  appendResult(resultsFile,row)
  return row
 }
 row.status='succeeded'
 row.finishedAt=iso(Date.now())
 row.rotation={logName,source,archive,beforeBytes,afterBytes,copyTruncateRaceWindow:true}
 appendResult(resultsFile,row)
 return row
}

async function executeSnapshotRefresh(request,{corpusDir,resultsFile,started,row,approvalId,results,now,refreshRequestFile,refreshManifestFile,refreshTimeoutMs=90000,refreshPollMs=2000}){
 const recent=recentSuccessfulRefresh(results,now)
 if(recent){
  row.status='rejected'
  row.finishedAt=iso(Date.now())
  row.error=`desk snapshot refresh rate limited; prior successful refresh finished at ${recent.finishedAt||recent.at}`
  row.evidenceRefs=recent.evidenceRefs||[]
  appendResult(resultsFile,row)
  return row
 }
 const requestFile=refreshRequestFile||'/tmp/wwv-desk-sync-refresh-request.json'
 const manifestFile=refreshManifestFile||'/home/ubuntu/repos/bliss-intelligence/runtime/sas-desk-output/dashboard/manifest.json'
 const before=readManifestSnapshot(manifestFile)
 const beforeMs=Date.parse(before?.generatedAtUtc||'')||0
 try{
  atomicWriteJson(requestFile,{requestedAt:iso(started),actionId:request.id,idempotencyKey:request.idempotencyKey,boundary:'nonbroker observability snapshot refresh only'})
 }catch(error){
  row.status='failed'
  row.finishedAt=iso(Date.now())
  row.error=`refresh request write failed before mutation: ${error.message}`
  row.evidenceRefs=['control-plane-production:desk-sync-refresh-request']
  appendResult(resultsFile,row)
  return row
 }
 row.evidenceRefs=[requestFile,'control-plane-production:desk-sync-refresh-request']
 const deadline=Date.now()+refreshTimeoutMs
 let observed=null
 while(Date.now()<deadline){
  observed=readManifestSnapshot(manifestFile)
  const generatedMs=Date.parse(observed?.generatedAtUtc||'')||0
  if(generatedMs>Math.max(started,beforeMs))break
  await sleep(refreshPollMs)
 }
 const generatedMs=Date.parse(observed?.generatedAtUtc||'')||0
 if(!(generatedMs>Math.max(started,beforeMs))){
  row.status='unknown'
  row.finishedAt=iso(Date.now())
  row.error='refresh request was written but no newer desk snapshot manifest was observed before timeout; the refresh may still complete later'
  row.rollback={action:'inspect desk-sync process/log before retrying',requestFile,manifestFile}
  appendResult(resultsFile,row)
  return row
 }
 row.evidenceRefs.push(manifestFile,'control-plane-production:desk-sync-refresh-observed')
 try{
  const entry=appendEntry(corpusDir,{
   body:auditBody(request,approvalId,[`refresh request: ${requestFile}`,`refreshed manifest: ${manifestFile}`,`generatedAtUtc: ${observed.generatedAtUtc}`],'Bounded non-broker observability refresh orchestration only. This does not promote execution, process control, or broker authority.'),
   provenance:'machine',
   sourceRefs:[`control-plane-action:${request.id}`,`approval:${approvalId}`,'desk-sync-refresh'],
   at:iso(started)
  })
  row.evidenceRefs.push(`corpus:${entry.id}`)
 }catch(error){
  row.status='unknown'
  row.finishedAt=iso(Date.now())
  row.error=`desk snapshot refreshed but sealed audit failed: ${error.message}`
  row.rollback={action:'inspect refreshed manifest before retrying',manifestFile}
  appendResult(resultsFile,row)
  return row
 }
 row.status='succeeded'
 row.finishedAt=iso(Date.now())
 row.refresh={manifestFile,generatedAtUtc:observed.generatedAtUtc,fileCount:(observed.files||[]).length}
 appendResult(resultsFile,row)
 return row
}
async function executeBackupExport(request,{corpusDir,resultsFile,started,row,approvalId,results,now,backupCommand,commandRunner}){
 const recent=recentSuccessfulBackup(results,now)
 if(recent){
  row.status='rejected'
  row.finishedAt=iso(Date.now())
  row.error=`backup export rate limited; prior successful export finished at ${recent.finishedAt||recent.at}`
  row.evidenceRefs=recent.evidenceRefs||[]
  appendResult(resultsFile,row)
  return row
 }
 const spec=backupCommand||defaultBackupCommand()
 const runner=commandRunner||defaultCommandRunner
 let outcome
 try{
  outcome=await runner(spec)
 }catch(error){
  row.status=error.killed?'unknown':'failed'
  row.finishedAt=iso(Date.now())
  row.error=`backup export command ${error.killed?'timed out after starting':'failed'}: ${error.message}`.slice(0,500)
  row.evidenceRefs=['control-plane-production:backup-command']
  row.stdoutTail=tail(error.stdout)
  row.stderrTail=tail(error.stderr)
  row.rollback=error.killed?{action:'inspect backup output and process state before retrying because partial artifacts may exist'}:null
  appendResult(resultsFile,row)
  return row
 }
 let parsed=null
 try{parsed=JSON.parse(outcome.stdout||'{}')}catch{}
 row.stdoutTail=tail(outcome.stdout)
 row.stderrTail=tail(outcome.stderr)
 if(!parsed||parsed.ok!==true||typeof parsed.snapshot!=='string'){
  row.status='unknown'
  row.finishedAt=iso(Date.now())
  row.error='backup command exited successfully but did not return a parseable ok snapshot manifest; partial artifacts may exist'
  row.evidenceRefs=['control-plane-production:backup-command']
  row.rollback={action:'inspect backup output before retrying because partial artifacts may exist'}
  appendResult(resultsFile,row)
  return row
 }
 row.evidenceRefs=[parsed.snapshot,'control-plane-production:backup-export']
 try{
  const entry=appendEntry(corpusDir,{
   body:auditBody(request,approvalId,[`backup snapshot: ${parsed.snapshot}`,`createdAtUtc: ${parsed.createdAtUtc||'unreported'}`,`files: ${(parsed.files||[]).map(file=>`${file.name}:${file.bytes}`).join(', ')||'unreported'}`],'Bounded non-broker backup orchestration only. This does not promote execution, process control, or restore authority.'),
   provenance:'machine',
   sourceRefs:[`control-plane-action:${request.id}`,`approval:${approvalId}`,'backup-export'],
   at:iso(started)
  })
  row.evidenceRefs.push(`corpus:${entry.id}`)
 }catch(error){
  row.status='unknown'
  row.finishedAt=iso(Date.now())
  row.error=`backup snapshot exists but sealed audit failed: ${error.message}`
  row.rollback={action:'inspect backup snapshot before retrying',snapshot:parsed.snapshot}
  appendResult(resultsFile,row)
  return row
 }
 row.status='succeeded'
 row.finishedAt=iso(Date.now())
 row.backup={snapshot:parsed.snapshot,createdAtUtc:parsed.createdAtUtc||null,fileCount:(parsed.files||[]).length,databaseCounts:parsed.databaseCounts||null}
 appendResult(resultsFile,row)
 return row
}
export async function executeControlPlaneAction(request,{root='.',approvalFile='runtime/approvals.json',corpusDir='runtime/corpus',resultsFile='runtime/control-plane-production/results.jsonl',now=new Date(),backupCommand,commandRunner,refreshRequestFile,refreshManifestFile,refreshTimeoutMs,refreshPollMs,logRotationPaths,logArchiveDir}={}){
 const contract=validateContract('UnifiedControlPlaneActionRequest',request)
 if(!contract.valid)throw Error(`invalid control-plane action request: ${contract.errors.join('; ')}`)
 const results=readResults(resultsFile)
 const existing=results.find(row=>row.idempotencyKey===request.idempotencyKey)
 if(existing){
  if(existing.requestHash!==requestHash(request))return {...reject(request,now,'idempotency key was already used for a different request'),evidenceRefs:['control-plane-production:idempotency-guard']}
  return {...existing,deduped:true}
 }
 const forbidden=forbiddenPaths(request.parameters||{},'parameters.')
 if(request.mode!=='live')return persistReject(resultsFile,request,now,'production executor requires mode=live')
 if(!productionActions.has(request.action))return persistReject(resultsFile,request,now,'action outside bounded production executor boundary')
 const target=allowedTargets[request.action]
 if(request.target?.system!==target.system||request.target?.component!==target.component)return persistReject(resultsFile,request,now,'target outside bounded production executor boundary')
 if(forbidden.length)return persistReject(resultsFile,request,now,`forbidden mutation/credential-like content: ${forbidden.join(',')}`)
 if(request.approvalState!=='approved')return persistReject(resultsFile,request,now,'request approvalState is not approved')
 if(Date.parse(request.expiresAt||'')<=+now)return persistReject(resultsFile,request,now,'request expired before execution')
 const approvalId=request.parameters?.approvalId
 if(typeof approvalId!=='string'||!approvalId.trim())return persistReject(resultsFile,request,now,'parameters.approvalId is required')
 try{
  requireApproval(approvalFile,{id:approvalId,kind:'migration-cutover',actionRef:'migration-cutover:limited-control-plane'},{now})
 }catch(error){
  return persistReject(resultsFile,request,now,`approval requirement failed: ${error.message}`)
 }
 const started=+now
 const row=baseResult(request,started,'executing')
 row.startedAt=iso(started)
 if(request.action==='export-backup')return executeBackupExport(request,{corpusDir,resultsFile,started,row,approvalId,results,now:+now,backupCommand,commandRunner})
 if(request.action==='refresh-desk-snapshot')return executeSnapshotRefresh(request,{corpusDir,resultsFile,started,row,approvalId,results,now:+now,refreshRequestFile,refreshManifestFile,refreshTimeoutMs,refreshPollMs})
 if(request.action==='rotate-log')return executeLogRotation(request,{corpusDir,resultsFile,started,row,approvalId,results,now:+now,logRotationPaths,logArchiveDir})
 return executeMailboxTask(request,{root,corpusDir,resultsFile,started,row,approvalId})
}
