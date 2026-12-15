import test from 'node:test'
import assert from 'node:assert/strict'
test('brain corpus uses semantic colors dendrites and curved synapses',()=>{
 const brain=readFileSync(new URL('../brain.js',import.meta.url),'utf8')
 for(const needle of ['topicColors','neuronColor','quadraticCurveTo','semanticLinks','dendrites and curved synapses'.includes('x')?'':'curvedLink'])if(needle)assert.ok(brain.includes(needle),needle)
})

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
 assert.ok(unified.includes('if(!reduced&&!dense)scheduleCanvasFrame(canvas,paint)'))
 assert.equal(unified.includes('requestAnimationFrame(paint)'),false)
 const torus=app.slice(app.indexOf('function paintTorus(canvas)'),app.indexOf('function paintSpiral(canvas)'))
 assert.equal(torus.includes('scheduleCanvasFrame(canvas,paint)'),false,'nebula torus uses compositor CSS motion instead of an ambient canvas repaint loop')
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

test('brain animation handles are per-canvas reduced-motion aware and probe-safe',()=>{
 const brain=readFileSync(new URL('../brain.js',import.meta.url),'utf8')
 for(const needle of ['canvas.brainFrame','cancelAnimationFrame(canvas.brainFrame)','canvas.isConnected','prefers-reduced-motion','if(replay.playing||(!reduced&&','const probe=document.querySelector'])assert.ok(brain.includes(needle),needle)
 assert.equal(brain.includes("document.querySelector('#brainprobe').textContent"),false)
})

test('mind graph drag distance and layout cache use stable origins and content versions',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const mind=app.slice(app.indexOf('function mindgraph(canvas)'),app.indexOf('let current='))
 assert.ok(mind.includes('sx:e.offsetX,sy:e.offsetY'))
 assert.ok(mind.includes('sx:drag.sx,sy:drag.sy'))
 assert.ok(mind.includes('Math.hypot(e.offsetX-drag.sx,e.offsetY-drag.sy)'))
 assert.ok(app.includes('mindLayoutKey'))
 assert.ok(app.includes('mindFitKey'))
 assert.ok(app.includes('${n.name}:${n.version}'))
 assert.ok(app.includes('else if(mindFitKey!==fitKey){fitMindCamera(w,h)'))
 assert.equal(app.includes('const layoutKey=`${w}x${h}`'),false)
 assert.equal(app.includes('mindnodes.length!==state.notes.length'),false)
})

