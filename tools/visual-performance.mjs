#!/usr/bin/env node
import {spawn} from 'node:child_process'
import {existsSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const DAY=86400000

export function nebulaBenchmarkReport({pointCount=5000,dayCount=30,now=Date.now()}={}){
 const start=Math.floor(now/DAY)*DAY-(dayCount-1)*DAY
 const span=dayCount*DAY
 const points=Array.from({length:pointCount},(_,index)=>{
  const at=start+Math.floor((index+0.35)*span/pointCount)
  const side=index%3===1?'no':'yes'
  const price=0.31+(index%43)/100
  const count=1+(index%7)
  return {id:`bench-fill-${index}`,ticker:`KXBTC15M-${index%24}`,side,at,price,count,fee:0.01,notionalUsd:Math.round(price*count*100)/100,index}
 })
 const days=Array.from({length:dayCount},(_,index)=>{
  const dayStart=start+index*DAY
  const dayPoints=points.filter(point=>point.at>=dayStart&&point.at<dayStart+DAY)
  return {day:new Date(dayStart).toISOString().slice(0,10),pointCount:dayPoints.length,pnlUsd:Math.round((index%5-2)*12.34*100)/100}
 })
 return {
  generatedAt:new Date(now).toISOString(),
  points,
  researchPoints:[],
  days,
  summary:{
   pointCount:points.length,
   researchCount:0,
   researchRenderedCount:0,
   positiveResearchEdgeCount:0,
   dayCount:days.length,
   grossNotionalUsd:Math.round(points.reduce((sum,point)=>sum+point.notionalUsd,0)*100)/100,
   realizedPnlUsd:Math.round(days.reduce((sum,day)=>sum+day.pnlUsd,0)*100)/100,
  }
 }
}

function chromeCandidates(){
 if(process.env.CHROME_BIN)return [process.env.CHROME_BIN]
 if(process.platform==='win32'){
  const roots=[process.env.PROGRAMFILES,process.env['PROGRAMFILES(X86)'],process.env.LOCALAPPDATA].filter(Boolean)
  return roots.flatMap(root=>[
   join(root,'Google/Chrome/Application/chrome.exe'),
   join(root,'Chromium/Application/chrome.exe'),
   join(root,'Microsoft/Edge/Application/msedge.exe'),
  ])
 }
 if(process.platform==='darwin')return ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Chromium.app/Contents/MacOS/Chromium']
 return ['google-chrome','chromium','chromium-browser']
}

function chromePath(){
 for(const candidate of chromeCandidates()){
  if(candidate.includes('/')||candidate.includes('\\')){
   if(existsSync(candidate))return candidate
  }else return candidate
 }
 throw Error('Chrome/Chromium/Edge not found; set CHROME_BIN')
}

function wait(ms){return new Promise(resolve=>setTimeout(resolve,ms))}

async function launchChrome({headed=false}){
 const chrome=chromePath()
 const profile=mkdtempSync(join(tmpdir(),'bliss-performance-chrome-'))
 const args=[
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-background-networking',
  '--remote-debugging-port=0',
  '--window-size=1440,1000',
 ]
 if(!headed)args.unshift('--headless=new')
 const child=spawn(chrome,args,{stdio:['ignore','pipe','pipe']})
 let output=''
 const wsUrl=await new Promise((resolvePromise,reject)=>{
  const timer=setTimeout(()=>reject(Error(`Chrome DevTools endpoint did not appear: ${output.slice(-800)}`)),15000)
  const inspect=data=>{
   output+=String(data)
   const match=output.match(/DevTools listening on (ws:\/\/\S+)/)
   if(match){
    clearTimeout(timer)
    resolvePromise(match[1])
   }
  }
  child.stdout.on('data',inspect)
  child.stderr.on('data',inspect)
  child.once('error',reject)
  child.once('exit',code=>reject(Error(`Chrome exited before DevTools endpoint: ${code}; ${output.slice(-800)}`)))
 })
 return {child,profile,wsUrl,chrome}
}

class Cdp{
 static async connect(url){
  const ws=new WebSocket(url)
  await new Promise((resolvePromise,reject)=>{
   ws.addEventListener('open',resolvePromise,{once:true})
   ws.addEventListener('error',reject,{once:true})
  })
  return new Cdp(ws)
 }
 constructor(ws){
  this.ws=ws
  this.nextId=0
  this.pending=new Map()
  ws.addEventListener('message',event=>{
   const message=JSON.parse(String(event.data))
   if(!message.id)return
   const pending=this.pending.get(message.id)
   if(!pending)return
   this.pending.delete(message.id)
   if(message.error)pending.reject(Error(`${message.error.message||'CDP error'} ${message.error.data||''}`))
   else pending.resolve(message.result||{})
  })
 }
 send(method,params={},sessionId){
  const id=++this.nextId
  const message={id,method,params}
  if(sessionId)message.sessionId=sessionId
  this.ws.send(JSON.stringify(message))
  return new Promise((resolvePromise,reject)=>this.pending.set(id,{resolve:resolvePromise,reject}))
 }
 close(){this.ws.close()}
}

async function evaluate(cdp,sessionId,expression,{awaitPromise=false,timeout=15000}={}){
 const result=await cdp.send('Runtime.evaluate',{expression,awaitPromise,returnByValue:true,userGesture:true},sessionId)
 if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text||'browser evaluation failed')
 return result.result?.value
}

