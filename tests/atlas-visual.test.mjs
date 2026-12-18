import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('dense atlas uses luminous density bloom while preserving severity hierarchy',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes("x.globalCompositeOperation='lighter'"),'density bloom must composite additively')
 assert.ok(app.includes("x.fillStyle=color+'16'"),'density bloom must remain low-alpha')
 assert.ok(app.includes('e.severity>=.8?2.2:1.45'),'severe entities must retain visual hierarchy in dense mode')
 assert.ok(app.includes('entities.bloom'),'dense bloom must be cached separately so additive compositing is preserved')
 assert.ok(app.includes('entities.core'),'dense severity-colored cores must remain in the cached entity layer')
 assert.ok(app.includes("fillStyle='#08141d'"),'land masses must be legible beneath the entity field')
})


test('living earth serves the WebGL renderer module',()=>{
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const gl=readFileSync(new URL('../globe/earthgl.js',import.meta.url),'utf8')
 assert.ok(server.includes("'/globe/earthgl.js'"))
 assert.ok(app.includes('paintEarthGl'))
 assert.ok(gl.includes('gl.drawArrays(gl.POINTS'))
 assert.ok(gl.includes('buildGlobeLineCoordinates'))
 assert.ok(gl.includes('coastLow:gl.createBuffer()'),'adaptive drag coastline buffer must actually exist')
 assert.ok(gl.includes("detail:'low'"),'adaptive drag coastline geometry must be built explicitly')
})
