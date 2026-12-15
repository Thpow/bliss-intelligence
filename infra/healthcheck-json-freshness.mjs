#!/usr/bin/env node
import {readFileSync} from 'node:fs'

const [file,maxAgeSeconds='90',requireTrue]=process.argv.slice(2)
if(!file){
 console.error('usage: healthcheck-json-freshness.mjs <file> [max-age-seconds] [--require-true=key]')
 process.exit(2)
}
try{
 const data=JSON.parse(readFileSync(file,'utf8'))
 const at=Date.parse(data.at)
 const limit=Number(maxAgeSeconds)
 if(!Number.isFinite(at)||!Number.isFinite(limit)||limit<=0)process.exit(1)
 if(requireTrue?.startsWith('--require-true=')&&data[requireTrue.slice('--require-true='.length)]!==true)process.exit(1)
 const age=(Date.now()-at)/1000
 process.exit(age>=-30&&age<=limit?0:1)
}catch{
 process.exit(1)
}
