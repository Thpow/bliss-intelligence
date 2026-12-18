import {createHash} from 'node:crypto'
import {appendEntry,readEntries} from './sealed.mjs'

const PROVIDERS=new Set(['sas-desk','wwv-ai'])

function hash(text){
 return createHash('sha256').update(text).digest('hex')
}

function normalize(text){
 return String(text||'').toLowerCase().replace(/\s+/g,' ').trim()
}

function confidenceBand(value){
 const confidence=Number(value)
 return confidence>=.8?'high':confidence>=.6?'medium':'low'
}

export function mindstreamSignalCandidates(events=[],{limit=12}={}){
 const groups=new Map()
 for(const event of events){
  const provider=event.provider||event.source
  if(!PROVIDERS.has(provider))continue
  const displayThesis=String(event.thesis||event.brief||'').replace(/\s+/g,' ').trim().replace(/;\s*(?:market movement confirms|price action confirms).*$/i,'')
  const thesis=normalize(displayThesis).replace(/across \d+ source\(s\)/g,'across sources')
  const symbol=normalize(event.symbol||'unknown').toUpperCase()
  if(!thesis||!symbol)continue
  const confidence=Number(event.confidence)
  if(!Number.isFinite(confidence)||confidence<.75)continue
  const key=hash(`${symbol}|${thesis}`).slice(0,24)
  if(!groups.has(key))groups.set(key,{key,thesis:displayThesis,symbol,providers:new Set(),confidence:0,centerIds:new Set(),latestAt:0})
  const group=groups.get(key)
  const eventAt=+new Date(event.at||0)||0
  group.providers.add(provider)
  group.confidence=Math.max(group.confidence,confidence)
  if(eventAt>=group.latestAt)group.thesis=displayThesis
  group.latestAt=Math.max(group.latestAt,eventAt)
  if(event.centerId)group.centerIds.add(event.centerId)
 }
 return [...groups.values()].sort((a,b)=>b.latestAt-a.latestAt).slice(0,limit).map(group=>({
  ...group,
  marker:`mindstream-signal:${group.key}`,
  providers:[...group.providers].sort(),
  centerIds:[...group.centerIds].sort()
 }))
}

export function mindstreamEvidenceBody(candidate){
 const providers=candidate.providers.join(' + ')
 const centers=candidate.centerIds.length?` Centers ${candidate.centerIds.join(', ')}.`:''
 const provenance=candidate.providers.length>1?'independent synthesized desk/world-model lanes surfaced it':`the synthesized ${candidate.providers[0]} lane surfaced it`
 return `Mindstream signal evidence: ${candidate.thesis}. Provider evidence ${providers}; symbol ${candidate.symbol}; confidence ${confidenceBand(candidate.confidence)}; status observed.${centers} This machine-generated signal was sealed because ${provenance}; it is evidence for review, not causal proof or an execution instruction.`
}

export function syncMindstreamEvidence({events=[],corpusDir='runtime/corpus',at=new Date().toISOString()}={}){
 const candidates=mindstreamSignalCandidates(events)
 if(!candidates.length)return {added:0,existing:0,candidates:0,entries:[]}
 const existingRefs=new Set(readEntries(corpusDir).flatMap(entry=>entry.sourceRefs||[]))
 const entries=[]
 let existing=0
 for(const candidate of candidates){
  if(existingRefs.has(candidate.marker)){existing++;continue}
  const entry=appendEntry(corpusDir,{
   at,
   body:mindstreamEvidenceBody(candidate),
   provenance:'machine',
   sourceRefs:[candidate.marker,...candidate.providers.map(provider=>`mindstream-provider:${provider}`)]
  })
  existingRefs.add(candidate.marker)
  entries.push(entry)
 }
 return {added:entries.length,existing,candidates:candidates.length,entries}
}
