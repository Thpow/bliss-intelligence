import {readdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs'

const STOP=new Set('the and for with from this that have been were are was not but all can has had its into their there which when will would about after over under between other these those project sessions session devin summary excerpt details message phase implementation completed added fixed file files code using used also more than each such then them they your filed pulse loop signal fresh research'.split(' '))

const termsOf=text=>new Set((text.toLowerCase().match(/[a-z][a-z0-9]{4,}/g)||[]).filter(t=>!STOP.has(t)))
const agentNote=/^[\p{L}\p{N}][\p{L}\p{N} _()-]*-[a-f0-9]{8}-[a-f0-9]{3}$/u

function load(folder,filter){
  if(!readdirSyncSafe(folder))return []
  return readdirSyncSafe(folder).filter(f=>f.endsWith('.md')&&(!filter||filter(f.slice(0,-3))))
    .map(f=>({name:f.slice(0,-3),f,text:readFileSync(`${folder}/${f}`,'utf8'),folder}))
}
const readdirSyncSafe=d=>{try{return readdirSync(d)}catch{return null}}

export function relate(folder='vault/corpus',topN=3,minShared=6){
  const docs=load(folder)
  docs.forEach(d=>d.terms=termsOf(d.text))
  // Vault Notebook notes act as cross-cluster anchors (link targets only).
  const anchors=load('vault',n=>!agentNote.test(n)&&!['Signals digest'].includes(n))
  anchors.forEach(a=>a.terms=termsOf(a.text))
  let touched=0
  const write=(d,text)=>{writeFileSync(`${d.folder}/${d.f}.tmp`,text);renameSync(`${d.folder}/${d.f}.tmp`,`${d.folder}/${d.f}`);touched++}
  for(const d of docs){
    const within=docs.filter(o=>o!==d).map(o=>({o,s:shared(d,o)})).filter(x=>x.s>=minShared)
      .sort((a,b)=>b.s-a.s).slice(0,topN)
    const across=anchors.map(a=>({o:a,s:shared(d,a)})).filter(x=>x.s>=3)
      .sort((a,b)=>b.s-a.s).slice(0,2)
    const body=d.text.replace(/\n?<!-- related -->[\s\S]*$/,'')
    const picks=[...within,...across]
    const next=picks.length?body+`\n<!-- related -->\n## Related\n${picks.map(x=>`- [[${x.o.name}]]`).join('\n')}\n`:body
    if(next!==d.text)write(d,next)
  }
  return touched
}
const shared=(a,b)=>{let s=0;for(const t of b.terms)if(a.terms.has(t))s++;return s}

// Feed items are title-thin, so outlets match on curated keyword hints.
const outletHints={
  'signal-brief':'newsletter email paid subscription catalyst geopolitical market analysis daily brief',
  'replay-pro':'backtest backtesting replay simulation historical strategy tool research',
  'atlas-api':'map embed embeddable widget api geospatial data visualization developer',
  'desk-kit':'template templates skill skills agent agents setup kit prompts workflow',
  'risk-memo':'risk memo weekly drawdown exposure hedge defensive warning',
  'shuffle-calc':'calculator crafting auction gold gaming enchanting tailoring companion'}

export function relateFeed(folder='vault/feed'){
  const anchors=Object.entries(outletHints).map(([id,hint])=>({name:id,terms:termsOf(hint)}))
  const docs=load(folder)
  let touched=0
  for(const d of docs){
    d.terms=termsOf(d.text.split('\n').slice(0,2).join(' '))
    const picks=anchors.map(a=>({o:a,s:shared(d,a)})).filter(x=>x.s>=1)
      .sort((a,b)=>b.s-a.s).slice(0,2)
    const body=d.text.replace(/\n?<!-- outlets -->[\s\S]*$/,'')
    const next=picks.length?body+`\n<!-- outlets -->\n## Relevant outlets\n${picks.map(x=>`- [[${x.o.name}]]`).join('\n')}\n`:body
    if(next!==d.text){writeFileSync(`${d.folder}/${d.f}.tmp`,next);renameSync(`${d.folder}/${d.f}.tmp`,`${d.folder}/${d.f}`);touched++}
  }
  return touched
}