async function waitFor(cdp,sessionId,expression,description,timeout=15000){
 const started=Date.now()
 while(Date.now()-started<timeout){
  if(await evaluate(cdp,sessionId,expression).catch(()=>false))return
  await wait(150)
 }
 throw Error(`timed out waiting for ${description}`)
}

function frameMeasurementExpression({durationMs,canvasSelector,drag=false}){
 return `new Promise(resolve=>{
  const canvas=document.querySelector(${JSON.stringify(canvasSelector)})
  const frames=[]
  let last=performance.now()
  const started=last
  let moves=0
  const rect=canvas?.getBoundingClientRect()
  if(${JSON.stringify(drag)}&&canvas)canvas.dispatchEvent(new PointerEvent('pointerdown',{clientX:rect.left+rect.width*.5,clientY:rect.top+rect.height*.5,bubbles:true,pointerType:'mouse',pointerId:7,isPrimary:true,buttons:1}))
  const mover=canvas?setInterval(()=>{
   moves++
   const rect=canvas.getBoundingClientRect()
   const x=rect.left+rect.width*(0.18+0.64*((moves*37)%100)/100)
   const y=rect.top+rect.height*(0.18+0.64*((moves*53)%100)/100)
   canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:x,clientY:y,bubbles:true,pointerType:'mouse',pointerId:7,isPrimary:true,buttons:${JSON.stringify(drag)}?1:0}))
  },16):0
  function finish(now){
   clearInterval(mover)
   if(${JSON.stringify(drag)}&&canvas){
    const rect=canvas.getBoundingClientRect()
    canvas.dispatchEvent(new PointerEvent('pointerup',{clientX:rect.left+rect.width*.5,clientY:rect.top+rect.height*.5,bubbles:true,pointerType:'mouse',pointerId:7,isPrimary:true,buttons:0}))
   }
   resolve({elapsedMs:now-started,frames:frames.slice(1),pointerMoves:moves})
  }
  function tick(now){
   frames.push(now-last)
   last=now
   if(now-started>=${JSON.stringify(durationMs)})finish(now)
   else requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
 })`
}

function summarizeFrames(measurement){
 const frames=measurement.frames.filter(value=>Number.isFinite(value)&&value>0)
 const sorted=[...frames].sort((a,b)=>a-b)
 const pick=quantile=>sorted[Math.min(sorted.length-1,Math.floor(sorted.length*quantile))]||null
 const total=frames.reduce((sum,value)=>sum+value,0)
 return {
  frameCount:frames.length,
  fps:frames.length?Math.round((frames.length/(measurement.elapsedMs/1000))*100)/100:0,
  meanFrameMs:frames.length?Math.round((total/frames.length)*100)/100:null,
  p50FrameMs:pick(.5),
  p95FrameMs:pick(.95),
  worstFrameMs:sorted.at(-1)||null,
  longFramesOver34ms:frames.filter(value=>value>34).length,
  pointerMoves:measurement.pointerMoves,
  elapsedMs:Math.round(measurement.elapsedMs),
 }
}

