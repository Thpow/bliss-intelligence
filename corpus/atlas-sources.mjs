import {appendEntry,readEntries} from './sealed.mjs'

function entrySourceRefs(entry){
 return Array.isArray(entry.sourceRefs)?entry.sourceRefs:Array.isArray(entry.source_refs)?entry.source_refs:[]
}

export function syncAtlasSourceEvidence({desk,catalog={},corpusDir='runtime/corpus',now=new Date()}={}){
 const sources=[...new Set((desk?.events||[]).map(event=>event.source).filter(Boolean))]
 if(!sources.length)return {sources:0,added:0,existing:0}
 const byId=new Map((catalog.sources||[]).map(source=>[source.id,source]))
 const existingRefs=new Set(readEntries(corpusDir).flatMap(entrySourceRefs))
 let added=0,existing=0
 for(const id of sources){
  const marker=`wwv-source:${id}`
  if(existingRefs.has(marker)){existing++;continue}
  const meta=byId.get(id)
  const category=meta?.category||'geo-intelligence'
  const format=meta?.format||'live entity feed'
  const name=meta?.name||`${id} live entities`
  const body=`${name} (${id}) is an active ${category} source in the Bliss geo-intelligence substrate. Its ${format} entities are rendered in the Atlas cockpit and provide live evidence for ${category} events, market-risk review, source attribution and operator inspection.`
  appendEntry(corpusDir,{body,provenance:'machine',sourceRefs:[marker],at:now instanceof Date?now.toISOString():now})
  added++
 }
 return {sources:sources.length,added,existing}
}
