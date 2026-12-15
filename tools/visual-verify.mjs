#!/usr/bin/env node
import {spawn,spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {closeSync,cpSync,existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,statSync,symlinkSync,writeFileSync} from 'node:fs'
import {basename,dirname,join,relative,resolve,sep} from 'node:path'
import {tmpdir} from 'node:os'

export const visualViews=[
 {id:'overview',hash:'',title:'Command desk',need:['Operating loop','END-TO-END PURPOSE','Agent activity','QUOTA']},
 {id:'atlas',hash:'atlas',title:'Catalyst atlas',need:['Catalyst atlas','Located events','Desk theories','Quotes']},
 {id:'earth',hash:'earth',title:'Living earth',need:['Living earth','ORTHOGRAPHIC','Highest-severity entities']},
 {id:'mind',hash:'mind',title:'Mind corpus',need:['Mind corpus','Second mind','RANKED RECALL']},
 {id:'mindstream',hash:'mindstream',title:'Mindstream',mobile:true,need:['Mindstream','RADIAL LIVE EVENTS','IN-FLIGHT']},
 {id:'nebula',hash:'nebula',title:'Nebula',need:['Nebula execution field','PC4','torus']},
 {id:'engines',hash:'engines',title:'Profit engines',need:['Profit-center engines','HEALTH','GATE']},
 {id:'brain',hash:'brain',title:'Living mind corpus',need:['Growing brain','SEALED CORPUS','CLICK-TO-READ']},
 {id:'workspace',hash:'workspace',title:'Obsidian workspace',need:['Obsidian workspace','Agent chat','BRAIN + NOTE']},
 {id:'strata',hash:'strata',title:'Strata journal',need:['Strata journal','ORBITAL TRADE MEMORY','Coach panel']},
 {id:'pipeline',hash:'pipeline',title:'Pipeline stations',need:['Pipeline stations','LISTENER','EXIT']},
 {id:'budget',hash:'budget',title:'Budget gates',need:['Budget gates','TRADE CAP',"Couldn't afford"]},
 {id:'pnl',hash:'pnl',title:'Center P&L',need:['REVENUE - COST','GLOBAL PAPER','GLOBAL LIVE']},
 {id:'approvals',hash:'approvals',title:'Approval inbox',need:['Approval inbox','PENDING','Request approval']},
 {id:'outlets',hash:'outlets',title:'Revenue outlets',need:['Revenue outlets','PAPER EXPERIMENTS ONLY','Gate']},
 {id:'agents',hash:'agents',title:'Agent fleet',need:['Agent activity','3 slots','runs']},
 {id:'markets',hash:'markets',title:'Market lab',need:['Simulated fills','Geo Intelligence','BACKTEST']},
 {id:'memory',hash:'memory',title:'Memory vault',need:['FILE EXPLORER','LOCAL GRAPH','Backlinks']}
]


export function expandedVisualViews(views=visualViews){
 return views.flatMap(view=>{
  const desktop={...view,viewport:{width:1440,height:1000},mobile:false}
  if(!view.mobile)return [desktop]
  return [desktop,{...view,id:`${view.id}-mobile`,viewport:{width:390,height:844},mobile:true}]
 })
}

function chromePath(){
 for(const candidate of [process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean)){
  const probe=spawnSync(candidate,['--version'],{encoding:'utf8'})
  if(!probe.error&&probe.status===0)return candidate
 }
 throw Error('Chrome/Chromium not found; set CHROME_BIN')
}


export function copyVerificationWorkspace(cwd,outDir){
 const sourceRoot=resolve(cwd),parent=dirname(sourceRoot),name=basename(sourceRoot)
 let workspace,sandbox=null
 try{
  workspace=mkdtempSync(join(parent,`${name}.visual-`))
 }catch{
  sandbox=mkdtempSync(join(tmpdir(),'bliss-visual-context-'))
  workspace=join(sandbox,name)
 }
 const excludedOutput=resolve(cwd,outDir)
 try{
  cpSync(cwd,workspace,{recursive:true,filter:source=>{
   const rel=relative(cwd,source)
   if(!rel)return true
   const root=rel.split(sep)[0]
   if(root==='.git')return false
   const sourcePath=resolve(source)
   if(sourcePath===excludedOutput||sourcePath.startsWith(`${excludedOutput}${sep}`))return false
   return true
  }})
  if(sandbox)for(const entry of readdirSync(parent,{withFileTypes:true})){
   if(entry.name===name||!entry.isDirectory())continue
   try{symlinkSync(join(parent,entry.name),join(sandbox,entry.name),process.platform==='win32'?'junction':'dir')}catch{}
  }
  return {workspace,cleanupRoot:sandbox||workspace}
 }catch(error){
  rmSync(sandbox||workspace,{recursive:true,force:true})
  throw error
 }
}

function wait(ms){return new Promise(resolve=>setTimeout(resolve,ms))}

async function waitForServer(port,child){
 for(let index=0;index<80;index++){
  if(child.exitCode!==null)throw Error(`visual verification server exited with ${child.exitCode}`)
  try{
   const response=await fetch(`http://127.0.0.1:${port}/state`,{headers:{'X-Meridian':'desk'}})
   if(response.ok)return
  }catch{}
  await wait(150)
 }
 throw Error('visual verification server did not become ready')
}

function runChrome(chrome,args,timeout=20000){
 const result=spawnSync(chrome,args,{encoding:'utf8',timeout,maxBuffer:32*1024*1024})
 if(result.error)throw result.error
 return result
}

function htmlReport(report){
 const rows=report.views.map(view=>`<tr class="${view.pass?'pass':'fail'}"><td><a href="${view.screenshot}">${view.id}</a></td><td>${view.title}</td><td>${view.durationMs}ms max · ${view.wallDurationMs}ms wall</td><td>${view.screenshotBytes}</td><td>${view.missing.length?`missing: ${view.missing.join(', ')}`:'complete'}</td></tr>`).join('\n')
 return `<!doctype html><meta charset="utf-8"><title>Bliss visual verification</title><style>body{background:#091114;color:#dceeee;font:14px system-ui;margin:32px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #294047;padding:8px;text-align:left}.pass td:first-child{color:#65e6ad}.fail td:first-child{color:#ff7189}a{color:#7fcfff}img{max-width:220px;display:block;margin-top:6px}</style><h1>Bliss visual verification</h1><p>${report.passed}/${report.total} views passed · generated ${escapeHtml(report.generatedAt)} · server port ${report.port}</p><table><tr><th>View</th><th>Title</th><th>Wall time</th><th>Screenshot bytes</th><th>Evidence</th></tr>${rows}</table><h2>Screenshots</h2>${report.views.map(view=>`<h3>${view.id}</h3><img src="${view.screenshot}" alt="${view.id} screenshot">`).join('\n')}`
}
function escapeHtml(text){return String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}

export async function verifyVisualCockpits({port=4391,outDir='runtime/visual-verification',timeoutMs=5000,cwd=process.cwd(),keepProfile=false,baseUrl=null}={}){
 mkdirSync(outDir,{recursive:true})
 const profile=mkdtempSync(join(tmpdir(),'bliss-visual-chrome-'))
 const serverLog=join(outDir,'server.log')
 const serverErr=join(outDir,'server.err.log')
 const {openSync}=await import('node:fs')
 const chrome=chromePath()
 let workspace=null,cleanupRoot=null,child=null
 if(!baseUrl){
  const copied=copyVerificationWorkspace(cwd,outDir)
  workspace=copied.workspace
  cleanupRoot=copied.cleanupRoot
  const outFd=openSync(serverLog,'w')
  const errFd=openSync(serverErr,'w')
  child=spawn(process.execPath,['server.mjs'],{cwd:workspace,env:{...process.env,PORT:String(port)},stdio:['ignore',outFd,errFd],detached:false})
  closeSync(outFd)
  closeSync(errFd)
 }
 let cleaned=false
 const cleanup=()=>{
  if(cleaned)return
  cleaned=true
  child?.kill('SIGTERM')
  if(cleanupRoot)rmSync(cleanupRoot,{recursive:true,force:true})
  if(!keepProfile)rmSync(profile,{recursive:true,force:true})
 }
 const interrupt=()=>{cleanup();process.exit(130)}
 process.once('SIGINT',interrupt)
 try{
  if(child)await waitForServer(port,child)
  const views=[]
  for(const view of expandedVisualViews(visualViews)){
   const url=`${baseUrl||`http://127.0.0.1:${port}`}/${view.hash?`#${view.hash}`:''}`
   const screenshot=join(outDir,`${view.id}.png`)
   const started=performance.now()
   const viewport=view.viewport||{width:1440,height:1000}
   const shotStarted=performance.now()
   const shot=runChrome(chrome,['--headless=new','--disable-gpu','--no-sandbox',`--user-data-dir=${profile}`,`--window-size=${viewport.width},${viewport.height}`,'--virtual-time-budget=2500',`--screenshot=${screenshot}`,url],Math.max(12000,timeoutMs+12000))
   const screenshotDurationMs=Math.round(performance.now()-shotStarted)
   const domStarted=performance.now()
   const dom=runChrome(chrome,['--headless=new','--disable-gpu','--no-sandbox',`--user-data-dir=${profile}`,`--window-size=${viewport.width},${viewport.height}`,'--virtual-time-budget=2500','--dump-dom',url],Math.max(12000,timeoutMs+12000))
   const domDurationMs=Math.round(performance.now()-domStarted)
   const wallDurationMs=Math.round(performance.now()-started)
   const durationMs=Math.max(screenshotDurationMs,domDurationMs)
   const text=dom.stdout||''
   const htmlEscaped=needle=>needle.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
   const missing=[view.title,...view.need].filter(needle=>!text.includes(htmlEscaped(needle)))
   const screenshotBytes=existsSync(screenshot)?statSync(screenshot).size:0
   const pass=shot.status===0&&dom.status===0&&screenshotBytes>(view.mobile?10000:20000)&&!missing.length&&durationMs<=timeoutMs
   views.push({...view,url,durationMs,screenshotDurationMs,domDurationMs,wallDurationMs,screenshotBytes,domBytes:text.length,missing,pass,screenshot:`${view.id}.png`})
   writeFileSync(join(outDir,`${view.id}.dom.html`),text)
  }
  const passed=views.filter(view=>view.pass).length
  const report={generatedAt:new Date().toISOString(),port,timeoutMs,passed,total:views.length,views}
  writeFileSync(join(outDir,'report.json'),JSON.stringify(report,null,2))
  writeFileSync(join(outDir,'index.html'),htmlReport(report))
  return report
 }finally{
  process.removeListener('SIGINT',interrupt)
  cleanup()
 }
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const arg=name=>{const prefix=`--${name}=`;const hit=process.argv.find(item=>item.startsWith(prefix));return hit?hit.slice(prefix.length):null}
 const report=await verifyVisualCockpits({port:Number(arg('port'))||4391,outDir:arg('out')||'runtime/visual-verification',timeoutMs:Number(arg('timeout-ms'))||5000,baseUrl:arg('url')})
 console.log(`visual verification: ${report.passed}/${report.total} views passed; report ${arg('out')||'runtime/visual-verification'}/index.html`)
 for(const view of report.views.filter(item=>!item.pass))console.error(`${view.id}: missing=${view.missing.join('|')||'none'} bytes=${view.screenshotBytes} duration=${view.durationMs}ms`)
 process.exit(report.passed===report.total?0:1)
}
