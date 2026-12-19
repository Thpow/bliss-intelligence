import {createHash} from 'node:crypto'

function text(value,name,{max=240,required=false,pattern=null}={}){
 if(value===undefined||value===null||value===''){
  if(required)throw Error(`${name} is required`)
  return ''
 }
 const result=String(value).trim()
 if(!result){
  if(required)throw Error(`${name} is required`)
  return ''
 }
 if(result.length>max)throw Error(`${name} is too long`)
 if(pattern&&!pattern.test(result))throw Error(`${name} is invalid`)
 return result
}
function coordinate(value,name,min,max){
 if(value===undefined||value===null||value==='')return null
 const number=Number(value)
 if(!Number.isFinite(number)||number<min||number>max)throw Error(`${name} is invalid`)
 return Math.round(number*10000)/10000
}

export function normalizeGeoEntity(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('entity must be an object')
 return {
  title:text(input.title,'title',{required:true,max:240}),
  source:text(input.source,'source',{required:true,max:180,pattern:/^[A-Za-z0-9._: -]+$/}),
  city:text(input.city,'city',{max:120}),
  theme:text(input.theme,'theme',{max:120}),
  ticker:text(input.ticker,'ticker',{max:32,pattern:/^[A-Za-z0-9.^:-]+$/}),
  severity:Number.isFinite(Number(input.severity))?Math.max(0,Math.min(1,Number(input.severity))):null,
  observedAt:input.observedAt&&!Number.isNaN(Date.parse(input.observedAt))?new Date(input.observedAt).toISOString():null,
  lat:coordinate(input.lat,'lat',-90,90),
  lon:coordinate(input.lon,'lon',-180,180)
 }
}

export function geoEntityRef(entity){
 const identity=[entity.source,entity.title,entity.city,entity.theme,entity.ticker,entity.lat,entity.lon].join('|')
 return `geo-entity:${createHash('sha256').update(identity).digest('hex').slice(0,32)}`
}

export function geoEntityEvidenceBody(entity){
 const parts=[
  `Geo entity evidence: ${entity.title}.`,
  `Source ${entity.source}; location ${entity.city||'unknown'}; theme ${entity.theme||'uncategorized'}; ticker ${entity.ticker||'none'}.`,
  entity.lat!==null&&entity.lon!==null?`Coordinates ${entity.lat},${entity.lon}.`:'Coordinates unavailable.',
  entity.severity!==null?`Severity ${entity.severity}.`:'Severity unavailable.',
  entity.observedAt?`Observed at ${entity.observedAt}.`:'Observation time unavailable.',
  'Sealed because an operator opened this exact Atlas/Living Earth entity. This is observational evidence, not causal proof or a trading instruction.'
 ]
 return parts.join(' ')
}