test('nebula spiral is pc4-labeled animated and inspectable',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const torus=app.slice(app.indexOf('function paintTorus(canvas)'),app.indexOf('function paintSpiral(canvas)'))
 const spiral=app.slice(app.indexOf('function paintSpiral(canvas)'),app.indexOf('function enginesView(){'))
 for(const needle of ['canvas.nebulaHits=hits','canvas.onpointermove','canvas.onclick','spiralprobe','PC4 fill'])assert.ok(spiral.includes(needle),needle)
 assert.ok(app.includes('PC4 · ONE LOOP PER DAY'))
 assert.ok(app.includes('nebulasweep'),'nebula scan sweep must be compositor-driven rather than repainting the full canvas every frame')
 assert.ok(app.includes('<button type="button" class="nebuladay" data-nebuladay'))
 assert.ok(app.includes('PC4 execution day'))
 assert.ok(spiral.includes('projectionDays=Math.max(7,report.days.length)'),'nebula spiral must retain a multi-loop scaffold even when only one execution day exists')
 assert.ok(torus.includes('for(let ring=0;ring<24;ring++)'),'sparse torus scaffold must stay densely woven')
 assert.ok(torus.includes('for(let band=0;band<10;band++)'),'sparse torus scaffold must include minor luminous bands')
 assert.ok(torus.includes('const chronological=[...projected].sort((a,b)=>a.point.at-b.point.at)'),'torus trails must be chronological rather than depth-order artifacts')
 assert.ok(torus.includes('Math.min(4.4,point.count*.3)'),'sparse torus fills must scale enough to remain visible')
 assert.ok(torus.includes('radius*3.1'),'sparse torus fills must carry a low-alpha halo')
 assert.ok(spiral.includes('for(let dayIndex=0;dayIndex<projectionDays;dayIndex++)for(let step=0;step<96;step++)'),'sparse spiral must draw a continuous luminous time scaffold')
 assert.ok(spiral.includes('labelIndexes'),'spiral must curate key day labels instead of labeling every loop in a pile')
 assert.ok(spiral.includes('dayLabels.sort((a,b)=>a.index-b.index)'),'curated spiral labels must use stable chronological ordering')
 assert.ok(spiral.includes('Math.min(2.7,point.count*.28)'),'sparse spiral fills must scale enough to remain visible')
 assert.ok(spiral.includes('radius*2.7'),'sparse spiral fills must carry a low-alpha halo')
 assert.ok(spiral.includes('GHOST SCAFFOLD · NO OBSERVED FILLS'),'empty spiral must truthfully label ghost geometry as unobserved')
 assert.ok(spiral.includes('OBSERVED LOOPS'),'spiral center must distinguish observed loops from persistent scaffold')
 assert.equal(spiral.includes('scheduleCanvasFrame(canvas,paint)'),false,'nebula spiral motion must remain compositor-driven and reduced-motion safe')
 assert.ok(app.includes('nebulaGradient=x.createRadialGradient'),'nebula torus must use luminous depth rather than a flat black field')
 assert.ok(app.includes('staticCanvas.width=canvas.width'),'nebula canvases must cache expensive instrument scaffolding offscreen')
 assert.ok(app.includes('const dense=projected.length>500'),'nebula torus must switch dense point clouds to batched drawing')
 assert.ok(app.includes('const densePoints=report.points.length>500'),'nebula spiral must switch dense point clouds to batched drawing')
 assert.ok(app.includes('new Path2D()'),'dense nebula rendering must batch paths instead of thousands of shadowed arcs')
 assert.ok(app.includes("has('bench'))window.__nebulaBench"),'dense benchmark hook must be explicit and query-gated')
 assert.ok(app.includes("!window.__nebulaBench?.active"),'benchmark hook must keep polling from replacing its explicit fixture')
 assert.ok(app.includes('nebulaSceneCache'),'nebula scene bitmaps must survive routine DOM refreshes')
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.ok(css.includes('nebulaphase 9s steps(24)'),'nebula phase motion must use deterministic low-power steps')
 assert.ok(css.includes('nebulasweep 18s steps(30)'),'nebula scan motion must use deterministic low-power steps')
 assert.ok(css.includes('@media(prefers-reduced-motion:reduce){.nebulaphase,.nebulasweep{animation:none}}'),'reduced motion must fully stop nebula compositor animation')
})

test('browser hash edits re-enter the matching cockpit route',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['const viewForHash=()=>hashViews','window.onhashchange','resetViewData()','view=viewForHash()'])assert.ok(app.includes(needle),needle)
})

test('mind corpus uses bounded cluster layout instead of quadratic force simulation',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const layout=app.slice(app.indexOf('function layoutMind(cw,ch){'),app.indexOf('function fitMindCamera(cw,ch){'))
 assert.ok(layout.includes('const clusters={'))
 assert.ok(layout.includes('index*2.399963'))
 assert.equal(layout.includes('for(let a=0;a<nodes.length;a++)for(let b=a+1;b<nodes.length;b++)'),false)
 const paint=app.slice(app.indexOf('function paint(){'),app.indexOf('paint();mindrepaint=paint'))
 assert.ok(paint.includes('overview&&Math.max(A.deg,B.deg)<3'))
 assert.ok(paint.includes('overviewLabels.has(x)'))
 assert.ok(paint.includes("c.font='10px Consolas,monospace'"))
 assert.ok(paint.includes('const candidates=[]'))
 assert.ok(paint.includes('overviewLabels.has(x)&&overviewLabelKinds.has(x.n.kind)'))
})

