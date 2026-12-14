import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,renameSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

const provenances=new Set(['human','machine','mixed'])

export function canonical(value){
 if(Array.isArray(value))return `[${value.map(canonical).join(',')}]`
 if(value&&typeof value==='object'){
  return `{${Object.keys(value).sort().map(k=>`${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
 }
 return JSON.stringify(value)
}

export function hashEntry(entry){
 return createHash('sha256').update(canonical(entry)).digest('hex')
}

export function corpusFile(dir){
 return join(dir,'entries.jsonl')
}

function normalizeSourceRefs(sourceRefs){
 if(sourceRefs===undefined)return []
 if(!Array.isArray(sourceRefs)||sourceRefs.some(ref=>typeof ref!=='string'||!ref.trim()))throw Error('sourceRefs must be an array of non-empty strings')
 return [...new Set(sourceRefs.map(ref=>ref.trim()))]
}

function normalizeParents(parents){
 if(parents===undefined)return []
 if(!Array.isArray(parents)||parents.some(id=>typeof id!=='string'||!/^[0-9a-f]{64}$/.test(id)))throw Error('parents must be an array of entry hashes')
 return [...new Set(parents)]
}

function validateEntryShape(entry){
 if(!entry||typeof entry!=='object'||Array.isArray(entry))throw Error('entry must be an object')
 if(entry.kind!=='memory-entry')throw Error('entry kind must be memory-entry')
 if(Number.isNaN(Date.parse(entry.at)))throw Error('entry at must be an ISO date-time')
 if(!provenances.has(entry.provenance))throw Error('entry provenance must be human, machine or mixed')
 if(typeof entry.body!=='string')throw Error('entry body must be a string')
 if(!Array.isArray(entry.sourceRefs)||entry.sourceRefs.some(ref=>typeof ref!=='string'))throw Error('entry sourceRefs must be strings')
 if(!Array.isArray(entry.parents)||entry.parents.some(id=>typeof id!=='string'))throw Error('entry parents must be strings')
 if(entry.prev!==null&&!(typeof entry.prev==='string'&&/^[0-9a-f]{64}$/.test(entry.prev)))throw Error('entry prev must be null or a sha256 hex hash')
 if(!(typeof entry.id==='string'&&/^[0-9a-f]{64}$/.test(entry.id)))throw Error('entry id must be a sha256 hex hash')
 if(!(typeof entry.hash==='string'&&/^[0-9a-f]{64}$/.test(entry.hash)))throw Error('entry hash must be a sha256 hex hash')
}

export function parseEntries(text){
 if(!text.trim())return []
 return text.split('\n').filter(Boolean).map((line,index)=>{
  try{return JSON.parse(line)}catch{throw Error(`line ${index+1}: invalid JSON`)}
 })
}

export function verifyEntries(entries){
 const ids=new Set()
 let prev=null
 for(const [index,entry] of entries.entries()){
  const at=index+1
  try{validateEntryShape(entry)}catch(e){throw Error(`line ${at}: ${e.message}`)}
  if(entry.prev!==prev)throw Error(`line ${at}: chain link mismatch`)
  const {id,hash,...signed}=entry
  const computed=hashEntry(signed)
  if(computed!==hash)throw Error(`line ${at}: entry hash mismatch`)
  if(id!==hash)throw Error(`line ${at}: entry id must equal its hash`)
  if(ids.has(id))throw Error(`line ${at}: duplicate entry id`)
  for(const parent of entry.parents)if(!ids.has(parent))throw Error(`line ${at}: unknown parent ${parent}`)
  ids.add(id)
  prev=hash
 }
 return {ok:true,count:entries.length,head:prev}
}

export function verifyCorpus(dir){
 const file=corpusFile(dir)
 if(!existsSync(file))return {ok:true,count:0,head:null}
 const text=readFileSync(file,'utf8')
 if(text&&!text.endsWith('\n'))throw Error('entries.jsonl: trailing partial line')
 return verifyEntries(parseEntries(text))
}

export function readEntries(dir){
 const file=corpusFile(dir)
 if(!existsSync(file))return []
 const text=readFileSync(file,'utf8')
 if(text&&!text.endsWith('\n'))throw Error('entries.jsonl: trailing partial line')
 const entries=parseEntries(text)
 verifyEntries(entries)
 return entries
}

function sleepSync(ms){
 Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms)
}

