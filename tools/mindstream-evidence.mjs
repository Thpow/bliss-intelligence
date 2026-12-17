#!/usr/bin/env node
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {pathToFileURL} from 'node:url'

const numberOrNull=value=>value===null||value===undefined?null:Number.isFinite(Number(value))?Number(value):null
const booleanChecks=checks=>Object.values(checks).every(Boolean)

export function verifyMindstreamEvidence(evidence,{now=new Date()}={}){
 const present=!!evidence&&typeof evidence==='object'
 const configuredPollMs=numberOrNull(evidence?.ingestPollIntervalMs)
 const ingestPollIntervalMs=configuredPollMs&&configuredPollMs>0?configuredPollMs:90e3
 const maxEvidenceAgeMs=2*ingestPollIntervalMs+30e3
 const evidenceGeneratedAt=present&&typeof evidence.generatedAt==='string'?evidence.generatedAt:null
 const evidenceGeneratedMs=evidenceGeneratedAt?+new Date(evidenceGeneratedAt):NaN
 const validTimestamp=Number.isFinite(evidenceGeneratedMs)
 const futureSkewMs=validTimestamp?Math.max(0,evidenceGeneratedMs-+now):null
 const evidenceAgeMs=validTimestamp?Math.max(0,+now-evidenceGeneratedMs):null
 const timestampPlausible=validTimestamp&&futureSkewMs<=30e3
 const sources=present&&Array.isArray(evidence.sources)?evidence.sources:[]
 const flowing=sources.filter(source=>source?.flowing)
 const semanticFreshnessRequired=source=>['sas-desk','wwv-ai'].includes(source?.name)
 const freshProductionRows=flowing.filter(source=>source.newestSourceAgeMs!==null&&source.newestSourceAgeMs!==undefined&&source.newestSourceAgeMs<120e3&&source.newestPipelineLatencyMs!==null&&source.newestPipelineLatencyMs!==undefined&&source.newestPipelineLatencyMs<120e3)
 const productionFreshRows=flowing.filter(source=>source.newestSourceAgeMs!==null&&source.newestSourceAgeMs!==undefined&&source.newestSourceAgeMs<120e3)
 const reportedProductionFresh=numberOrNull(evidence?.acceptance?.productionEvidence?.fresh)
 const reportedFreshProductionSources=numberOrNull(evidence?.acceptance?.freshProductionSources)
 const freshProductionSources=reportedFreshProductionSources===null?freshProductionRows.length:reportedFreshProductionSources
 const recomputedAtLeastFourSources=flowing.length>=4
 const recomputedLatencyUnder2Min=flowing.length>0&&flowing.every(source=>source.newestPipelineLatencyMs!==null&&source.newestPipelineLatencyMs!==undefined&&source.newestPipelineLatencyMs<120e3)
 const checks={
  evidencePresent:present,
  evidenceTimestampPlausible:timestampPlausible,
  evidenceFresh:timestampPlausible&&evidenceAgeMs<=maxEvidenceAgeMs,
  atLeastFourSources:evidence?.acceptance?.atLeastFourSources===true&&recomputedAtLeastFourSources,
  latencyUnder2Min:evidence?.acceptance?.latencyUnder2Min===true&&recomputedLatencyUnder2Min,
  freshProductionCountConsistent:reportedFreshProductionSources!==null&&reportedFreshProductionSources===freshProductionRows.length,
  productionEvidenceCountConsistent:reportedProductionFresh!==null&&reportedProductionFresh===productionFreshRows.length,
  explicitFreshnessModels:flowing.length>0&&flowing.every(source=>source.freshnessModel&&Number.isFinite(Number(source.freshnessWindowMs))),
  semanticProductionDisclosed:flowing.every(source=>!semanticFreshnessRequired(source)||(typeof source.newestSemanticNovel==='boolean'&&typeof source.newestInputNovel==='boolean'))
 }
 const green=booleanChecks(checks)
 return {
  generatedAt:now.toISOString(),
  evidenceGeneratedAt,
  evidenceAgeMs,
  evidenceFutureSkewMs:futureSkewMs,
  ingestPollIntervalMs,
  maxEvidenceAgeMs,
  sourcesFlowing:flowing.length,
  freshProductionSources,
  recomputedAtLeastFourSources,
  recomputedLatencyUnder2Min,
  recomputedFreshProductionSources:freshProductionRows.length,
  recomputedProductionFreshSources:productionFreshRows.length,
  stretchFreshProductionUnder2Min:evidence?.acceptance?.freshProductionUnder2Min===true&&freshProductionSources>=4,
  checks,
  continuousGreen:green,
  status:green?'green-current':'not-green-current',
  blockingChecks:Object.entries(checks).filter(([,passed])=>!passed).map(([name])=>name),
  limitations:[
   'artifact verification proves current machine-evidence freshness and internal consistency, not production host/secrets completion',
   'observation snapshots prove fresh API observation at collection time, not an upstream publisher cadence',
   'producer cadence evidence is a consumer-visible configured schedule or collection interval, not proof that the producer ran or that upstream content is semantically novel',
   'semantic carryover detection is exact content equality for generated sas/wwv intelligence, not a semantic similarity judgment; consumer-observed input fingerprints distinguish novel-input recomputation from unchanged-input carryover as diagnostics; observation snapshots are exempt',
   'first-seen carryover is stable historical latency proof for the newest evidence row; unknown provenance still fails latency acceptance'
  ]
 }
}

export function writeMindstreamEvidenceVerification(evidenceFile='runtime/m2-9-mindstream-evidence.json',outFile='runtime/m2-9-mindstream-verification.json',{now=new Date()}={}){
 const evidenceFileExists=existsSync(evidenceFile)
 let evidence=null,evidenceParseError=null
 if(evidenceFileExists){
  try{evidence=JSON.parse(readFileSync(evidenceFile,'utf8'))}catch(error){evidenceParseError=error.message}
 }
 const verification={...verifyMindstreamEvidence(evidence,{now}),evidenceFile,evidenceFileExists,evidenceParseError}
 if(evidenceParseError){
  verification.checks.evidenceParseable=false
  verification.continuousGreen=false
  verification.status='not-green-current'
  verification.blockingChecks=[...new Set([...verification.blockingChecks,'evidenceParseable'])]
 }
 mkdirSync(dirname(outFile),{recursive:true})
 const temporary=`${outFile}.tmp`
 writeFileSync(temporary,JSON.stringify(verification,null,2)+'\n')
 renameSync(temporary,outFile)
 return verification
}

if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
 const verification=writeMindstreamEvidenceVerification(process.argv[2]||'runtime/m2-9-mindstream-evidence.json',process.argv[3]||'runtime/m2-9-mindstream-verification.json')
 console.log(JSON.stringify({status:verification.status,continuousGreen:verification.continuousGreen,evidenceAgeMs:verification.evidenceAgeMs,sourcesFlowing:verification.sourcesFlowing,freshProductionSources:verification.freshProductionSources,blockingChecks:verification.blockingChecks},null,2))
 if(!verification.continuousGreen)process.exitCode=1
}
