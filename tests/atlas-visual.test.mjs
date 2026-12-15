import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('dense atlas uses luminous density bloom while preserving severity hierarchy',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes("x.globalCompositeOperation='lighter'"),'density bloom must composite additively')
 assert.ok(app.includes("x.fillStyle=color+'16'"),'density bloom must remain low-alpha')
 assert.ok(app.includes('e.severity>=.8?2.2:1.45'),'severe entities must retain visual hierarchy in dense mode')
 assert.ok(app.includes("x.fillStyle='#08141d'"),'land masses must be legible beneath the entity field')
})
