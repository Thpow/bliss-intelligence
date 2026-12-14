import {existsSync,writeFileSync,renameSync} from 'node:fs'
import {outletNames} from './outlets.mjs'

// Regenerates vault/Meridian.canvas — Mission control hub ringed by core notes + every outlet.
export function writeCanvas(){
  const ring=['Meridian.md','Roadmap.md','Signals digest.md','Desk architecture.md','SPY trend study.md','Holdout checklist.md',
    ...Object.keys(outletNames).map(id=>`outlets/${id}.md`)]
    .filter(f=>existsSync(`vault/${f}`))
  const nodes=[{id:'hub',type:'file',file:'Mission control.md',x:-210,y:-160,width:420,height:320}]
  const edges=[]
  ring.forEach((f,i)=>{
    const a=i/ring.length*Math.PI*2-Math.PI/2,id='n'+i
    nodes.push({id,type:'file',file:f,x:Math.round(760*Math.cos(a)-160),y:Math.round(500*Math.sin(a)-110),width:320,height:220})
    edges.push({id:'e'+i,fromNode:'hub',fromSide:Math.cos(a)>0?'right':'left',toNode:id,toSide:Math.cos(a)>0?'left':'right'})
  })
  writeFileSync('vault/Meridian.canvas.tmp',JSON.stringify({nodes,edges}))
  renameSync('vault/Meridian.canvas.tmp','vault/Meridian.canvas')
}
