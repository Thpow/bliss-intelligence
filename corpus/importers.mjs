import {execFileSync} from 'node:child_process'
import {existsSync,readdirSync,readFileSync,realpathSync,statSync} from 'node:fs'
import {basename,isAbsolute,join,relative,resolve} from 'node:path'
import {appendEntries,readEntries} from './sealed.mjs'
import {markdownFiles} from './living.mjs'

const provenances=new Set(['human','machine','mixed'])

function inputFiles(inputs,extensions){
 const list=Array.isArray(inputs)?inputs:[inputs]
 const files=[]
 for(const input of list.filter(Boolean)){
  const path=resolve(String(input))
  if(!existsSync(path))throw Error(`capture input not found: ${input}`)
  const stat=statSync(path)
  if(stat.isDirectory()){
   const walk=dir=>{
    for(const item of readdirSync(dir,{withFileTypes:true})){
     const child=join(dir,item.name)
     if(item.isDirectory())walk(child)
     else if(item.isFile()&&extensions.some(ext=>item.name.toLowerCase().endsWith(ext)))files.push(child)
    }
   }
   walk(path)
  }else if(stat.isFile())files.push(path)
 }
 return files.sort()
}

function messageText(value){
 if(typeof value==='string')return value
 if(Array.isArray(value))return value.map(part=>messageText(part?.text??part?.content??part)).filter(Boolean).join('\n')
 if(value&&typeof value==='object'){
  if(typeof value.text==='string')return value.text
  if(Array.isArray(value.parts))return messageText(value.parts)
  if(Array.isArray(value.content))return messageText(value.content)
  if(typeof value.content==='string')return value.content
 }
 return ''
}

function containsToolResult(value){
 if(Array.isArray(value))return value.some(containsToolResult)
 if(value&&typeof value==='object'){
  if(value.type==='tool_result'||value.type==='function_call_output'||value.tool_use_result)return true
  return containsToolResult(value.content)||containsToolResult(value.parts)||containsToolResult(value.message)
 }
 return false
}

function normalizeTime(value){
 if(value instanceof Date)return value.toISOString()
 if(typeof value==='number'&&Number.isFinite(value)){
  return new Date(value>1e12?value:value*1000).toISOString()
 }
 if(typeof value==='string'&&value.trim()){
  if(/^\d+(\.\d+)?$/.test(value.trim()))return normalizeTime(Number(value))
  const parsed=Date.parse(value)
  if(!Number.isNaN(parsed))return new Date(parsed).toISOString()
 }
 throw Error('capture record has no valid original timestamp')
}

function roleProvenance(role){
 const normalized=String(role||'').toLowerCase()
 if(/human|user|operator|owner/.test(normalized))return 'human'
 if(/mixed/.test(normalized))return 'mixed'
 return 'machine'
}

function normalizeRecord(source,record){
 if(!record||typeof record!=='object')throw Error('record must be an object')
 if(typeof record.id!=='string'||!record.id.trim())throw Error('record id must be a non-empty string')
 if(typeof record.body!=='string'||!record.body.trim())throw Error('record body must be a non-empty string')
 if(!provenances.has(record.provenance))throw Error(`record provenance must be human, machine or mixed: ${record.id}`)
 return {
  id:record.id.trim(),
  at:normalizeTime(record.at),
  body:record.body,
  provenance:record.provenance,
  sourceRefs:[...new Set(record.sourceRefs||[])]
 }
}

function sameVersion(entry,record,importRef){
 return entry.body===record.body&&entry.at===record.at&&entry.provenance===record.provenance&&
  JSON.stringify([...entry.sourceRefs].sort())===JSON.stringify([...record.sourceRefs,importRef].sort())
}

export function importRecords(corpusDir,source,records){
 const entries=readEntries(corpusDir)
 const byImportRef=new Map()
 for(const entry of entries){
  for(const ref of entry.sourceRefs||[])if(ref.startsWith(`import:${source}:`))byImportRef.set(ref,entry)
 }
 const result={source,imported:0,revised:0,skipped:0,errors:[],entries:[]}
 const seen=new Set()
 const pending=[]
 for(const raw of records||[]){
  let record
  try{record=normalizeRecord(source,raw)}catch(error){
   result.errors.push(error.message)
   continue
  }
  if(seen.has(record.id)){
   result.errors.push(`duplicate external id skipped: ${record.id}`)
   continue
  }
  seen.add(record.id)
  const importRef=`import:${source}:${record.id}`
  const previous=byImportRef.get(importRef)
  if(previous&&sameVersion(previous,record,importRef)){
   result.skipped++
   continue
  }
  pending.push({record,previous,input:{
   body:record.body,
   provenance:record.provenance,
   at:record.at,
   sourceRefs:[importRef,...record.sourceRefs],
   parents:previous?[previous.id]:[]
  }})
 }
 if(pending.length){
  try{
   const added=appendEntries(corpusDir,pending.map(item=>item.input))
   for(const [index,item] of pending.entries()){
    result[item.previous?'revised':'imported']++
    result.entries.push(added[index].id)
   }
  }catch(error){
   result.errors.push(error.message)
  }
 }
 return result
}

