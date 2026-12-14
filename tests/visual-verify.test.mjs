import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {visualViews} from '../tools/visual-verify.mjs'

test('visual verification covers every routed cockpit exactly once',()=>{
 const expected=['overview','atlas','mind','mindstream','nebula','engines','brain','workspace','strata','pipeline','budget','pnl','approvals','outlets','agents','markets','memory']
 assert.deepEqual(visualViews.map(view=>view.id),expected)
 assert.equal(new Set(visualViews.map(view=>view.hash)).size,visualViews.length)
 for(const view of visualViews){
  assert.ok(view.title.length>3,view.id)
  assert.ok(view.need.length>=3,view.id)
 }
})

test('visual verification isolates workspace state and handles CLI paths robustly',()=>{
 const source=readFileSync(new URL('../tools/visual-verify.mjs',import.meta.url),'utf8')
 assert.ok(source.includes('copyVerificationWorkspace'))
 assert.ok(source.includes('cwd:workspace'))
 const verifyBody=source.slice(source.indexOf('export async function verifyVisualCockpits'))
 assert.ok(verifyBody.indexOf('const chrome=chromePath()')<verifyBody.indexOf('copyVerificationWorkspace(cwd,outDir)'))
 assert.ok(source.includes('fileURLToPath(import.meta.url)===resolve(process.argv[1])'))
 assert.ok(source.includes('rmSync(workspace'))
 assert.ok(source.includes('dirname(sourceRoot)'))
 assert.ok(source.includes('bliss-visual-context-'))
 assert.ok(source.includes('symlinkSync(join(parent,entry.name),join(sandbox,entry.name)'))
 assert.ok(source.includes("process.once('SIGINT',interrupt)"))
 assert.ok(source.includes("process.removeListener('SIGINT',interrupt)"))
})
