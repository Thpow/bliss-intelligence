import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const root=dirname(fileURLToPath(import.meta.url))
const runtimeDir=join(root,'runtime')
const feedDir=join(root,'vault','feed')
const statePath=join(runtimeDir,'pulse-state.json')
const seenPath=join(runtimeDir,'feed-seen.json')
const agent={'User-Agent':'Meridian/1.0 local research'}

export const topics=[
  'multi-agent orchestration patterns',
  'agent persistent memory and knowledge graphs',
  'obsidian vaults as agent memory',
  'mem0-style memory layers for agents',
  'MCP servers and tool ecosystems',
  'agentic coding evaluation benchmarks',
  'small local models routing and fallback',
  'geospatial alternative data for trading',
  'prediction-market signals for research',
  'event-driven backtesting design',
  'LLM cost routing and model cascades',
  'agent communication over slack and discord',
  'self-improving agent loops and RSI safety bounds',
  'financial newsletter automation',
  'trading desk risk gates',
  'vectorless retrieval with wikilink graphs',
  'browser-use agents for research',
  'swarm and task-queue design',
  'paper-trading harnesses',
  'open-source trading agents',
  'agent observability and tracing',
  'private local-first infrastructure',
  'options theory generation',
  'structured agent handoffs',
  'eval-driven prompt design',
  'small-model tool calling',
  'paid newsletter growth and retention',
  'embeddable widget distribution channels',
  'developer tool pricing and packaging',
  'micro-saas validation without code',
  'backtesting research productization',
  'weekly memo products and subscriber retention'
]

const phrases=['large language model agents','retrieval augmented generation','multi agent systems','language model tool use','agent memory','algorithmic trading']
const tags=['ai','llm','agents','webdev','opensource','devops','productivity','saas','rust','javascript']

const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/,'')
const titleOf=s=>(s||'Untitled').replace(/\s+/g,' ').trim()

export async function fetchSignals(){
  const day=Math.floor(Date.now()/864e5)
  const groups=Math.ceil(topics.length/5)
  const keywords=topics.filter((_,i)=>i%groups===day%groups).map(t=>t.split(' ').slice(0,3).join(' '))
  const wanted=[phrases[day%phrases.length],phrases[(day+1)%phrases.length]]
  const items=[]
  const jobs=keywords.map(async kw=>{
    const res=await fetch(`https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(kw)}&tags=story&hitsPerPage=6`,{headers:agent,signal:AbortSignal.timeout(12000)})
    if(!res.ok)throw Error(`HN: ${res.status}`)
    for(const h of (await res.json()).hits||[])
      items.push({id:`hn:${h.objectID}`,title:titleOf(h.title),url:h.url||`https://news.ycombinator.com/item?id=${h.objectID}`,source:'hn',points:h.points||0,date:h.created_at})
  })
  jobs.push(...wanted.map(async phrase=>{
    const res=await fetch(`https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent('"'+phrase+'"')}&start=0&max_results=4&sortBy=submittedDate&sortOrder=descending`,{headers:agent,signal:AbortSignal.timeout(12000)})
    if(!res.ok)throw Error(`arXiv: ${res.status}`)
    const xml=await res.text()
    for(const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)){
      const e=m[1],id=e.match(/<id>([^<]+)<\/id>/)?.[1],title=titleOf(e.match(/<title>([\s\S]*?)<\/title>/)?.[1])
      if(id&&title)items.push({id:`arxiv:${id.split('/abs/')[1]||id}`,title,url:id,source:'arxiv',points:null,date:e.match(/<published>([^<]+)<\/published>/)?.[1]})
    }
  }))
  jobs.push((async()=>{
    const res=await fetch('https://lobste.rs/hottest.json',{headers:agent,signal:AbortSignal.timeout(12000)})
    if(!res.ok)throw Error(`Lobsters: ${res.status}`)
    for(const p of (await res.json()).slice(0,8))
      items.push({id:`lobsters:${p.short_id}`,title:titleOf(p.title),url:p.url||p.comments_url,source:'lobsters',points:p.score||0,date:p.created_at})
  })())
  jobs.push(...[tags[day%tags.length],tags[(day+4)%tags.length]].map(async tag=>{
    const res=await fetch(`https://dev.to/api/articles?tag=${tag}&top=7&per_page=6`,{headers:agent,signal:AbortSignal.timeout(12000)})
    if(!res.ok)throw Error(`DEV ${tag}: ${res.status}`)
    for(const p of await res.json())
      items.push({id:`devto:${p.id}`,title:titleOf(p.title),url:p.url,source:`dev.to/${tag}`,points:p.public_reactions_count||0,date:p.published_at})
  }))
  const settled=await Promise.allSettled(jobs)
  const errors=settled.filter(s=>s.status==='rejected').map(s=>String(s.reason?.message||s.reason))
  const dedup=new Map()
  for(const it of items)if(it.id&&it.title&&!dedup.has(it.id))dedup.set(it.id,it)
  return {items:[...dedup.values()],errors}
}

export function fileSignals(items,topic){
  mkdirSync(feedDir,{recursive:true})
  mkdirSync(runtimeDir,{recursive:true})
  const seen=existsSync(seenPath)?JSON.parse(readFileSync(seenPath,'utf8')):[]
  const known=new Set(seen)
  const newItems=[],feedNoteNames=[]
  for(const it of items){
    if(known.has(it.id))continue
    known.add(it.id)
    seen.push(it.id)
    const title=titleOf(it.title)
    const short=(it.id.split(':').slice(1).join(':')||'item').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')
    const name=`${slug(title)||'signal'}-${short}.md`
    writeFileSync(join(feedDir,name),[
      `# ${title}`,'',
      '[[Meridian]] [[Feed]] [[Mission control]]','',
      `source: ${it.source}`,`url: ${it.url}`,`points: ${it.points??''}`,`date: ${it.date||''}`,'',
      `Filed by pulse.mjs on ${new Date().toISOString()} as a fresh ${it.source} signal for the "${topic}" research loop.`,''
    ].join('\n'))
    newItems.push(it)
    feedNoteNames.push(name)
  }
  writeFileSync(seenPath,JSON.stringify(seen.slice(-5000)))
  const byDate=(a,b)=>(b.date||'').localeCompare(a.date||'')
  const pool=[...newItems.sort(byDate),...items.filter(i=>!newItems.includes(i)).sort(byDate)]
  const fresh=pool.slice(0,3).map(i=>titleOf(i.title))
  const brief=(`Research pulse: ${topic}.`+(fresh.length?` Fresh signals: ${fresh.join(' / ')}`:'')).slice(0,500)
  return {newItems,topic,brief,feedNoteNames}
}

export function nextTopic(){
  mkdirSync(runtimeDir,{recursive:true})
  const state=existsSync(statePath)?JSON.parse(readFileSync(statePath,'utf8')):{topicIndex:0,lastRun:null,runs:0}
  const topic=topics[state.topicIndex%topics.length]
  writeFileSync(statePath,JSON.stringify({topicIndex:(state.topicIndex+1)%topics.length,lastRun:new Date().toISOString(),runs:(state.runs||0)+1}))
  return topic
}

export async function pulse(){
  const topic=nextTopic()
  const {items,errors}=await fetchSignals()
  const {newItems,brief,feedNoteNames}=fileSignals(items,topic)
  return {topic,brief,newCount:newItems.length,feedNoteNames,errors}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  pulse().then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e.message);process.exitCode=1})
