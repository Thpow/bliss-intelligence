// local-link daemon — lets remote/cloud sessions reach THIS pc.
// Two transports:
//   A) HTTP on 127.0.0.1:4318 + cloudflared quick tunnel (direct, fast)
//   B) git-poll on branch `agent-link` of bliss-intelligence (durable fallback)
// Cloud agents spawn LOCAL sessions (free ollama workers, or devin when quota
// allows), read/write files in the workspace, and run allowlisted commands.
// Every request needs Authorization: Bearer <runtime/link-token.txt>.
import {createServer} from 'node:http'
import {execFile,spawn} from 'node:child_process'
import {existsSync,readFileSync,writeFileSync,mkdirSync,readdirSync,statSync} from 'node:fs'
import {resolve,relative,isAbsolute,join} from 'node:path'
import {randomUUID,randomBytes} from 'node:crypto'
import {command as workerCmd,parse as workerParse} from './router.mjs'

const ROOT=resolve(import.meta.dirname)                 // meridian dir
process.chdir(ROOT)
const WORKROOT=resolve(ROOT,'..')                        // wolc — the workspace
const PORT=4318
mkdirSync('runtime/link-sessions',{recursive:true})
const tokenPath=resolve(ROOT,'runtime/link-token.txt')
if(!existsSync(tokenPath))writeFileSync(tokenPath,randomBytes(24).toString('hex')+'\n',{mode:0o600})
const TOKEN=readFileSync(tokenPath,'utf8').trim()

// ---------- sessions ----------
const sessions=new Map()   // id -> {id,status,provider,created,started,finished,output,error}
const stateFile=resolve(ROOT,'runtime/link-sessions.json')
if(existsSync(stateFile))for(const s of JSON.parse(readFileSync(stateFile,'utf8')))sessions.set(s.id,s)
const persistSessions=()=>writeFileSync(stateFile,JSON.stringify([...sessions.values()].slice(-500)))

function spawnSession({prompt,provider='ollama',model='auto',timeout_ms=300000}){
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>40000)throw Error('prompt must be 1-40,000 chars')
  if(!['ollama','devin','jcode','rules'].includes(provider))throw Error('provider must be ollama|devin|jcode|rules')
  timeout_ms=Math.min(Math.max(+timeout_ms||300000,10000),900000)
  const id=randomUUID().slice(0,12)
  const cwd=resolve(ROOT,'runtime/link-sessions',id)
  mkdirSync(cwd,{recursive:true})
  const framed=`You are a LOCAL sub-agent running on the operator's Windows PC. Workspace root: ${WORKROOT.replace(/\\/g,'/')} (repos: bliss-intelligence seed = meridian/, sas-geo-intelligence/, _analysis/ clones). Be concrete and concise; this output is read by a cloud orchestrator, not a human. Task:\n\n${prompt}`
  const spec=workerCmd(provider,{model},framed,cwd)
  const s={id,status:'running',provider,created:Date.now(),started:Date.now(),output:null,error:null}
  sessions.set(id,s)
  const env={SystemRoot:process.env.SystemRoot,SystemDrive:process.env.SystemDrive,windir:process.env.windir,PATH:process.env.PATH,PATHEXT:process.env.PATHEXT,ComSpec:process.env.ComSpec,
    APPDATA:process.env.APPDATA,LOCALAPPDATA:process.env.LOCALAPPDATA,ProgramData:process.env.ProgramData,USERPROFILE:process.env.USERPROFILE,TEMP:cwd,TMP:cwd,HOME:cwd,
    JCODE_HOME:resolve(cwd,'jcode'),JCODE_NO_TELEMETRY:'1'}
  writeFileSync(resolve(cwd,'prompt.txt'),framed)
  execFile(spec.file,spec.args,{cwd,env,timeout:timeout_ms,windowsHide:true,maxBuffer:4<<20},(error,out,err)=>{
    try{
      if(error)throw Error(error.killed?'Timed out':(err||'').trim().slice(-800)||'Worker failed')
      s.output=(workerParse(provider,out)||out.trim()).slice(0,60000)
      s.status='complete'
    }catch(e){s.status='failed';s.error=e.message}
    s.finished=Date.now()
    persistSessions()
  })
  persistSessions()
  return {id}
}

