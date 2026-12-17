import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('artifact evidence cockpit is routed, loaded, and truthfully empty-state aware',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const index=readFileSync(new URL('../index.html',import.meta.url),'utf8')
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 for(const needle of ["evidence:'Evidence'",'artifactMirrorData',`api('artifact-mirror')`,'function evidenceView','function paintArtifactChain','function runtimeOwnershipPanel','VERIFIED START/RESTART LINEAGE','NEVER ACCOUNT OR BROKER PROOF','new in last sync','mirrored total','duplicates skipped','artifact writer','dropped','written this runtime','writer clean','integrity clean','GHOST HASH CHAIN','NO VERIFIED ARTIFACTS','no broker truth claimed','Math.min(86,(bottom-top)/(laneList.length-1))'])assert.ok(app.includes(needle),needle)
 assert.ok(index.includes('data-view="Evidence"'),'evidence nav route')
 assert.ok(server.includes("path==='/artifact-mirror'"),'artifact mirror endpoint')
 assert.ok(server.includes('mirrorSnapshot'),'endpoint uses verified mirror snapshot')
})

test('artifact evidence chain exposes curated previews without copying raw payloads',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 const mirror=readFileSync(new URL('../corpus/artifact-mirror.mjs',import.meta.url),'utf8')
 for(const needle of ['canvas.artifactHits','artifact.artifactHash','artifact.prevArtifactHash','payloadpreview','complete payload remains inside the verified append-only journal'])assert.ok(app.includes(needle),needle)
 assert.ok(mirror.includes('export function mirrorSnapshot'),'snapshot export')
 assert.ok(mirror.includes('recentArtifacts:records.slice'),'bounded recent artifact metadata')
 assert.equal(mirror.includes('payload:artifact.payload'),false,'snapshot must not copy payloads')
})

test('exit decision stream renders verified rule evidence without claiming absent exits',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['function exitDecisionPanel','${exitDecisionPanel(report)}','VERIFIED RULE OUTCOMES','PASSIVE EVIDENCE','NEVER EXECUTION AUTHORITY','Absence of evidence is not evidence that no exit occurred','outside the bounded recent-artifact window','verified hash ${esc(artifact.artifactHash.slice(0,14))}'])assert.ok(app.includes(needle),needle)
})

test('position truth panel renders verified coverage facts without claiming flatness or exposure proof',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['function positionTruthPanel','${positionTruthPanel(report)}','VERIFIED POSITION EVIDENCE','PASSIVE CAPTURE','NEVER FLATNESS OR EXPOSURE PROOF','Absence of evidence is not evidence that the account is flat','broker-position-instance','broker-position-observation','coverageTruncated','positionUnknownCount','openingOrderCount','closingOrderCount'])assert.ok(app.includes(needle),needle)
})

test('reconciliation fault lattice renders verified resolution facts without claiming consistency or safety',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['function reconciliationPanel','${reconciliationPanel(report)}','VERIFIED RECONCILIATION TRUTH','PASSIVE CAPTURE','NEVER CONSISTENCY OR SAFETY PROOF','Absence of events is not evidence that broker truth is internally consistent or safe','reconciliation-event','reconciliationId','subjectRows','expectedSummary','observedSummary','operatorVisible'])assert.ok(app.includes(needle),needle)
})

test('execution order lattice renders verified order facts without claiming completeness or profit',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['function executionOrderPanel','${executionOrderPanel(report)}','VERIFIED EXECUTION TRUTH','PASSIVE CAPTURE','NEVER FILL COMPLETENESS OR PROFIT PROOF','Absence of evidence is not evidence that no order existed','order-intent','broker-order-transition','execution-lifecycle-event','correlationKey','unknownCount','inputArtifactCount'])assert.ok(app.includes(needle),needle)
})

test('decision lineage stream renders verified decision facts without claiming correctness or profit',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['function decisionLineagePanel','${decisionLineagePanel(report)}','VERIFIED DECISION LINEAGE','PASSIVE CAPTURE','NEVER CORRECTNESS OR PROFIT PROOF','Absence of evidence is not evidence that no decision occurred','inputArtifactCount','marketEvidenceCount','memoryCitationCount','overrideType','openPremiumUsd'])assert.ok(app.includes(needle),needle)
})

test('engines mission control exposes sas verified truth without claiming operations',()=>{
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.ok(source.includes('function sasTruthStrip(report,connector=null)'))
 assert.ok(source.includes('${sasTruthStrip(artifactMirrorData,sasMirrorConnectorData)}'))
 assert.ok(source.includes('empty is not operational proof'))
 assert.ok(source.includes('unresolved divergence'))
 assert.ok(source.includes("api('artifact-mirror')"))
 const style=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.ok(style.includes('.sastruthstrip'))
 assert.ok(style.includes('.sastruthtypes'))
})

