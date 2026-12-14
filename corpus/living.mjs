import {existsSync,readdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

const blockPattern=/<!--\s*bliss:generated(?<attrs>(?:(?!<!--|-->)[\s\S])*?)-->(?<body>(?:(?!<!--\s*bliss:generated)[\s\S])*?)<!--\s*\/bliss:generated\s*-->/g
const citationPattern=/\[entry:([0-9a-f]{64})\]/

export function parseAttrs(text=''){
 const attrs={}
 for(const match of text.matchAll(/([\w-]+)="([^"]*)"/g))attrs[match[1]]=match[2]
 return attrs
}

function oneLine(text,max=220){
 return text.replace(/\s+/g,' ').trim().replace(/\[entry:[0-9a-f]{64}\]/g,'').slice(0,max)
}

function selectedEntries(entries,attrs){
 let selected=[...entries]
 if(attrs.provenance)selected=selected.filter(entry=>entry.provenance===attrs.provenance)
 if(attrs.source)selected=selected.filter(entry=>entry.sourceRefs.includes(attrs.source))
 if(attrs.query){
  const terms=attrs.query.toLowerCase().split(/\s+/).filter(Boolean)
  selected=selected.filter(entry=>terms.every(term=>`${entry.body} ${entry.sourceRefs.join(' ')}`.toLowerCase().includes(term)))
 }
 const limit=Math.max(1,Number(attrs.limit||20))
 return selected.slice(-limit).reverse()
}

export function renderGenerated(entries,attrs={}){
 const previewLength=attrs.preview==='full'?Number.MAX_SAFE_INTEGER:220
 return selectedEntries(entries,attrs).map(entry=>`- ${oneLine(entry.body,previewLength)} [entry:${entry.id}]`).join('\n')
}

export function updateLivingNoteText(text,entries){
 return text.replace(blockPattern,(whole,attrsBody,body,offset,full)=>{
  const attrs=parseAttrs(attrsBody)
  const generated=renderGenerated(entries,attrs)
  const start=whole.slice(0,whole.indexOf('-->')+3)
  const end=whole.slice(whole.lastIndexOf('<!--'))
  return `${start}\n${generated}${generated?'\n':''}${end}`
 })
}

export function verifyLivingNote(text,entries){
 const ids=new Set(entries.map(entry=>entry.id))
 const citations=[]
 const errors=[]
 for(const match of text.matchAll(blockPattern)){
  const lines=match.groups.body.split('\n').map(line=>line.trim()).filter(Boolean)
  for(const line of lines){
   const citation=line.match(citationPattern)
   if(!citation){errors.push(`generated line lacks an entry citation: ${line.slice(0,80)}`);continue}
   citations.push(citation[1])
   if(!ids.has(citation[1]))errors.push(`unresolved citation ${citation[1]}`)
  }
 }
 return {ok:errors.length===0,citations,errors}
}

export function updateLivingNoteFile(file,entries){
 const before=readFileSync(file,'utf8')
 const after=updateLivingNoteText(before,entries)
 const verification=verifyLivingNote(after,entries)
 if(!verification.ok)throw Error(`living note verification failed: ${verification.errors.join('; ')}`)
 if(after!==before){
  const tmp=`${file}.tmp-${process.pid}`
  writeFileSync(tmp,after)
  renameSync(tmp,file)
 }
 return {changed:after!==before,text:after}
}

export function markdownFiles(dir){
 if(!existsSync(dir))return []
 const out=[]
 for(const name of readdirSync(dir,{withFileTypes:true})){
  const path=join(dir,name.name)
  if(name.isDirectory())out.push(...markdownFiles(path))
  else if(name.isFile()&&name.name.endsWith('.md'))out.push(path)
 }
 return out
}
