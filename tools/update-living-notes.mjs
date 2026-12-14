#!/usr/bin/env node
import {readEntries} from '../corpus/sealed.mjs'
import {markdownFiles,updateLivingNoteFile,verifyLivingNote} from '../corpus/living.mjs'

const corpusDir=process.argv[2]||'runtime/corpus'
const vaultDir=process.argv[3]||'vault'
const entries=readEntries(corpusDir)
let changed=0,checked=0
const errors=[]
for(const file of markdownFiles(vaultDir)){
 const result=updateLivingNoteFile(file,entries)
 if(result.text.includes('bliss:generated')){
  checked++
  if(result.changed)changed++
  const verification=verifyLivingNote(result.text,entries)
  errors.push(...verification.errors.map(error=>`${file}: ${error}`))
 }
}
if(errors.length){
 console.error(errors.join('\n'))
 process.exit(1)
}
console.log(`living notes: ${changed} changed, ${checked} checked, ${entries.length} entries`)
