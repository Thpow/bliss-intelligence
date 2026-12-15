#!/usr/bin/env node
import {spawn} from 'node:child_process'
import {createSign,generateKeyPairSync} from 'node:crypto'
import {request} from 'node:http'
import {mkdirSync,writeFileSync} from 'node:fs'
import path from 'node:path'
import {dirname} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const teamDomain='harness-team.cloudflareaccess.com'
const audience='harness-aud-tag'
const remoteHost='meridian-remote.test'
const operatorEmail='operator@example.com'
const viewerEmail='viewer@example.com'

function probe(port,{host=remoteHost,method='GET',path:probePath='/',headers={},body}={}){
 return new Promise(resolveProbe=>{
  const req=request({
   host:'127.0.0.1',
   port,
   method,
   path:probePath,
   headers:{host:`${host}:${port}`,'x-meridian':'desk',...headers},
   timeout:4000,
  },res=>{
   let text=''
   res.setEncoding('utf8')
   res.on('data',chunk=>{text+=chunk})
   res.on('end',()=>resolveProbe({status:res.statusCode,body:text.slice(0,300)}))
  })
  req.on('error',error=>resolveProbe({status:0,error:String(error.message||error)}))
  req.on('timeout',()=>{req.destroy();resolveProbe({status:0,error:'timeout'})})
  if(body!==undefined)req.write(typeof body==='string'?body:JSON.stringify(body))
  req.end()
 })
}

function signJwt(privateKey,payload,{kid='harness-key'}={}){
 const part=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
 const header={alg:'RS256',typ:'JWT',kid}
 const input=`${part(header)}.${part(payload)}`
 const signature=createSign('RSA-SHA256').update(input).sign(privateKey,'base64url')
 return `${input}.${signature}`
}