function sortedRecords(records){
 return records.map(record=>({...record,at:normalizeTime(record.at)})).sort((a,b)=>a.at.localeCompare(b.at))
}

export function sessionLogRecords(inputs,source){
 const records=[]
 for(const file of inputFiles(inputs,['.jsonl','.json','.log'])){
  readFileSync(file,'utf8').split(/\r?\n/).forEach((line,index)=>{
   if(!line.trim())return
   let item
   try{item=JSON.parse(line)}catch{return}
   const container=item.message||item.payload||item
   const role=container.role||container.type||item.role||item.type
   const content=container.content??container.text??item.content??item.text
   const body=messageText(content)
   const toolOutput=containsToolResult(content)||containsToolResult(container)||containsToolResult(item)
   const at=item.timestamp||item.created_at||item.createdAt||container.timestamp||container.created_at
   if(!body.trim()||!at)return
   const id=item.uuid||item.id||container.uuid||container.id||`${file}:${index+1}`
   records.push({
    id:String(id),
    at,
    body,
    provenance:toolOutput?'machine':roleProvenance(role),
    sourceRefs:[`capture:${source}`,`file:${file}`]
   })
  })
 }
 return sortedRecords(records)
}

function chatGptRecords(data,file){
 const records=[]
 const conversations=Array.isArray(data)?data:(data.conversations||[data])
 for(const conversation of conversations){
  if(!conversation||typeof conversation!=='object')continue
  const conversationId=conversation.id||conversation.uuid||conversation.conversation_id||basename(file)
  if(conversation.mapping&&typeof conversation.mapping==='object'){
   for(const [nodeId,node] of Object.entries(conversation.mapping)){
    const message=node?.message
    if(!message)continue
    const body=messageText(message.content?.parts??message.content)
    const at=message.create_time||message.update_time
    if(!body.trim()||!at)continue
    records.push({
     id:`${conversationId}:${message.id||nodeId}`,
     at,
     body,
     provenance:roleProvenance(message.author?.role),
     sourceRefs:['capture:web-chat',`file:${file}`,`conversation:${conversationId}`]
    })
   }
  }
  const messages=conversation.chat_messages||conversation.messages||conversation.chatHistory||conversation.conversation||conversation.turns||(Array.isArray(conversation)?conversation:[])
  if(Array.isArray(messages)){
   messages.forEach((message,index)=>{
    if(!message||typeof message!=='object')return
    const body=message.text||messageText(message.content)||messageText(message.parts)||messageText(message.message)
    const at=message.created_at||message.createdAt||message.timestamp||message.sent_at||message.create_time||message.createTime||message.updateTime||message.time
    if(!body.trim()||!at)return
    records.push({
     id:String(message.id||message.uuid||`${conversationId}:${index}`),
     at,
     body,
     provenance:roleProvenance(message.sender||message.role||message.author?.role),
     sourceRefs:['capture:web-chat',`file:${file}`,`conversation:${conversationId}`]
    })
   })
  }
 }
 return records
}

export function webChatRecords(inputs){
 const records=[]
 for(const file of inputFiles(inputs,['.json'])){
  try{records.push(...chatGptRecords(JSON.parse(readFileSync(file,'utf8')),file))}catch{}
 }
 return sortedRecords(records)
}

