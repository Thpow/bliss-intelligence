import {packRecall,tokenize} from './corpus/recall.mjs'

export function workspaceAnswer(entries,query,{budgetTokens=900}={}){
 if(typeof query!=='string'||!query.trim()||query.length>600)throw Error('workspace question must be 1-600 characters')
 const packed=packRecall(entries,query,budgetTokens)
 const terms=[...new Set(tokenize(query))].filter(term=>term.length>3).slice(0,10)
 const excerpts=[]
 const seen=new Set()
 for(const item of packed.excerpts){
  const key=item.text.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().slice(0,140)
  if(seen.has(key))continue
  seen.add(key)
  excerpts.push(item)
  if(excerpts.length>=5)break
 }
 const citations=excerpts.map(item=>item.id)
 const answer=excerpts.length?
  `Corpus answer (${packed.tokens}/${budgetTokens} tokens):\n\n${excerpts.map(item=>`[entry:${item.id}] ${item.text}`).join('\n\n')}\n\nCitations: ${citations.map(id=>`entry:${id}`).join(', ')}`:
  'No direct sealed-corpus evidence matched this question. I would need a new capture, runtime source or operator note before making a stronger claim.'
 return {query,answer,terms,citations,excerpts,tokens:packed.tokens,budgetTokens,metrics:packed.metrics,at:new Date().toISOString()}
}
