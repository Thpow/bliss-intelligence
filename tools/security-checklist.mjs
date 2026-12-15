#!/usr/bin/env node
import {spawn} from 'node:child_process'
import {writeFileSync,mkdirSync} from 'node:fs'
import {dirname} from 'node:path'


async function request(port,path,{method='GET',headers={},body}={}){
 try{
  const response=await fetch(`http://127.0.0.1:${port}${path}`,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(2500)})
  return {status:response.status}
 }catch(error){return {status:0,error:String(error.message||error)}}
}

export async function runSecurityChecklist({port=47000+process.pid%1000,timeoutMs=9000}={}){
 const apiKey='security-probe-key'
 const operatorToken='security-probe-operator'
 const child=spawn(process.execPath,['server.mjs'],{
  cwd:new URL('..',import.meta.url).pathname,
  env:{...process.env,PORT:String(port),BIND_HOST:'127.0.0.1',ATLAS_API_KEYS:apiKey,ATLAS_OPERATOR_TOKEN:operatorToken},
  stdio:['ignore','pipe','pipe']
 })
 let output=''
 child.stdout.on('data',chunk=>output+=chunk)
 child.stderr.on('data',chunk=>output+=chunk)
 const started=Date.now()
 let ready=false
 try{
  while(Date.now()-started<timeoutMs){
   const probe=await request(port,'/')
   if(probe.status===200){ready=true;break}
   await new Promise(resolve=>setTimeout(resolve,120))
  }
  if(!ready)throw Error(`server did not become ready: ${output.slice(-500)}`)
  const checks=[]
  const check=(id,pass,detail)=>checks.push({id,pass:Boolean(pass),detail})
  const localShell=await request(port,'/')
  check('local-static-shell',localShell.status===200,`GET / -> ${localShell.status}; static shell is loopback-only and contains no runtime data`)
  for(const path of ['/state-core','/brain-summary','/costs','/pipeline','/budgets','/strata','/mindstream','/nebula','/engines','/atlas-alerts-cockpit']){
   const result=await request(port,path)
   check(`protected-get:${path}`,result.status===403,`GET ${path} without X-Meridian -> ${result.status}`)
  }
  const cross=await request(port,'/state-core',{headers:{'X-Meridian':'desk',Origin:'https://attacker.example','Sec-Fetch-Site':'cross-site'}})
  check('cross-origin-posture',cross.status===403,`cross-origin state request -> ${cross.status}`)
  const post=await request(port,'/steer',{method:'POST',headers:{'Content-Type':'application/json'},body:{text:'probe'}})
  check('protected-post:/steer',post.status===403,`POST /steer without X-Meridian -> ${post.status}`)
  const apiMissing=await request(port,'/api/atlas-alerts')
  const apiWrong=await request(port,'/api/atlas-alerts',{headers:{'x-atlas-key':'wrong'}})
  const apiRight=await request(port,'/api/atlas-alerts',{headers:{'x-atlas-key':apiKey}})
  check('atlas-api-key-required',apiMissing.status===401&&apiWrong.status===403&&apiRight.status===200,`missing/wrong/valid -> ${apiMissing.status}/${apiWrong.status}/${apiRight.status}`)
  const operatorMissing=await request(port,'/atlas-alerts')
  const operatorOnly=await request(port,'/atlas-alerts',{headers:{'x-atlas-operator':operatorToken}})
  const operatorBoth=await request(port,'/atlas-alerts',{headers:{'x-atlas-operator':operatorToken,'X-Meridian':'desk'}})
  check('atlas-operator-and-ui-gates',operatorMissing.status===401&&operatorOnly.status===403&&operatorBoth.status===200,`missing/operator-only/operator+desk -> ${operatorMissing.status}/${operatorOnly.status}/${operatorBoth.status}`)
  const passed=checks.filter(item=>item.pass).length
  return {generatedAt:new Date().toISOString(),port,passed,total:checks.length,ok:passed===checks.length,checks}
 }finally{
  child.kill('SIGTERM')
  await new Promise(resolve=>{const timer=setTimeout(resolve,800);child.once('exit',()=>{clearTimeout(timer);resolve()})})
 }
}

if(import.meta.url===`file://${process.argv[1]}`){
 const result=await runSecurityChecklist()
 const out=process.argv.includes('--output')?process.argv[process.argv.indexOf('--output')+1]:null
 if(out){mkdirSync(dirname(out),{recursive:true});writeFileSync(out,JSON.stringify(result,null,2))}
 console.log(JSON.stringify(result,null,2))
 if(!result.ok)process.exit(1)
}
