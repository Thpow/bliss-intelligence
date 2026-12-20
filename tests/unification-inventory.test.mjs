import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {validateInventory} from '../tools/verify-unification-inventory.mjs'

const inventory=JSON.parse(readFileSync(join(process.cwd(),'unification','inventory.v0.json'),'utf8'))

test('unification inventory is valid and preserves single broker mutation authority',()=>{
 assert.deepEqual(validateInventory(inventory),[])
 assert.equal(inventory.owners.filter(owner=>owner.brokerMutationAuthority===true&&owner.current===true).length,1)
 assert.equal(inventory.mutationSurfaces.every(surface=>['prohibited','prohibited-until-promoted'].includes(surface.blissAccess)),true)
})

test('inventory rejects a second live broker mutation authority',()=>{
 const broken=structuredClone(inventory)
 broken.owners.push({id:'second-writer',kind:'process',name:'duplicate writer',runtimeOwner:'bliss',blissAccess:'owner',brokerMutationAuthority:true,current:true})
 assert.match(validateInventory(broken).join('\n'),/exactly one current broker mutation authority/)
})

test('inventory rejects Bliss write-capable mutation surfaces',()=>{
 const broken=structuredClone(inventory)
 broken.mutationSurfaces[0].blissAccess='write'
 assert.match(validateInventory(broken).join('\n'),/must be prohibited/)
})

test('inventory rejects phases without rollback or verification gates',()=>{
 const broken=structuredClone(inventory)
 delete broken.phases[2].rollback
 broken.phases[3].verificationGates=[]
 const errors=validateInventory(broken).join('\n')
 assert.match(errors,/rollback missing/)
 assert.match(errors,/verification gates missing/)
})

test('frozen integration contracts require known schemas and compatibility rules',()=>{
 const broken=structuredClone(inventory)
 const frozen=broken.readSurfaces.find(surface=>surface.contractState==='frozen-v1')
 delete frozen.contractName
 assert.match(validateInventory(broken).join('\n'),/frozen contract missing contractName/)
 const unknown=structuredClone(inventory)
 unknown.readSurfaces.find(surface=>surface.contractState==='frozen-v1').contractName='MissingContract'
 assert.match(validateInventory(unknown).join('\n'),/unknown contract MissingContract/)
})

test('non-broker write dispositions freeze audit, rollback, and authority boundaries',()=>{
 assert.ok(inventory.nonBrokerWriteDispositions.length>=4)
 const broken=structuredClone(inventory)
 broken.nonBrokerWriteDispositions.find(row=>row.id==='bounded-control-plane-actions').disposition='native-allowed'
 assert.doesNotMatch(validateInventory(broken).join('\n'),/invalid disposition/)
 const missing=structuredClone(inventory)
 missing.nonBrokerWriteDispositions=missing.nonBrokerWriteDispositions.filter(row=>row.id!=='embedded-wwv-admin-config-posts')
 assert.match(validateInventory(missing).join('\n'),/required non-broker write disposition missing: embedded-wwv-admin-config-posts/)
 const brokerAllowed=structuredClone(inventory)
 brokerAllowed.nonBrokerWriteDispositions.find(row=>row.id==='broker-and-runtime-authority-writes').disposition='native-allowed'
 assert.match(validateInventory(brokerAllowed).join('\n'),/broker\/credential mutation cannot be allowed/)
})

