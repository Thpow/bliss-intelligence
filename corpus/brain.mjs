import {readEntries,verifyCorpus} from './sealed.mjs'

const regions=[
 ['research',['research','signal','evidence','thesis','theory','market','news','analysis'],'#62d8ff'],
 ['trading',['trade','order','broker','option','kalshi','spy','fill','risk'],'#70eeb6'],
 ['operations',['ops','agent','router','runtime','system','server','slack','mission'],'#f7ba7c'],
 ['outlets',['outlet','revenue','newsletter','product','distribution','letter','kit'],'#df8c88'],
 ['human',['operator','thomas','human','approval','decision','steer'],'#bba1ff']
]

export function brainRegion(entry){
 const text=`${entry.provenance} ${(entry.sourceRefs||[]).join(' ')} ${entry.body}`.toLowerCase()
 if(entry.provenance==='human')return 'human'
 for(const [region,terms] of regions)if(terms.some(term=>text.includes(term)))return region
 return 'operations'
}

function excerpt(body,size=360){
 const compact=String(body||'').replace(/\s+/g,' ').trim()
 return compact.length>size?`${compact.slice(0,size-1)}…`:compact
}

export function brainSummary(dir){
 const verification=verifyCorpus(dir)
 const entries=readEntries(dir)
 const counts={}
 for(const entry of entries){
  const region=brainRegion(entry)
  counts[region]=(counts[region]||0)+1
 }
 return {generatedAt:new Date().toISOString(),count:entries.length,head:verification.head,counts}
}

export function brainPayload(dir){
 const verification=verifyCorpus(dir)
 const entries=readEntries(dir).map((entry,index)=>({
  id:entry.id,
  shortId:entry.id.slice(0,12),
  at:entry.at,
  index,
  provenance:entry.provenance,
  region:brainRegion(entry),
  sourceRefs:entry.sourceRefs,
  parents:entry.parents,
  prev:entry.prev,
  excerpt:excerpt(entry.body),
  body:excerpt(entry.body,4000)
 }))
 const counts={}
 for(const entry of entries)counts[entry.region]=(counts[entry.region]||0)+1
 return {generatedAt:new Date().toISOString(),count:entries.length,head:verification.head,counts,entries}
}
