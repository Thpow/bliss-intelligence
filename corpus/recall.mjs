const stopwords=new Set('a an and are as at be by do does did for from has have how in is it me my of on or that the these this those to what when where which who why with you your summarize explain tell show give'.split(' '))
const temporalWords=new Set('latest newest recent recently current currently today most'.split(' '))

export function estimateTokens(text){
 return Math.ceil(String(text).length/4)
}

function stemToken(token){
 if(token.length>5&&token.endsWith('ing'))return token.slice(0,-3)
 if(token.length>5&&token.endsWith('ied'))return token.slice(0,-3)+'y'
 if(token.length>4&&token.endsWith('ed'))return token.slice(0,-2)
 if(token.length>4&&token.endsWith('es')&&!token.endsWith('ses'))return token.slice(0,-2)
 if(token.length>4&&token.endsWith('s')&&!token.endsWith('ss')&&!token.endsWith('us'))return token.slice(0,-1)
 return token
}

export function tokenize(text){
 return (String(text).toLowerCase().match(/[a-z0-9]+/g)||[]).map(stemToken).filter(token=>token.length>1&&!stopwords.has(token))
}

function unique(tokens){
 return [...new Set(tokens)]
}

function documentText(entry){
 return `${entry.body} ${(entry.sourceRefs||[]).join(' ')} ${entry.provenance||''}`
}

function parseQueryTerms(query){
 const raw=(String(query).toLowerCase().match(/[a-z0-9]+/g)||[])
 const temporal=raw.some(token=>temporalWords.has(token))
 let terms=unique(tokenize(query)).filter(term=>!(temporal&&temporalWords.has(term)))
 // In this corpus the evidence engine is the Edge Lab replay/evaluator lane.
 let groups=null
 if(terms.includes('evidence')&&terms.includes('engine')){
  terms=unique([...terms.filter(term=>term!=='engine'),'edge','lab','verdict'])
  groups=[...terms.filter(term=>!['edge','lab','verdict'].includes(term)).map(term=>({terms:[term],match:'all'})),{terms:['edge','lab','verdict'],match:'all'}]
 }
 if(terms.includes('geo')&&terms.includes('intelligence')){
  terms=unique([...terms.filter(term=>term!=='intelligence'),'earth'])
  groups=[...terms.filter(term=>!['geo','earth'].includes(term)).map(term=>({terms:[term],match:'all'})),{terms:['geo','earth'],match:'any'}]
 }
 return {terms,groups:groups||terms.map(term=>({terms:[term],match:'all'})),temporal}
}

export function rankEntries(entries,query){
 const {terms:queryTerms,groups:queryGroups,temporal}=parseQueryTerms(query)
 if(!queryTerms.length)return entries.map((entry,index)=>({entry,index,score:entries.length-index}))
 const documentTokens=entries.map(entry=>tokenize(documentText(entry)))
 const averageLength=documentTokens.reduce((sum,tokens)=>sum+tokens.length,0)/Math.max(1,entries.length)
 const documentFrequency=new Map(queryTerms.map(term=>[term,0]))
 for(const tokens of documentTokens){
  const present=new Set(tokens)
  for(const term of queryTerms)if(present.has(term))documentFrequency.set(term,documentFrequency.get(term)+1)
 }
 const inverseDocumentFrequency=new Map(queryTerms.map(term=>[term,Math.log(1+entries.length/(1+documentFrequency.get(term)))]))
 const newestAt=Math.max(...entries.map(entry=>Date.parse(entry?.at)||0))
 return entries.map((entry,index)=>{
  const counts=new Map()
  for(const token of documentTokens[index])if(queryTerms.includes(token))counts.set(token,(counts.get(token)||0)+1)
  let score=0
  const documentLength=documentTokens[index].length
  for(const [term,count] of counts){
   const idf=inverseDocumentFrequency.get(term)
   const lengthNorm=.75+.25*(documentLength/Math.max(1,averageLength))
   const saturatedTf=count*2.2/(count+1.2*lengthNorm)
   score+=idf*saturatedTf
  }
  const coverage=queryGroups.filter(group=>group.match==='any'?group.terms.some(term=>counts.has(term)):group.terms.every(term=>counts.has(term))).length/Math.max(1,queryGroups.length)
  score*=Math.pow(coverage,1.5)
  if(temporal&&score>0){
   const entryAt=Date.parse(entry?.at)
   const ageHours=Number.isFinite(entryAt)?Math.max(0,(newestAt-entryAt)/36e5):24
   score*=.25+2.75*Math.exp(-ageHours/2)
  }
  return {entry,index,score,coverage,matchedTerms:counts.size}
 }).sort((a,b)=>b.score-a.score)
}

function fitText(text,maxTokens){
 if(estimateTokens(text)<=maxTokens)return text
 const clipped=text.slice(0,Math.max(0,maxTokens*4)).replace(/\s+\S*$/,'').trim()
 return clipped.endsWith('.')?clipped:`${clipped}…`
}

function sentenceParts(text){
 const parts=[]
 let start=0
 const closingQuotes=new Set(`'"”’)]}`.split(''))
 for(let index=0;index<text.length;index++){
  const char=text[index]
  const decimalPoint=char==='.'&&/\d/.test(text[index-1]||'')&&/\d/.test(text[index+1]||'')
  let end=index+1
  if('.!?'.includes(char)&&!decimalPoint)while(closingQuotes.has(text[end]))end++
  const punctuation='.!?'.includes(char)&&!decimalPoint&&(!text[end]||/\s/.test(text[end]))
  if(char==='\n'||punctuation){
   const part=text.slice(start,punctuation?end:index).trim()
   if(part)parts.push(part)
   start=punctuation?end:index+1
  }
 }
 const tail=text.slice(start).trim()
 if(tail)parts.push(tail)
 return parts.length?parts:[text]
}

