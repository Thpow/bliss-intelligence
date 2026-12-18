import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('each profit center has a routable five-second instrument screen',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ['engineCenterFromHash','/^engines-(pc[1-5])$/i','ENGINE_GATE_TASKS','ENGINE_SCREEN_LINKS','engineInstrumentScreen','OPEN INSTRUMENT','instrument screen · evidence-derived · no execution authority','the five-second operating answer','REPLAY EVIDENCE','activity input to gate','INPUT','ENGINE','OUTPUT','GATE','NO LINKED DATASET','windowed','no commercial outlet'])assert.ok(app.includes(needle),needle)
 for(const center of ['PC1','PC2','PC3','PC4','PC5']){
  assert.ok(app.includes(`${center}:`),center)
  assert.ok(app.includes(`#engines-\${engine.centerId.toLowerCase()}`),'cards route to dedicated screens')
 }
 assert.ok(app.indexOf('const selectedCenter=engineCenterFromHash()')<app.indexOf('return `<article class="enginesview"'),'dedicated screen renders before aggregate grid')
 assert.ok(app.includes("if(next==='Engines')"),'engine subhash navigation refreshes even when the view name is unchanged')
 const css=readFileSync('style.css','utf8')
 for(const needle of ['.engineinstrument','.instrumenthero','.instrumentdial','.instrumentfacts','.instrumentflow','.instrumentbeam','.instrumentcolumns','@media(max-width:620px)','radial-gradient(circle,#071119 58%,transparent 59%),conic-gradient','-webkit-line-clamp:2'])assert.ok(css.includes(needle),needle)
})


test('profit center cards precede supporting engines panels for the one-look promise',()=>{
 const app=readFileSync('app.js','utf8')
 const viewStart=app.indexOf('return `<article class="enginesview"')
 assert.ok(viewStart>=0)
 const grid=app.indexOf('<div class="enginegrid">',viewStart)
 const sas=app.indexOf('${sasTruthStrip',viewStart)
 assert.ok(grid>=0&&sas>grid,'engine grid must precede supporting panels')
})
