#!/usr/bin/env node
import {readFileSync,existsSync} from 'node:fs'

const file=process.argv[2]||'unification/dashboard-inventory.v0.json'
const errors=[]
if(!existsSync(file))errors.push('dashboard inventory missing')
let inventory=null
try{inventory=JSON.parse(readFileSync(file,'utf8'))}catch(error){errors.push(`dashboard inventory malformed: ${error.message}`)}
if(inventory){
 if(inventory.schemaVersion!==1)errors.push('schemaVersion must be 1')
 if(!/no compromise/.test(inventory.objective||''))errors.push('objective must preserve no-compromise unification')
 const validModes=new Set(inventory.integrationModes||[])
 const validStates=new Set(inventory.states||[])
 const ids=new Set()
 for(const [index,feature] of (inventory.features||[]).entries()){
  const label=`feature[${index}] ${feature?.id||'missing-id'}`
  if(!feature||typeof feature!=='object'){errors.push(`${label}: malformed`);continue}
  if(ids.has(feature.id))errors.push(`${label}: duplicate id`)
  ids.add(feature.id)
  for(const key of ['name','criticality','mode','state','note'])if(!feature[key])errors.push(`${label}: missing ${key}`)
  if(!validModes.has(feature.mode))errors.push(`${label}: invalid mode`)
  if(!validStates.has(feature.state))errors.push(`${label}: invalid state`)
  if(feature.mode==='prohibited-until-cutover'&&feature.state!=='blocked')errors.push(`${label}: prohibited mutation surface must be blocked`)
 }
 for(const required of ['broker-truth','geospatial-intelligence','quant-edge-lab','artifact-evidence','execution-actions']){
  if(!ids.has(required))errors.push(`missing required feature ${required}`)
 }
 const execution=(inventory.features||[]).find(feature=>feature.id==='execution-actions')
 if(execution&&execution.state!=='blocked')errors.push('execution actions must remain blocked before live-cutover')
 const gateIds=new Set()
 for(const [index,gate] of (inventory.acceptanceGates||[]).entries()){
  const label=`gate[${index}] ${gate?.id||'missing-id'}`
  if(gateIds.has(gate?.id))errors.push(`${label}: duplicate id`)
  gateIds.add(gate?.id)
  if(!gate?.state||!validStates.has(gate.state))errors.push(`${label}: invalid state`)
  if(!gate?.rule)errors.push(`${label}: missing rule`)
 }
 for(const required of ['zero-secret-cockpit','single-mutation-authority','no-hidden-mutation-proxy','geospatial-parity-path']){
  if(!gateIds.has(required))errors.push(`missing acceptance gate ${required}`)
 }
}
const result={passed:errors.length===0,errors,checks:{features:inventory?.features?.length||0,gates:inventory?.acceptanceGates?.length||0}}
console.log(JSON.stringify(result,null,2))
if(!result.passed)process.exit(1)
