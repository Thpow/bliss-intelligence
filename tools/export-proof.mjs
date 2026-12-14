#!/usr/bin/env node
import {writeFileSync} from 'node:fs'
import {dailyMerkle,exportProofForEntry} from '../corpus/proof.mjs'
import {readEntries} from '../corpus/sealed.mjs'

function arg(name,fallback){
 return process.argv.find(item=>item.startsWith(`--${name}=`))?.split('=')[1]??fallback
}

const corpus=arg('corpus','runtime/corpus')
const entry=arg('entry')
const out=arg('out')
const rootsOut=arg('roots-out')
if(!entry&&!rootsOut){
 console.error('usage: node tools/export-proof.mjs --entry=<id|prefix> --out=proof.json [--corpus=runtime/corpus]\n       node tools/export-proof.mjs --roots-out=daily-roots.json [--corpus=runtime/corpus]')
 process.exit(2)
}
const entries=readEntries(corpus)
if(rootsOut){
 const roots=dailyMerkle(entries).map(({indices,...day})=>day)
 writeFileSync(rootsOut,JSON.stringify({format:'bliss-corpus-daily-roots/v1',days:roots},null,2)+'\n')
 console.log(`daily roots: ${roots.length} day(s) -> ${rootsOut}`)
}
if(entry){
 if(!out){
  console.error('--out is required when exporting an entry proof')
  process.exit(2)
 }
 const proof=exportProofForEntry(corpus,entry)
 writeFileSync(out,JSON.stringify(proof,null,2)+'\n')
 console.log(`proof: entry=${proof.entry.id} day=${proof.day.date} root=${proof.day.merkleRoot} -> ${out}`)
}
