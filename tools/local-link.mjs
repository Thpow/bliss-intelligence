#!/usr/bin/env node
import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'

const repo=resolve(fileURLToPath(new URL('..',import.meta.url)))

function usage(){
 console.log(`usage: node tools/local-link.mjs <action> [args]

Actions:
  health
  spawn "prompt" [--provider=ollama] [--timeout-ms=300000] [--wait]
  status <session-id>
  result <session-id> [--wait]
  list_sessions
  tree [workspace-path]
  read <workspace-path>
  write <workspace-path> <content-file>
  exec <argv...>              (single-encode args with spaces)

Transport: direct tunnel when LOCAL_LINK_TOKEN is set; otherwise the
agent-link git-poll fallback. The live tunnel is rediscovered from
origin/agent-link:link/STATUS.md on every call.
`)
}

function git(args,cwd=repo,ignore=false){
 try{return execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()}catch(error){
  if(ignore)return ''
  throw Error((error.stderr||error.message).toString().trim())
}
}

function discoverTunnel(){
 if(process.env.LOCAL_LINK_TUNNEL)return process.env.LOCAL_LINK_TUNNEL
 git(['fetch','origin','+refs/heads/agent-link:refs/remotes/origin/agent-link'],repo,true)
 const status=git(['show','origin/agent-link:link/STATUS.md'],repo,true)
 const tunnel=status.match(/^- tunnel: (https:\/\/\S+)/m)?.[1]
 const updated=Date.parse(status.match(/^- updated: (\S+)/m)?.[1]||'')
 // Quick tunnels normally die with the local daemon/cloudflared process. If
 // status is hours stale, prefer the durable git-poll transport over waiting
 // for every dead-tunnel request to time out.
 if(Number.isFinite(updated)&&Date.now()-updated>2*3600*1000)return null
 return tunnel&&!tunnel.includes('(down')?tunnel:null
}

async function direct(action,params,tunnel,token){
 const response=await fetch(`${tunnel}/${action}`,{
  method:'POST',
  headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},
  body:JSON.stringify(params||{}),
  signal:AbortSignal.timeout(75000)
 })
 const data=await response.json().catch(()=>({}))
 if(!response.ok||data.error){
  const error=Error(data.error||`local-link HTTP ${response.status}`)
  error.server=true
  throw error
 }
 return data
}

function ensurePollWorktree(worktree){
 mkdirSync(join(repo,'runtime'),{recursive:true})
 if(existsSync(join(worktree,'.git')))return
 if(existsSync(worktree))throw Error(`${worktree} exists but is not a git worktree`)
 git(['worktree','add','--detach',worktree,'origin/agent-link'])
}

function commitAndPush(file,payload){
 const worktree=join(repo,'runtime',`agent-link-wt-${process.pid}-${randomUUID().slice(0,8)}`)
 try{
  ensurePollWorktree(worktree)
  for(let attempt=0;attempt<5;attempt++){
   git(['fetch','origin','+refs/heads/agent-link:refs/remotes/origin/agent-link'],worktree)
   git(['reset','--hard','origin/agent-link'],worktree)
   mkdirSync(join(worktree,'link','inbox'),{recursive:true})
   mkdirSync(join(worktree,'link','outbox'),{recursive:true})
   writeFileSync(join(worktree,'link','inbox',file),JSON.stringify(payload))
   git(['add',`link/inbox/${file}`],worktree)
   git(['commit','-qm',`link: cloud ${payload.action} ${file.replace(/\.json$/,'')}`],worktree)
   try{
    git(['push','origin','HEAD:agent-link'],worktree)
    return
   }catch(error){
    if(attempt===4)throw error
    // The local daemon also pushes processed/outbox bookkeeping on this shared
    // branch. Rebase the unique inbox-file commit instead of abandoning the
    // request when the daemon wins a push race.
    try{
     git(['fetch','origin','+refs/heads/agent-link:refs/remotes/origin/agent-link'],worktree)
     git(['rebase','origin/agent-link'],worktree)
     git(['push','origin','HEAD:agent-link'],worktree)
     return
    }catch{}
   }
  }
 }finally{
  git(['worktree','remove','--force',worktree],repo,true)
 }
}