// ---------- workspace fs + exec ----------
function guardPath(p){
  if(typeof p!=='string'||!p.length||isAbsolute(p))throw Error('path must be relative to the workspace root')
  const abs=resolve(WORKROOT,p)
  if(!abs.startsWith(WORKROOT))throw Error('path escapes workspace root')
  return abs
}
function doRead(p){const abs=guardPath(p);if(!existsSync(abs))throw Error('not found');const t=readFileSync(abs,'utf8');return {path:p,size:t.length,text:t.slice(0,200000)}}
function doWrite(p,content){
  const abs=guardPath(p)
  if(typeof content!=='string'||content.length>500000)throw Error('content must be ≤500k chars')
  mkdirSync(resolve(abs,'..'),{recursive:true})
  writeFileSync(abs,content)
  return {path:p,size:content.length}
}
const EXEC_OK=new Set(['git','rg','fd','node','npm','npx','python','cargo'])
function doExec(argv){
  if(!Array.isArray(argv)||!argv.length||argv.length>40||argv.some(a=>typeof a!=='string'||a.length>2000))throw Error('argv must be a short string array')
  const bin=argv[0].replace(/\.(exe|cmd|bat|ps1)$/i,'')
  if(!EXEC_OK.has(bin))throw Error(`command not allowed: ${argv[0]}`)
  return new Promise(res=>{
    execFile(argv[0],argv.slice(1),{cwd:WORKROOT,timeout:60000,windowsHide:true,maxBuffer:1<<20,shell:false},(e,out,err)=>{
      res({code:e?e.code??1:0,out:(out||'').slice(0,64000),err:(err||'').slice(0,8000)})
    })
  })
}
function doTree(p){
  const abs=guardPath(p||'.')
  if(!existsSync(abs))throw Error('not found')
  return {entries:readdirSync(abs).slice(0,500).map(n=>{try{const st=statSync(join(abs,n));return{name:n,dir:st.isDirectory(),size:st.size,mtime:st.mtimeMs}}catch{return{name:n}}})}
}

// ---------- action dispatch (shared by HTTP + git-poll) ----------
async function dispatch(action,params={}){
  switch(action){
    case 'health':return {ok:true,uptime:process.uptime(),sessions:sessions.size,pending:[...sessions.values()].filter(s=>s.status==='running').length,workroot:WORKROOT}
    case 'spawn':return spawnSession(params)
    case 'status':{const s=sessions.get(params.id);if(!s)throw Error('unknown session');return s}
    case 'result':{const s=sessions.get(params.id);if(!s)throw Error('unknown session');return s}
    case 'list_sessions':return {sessions:[...sessions.values()].slice(-50).reverse()}
    case 'read':return doRead(params.path)
    case 'write':return doWrite(params.path,params.content)
    case 'exec':return await doExec(params.argv)
    case 'tree':return doTree(params.path)
    default:throw Error('unknown action: '+action)
  }
}

// ---------- HTTP transport ----------
const tunnel={url:null}
createServer(async(req,res)=>{
  res.setHeader('Content-Type','application/json')
  try{
    const auth=req.headers.authorization
    if(auth!==`Bearer ${TOKEN}`)return res.writeHead(401).end(JSON.stringify({error:'unauthorized'}))
    const u=new URL(req.url,'http://x')
    let params={}
    if(req.method==='POST'){let b='';for await(const c of req){b+=c;if(b.length>800000)throw Error('too large')}params=JSON.parse(b||'{}')}
    else params=Object.fromEntries(u.searchParams)
    const action=u.pathname.slice(1)
    const result=await dispatch(action,params)
    res.end(JSON.stringify(result))
  }catch(e){res.writeHead(400).end(JSON.stringify({error:e.message}))}
}).listen(PORT,'127.0.0.1',()=>console.log(`linkd http://127.0.0.1:${PORT} (token: runtime/link-token.txt)`))

// ---------- cloudflared quick tunnel ----------
const cfPath=resolve(ROOT,'runtime/bin/cloudflared.exe')
function startTunnel(){
  if(!existsSync(cfPath))return
  const cf=spawn(cfPath,['tunnel','--url',`http://127.0.0.1:${PORT}`,'--no-autoupdate'],{windowsHide:true})
  let buf=''
  cf.stderr.on('data',d=>{
    buf+=d
    const m=buf.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)
    if(m&&!tunnel.url){tunnel.url=m[0];writeFileSync(resolve(ROOT,'runtime/link-url.txt'),tunnel.url+'\n');console.log('tunnel:',tunnel.url)}
  })
  cf.on('exit',()=>{tunnel.url=null;setTimeout(startTunnel,15000)})
}
startTunnel()

