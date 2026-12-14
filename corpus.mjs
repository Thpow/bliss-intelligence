import {existsSync,readFileSync,writeFileSync,readdirSync,statSync,mkdirSync,unlinkSync,renameSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=dirname(fileURLToPath(import.meta.url))
const corpusDir=join(root,'vault','corpus')
const manifestPath=join(root,'runtime','corpus-manifest.json')
const wolc=dirname(root)
const summaries=process.env.APPDATA?join(process.env.APPDATA,'devin','cli','summaries'):join(root,'..','..','AppData','Roaming','devin','cli','summaries')
const LINKS='[[Meridian]] [[Mission control]]'
const LEAK=/(xox[abp]|xapp)-|sk-[a-z0-9][a-z0-9_-]{14,}|-----BEGIN|(?:secret|token|signing)[\w .-]{0,25}[:=]\s*['"]?[a-z0-9_+/=.-]{16,}/i
const NOTE_LIMIT=15000,SESSION_CLIP=1500,FILE_CLIP=1200
const SKIP_DIRS=new Set(['_analysis','meridian','node_modules','.git','pgsql','wip-backup','dist','shots','test-results','target','graphify-out'])
const NAME_OK=/^[\p{L}\p{N}][\p{L}\p{N} _()-]{0,89}$/u

const pad=n=>String(n).padStart(2,'0')
const day=t=>{const d=new Date(t);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`}
const section=(text,name)=>(text.split('## '+name)[1]||'').split('\n##')[0].replace(/^[^\n]*\n/,'')
const clip=(text,n)=>text.length<=n?text:text.slice(0,n).replace(/\s+\S*$/,'')+'…'
const clean=text=>text.replace(/\0/g,'').replace(/\[\[/g,'[ [').replace(/[ \t]+$/gm,'').trim()
const tidy=raw=>{const t=raw.replace(/[^\p{L}\p{N} _()-]/gu,' ').replace(/\s+/g,' ').trim();return(/^[\p{L}\p{N}]/u.test(t)?t:'Note '+t).slice(0,90).trim()||'Note'}
const stat=p=>{try{return statSync(p)}catch{return null}}

// Best-effort summary: a literal <summary> block, else the "continuing work"
// preamble (Summary: ...), else the first user turn of the raw transcript.
const digest=text=>{
  let body=''
  const open=text.match(/(?:^|\n)[ \t]*<summary>[ \t]*\r?\n/)
  if(open)body=text.slice(open.index+open[0].length).split(/<\/summary>|\r?\n=== MESSAGE/)[0]
  if(!body.trim())body=(text.slice(0,400000).match(/\nSummary:[ \t]*\r?\n([\s\S]*?)(?=\r?\n=== MESSAGE|$)/)||[])[1]||''
  if(!body.trim())body=(text.match(/=== MESSAGE \d+ - User ===[ \t]*\r?\n([\s\S]*?)(?=\r?\n=== MESSAGE|$)/)||[])[1]||''
  if(!body.trim())return''
  const overview=section(body,'Overview').trim(),details=section(body,'Key Details').trim()
  return clip(clean(overview?[overview,details].filter(Boolean).join('\n\n'):body),SESSION_CLIP)
}
const oneLine=excerpt=>{
  const line=excerpt.split('\n').map(l=>l.trim()).find(l=>l.length>15&&!/^(#|>|\d+\.\s|[-*]\s)/.test(l))
    ||excerpt.split('\n').find(l=>l.trim().length>3)||''
  return clip(line.replace(/^[#>*\-\s\d.]+/,'').replace(/[*_`]/g,'').replace(/\s+/g,' ').trim(),140)||'session excerpt'
}

const sessionNotes=()=>{
  const notes=[],skipped=[]
  const items=[]
  if(existsSync(summaries))for(const f of readdirSync(summaries,{withFileTypes:true})){
    if(!f.isFile()||!f.name.endsWith('.md'))continue
    const path=join(summaries,f.name),st=stat(path)
    if(!st)continue
    let text=''
    try{text=readFileSync(path,'utf8')}catch{skipped.push(path);continue}
    if(LEAK.test(text)){skipped.push(path);continue}
    const excerpt=digest(text)
    if(!excerpt){skipped.push(path);continue}
    items.push({path,mtimeMs:st.mtimeMs,id:f.name.replace(/\.md$/,'').replace(/^history_/,'').slice(0,8),
      date:day(st.mtimeMs),mon:day(st.mtimeMs).slice(0,7),excerpt,one:oneLine(excerpt)})
  }
  const months=new Map()
  for(const s of items.sort((a,b)=>a.mtimeMs-b.mtimeMs||a.id.localeCompare(b.id))){
    if(!months.has(s.mon))months.set(s.mon,[])
    months.get(s.mon).push(s)
  }
  for(const mon of[...months.keys()].sort()){
    const base=tidy('Devin sessions '+mon),groups=[[]],sizes=[0]
    for(const s of months.get(mon)){
      const need=s.excerpt.length+s.one.length+110
      if(groups.at(-1).length&&sizes.at(-1)+need>NOTE_LIMIT-160){groups.push([]);sizes.push(0)}
      groups.at(-1).push(s)
      sizes[sizes.length-1]+=need
    }
    groups.forEach((g,i)=>{
      const name=i?`${base} pt${i+1}`:base
      let text=`${LINKS}\n\n# ${name}\n`,d=''
      for(const s of g){
        if(s.date!==d){text+=`\n## ${s.date}\n`;d=s.date}
        text+=`- ${s.id}: ${s.one}\n\n<details><summary>${s.id} session excerpt</summary>\n\n${s.excerpt}\n\n</details>\n`
      }
      notes.push({name,text,sources:Object.fromEntries(g.map(s=>[s.path,s.mtimeMs]))})
    })
  }
  return{notes,skipped}
}

