import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('canvas animation loops are keyed per canvas and cleaned up on render',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['const canvasAnimations=new Map()','scheduleCanvasFrame(canvas,paint)','cancelCanvasAnimations()','canvas.isConnected'])assert.ok(app.includes(needle),needle)
 assert.equal(/[^A-Za-z]frame=requestAnimationFrame/.test(app),false)
})

test('ambient canvas loops stop entirely when reduced motion is preferred',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const unified=app.slice(app.indexOf('function unified(canvas)'),app.indexOf('function outletsView'))
 assert.ok(unified.includes('const reduced=matchMedia'))
 assert.ok(unified.includes('if(!reduced)scheduleCanvasFrame(canvas,paint)'))
 assert.equal(unified.includes('requestAnimationFrame(paint)'),false)
 const torus=app.slice(app.indexOf('function paintTorus(canvas)'),app.indexOf('function paintSpiral(canvas)'))
 assert.ok(torus.includes('if(!reduced)scheduleCanvasFrame(canvas,paint)'))
 const mindstream=app.slice(app.indexOf('function paintMindstream(canvas)'),app.indexOf('function nebulaView()'))
 assert.ok(mindstream.includes('if(!reduced)scheduleCanvasFrame(canvas,paint)'))
})

test('reduced-motion atlas layers can still repaint after toggles',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes('canvas.repaint=()=>paint(window.performance.now())'))
 assert.ok(app.includes("$('#unified')?.repaint?.()"))
})

test('mindstream nodes keep stable seeded positions and expose a text probe',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const mindstream=app.slice(app.indexOf('function paintMindstream(canvas)'),app.indexOf('function nebulaView()'))
 assert.ok(mindstream.includes('seed*2.399963'))
 assert.equal(mindstream.includes('index*2.399963'),false)
 assert.ok(mindstream.includes('if(pointer)'))
 assert.ok(mindstream.includes('streamprobe'))
 assert.ok(app.includes('Hover or tap a node to inspect the linked card.'))
})

test('mindstream probe has a fixed single-line layout under the canvas',()=>{
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.match(css,/#streamprobe\{[^}]*height:14px/)
 assert.match(css,/#streamprobe\{[^}]*white-space:nowrap/)
 assert.match(css,/#streamprobe\{[^}]*overflow:hidden/)
})

test('mindstream rotation pauses while the pointer is over the canvas',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const mindstream=app.slice(app.indexOf('function paintMindstream(canvas)'),app.indexOf('function nebulaView()'))
 assert.ok(mindstream.includes('frozenDrift=window.performance.now()/26000'))
 assert.ok(mindstream.includes('pointer?frozenDrift??now/26000'))
 assert.ok(mindstream.includes('frozenDrift=null'))
})
