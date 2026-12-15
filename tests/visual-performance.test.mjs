import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {nebulaBenchmarkReport} from '../tools/visual-performance.mjs'

test('nebula benchmark fixture is deterministic dense execution evidence',()=>{
 const report=nebulaBenchmarkReport({pointCount:5000,dayCount:30,now:Date.parse('2026-12-15T20:00:00Z')})
 assert.equal(report.points.length,5000)
 assert.equal(report.summary.pointCount,5000)
 assert.equal(report.days.length,30)
 assert.equal(report.days.reduce((sum,day)=>sum+day.pointCount,0),5000)
 assert.equal(new Set(report.points.map(point=>point.id)).size,5000)
 assert.ok(report.points.every((point,index)=>!index||point.at>=report.points[index-1].at),'points are chronological')
 assert.ok(report.points.every(point=>point.price>0&&point.notionalUsd>0),'points carry positive price and notional')
})

test('visual performance harness separates representative hardware from headless evidence',()=>{
 const source=readFileSync(new URL('../tools/visual-performance.mjs',import.meta.url),'utf8')
 assert.equal(source.includes('--disable-gpu'),false,'representative harness must not disable GPU acceleration')
 for(const needle of ['--headless=new','headed-browser-host','headless-browser-process-not-representative-hardware','meets60hzDisplayTarget','longFramesOver34ms','pointerMoves','Emulation.setEmulatedMedia','prefers-reduced-motion','window.__nebulaBench.set'])assert.ok(source.includes(needle),needle)
})
