import test from 'node:test'
import assert from 'node:assert/strict'
import {resolveEdgeLabDataDir} from '../edge-data-dir.mjs'

test('configured edge data dir wins',()=>{
 assert.equal(resolveEdgeLabDataDir({configured:'/configured',exists:()=>true}),'/configured')
})

test('runtime edge lab fallback is used when container default absent',()=>{
 assert.equal(resolveEdgeLabDataDir({configured:'',exists:path=>path==='runtime/edge-lab'}),'runtime/edge-lab')
})

test('container default remains fallback when no runtime export exists',()=>{
 assert.equal(resolveEdgeLabDataDir({configured:'',exists:()=>false}),'/edge-data')
})
