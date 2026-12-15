import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {inspectCanaryCompose,inspectRestartPolicies,requiredRuntimeServices,runRestartEvidence} from '../infra/restart-evidence.mjs'

function tempOut(){
 const dir=mkdtempSync(join(tmpdir(),'restart-evidence-'))
 return {dir,out:join(dir,'evidence.json'),cleanup:()=>rmSync(dir,{recursive:true,force:true})}
}

function inspectPayload(restartCount){
 return JSON.stringify([{RestartCount:restartCount,State:{Status:'restarting',ExitCode:1},HostConfig:{RestartPolicy:{Name:'on-failure'}}}])
}

test('static inspection accepts every required production restart policy and validates canary isolation',()=>{
 const main=inspectRestartPolicies(readFileSync('infra/docker-compose.yml','utf8'))
 assert.equal(main.pass,true)
 for(const service of requiredRuntimeServices){
  assert.equal(main.services[service].present,true,service)
  assert.equal(main.services[service].accepted,true,service)
 }
 assert.equal(main.services.cloudflared.optional,true)
 assert.equal(main.services.cloudflared.accepted,true)
 const canary=inspectCanaryCompose(readFileSync('infra/docker-compose.restart-evidence.yml','utf8'))
 assert.deepEqual(canary,{
  present:true,
  onlyService:true,
  image:'alpine:latest',
  restartPolicy:'on-failure',
  profileScoped:true,
  exitsNonzero:true,
  networkModeNone:true,
  readOnly:true,
  noNewPrivileges:true,
 })
})

test('restart evidence harness waits for restartCount and always removes only the canary',async()=>{
 const {dir,out,cleanup}=tempOut()
 const calls=[]
 let inspects=0
 const runner=async args=>{
  calls.push(args)
  if(args[0]==='image'&&args[1]==='inspect')return {status:0,stdout:'[]',stderr:''}
  if(args[0]==='inspect')return {status:0,stdout:inspectPayload(++inspects),stderr:''}
  if(args.includes('ps'))return {status:0,stdout:'abc123\n',stderr:''}
  return {status:0,stdout:'',stderr:''}
 }
 try{
  const evidence=await runRestartEvidence({out,runner,timeoutMs:2000,pollMs:1})
  assert.equal(evidence.pass,true,JSON.stringify(evidence.checks,null,2))
  assert.equal(evidence.canary.restartCount,1)
  assert.equal(evidence.canary.restartPolicy,'on-failure')
  assert.equal(evidence.canary.imagePrecached,true)
  assert.equal(evidence.cleanup.stopExitCode,0)
  assert.equal(evidence.cleanup.rmExitCode,0)
  assert.equal(evidence.staticRestart.pass,true)
  const upIndex=calls.findIndex(args=>args.includes('up'))
  const stopIndex=calls.findIndex(args=>args.includes('stop')&&args.at(-1)==='restart-canary')
  const removeIndex=calls.map((args,index)=>[args,index]).filter(([args])=>args.includes('rm')&&args.at(-1)==='restart-canary').at(-1)[1]
  assert.ok(upIndex>=0)
  assert.ok(stopIndex>upIndex)
  assert.ok(removeIndex>stopIndex)
  const up=calls[upIndex]
  for(const flag of ['--no-build','--no-deps','--pull','never','-d'])assert.ok(up.includes(flag),flag)
  for(const production of ['postgres','redis','wwv-server','underlying-bars','mooney-recorder','mooney-paper','desk-sync','bliss-server','slack-bridge','cloudflared'])assert.equal(calls.some(args=>args.includes(production)),false,production)
  const saved=JSON.parse(readFileSync(out,'utf8'))
  assert.equal(saved.pass,true)
  assert.equal(saved.isolation.evidenceProject,'bliss-restart-evidence')
  assert.equal(saved.isolation.productionServicesTargeted,false)
  assert.equal(saved.isolation.networkMode,'none')
  assert.equal(JSON.stringify(saved).includes('xoxb-'),false)
  assert.equal(JSON.stringify(saved).includes('xapp-'),false)
 }finally{cleanup()}
})

test('up failure writes a truthful failure artifact and still attempts canary cleanup',async()=>{
 const {dir,out,cleanup}=tempOut()
 const calls=[]
 const runner=async args=>{
  calls.push(args)
  if(args[0]==='image'&&args[1]==='inspect')return {status:0,stdout:'[]',stderr:''}
  if(args.includes('up'))return {status:1,stdout:'',stderr:'simulated docker failure'}
  return {status:0,stdout:'',stderr:''}
 }
 try{
  const evidence=await runRestartEvidence({out,runner,timeoutMs:1000,pollMs:1})
  assert.equal(evidence.pass,false)
  assert.equal(evidence.canary.upExitCode,1)
  assert.equal(evidence.canary.restartCount,0)
  assert.equal(evidence.cleanup.attempted,true)
  assert.equal(evidence.cleanup.stopExitCode,0)
  assert.equal(evidence.cleanup.rmExitCode,0)
  assert.equal(JSON.parse(readFileSync(out,'utf8')).pass,false)
 }finally{cleanup()}
})
