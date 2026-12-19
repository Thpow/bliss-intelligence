#!/usr/bin/env node
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('..',import.meta.url))

export function expandCompactGeo(desk){
 if(desk?.eventEncoding!=='wwv-geo-compact-v1')return {...desk,events:desk?.events||[]}
 const value=(field,index)=>desk.dicts?.[field]?.[index]||null
 const expanded={...desk,events:(desk.events||[]).map((row,index)=>({
  id:`geo-${index+1}`,
  coords:[row[0],row[1]],
  kind:value('kind',row[2]),
  title:value('title',row[3]),
  city:value('city',row[4])||value('title',row[3]),
  theme:value('theme',row[5])||value('kind',row[2]),
  source:value('source',row[6]),
  severity:row[7],
  ticker:value('ticker',row[8]),
  date:value('date',row[9])
 }))}
 delete expanded.dicts
 delete expanded.eventEncoding
 return expanded
}

function staticBoundaryEvidence(){
 const service=readFileSync(resolve(root,'wwv-service.mjs'),'utf8')
 const app=readFileSync(resolve(root,'app.js'),'utf8')
 const earthgl=readFileSync(resolve(root,'globe/earthgl.js'),'utf8')
 const server=readFileSync(resolve(root,'server.mjs'),'utf8')
 return {
  consumesSignedServiceBoundary:service.includes("fetchWwvService('/api/service/market-intelligence'")&&service.includes('/api/service/entities'),
  fallsBackToPublicApi:service.includes('/api/ai/market-intelligence'),
  webglGlobeImplemented:earthgl.includes('createShader')&&earthgl.includes('paintEarthGl')&&app.includes('paintEarthGl'),
  clickEvidenceImplemented:app.includes('onOpen:openAtlasEntity')&&app.includes("api('atlas-entity/evidence'"),
  noVendoredIngestImports:!app.includes('wwv-ingest')&&!earthgl.includes('wwv-ingest')&&!service.includes('wwv-ingest'),
  replicatedSignedServiceFallbackImplemented:server.includes('function replicatedWwvDesk()')&&server.includes("dashboardEvidenceFile('geo-entity-index.json')")&&server.includes('wwv:replicated-service-entity-index')&&server.includes('replicationProvenance'),
 }
}

async function requestJson(baseUrl,path,{method='GET',body}={}){
 const response=await fetch(`${baseUrl.replace(/\/$/,'')}${path}`,{
  method,
  signal:AbortSignal.timeout(15000),
  headers:{
   accept:'application/json',
   'content-type':'application/json',
   'x-meridian':'desk',
   origin:'http://127.0.0.1:4317',
  },
  body:body===undefined?undefined:JSON.stringify(body),
 })
 const text=await response.text()
 let payload=null
 try{payload=JSON.parse(text)}catch{}
 if(!response.ok)throw Error(`${method} ${path} failed with HTTP ${response.status}: ${text.slice(0,180)}`)
 return payload
}

function chooseProbeEntity(events){
 const scored=events.filter(entity=>entity?.title&&entity?.source&&Array.isArray(entity?.coords)&&entity.coords.every(Number.isFinite))
 const dynamic=scored.find(entity=>entity.source&&!entity.source.startsWith('arcgis.')&&!entity.source.includes('naturalearth'))
 return dynamic||scored[0]||null
}

