import {spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,closeSync,mkdtempSync,openSync,readdirSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {decideApproval,requestApproval} from '../approvals.mjs'
import {verifyCorpus} from '../corpus/sealed.mjs'
import {validateContract} from '../contracts/index.mjs'
import {executeControlPlaneAction} from '../control-plane-executor.mjs'

async function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'bliss-control-plane-'))
 try{await fn(dir)}finally{rmSync(dir,{recursive:true,force:true})}
}
function approval(dir){
 const file=join(dir,'approvals.json')
 const corpus=join(dir,'corpus')
 mkdirSync(join(dir,'docs'),{recursive:true})
 const packet=join(dir,'docs','unification-live-cutover-decision.md')
 writeFileSync(packet,'test decision packet\n','utf8')
 const hash=createHash('sha256').update(readFileSync(packet)).digest('hex')
 const requested=requestApproval(file,corpus,{kind:'migration-cutover',actionRef:'migration-cutover:limited-control-plane',title:'Limited control-plane promotion review',requestedBy:'test',payload:{decisionPacket:'docs/unification-live-cutover-decision.md',decisionPacketSha256:hash}},{now:new Date('2026-12-19T08:00:00Z')}).approval
 decideApproval(file,corpus,{id:requested.id,decision:'approved',operator:'operator:test'},{now:new Date('2026-12-19T08:01:00Z')})
 return {file,corpus,id:requested.id}
}
function request(dir,over={}){
 const a=approval(dir)
 return {approval:a,req:{
  schemaVersion:1,
  id:'req-live-research-1',
  at:'2026-12-19T08:20:00Z',
  centerId:'bliss-test',
  mode:'live',
  source:'test',
  sourceRef:'control-plane-executor-test',
  action:'create-research-task',
  actor:{kind:'test',id:'fixture'},
  target:{system:'bliss-cockpit',component:'mailbox-orchestration'},
  idempotencyKey:'live-research-task-0001',
  approvalState:'approved',
  expiresAt:'2026-12-19T08:29:00Z',
  parameters:{approvalId:a.id,title:'Inspect Monday branch coverage',brief:'Compare current branch coverage with fresh evidence and write a concise research note.',deliverable:'research-note'},
  ...over
 }}
}
function options(dir,a){
 return {root:dir,approvalFile:a.file,corpusDir:a.corpus,resultsFile:join(dir,'results.jsonl'),now:new Date('2026-12-19T08:20:30Z')}
}

test('approved live research task writes mailbox evidence once and seals audit',()=>fixture(async dir=>{
 const {approval:a,req}=request(dir)
 const result=await executeControlPlaneAction(req,options(dir,a))
 assert.equal(result.status,'succeeded')
 assert.equal(validateContract('UnifiedControlPlaneActionResult',result).valid,true)
 const files=readdirSync(join(dir,'mailbox','inbox'))
 assert.equal(files.length,1)
 const text=readFileSync(join(dir,'mailbox','inbox',files[0]),'utf8')
 assert.match(text,/Inspect Monday branch coverage/)
 assert.match(text,/evidence\/research only/)
 assert.equal(verifyCorpus(a.corpus).ok,true)
 const duplicate=await executeControlPlaneAction(req,options(dir,a))
 assert.equal(duplicate.deduped,true)
 assert.equal(readdirSync(join(dir,'mailbox','inbox')).length,1)
 assert.equal(readFileSync(join(dir,'results.jsonl'),'utf8').trim().split('\n').length,1)
}))

test('missing approval prevents mailbox mutation',()=>fixture(async dir=>{
 const {approval:a,req}=request(dir)
 req.parameters.approvalId='ap-missing'
 const before=existsSync(join(dir,'mailbox','inbox'))
 const result=await executeControlPlaneAction(req,options(dir,a))
 assert.equal(result.status,'rejected')
 assert.match(result.error,/approval requirement failed/)
 assert.equal(existsSync(join(dir,'mailbox','inbox')),before)
}))

test('forbidden live-trading instruction text is rejected',()=>fixture(async dir=>{
 const {approval:a,req}=request(dir)
 req.parameters.brief='place a broker order now'
 const result=await executeControlPlaneAction(req,options(dir,a))
 assert.equal(result.status,'rejected')
 assert.match(result.error,/forbidden mutation/)
 assert.equal(existsSync(join(dir,'mailbox','inbox')),false)
}))