test('atlas uses density-aware cached rendering for very large entity sets',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 const unified=app.slice(app.indexOf('function unified(canvas){'),app.indexOf('function outletsView(){'))
 for(const needle of ['const dense=pts.length>40','const staticCanvas=document.createElement','paintStatic()','c.drawImage(staticCanvas,0,0,w,h)','density-optimized rendering'])assert.ok(unified.includes(needle),needle)
 assert.ok(unified.includes('if(layers.routes&&!dense)'),'dense mode must skip per-entity static routes')
 assert.ok(unified.includes('if(layers.routes&&!dense&&!reduced)'),'dense mode must skip animated route pulses')
 assert.ok(unified.includes('if(!reduced&&!dense)scheduleCanvasFrame(canvas,paint)'),'dense mode must not run a constant ambient repaint loop')
assert.ok(app.includes("(view==='Atlas'||view==='Earth')?{desk:atlasFingerprint(next.desk),notes:next.notes,market:next.market}:next"),'atlas render fingerprint ignores unrelated job and cost churn')
assert.ok(app.includes("headers['If-None-Match']=cached.etag"),'client must reuse unchanged live state snapshots')
assert.ok(server.includes("req.headers['if-none-match']===etag"),'server must return 304 for unchanged live state snapshots')
assert.ok(server.includes("const noteSummaries=notes().map(({text,...note})=>note)"),'state polling must omit bulky note bodies')
assert.ok(server.includes("path==='/notes-full'"),'memory views must have a full-note endpoint')
assert.ok(server.includes("path==='/state-core'"),'routine cockpit polling must use a compact core state endpoint')
assert.ok(server.includes("path==='/geo-state'"),'heavy atlas entity payloads must be separated from routine cockpit polling')
assert.ok(app.includes("await api('state-core')"),'client must poll compact core state')
assert.ok(app.includes("await api('geo-state')"),'atlas must fetch heavy geo state only when needed')
assert.ok(app.includes('function atlasFingerprint(desk){'),'atlas must use a compact geospatial render fingerprint')
assert.ok(app.includes('Date.now()-geoLoadedAt>15000'),'atlas geo refresh must be slower than routine cockpit polling')
assert.ok(server.includes("eventEncoding:'wwv-geo-compact-v1'"),'geo state must use a compact dictionary encoding')
assert.ok(app.includes('function expandGeoPayload(desk){'),'client must expand compact geo entities locally')
assert.ok(app.includes('geoExpansionCache.has(desk)'),'unchanged geo etag responses must reuse expanded entity objects')
assert.ok(app.includes("else if((view==='Atlas'||view==='Earth')&&geoUpdated)"),'atlas entity refreshes must repaint the canvas without replacing the whole cockpit')
assert.ok(app.includes('const searchable=drawPts.map'),'memory-to-entity links must not rebuild search text for every note/entity pair')
assert.ok(app.includes('d.geoVersion'),'dense static atlas cache must invalidate when live entity positions change')
assert.ok(!app.includes('sample+=`${event.id}:${event.kind}`'),'entity ordering must not force full cockpit replacement on position-only geo updates')
 assert.ok(unified.includes('earth.noaa-aurora-ovation'),'dense mode must render aurora grid samples as a continuous polar glow')
assert.ok(unified.includes("globalCompositeOperation='lighter'"),'aurora density glow must use additive compositing')
assert.ok(unified.includes('const hitIndex=new Map()'),'atlas hover must use a spatial hit index instead of scanning every dense entity per mouse event')
assert.ok(unified.includes('maxDpr:denseInput?1:Infinity'),'dense atlas must cap backing-store resolution because dense point rendering does not benefit from retina upscaling')
assert.ok(unified.includes('staticCanvas.width=canvas.width'),'atlas static cache must match the canvas backing store rather than forcing scaled low-resolution redraws')
assert.ok(app.includes('const atlasWorldCache={key'),'atlas world base must survive cockpit and geo-data invalidations')
assert.ok(unified.includes('function worldBase(){'),'atlas must render the 100k-vertex border mesh into a reusable base layer')
assert.ok(unified.includes('x.drawImage(worldBase(),0,0,w,h)'),'static atlas invalidations must composite cached land masses instead of retracing every border')
assert.ok(unified.includes('requestAnimationFrame(applyHit)'),'atlas hover updates must be coalesced to one hit test per animation frame')
assert.ok(unified.includes('dense?mindlinks.slice(0,24):mindlinks'),'dense mode must bound memory hairlines so the earth remains readable')
assert.ok(unified.includes('const occupied=new Set()'),'dense mode must spatially deduplicate saturated point clusters')
 const market=readFileSync(new URL('../market.mjs',import.meta.url),'utf8')
 assert.ok(market.includes('events:located.slice(0,10000)'))
})

