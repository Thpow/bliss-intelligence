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
