import {appendFileSync,existsSync,mkdirSync,rmSync} from 'node:fs'
import {basename,dirname,resolve,sep} from 'node:path'

export function assertWorkerPath(cwd,runtimeRoot=resolve('runtime')){
 const root=resolve(cwd),runtime=resolve(runtimeRoot)
 if(root===runtime||!root.startsWith(runtime+sep)||dirname(root)!==runtime)throw Error('Worker workspace must stay inside runtime')
 if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(basename(root)))throw Error('Invalid worker workspace name')
 return root
}

export function prepareWorkerWorkspace(cwd,{runtimeRoot=resolve('runtime')}={}){
 const root=assertWorkerPath(cwd,runtimeRoot)
 rmSync(root,{recursive:true,force:true})
 mkdirSync(root,{recursive:true})
 return root
}

export function scopedWorkerEnvironment({cwd,kind,secretKeys=[]}){
 if(!Array.isArray(secretKeys)||secretKeys.length>10||secretKeys.some(key=>typeof key!=='string'||!/^[A-Z][A-Z0-9_]{0,79}$/.test(key)))throw Error('Invalid scoped secret keys')
 const env={}
 for(const key of ['SystemRoot','SystemDrive','windir','PATH','PATHEXT','ComSpec','APPDATA','LOCALAPPDATA','ProgramData','USERPROFILE'])if(process.env[key]!==undefined)env[key]=process.env[key]
 Object.assign(env,{TEMP:cwd,TMP:cwd,HOME:cwd,JCODE_HOME:kind==='ollama'?resolve(cwd,'jcode'):resolve('runtime','providers',kind),JCODE_NO_TELEMETRY:'1'})
 for(const key of secretKeys){
  if(process.env[key]===undefined)throw Error(`Scoped secret unavailable: ${key}`)
  env[key]=process.env[key]
 }
 return env
}

export function teardownWorkerWorkspace(cwd,{jobId,status,runtimeRoot=resolve('runtime'),auditFile=resolve(runtimeRoot,'worker-teardown.jsonl')}={}){
 const root=assertWorkerPath(cwd,runtimeRoot)
 const existed=existsSync(root)
 let error=null
 try{
  rmSync(root,{recursive:true,force:true})
 }catch(exception){
  error=exception.message
 }
 const record={jobId,status,workspace:basename(root),removed:existed&&!existsSync(root),at:new Date().toISOString()}
 if(error)record.error=error
 try{
  mkdirSync(dirname(auditFile),{recursive:true})
  appendFileSync(auditFile,JSON.stringify(record)+'\n')
 }catch(exception){
  record.auditError=exception.message
 }
 return record
}