function readGitFile(path){
 return git(['show',`origin/agent-link:${path}`],repo,true)
}

async function gitPoll(action,params,{wait=false,timeoutMs=150000}={}){
 const id=`cloud-${Date.now()}-${randomUUID().slice(0,8)}`
 const file=`${id}.json`
 commitAndPush(file,{action,params})
 const outbox=`link/outbox/${id}.done.json`
 const started=Date.now()
 for(;;){
  git(['fetch','origin','+refs/heads/agent-link:refs/remotes/origin/agent-link'],repo,true)
  const text=readGitFile(outbox)
  if(text){
   const result=JSON.parse(text)
   if(!result.ok)throw Error(result.error||'local-link task failed')
   return result.result
  }
  if(!wait)return {pending:id,outbox,hint:'poll later with result/status or inspect origin/agent-link outbox'}
  if(Date.now()-started>timeoutMs)throw Error(`timed out waiting for ${outbox}`)
  await new Promise(resolve=>setTimeout(resolve,5000))
 }
}

function parseArgs(argv){
 const flags={}
 const positional=[]
 for(const arg of argv){
  if(arg.startsWith('--')){
   const [key,value]=arg.slice(2).split('=',2)
   flags[key]=value??true
  }else positional.push(arg)
 }
 return {flags,positional}
}

async function main(){
 const [action,...rest]=process.argv.slice(2)
 if(!action||action==='--help'||action==='-h'){usage();return}
 const {flags,positional}=action==='exec'
  ?(()=>{const sep=rest.indexOf('--');return sep>=0?{flags:parseArgs(rest.slice(0,sep)).flags,positional:rest.slice(sep+1)}:{flags:{},positional:rest}})()
  :parseArgs(rest)
 let params={}
 if(action==='spawn'){
  const prompt=positional.join(' ')
  if(!prompt)throw Error('spawn requires a prompt')
  params={prompt,provider:flags.provider||'ollama',timeout_ms:Number(flags['timeout-ms']||300000)}
 }else if(['status','result'].includes(action)){
  if(!positional[0])throw Error(`${action} requires a session id`)
  params={id:positional[0]}
 }else if(action==='tree')params={path:positional[0]||'.'}
 else if(action==='read')params={path:positional[0]}
 else if(action==='write'){
  if(!positional[0]||!positional[1])throw Error('write requires a workspace path and a content file')
  params={path:positional[0],content:readFileSync(positional[1],'utf8')}
 }else if(action==='exec'){
  if(!positional.length)throw Error('exec requires argv')
  params={argv:positional}
 }else if(!['health','list_sessions'].includes(action))throw Error(`unknown action: ${action}`)

 const token=process.env.LOCAL_LINK_TOKEN
 const tunnel=discoverTunnel()
 let directActive=Boolean(token&&tunnel)
 let result
 if(directActive){
  try{result=await direct(action,params,tunnel,token)}
  catch(error){
   if(error.server)throw error
   directActive=false
   console.error(`direct tunnel unavailable; using git-poll fallback: ${error.message}`)
   result=await gitPoll(action,params,{wait:!flags['no-wait'],timeoutMs:Number(flags['poll-timeout-ms']||150000)})
  }
 }else result=await gitPoll(action,params,{wait:!flags['no-wait'],timeoutMs:Number(flags['poll-timeout-ms']||150000)})

 if(action==='spawn'&&flags.wait&&result.id){
  const started=Date.now()
  for(;;){
   const session=directActive?await direct('result',{id:result.id},tunnel,token):await gitPoll('result',{id:result.id},{wait:true})
   if(session.status!=='running'){result=session;break}
   if(Date.now()-started>Number(flags['timeout-ms']||300000)+30000)throw Error(`timed out waiting for local session ${result.id}`)
   await new Promise(resolve=>setTimeout(resolve,3000))
  }
 }
 console.log(JSON.stringify(result,null,2))
}

main().catch(error=>{console.error(error.message);process.exit(1)})