export async function runRemoteAccessEvidence({port=46000+process.pid%1000,timeoutMs=12000,out=path.join(root,'runtime','m4-12-remote-access-evidence.json')}={}){
 const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048})
 const wrong=generateKeyPairSync('rsa',{modulusLength:2048})
 const jwk={...publicKey.export({format:'jwk'}),kid:'harness-key'}
 const now=Math.floor(Date.now()/1000)
 const valid={iss:`https://${teamDomain}`,aud:[audience],exp:now+300}
 const jwt=(payload,key=privateKey,options)=>signJwt(key,payload,options)
 const tokenFor=email=>jwt({...valid,email})
 const bearer=token=>({'cf-access-jwt-assertion':token})
 const postHeaders=token=>({...bearer(token),origin:`https://${remoteHost}:${port}`,'content-type':'application/json'})
 const child=spawn(process.execPath,['--import',pathToFileURL(path.join(root,'tools','test-access-cert-stub.mjs')).href,'server.mjs'],{
  cwd:root,
  env:{
   ...process.env,
   PORT:String(port),
   BIND_HOST:'127.0.0.1',
   MERIDIAN_REMOTE_HOST:remoteHost,
   CLOUDFLARE_ACCESS_TEAM_DOMAIN:teamDomain,
   CLOUDFLARE_ACCESS_AUDIENCE:audience,
   MERIDIAN_REMOTE_OPERATOR_EMAILS:operatorEmail,
   MERIDIAN_TEST_ACCESS_JWKS:JSON.stringify({keys:[jwk]}),
  },
  stdio:['ignore','pipe','pipe'],
 })
 let serverOutput=''
 child.stdout.on('data',chunk=>{serverOutput+=chunk})
 child.stderr.on('data',chunk=>{serverOutput+=chunk})
 const checks=[]
 const check=(id,pass,detail)=>checks.push({id,pass:Boolean(pass),detail})
 try{
  const started=Date.now()
  let ready=false
  while(Date.now()-started<timeoutMs){
   const localProbe=await probe(port,{host:'127.0.0.1'})
   if(localProbe.status===200){ready=true;break}
   await new Promise(resolve=>setTimeout(resolve,150))
  }
  if(!ready)throw Error(`server did not become ready: ${serverOutput.slice(-400)}`)
  const local=await probe(port,{host:'127.0.0.1'})
  check('local-shell-unaffected',local.status===200,`GET / via loopback host without any token -> ${local.status}`)
  const noToken=await probe(port)
  check('remote-no-token-403',noToken.status===403,`remote host without Cf-Access-Jwt-Assertion -> ${noToken.status}`)
  const malformed=await probe(port,{headers:bearer('not-a-jwt')})
  check('remote-malformed-token-403',malformed.status===403,`malformed token -> ${malformed.status}`)
  const tampered=await probe(port,{headers:bearer(`${tokenFor(viewerEmail).split('.').slice(0,2).join('.')}.x`)})
  check('remote-tampered-signature-403',tampered.status===403,`truncated/tampered signature -> ${tampered.status}`)
  const expiredValid=await probe(port,{headers:bearer(jwt({...valid,email:viewerEmail,exp:now-3600}))})
  check('remote-expired-token-403',expiredValid.status===403,`expired token -> ${expiredValid.status}`)
  const wrongAud=await probe(port,{headers:bearer(jwt({...valid,aud:['wrong-audience'],email:viewerEmail}))})
  check('remote-wrong-audience-403',wrongAud.status===403,`wrong audience -> ${wrongAud.status}`)
  const wrongIss=await probe(port,{headers:bearer(jwt({...valid,iss:'https://other.cloudflareaccess.com',email:viewerEmail}))})
  check('remote-wrong-issuer-403',wrongIss.status===403,`wrong issuer -> ${wrongIss.status}`)
  const unknownKid=await probe(port,{headers:bearer(jwt({...valid,email:viewerEmail},privateKey,{kid:'unknown-key'}))})
  check('remote-unknown-key-id-403',unknownKid.status===403,`unknown key id -> ${unknownKid.status}`)
  const wrongKey=await probe(port,{headers:bearer(jwt({...valid,email:viewerEmail},wrong.privateKey))})
  check('remote-wrong-signing-key-403',wrongKey.status===403,`valid format signed by wrong key -> ${wrongKey.status}`)
  const viewerRead=await probe(port,{headers:bearer(tokenFor(viewerEmail))})
  check('remote-valid-viewer-read-200',viewerRead.status===200,`valid non-operator viewer GET / -> ${viewerRead.status}`)
  const viewerCheck=await probe(port,{method:'POST',path:'/approvals/check',headers:postHeaders(tokenFor(viewerEmail)),body:{}})
  const viewerCheckBlocked=viewerCheck.status===403&&viewerCheck.body.includes('read-only')
  check('remote-readonly-post-passes-gate',!viewerCheckBlocked&&viewerCheck.status===400,`viewer POST /approvals/check -> ${viewerCheck.status}; passes remote gate, fails validation without mutation`)
  const viewerSteer=await probe(port,{method:'POST',path:'/steer',headers:postHeaders(tokenFor(viewerEmail)),body:{text:'probe'}})
  check('remote-viewer-mutation-403',viewerSteer.status===403&&viewerSteer.body.includes('read-only'),`viewer POST /steer -> ${viewerSteer.status} ${viewerSteer.body.slice(0,80)}`)
  const viewerApproval=await probe(port,{method:'POST',path:'/approvals/request',headers:postHeaders(tokenFor(viewerEmail)),body:{}})
  check('remote-viewer-approval-403',viewerApproval.status===403&&viewerApproval.body.includes('read-only'),`viewer POST /approvals/request -> ${viewerApproval.status} ${viewerApproval.body.slice(0,80)}`)
  const operatorApproval=await probe(port,{method:'POST',path:'/approvals/request',headers:postHeaders(tokenFor(operatorEmail)),body:{}})
  const operatorBlocked=operatorApproval.status===403&&operatorApproval.body.includes('read-only')
  check('remote-operator-approval-passes-gate',!operatorBlocked&&operatorApproval.status===400,`operator POST /approvals/request with invalid payload -> ${operatorApproval.status}; passes remote gate, fails validation without mutation`)
  const operatorSteer=await probe(port,{method:'POST',path:'/steer',headers:postHeaders(tokenFor(operatorEmail)),body:{text:'probe'}})
  check('remote-operator-other-mutation-403',operatorSteer.status===403&&operatorSteer.body.includes('read-only'),`operator POST /steer -> ${operatorSteer.status} ${operatorSteer.body.slice(0,80)}`)
  const crossOrigin=await probe(port,{method:'POST',path:'/approvals/request',headers:{...postHeaders(tokenFor(operatorEmail)),origin:'https://attacker.example'},body:{}})
  check('remote-cross-origin-403',crossOrigin.status===403,`operator mutation with foreign origin -> ${crossOrigin.status}`)
  const unknownHost=await probe(port,{host:'evil.example.com',headers:bearer(tokenFor(operatorEmail))})
  check('unknown-host-403',unknownHost.status===403,`valid token but unlisted host -> ${unknownHost.status}`)
 }finally{
  child.kill('SIGTERM')
  await new Promise(resolve=>{const timer=setTimeout(resolve,1000);child.once('exit',()=>{clearTimeout(timer);resolve()})})
 }
 const certStubObserved=serverOutput.includes('test-access-cert-stub: served harness keys')
 check('cert-verification-path-exercised',certStubObserved,'server fetched Access keys through the harness cert endpoint while verifying positive-path tokens')
 const passed=checks.filter(item=>item.pass).length
 const evidence={
  schema:'bliss.m4-12-remote-access-evidence/v1',
  generatedAt:new Date().toISOString(),
  pass:passed===checks.length,
  passed,
  total:checks.length,
  scope:{
   realServerProcess:true,
   realHttpProbes:true,
   jwtCryptographyReal:true,
   cloudflareEdgeNotExercised:true,
   productionTunnelActivated:false,
   realSecretsUsed:false,
   mutationsExecuted:false,
  },
  checks,
  notes:[
   'Ephemeral RSA keys are generated per run; only the public JWK reaches the server child through the test-only cert stub preload. Private keys never leave the harness process.',
   'Positive-path probes prove the real server verifies signature, issuer, audience, and expiry cryptographically; negative probes prove fail-closed behavior for missing, malformed, expired, wrong-audience, wrong-issuer, unknown-key, and wrong-key tokens.',
   'The operator positive probe uses a deliberately invalid approval payload: passing the remote gate surfaces a validation 400 instead of the read-only 403, proving the operator allowance without writing any approval or mutation.',
   'Cloudflare Access edge enforcement and real tunnel connectivity are not exercised; this harness proves origin-server behavior only and never activates the production tunnel.',
  ],
 }
 const outputPath=path.resolve(root,out)
 mkdirSync(dirname(outputPath),{recursive:true})
 writeFileSync(outputPath,`${JSON.stringify(evidence,null,2)}\n`)
 return evidence
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 try{
  const evidence=await runRemoteAccessEvidence()
  console.log(`${evidence.pass?'PASS':'FAIL'}: M4.12 remote-access evidence ${evidence.passed}/${evidence.total} written to runtime/m4-12-remote-access-evidence.json`)
  process.exitCode=evidence.pass?0:1
 }catch(error){
  console.error(error instanceof Error?error.message:String(error))
  process.exitCode=1
 }
}