function processStartTime(pid){
 try{
  const stat=readFileSync(`/proc/${pid}/stat`,'utf8')
  return stat.slice(stat.lastIndexOf(')')+2).split(' ')[19]||null
 }catch{
  return null
 }
}

function lockOwnerIsAlive(lockDir){
 try{
  const owner=JSON.parse(readFileSync(join(lockDir,'owner'),'utf8'))
  const pid=Number(owner.pid)
  if(!Number.isInteger(pid)||pid<=0)return false
  try{
   process.kill(pid,0)
  }catch(error){
   return error.code==='EPERM'
  }
  const startTime=processStartTime(pid)
  return !owner.startTime||!startTime||owner.startTime===startTime
 }catch{
  return false
 }
}

function acquireCorpusLock(dir,timeoutMs=5000){
 const lockDir=join(dir,'.append-lock')
 const start=Date.now()
 for(;;){
  try{
   mkdirSync(lockDir)
   writeFileSync(join(lockDir,'owner'),JSON.stringify({pid:process.pid,startTime:processStartTime(process.pid),at:new Date().toISOString()}))
   return()=>rmSync(lockDir,{recursive:true,force:true})
  }catch(error){
   if(error.code!=='EEXIST')throw error
   try{
    if(!lockOwnerIsAlive(lockDir)&&Date.now()-statSync(lockDir).mtimeMs>30000)rmSync(lockDir,{recursive:true,force:true})
   }catch{}
   if(Date.now()-start>timeoutMs)throw Error('timed out waiting for corpus append lock')
   sleepSync(5)
  }
 }
}

function normalizeAppendInput({body,provenance='machine',sourceRefs=[],parents=[],at}={}){
 if(!provenances.has(provenance))throw Error('provenance must be human, machine or mixed')
 if(typeof body!=='string'||!body.trim())throw Error('body must be a non-empty string')
 if(at!==undefined&&Number.isNaN(Date.parse(at)))throw Error('at must be an ISO date-time')
 return {body,provenance,sourceRefs:normalizeSourceRefs(sourceRefs),parents:normalizeParents(parents),at}
}

export function appendEntries(dir,inputs){
 if(!Array.isArray(inputs)||!inputs.length)return []
 for(const input of inputs)normalizeAppendInput(input)
 mkdirSync(dir,{recursive:true})
 const unlock=acquireCorpusLock(dir)
 try{
  const entries=readEntries(dir)
  const state=verifyEntries(entries)
  const known=new Set(entries.map(entry=>entry.id))
  const added=[]
  for(const raw of inputs){
   const input=normalizeAppendInput(raw)
   for(const parent of input.parents)if(!known.has(parent))throw Error(`unknown parent ${parent}`)
   const signed={
    at:input.at||new Date().toISOString(),
    body:input.body,
    kind:'memory-entry',
    parents:input.parents,
    prev:state.head,
    provenance:input.provenance,
    sourceRefs:input.sourceRefs
   }
   const hash=hashEntry(signed)
   const entry={...signed,id:hash,hash}
   known.add(hash)
   state.head=hash
   added.push(entry)
  }
  const file=corpusFile(dir)
  const before=existsSync(file)?readFileSync(file,'utf8'):''
  const tmp=join(dir,`.entries-${process.pid}-${Date.now()}.tmp`)
  writeFileSync(tmp,before+added.map(entry=>JSON.stringify(entry)+'\n').join(''),'utf8')
  renameSync(tmp,file)
  return added
 }finally{
  unlock()
 }
}

export function appendEntry(dir,input={}){
 return appendEntries(dir,[input])[0]
}