test('unsupported production actions are explicitly rejected',()=>fixture(async dir=>{
 const {approval:a,req}=request(dir,{action:'restart-cockpit',target:{system:'bliss-cockpit',component:'server-process'}})
 const result=await executeControlPlaneAction(req,options(dir,a))
 assert.equal(result.status,'rejected')
 assert.match(result.error,/outside bounded production executor boundary/)
}))

test('shadow mode cannot use the production executor',()=>fixture(async dir=>{
 const {approval:a,req}=request(dir,{mode:'shadow'})
 const result=await executeControlPlaneAction(req,options(dir,a))
 assert.equal(result.status,'rejected')
 assert.match(result.error,/mode=live/)
}))

test('approved backup export runs fixed command once, seals audit, and rate-limits a second export',()=>fixture(async dir=>{
 const {approval:a,req}=request(dir,{
  id:'req-live-backup-1',
  action:'export-backup',
  target:{system:'wwv-observability',component:'backup-archive'},
  idempotencyKey:'live-backup-0001',
  parameters:{approvalId:null}
 })
 req.parameters={approvalId:a.id}
 const calls=[]
 const runner=async spec=>{
  calls.push(spec)
  return {stdout:JSON.stringify({ok:true,snapshot:'/tmp/backup-test',createdAtUtc:'2026-12-19T08:21:00Z',files:[{name:'manifest-test.json',bytes:123}],databaseCounts:{broker_orders:9}}),stderr:''}
 }
 const opts={...options(dir,a),commandRunner:runner}
 const result=await executeControlPlaneAction(req,opts)
 assert.equal(result.status,'succeeded')
 assert.equal(result.backup.snapshot,'/tmp/backup-test')
 assert.equal(calls.length,1)
 assert.deepEqual(calls[0].args.slice(0,2),['/home/ubuntu/repos/sas-main-journal/trading-desk/tools/export_cloud_backup.py','--repo-root'])
 assert.equal(validateContract('UnifiedControlPlaneActionResult',result).valid,true)
 assert.equal(verifyCorpus(a.corpus).ok,true)
 const second={...req,id:'req-live-backup-2',idempotencyKey:'live-backup-0002'}
 const limited=await executeControlPlaneAction(second,opts)
 assert.equal(limited.status,'rejected')
 assert.match(limited.error,/rate limited/)
 assert.equal(calls.length,1)
}))

test('backup command timeout is uncertain rather than silently successful',()=>fixture(async dir=>{
 const {approval:a,req}=request(dir,{
  id:'req-live-backup-timeout',
  action:'export-backup',
  target:{system:'wwv-observability',component:'backup-archive'},
  idempotencyKey:'live-backup-timeout',
  parameters:{approvalId:null}
 })
 req.parameters={approvalId:a.id}
 const timeout=Object.assign(new Error('process timed out'),{killed:true,stdout:'partial-output',stderr:''})
 const result=await executeControlPlaneAction(req,{...options(dir,a),commandRunner:async()=>{throw timeout}})
 assert.equal(result.status,'unknown')
 assert.match(result.error,/timed out/)
 assert.equal(result.rollback.action,'inspect backup output and process state before retrying because partial artifacts may exist')
}))

test('approved desk snapshot refresh writes fixed trigger and observes newer manifest',()=>fixture(async dir=>{
 const {approval:a,req}=request(dir,{
  id:'req-live-refresh-1',
  action:'refresh-desk-snapshot',
  target:{system:'wwv-observability',component:'desk-sync'},
  idempotencyKey:'live-refresh-0001',
  parameters:{approvalId:null}
 })
 req.parameters={approvalId:a.id}
 const requestFile=join(dir,'refresh-request.json')
 const manifestFile=join(dir,'desk','manifest.json')
 mkdirSync(join(dir,'desk'),{recursive:true})
 writeFileSync(manifestFile,JSON.stringify({generatedAtUtc:'2026-12-19T08:19:00Z',files:[]}),'utf8')
 const opts={...options(dir,a),refreshRequestFile:requestFile,refreshManifestFile:manifestFile,refreshPollMs:5,refreshTimeoutMs:500}
 const pending=executeControlPlaneAction(req,opts)
 setTimeout(()=>writeFileSync(manifestFile,JSON.stringify({generatedAtUtc:'2026-12-19T08:20:31Z',files:[{output:'x'}]}),'utf8'),20)
 const result=await pending
 assert.equal(result.status,'succeeded')
 assert.equal(result.refresh.generatedAtUtc,'2026-12-19T08:20:31Z')
 assert.equal(existsSync(requestFile),true)
 assert.equal(validateContract('UnifiedControlPlaneActionResult',result).valid,true)
 assert.equal(verifyCorpus(a.corpus).ok,true)
}))

