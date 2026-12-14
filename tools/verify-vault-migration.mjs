#!/usr/bin/env node
import {readFileSync,writeFileSync} from 'node:fs'
import {basename} from 'node:path'
import {markdownFiles} from '../corpus/living.mjs'
import {obsidianRecords} from '../corpus/importers.mjs'
import {packRecall} from '../corpus/recall.mjs'
import {readEntries,verifyCorpus} from '../corpus/sealed.mjs'
import {search} from '../memory.mjs'

const corpusDir=process.argv.find(arg=>arg.startsWith('--corpus='))?.split('=')[1]||'runtime/corpus'
const vaultDir=process.argv.find(arg=>arg.startsWith('--vault='))?.split('=')[1]||'vault'
const outFile=process.argv.find(arg=>arg.startsWith('--out='))?.split('=')[1]||'docs/vault-migration.json'

function wikilinks(text){
 return [...text.matchAll(/\[\[([^\]\n|#]+)(?:[|#][^\]\n]*)?\]\]/g)].map(match=>match[1])
}

function portablePath(file){
 return file.replace(/\\/g,'/')
}

function titleCase(file){
 const title=basename(file,'.md')
 return {file,title,query:title}
}

const state=verifyCorpus(corpusDir)
const entries=readEntries(corpusDir)
const files=markdownFiles(vaultDir)
const records=obsidianRecords(vaultDir)
const recordById=new Map(records.map(record=>[record.id,record]))
const byFile=new Map()
for(const entry of entries){
 const fileRef=entry.sourceRefs.find(ref=>ref.startsWith('import:obsidian:'))?.slice('import:obsidian:'.length)
 if(fileRef)byFile.set(fileRef,entry)
}
const missing=[]
const mismatched=[]
const provenance={human:0,machine:0,mixed:0}
let wikilinkCount=0
const paths=files.map(portablePath)
for(let index=0;index<files.length;index++){
 const file=files[index]
 const path=paths[index]
 const entry=byFile.get(path)
 const record=recordById.get(path)
 const body=readFileSync(file,'utf8')
 wikilinkCount+=wikilinks(body).length
 if(!entry||!record){missing.push(path);continue}
 provenance[entry.provenance]++
 if(entry.body!==body||entry.at!==record.at||entry.provenance!==record.provenance)mismatched.push(path)
}

const groups=[
 paths.filter(file=>file.split('/').length===2),
 paths.filter(file=>file.includes('/corpus/')),
 paths.filter(file=>file.includes('/feed/')),
 paths.filter(file=>file.includes('/outlets/'))
]
const cases=[]
for(const group of groups){
 let taken=0
 for(const file of group){
  const item=titleCase(file)
  if(item.title.length<8||cases.some(existing=>existing.title===item.title))continue
  cases.push(item)
  if(++taken>=5)break
 }
}
const recallCases=cases.slice(0,20).map(item=>{
 const baseline=search(item.query,8).some(result=>result.name===item.title)
 const packed=packRecall(entries,item.query,400)
 const entry=byFile.get(item.file)
 const corpus=Boolean(entry&&packed.citations.includes(entry.id))
 return {...item,baseline,corpus}
})
const baselineHits=recallCases.filter(item=>item.baseline).length
const corpusHits=recallCases.filter(item=>item.corpus).length
const report={
 generatedAt:entries.at(-1)?.at||null,
 corpus:state,
 vaultFiles:files.length,
 importedNotes:byFile.size,
 missing,
 mismatched,
 provenance,
 wikilinks:wikilinkCount,
 recallComparison:{
  cases:recallCases.length,
  baselineHits,
  corpusHits,
  noRegression:corpusHits>=baselineHits,
  results:recallCases
 }
}
report.passed=state.ok&&files.length>0&&byFile.size===files.length&&!missing.length&&!mismatched.length&&report.recallComparison.noRegression
writeFileSync(outFile,JSON.stringify(report,null,2)+'\n')
console.log(`vault migration: ${report.passed?'pass':'fail'} files=${files.length} imported=${byFile.size} mismatched=${mismatched.length} recall=${corpusHits}/${baselineHits} baseline hits`)
if(!report.passed)process.exit(1)
