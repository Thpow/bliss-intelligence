const jwks=process.env.MERIDIAN_TEST_ACCESS_JWKS
if(jwks){
 const original=globalThis.fetch
 const payload=JSON.parse(jwks)
 globalThis.fetch=async(input,init)=>{
  const url=String(input&&input.url?input.url:input)
  if(url.endsWith('/cdn-cgi/access/certs')){
   process.stderr.write('test-access-cert-stub: served harness keys\n')
   return new Response(JSON.stringify(payload),{status:200,headers:{'content-type':'application/json'}})
  }
  return original(input,init)
 }
}
