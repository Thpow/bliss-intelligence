import test from 'node:test'
import assert from 'node:assert/strict'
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
