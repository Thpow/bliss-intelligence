import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {activationAdvisor,sourceActivationAdvice} from '../atlas-source-advisor.mjs'

test('activation advisor ranks unrepresented high-signal categories ahead of represented low-value feeds',()=>{
 const sources=[
  {id:'arcgis.active',name:'Active NOAA Weather',category:'aviation',format:'json',profile:'core'},
  {id:'earth.treasury-fiscal-test',name:'Treasury fiscal market rates',category:'fiscal-markets',format:'json',profile:'core'},
  {id:'generated.school-test',name:'example school assessment site',category:'intelligence',format:'geojson',profile:'generated'},
 ]
 const categoryTotals=[
  {category:'aviation',total:100,active:40},
  {category:'fiscal-markets',total:30,active:0},
  {category:'intelligence',total:9000,active:7},
 ]
 const fiscal=sourceActivationAdvice(sources[1],{activeIds:['arcgis.active'],categoryTotals})
 const generated=sourceActivationAdvice(sources[2],{activeIds:['arcgis.active'],categoryTotals})
 assert.ok(fiscal.score>generated.score)
 assert.equal(fiscal.recommendation,'inspect-first')
 assert.ok(fiscal.cautions.some(item=>item.includes('one-way persistent')))
 const advisor=activationAdvisor({sources,activeIds:['arcgis.active']},{limit:2})
 assert.equal(advisor.method,'metadata-heuristic-v1')
 assert.equal(advisor.evaluatedInactive,2)
 assert.equal(advisor.candidates[0].id,'earth.treasury-fiscal-test')
 assert.ok(!advisor.candidates.some(candidate=>candidate.id==='arcgis.active'))
 assert.ok(advisor.limitations[0].includes('do not prove endpoint cost'))
})

test('activation advisor diversifies instead of filling the scout with one repeated category',()=>{
 const sources=[
  ...Array.from({length:5},(_,index)=>({id:`earth.rate-${index}`,name:`Rate ${index}`,category:'official-rates',format:'json',profile:'core'})),
  {id:'earth.port-shipping',name:'Port shipping congestion',category:'maritime',format:'json',profile:'core'},
  {id:'earth.grid-power',name:'Power grid marginal price',category:'energy',format:'json',profile:'core'},
 ]
 const advisor=activationAdvisor({sources,activeIds:[]},{limit:4})
 assert.equal(advisor.candidates.filter(candidate=>candidate.category==='official-rates').length,2)
 assert.ok(advisor.candidates.some(candidate=>candidate.category==='maritime'))
 assert.ok(advisor.candidates.some(candidate=>candidate.category==='energy'))
})

test('source scout is wired truthfully into catalog api and inspector',()=>{
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.ok(server.includes("import {activationAdvisor} from './atlas-source-advisor.mjs'"))
 assert.ok(server.includes('activationAdvisor:advisor'))
 assert.ok(app.includes('Activation scout'))
 assert.ok(app.includes('metadata heuristic · inspect-first'))
 assert.ok(app.includes('source.cautions'))
 assert.ok(app.includes('one-way and persistent'))
 assert.ok(css.includes('.advisorbox'))
})
