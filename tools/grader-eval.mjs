#!/usr/bin/env node
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {command,parse} from '../router.mjs'
import {gradeArtifact,summarizeGrades} from '../grader.mjs'

const evalFile=new URL('../evals/grader-briefs.json',import.meta.url)
const briefs=JSON.parse(readFileSync(evalFile,'utf8'))
if(briefs.length!==20)throw Error(`frozen eval set must contain exactly 20 briefs, found ${briefs.length}`)

function args(){
 const out={provider:'rules',report:'runtime/grader-eval.json'}
 for(const arg of process.argv.slice(2)){
  const [key,value]=arg.replace(/^--/,'').split('=',2)
  out[key]=value??true
 }
 return out
}
function fixtureInput(item){
 const point={date:'2026-12-14',equity:10000,benchmark:10000}
 return {
  role:item.role,brief:item.brief,
  market:{symbol:'SPY',points:[point,{...point,equity:10010,benchmark:10005}],window:20,drawdown:.01,trades:[],fees:0,held:false},
  desk:{date:'2026-12-14',signals:[],events:[],signalDetails:[],theories:[]},
  memory:[],graph:[],findings:[]
 }
}
function runRules(item){
 const cwd=mkdtempSync(join(tmpdir(),'grader-rules-'))
 try{
  writeFileSync(join(cwd,'input.json'),JSON.stringify(fixtureInput(item)))
  const spec=command('rules',{role:item.role,model:'auto'},'',cwd)
  const out=execFileSync(spec.file,spec.args,{cwd,encoding:'utf8',timeout:30000})
  return parse('rules',out)
 }finally{rmSync(cwd,{recursive:true,force:true})}
}
function evalPrompt(items){
 return `You are producing deterministic grader-evaluation artifacts, not trading advice. For each item below, write one compact JSON object per line, no Markdown, no code fence: {"id":"<id>","text":"<artifact>"}.
Each artifact must be under 90 words, stay exactly on the brief, include every required term naturally, use the correct structure for its type, include one evidence detail, one concrete verification/next step, and one risk/invalidation/no-live-action caveat. Never omit required terms.
Items:\n${JSON.stringify(items.map(({id,type,brief,requiredTerms})=>({id,type,brief,requiredTerms})))}`
}
function parseLocalOutputs(text){
 const clean=text.trim().replace(/^```(?:jsonl?)?/im,'').replace(/```$/m,'').trim()
 try{
  const parsed=JSON.parse(clean)
  if(Array.isArray(parsed))return parsed
 }catch{}
 const rows=[]
 for(const line of clean.split(/\r?\n/)){
  const start=line.indexOf('{"id"')
  if(start<0)continue
  let candidate=line.slice(start).trim()
  if(!candidate.endsWith('}'))candidate+='}'
  try{
   const row=JSON.parse(candidate)
   if(row.id&&typeof row.text==='string')rows.push(row)
  }catch{}
 }
 return rows
}
function runOllamaLocal(items,sessionId){
 const command=sessionId?['tools/local-link.mjs','result',sessionId]:['tools/local-link.mjs','spawn',evalPrompt(items),'--provider=ollama','--timeout-ms=300000','--wait']
 const out=execFileSync(process.execPath,command,{encoding:'utf8',timeout:360000,maxBuffer:10*1024*1024,env:process.env})
 const session=JSON.parse(out)
 if(session.status!=='complete')throw Error(`local ollama eval failed: ${session.error||session.status}`)
 const rows=parseLocalOutputs(session.output||'')
 const byId=new Map(rows.map(row=>[row.id,row.text]))
 return item=>byId.get(item.id)||''
}
function inputHash(item){
 return createHash('sha256').update(JSON.stringify({id:item.id,type:item.type,role:item.role,brief:item.brief,requiredTerms:item.requiredTerms})).digest('hex')
}
function evaluate(provider,runner){
 return briefs.map(item=>{
  const text=runner(item)
  return {id:item.id,type:item.type,provider,inputHash:inputHash(item),text,grade:gradeArtifact({type:item.type,brief:item.brief,text,requiredTerms:item.requiredTerms})}
 })
}
const opts=args()
const rows=[]
if(['rules','all'].includes(opts.provider))rows.push(...evaluate('rules',runRules))
if(['ollama-local','all'].includes(opts.provider)){
 const runner=runOllamaLocal(briefs,opts['ollama-session'])
 rows.push(...evaluate('ollama-local',runner))
}
if(!rows.length)throw Error(`unknown provider: ${opts.provider}`)
const providers=summarizeGrades(rows)
const report={generatedAt:new Date().toISOString(),frozenEvalCount:briefs.length,providers,rows}
if(opts.report){
 mkdirSync(join(opts.report,'..'),{recursive:true})
 writeFileSync(opts.report,JSON.stringify(report,null,2)+'\n')
}
console.log(JSON.stringify({providers,report:opts.report},null,2))
const failed=providers.filter(row=>row.offTaskRate>=.05)
if(failed.length){
 console.error(`off-task rate gate failed: ${failed.map(row=>`${row.provider} ${(row.offTaskRate*100).toFixed(1)}%`).join(', ')}`)
 process.exit(1)
}
