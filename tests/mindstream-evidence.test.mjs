import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {verifyMindstreamEvidence,writeMindstreamEvidenceVerification} from '../tools/mindstream-evidence.mjs'

function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'mindstream-evidence-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 return dir
}
function source(name,overrides={}){
 return {name,flowing:true,freshProduction:true,newestSourceAgeMs:1000,newestPipelineLatencyMs:1000,freshnessModel:'observation snapshot',freshnessWindowMs:120e3,semanticFreshnessRequired:['sas-desk','wwv-ai'].includes(name),newestSemanticNovel:true,newestInputNovel:true,...overrides}
}
function artifact(generatedAt,sources,freshProductionSources=4,freshProductionUnder2Min=true){
 return {generatedAt,ingestPollIntervalMs:90e3,sources,acceptance:{atLeastFourSources:true,latencyUnder2Min:true,freshProductionSources,freshProductionUnder2Min,productionEvidence:{fresh:freshProductionSources,validityCarryover:4-freshProductionSources,unknown:0}}}
}
const now=new Date('2026-12-15T20:00:00Z')
const greenSources=['sas-desk','wwv-ai','kalshi-market','polymarket-market'].map(name=>source(name))

test('current fresh-production evidence verifies as continuously green',t=>{
 const dir=fixture(t)
 const evidenceFile=join(dir,'evidence.json')
 const outFile=join(dir,'verification.json')
 writeFileSync(evidenceFile,JSON.stringify(artifact(now.toISOString(),greenSources)))
 const verification=writeMindstreamEvidenceVerification(evidenceFile,outFile,{now})
 assert.equal(verification.continuousGreen,true)
 assert.equal(verification.status,'green-current')
 assert.equal(verification.evidenceAgeMs,0)
 assert.deepEqual(verification.blockingChecks,[])
 assert.equal(existsSync(outFile),true)
 assert.equal(existsSync(`${outFile}.tmp`),false)
 assert.equal(JSON.parse(readFileSync(outFile,'utf8')).continuousGreen,true)
})

test('stale evidence cannot remain continuously green after the ingest loop stops',()=>{
 const stale=new Date(+now-10*60e3).toISOString()
 const verification=verifyMindstreamEvidence(artifact(stale,greenSources),{now})
 assert.equal(verification.continuousGreen,false)
 assert.equal(verification.status,'not-green-current')
 assert.equal(verification.evidenceAgeMs,600000)
 assert.ok(verification.blockingChecks.includes('evidenceFresh'))
})

test('validity carryover does not block master acceptance while inconsistent fresh-production claims still fail',()=>{
 const carryover=source('sas-desk',{freshProduction:false,newestSourceAgeMs:300000,freshnessModel:'declared signal validity',freshnessWindowMs:2*3600e3})
 const sources=[carryover,...greenSources.slice(1)]
 const honest=artifact(now.toISOString(),sources,3,false)
 const honestVerification=verifyMindstreamEvidence(honest,{now})
 assert.equal(honestVerification.continuousGreen,true)
 assert.equal(honestVerification.stretchFreshProductionUnder2Min,false)
 assert.ok(!honestVerification.blockingChecks.includes('freshProductionUnder2Min'))
 const gamed=artifact(now.toISOString(),sources,4,true)
 const gamedVerification=verifyMindstreamEvidence(gamed,{now})
 assert.equal(gamedVerification.recomputedFreshProductionSources,3)
 assert.equal(gamedVerification.continuousGreen,false)
 assert.ok(gamedVerification.blockingChecks.includes('freshProductionCountConsistent'))
})

test('semantic carryover remains diagnostic without blocking fresh production',()=>{
 const carryover=source('sas-desk',{newestSemanticNovel:false,newestInputNovel:false,semanticProductionState:'semantic-carryover'})
 const verification=verifyMindstreamEvidence(artifact(now.toISOString(),[carryover,...greenSources.slice(1)],4,true),{now})
 assert.equal(verification.recomputedFreshProductionSources,4)
 assert.equal(verification.continuousGreen,true)
 assert.ok(!verification.blockingChecks.includes('freshProductionCountConsistent'))
 assert.ok(!verification.blockingChecks.includes('semanticProductionDisclosed'))
 const undisclosed=source('wwv-ai',{newestSemanticNovel:undefined})
 const missing=verifyMindstreamEvidence(artifact(now.toISOString(),[...greenSources.slice(0,1),undisclosed,...greenSources.slice(2)]),{now})
 assert.ok(missing.blockingChecks.includes('semanticProductionDisclosed'))
})


test('novel input evidence can prove fresh production even when generated output is semantically unchanged',()=>{
 const stableCarryover=source('sas-desk',{newestSemanticNovel:false,newestInputNovel:true,semanticProductionState:'semantic-carryover',inputFingerprintState:'input-novel'})
 const verification=verifyMindstreamEvidence(artifact(now.toISOString(),[stableCarryover,...greenSources.slice(1)],4,true),{now})
 assert.equal(verification.recomputedFreshProductionSources,4)
 assert.equal(verification.continuousGreen,true)
 assert.deepEqual(verification.blockingChecks,[])
})

test('missing evidence is not green and is reported truthfully',t=>{
 const dir=fixture(t)
 const verification=writeMindstreamEvidenceVerification(join(dir,'missing.json'),join(dir,'verification.json'),{now})
 assert.equal(verification.continuousGreen,false)
 assert.equal(verification.evidenceFileExists,false)
 assert.ok(verification.blockingChecks.includes('evidencePresent'))
 assert.ok(verification.blockingChecks.includes('evidenceFresh'))
})

test('acceptance booleans are independently recomputed from flowing source rows',()=>{
 const highLatency=source('lobsters-pulse',{newestPipelineLatencyMs:130e3})
 const gamed=artifact(now.toISOString(),[...greenSources,highLatency],4,true)
 const verification=verifyMindstreamEvidence(gamed,{now})
 assert.equal(verification.recomputedAtLeastFourSources,true)
 assert.equal(verification.recomputedLatencyUnder2Min,false)
 assert.equal(verification.continuousGreen,false)
 assert.ok(verification.blockingChecks.includes('latencyUnder2Min'))
})

test('malformed evidence writes a not-green verification instead of crashing',t=>{
 const dir=fixture(t)
 const evidenceFile=join(dir,'evidence.json')
 const outFile=join(dir,'verification.json')
 writeFileSync(evidenceFile,'{not-json')
 const verification=writeMindstreamEvidenceVerification(evidenceFile,outFile,{now})
 assert.equal(verification.continuousGreen,false)
 assert.equal(verification.evidenceFileExists,true)
 assert.equal(typeof verification.evidenceParseError,'string')
 assert.ok(verification.blockingChecks.includes('evidenceParseable'))
 assert.equal(existsSync(outFile),true)
 assert.equal(JSON.parse(readFileSync(outFile,'utf8')).continuousGreen,false)
})
