import test from 'node:test'
import assert from 'node:assert/strict'
import {buildGlobeLineCoordinates,entityAttributeData,hexColor,projectLatLon} from '../globe/earthgl.js'

test('webgl globe projection keeps front-center entities visible',()=>{
 const p=projectLatLon(0,0,0,0,100,100,50)
 assert.equal(p.x,100)
 assert.equal(p.y,100)
 assert.equal(p.z,1)
 const back=projectLatLon(0,Math.PI,0,0,100,100,50)
 assert.ok(back.z<0)
})

test('webgl globe packs entity attributes deterministically',()=>{
 const data=entityAttributeData([{lon:.5,lat:-.25,color:'#56c9ff',entity:{severity:.9}}])
 assert.equal(data.length,6)
 assert.equal(data[0],.5)
 assert.equal(data[1],-.25)
 assert.deepEqual([...data.slice(2,5)].map(v=>Math.round(v*100)/100),[0.34,0.79,1])
 assert.ok(Math.abs(data[5]-1.45)<1e-6)
 assert.deepEqual(hexColor('#fff'),[1,1,1])
})

test('webgl globe prepacks coastlines as rotation-independent segment vertices',()=>{
 const borders=[{geometry:{type:'Polygon',coordinates:[[[20,10],[21,10],[21,11],[20,10]]]}}]
 const lines=buildGlobeLineCoordinates({borders})
 assert.ok(lines.grid.length>0)
 assert.ok(lines.coast.length>0)
 assert.equal(lines.grid.length%8,0)
 assert.equal(lines.coast.length%8,0)
 assert.ok(Math.abs(lines.coast[0]-20*Math.PI/180)<1e-7)
 assert.ok(Math.abs(lines.coast[1]-10*Math.PI/180)<1e-7)
})