test('runtime ownership stream renders verified start and restart lineage without claiming broker truth',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['runtimeOwnershipPanel(report)','Runtime ownership stream','No verified runtime-ownership artifacts','Absence of evidence is not evidence that the writer or trading runtime never started','passive writer capture','count-${Math.min(recent.length,3)}'])assert.ok(app.includes(needle),needle)
 const style=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 assert.ok(style.includes('.operatorcontrol.ownership-start:before'))
 assert.ok(style.includes('.operatorcontrol.ownership-restart:before'))
})

test('artifact truth constellation renders verified type coverage without claiming operational completeness',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['function artifactTypeMatrix','artifactNewer=(candidate,current)=>(candidate.runtimeGeneration||0)!==(current.runtimeGeneration||0)','${artifactTypeMatrix(report)}','artifact truth constellation','VERIFIED TYPE COVERAGE','PASSIVE MIRROR','PRESENCE NEVER PROVES COMPLETE OPERATIONAL TRUTH','runtime-ownership-event','operator-control-event','policy-version','market-evidence-snapshot','decision-point-snapshot','order-intent','broker-order-transition','execution-lifecycle-event','broker-position-instance','broker-position-observation','reconciliation-event','exit-decision-event'])assert.ok(app.toLowerCase().includes(needle.toLowerCase()),needle)
})

test('operator control stream renders verified control truth without claiming safety or profit',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['function operatorControlPanel','${operatorControlPanel(report)}','VERIFIED CONTROL-PLANE TRUTH','PASSIVE CAPTURE','NEVER SAFETY OR PROFIT PROOF','Absence of evidence is not evidence that no control action occurred','entriesPaused','automationPaused','controlConfigHash','reasonCode'])assert.ok(app.includes(needle),needle)
})

test('policy version stream renders verified registry truth without claiming approval or profit',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['function policyVersionPanel','${policyVersionPanel(report)}','VERIFIED REGISTRY TRUTH','PASSIVE CAPTURE','NEVER APPROVAL OR PROFIT PROOF','Absence of evidence is not evidence that no policy existed','structureLegs','chainGateCount','registryState','approvedBy'])assert.ok(app.includes(needle),needle)
})

test('market evidence stream renders verified input provenance without claiming decision authority',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 for(const needle of ['function marketEvidencePanel','${marketEvidencePanel(report)}','VERIFIED INPUT PROVENANCE','PASSIVE CAPTURE','NEVER DECISION AUTHORITY','Absence of evidence is not evidence that market data was unavailable','sourceFreshness','chainCoverage','quoteCount'])assert.ok(app.includes(needle),needle)
})

test('artifact chain flags unresolved divergences even when no artifacts are present',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8')
 assert.match(app,/if\(report\.unresolvedDivergences>0\)/)
 assert.match(app,/UNRESOLVED DIVERGENCE/)
 assert.match(app,/report\.unresolvedDivergences===1\?'':'S'/)
})

test('artifact evidence cockpit has luminous reduced-motion-safe presentation',()=>{
 const css=readFileSync(new URL('../style.css',import.meta.url),'utf8')
 for(const needle of ['.evidenceview','#artifactchain','evidencescan','@media(prefers-reduced-motion:reduce){.evidencehero:before{animation:none}}','.generationcard','.eventrow.divergence','.exitdecisions','.exitdecisionmetrics','overflow-wrap:anywhere;line-height:1.35','.exitdecisionzero','.artifacttypes','.artifacttype.live:before','.artifacttypegrid','.reconciliationevents','.reconciliationevent.critical:before','.reconciliationmetrics','.reconciliationzero','.positiontruths','.positiontruth.observation:before','.positiontruthmetrics','.positiontruthzero','.executionorders','.executionorder.lifecycle:before','.executionordermetrics','.executionorderzero','.decisionlineages','.decisionlineage.accepted:before','.decisionlineagemetrics','.decisionlineagezero','.operatorcontrols','.operatorcontrol.pause_entries:before','.operatorcontrolmetrics','.operatorcontrolzero','.policyversions','.policyversion.armed:before','.policyversionmetrics','.policyversionzero','.marketevidences','.marketevidence.complete:before','.marketevidencemetrics','.marketevidencezero','dialog p,dialog code{overflow-wrap:anywhere}','dialog code{word-break:break-all'])assert.ok(css.includes(needle),needle)
})
