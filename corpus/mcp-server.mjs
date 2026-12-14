#!/usr/bin/env node
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {z} from 'zod'
import {appendEntry,readEntries,verifyCorpus} from './sealed.mjs'
import {packRecall} from './recall.mjs'

const idSchema=z.string().regex(/^[0-9a-f]{64}$/)

function payload(value){
 return {content:[{type:'text',text:JSON.stringify(value,null,2)}]}
}

function publicEntry(entry){
 return {
  id:entry.id,
  at:entry.at,
  provenance:entry.provenance,
  sourceRefs:entry.sourceRefs,
  parents:entry.parents,
  body:entry.body
 }
}

export function createCorpusMcpServer({corpusDir='runtime/corpus',writable=false}={}){
 verifyCorpus(corpusDir)
 const server=new McpServer({name:'bliss-mind-corpus',version:'0.1.0'})

 server.registerTool('remember',{
  title:'Remember a corpus entry',
  description:'Append a provenance-tagged memory entry to the sealed corpus. Disabled unless the server was started writable.',
  inputSchema:{
   body:z.string().min(1),
   provenance:z.enum(['human','machine','mixed']).default('machine'),
   sourceRefs:z.array(z.string().min(1)).default([]),
   parents:z.array(idSchema).default([])
  }
 },args=>{
  if(!writable)throw Error('corpus writes are disabled; start with BLISS_CORPUS_WRITABLE=1 or --writable')
  return payload(appendEntry(corpusDir,args))
 })

 server.registerTool('search',{
  title:'Search the mind corpus',
  description:'Budget-aware lexical recall over sealed memory entries; returns citations and packed context.',
  inputSchema:{
   query:z.string().min(1),
   budgetTokens:z.number().int().positive().max(20000).default(800)
  }
 },({query,budgetTokens})=>{
  const entries=readEntries(corpusDir)
  const packed=packRecall(entries,query,budgetTokens)
  return payload({
   query,
   tokens:packed.tokens,
   citations:packed.citations,
   excerpts:packed.excerpts,
   context:packed.context
  })
 })

 server.registerTool('read',{
  title:'Read a corpus entry',
  description:'Read one sealed memory entry by its entry id/hash.',
  inputSchema:{id:idSchema}
 },({id})=>{
  const entry=readEntries(corpusDir).find(item=>item.id===id)
  if(!entry)throw Error(`entry not found: ${id}`)
  return payload(publicEntry(entry))
 })

 server.registerTool('cite',{
  title:'Format citations',
  description:'Resolve entry ids into compact citation lines with provenance and source references.',
  inputSchema:{ids:z.array(idSchema).min(1).max(20)}
 },({ids})=>{
  const entries=readEntries(corpusDir)
  const byId=new Map(entries.map(entry=>[entry.id,entry]))
  const citations=ids.map(id=>{
   const entry=byId.get(id)
   if(!entry)return {id,resolved:false}
   return {
    id,
    resolved:true,
    citation:`[entry:${id}] ${entry.at} ${entry.provenance} ${entry.sourceRefs.join(', ')} — ${entry.body.slice(0,180)}`
   }
  })
  return payload({citations})
 })

 server.registerTool('list_recent',{
  title:'List recent corpus entries',
  description:'List the newest sealed memory entries, newest first.',
  inputSchema:{limit:z.number().int().positive().max(50).default(10)}
 },({limit})=>payload({entries:readEntries(corpusDir).slice(-limit).reverse().map(publicEntry)}))

 return server
}

export async function startStdioServer({corpusDir=process.env.BLISS_CORPUS_DIR||'runtime/corpus',writable=process.env.BLISS_CORPUS_WRITABLE==='1'||process.argv.includes('--writable')}={}){
 const server=createCorpusMcpServer({corpusDir,writable})
 await server.connect(new StdioServerTransport())
 console.error(`bliss mind corpus MCP ready: ${corpusDir}${writable?' (writable)':''}`)
 return server
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const corpusArg=process.argv.find(arg=>arg.startsWith('--corpus='))
 startStdioServer({corpusDir:corpusArg?corpusArg.slice('--corpus='.length):undefined}).catch(error=>{
  console.error(error.message)
  process.exit(1)
 })
}
