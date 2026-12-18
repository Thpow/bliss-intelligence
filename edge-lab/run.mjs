#!/usr/bin/env node
import {readFileSync} from 'node:fs'
import {defaultEdgeAdapters} from './strategies.mjs'
import {runEdgeLab} from './harness.mjs'

function arg(name){
 const index=process.argv.indexOf(`--${name}`)
 return index>=0?process.argv[index+1]:null
}
const datasets={}
for(const id of ['kalshi-maker','options-spread','vertical-spreads','spy-rules']){
 const file=arg(id)
 if(file)datasets[id]=JSON.parse(readFileSync(file,'utf8'))
}
const adapters=defaultEdgeAdapters().filter(adapter=>datasets[adapter.id])
if(!adapters.length)throw Error('provide at least one dataset with --kalshi-maker, --options-spread, --vertical-spreads or --spy-rules')
const result=runEdgeLab({strategies:adapters,datasets,corpusDir:arg('corpus')||'runtime/corpus',vaultDir:arg('vault')||'vault',at:arg('at')||new Date().toISOString()})
console.log(JSON.stringify({runId:result.runId,inputFingerprint:result.inputFingerprint,deduplicated:result.deduplicated,recoveredNote:result.recoveredNote,noteFile:result.noteFile,results:result.results},null,2))
