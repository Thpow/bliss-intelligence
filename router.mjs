import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'

export const providers=[
  {id:'omni',label:'Omni router',detail:'Devin CLI → JCode/Ollama → rules'},
  {id:'devin',label:'Devin CLI',detail:'Authenticated local agent, isolated runtime workspace'},
  {id:'ollama',label:'JCode / Ollama',detail:'Local qwen3.5:9b'},
  {id:'rules',label:'Rules engine',detail:'No inference'}
]

export function chain(job){
  if(job.provider==='omni')return job.role==='Builder'?['devin','ollama','rules']:['ollama','rules']
  if(job.provider==='jcode')return ['ollama','rules']
  return [job.provider]
}

export function command(kind,job,prompt,cwd){
  if(kind==='rules')return {file:process.execPath,args:['--permission','--allow-fs-read='+resolve('analyst.mjs'),'--allow-fs-read='+resolve(cwd,'input.json'),resolve('analyst.mjs')]}
  if(kind==='devin'){
    const model=/^(swe|claude|gpt|kimi|nemotron|deepseek|fusion|adaptive)[\w.-]*$/i.test(job.model)?job.model:'swe-2-1'
    writeFileSync(resolve(cwd,'devin.config.json'),JSON.stringify({respect_workspace_trust:false,skip_workspace_trust:true,permission_mode:'accept-edits',auto_update:false}))
    return {file:'devin.exe',args:['--config',resolve(cwd,'devin.config.json'),'--permission-mode','accept-edits','--model',model,'-p',prompt]}
  }
  const provider=kind==='jcode'?'auto':kind
  const model=job.model==='auto'?'qwen3.5:9b':job.model
  return {file:resolve('jcode.exe'),args:['--quiet','--no-update','--no-selfdev','--no-serverless','--tool-profile','none','--provider',provider,'--model',model,'run','--json',prompt]}
}

export function parse(kind,out){
  if(kind==='devin')return out.replace(/\x1b\[[0-9;]*m/g,'').split('\n')
    .filter(line=>line.trim()&&!line.trim().startsWith('✓')).join('\n').trim()
  if(kind==='rules')return out.trim()
  return JSON.parse(out).text
}
