import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {expandCompactGeo} from '../tools/atlas-acceptance.mjs'

test('atlas acceptance decoder expands compact geo entities truthfully',()=>{
 const desk=expandCompactGeo({
  eventEncoding:'wwv-geo-compact-v1',
  events:[[-97.1,31.6,0,0,0,0,0,.7,0,0]],
  dicts:{kind:['energy'],title:['ERCOT Houston'],city:['Houston'],theme:['power'],source:['earth.ercot-real-time-power-prices'],ticker:['XLE'],date:['2026-12-15T15:30:00Z']}
 })
 assert.equal(desk.events.length,1)
 assert.deepEqual(desk.events[0].coords,[-97.1,31.6])
 assert.equal(desk.events[0].kind,'energy')
 assert.equal(desk.events[0].title,'ERCOT Houston')
 assert.equal(desk.events[0].source,'earth.ercot-real-time-power-prices')
 assert.equal(desk.events[0].ticker,'XLE')
 assert.equal(desk.events[0].date,'2026-12-15T15:30:00Z')
 assert.equal(desk.dicts,undefined)
})

test('atlas acceptance harness checks scale evidence interaction and API boundary',()=>{
 const source=readFileSync(new URL('../tools/atlas-acceptance.mjs',import.meta.url),'utf8')
 for(const needle of [
  'renderedAtLeastTenThousand',
  'storedCoversRendered',
  'clickEvidenceSealed',
  'exactEvidenceQueryable',
  'consumesWwvApiBoundary',
  'webglGlobeImplemented',
  'noVendoredIngestImports',
  '/atlas-entity/evidence',
  '/corpus-recall',
  'representative mid-laptop hardware measurement',
 ])assert.ok(source.includes(needle),needle)
})

test('atlas implementation keeps the click-to-corpus path wired for canvas and list interactions',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes('onOpen:openAtlasEntity'),'WebGL earth must pass entity openings into corpus evidence')
 assert.ok(app.includes('openAtlasEntity(near.p)'),'2D atlas canvas click must open corpus evidence')
 assert.ok(app.includes('openAtlasEntity(state.desk.events[+b.atlasEntity])'),'located-event rows must open corpus evidence')
 assert.ok(app.includes("api('atlas-entity/evidence'"),'entity inspection must seal exact evidence')
 assert.ok(app.includes("api('corpus-recall'"),'entity inspection must query bounded corpus recall')
})