test('atlas source query and rendered catalog survive live rerenders',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['atlasSourceQuery','atlasSourceCache','atlasSourceRequest','request!==atlasSourceRequest','value="${esc(atlasSourceQuery)}"','loadSources(atlasSourceQuery)','loadSources(atlasSourceQuery,true)'])assert.ok(app.includes(needle),needle)
 for(const needle of ['entityCount=state.desk?.entityStats?.layers?.[source.id]','entities in the bounded living-earth sample','catalog → ingest → entity substrate → sealed evidence path is active','source.active?'])assert.ok(app.includes(needle),needle)
})

test('desktop navigation exposes every cockpit instead of horizontal clipping',()=>{
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 const nav=css.match(/nav\{[^}]+\}/)?.[0]||''
 assert.ok(nav.includes('display:grid'))
 assert.ok(nav.includes('repeat(9,minmax(0,1fr))'))
 assert.ok(nav.includes('overflow:visible'))
})

test('mobile navigation exposes every cockpit instead of clipping overflow',()=>{
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 const mobile=css.slice(css.indexOf('@media(max-width:680px)'))
 assert.ok(mobile.includes('display:grid;grid-template-columns:repeat(5,minmax(0,1fr))'))
 assert.ok(mobile.includes('overflow:visible'))
})

test('living earth uses webgl with a cached 2d fallback instead of repainting the planet every frame',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const fallback=app.slice(app.indexOf('function paintEarth2d(canvas){'),app.indexOf('function paintEarth(canvas){'))
 for(const needle of ['const sceneCanvas=document.createElement','paintScene(rotation,tilt)','c.drawImage(sceneCanvas,0,0,w,h)','setTimeout(ambientTick,420)','Math.floor(ambient/.012)*.012','ourairports-airports','userRotation','ambientRotation+userRotation'])assert.ok(fallback.includes(needle),needle)
 assert.equal(fallback.includes('scheduleCanvasFrame(canvas,paint)'),false)
 const wrapper=app.slice(app.indexOf('function paintEarth(canvas){'),app.indexOf('function unified(canvas){'))
 assert.ok(wrapper.includes('paintEarthGl'))
 assert.ok(wrapper.includes('paintEarth2d'))
})


test('operator cockpit keeps radar labels outside nodes and animates pipeline connectors safely',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.ok(app.includes('shortRole'))
 assert.ok(app.includes('orbit+18'))
 assert.ok(app.includes('data.cap.perTrade/data.cap.daily'))
 assert.ok(css.includes('@keyframes pipeflow'))
 assert.ok(css.includes('@media(prefers-reduced-motion:reduce){.pipestation:not(:last-of-type):after'))
})


test('mindstream zero state shows configured source lanes without fabricating events',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 const ingest=readFileSync(new URL('../mindstream-ingest.mjs',import.meta.url),'utf8')
 assert.ok(ingest.includes('MINDSTREAM_SOURCE_NAMES'))
 assert.ok(server.includes('awaiting first ingest cycle'))
 assert.ok(app.includes('AWAITING FIRST LIVE EVENT'))
 assert.ok(app.includes('source.pending'))
 assert.ok(app.includes('mindstreamIngestData?.sources'))
})


test('mind graph labels use collision-free screen-space layout',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes('const candidates=[]'))
 assert.ok(app.includes('hit.y+11'))
 assert.ok(app.includes('measureText(item.label)'))
 assert.ok(!app.includes('const crowded=labelBoxes.some'))
})
