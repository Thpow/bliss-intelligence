import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {geoEntityEvidenceBody,geoEntityRef,normalizeGeoEntity} from '../geo/entity-evidence.mjs'

test('geo entity evidence identity is stable and drops unexpected nested payloads',()=>{
 const entity=normalizeGeoEntity({title:'Port congestion rises',source:'earth.port-la-long-beach-congestion',city:'Los Angeles',theme:'logistics',ticker:'XLE',lat:33.730001,lon:-118.260001,severity:.8,observedAt:'2026-12-15T12:00:00Z',ignored:{nested:'payload'}})
 assert.equal(entity.lat,33.73)
 assert.equal(entity.lon,-118.26)
 assert.equal(geoEntityRef(entity),geoEntityRef({...entity}))
 assert.equal('ignored' in entity,false)
 const body=geoEntityEvidenceBody(entity)
 assert.match(body,/Port congestion rises/)
 assert.match(body,/observational evidence/)
 assert.doesNotMatch(body,/nested/)
})

test('geo entity evidence validation fails closed',()=>{
 assert.throws(()=>normalizeGeoEntity({source:'earth.test'}),/title is required/)
 assert.throws(()=>normalizeGeoEntity({title:'x',source:'bad source!'}),/source is invalid/)
assert.equal(normalizeGeoEntity({title:'x',source:'World events'}).source,'World events')
 assert.throws(()=>normalizeGeoEntity({title:'x',source:'earth.test',lat:91}),/lat is invalid/)
})

test('client evidence mapping preserves wwv geojson coordinate order',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes('lat:entity.coords?.[1]??entity.lat,lon:entity.coords?.[0]??entity.lon'))
})

test('operator-triggered entity evidence is mixed provenance',()=>{
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 assert.ok(server.includes("provenance:'mixed',\n    sourceRefs:[ref,'geo-entity-evidence'"))
})
