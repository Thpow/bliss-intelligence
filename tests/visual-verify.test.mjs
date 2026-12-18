import test from 'node:test'
import assert from 'node:assert/strict'
import {chmodSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {copyVerificationWorkspace,visualViews} from '../tools/visual-verify.mjs'
import {basename,dirname,join} from 'node:path'
import {tmpdir} from 'node:os'

test('visual verification covers every routed cockpit exactly once',()=>{
 const expected=['overview','atlas','earth','mind','mindstream','nebula','engines','brain','workspace','strata','pipeline','budget','pnl','approvals','outlets','agents','markets','memory','evidence']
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
 assert.ok(source.includes('rmSync(cleanupRoot'))
 assert.ok(source.includes('dirname(sourceRoot)'))
 assert.ok(source.includes('bliss-visual-context-'))
 assert.ok(source.includes('symlinkSync(join(parent,entry.name),join(sandbox,entry.name)'))
 assert.ok(source.includes("process.once('SIGINT',interrupt)"))
 assert.ok(source.includes("process.removeListener('SIGINT',interrupt)"))
 assert.ok(source.includes('baseUrl:arg(\'url\')'))
 assert.ok(source.includes('${baseUrl||`http://127.0.0.1:${port}`}/'))
 assert.ok(source.includes('screenshotDurationMs'))
 assert.ok(source.includes('domDurationMs'))
 assert.ok(source.includes('wallDurationMs'))
 assert.ok(source.includes('const durationMs=captureDurationMs'),'the <=5s cockpit gate must measure one page load, not two independent proof captures added together')
 assert.ok(!source.includes('Math.max(screenshotDurationMs,domDurationMs)'),'the <=5s cockpit gate must not sum or dual-load screenshot and DOM evidence')
})

test('verification workspace fallback preserves sibling context and removes the whole sandbox',t=>{
 const parent=mkdtempSync(join(tmpdir(),'bliss-visual-parent-'))
 const checkout=join(parent,'checkout'),sibling=join(parent,'sas-geo-intelligence')
 mkdirSync(checkout,{recursive:true})
 mkdirSync(sibling,{recursive:true})
 writeFileSync(join(checkout,'marker.txt'),'checkout')
 writeFileSync(join(sibling,'marker.txt'),'sibling')
 chmodSync(parent,0o555)
 try{
  const copied=copyVerificationWorkspace(checkout,'runtime/visual-verification')
  const sandbox=dirname(copied.workspace)
  assert.equal(copied.cleanupRoot,sandbox)
  assert.equal(basename(copied.workspace),'checkout')
  assert.ok(existsSync(join(copied.workspace,'marker.txt')))
  assert.ok(existsSync(join(sandbox,'sas-geo-intelligence','marker.txt')))
  rmSync(copied.cleanupRoot,{recursive:true,force:true})
  assert.equal(existsSync(sandbox),false)
 }finally{
  chmodSync(parent,0o755)
  rmSync(parent,{recursive:true,force:true})
 }
})


test('visual verifier includes a mobile mindstream viewport proof',()=>{
 const tool=readFileSync(new URL('../tools/visual-verify.mjs',import.meta.url),'utf8')
 assert.ok(tool.includes('expandedVisualViews'))
 assert.ok(tool.includes('-mobile'))
 assert.ok(tool.includes('width:390,height:844'))
 assert.ok(tool.includes('view.mobile?10000:20000'))
})

test('memory reference lists are grouped and collapsible instead of dense unbounded walls',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes('function refsGrouped'))
 assert.ok(app.includes('refmore'))
 assert.ok(app.includes('refsGrouped(n.back)'))
 assert.ok(app.includes('refsGrouped(n.links)'))
})

test('agent fleet zero state includes the full mission-control lattice',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes('function agentLattice'))
 assert.ok(app.includes('Mission control lattice'))
 assert.ok(app.includes('latticeflow')===false) // motion lives in css, not javascript timers
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.ok(css.includes('.agentlattice'))
 assert.ok(css.includes('@keyframes latticeflow'))
})

test('populated agent fleet keeps the mission-control lattice interactive',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes("const populatedLattice=view==='Agents'&&rows?agentLattice():''"))
 assert.ok(app.includes('data-job="${esc(node.job.id)}"'))
 assert.ok(app.includes('button,[data-job],[data-outlet],[data-allocation-outlet],[data-note],[data-review-cite],[data-mk],[data-stream-id]'))
 assert.ok(app.includes('e.target?.dataset?.job'))
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.ok(css.includes('.latticenode.clickable'))
 assert.ok(css.includes('prefers-reduced-motion'))
})

test('revenue outlets expose a truthful interactive constellation',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes('function revenueConstellation'))
 assert.ok(app.includes('ring color shows gate status; labels show filed deliverables, not revenue'))
 assert.ok(app.includes('data-outlet="${esc(o.id)}"'))
 assert.ok(app.includes('function outletMission'))
 assert.ok(app.includes('e.target?.dataset?.outlet'))
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.ok(css.includes('.revenueorbit'))
 assert.ok(css.includes('transform-box:fill-box'))
 assert.ok(css.includes('@media(prefers-reduced-motion:reduce){.revorbitring,.revlink,.revhalo{animation:none}}'))
})

