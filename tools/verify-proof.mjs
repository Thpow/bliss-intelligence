#!/usr/bin/env node
// Standalone verifier: copy this file and a proof JSON anywhere with Node.js.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

function canonical(value){
 if(Array.isArray(value))return `[${value.map(canonical).join(',')}]`
 if(value&&typeof value==='object')return `{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
 return JSON.stringify(value)
}

function sha256(value){
 return createHash('sha256').update(value).digest('hex')
}

function fail(message){
 console.error(`proof verification failed: ${message}`)
 process.exit(1)
}

function validateEntry(entry,label){
 if(!entry||entry.kind!=='memory-entry')fail(`${label}: not a memory entry`)
 const {id,hash,...signed}=entry
 const computed=sha256(canonical(signed))
 if(computed!==hash)fail(`${label}: entry hash mismatch`)
 if(id!==hash)fail(`${label}: entry id differs from hash`)
}

function merkle(leaf,path){
 let current=leaf
 for(const step of path||[]){
  if(!/^[0-9a-f]{64}$/.test(step.hash)||!['left','right'].includes(step.side))fail('day proof: malformed merkle path')
  current=step.side==='left'?sha256(`${step.hash}${current}`):sha256(`${current}${step.hash}`)
 }
 return current
}

const args=process.argv.slice(2)
const file=args.find(arg=>!arg.startsWith('--'))
if(!file){
 console.error('usage: node verify-proof.mjs <proof.json> [--expected-root=hex] [--expected-head=hex]')
 process.exit(2)
}
const expectedRoot=args.find(arg=>arg.startsWith('--expected-root='))?.split('=')[1]
const expectedHead=args.find(arg=>arg.startsWith('--expected-head='))?.split('=')[1]
let proof
try{proof=JSON.parse(readFileSync(file,'utf8'))}catch(error){fail(`cannot read proof JSON: ${error.message}`)}
if(proof.format!=='bliss-corpus-proof/v1')fail('unknown proof format')
validateEntry(proof.entry,'entry')
let current=proof.entry
if(!proof.chain||!Array.isArray(proof.chain.suffix))fail('chain suffix missing')
for(const [index,next] of proof.chain.suffix.entries()){
 validateEntry(next,`chain suffix ${index+1}`)
 if(next.prev!==current.hash)fail(`chain suffix ${index+1}: does not link to prior entry`)
 current=next
}
if(proof.chain.head!==current.hash)fail('chain head mismatch')
if(expectedHead&&proof.chain.head!==expectedHead)fail('chain head differs from expected head')
if(!proof.day||!Array.isArray(proof.day.path))fail('day merkle proof missing')
const entryDay=new Date(proof.entry.at).toISOString().slice(0,10)
if(proof.day.date!==entryDay)fail(`day date mismatch: entry is ${entryDay}, proof says ${proof.day.date}`)
const root=merkle(proof.entry.id,proof.day.path)
if(root!==proof.day.merkleRoot)fail('day merkle root mismatch')
if(expectedRoot&&root!==expectedRoot)fail('day merkle root differs from expected root')
console.log(`proof ok: entry=${proof.entry.id} day=${proof.day.date} root=${proof.day.merkleRoot} head=${proof.chain.head}`)