// ---------- git-poll transport (agent-link branch worktree) ----------
const WT=resolve(ROOT,'runtime/link-wt')
const REPO=ROOT
const sh=(file,args,cwd)=>new Promise(res=>execFile(file,args,{cwd,timeout:30000,windowsHide:true},(e,out,err)=>res({code:e?1:0,out:(out||'').trim(),err:(err||'').trim()})))
let pollBusy=false
let lastCommit=0
async function setupWorktree(){
  if(existsSync(resolve(WT,'.git')))return true
  let add=await sh('git',['worktree','add',WT,'agent-link'],REPO)
  if(add.code)add=await sh('git',['worktree','add',WT,'-b','agent-link'],REPO)
  if(add.code)return false
  await sh('git',['push','-u','bliss','agent-link'],WT)
  mkdirSync(resolve(WT,'link/inbox'),{recursive:true});mkdirSync(resolve(WT,'link/outbox'),{recursive:true})
  await sh('git',['add','link'],WT);await sh('git',['commit','-m','link: init agent-link channel'],WT);await sh('git',['push','bliss','agent-link'],WT)
  return true
}
async function pollLoop(){
  if(pollBusy)return
  pollBusy=true
  try{
    if(!await setupWorktree())return
    await sh('git',['fetch','bliss','agent-link'],WT)
    await sh('git',['reset','--hard','bliss/agent-link'],WT)
    const inbox=resolve(WT,'link/inbox'),outbox=resolve(WT,'link/outbox')
    if(!existsSync(inbox)){mkdirSync(inbox,{recursive:true});mkdirSync(outbox,{recursive:true})}
    const done=new Set(readdirSync(outbox).filter(f=>f.endsWith('.json')).map(f=>f.replace('.done.json','')))
    const pending=readdirSync(inbox).filter(f=>f.endsWith('.json')&&!done.has(f.replace('.json','')))
    let changed=false
    for(const f of pending.slice(0,5)){
      const id=f.replace('.json','')
      try{
        const task=JSON.parse(readFileSync(resolve(inbox,f),'utf8'))
        const requestMs=Number(id.match(/^cloud-(\d+)-/)?.[1]||0)
        const ephemeral=['health','list_sessions','status','result'].includes(task.action)
        if(ephemeral&&requestMs&&Date.now()-requestMs>30*60000){
          writeFileSync(resolve(outbox,`${id}.done.json`),JSON.stringify({id,ok:false,error:'skipped stale ephemeral local-link request'},null,1))
        }else{
          const result=await dispatch(task.action,task.params||{})
          writeFileSync(resolve(outbox,`${id}.done.json`),JSON.stringify({id,ok:true,result},null,1))
        }
      }catch(e){writeFileSync(resolve(outbox,`${id}.done.json`),JSON.stringify({id,ok:false,error:e.message}))}
      changed=true
    }
    // publish live endpoint + health so the cloud side can find the tunnel URL
    writeFileSync(resolve(WT,'link/STATUS.md'),`# local-link status\n\n- updated: ${new Date().toISOString()}\n- tunnel: ${tunnel.url||'(down — use git-poll)'}\n- http: http://127.0.0.1:${PORT} (bearer token required)\n- sessions: ${sessions.size} total, ${[...sessions.values()].filter(s=>s.status==='running').length} running\n\nProtocol: commit link/inbox/<id>.json {"action":...,"params":{...}} → results land in link/outbox/<id>.done.json\n`)
    if(changed||Date.now()-lastCommit>300000){
      await sh('git',['add','link'],WT)
      const dirty=await sh('git',['status','--porcelain'],WT)
      if(dirty.out){
        const c=await sh('git',['commit','-m',`link: ${pending.length} processed`],WT)
        if(c.code===0){
          // The cloud side pushes inbox items to the same branch, so a bare
          // push races and loses; a rejected push here means the next
          // reset --hard silently wipes the done files before they ever
          // publish, and items get reprocessed forever. Rebase-retry instead:
          // inbox/outbox files are unique per item, so replays never conflict.
          for(let att=0;att<4;att++){
            const p=await sh('git',['push','bliss','agent-link'],WT)
            if(p.code===0){lastCommit=Date.now();break}
            await sh('git',['fetch','bliss','agent-link'],WT)
            const rb=await sh('git',['rebase','bliss/agent-link'],WT)
            if(rb.code!==0){await sh('git',['rebase','--abort'],WT);break}
          }
        }
      }
    }
  }finally{pollBusy=false}
}
setInterval(pollLoop,15000).unref()
setTimeout(pollLoop,3000)
console.log('git-poll: agent-link branch, every 15s')