export async function collectAtlasAcceptance({baseUrl='http://127.0.0.1:4317',minRendered=10000}={}){
 const geoPayload=await requestJson(baseUrl,'/geo-state')
 const desk=expandCompactGeo(geoPayload?.desk||{})
 const events=desk.events||[]
 const stats=desk.entityStats||{}
 const entity=chooseProbeEntity(events)
 if(!entity)throw Error('No located geo entity with title, source and finite coordinates was available')
 const evidence=await requestJson(baseUrl,'/atlas-entity/evidence',{method:'POST',body:{entity:{
  title:entity.title,
  source:entity.source,
  city:entity.city,
  theme:entity.theme,
  ticker:entity.ticker,
  severity:entity.severity,
  observedAt:entity.date,
  lat:entity.coords[1],
  lon:entity.coords[0],
 }}})
 const query=[entity.ticker,entity.theme,entity.city,entity.title,entity.source].filter(Boolean).join(' ').slice(0,300)
 const recall=await requestJson(baseUrl,'/corpus-recall',{method:'POST',body:{query,budgetTokens:1000}})
 const exactId=evidence?.entry?.id
 const exactInRecall=(recall?.excerpts||[]).some(item=>item.id===exactId)
 const staticEvidence=staticBoundaryEvidence()
 const checks={
  renderedAtLeastTenThousand:events.length>=minRendered,
  storedCoversRendered:Number(stats.storedEntities||0)>=events.length,
  multipleLayersPresent:Number(stats.layerCount||0)>=10,
  signedSamplePresent:Number(stats.signedSampleEntities||0)>0,
  clickEvidenceSealed:Boolean(exactId&&evidence?.ref&&evidence?.entry?.sourceRefs?.includes(evidence.ref)),
  exactEvidenceQueryable:exactInRecall,
  consumesWwvApiBoundary:staticEvidence.consumesSignedServiceBoundary,
  webglGlobeImplemented:staticEvidence.webglGlobeImplemented,
  clickInteractionImplemented:staticEvidence.clickEvidenceImplemented,
  noVendoredIngestImports:staticEvidence.noVendoredIngestImports,
  replicatedSignedServiceFallbackImplemented:staticEvidence.replicatedSignedServiceFallbackImplemented,
 }
 return {
  schema:'bliss.m4-2-atlas-acceptance/v1',
  generatedAt:new Date().toISOString(),
  baseUrl,
  pass:Object.values(checks).every(Boolean),
  checks,
  scale:{
   renderedEvents:events.length,
   storedEntities:Number(stats.storedEntities||0),
   signedSampleEntities:Number(stats.signedSampleEntities||0),
   layerCount:Number(stats.layerCount||0),
   truncated:stats.truncated===true,
   minimumRenderedRequired:minRendered,
  },
  probeEntity:{
   title:entity.title,
   source:entity.source,
   theme:entity.theme,
   city:entity.city,
   coords:entity.coords,
   severity:entity.severity,
   observedAt:entity.date,
  },
  evidence:{
   ref:evidence?.ref||null,
   entryId:exactId||null,
   existing:evidence?.existing===true,
   recallExcerpts:(recall?.excerpts||[]).length,
   exactInRecall,
  },
  boundary:{
   ...staticEvidence,
   note:'This proves API consumption and no vendored ingest import path in the Bliss implementation; it is not a legal ELv2 license decision.',
  },
  limitations:[
   'Interactive framerate still requires representative mid-laptop hardware measurement; this artifact proves scale and evidence interaction on the probed host only.',
   'The click path is exercised through the same API used by the canvas click handler; visual browser click proof remains part of visual verification.',
  ],
 }
}

export function writeAtlasAcceptance(evidence,out='runtime/m4-2-atlas-acceptance.json'){
 const outputPath=resolve(root,out)
 mkdirSync(dirname(outputPath),{recursive:true})
 writeFileSync(outputPath,`${JSON.stringify(evidence,null,2)}\n`)
 return outputPath
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const arg=name=>{
  const index=process.argv.indexOf(name)
  return index>=0?process.argv[index+1]:undefined
 }
 try{
  const evidence=await collectAtlasAcceptance({baseUrl:arg('--url')||undefined,minRendered:Number(arg('--min-events'))||10000})
  const outputPath=writeAtlasAcceptance(evidence,arg('--out'))
  console.log(`${evidence.pass?'PASS':'FAIL'}: Atlas acceptance evidence written to ${outputPath}`)
  process.exitCode=evidence.pass?0:1
 }catch(error){
  console.error(error instanceof Error?error.message:String(error))
  process.exitCode=1
 }
}
