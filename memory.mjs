import {existsSync,readFileSync,writeFileSync,renameSync,readdirSync,statSync,mkdirSync} from 'node:fs'
import {randomUUID,createHash} from 'node:crypto'
import {resolve} from 'node:path'

const hash=text=>createHash('sha256').update(text).digest('hex')
const cache=new Map()
const key=name=>name.toLowerCase()
export function notes(){
  const entries=[]
  for(const folder of ['vault','vault/Graphify','vault/corpus','vault/feed','vault/outlets']){
    if(!existsSync(folder))continue
    for(const f of readdirSync(folder,{withFileTypes:true})){
      if(!f.isFile()||!f.name.endsWith('.md'))continue
      const file=resolve(folder,f.name),{mtimeMs:time,size}=statSync(file)
      let n=cache.get(file)
      if(!n||n.time!==time||n.size!==size){
        const text=readFileSync(file,'utf8'),name=f.name.slice(0,-3)
        const kind={Graphify:'Graphify',corpus:'Corpus',feed:'Feed'}[folder.split('/').at(-1)]||(/-[a-f0-9]{8}-[a-f0-9]{3}$/.test(name)?'Agents':'Notebook')
        const links=[...text.matchAll(/\[\[([^\]\n|#]+)(?:[|#][^\]\n]*)?\]\]/g)].map(m=>m[1].split('/').at(-1).replace(/\.md$/i,''))
        n={name,time,size,text,kind,version:hash(text),links:[...new Set(links)],uri:'obsidian://open?path='+encodeURIComponent(file)}
        cache.set(file,n)
      }
      entries.push(n)
    }
  }
  const index=new Map(entries.map(n=>[key(n.name),{...n,back:[]}]))
  for(const n of index.values()){
    n.links=n.links.map(name=>index.get(key(name))?.name||name)
    for(const name of n.links)index.get(key(name))?.back.push(n.name)
  }
  return [...index.values()].sort((a,b)=>b.time-a.time)
}

export function saveNote({name,text,version}){
  if(typeof name!=='string'||name!==name.trim()||!/^[\p{L}\p{N}][\p{L}\p{N} _()-]{0,89}$/u.test(name)||
    /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name)||typeof text!=='string'||!text.trim()||text.length>16000)
    throw Error('Use a simple note title and 1-16,000 characters of Markdown.')
  const file=`vault/${name}.md`
  const prior=notes().find(n=>key(n.name)===key(name))
  if(!prior&&!version)return writeFileSync(file,text,{flag:'wx'})
  if(!prior||prior.kind!=='Notebook'||prior.version!==version||hash(readFileSync(file))!==version)
    throw Error('Name taken or note changed. Keep your draft and reopen the latest version before editing.')
  // Keep prior revisions outside the vault so they are not retrieved as current evidence.
  mkdirSync('runtime/revisions',{recursive:true})
  writeFileSync(`runtime/revisions/${name}-${randomUUID()}.md`,prior.text,{flag:'wx'})
  const tmp=`vault/.${randomUUID()}.tmp`
  writeFileSync(tmp,text,{flag:'wx'})
  renameSync(tmp,file)
}

export function recall(query){
  const entries=notes()
  const terms=[...new Set(key(query).match(/[a-z0-9]{3,}/g)||[])].filter(t=>!['the','and','for','with','from','this','that'].includes(t))
  const match=s=>terms.filter(t=>key(s).includes(t)).length
  const ranked=entries.map(n=>({n,score:4*match(n.name)+match(n.text)})).filter(x=>x.score)
    .sort((a,b)=>b.score-a.score)
  const best=kind=>ranked.find(x=>x.n.kind===kind)?.n
  const roots=[best('Notebook'),best('Agents')].filter(Boolean)
  const adjacent=new Set(roots.flatMap(n=>[...n.links,...n.back]))
  const neighbors=entries.filter(n=>adjacent.has(n.name)&&!roots.includes(n))
  const linked=neighbors.filter(n=>n.kind!=='Graphify').sort((a,b)=>match(b.text)-match(a.text))[0]
  const code=neighbors.find(n=>n.kind==='Graphify')||best('Graphify')
  return [...new Set([...roots,linked,best('Feed'),best('Corpus'),code].filter(Boolean))]
    .slice(0,5).map(n=>({name:n.name,text:n.text.slice(0,450)}))
}

export function search(query,limit=8){
  const entries=notes()
  const terms=[...new Set(key(query).match(/[a-z0-9]{3,}/g)||[])].filter(t=>!['the','and','for','with','from','this','that'].includes(t))
  if(!terms.length)return[]
  const match=s=>terms.filter(t=>key(s).includes(t)).length
  return entries.map(n=>({n,score:4*match(n.name)+match(n.text)})).filter(x=>x.score)
    .sort((a,b)=>b.score-a.score).slice(0,limit)
    .map(({n,score})=>({name:n.name,kind:n.kind,time:n.time,score,
      snippet:n.text.replace(/^#+ /gm,'').replace(/\[\[([^\]|]+)\|?[^\]]*\]\]/g,'$1').replace(/\s+/g,' ').trim().slice(0,180)}))
}
