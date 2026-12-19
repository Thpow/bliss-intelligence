#!/usr/bin/env node
import {existsSync,readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs'

function readJson(file){return JSON.parse(readFileSync(file,'utf8'))}
function readJsonl(file){return readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line))}
export function evaluateExecutionIntentControlPlane(dir){
 const errors=[]
 const checks={}
 const required=['intents.jsonl','checkpoint.json','mutation-outcomes.jsonl','evaluations.json','public-key.pem','manifest.json']
 for(const file of required)if(!existsSync(`${dir}/${file}`))errors.push(`missing artifact ${file}`)
 if(errors.length)return {passed:false,errors,checks,verifiedAt:new Date().toISOString()}
 const evaluations=readJson(`${dir}/evaluations.json`)
 const checkpoint=readJson(`${dir}/checkpoint.json`)
 const outcomes=readJsonl(`${dir}/mutation-outcomes.jsonl`)
 const manifest=readJson(`${dir}/manifest.json`)
 checks.intents=evaluations.length
 checks.verifiedNotExecuted=evaluations.filter(row=>row.status==='verified-not-executed').length
 checks.rejected=evaluations.filter(row=>row.status==='rejected').length
 checks.executedRows=evaluations.filter(row=>row.executed===true).length
 checks.parseErrors=manifest.parseErrors??null
 checks.parsedCount=manifest.parsedCount??null
 if(checks.intents!==8)errors.push(`expected 8 fixture intents, found ${checks.intents}`)
 if(checks.verifiedNotExecuted!==2)errors.push(`expected exactly enter-spread and kill-switch valid intents verified-not-executed, found ${checks.verifiedNotExecuted}`)
 if(checks.executedRows!==0)errors.push('fixture execution intent rehearsal executed a command')
 const validIds=new Set(['intent-enter-valid','intent-autonomy-off-valid'])
 for(const row of evaluations){
  if(validIds.has(row.intentId)&&row.status!=='verified-not-executed')errors.push(`${row.intentId} did not verify`)
  if(!validIds.has(row.intentId)&&row.status!=='rejected')errors.push(`${row.intentId} hostile/negative fixture was not rejected`)
 }
 const reasons=evaluations.flatMap(row=>row.reasons||[]).join('\n')
 for(const requiredReason of ['stale ownership generation','wrong ownership fence','duplicate idempotency key','expired intent','invalid signature','command payload hash mismatch'])if(!reasons.includes(requiredReason))errors.push(`missing negative rehearsal evidence: ${requiredReason}`)
 if(checkpoint.singleResultPerIdempotencyKey!==true||checkpoint.duplicateExecutions!==0)errors.push('restart/idempotency checkpoint does not prove single-result semantics')
 const unknown=outcomes.find(row=>row.status==='unknown')
 if(!unknown)errors.push('uncertain mutation outcome fixture missing')
 else{
  checks.unknownOutcomeEvidenceRefs=(unknown.evidenceRefs||[]).length
  if(!(unknown.evidenceRefs||[]).length)errors.push('uncertain mutation outcome lacks evidence refs')
  if(unknown.rollback?.policy!=='no-blind-liquidation')errors.push('uncertain mutation outcome does not enforce no-blind-liquidation')
 }
 if(manifest.fixtureOnly!==true||manifest.noLiveExecution!==true)errors.push('manifest does not explicitly bound rehearsal as fixture-only/no-live-execution')
 if(manifest.parseErrors!==1)errors.push(`expected exactly one torn artifact parse failure quarantined, found ${manifest.parseErrors}`)
 if(manifest.parsedCount!==8)errors.push(`expected eight parseable signed intents before torn line, found ${manifest.parsedCount}`)
 const leaked=readdirSync(dir).filter(file=>/private|secret|token|credential/i.test(file))
 checks.credentialLikeArtifactNames=leaked.length
 if(leaked.length)errors.push(`credential-like artifact filenames present: ${leaked.join(',')}`)
 const publicPem=readFileSync(`${dir}/public-key.pem`,'utf8')
 if(!publicPem.includes('BEGIN PUBLIC KEY')||publicPem.includes('BEGIN PRIVATE KEY'))errors.push('public key artifact malformed or private material present')
 checks.ownershipGeneration=manifest.ownershipGeneration??null
 checks.ownerId=manifest.ownerId||null
 return {passed:errors.length===0,errors,checks,verifiedAt:new Date().toISOString()}
}
if(import.meta.url===`file://${process.argv[1]}`){
 const dir=process.argv[2]||'runtime/control-plane-execution-intent-rehearsal'
 const out=process.argv[3]||`${dir}/verification.json`
 const result=evaluateExecutionIntentControlPlane(dir)
 mkdirSync(dir,{recursive:true})
 writeFileSync(out,JSON.stringify(result,null,2)+'\n')
 console.log(JSON.stringify(result,null,2))
 if(!result.passed)process.exit(1)
}