test('atlas entity inspection seals exact corpus evidence before ranked recall',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 assert.ok(app.includes("atlas-entity/evidence"))
 assert.ok(app.includes('exact entity evidence'))
 assert.ok(server.includes('normalizeGeoEntity(data.entity)'))
 assert.ok(server.includes('geo-entity-evidence'))
})

test('center pnl zero state appears when centers exist only as zero rows',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes('hasOperatingCashflows'))
 assert.ok(app.includes('Ledger reactor at zero'))
 assert.ok(!app.includes('const zeroState=entries.length?'))
})

test('atlas source constellation exposes runtime ingestion health',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 assert.ok(app.includes('sourcehealth'))
 assert.ok(app.includes('FLOWING'))
 assert.ok(server.includes('fetchWwvHealth'))
 assert.ok(server.includes('healthCounts'))
 assert.ok(server.includes('seederHealth[source.id]'))
})


test('atlas alert console aggregates skip diagnostics by detector and reason',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(app.includes('function alertSkipDiagnostics'))
 assert.ok(app.includes('byDetector'))
 assert.ok(app.includes('alertskips'))
 assert.ok(app.includes('${skips}<div class="alertrows">'))
 assert.ok(app.includes('skipDiagnostics:atlasAlertData.ingest?.ingest?.skipped'))
})


test('visual verification captures screenshot and DOM in one browser page load',()=>{
 const source=readFileSync(new URL('../tools/visual-verify.mjs',import.meta.url),'utf8')
 assert.ok(source.includes("`--screenshot=${screenshot}`,'--dump-dom',url"))
 assert.ok(source.includes('captureMode'))
 assert.ok(source.includes('browserInvocations:1'))
 assert.ok(!source.includes("const dom=runChrome"))
})

test('memory explorer groups generated evidence notes without hiding hand-written notes',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['function noteFamily','Edge lab continuous','spy-research','notesubgroup','groupedNotes(group)','noteButton(n,noteFamily(n.name).short)'])assert.ok(app.includes(needle),needle)
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.ok(css.includes('.notesubgroup'))
})

test('cockpit hierarchy keeps telemetry secondary and execution truth explicit',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.ok(app.includes("Strata:'Strata journal'"),'strata must have the same visible page title treatment as every other cockpit')
 assert.ok(app.includes('<details class="ingestdetails"><summary><span>INGEST TELEMETRY</span>'),'mindstream diagnostics must collapse behind a summary instead of dominating the stream')
 assert.ok(css.includes('.ingestdetails summary'),'collapsed telemetry must remain visibly available')
 assert.ok(app.includes('RESEARCH FIELD ONLY · NO BROKER FILLS'),'nebula must explicitly prevent dense research observations from reading as execution')
 assert.ok(app.includes('const researchDim=report.points.length?1:.62'),'research-only nebula rendering must visually subordinate observations to execution truth')
 assert.ok(css.includes('.nebulatruth'),'nebula execution/research truth ribbon must be styled')
 assert.ok(css.includes('nav{order:3;width:100%;display:flex;gap:2px;overflow-x:auto'),'mobile navigation should use one scrollable row rather than a viewport-consuming grid')
})

test('cockpit typography keeps a nine-pixel floor and earth scale preserves mobile hud safety',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const gl=readFileSync(new URL('../globe/earthgl.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.ok(app.includes('Math.min(w,h)*(h<500?.42:.49)'),'2d earth must use an immersive desktop scale while preserving compact-height hud safety')
 assert.ok(gl.includes('Math.min(w,h)*(h<500?.42:.49)'),'webgl earth must use the same responsive scale as the fallback')
 assert.equal(/font(?:-size)?:\s*(?:700\s+)?[78]px/.test(css),false,'cockpit html typography must not regress below the 9px floor')
})

test('responsive cockpit fields keep mobile operator truth legible',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.ok(app.includes('report.summary?.count'),'strata rendering must fail closed when summary truth has not loaded')
 assert.ok(css.includes('.agentlattice{display:block;width:100%;height:auto'),'mission lattice must use its real aspect ratio instead of fixed empty vertical space')
 assert.ok(css.includes('.latticecore text,.latticenode text{font-size:4.2px}'),'mission lattice role labels must scale up enough for mobile operators')
 assert.ok(app.includes('budgetcompactcell'),'budget must expose a compact all-capacitor summary on narrow screens')
 assert.ok(css.includes('.budgetcompact{display:none'),'compact budget summary must not duplicate the desktop constellation')
 assert.ok(app.includes('swipe horizontally for the full ledger-centered constellation'),'mobile budget panning must have a persistent cue before the field')
 assert.ok(app.includes('labelBoxes'),'strata orbit labels must use collision avoidance instead of overlapping the center readout')
 assert.ok(css.includes('height:clamp(430px,calc(100vh - 330px),590px)'),'earth must fit standard-height operator viewports without clipping its bottom controls')
 assert.ok(css.includes('min-height:0;position:relative;overflow:hidden'),'earth panel must hug the canvas rather than pushing controls below the viewport')
 assert.ok(css.includes('.earthgrid{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:14px;align-items:start}'),'earth grid must not stretch the globe panel to the taller sidebar')
 assert.ok(css.includes('.budgetobservatory>small.budgetswipehint{display:none'),'desktop budget must hide the mobile-only swipe hint')
 assert.ok(css.includes('-webkit-line-clamp:2;-webkit-box-orient:vertical'),'critical overview gates may use two readable lines rather than hiding half their titles')
})