function evidenceMetadataSentence(part){
 return /^(Source|Provider evidence|Coordinates|Severity|Observed at|Sealed because|This is observational evidence)\b/.test(part)
}

export function excerptFor(entry,query,maxChars=420){
 const queryTerms=new Set(unique(tokenize(query)))
 const parts=sentenceParts(String(entry.body))
 let bestIndex=0,bestScore=-1
 for(const [index,part] of parts.entries()){
  const tokens=tokenize(part)
  const score=tokens.reduce((sum,token)=>sum+(queryTerms.has(token)?1:0),0)/Math.sqrt(tokens.length+1)
  if(score>bestScore){bestIndex=index;bestScore=score}
 }
 let text=(parts[bestIndex]||'').replace(/\s+/g,' ').trim()
 if(text.length<100){
  for(const part of parts.slice(bestIndex+1)){
   if(!evidenceMetadataSentence(part))break
   const candidate=`${text} ${part.replace(/\s+/g,' ').trim()}`
   if(candidate.length>maxChars)break
   text=candidate
  }
 }
 return text.length>maxChars?`${text.slice(0,maxChars).replace(/\s+\S*$/,'')}…`:text
}

function dedupeKey(entry){
 return String(entry.body).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
}

function temporalSeriesKey(entry){
 const adapter=String(entry.body||'').match(/\badapter\s+([a-z0-9-]+)/i)?.[1]
 if(adapter)return `edge-lab:${adapter}`
 return String(entry.sourceRefs?.[0]||entry.provenance||'unknown').replace(/-\d{4}-\d{2}-\d{2}T.*$/,'')
}

export function packRecall(entries,query,budgetTokens){
 const budget=Math.max(0,Number(budgetTokens)||0)
 const parsed=parseQueryTerms(query)
 const minimumCoverage=parsed.terms.length>=3?.75:0
 const ranked=rankEntries(entries,query).filter(item=>item.score>0&&item.coverage>=minimumCoverage)
 const temporal=parsed.temporal
 const selected=[]
 const seen=new Set()
 const temporalSeries=new Set()
 const perSource=new Map()
 let deduped=0
 const choose=enforceDiversity=>{
  for(const item of ranked){
   if(selected.some(existing=>existing.entry.id===item.entry.id))continue
   const key=dedupeKey(item.entry)
   if(seen.has(key)){deduped++;continue}
   const seriesKey=temporalSeriesKey(item.entry)
   if(temporal&&temporalSeries.has(seriesKey)){deduped++;continue}
   const source=item.entry.sourceRefs?.[0]||item.entry.provenance||'unknown'
   if(enforceDiversity&&(perSource.get(source)||0)>=2)continue
   const excerpt=excerptFor(item.entry,query)
   const overhead=estimateTokens(`[entry:${item.entry.id}]`)+2
   let tokens=estimateTokens(excerpt)+overhead
   const used=selected.reduce((sum,picked)=>sum+picked.tokens,0)
   let text=excerpt
   if(used+tokens>budget){
    const remaining=budget-used-overhead
    if(remaining<12)continue
    text=fitText(excerpt,remaining)
    tokens=estimateTokens(text)+overhead
    if(used+tokens>budget)continue
   }
   seen.add(key)
   temporalSeries.add(seriesKey)
   perSource.set(source,(perSource.get(source)||0)+1)
   selected.push({entry:item.entry,score:item.score,text,tokens})
  }
 }
 choose(true)
 choose(false)
 const context=selected.map(item=>`[entry:${item.entry.id}] ${item.text}`).join('\n')
 return {
  query,
  budgetTokens:budget,
  tokens:estimateTokens(context),
  context,
  citations:selected.map(item=>item.entry.id),
  excerpts:selected.map(item=>({id:item.entry.id,score:Number(item.score.toFixed(6)),tokens:item.tokens,text:item.text})),
  metrics:{considered:ranked.length,deduped,selected:selected.length}
 }
}

export function evaluateRecall(entries,cases,budgetTokens,answerFor=()=>null){
 const naiveContext=entries.map(entry=>`[entry:${entry.id}] ${entry.body}`).join('\n')
 const naiveTokens=estimateTokens(naiveContext)
 const results=cases.map(testCase=>{
  const packed=packRecall(entries,testCase.query,budgetTokens)
  const relevant=testCase.relevant||[]
  const hits=relevant.filter(id=>packed.citations.includes(id)).length
  return {
   question:testCase.query,
   expected:testCase.expected,
   naiveAnswer:answerFor(naiveContext,testCase),
   packedAnswer:answerFor(packed.context,testCase),
   correct:answerFor(packed.context,testCase)===testCase.expected,
   tokens:packed.tokens,
   citations:packed.citations,
   hitRate:relevant.length?hits/relevant.length:1,
   deduped:packed.metrics.deduped
  }
 })
 const quality=results.filter(result=>result.correct).length/Math.max(1,results.length)
 return {
  naiveTokens,
  budgetTokens,
  tokenRatio:budgetTokens/Math.max(1,naiveTokens),
  quality,
  hitRate:results.reduce((sum,result)=>sum+result.hitRate,0)/Math.max(1,results.length),
  results
 }
}
