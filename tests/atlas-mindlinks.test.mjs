import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mindlinkHits} from '../atlas-mindlinks.mjs'

function reference(searchable,ringTerms){
 return ringTerms.map(terms=>searchable.findIndex(text=>terms.some(term=>text.includes(term))))
}

test('mindlink automaton exactly matches brute-force first-hit semantics',()=>{
 const searchable=[
  'power ercot houston xle benchmark entity',
  'chips taiwan hsinchu nvda benchmark entity',
  'unmapped coastal ovation grid',
  'powered submarine cable crossing red sea',
  'policy atlas signal without exact token boundary',
  'completely unrelated zebra quail'
 ]
 const ringTerms=[
  ['power'],
  ['power','ercot'],
  ['submarine','cable'],
  ['atlas'],
  ['missing','absent'],
  ['entity','power'],
  ['power','power','ercot']
 ]
 assert.deepEqual(mindlinkHits(searchable,ringTerms),reference(searchable,ringTerms))
})

test('mindlink automaton handles overlapping substring terms and empty term sets',()=>{
 const searchable=['xxabcdezz','abc','zzabcd']
 const ringTerms=[[],['abcd','bcde'],['abcde'],['bc'],['cd','zzab']]
 assert.deepEqual(mindlinkHits(searchable,ringTerms),reference(searchable,ringTerms))
 assert.equal(reference(searchable,ringTerms)[0],-1)
})

test('mindlink automaton matches randomized brute-force cases',()=>{
 let seed=7
 const random=()=>((seed=seed*1103515245+12345>>>0)/2**32)
 const alphabet='abcde'
 const word=length=>Array.from({length},()=>alphabet[Math.floor(random()*alphabet.length)]).join('')
 for(let round=0;round<40;round++){
  const searchable=Array.from({length:35},()=>word(20+Math.floor(random()*30)))
  const ringTerms=Array.from({length:12},()=>Array.from({length:1+Math.floor(random()*4)},()=>word(4+Math.floor(random()*5))))
  assert.deepEqual(mindlinkHits(searchable,ringTerms),reference(searchable,ringTerms))
 }
})

test('mindlink token cache preserves substring and short-term semantics',()=>{
 const repeated='benchmark dense entity repeat benchmark dense entity repeat'
 const searchable=['bc',repeated,'xxabcxy abc',repeated]
 const ringTerms=[['bc'],['peat'],['abcxy'],['xy'],['missing']]
 assert.deepEqual(mindlinkHits(searchable,ringTerms),reference(searchable,ringTerms))
})

test('mindlink falls back to full-text semantics for non-ascii-token patterns',()=>{
 const searchable=['xxabc123zz','upper ABC xy','multi abc-def']
 const ringTerms=[['abc123'],['ABC'],['abc-def']]
 assert.deepEqual(mindlinkHits(searchable,ringTerms),reference(searchable,ringTerms))
})

test('atlas integration uses the exact shared matcher and serves the browser module',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 assert.ok(app.includes("import {mindlinkHits} from './atlas-mindlinks.mjs'"))
 assert.ok(app.includes('function*(){for(let index=0;index<drawPts.length;index++)yield searchableAt(index)}'),'dense scan must stringify entities lazily')
 assert.ok(server.includes("'/atlas-mindlinks.mjs':['atlas-mindlinks.mjs','text/javascript']"))
 assert.ok(app.includes('const mindlinkLimit=dense?24:Infinity'),'dense visual layering must remain bounded')
 assert.ok(app.includes('canvas.onclick=e=>{'),'atlas click hit detection must remain wired')
})
