export function mindlinkHits(searchable,ringTerms){
 const patternRings=[],patternIndex=new Map()
 ringTerms.forEach((terms,ring)=>{
  for(const term of new Set(terms)){
   if(!patternIndex.has(term)){patternIndex.set(term,patternRings.length);patternRings.push([])}
   patternRings[patternIndex.get(term)].push(ring)
  }
 })
 const goto=[Object.create(null)],fail=[0],out=[[]]
 for(const [term,index] of patternIndex){
  let node=0
  for(const ch of term){
   if(goto[node][ch]===undefined){
    goto[node][ch]=goto.length
    goto.push(Object.create(null));fail.push(0);out.push([])
   }
   node=goto[node][ch]
  }
  out[node].push(index)
 }
 const queue=[]
 for(const ch of Object.keys(goto[0]))queue.push(goto[0][ch])
 for(let head=0;head<queue.length;head++){
  const node=queue[head]
  for(const ch of Object.keys(goto[node])){
   const child=goto[node][ch]
   queue.push(child)
   let ancestor=fail[node]
   while(ancestor&&goto[ancestor][ch]===undefined)ancestor=fail[ancestor]
   fail[child]=goto[ancestor][ch]??0
   if(out[fail[child]].length)out[child].push(...out[fail[child]])
  }
 }
 const patterns=[...patternIndex.keys()]
 const minPatternLength=Math.min(...patterns.map(term=>term.length))
 const canTokenize=patterns.every(term=>/^[a-z]+$/.test(term))
 const hits=new Array(ringTerms.length).fill(-1)
 let unresolved=ringTerms.filter(terms=>terms.length).length
 const hit=(pattern,entityIndex)=>{
  for(const ring of patternRings[pattern])if(hits[ring]<0){hits[ring]=entityIndex;unresolved--}
 }
 const tokenCache=new Map()
 const scanToken=token=>{
  let patterns=tokenCache.get(token)
  if(patterns)return patterns
  patterns=[]
  let node=0
  for(const ch of token){
   while(node&&goto[node][ch]===undefined)node=fail[node]
   node=goto[node][ch]??0
   for(const pattern of out[node])if(!patterns.includes(pattern))patterns.push(pattern)
  }
  tokenCache.set(token,patterns)
  return patterns
 }
 let entityIndex=0
 for(const text of searchable){
  if(!unresolved)break
  if(canTokenize){
   for(const token of text.match(/[a-z]+/g)||[]){
    if(token.length<minPatternLength)continue
    for(const pattern of scanToken(token))hit(pattern,entityIndex)
   }
  }else{
   let node=0
   for(const ch of text){
    while(node&&goto[node][ch]===undefined)node=fail[node]
    node=goto[node][ch]??0
    for(const pattern of out[node])hit(pattern,entityIndex)
   }
  }
  entityIndex++
 }
 return hits
}
