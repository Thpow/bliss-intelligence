import {createHash,createHmac,randomUUID} from 'node:crypto'

export function serviceSignature({secret,method='GET',path,timestamp=Math.floor(Date.now()/1000),nonce=randomUUID(),body=''}){
 if(!secret)throw Error('cross-service secret required')
 const bodyHash=createHash('sha256').update(body).digest('hex')
 const signature=createHmac('sha256',secret).update(`${method}\n${path}\n${timestamp}\n${bodyHash}`).digest('hex')
 return `t=${timestamp},n=${nonce},sig=${signature}`
}

export async function fetchWwvService(path,{baseUrl=process.env.WWV_API_URL||'http://127.0.0.1:8080',secret=process.env.CROSS_SERVICE_SECRET||'',fetchImpl=fetch,method='GET',body=''}={}){
 const pathname=path.split('?')[0]
 const response=await fetchImpl(`${baseUrl.replace(/\/$/,'')}${path}`,{
  method,
  signal:AbortSignal.timeout(10000),
  headers:{'x-service-signature':serviceSignature({secret,method,path:pathname,body})},
  ...(body?{body}:{})
 })
 if(!response.ok)throw Error(`wwv service ${path} failed ${response.status}`)
 return response.json()
}

export async function fetchEntitySnapshot({baseUrl=process.env.WWV_API_URL||'http://127.0.0.1:8080',secret=process.env.CROSS_SERVICE_SECRET||'',fetchImpl=fetch}={}){
 return fetchWwvService('/api/service/entities',{baseUrl,secret,fetchImpl})
}

export async function fetchMarketIntelligence({baseUrl=process.env.WWV_API_URL||'http://127.0.0.1:8080',secret=process.env.CROSS_SERVICE_SECRET||'',fetchImpl=fetch}={}){
 if(secret)return fetchWwvService('/api/service/market-intelligence',{baseUrl,secret,fetchImpl})
 const response=await fetchImpl(`${baseUrl.replace(/\/$/,'')}/api/ai/market-intelligence`,{signal:AbortSignal.timeout(10000),headers:{accept:'application/json'}})
 if(!response.ok)throw Error(`ww market intelligence failed ${response.status}`)
 return response.json()
}

export async function fetchWwvHealth({baseUrl=process.env.WWV_API_URL||'http://127.0.0.1:8080',fetchImpl=fetch}={}){
 const response=await fetchImpl(`${baseUrl.replace(/\/$/,'')}/api/health`,{signal:AbortSignal.timeout(10000),headers:{accept:'application/json'}})
 if(!response.ok)throw Error(`wwv health failed ${response.status}`)
 return response.json()
}
