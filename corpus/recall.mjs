const stopwords=new Set('a an and are as at be by for from has have how in is it of on or the to what when where which who why with'.split(' '))

export function estimateTokens(text){
 return Math.ceil(String(text).length/4)
}

export function tokenize(text){
 return (String(text).toLowerCase().match(/[a-z0-9][a-z0-9_-]*/g)||[]).filter(token=>token.length>1&&!stopwords.has(token))
}

function unique(tokens){
 return [...new Set(tokens)]
}

function documentText(entry){
 return `${entry.body} ${(entry.sourceRefs||[]).join(' ')} ${entry.provenance||''}`
}

export function rankEntries(entries,query){
 const queryTerms=unique(tokenize(query))
 if(!queryTerms.length)return entries.map((entry,index)=>({entry,index,score:entries.length-index}))
 const documentTokens=entries.map(entry=>tokenize(documentText(entry)))
 const documentFrequency=new Map(queryTerms.map(term=>[term,0]))
 for(const tokens of documentTokens){
  const present=new Set(tokens)
  for(const term of queryTerms)if(present.has(term))documentFrequency.set(term,documentFrequency.get(term)+1)
 }
 return entries.map((entry,index)=>{
  const counts=new Map()
  for(const token of documentTokens[index])if(queryTerms.includes(token))counts.set(token,(counts.get(token)||0)+1)
  let score=0
  for(const [term,count] of counts){
   const idf=Math.log(1+entries.length/(1+documentFrequency.get(term)))
   score+=count*idf
  }
  score/=Math.sqrt(documentTokens[index].length+1)
  if(score>0)score+=(index+1)/Math.max(1,entries.length)*0.001
  return {entry,index,score}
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

export function excerptFor(entry,query,maxChars=420){
 const queryTerms=new Set(unique(tokenize(query)))
 const parts=sentenceParts(String(entry.body))
 let best=parts[0]||'',bestScore=-1
 for(const part of parts){
  const tokens=tokenize(part)
  const score=tokens.reduce((sum,token)=>sum+(queryTerms.has(token)?1:0),0)/Math.sqrt(tokens.length+1)
  if(score>bestScore){best=part;bestScore=score}
 }
 const text=best.replace(/\s+/g,' ').trim()
 return text.length>maxChars?`${text.slice(0,maxChars).replace(/\s+\S*$/,'')}…`:text
}

function dedupeKey(entry){
 return String(entry.body).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
}

export function packRecall(entries,query,budgetTokens){
 const budget=Math.max(0,Number(budgetTokens)||0)
 const ranked=rankEntries(entries,query).filter(item=>item.score>0)
 const selected=[]
 const seen=new Set()
 const perSource=new Map()
 let deduped=0
 const choose=enforceDiversity=>{
  for(const item of ranked){
   if(selected.some(existing=>existing.entry.id===item.entry.id))continue
   const key=dedupeKey(item.entry)
   if(seen.has(key)){deduped++;continue}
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
