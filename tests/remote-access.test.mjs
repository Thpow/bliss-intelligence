import test from 'node:test'
import assert from 'node:assert/strict'
import {createSign,generateKeyPairSync} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {parseRemoteOperators,validRemoteHost,verifyCloudflareAccess} from '../remote-access.mjs'

const audience='audience-tag-123'
function fixture(){
 const team=`https://example-${Math.random().toString(16).slice(2)}.cloudflareaccess.com`
 const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048})
 const jwk={...publicKey.export({format:'jwk'}),kid:'test-key'}
 const fetchImpl=async url=>{
  assert.equal(url,`${team}/cdn-cgi/access/certs`)
  return {ok:true,json:async()=>({keys:[jwk]})}
 }
 const sign=(payload,header={alg:'RS256',typ:'JWT',kid:'test-key'})=>{
  const part=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
  const input=`${part(header)}.${part(payload)}`
  const signature=createSign('RSA-SHA256').update(input).sign(privateKey,'base64url')
  return `${input}.${signature}`
 }
 const payload={iss:team,aud:[audience],email:'Operator@Example.com',exp:Math.floor(Date.now()/1000)+300}
 return {fetchImpl,sign,payload,team}
}
test('cloudflare access jwt verification validates signature issuer audience expiry and email',async()=>{
 const {fetchImpl,sign,payload,team}=fixture()
 const result=await verifyCloudflareAccess(sign(payload),{teamDomain:team,audience,fetchImpl})
 assert.equal(result.email,'operator@example.com')
})
test('cloudflare access jwt verification fails closed for wrong audience issuer or missing token',async()=>{
 const {fetchImpl,sign,payload,team}=fixture()
 assert.equal(await verifyCloudflareAccess('',{teamDomain:team,audience,fetchImpl}),null)
 assert.equal(await verifyCloudflareAccess(sign({...payload,aud:['wrong']}),{teamDomain:team,audience,fetchImpl}),null)
 assert.equal(await verifyCloudflareAccess(sign({...payload,iss:'https://other.cloudflareaccess.com'}),{teamDomain:team,audience,fetchImpl}),null)
 assert.equal(await verifyCloudflareAccess(sign({...payload,exp:Math.floor(Date.now()/1000)-3600}),{teamDomain:team,audience,fetchImpl}),null)
})
test('remote host and operator parsing are strict',()=>{
 assert.equal(validRemoteHost('meridian.example.com'),true)
 assert.equal(validRemoteHost('localhost'),false)
 assert.equal(validRemoteHost('evil.example.com/path'),false)
 assert.deepEqual([...parseRemoteOperators('one@example.com, bad, TWO@example.com')],['one@example.com','two@example.com'])
})
test('compose remote profile is outbound-only and server gates remote mutations',()=>{
 const compose=readFileSync(new URL('../infra/docker-compose.yml',import.meta.url),'utf8')
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 const remote=compose.slice(compose.indexOf('cloudflared:'),compose.indexOf('slack-bridge:'))
 assert.ok(remote.includes('profiles:'))
 assert.ok(remote.includes('TUNNEL_TOKEN'))
 assert.equal(remote.includes('ports:'),false)
 assert.ok(server.includes('verifyCloudflareAccess'))
 assert.ok(server.includes("remote access is read-only"))
 assert.ok(server.indexOf("remote access is read-only")<server.indexOf("path.startsWith('/secret/')"))
 assert.ok(server.includes("payload.operator=`remote:${access.email}`"))
 assert.ok(server.includes("expectedOrigins.add(`https://${host}`)"))
})
