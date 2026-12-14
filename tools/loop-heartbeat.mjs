#!/usr/bin/env node
import {recordLoopHeartbeat} from '../pipeline/watchdog.mjs'

const opts=Object.fromEntries(process.argv.slice(2).map(arg=>{
 if(!arg.startsWith('--'))throw Error(`unexpected argument: ${arg}`)
 const [key,...value]=arg.slice(2).split('=')
 return [key,value.join('=')||true]
}))
if(!opts.desk||!opts.loop){
 console.error('usage: node tools/loop-heartbeat.mjs --desk=PC3 --loop=exit-engine|desk_loop [--state=active|idle|blocked] [--detail=text] [--file=runtime/loop-heartbeats.json]')
 process.exit(2)
}
const heartbeat=recordLoopHeartbeat(opts.file||'runtime/loop-heartbeats.json',{desk:opts.desk,loop:opts.loop,state:opts.state||'active',detail:opts.detail||''})
console.log(JSON.stringify(heartbeat))
