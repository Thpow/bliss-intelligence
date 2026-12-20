#!/usr/bin/env node
import {mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {contractNames} from '../contracts/index.mjs'

const root=join(dirname(fileURLToPath(import.meta.url)),'..')
const inventoryPath=process.argv[2]||join(root,'unification','inventory.v0.json')
const outPath=process.argv.includes('--out')?process.argv[process.argv.indexOf('--out')+1]:join(root,'runtime','unification-inventory-verification.json')
const phaseOrder=['inventory','contracts','shadow-restore','parallel-soak','cockpit-cutover','control-plane-rehearsal','live-cutover']
const phaseStates=new Set(['not-started','in-progress','passed','blocked','rolled-back'])
const secretKeyPattern=/secret|token|password|private[-_]?key/i
const availableContracts=new Set(contractNames())
const nonBrokerDispositions=new Set(['native-allowed','explicit-operator-manual-nonbroker','approval-gated-nonbroker','prohibited-precutover','prohibited'])

function containsSecretKey(value){
 if(Array.isArray(value))return value.some(containsSecretKey)
 if(value&&typeof value==='object')return Object.entries(value).some(([key,child])=>secretKeyPattern.test(key)||containsSecretKey(child))
 return false
}

export function validateInventory(inventory){
 const errors=[]
 if(!inventory||inventory.format!=='bliss-unification-inventory/v0')errors.push('unknown inventory format')
 if(!Array.isArray(inventory?.phases)||inventory.phases.length===0)errors.push('phases missing')
 if(!Array.isArray(inventory?.owners)||inventory.owners.length===0)errors.push('owners missing')
 if(!Array.isArray(inventory?.mutationSurfaces)||inventory.mutationSurfaces.length===0)errors.push('mutation surfaces missing')
 const ids=new Set()
 for(const collection of ['phases','owners','mutationSurfaces','readSurfaces','dataStores']){
  for(const row of inventory?.[collection]||[]){
   if(!row.id)errors.push(`${collection}: row missing id`)
   const key=`${collection}:${row.id}`
   if(ids.has(key))errors.push(`${collection}: duplicate id ${row.id}`)
   ids.add(key)
   if(containsSecretKey(row))errors.push(`${collection}:${row.id}: secret-like keys must not be stored in the inventory`)
  }
 }
 const order=(inventory?.phases||[]).map(phase=>phase.id)
 if(JSON.stringify(order)!==JSON.stringify(phaseOrder))errors.push(`phase order mismatch: expected ${phaseOrder.join(',')}`)
 for(const phase of inventory?.phases||[]){
  if(!phaseStates.has(phase.state))errors.push(`phase ${phase.id}: invalid state ${phase.state}`)
  if(!phase.rollback)errors.push(`phase ${phase.id}: rollback missing`)
  if(!Array.isArray(phase.verificationGates)||phase.verificationGates.length===0)errors.push(`phase ${phase.id}: verification gates missing`)
 }
 const authorities=(inventory?.owners||[]).filter(owner=>owner.brokerMutationAuthority===true&&owner.current===true)
 if(authorities.length!==1)errors.push(`exactly one current broker mutation authority required; found ${authorities.length}`)
 const ownerIds=new Set((inventory?.owners||[]).map(owner=>owner.id))
 for(const surface of inventory?.mutationSurfaces||[]){
  if(!ownerIds.has(surface.owner))errors.push(`mutation surface ${surface.id}: unknown owner ${surface.owner}`)
  if(!['prohibited','prohibited-until-promoted'].includes(surface.blissAccess))errors.push(`mutation surface ${surface.id}: Bliss access must be prohibited or prohibited-until-promoted`)
  if(!surface.reason)errors.push(`mutation surface ${surface.id}: reason missing`)
 }
 for(const surface of inventory?.readSurfaces||[]){
  if(!ownerIds.has(surface.owner))errors.push(`read surface ${surface.id}: unknown owner ${surface.owner}`)
  if(!surface.contractState)errors.push(`read surface ${surface.id}: contract state missing`)
  if(String(surface.contractState||'').startsWith('frozen')){
   if(!surface.contractName)errors.push(`read surface ${surface.id}: frozen contract missing contractName`)
   if(!surface.compatibilityRule)errors.push(`read surface ${surface.id}: frozen contract missing compatibility rule`)
  }
  if(surface.contractName&&!availableContracts.has(surface.contractName))errors.push(`read surface ${surface.id}: unknown contract ${surface.contractName}`)
 }
 const dispositionIds=new Set()
 for(const row of inventory?.nonBrokerWriteDispositions||[]){
  if(!row.id)errors.push('non-broker write disposition missing id')
  if(dispositionIds.has(row.id))errors.push(`non-broker write disposition duplicate id ${row.id}`)
  dispositionIds.add(row.id)
  if(!nonBrokerDispositions.has(row.disposition))errors.push(`non-broker write disposition ${row.id}: invalid disposition ${row.disposition}`)
  if(!row.surface||!row.preCutoverRule||!row.auditTruth||!row.rollback||!row.reason)errors.push(`non-broker write disposition ${row.id}: surface/rule/audit/rollback/reason fields required`)
  if(!String(row.disposition||'').startsWith('prohibited')&&/(^|[^-])broker|credential/i.test(row.classification||''))errors.push(`non-broker write disposition ${row.id}: broker/credential mutation cannot be allowed`)
  if(containsSecretKey(row))errors.push(`non-broker write disposition ${row.id}: secret-like keys must not be stored`)
 }
 const requiredDispositions=['bliss-analytical-state-writes','embedded-wwv-admin-config-posts','bounded-control-plane-actions','broker-and-runtime-authority-writes']
 for(const id of requiredDispositions)if(!dispositionIds.has(id))errors.push(`required non-broker write disposition missing: ${id}`)
 const currentPhase=inventory?.migrationState
 if(!phaseOrder.includes(currentPhase))errors.push(`unknown migration state ${currentPhase}`)
 const currentIndex=phaseOrder.indexOf(currentPhase)
 const inProgressIndex=(inventory?.phases||[]).findIndex(phase=>phase.state==='in-progress')
 if(inProgressIndex>=0&&inProgressIndex>currentIndex)errors.push('an in-progress phase may not be ahead of migrationState')
 return errors
}

function atomicWrite(file,value){
 mkdirSync(dirname(file),{recursive:true})
 const tmp=`${file}.tmp-${process.pid}`
 writeFileSync(tmp,`${JSON.stringify(value,null,2)}\n`)
 renameSync(tmp,file)
}

if(import.meta.url===`file://${process.argv[1]}`){
 let inventory
 try{inventory=JSON.parse(readFileSync(inventoryPath,'utf8'))}catch(error){
  console.error(`unification inventory verification failed: cannot read inventory: ${error.message}`)
  process.exit(1)
 }
 const errors=validateInventory(inventory)
 const report={
  format:'bliss-unification-inventory-verification/v0',
  verifiedAt:new Date().toISOString(),
  inventoryPath,
  migrationState:inventory.migrationState??null,
  phaseCount:inventory.phases?.length??0,
  ownerCount:inventory.owners?.length??0,
  mutationSurfaceCount:inventory.mutationSurfaces?.length??0,
  readSurfaceCount:inventory.readSurfaces?.length??0,
  errors,
  passed:errors.length===0
 }
 atomicWrite(outPath,report)
 if(errors.length){
  console.error(`unification inventory verification failed: ${errors.join('; ')}`)
  process.exit(1)
 }
 console.log(`unification inventory ok: state=${report.migrationState} phases=${report.phaseCount} owners=${report.ownerCount} mutationSurfaces=${report.mutationSurfaceCount}`)
}