test('desk snapshot refresh timeout is uncertain because the request may complete later',()=>fixture(async dir=>{
 const {approval:a,req}=request(dir,{
  id:'req-live-refresh-timeout',
  action:'refresh-desk-snapshot',
  target:{system:'wwv-observability',component:'desk-sync'},
  idempotencyKey:'live-refresh-timeout',
  parameters:{approvalId:null}
 })
 req.parameters={approvalId:a.id}
 const requestFile=join(dir,'refresh-request.json')
 const manifestFile=join(dir,'desk','manifest.json')
 mkdirSync(join(dir,'desk'),{recursive:true})
 writeFileSync(manifestFile,JSON.stringify({generatedAtUtc:'2026-12-19T08:19:00Z',files:[]}),'utf8')
 const result=await executeControlPlaneAction(req,{...options(dir,a),refreshRequestFile:requestFile,refreshManifestFile:manifestFile,refreshPollMs:5,refreshTimeoutMs:30})
 assert.equal(result.status,'unknown')
 assert.match(result.error,/may still complete later/)
 assert.equal(result.rollback.action,'inspect desk-sync process/log before retrying')
 assert.equal(existsSync(requestFile),true)
}))

test('approved log rotation compresses then truncates only whitelisted log and rate-limits repeat',()=>fixture(async dir=>{
 const {approval:a,req}=request(dir,{
  id:'req-live-rotate-1',
  action:'rotate-log',
  target:{system:'wwv-observability',component:'log-continuity'},
  idempotencyKey:'live-rotate-0001',
  parameters:{approvalId:null}
 })
 req.parameters={approvalId:a.id,logName:'server-log'}
 const source=join(dir,'server.log')
 const archiveDir=join(dir,'log-archives')
 writeFileSync(source,'line one\nline two\n','utf8')
 const paths={'server-log':source}
 const result=await executeControlPlaneAction(req,{...options(dir,a),logRotationPaths:paths,logArchiveDir:archiveDir})
 assert.equal(result.status,'succeeded')
 assert.equal(statSync(source).size,0)
 assert.equal(existsSync(result.rotation.archive),true)
 assert.equal(gunzipSync(readFileSync(result.rotation.archive)).toString(),'line one\nline two\n')
 assert.equal(result.rotation.copyTruncateRaceWindow,true)
 assert.equal(validateContract('UnifiedControlPlaneActionResult',result).valid,true)
 assert.equal(verifyCorpus(a.corpus).ok,true)
 const secondReq={...req,id:'req-live-rotate-2',idempotencyKey:'live-rotate-0002',at:new Date().toISOString()}
 const second=await executeControlPlaneAction(secondReq,{...options(dir,a),logRotationPaths:paths,logArchiveDir:archiveDir})
 assert.equal(second.status,'rejected')
 assert.match(second.error,/rate limited/)
}))

test('log rotation rejects an operator-controlled non-whitelisted log before mutation',()=>fixture(async dir=>{
 const {approval:a,req}=request(dir,{
  id:'req-live-rotate-bad',
  action:'rotate-log',
  target:{system:'wwv-observability',component:'log-continuity'},
  idempotencyKey:'live-rotate-bad',
  parameters:{approvalId:null}
 })
 req.parameters={approvalId:a.id,logName:'../../etc/passwd'}
 const source=join(dir,'server.log')
 writeFileSync(source,'must remain\n','utf8')
 const result=await executeControlPlaneAction(req,{...options(dir,a),logRotationPaths:{'server-log':source},logArchiveDir:join(dir,'archives')})
 assert.equal(result.status,'rejected')
 assert.match(result.error,/logName must be one of/)
 assert.equal(readFileSync(source,'utf8'),'must remain\n')
}))

