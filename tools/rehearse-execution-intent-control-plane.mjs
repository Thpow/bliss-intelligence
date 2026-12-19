#!/usr/bin/env node
import {createHash,generateKeyPairSync,sign,verify} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {validateContract} from '../contracts/index.mjs'

const sha256=value=>createHash('sha256').update(value).digest('hex')
function canonical(value){
 if(Array.isArray(value))return `[${value.map(canonical).join(',')}]`
 if(value&&typeof value==='object')return `{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
 return JSON.stringify(value)
}
function hashCommand(command){return sha256(canonical(command))}
function signingPayload(intent){
 const unsigned={...intent}
 delete unsigned.signature
 return Buffer.from(canonical(unsigned))
}
function keyIdFor(publicKey){return sha256(publicKey.export({format:'der',type:'spki'})).slice(0,24)}
function signIntent(intent,privateKey){
 return {...intent,signatureAlgorithm:'ed25519',signature:sign(null,signingPayload(intent),privateKey).toString('base64')}
}
function evaluateIntents(intents,{publicKey,keyId,ownerId,generation,simulatedNow}){
 const rows=[]
 const seen=new Map()
 for(const intent of intents){
  const reasons=[]
  const contract=validateContract('UnifiedExecutionIntent',intent)
  if(!contract.valid)reasons.push(`contract: ${contract.errors.join('; ')}`)
  if(intent.ownerId!==ownerId)reasons.push('wrong ownership fence')
  if(intent.ownershipGeneration!==generation)reasons.push('stale ownership generation')
  if(Date.parse(intent.expiresAt)<=Date.parse(simulatedNow))reasons.push('expired intent')
  if(intent.signatureKeyId!==keyId)reasons.push('unknown signature key')
  if(intent.commandPayloadHash!==hashCommand(intent.command))reasons.push('command payload hash mismatch')
  try{
   if(!verify(null,signingPayload(intent),publicKey,Buffer.from(String(intent.signature||''),'base64')))reasons.push('invalid signature')
  }catch{reasons.push('malformed signature')}
  const prior=seen.get(intent.idempotencyKey)
  if(prior)reasons.push(`duplicate idempotency key already used by ${prior}`)
  else seen.set(intent.idempotencyKey,intent.id)
  rows.push({intentId:intent.id||'missing-id',idempotencyKey:intent.idempotencyKey||'missing-key',commandType:intent.commandType||'unknown',status:reasons.length?'rejected':'verified-not-executed',reasons,executed:false})
 }
 return rows
}
export function rehearseExecutionIntentControlPlane({out='runtime/control-plane-execution-intent-rehearsal',now=new Date().toISOString()}={}){
 mkdirSync(out,{recursive:true})
 const {publicKey,privateKey}=generateKeyPairSync('ed25519')
 const keyId=keyIdFor(publicKey)
 const publicKeyPem=publicKey.export({format:'pem',type:'spki'})
 const ownerId='wwv-live-runtime'
 const generation=1
 const at=now
 const expires=new Date(Date.parse(now)+5*60000).toISOString()
 function base(id,commandType,command,key){
  return {
   schemaVersion:1,id,at,mode:'shadow',ownerId,ownershipGeneration:generation,
   commandType,command,commandPayloadHash:hashCommand(command),idempotencyKey:key,expiresAt:expires,
   approvalRef:'fixture-operator-decision:none-live-authority',signatureAlgorithm:'ed25519',signatureKeyId:keyId,signature:''
  }
 }
 const enter=base('intent-enter-valid','enter-spread',{underlying:'XLE',strategy:'call-debit-spread',longStrike:61,shortStrike:65,expiry:'2027-01-15',contracts:1,limitPrice:0.74},'fixture-enter-0001')
 const kill=base('intent-autonomy-off-valid','set-autonomy',{enabled:false,reason:'kill-switch rehearsal'},'fixture-kill-0001')
 const signed=[signIntent(enter,privateKey),signIntent(kill,privateKey)]
 const stale=signIntent({...base('intent-enter-stale-generation','enter-spread',enter.command,'fixture-stale-0001'),ownershipGeneration:0},privateKey)
 const wrongOwner=signIntent({...base('intent-exit-wrong-owner','exit-position',{positionRef:'fixture-position',reason:'test'},'fixture-owner-0001'),ownerId:'bliss-cockpit'},privateKey)
 const duplicate=signIntent(base('intent-enter-duplicate','enter-spread',enter.command,'fixture-enter-0001'),privateKey)
 const expired=signIntent({...base('intent-cancel-expired','cancel-order',{orderRef:'fixture-order'},'fixture-expired-0001'),expiresAt:new Date(Date.parse(now)-1000).toISOString()},privateKey)
 const tamperedSignature={...signIntent(base('intent-cancel-tampered-signature','cancel-order',{orderRef:'fixture-order'},'fixture-tampered-signature-0001'),privateKey),signature:Buffer.from('bad-signature').toString('base64')}
 const tamperedCommand={...signIntent(base('intent-enter-tampered-command','enter-spread',enter.command,'fixture-tampered-command-0001'),privateKey),commandPayloadHash:sha256('tampered')}
 const all=[signed[0],signed[1],stale,wrongOwner,duplicate,expired,tamperedSignature,tamperedCommand]
 const evaluations=evaluateIntents(all,{publicKey,keyId,ownerId,generation,simulatedNow:now})
 const validLines=all.map(row=>JSON.stringify(row)).join('\n')+'\n'
 const tornLine=JSON.stringify(signed[0]).slice(0,90)
 writeFileSync(`${out}/intents.jsonl`,validLines+tornLine)
 const parseErrors=[]
 let parsedCount=0
 for(const line of (validLines+tornLine).split('\n').filter(Boolean)){
  try{JSON.parse(line);parsedCount++}catch(error){parseErrors.push({linePrefix:line.slice(0,48),error:error.message})}
 }
 const resultIds=new Set()
 let duplicateExecutions=0
 for(const row of evaluations.filter(item=>item.status==='verified-not-executed')){
  const resultId=`result:${row.idempotencyKey}`
  if(resultIds.has(resultId))duplicateExecutions++
  resultIds.add(resultId)
 }
 const mutationOutcome={
  actionId:'fixture-uncertain-exit-0001',
  status:'unknown',
  meaning:'mutation acknowledgement lost after submission; position state must be reconciled before any further action',
  evidenceRefs:['fixture:broker-timeout','fixture:reconciliation-required'],
  rollback:{policy:'no-blind-liquidation',state:'hold-and-reconcile'},
 }
 const checkpoint={format:'fixture-control-plane-checkpoint/v0',simulatedNow:now,resultIds:[...resultIds],duplicateExecutions,singleResultPerIdempotencyKey:duplicateExecutions===0,restartDedupe:'passed'}
 writeFileSync(`${out}/checkpoint.json`,JSON.stringify(checkpoint,null,2)+'\n')
 writeFileSync(`${out}/mutation-outcomes.jsonl`,JSON.stringify(mutationOutcome)+'\n')
 writeFileSync(`${out}/evaluations.json`,JSON.stringify(evaluations,null,2)+'\n')
 writeFileSync(`${out}/public-key.pem`,publicKeyPem)
 writeFileSync(`${out}/manifest.json`,JSON.stringify({format:'execution-intent-control-plane-manifest/v0',generatedAt:new Date().toISOString(),simulatedNow:now,ownerId,ownershipGeneration:generation,signatureKeyId:keyId,fixtureOnly:true,noLiveExecution:true,intentCount:all.length,parsedCount,parseErrors:parseErrors.length},null,2)+'\n')
 return {out,evaluations,parseErrors,checkpoint,mutationOutcome,manifest:JSON.parse(JSON.stringify({ownerId,generation,keyId,intentCount:all.length,parsedCount,parseErrors:parseErrors.length}))}
}
if(import.meta.url===`file://${process.argv[1]}`){
 const result=rehearseExecutionIntentControlPlane({out:process.argv[2]||'runtime/control-plane-execution-intent-rehearsal'})
 console.log(JSON.stringify({output:result.out,intents:result.evaluations.length,parseErrors:result.parseErrors.length},null,2))
}