const projectNotes=()=>{
  const notes=[],skipped=[]
  for(const d of readdirSync(wolc,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
    if(!d.isDirectory()||SKIP_DIRS.has(d.name))continue
    const dir=join(wolc,d.name),paths=[]
    const push=p=>{const st=stat(p);if(st?.isFile()&&st.size<=120*1024)paths.push(p)}
    for(const f of['README.md','AGENTS.md','RESEARCH.md'])push(join(dir,f))
    try{for(const e of readdirSync(join(dir,'docs'),{withFileTypes:true}).filter(e=>e.isFile()&&e.name.endsWith('.md')).map(e=>e.name).sort().slice(0,30))push(join(dir,'docs',e))}catch{}
    if(d.name==='sas-geo-intelligence'){
      try{for(const e of readdirSync(join(dir,'trading-desk','theories'),{withFileTypes:true}).filter(e=>e.isFile()&&e.name.endsWith('.md')).map(e=>e.name).sort())push(join(dir,'trading-desk','theories',e))}catch{}
      push(join(dir,'trading-desk','intelligence','latest.md'))
    }
    const parts=[],sources={}
    for(const p of paths){
      let text=''
      try{text=readFileSync(p,'utf8')}catch{skipped.push(p);continue}
      if(LEAK.test(text)){skipped.push(p);continue}
      const excerpt=clean(text)
      if(!excerpt){skipped.push(p);continue}
      sources[p]=stat(p).mtimeMs
      parts.push({rel:p.slice(dir.length+1).replaceAll('\\','/'),excerpt})
    }
    if(!parts.length)continue
    const name=tidy('Project '+d.name)
    let text=`${LINKS}\n\n# ${name}\n\nSources in \`${dir.replaceAll('\\','/')}\`:\n`+parts.map(p=>`- ${p.rel}`).join('\n')+'\n'
    const head=Math.max(...parts.map(p=>p.rel.length))+9
    const room=Math.max(150,Math.floor((NOTE_LIMIT-60-text.length-head*parts.length)/parts.length))
    for(const p of parts)text+=`\n## ${p.rel}\n\n${clip(p.excerpt,Math.min(FILE_CLIP,room))}\n`
    notes.push({name,text:text.slice(0,NOTE_LIMIT),sources})
  }
  return{notes,skipped}
}

export async function buildCorpus(){
  mkdirSync(corpusDir,{recursive:true})
  mkdirSync(dirname(manifestPath),{recursive:true})
  const ses=sessionNotes(),pro=projectNotes()
  const planned=[...ses.notes,...pro.notes]
  const used=new Set()
  for(const n of planned){let name=n.name,i=2;while(used.has(name))name=`${n.name} ${i++}`;n.name=name;used.add(name)}
  let prev={}
  try{prev=JSON.parse(readFileSync(manifestPath,'utf8'))}catch{}
  const keep=new Set(planned.map(n=>n.name)),refreshed=[]
  for(const n of planned){
    const file=join(corpusDir,n.name+'.md'),m=prev[n.name]?.sources||{}
    const same=Object.keys(m).length===Object.keys(n.sources).length&&Object.entries(n.sources).every(([p,t])=>m[p]===t)
    if(same&&existsSync(file))continue
    const tmp=join(corpusDir,`.${Math.random().toString(36).slice(2)}.tmp`)
    writeFileSync(tmp,n.text,{flag:'wx'})
    renameSync(tmp,file)
    refreshed.push(n.name)
  }
  for(const name of Object.keys(prev)){
    if(keep.has(name)||!NAME_OK.test(name))continue
    const stale=join(corpusDir,name+'.md')
    if(existsSync(stale))unlinkSync(stale)
  }
  const next=Object.fromEntries(planned.map(n=>[n.name,{sources:n.sources}]))
  writeFileSync(manifestPath+'.tmp',JSON.stringify(next,null,1)+'\n')
  renameSync(manifestPath+'.tmp',manifestPath)
  return{notes:planned.map(n=>n.name),refreshed,
    sources:planned.reduce((a,n)=>a+Object.keys(n.sources).length,0),
    skipped:[...ses.skipped,...pro.skipped]}
}

if(process.argv[1]&&resolve(process.argv[1]).toLowerCase()===fileURLToPath(import.meta.url).toLowerCase())
  buildCorpus().then(r=>console.log(JSON.stringify(r,null,1))).catch(e=>{console.error(e.stack||e);process.exit(1)})
