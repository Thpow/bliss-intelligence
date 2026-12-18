import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('memory views are unified as lenses over one memory continuum',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ['memoryContinuum','ONE MEMORY, FOUR LENSES','SEALED BRAIN','canonical hash-chain memory','LEGACY MIND','memoryContinuum(\'Memory\')+notebook()'])assert.ok(app.includes(needle),needle)
 for(const needle of ["memoryContinuum('Mind')+mindView()","memoryContinuum('Brain')+brainView(brain,brainRegion)","memoryContinuum('Workspace')+workspaceView()"])assert.ok(app.includes(needle),needle)
 const css=readFileSync('style.css','utf8')
 assert.ok(css.includes('.memorycontinuum'))
})