export async function measureNebulaPerformance({url='http://127.0.0.1:4317',outDir='runtime/visual-performance',headed=false,reducedMotion=false,cpuThrottle=1,durationMs=3000,pointCount=5000}={}){
 mkdirSync(outDir,{recursive:true})
 const browser=await launchChrome({headed})
 let cdp
 try{
  cdp=await Cdp.connect(browser.wsUrl)
  const {targetId}=await cdp.send('Target.createTarget',{url:'about:blank'})
  const {sessionId}=await cdp.send('Target.attachToTarget',{targetId,flatten:true})
  await cdp.send('Runtime.enable',{},sessionId)
  await cdp.send('Page.enable',{},sessionId)
  if(reducedMotion)await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]},sessionId)
  if(cpuThrottle>1)await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpuThrottle},sessionId)
  const targetUrl=`${url}/?bench=1#nebula`
  await cdp.send('Page.navigate',{url:targetUrl},sessionId)
  await waitFor(cdp,sessionId,'!!window.__nebulaBench&&!!document.querySelector("#nebulatorus")','Nebula benchmark canvas')
  const report=nebulaBenchmarkReport({pointCount})
  const injected=await evaluate(cdp,sessionId,`(()=>{const started=performance.now();window.__nebulaBench.set(${JSON.stringify(report)});return {synchronousRenderMs:performance.now()-started}})()`)
  await wait(350)
  const measurement=await evaluate(cdp,sessionId,frameMeasurementExpression({durationMs,canvasSelector:'#nebulatorus'}),{awaitPromise:true,timeout:durationMs+10000})
  const summary=summarizeFrames(measurement)
  const motionEvidence=await evaluate(cdp,sessionId,`(()=>({mediaMatches:matchMedia('(prefers-reduced-motion: reduce)').matches,phaseAnimation:getComputedStyle(document.querySelector('.nebulaphase')).animationName,sweepAnimation:getComputedStyle(document.querySelector('.nebulasweep')).animationName}))()`)
  const shot=await cdp.send('Page.captureScreenshot',{format:'png'},sessionId)
  writeFileSync(join(outDir,'nebula.png'),Buffer.from(shot.data,'base64'))
  const chromeVersion=await evaluate(cdp,sessionId,'navigator.userAgent')
  const result={
   generatedAt:new Date().toISOString(),
   view:'nebula',
   acceptance:'60 fps on representative mid-laptop hardware with 5k points; prefers-reduced-motion respected',
   url:targetUrl,
   headed,
   reducedMotion,
   cpuThrottle,
   reducedMotionEvidence:{...motionEvidence,animationsDisabled:motionEvidence?.mediaMatches===true&&motionEvidence?.phaseAnimation==='none'&&motionEvidence?.sweepAnimation==='none'},
   chromeVersion,
   hardwareEvidenceScope:headed?'headed-browser-host':'headless-browser-process-not-representative-hardware',
   points:pointCount,
   synchronousRenderMs:Math.round((injected?.synchronousRenderMs||0)*100)/100,
   ...summary,
   pass60fps:summary.fps>=60,
   meets60hzDisplayTarget:summary.fps>=58,
  }
  writeFileSync(join(outDir,'report.json'),JSON.stringify(result,null,2))
  await cdp.send('Target.closeTarget',{targetId}).catch(()=>{})
  return result
 }finally{
  cdp?.close()
  browser.child.kill()
  await wait(350)
  try{rmSync(browser.profile,{recursive:true,force:true,maxRetries:4,retryDelay:250})}catch{}
 }
}

