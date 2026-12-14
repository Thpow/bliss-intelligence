import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {verifyCorpus} from '../corpus/sealed.mjs'

const root=new URL('..',import.meta.url).pathname

async function connect(corpusDir,{writable=true}={}){
 const args=['corpus/mcp-server.mjs',`--corpus=${corpusDir}`]
 if(writable)args.push('--writable')
 const transport=new StdioClientTransport({command:process.execPath,args,cwd:root,stderr:'pipe'})
 const client=new Client({name:'generic-test-client',version:'1.0.0'})
 await client.connect(transport)
 return {client,transport}
}

function resultJson(result){
 assert.ok(result.content?.[0]?.text,JSON.stringify(result))
 return JSON.parse(result.content[0].text)
}

test('generic MCP client connects and memory written by one client is found by another',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'bliss-mcp-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const first=await connect(dir)
 t.after(()=>first.client.close())
 const tools=await first.client.listTools()
 assert.deepEqual(tools.tools.map(tool=>tool.name).sort(),['cite','list_recent','read','remember','search'])
 const written=resultJson(await first.client.callTool({name:'remember',arguments:{body:'Cross-assistant memory: the corpus gateway is online.',provenance:'machine',sourceRefs:['test:mcp']}}))
 assert.match(written.id,/^[0-9a-f]{64}$/)
 await first.client.close()

 const second=await connect(dir,{writable:false})
 t.after(()=>second.client.close())
 const found=resultJson(await second.client.callTool({name:'search',arguments:{query:'corpus gateway online',budgetTokens:200}}))
 assert.ok(found.citations.includes(written.id))
 assert.match(found.context,/Cross-assistant memory/)
 const read=resultJson(await second.client.callTool({name:'read',arguments:{id:written.id}}))
 assert.equal(read.provenance,'machine')
 assert.deepEqual(read.sourceRefs,['test:mcp'])
 const cited=resultJson(await second.client.callTool({name:'cite',arguments:{ids:[written.id]}}))
 assert.equal(cited.citations[0].resolved,true)
 const recent=resultJson(await second.client.callTool({name:'list_recent',arguments:{limit:5}}))
 assert.equal(recent.entries[0].id,written.id)
 assert.deepEqual(verifyCorpus(dir).count,1)
 await second.client.close()
})

test('MCP corpus writes are read-only by default',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'bliss-mcp-ro-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const connection=await connect(dir,{writable:false})
 t.after(()=>connection.client.close())
 const result=await connection.client.callTool({name:'remember',arguments:{body:'should not write'}})
 assert.equal(result.isError,true)
 assert.match(result.content[0].text,/writes are disabled/)
 assert.equal(verifyCorpus(dir).count,0)
 await connection.client.close()
})
