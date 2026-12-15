import {createPublicKey,createVerify} from 'node:crypto'

const decode=part=>JSON.parse(Buffer.from(part,'base64url').toString('utf8'))
const normalTeam=value=>{
 const raw=String(value||'').trim().replace(/\/+$/,'')
 if(!raw)return ''
 const withScheme=raw.includes('://')?raw:`https://${raw}`
 try{
  const url=new URL(withScheme)
  if(url.protocol!=='https:'||url.pathname!=='/'||!url.hostname.endsWith('.cloudflareaccess.com'))return ''
  return url.origin
 }catch{return ''}
}
const keyList=payload=>{
 if(Array.isArray(payload?.keys))return payload.keys
 if(Array.isArray(payload?.public_certs?.keys))return payload.public_certs.keys
 if(Array.isArray(payload?.public_certs))return payload.public_certs
 return []
}
const cache=new Map()
async function accessKeys(teamDomain,{fetchImpl=fetch,ttlMs=6*3600e3,force=false}={}){
 const cached=cache.get(teamDomain)
 if(!force&&cached&&Date.now()-cached.at<ttlMs)return cached.keys
 const response=await fetchImpl(`${teamDomain}/cdn-cgi/access/certs`,{signal:AbortSignal.timeout(6000)})
 if(!response.ok)throw Error(`access certs HTTP ${response.status}`)
 const keys=new Map()
 for(const jwk of keyList(await response.json())){
  if(jwk?.kty!=='RSA'||!jwk.kid||!jwk.n||!jwk.e)continue
  keys.set(jwk.kid,createPublicKey({key:jwk,format:'jwk'}))
 }
 if(!keys.size)throw Error('access certs unavailable')
 cache.set(teamDomain,{at:Date.now(),keys})
 return keys
}
export function validRemoteHost(value){
 return /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(String(value||'').toLowerCase())
}
export function parseRemoteOperators(value){
 return new Set(String(value||'').split(',').map(item=>item.trim().toLowerCase()).filter(item=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item)).slice(0,50))
}
export async function verifyCloudflareAccess(token,{teamDomain:teamInput,audience,fetchImpl=fetch,now=Date.now()}={}){
 const teamDomain=normalTeam(teamInput)
 if(!teamDomain||!audience||typeof token!=='string'||token.length>8192)return null
 const parts=token.split('.')
 if(parts.length!==3)return null
 try{
  const header=decode(parts[0]),payload=decode(parts[1])
  if(header.alg!=='RS256'||!header.kid)return null
  const keys=await accessKeys(teamDomain,{fetchImpl})
  let key=keys.get(header.kid)
  if(!key)key=(await accessKeys(teamDomain,{fetchImpl,force:true})).get(header.kid)
  if(!key)return null
  const valid=createVerify('RSA-SHA256').update(`${parts[0]}.${parts[1]}`).verify(key,Buffer.from(parts[2],'base64url'))
  if(!valid)return null
  const audiences=Array.isArray(payload.aud)?payload.aud:[payload.aud]
  if(!audiences.includes(audience)||payload.iss!==teamDomain)return null
  if(!Number.isFinite(payload.exp)||payload.exp*1000<now-30000)return null
  const email=String(payload.email||payload.sub||'').toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?{email,payload}:null
 }catch{return null}
}
