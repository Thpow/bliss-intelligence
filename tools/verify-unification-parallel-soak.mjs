#!/usr/bin/env node
import {existsSync,mkdirSync,readFileSync,renameSync,statSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=join(dirname(fileURLToPath(import.meta.url)),'..')
const secretKeyPattern=/secret|token|password|credential|robinhood/i

function optionValue(name,fallback=null){
 const index=process.argv.indexOf(name)
 return index>=0?process.argv[index+1]:fallback
}
function atomicWrite(file,value){
 mkdirSync(dirname(file),{recursive:true})
 const tmp=`${file}.tmp-${process.pid}`
 writeFileSync(tmp,`${JSON.stringify(value,null,2)}\n`)
 renameSync(tmp,file)
}
function readJson(file){try{return JSON.parse(readFileSync(file,'utf8'))}catch{return null}}
function isoAgeMinutes(value){
 const time=Date.parse(value||'')
 return Number.isFinite(time)?(Date.now()-time)/60000:null
}
async function fetchJson(url,headers={}){
 const controller=new AbortController()
 const timeout=setTimeout(()=>controller.abort(),10000)
 try{
  const response=await fetch(url,{signal:controller.signal,headers})
  const text=await response.text()
  let body=null
  try{body=JSON.parse(text)}catch{}
  return {ok:response.ok,status:response.status,body}
 }finally{clearTimeout(timeout)}
}
function processInfo(pidfile){
 const out={pidfile,exists:false,running:false,error:null}
 try{
  const pid=Number(readFileSync(pidfile,'utf8').trim())
  out.pid=pid
  if(!Number.isInteger(pid)||pid<=0)throw Error('pidfile does not contain a positive integer')
  const cmdline=readFileSync(`/proc/${pid}/cmdline`,'utf8').replace(/\0/g,' ').trim()
  out.exists=true
  out.cmdline=cmdline
  out.running=cmdline.includes('server.mjs')
  const envBlob=readFileSync(`/proc/${pid}/environ`)
  out.envKeys=envBlob.toString('utf8').split('\0').filter(Boolean).map(row=>row.split('=',1)[0]).sort()
  out.secretLikeEnvKeys=out.envKeys.filter(key=>secretKeyPattern.test(key))
 }catch(error){out.error=error.message}
 return out
}

export function evaluateParallelSoak({deskState,deskText,deskPath,deskMtimeAgeMinutes,reconciliation,blissProcess,inventory}){
 const errors=[]
 const warnings=[]
 const deskDate=deskText?.match(/\d{4}-\d\d-\d\dT[\d:.]+Z/)?.[0]||null
 const deskContentAgeMinutes=isoAgeMinutes(deskDate)
 if(!deskText)errors.push('desk snapshot is missing or empty')
 if(deskMtimeAgeMinutes==null||deskMtimeAgeMinutes>5)errors.push(`desk snapshot mtime is stale or unavailable: ${deskMtimeAgeMinutes==null?'unknown':`${deskMtimeAgeMinutes.toFixed(1)}m`}`)
 if(deskContentAgeMinutes==null||deskContentAgeMinutes>5)errors.push(`desk snapshot content timestamp is stale or unavailable: ${deskContentAgeMinutes==null?'unknown':`${deskContentAgeMinutes.toFixed(1)}m`}`)
 if(!deskState?.desk?.date)errors.push('Bliss state-core does not expose a desk snapshot timestamp')
 if(deskDate&&deskState?.desk?.date){
  const skewSeconds=Math.abs(Date.parse(deskState.desk.date)-Date.parse(deskDate))/1000
  // desk_sync can rewrite latest.md between the file read and the state-core fetch.
  // Freshness is independently bounded above; exact equality makes the soak flaky
  // without adding evidence. Treat a small transport race as the same snapshot.
  if(!Number.isFinite(skewSeconds)||skewSeconds>120)errors.push(`Bliss desk timestamp mismatch beyond transport race tolerance: snapshot ${deskDate}, state-core ${deskState.desk.date}`)
 }
 if(deskPath&&deskState?.desk?.source!==deskPath)warnings.push(`Bliss desk source is ${deskState?.desk?.source||'missing'}, expected ${deskPath}`)
 if(reconciliation?.passed!==true)errors.push('WWV reconciliation is not passing')
 const reconAge=isoAgeMinutes(reconciliation?.verifiedAt)
 if(reconAge==null||reconAge>10)errors.push(`WWV reconciliation is stale or unavailable: ${reconAge==null?'unknown':`${reconAge.toFixed(1)}m`}`)
 if(!blissProcess?.running)errors.push('Bliss server pidfile does not identify a running server.mjs process')
 if((blissProcess?.secretLikeEnvKeys||[]).length)errors.push(`Bliss server environment contains credential/broker-like keys: ${blissProcess.secretLikeEnvKeys.join(', ')}`)
 const mutationSurfaces=inventory?.mutationSurfaces||[]
 const unsafe=mutationSurfaces.filter(surface=>!['prohibited','prohibited-until-promoted'].includes(surface?.blissAccess))
 if(unsafe.length)errors.push(`inventory has write-capable Bliss mutation surfaces: ${unsafe.map(surface=>surface.id||surface.name||'unnamed').join(', ')}`)
 const authorities=(inventory?.owners||[]).filter(owner=>owner.current&&owner.brokerMutationAuthority)
 if(authorities.length!==1||authorities[0]?.id!=='wwv-live-runtime')errors.push('inventory does not declare exactly one current WWV broker mutation authority')
 return {errors,warnings,checks:{deskDate,deskContentAgeMinutes,deskMtimeAgeMinutes,stateCoreDeskDate:deskState?.desk?.date||null,stateCoreDeskSource:deskState?.desk?.source||null,reconciliationPassed:reconciliation?.passed===true,reconciliationAgeMinutes:reconAge,blissPid:blissProcess?.pid||null,secretLikeEnvKeys:blissProcess?.secretLikeEnvKeys||[],mutationSurfaceCount:mutationSurfaces.length}}
}

if(import.meta.url===`file://${process.argv[1]}`){
 const deskPath=resolve(optionValue('--desk-latest',join(root,'runtime','sas-desk-output','intelligence','latest.md')))
 const reconciliationPath=resolve(optionValue('--reconciliation',join(root,'runtime','wwv-unification-reconciliation.json')))
 const inventoryPath=resolve(optionValue('--inventory',join(root,'unification','inventory.v0.json')))
 const outPath=resolve(optionValue('--out',join(root,'runtime','unification-parallel-soak.json')))
 const baseUrl=optionValue('--base-url','http://127.0.0.1:4317')
 const report={format:'bliss-unification-parallel-soak/v0',verifiedAt:new Date().toISOString(),meaning:'observation-only unified-stack soak evidence; no broker mutation authority',passed:false,errors:[],warnings:[],checks:{}}
 try{
  const deskText=existsSync(deskPath)?readFileSync(deskPath,'utf8'):''
  const stat=existsSync(deskPath)?statSync(deskPath):null
  const deskMtimeAgeMinutes=stat?(Date.now()-stat.mtimeMs)/60000:null
  const [stateResult]=await Promise.all([fetchJson(`${baseUrl}/state-core`,{'X-Meridian':'desk'})])
  if(!stateResult.ok)report.errors.push(`Bliss state-core unavailable: HTTP ${stateResult.status}`)
  const evaluation=evaluateParallelSoak({
   deskState:stateResult.body,
   deskText,
   deskPath,
   deskMtimeAgeMinutes,
   reconciliation:readJson(reconciliationPath),
   blissProcess:processInfo(optionValue('--bliss-pidfile','/tmp/bliss_server.pid')),
   inventory:readJson(inventoryPath)
  })
  report.errors.push(...evaluation.errors)
  report.warnings.push(...evaluation.warnings)
  report.checks=evaluation.checks
 }catch(error){report.errors.push(error.message)}
 report.passed=report.errors.length===0
 atomicWrite(outPath,report)
 if(!report.passed){
  console.error(`unification parallel soak failed: ${report.errors.join('; ')}`)
  process.exit(1)
 }
 console.log(`unification parallel soak ok: deskAge=${report.checks.deskContentAgeMinutes?.toFixed(1)}m reconciliationAge=${report.checks.reconciliationAgeMinutes?.toFixed(1)}m`)
}