function frontmatter(text){
 const block=text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
 if(!block)return {}
 const attrs={}
 for(const line of block[1].split(/\r?\n/)){
  const match=line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
  if(match)attrs[match[1].toLowerCase()]=match[2].trim().replace(/^['"]|['"]$/g,'')
 }
 return attrs
}

function noteProvenance(file,attrs,body=''){
 if(provenances.has(attrs.provenance))return attrs.provenance
 const path=file.replace(/\\/g,'/').toLowerCase()
 if(path.includes('/corpus/'))return 'mixed'
 if(path.includes('/feed/')||path.includes('/agents/')||path.includes('/outlets/')||path.includes('/graphify/'))return 'machine'
 if(/auto-maintained|auto-generated|machine-generated/i.test(body))return 'machine'
 return 'human'
}

function gitFileMetadata(vaultDir){
 const empty={dates:new Map(),modified:new Set()}
 let root
 try{
  root=execFileSync('git',['-C',vaultDir,'rev-parse','--show-toplevel'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
 }catch{return empty}
 const scope=relative(root,resolve(vaultDir))||'.'
 const dates=new Map()
 try{
  const log=execFileSync('git',['-C',root,'log','--format=%aI','--name-only','--',scope],{encoding:'utf8',maxBuffer:64<<20,stdio:['ignore','pipe','ignore']})
  let current=null
  for(const line of log.split(/\r?\n/)){
   if(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(line)){
    current=line
   }else if(line.trim()&&current){
    const file=resolve(root,line.trim())
    if(!dates.has(file))dates.set(file,current)
   }
  }
 }catch{}
 const modified=new Set()
 try{
  for(const line of execFileSync('git',['-C',root,'ls-files','-m','--',scope],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).split(/\r?\n/)){
   if(line.trim())modified.add(resolve(root,line.trim()))
  }
 }catch{}
 return {dates,modified}
}

function stableNotePath(file){
 const canonical=realpathSync(file)
 const rel=relative(process.cwd(),canonical)
 const portable=rel&&!rel.startsWith('..')&&!isAbsolute(rel)?rel:canonical
 return portable.replace(/\\/g,'/')
}

export function obsidianRecords(vaultDir){
 const records=[]
 const git=gitFileMetadata(vaultDir)
 for(const file of markdownFiles(vaultDir)){
  const body=readFileSync(file,'utf8')
  if(!body.trim())continue
  const absolute=resolve(file)
  const stable=stableNotePath(file)
  const stat=statSync(file)
  const attrs=frontmatter(body)
  const dateHeading=body.match(/^##\s+((?:19|20)\d\d-\d\d-\d\d(?:[T ]\d{1,2}:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)?)?)/m)?.[1]
  const gitDate=git.modified.has(absolute)?null:git.dates.get(absolute)
  const at=attrs.updated||attrs.created||attrs.date||dateHeading||gitDate||stat.mtime
  records.push({
   id:stable,
   at,
   body,
   provenance:noteProvenance(stable,attrs,body),
   sourceRefs:['capture:obsidian',`file:${stable}`]
  })
 }
 return sortedRecords(records)
}

export function importObsidianVault(corpusDir,vaultDir){
 return importRecords(corpusDir,'obsidian',obsidianRecords(vaultDir))
}

export function watchObsidianVault(corpusDir,vaultDir,{intervalMs=2000,onError=()=>{},onImport=()=>{}}={}){
 let running=false
 const tick=()=>{
  if(running)return
  running=true
  try{onImport(importObsidianVault(corpusDir,vaultDir))}catch(error){onError(error)}finally{running=false}
 }
 tick()
 const timer=setInterval(tick,intervalMs)
 return {stop:()=>clearInterval(timer),timer}
}

export function gitHistoryRecords(repoDir,{maxCount}={}){
 const args=['log','--reverse','--pretty=format:%H%x1f%aI%x1f%an%x1f%B%x1e']
 if(maxCount)args.splice(1,0,`--max-count=${maxCount}`)
 const text=execFileSync('git',args,{cwd:repoDir,encoding:'utf8',maxBuffer:64<<20})
 const records=[]
 for(const chunk of text.split('\x1e')){
  const trimmed=chunk.trim()
  if(!trimmed)continue
  const [hash,at,author,...bodyParts]=trimmed.split('\x1f')
  const body=bodyParts.join('\x1f').trim()
  if(!hash||!at||!body)continue
  const machine=/devin|bot|agent|automation/i.test(author||'')
  records.push({
   id:hash,
   at,
   body:`${body}\n\ncommit: ${hash}\nauthor: ${author}`,
   provenance:machine?'machine':'human',
   sourceRefs:['capture:git',`repo:${resolve(repoDir)}`,`commit:${hash}`]
  })
 }
 return sortedRecords(records)
}

export function slackExportRecords(inputs){
 const records=[]
 for(const file of inputFiles(inputs,['.json'])){
  let data
  try{data=JSON.parse(readFileSync(file,'utf8'))}catch{continue}
  const messages=Array.isArray(data)?data:data.messages
  if(!Array.isArray(messages))continue
  for(const [index,message] of messages.entries()){
   const body=message?.text||messageText(message?.content)
   const at=message?.ts||message?.timestamp||message?.created_at
   if(!body?.trim()||!at)continue
   const channel=message.channel||'unknown'
   const id=message.client_msg_id||`${channel}:${message.ts||`${file}:${index}`}`
   records.push({
    id:String(id),
    at,
    body,
    provenance:message.bot_id||message.subtype==='bot_message'?'machine':'human',
    sourceRefs:['capture:slack',`file:${file}`,message.channel?`channel:${message.channel}`:'channel:unknown']
   })
  }
 }
 return sortedRecords(records)
}
