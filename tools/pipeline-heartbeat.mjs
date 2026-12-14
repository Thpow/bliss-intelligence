#!/usr/bin/env node
import {recordHeartbeat} from '../pipeline/status.mjs'

const opts=Object.fromEntries(process.argv.slice(2).map(arg=>{
 if(!arg.startsWith('--'))throw Error(`unexpected argument: ${arg}`)
 const [key,...value]=arg.slice(2).split('=')
 return [key,value.join('=')||true]
}))
if(!opts.desk||!opts.station){
 console.error('usage: node tools/pipeline-heartbeat.mjs --desk=PC3|PC4 --station=listener|grader|filter|sizer|executor|exit-manager [--state=active|idle|blocked] [--detail=text] [--file=runtime/pipeline-heartbeats.json]')
 process.exit(2)
}
const heartbeat=recordHeartbeat(opts.file||'runtime/pipeline-heartbeats.json',{desk:opts.desk,station:opts.station,state:opts.state||'active',detail:opts.detail||''})
console.log(JSON.stringify(heartbeat))