export async function measureEarthPerformance({url='http://127.0.0.1:4317',outDir='runtime/visual-performance',headed=false,cpuThrottle=1,durationMs=3000}={}){
 mkdirSync(outDir,{recursive:true})
 const browser=await launchChrome({headed})
 let cdp
 try{
  cdp=await Cdp.connect(browser.wsUrl)
  const {targetId}=await cdp.send('Target.createTarget',{url:'about:blank'})
  const {sessionId}=await cdp.send('Target.attachToTarget',{targetId,flatten:true})
  await cdp.send('Runtime.enable',{},sessionId)
  await cdp.send('Page.enable',{},sessionId)
  if(cpuThrottle>1)await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpuThrottle},sessionId)
  const targetUrl=`${url}/#earth`
  await cdp.send('Page.navigate',{url:targetUrl},sessionId)
  await waitFor(cdp,sessionId,'document.querySelector("#earthhud")?.textContent.includes("SIGNED")','Living Earth signed-entity globe')
  await wait(350)
  const borderFeatures=await evaluate(cdp,sessionId,`fetch('/atlas',{headers:{'X-Meridian':'desk'}}).then(response=>response.json()).then(rows=>Array.isArray(rows)?rows.length:0).catch(()=>0)`,{awaitPromise:true})
  if(!borderFeatures)throw Error('Living Earth performance evidence requires non-empty atlas borders; host-run servers must set SAS_BORDERS to the valid borders.geojson path')
  const before=await evaluate(cdp,sessionId,`(()=>({hud:document.querySelector('#earthhud')?.textContent||'',rendered:document.querySelector('.earthmetrics small:nth-of-type(2) b')?.textContent||'',webgl:(document.querySelector('#earthhud')?.textContent||'').includes('WEBGL')}))()`)
  const measurement=await evaluate(cdp,sessionId,frameMeasurementExpression({durationMs,canvasSelector:'#earthglobe',drag:true}),{awaitPromise:true,timeout:durationMs+10000})
  const summary=summarizeFrames(measurement)
  const shot=await cdp.send('Page.captureScreenshot',{format:'png'},sessionId)
  writeFileSync(join(outDir,'earth.png'),Buffer.from(shot.data,'base64'))
  const chromeVersion=await evaluate(cdp,sessionId,'navigator.userAgent')
  const entityCount=Number(String(before?.rendered||'').replace(/[^0-9]/g,''))||null
  const result={
   generatedAt:new Date().toISOString(),
   view:'earth',
   acceptance:'Globe renders ≥10k entities at interactive framerate; clicking an entity opens its corpus entries',
   url:targetUrl,
   headed,
   cpuThrottle,
   chromeVersion,
   hardwareEvidenceScope:headed?'headed-browser-host':'headless-browser-process-not-representative-hardware',
   renderer:before?.webgl?'webgl':'canvas-2d-fallback',
   signedEntities:entityCount,
   borderFeatures,
   interaction:'pointer-drag rotation',
   ...summary,
   meets60hzDisplayTarget:summary.fps>=58,
   pass10kInteractive:entityCount>=10000&&summary.fps>=58&&summary.longFramesOver34ms===0,
  }
  writeFileSync(join(outDir,'earth-report.json'),JSON.stringify(result,null,2))
  await cdp.send('Target.closeTarget',{targetId}).catch(()=>{})
  return result
 }finally{
  cdp?.close()
  browser.child.kill()
  await wait(350)
  try{rmSync(browser.profile,{recursive:true,force:true,maxRetries:4,retryDelay:250})}catch{}
 }
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const arg=name=>{const prefix=`--${name}=`;const hit=process.argv.find(item=>item.startsWith(prefix));return hit?hit.slice(prefix.length):null}
 const view=arg('view')||'nebula'
 const shared={
  url:arg('url')||'http://127.0.0.1:4317',
  outDir:arg('out')||'runtime/visual-performance',
  headed:process.argv.includes('--headed'),
  cpuThrottle:Number(arg('cpu-throttle'))||1,
  durationMs:Number(arg('duration-ms'))||3000,
 }
 const result=view==='earth'?await measureEarthPerformance(shared):await measureNebulaPerformance({
  ...shared,
  reducedMotion:process.argv.includes('--reduced-motion'),
  pointCount:Number(arg('points'))||5000,
 })
 console.log(JSON.stringify(result,null,2))
 process.exit(result.frameCount?0:1)
}
