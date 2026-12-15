import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
test('operating constellation is dense truthful structure',()=>{
 for(const x of ['function loopConstellation(steps)','Evidence operating constellation','EXACT METRICS','looporbit outer','loopscan','loopspoke','loopnodecore','sparse or zero values are truthful idle telemetry','not hidden activity or authority'])assert.ok(app.includes(x),x)
 const start=app.indexOf('function operatingLoop(){'),body=app.slice(start,app.indexOf('function costLedger()',start))
 assert.ok(body.includes('${loopConstellation(steps)}'),'inserted in operating loop')
 assert.ok(!body.includes('0/0'),'no fabricated zero denominator')
})
test('nodes are keyboard and click accessible routes to evidence cockpits',()=>{
 for(const x of ['data-view="${esc(target)}"','role="button" aria-label="Open ${esc(target)} cockpit','e.target?.classList?.contains(\'loopnode\')','dispatchEvent(new MouseEvent','[data-loop-inspect]'])if(x==='[data-loop-inspect]')assert.ok(!app.includes(x),'no dead inspector');else assert.ok(app.includes(x),x)
 const clickSelector=app.split('\n').find(line=>line.includes('const b=e.target.closest('))
 assert.ok(clickSelector?.includes('[data-view]'),'svg route participates in existing navigation')
})
test('animation is bounded reduced motion safe and uses no animation loop',()=>{
 for(const x of ['@keyframes looppulse','@media(prefers-reduced-motion:reduce){.loophub .hubhalo{animation:none}'])assert.ok(css.includes(x),x)
 const start=app.indexOf('function loopConstellation(steps)'),chunk=app.slice(start,app.indexOf('function operatingLoop(){',start))
 assert.equal(chunk.includes('requestAnimationFrame'),false)
 assert.equal(chunk.includes('<canvas'),false)
 assert.equal((chunk.match(/setInterval|setTimeout/g)||[]).length,0)
})
