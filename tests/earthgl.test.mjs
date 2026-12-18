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
 assert.equal(data.length,7)
 assert.ok(Math.abs(data[0]-0.46452135963892854)<1e-6)
 assert.ok(Math.abs(data[1]+0.24740395925452294)<1e-6)
 assert.ok(Math.abs(data[2]-0.8503006452922328)<1e-6)
 assert.deepEqual([...data.slice(3,6)].map(v=>Math.round(v*100)/100),[0.34,0.79,1])
 assert.ok(Math.abs(data[6]-1.45)<1e-6)
 assert.deepEqual(hexColor('#fff'),[1,1,1])
})

test('webgl globe prepacks coastlines as rotation-independent segment vertices',()=>{
 const borders=[{geometry:{type:'Polygon',coordinates:[[[20,10],[21,10],[21,11],[20,10]]]}}]
 const lines=buildGlobeLineCoordinates({borders})
 assert.ok(lines.grid.length>0)
 assert.ok(lines.coast.length>0)
 assert.equal(lines.grid.length%12,0)
 assert.equal(lines.coast.length%12,0)
 assert.ok(Math.abs(lines.coast[0]-0.33682408883346515)<1e-6)
 assert.ok(Math.abs(lines.coast[1]-0.17364817766693033)<1e-6)
 assert.ok(Math.abs(lines.coast[2]-0.9254165783983234)<1e-6)
 const denseRing=Array.from({length:300},(_,index)=>[(index%360)-180,10+Math.sin(index/24)*8])
 const denseBorders=[{geometry:{type:'Polygon',coordinates:[denseRing]}}]
 const denseHigh=buildGlobeLineCoordinates({borders:denseBorders})
 const denseLow=buildGlobeLineCoordinates({borders:denseBorders,detail:'low'})
 assert.ok(denseLow.coast.length<denseHigh.coast.length)
 assert.ok(denseLow.coast.length%12===0)
})
