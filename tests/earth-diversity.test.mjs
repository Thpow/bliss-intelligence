import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'

function diverseTopEntities(){
 const source=readFileSync('app.js','utf8')
 const start=source.indexOf('function diverseTopEntities')
 const end=source.indexOf('\nfunction earthView',start)
 assert.ok(start>=0&&end>start,'diverseTopEntities implementation exists')
 return new Function(`${source.slice(start,end)};return diverseTopEntities`)()
}

test('earth severity list diversifies sources before repeating a dominant layer',()=>{
 const select=diverseTopEntities()
 const events=[
  ...Array.from({length:8},(_,index)=>({title:`Hormuz vessel ${index}`,source:'earth.hormuz-transit-crossings',severity:.94})),
  {title:'Quake swarm',source:'earthquakes',severity:.9},
  {title:'Aurora expansion',source:'earth.noaa-aurora-ovation',severity:.8},
  {title:'Airport context',source:'earth.ourairports-airports',severity:.7},
 ]
 const picked=select(events,4)
 assert.deepEqual(picked.map(row=>row.source),['earth.hormuz-transit-crossings','earthquakes','earth.noaa-aurora-ovation','earth.ourairports-airports'])
 assert.equal(picked[0].title,'Hormuz vessel 0')
})

test('earth severity list fills spare slots without exact title duplicates',()=>{
 const select=diverseTopEntities()
 const events=[
  {title:'Hormuz vessel one',source:'earth.hormuz-transit-crossings',severity:.94},
  {title:'Hormuz vessel one',source:'earth.hormuz-transit-crossings',severity:.94},
  {title:'Hormuz vessel two',source:'earth.hormuz-transit-crossings',severity:.93},
  {title:'Quake swarm',source:'earthquakes',severity:.9},
 ]
 const picked=select(events,3)
 assert.deepEqual(picked.map(row=>row.title),['Hormuz vessel one','Quake swarm','Hormuz vessel two'])
})