test('approved observational watcher restart replaces exact process and verifies fresh manifest',()=>fixture(async dir=>{
 const {approval:a,req}=request(dir,{
  id:'req-live-watch-restart-1',
  action:'restart-observational-watcher',
  target:{system:'wwv-observability',component:'observational-watcher'},
  idempotencyKey:'live-watch-restart-0001',
  parameters:{approvalId:null}
 })
 req.parameters={approvalId:a.id,watcherName:'unification-desk-sync'}
 const script=join(dir,'fake_watcher.py')
 const manifestFile=join(dir,'manifest.json')
 const pidFile=join(dir,'watcher.pid')
 const logFile=join(dir,'watcher.log')
 writeFileSync(script,`import datetime,json,pathlib,sys,time\nout=pathlib.Path(sys.argv[1])\nwhile True:\n    out.write_text(json.dumps({'generatedAtUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'files':[]}))\n    time.sleep(.1)\n`,'utf8')
 const fd=openSync(logFile,'a')
 const initial=spawn('python3',[script,manifestFile],{cwd:dir,detached:true,stdio:['ignore',fd,fd]})
 closeSync(fd)
 initial.unref()
 writeFileSync(pidFile,String(initial.pid)+'\n','utf8')
 const spec={
  watcherName:'unification-desk-sync',pidFile,processRoot:'/proc',command:'python3',args:[script,manifestFile],cwd:dir,env:{},logFile,manifestFile,verificationTimeoutMs:2000,verificationPollMs:20
 }
 let result=null
 try{
  for(let i=0;i<50&&!existsSync(manifestFile);i++)await new Promise(resolve=>setTimeout(resolve,20))
  result=await executeControlPlaneAction(req,{...options(dir,a),watcherRestartSpec:spec})
  assert.equal(result.status,'succeeded')
  assert.equal(result.restart.priorPid,initial.pid)
  assert.notEqual(result.restart.newPid,initial.pid)
  assert.equal(readFileSync(pidFile,'utf8').trim(),String(result.restart.newPid))
  assert.equal(validateContract('UnifiedControlPlaneActionResult',result).valid,true)
  assert.equal(verifyCorpus(a.corpus).ok,true)
 }finally{
  try{process.kill(initial.pid,'SIGTERM')}catch{}
  if(result?.restart?.newPid)try{process.kill(result.restart.newPid,'SIGTERM')}catch{}
 }
}))

test('watcher restart refuses to kill a pidfile process with mismatched argv',()=>fixture(async dir=>{
 const {approval:a,req}=request(dir,{
  id:'req-live-watch-restart-bad',
  action:'restart-observational-watcher',
  target:{system:'wwv-observability',component:'observational-watcher'},
  idempotencyKey:'live-watch-restart-bad',
  parameters:{approvalId:null}
 })
 req.parameters={approvalId:a.id,watcherName:'unification-desk-sync'}
 const pidFile=join(dir,'watcher.pid')
 writeFileSync(pidFile,String(process.pid)+'\n','utf8')
 const script=join(dir,'fake_watcher.py')
 writeFileSync(script,'print(1)\n','utf8')
 const spec={watcherName:'unification-desk-sync',pidFile,processRoot:'/proc',command:'python3',args:[script],cwd:dir,env:{},logFile:join(dir,'watcher.log'),verificationTimeoutMs:100,verificationPollMs:10}
 const result=await executeControlPlaneAction(req,{...options(dir,a),watcherRestartSpec:spec})
 assert.equal(result.status,'rejected')
 assert.match(result.error,/refusing to kill an unowned process/)
 assert.equal(readFileSync(pidFile,'utf8').trim(),String(process.pid))
}))

test('decision packet mutation after approval blocks execution before mailbox mutation',()=>fixture(async dir=>{
 const {approval:a,req}=request(dir)
 writeFileSync(join(dir,'docs','unification-live-cutover-decision.md'),'scope changed after approval\n','utf8')
 const result=await executeControlPlaneAction(req,options(dir,a))
 assert.equal(result.status,'rejected')
 assert.match(result.error,/decision packet changed after approval/)
 assert.equal(existsSync(join(dir,'mailbox','inbox')),false)
}))
