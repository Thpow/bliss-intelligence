#!/usr/bin/env node
import {writeFileSync,mkdirSync,readFileSync} from 'node:fs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {dirname,isAbsolute,join} from 'node:path'
import {fileURLToPath} from 'node:url'

const execFileAsync=promisify(execFile)
const repoRoot=dirname(dirname(fileURLToPath(import.meta.url)))
const readRepo=path=>readFileSync(join(repoRoot,path),'utf8')
const readJsonRepo=(path,fallback=null)=>{try{return JSON.parse(readRepo(path))}catch{return fallback}}

const secretKeyPattern=/secret|token|password|private[-_]?key|credential/i
function containsSecretKey(value){
 if(Array.isArray(value))return value.some(containsSecretKey)
 if(value&&typeof value==='object')return Object.entries(value).some(([key,child])=>!['secretLikeEnvKeys','privateKeyTransferred'].includes(key)&&secretKeyPattern.test(key)||containsSecretKey(child))
 return false
}

function cockpitProcessKeylessEvidence(){
 try{
  const pid=readFileSync('/tmp/bliss_server.pid','utf8').trim()
  if(!/^\d+$/.test(pid))return {state:'unverifiable',detail:'pidfile malformed'}
  const rows=readFileSync(`/proc/${pid}/environ`).toString('latin1').split('\0')
  const key='CROSS_SERVICE_SECRET='
  const present=rows.some(row=>row.startsWith(key)&&row.length>key.length)
  return {state:present?'service-key-present':'keyless',pid:Number(pid)}
 }catch(error){return {state:'unverifiable',detail:error.message}}
}

function ageMinutes(iso,now){
 const ms=Date.parse(iso||'')
 if(!Number.isFinite(ms))return null
 return Math.max(0,(now-ms)/60000)
}
export function evaluateUnifiedDashboard(payload,{now=Date.now()}={}){
 const errors=[]
 const checks={}
 if(payload?.format!=='bliss-unified-dashboard/v0')errors.push('unexpected dashboard format')
 const features=payload?.inventory?.features||[]
 const gates=payload?.inventory?.acceptanceGates||[]
 checks.features=features.length
 checks.gates=gates.length
 if(features.length<10)errors.push('no-compromise feature inventory is missing or too small')
 if(gates.length<4)errors.push('acceptance gates are missing or too small')
 const execution=features.find(feature=>feature.id==='execution-actions')
 if(execution?.state!=='blocked')errors.push('execution actions are not explicitly blocked pre-cutover')
 const reconciliation=payload?.unification?.wwvReconciliation||{}
 checks.reconciliationPassed=reconciliation.passed===true
 if(reconciliation.passed!==true)errors.push('WWV reconciliation is not passing')
 const evidence=payload?.evidence||{}
 const manifestAge=ageMinutes(evidence.manifest?.generatedAtUtc,now)
 checks.manifestAgeMinutes=manifestAge==null?null:Number(manifestAge.toFixed(2))
 if(manifestAge==null||manifestAge>10)errors.push(`dashboard evidence manifest is stale or missing: ${manifestAge==null?'unknown':`${manifestAge.toFixed(1)}m`}`)
 checks.triggerRows=(evidence.triggerDistanceMap?.rows||[]).length
 checks.readinessRows=(evidence.armedTheoryReadiness?.rows||[]).length
 const readinessMonitorKeys=new Set((evidence.armedTheoryReadiness?.rows||[]).filter(row=>row.monitorPresent&&row.monitorKey).map(row=>row.monitorKey))
 const triggerRuleKeys=new Set((evidence.triggerDistanceMap?.rows||[]).map(row=>row.ruleKey))
 checks.triggerCoverageMissing=[...readinessMonitorKeys].filter(key=>!triggerRuleKeys.has(key))
 checks.triggerCoverageExtra=[...triggerRuleKeys].filter(key=>!readinessMonitorKeys.has(key))
 checks.quantExperiments=(evidence.quantEdgeStatus?.experiments||[]).length
 checks.positionRiskMonitors=(evidence.positionRiskMonitors?.monitors||[]).filter(row=>row.state==='present').length
checks.positionRiskMonitorFresh=(evidence.positionRiskMonitors?.monitors||[]).filter(row=>row.state==='present').every(row=>Number.isFinite(row.ageSeconds)&&row.ageSeconds<=420)
 checks.executionStatusCaptured=Boolean(evidence.executionStatus?.capturedAt)
 checks.executionAutonomyOff=evidence.executionStatus?.execution?.state?.autonomyEnabled===false
 const deskOpenRows=readJsonRepo('runtime/sas-desk-output/positions/open.json',null)
 const deskSpreadRows=readJsonRepo('runtime/sas-desk-output/positions/spreads.json',null)
 const brokerOpenCount=evidence.brokerTruthEvidence?.openPositions??0
 checks.normalizedOpenBookRows=Array.isArray(deskOpenRows)?deskOpenRows.length:null
 checks.normalizedOpenBookTruth=Array.isArray(deskOpenRows)&&deskOpenRows.every(row=>typeof row?.structure==='string')&&(!(brokerOpenCount>0)||deskOpenRows.length>0)&&(!deskOpenRows.some(row=>row.structure==='vertical-spread')||Array.isArray(deskSpreadRows))
 checks.artifactMirrorExplicit=typeof evidence.artifactMirror?.artifactCount==='number'||evidence.artifactMirror?.state==='unavailable'
 checks.shadowDataGateState=evidence.shadowDataGate?.state||null
 checks.shadowDataLayerReady=evidence.shadowDataGate?.data?.rungOneDataGate?.dataLayerReady??null
 checks.marketQuotes=(evidence.marketIntelligence?.quotes||[]).length
 checks.cryptoBroadPositioning=Boolean(evidence.cryptoBroadDerivatives?.latest?.timestampUtc)
 checks.geopoliticalLiveblogEvidence=Boolean(evidence.geopoliticalLiveblogStatus?.generatedAtUtc)&&/not independently verified facts, trigger validation, or order authority/.test(evidence.geopoliticalLiveblogMarkdown||'')
 checks.geopoliticalLiveblogPanel=readRepo('app.js','utf8').includes('Geopolitical liveblog watch')&&readRepo('app.js','utf8').includes('geopoliticalLiveblogRows')
 checks.googleNewsCatalystEvidence=Boolean(evidence.googleNewsCatalyst?.generatedAtUtc)&&(evidence.googleNewsCatalyst?.rows||[]).length>=10&&/not independently verified facts, trigger validation, or order authority/.test(evidence.googleNewsCatalyst?.meaning||'')
 checks.googleNewsCatalystPanel=readRepo('app.js','utf8').includes('Google News catalyst scan')&&readRepo('app.js','utf8').includes('googleNewsRows')&&readRepo('app.js','utf8').includes('theoryTags')&&readRepo('app.js','utf8').includes('republication warnings')&&readRepo('app.js','utf8').includes('canonicalUrl')&&readRepo('app.js','utf8').includes('manualSourceQualityReason')
const googleNewsTheoryCoverage=evidence.googleNewsCatalyst?.theoryCoverage||{}
const googleNewsRows=evidence.googleNewsCatalyst?.rows||[]
const googleNewsTheorySeen=(theoryId)=>Number(googleNewsTheoryCoverage?.[theoryId]?.rows||0)>0||googleNewsRows.some(row=>(row.theoryIds||[]).includes(theoryId))
checks.googleNewsTheoryLinks=['T-2026-060','T-2026-104','T-2026-105','T-2026-099'].every(googleNewsTheorySeen)
 checks.cryptoBroadState=evidence.cryptoBroadDerivatives?.latest?.broadPositioningState||null
 checks.cryptoBroadSymbols=(evidence.cryptoBroadDerivatives?.symbols||[]).length
 checks.macroCalendarRows=(evidence.macroCalendar?.rows||[]).length
 checks.macroCalendarPriorityRows=(evidence.macroCalendar?.rows||[]).filter(row=>row.priority).length
 checks.lprOfficialEvidence=Boolean(evidence.lprOfficial?.latest?.timestampUtc)
 checks.geoProjectedEntities=evidence.geoEntities?.projectedEntities||0
 checks.geoEntityIndexRows=evidence.geoEntityIndex?.entityCount||0
 checks.geoEntityIndexEndpoint=evidence.geoEntityIndex?.endpoint||null
 checks.geoTrackHistoryPoints=evidence.geoTrackHistory?.pointCount??null
 checks.geoTrackHistoryEndpoint=evidence.geoTrackHistory?.endpoint||null
 checks.portfolioTrips=(payload?.portfolio?.recentTrips||[]).length
 checks.expectancyVerdicts=(payload?.portfolio?.expectancy?.verdicts||[]).length
 checks.researchFiles=(evidence.researchIndex?.files||[]).filter(file=>file.path&&!file.state).length
 checks.researchJournals=(evidence.researchIndex?.files||[]).filter(file=>file.kind==='journal'&&!file.state).length
 checks.researchTheories=(evidence.researchIndex?.files||[]).filter(file=>file.kind==='theory'&&!file.state).length
 checks.researchNotes=(evidence.researchIndex?.files||[]).filter(file=>file.kind==='note'&&!file.state).length
 checks.controlPlaneActions=(payload?.unification?.controlPlaneRehearsal?.actionIds||[]).length
 checks.controlPlaneMailboxTasks=['req-research-task-1','req-evidence-task-1'].every(id=>(payload?.unification?.controlPlaneRehearsal?.actionIds||[]).includes(id))
 checks.processControlRehearsal=payload?.unification?.processControlRehearsal?.passed===true
 checks.executionIntentRehearsal=payload?.unification?.executionIntentRehearsal?.passed===true
 checks.executionIntentExecutedRows=payload?.unification?.executionIntentRehearsal?.checks?.executedRows??null
 if(!checks.triggerRows)errors.push('trigger-distance rows are missing')
 if(!checks.readinessRows)errors.push('armed-theory readiness rows are missing')
 if(checks.triggerCoverageMissing.length)errors.push(`trigger-distance map is missing readiness monitors: ${checks.triggerCoverageMissing.join(',')}`)
 if(checks.triggerCoverageExtra.length)errors.push(`trigger-distance map has stale/extra monitors outside armed readiness: ${checks.triggerCoverageExtra.join(',')}`)
 if(!checks.quantExperiments)errors.push('quant edge experiment rows are missing')
 if(!checks.positionRiskMonitors)errors.push('live position risk monitor rows are missing')
if(checks.positionRiskMonitors&&!checks.positionRiskMonitorFresh)errors.push('live position risk monitor telemetry is stale')
 if(!checks.executionStatusCaptured)errors.push('execution status evidence is missing')
 if(!checks.executionAutonomyOff)errors.push('execution autonomy is not explicitly off in replicated evidence')
 if(!checks.normalizedOpenBookTruth)errors.push('normalized desk open-book output is missing spreads/singles structure truth')
 if(!checks.artifactMirrorExplicit)errors.push('artifact mirror truth is not explicit in unified evidence')
 if(!['current','fixture','stale','unavailable'].includes(checks.shadowDataGateState))errors.push('shadow data gate state is missing or malformed')
 if(checks.shadowDataLayerReady===null)errors.push('shadow data gate readiness is missing')
 if(!checks.marketQuotes)errors.push('market intelligence quote rows are missing')
 if(!checks.cryptoBroadPositioning)errors.push('broad crypto positioning evidence is missing')
 if(!checks.geopoliticalLiveblogEvidence)errors.push('geopolitical liveblog evidence is missing or does not preserve claim/order boundary')
 if(!checks.geopoliticalLiveblogPanel)errors.push('geopolitical liveblog unified panel is not wired')
 if(!checks.googleNewsCatalystEvidence)errors.push('Google News catalyst evidence is missing or does not preserve source/order boundary')
 if(!checks.googleNewsCatalystPanel)errors.push('Google News catalyst unified panel is not wired')
if(!checks.googleNewsTheoryLinks)errors.push('Google News catalyst evidence is missing explicit theory-link metadata')
 if((checks.cryptoBroadSymbols||0)<2)errors.push('broad crypto positioning evidence is not multi-symbol')
 if(!checks.macroCalendarRows||!checks.macroCalendarPriorityRows)errors.push('macro catalyst calendar evidence is missing or has no desk-priority rows')
 if(!checks.lprOfficialEvidence)errors.push('official LPR watcher evidence is missing')
 if(!checks.geoProjectedEntities)errors.push('geospatial entity projection rows are missing')
 if(checks.geoEntityIndexRows<1000||checks.geoEntityIndexEndpoint!=='/unification-geo-entity-index')errors.push('geospatial lightweight drilldown index metadata is missing or too small')
 if(typeof checks.geoTrackHistoryPoints!=='number'||checks.geoTrackHistoryEndpoint!=='/unification-geo-track-history')errors.push('geo track history evidence is missing or malformed')
 if(!checks.portfolioTrips)errors.push('portfolio attribution round-trip rows are missing')
 if(!checks.expectancyVerdicts)errors.push('strategy expectancy verdict rows are missing')
 if(checks.researchFiles<300)errors.push(`research markdown replication is incomplete: ${checks.researchFiles}`)
 if(!checks.researchJournals||!checks.researchTheories||!checks.researchNotes)errors.push('research journal/theory/note replication categories are incomplete')
 if(checks.controlPlaneActions<4||checks.controlPlaneMailboxTasks!==true)errors.push('control-plane mailbox/orchestration research/evidence task rehearsal evidence is incomplete')
 if(checks.processControlRehearsal!==true)errors.push('real scratch process-control rehearsal is not passing')
 if(checks.executionIntentRehearsal!==true)errors.push('signed execution-intent control-plane rehearsal is not passing')
 if(checks.executionIntentExecutedRows!==0)errors.push('execution-intent rehearsal unexpectedly executed commands')
 if(!/Monday conditional priority/.test(evidence.opportunityBoard||''))errors.push('opportunity board content is missing or malformed')
 if(!/T-2026-/.test(evidence.sizingSummary||''))errors.push('sizing summary content is missing or malformed')
 if(!/not signed, not approved, not promoted/.test(payload?.decisionPacket||''))errors.push('live-cutover decision packet is missing or falsely promoted')
 const migrationApproval=payload?.migrationApproval||{}
 checks.migrationApprovalFormat=migrationApproval.format||null
 checks.migrationApprovalRequests=(migrationApproval.approvals||[]).length
 checks.migrationApprovalValidApproved=(migrationApproval.validApproved||[]).length
 checks.migrationApprovalScopes=(migrationApproval.actionScopes||[]).length
checks.unifiedDefaultView=readRepo('app.js','utf8').includes("||'Unified'")
checks.wwvNativeProjection=readRepo('app.js','utf8').includes('wwvminiearth')
checks.wwvNativeLazyDetail=readRepo('app.js','utf8').includes('/wwv/api/v1/entities/search')
checks.wwvNativeSourceFilters=readRepo('app.js','utf8').includes('wwvgeoplugin')
checks.wwvNativeTimeFilter=readRepo('app.js','utf8').includes('wwvgeoage')
checks.wwvNativeZoom=readRepo('globe/earthgl.js','utf8').includes('onWheel')
checks.wwvNativeRegionFocus=readRepo('app.js','utf8').includes('WWV_GEO_REGIONS')&&readRepo('globe/earthgl.js','utf8').includes('focus?.lon')
checks.wwvNativeSeverityAlerts=readRepo('app.js','utf8').includes('data-wwv-open-entity')&&readRepo('app.js','utf8').includes('wwvAlertRows')
checks.wwvNativeTimeWindowParity=readRepo('app.js','utf8').includes('last 48h')&&readRepo('app.js','utf8').includes('last 7d')
checks.wwvNativeDetailEnrichment=readRepo('app.js','utf8').includes('detailEnrichment?.enriched')&&readRepo('app.js','utf8').includes('top-ranked rows carry bounded detail')
checks.wwvNativeMultiLayerToggles=readRepo('app.js','utf8').includes('wwvGeoKindSelection')&&readRepo('app.js','utf8').includes('wwvGeoPluginSelection')&&readRepo('app.js','utf8').includes('wwvGeoResolvePlugin')&&readRepo('app.js','utf8').includes('Toggle this entity layer independently')&&readRepo('app.js','utf8').includes('Toggle this source layer independently')
checks.wwvNativeClusterExpansion=readRepo('app.js','utf8').includes('wwvClusterRenderRows')&&readRepo('app.js','utf8').includes('Cluster expansion')&&readRepo('globe/earthgl.js','utf8').includes('clusterCount')
checks.wwvNativeCourseVectors=readRepo('globe/earthgl.js','utf8').includes('courseVectorCoordinates')&&readRepo('globe/earthgl.js','utf8').includes('courseVectorCount')&&readRepo('app.js','utf8').includes('3h course projections')
checks.wwvNativeTrackAccumulation=readRepo('globe/earthgl.js','utf8').includes('trackCoordinates')&&readRepo('globe/earthgl.js','utf8').includes('trackVectorCount')&&readRepo('app.js','utf8').includes('wwvGeoEnsureTrackHistory')&&readRepo('app.js','utf8').includes('wwvGeoTrackPointAt')&&readRepo('server.mjs','utf8').includes('geoTrackHistoryEvidence')
checks.wwvNativeMovingTrackBrowser=readRepo('app.js','utf8').includes('wwvGeoMovingTrackRows')&&readRepo('app.js','utf8').includes('wwvGeoTrackFallbackEntity')&&readRepo('app.js','utf8').includes('TRACK ')
checks.wwvNativeTimelineReplay=readRepo('app.js','utf8').includes('wwvgeoplayback')&&readRepo('app.js','utf8').includes('snapshot replay')&&readRepo('app.js','utf8').includes('not full historical state')
checks.wwvNativeIndexDrilldown=readRepo('app.js','utf8').includes('geoEntityIndex')&&readRepo('app.js','utf8').includes('wwvGeoDrilldownRows')&&readRepo('app.js','utf8').includes('unification-geo-entity-index')&&readRepo('server.mjs','utf8').includes('geoEntityIndexEvidence')
checks.atlasScaleTruth=payload?.evidence?.atlasAcceptance?.pass===true&&Number(payload?.evidence?.atlasAcceptance?.scale?.renderedEvents||0)>=10000&&Number(payload?.evidence?.atlasAcceptance?.scale?.signedSampleEntities||0)>=1000&&(Date.now()-Date.parse(payload?.evidence?.atlasAcceptance?.generatedAt||0))<20*60*1000&&readRepo('app.js','utf8').includes('Native Atlas scale proof')&&readRepo('server.mjs','utf8').includes('atlasAcceptance:readJsonIfExists')
checks.cockpitKeylessGeoReplication=readRepo('server.mjs','utf8').includes('function replicatedWwvDesk()')&&readRepo('server.mjs','utf8').includes('wwv:replicated-service-entity-index')&&readRepo('server.mjs','utf8').includes('replicationProvenance')&&readRepo('server.mjs','utf8').includes('authentication secret remains only in the producer environment')
checks.cockpitProcessKeyless=cockpitProcessKeylessEvidence().state==='keyless'
checks.wwvNativeFactPrioritization=readRepo('app.js','utf8').includes('WWV_FACT_PRIORITY')&&readRepo('app.js','utf8').includes('wwvSortedFactEntries')
checks.wwvNativeEntityFocus=readRepo('globe/earthgl.js','utf8').includes('__earthGlApi')&&readRepo('globe/earthgl.js','utf8').includes('selectedPoint')&&readRepo('app.js','utf8').includes('__earthGlApi?.focus')
checks.wwvNativeCameraFollow=readRepo('app.js','utf8').includes('wwvGeoFollowEntity')&&readRepo('app.js','utf8').includes('wwvGeoCameraFocus')&&readRepo('app.js','utf8').includes('data-wwv-follow-entity')&&readRepo('app.js','utf8').includes('follow native camera')
checks.unifiedMissionOrchestration=readRepo('app.js','utf8').includes("api('plan-status')")&&readRepo('app.js','utf8').includes("api('plan-evidence')")&&readRepo('app.js','utf8').includes('missionGateStrip(missionPlanData)')&&readRepo('app.js','utf8').includes('Mission proof artifacts')&&readRepo('app.js','utf8').includes('native mission/quota/pulse/mailbox/memory boundary')
checks.embeddedWwvPassedSectionActivation=readRepo('app.js','utf8').includes('entry?.boundingClientRect?.top<0')&&readRepo('app.js','utf8').includes('IntersectionObserver')
checks.unifiedNativeSurfaceDirectory=readRepo('app.js','utf8').includes('Native surfaces')&&readRepo('app.js','utf8').includes('href="#strata"')&&readRepo('app.js','utf8').includes('href="#agents"')&&readRepo('app.js','utf8').includes('href="#budget"')
checks.curatedMacroCalendarTruth=readRepo('app.js','utf8').includes('if(row.manualCurated)return 3')&&readRepo('app.js','utf8').includes('curated catalyst')&&readRepo('app.js','utf8').includes('deskRelevance')
checks.wwvNativeSolarTerminator=readRepo('globe/earthgl.js','utf8').includes('solarPosition')&&readRepo('globe/earthgl.js','utf8').includes('uSun')&&readRepo('app.js','utf8').includes('solar day/night terminator')
checks.wwvNativeKindShapes=readRepo('globe/earthgl.js','utf8').includes('geoShapeCode')&&readRepo('globe/earthgl.js','utf8').includes('shapedEntityCount')&&readRepo('app.js','utf8').includes('maritime triangles')&&readRepo('app.js','utf8').includes('aviation inverted triangles')
checks.wwvNativeTouchKeyboardControls=readRepo('globe/earthgl.js','utf8').includes('touchPinchSupported')&&readRepo('globe/earthgl.js','utf8').includes('keyboardControlSupported')&&readRepo('globe/earthgl.js','utf8').includes('touchAction')&&readRepo('app.js','utf8').includes('pinch to zoom')
checks.mobileResponsiveOperatorSurface=readRepo('style.css','utf8').includes('@media(max-width:560px){.proofstats')&&readRepo('style.css','utf8').includes('flex-wrap:wrap')
checks.wwvNativeDensityLayer=readRepo('app.js','utf8').includes('wwvGeoDensityRows')&&readRepo('app.js','utf8').includes('bounded dim density cells')&&readRepo('app.js','utf8').includes('shownMembers')&&readRepo('globe/earthgl.js','utf8').includes('densityOnly')
checks.wwvNativeAlertIndexCoverage=readRepo('app.js','utf8').includes('prioritizedAlerts')&&readRepo('app.js','utf8').includes('alertPluginCounts')&&readRepo('app.js','utf8').includes(' idx`')
checks.wwvMacroFuturesPanel=Boolean(payload?.evidence?.macroFutures?.latest?.rows?.length)&&readRepo('app.js','utf8').includes('Weekend futures reopen')&&readRepo('app.js','utf8').includes('macroFutureRows')
checks.macroCountdown=readRepo('app.js','utf8').includes('released/late')&&readRepo('app.js','utf8').includes('T-${minutes')
checks.energyProductFutures=Boolean(payload?.evidence?.macroFutures?.latest?.rows?.some(row=>row.symbol==='RB=F'))&&Boolean(payload?.evidence?.macroFutures?.latest?.rows?.some(row=>row.symbol==='HO=F'))&&readRepo('app.js','utf8').includes("'RB=F'")&&readRepo('app.js','utf8').includes("'HO=F'")
checks.weekendReopeningPack=Boolean(payload?.evidence?.weekendReopeningPack?.generatedAtUtc)&&(payload?.evidence?.weekendReopeningPack?.futures||[]).length>=10&&readRepo('app.js','utf8').includes('Weekend reopening pack')&&readRepo('app.js','utf8').includes('reopeningRows')
checks.weekendPackXleOverlay=Boolean(payload?.evidence?.weekendReopeningPack?.xleOverlay?.evidenceAtUtc)&&readRepo('app.js','utf8').includes('Open XLE evidence overlay')
checks.xleLiveOverlayTruth=Boolean(payload?.evidence?.xleOverlay?.evidenceAtUtc)&&readRepo('server.mjs','utf8').includes('xleOverlay:dashboardEvidenceFile')&&readRepo('app.js','utf8').includes('evidence.xleOverlay?.evidenceAtUtc')&&readRepo('app.js','utf8').includes('physical/product/adaptation evidence')
checks.causalGateTruth=Boolean(payload?.evidence?.catalystGate?.crypto)&&payload?.evidence?.catalystGate?.crypto?.positioningCapitulationRecovery!==undefined&&readRepo('app.js','utf8').includes('Causal gate truth')&&readRepo('app.js','utf8').includes('catalystGateRows')
checks.causalManualOverlayTruth=payload?.evidence?.catalystGate?.crypto?.bitcoinContinuationQualityConfirmed!==undefined&&payload?.evidence?.catalystGate?.lpr?.officialCutConfirmed!==undefined&&payload?.evidence?.catalystGate?.usPceInterpretation?.hotConfirmed!==undefined&&payload?.evidence?.catalystGate?.usPceInterpretation?.softConfirmed!==undefined&&readRepo('app.js','utf8').includes('crypto continuation quality')&&readRepo('app.js','utf8').includes('Wednesday soft-PCE duration evidence')
checks.fdaLabelWatchTruth=Boolean(payload?.evidence?.fdaLabelWatch?.timestampUtc)&&(payload?.evidence?.fdaLabelWatch?.rows||[]).length>=1&&(payload?.evidence?.fdaLabelWatch?.rows||[]).some(row=>Object.prototype.hasOwnProperty.call(row,'labelUpdateDetected'))&&readRepo('app.js','utf8').includes('FDA label watch')&&readRepo('app.js','utf8').includes('fdaLabelRows')&&readRepo('server.mjs','utf8').includes('fdaLabelWatch')
checks.runtimeToolDriftTruth=typeof payload?.unification?.watcherHealth?.toolDriftIssueCount==='number'&&readRepo('app.js','utf8').includes('runtime-tool drift rows')
checks.nonBrokerWriteDispositionTruth=(payload?.inventory?.nonBrokerWriteDispositions||[]).length>=4&&(payload?.inventory?.nonBrokerWriteDispositions||[]).some(row=>row.id==='broker-and-runtime-authority-writes'&&row.disposition==='prohibited')&&readRepo('app.js','utf8').includes('Non-broker write disposition freeze')
if(!checks.nonBrokerWriteDispositionTruth)errors.push('non-broker write disposition freeze is missing')
checks.chainQualityAuditTruth=Boolean(payload?.evidence?.chainQualityAudit?.generatedAtUtc)&&typeof payload?.evidence?.chainQualityAudit?.latestHourStatus==='string'&&typeof payload?.evidence?.chainQualityAudit?.contractIdentityRollup?.contractObservations==='number'&&readRepo('app.js','utf8').includes('Option-chain measurement quality')&&readRepo('app.js','utf8').includes('exact identity core')&&readRepo('app.js','utf8').includes('schema-unavailable legacy rows are not broker omissions')&&readRepo('server.mjs','utf8').includes('chainQualityAudit')
checks.shadowGateInapplicabilityTruth=readRepo('app.js','utf8').includes('not yet applicable — zero completed eligible days')&&readRepo('app.js','utf8').includes('no applicable slots')&&readRepo('style.css','utf8').includes('.shadowrow.notyet')
checks.underlyingBarQuality=Boolean(payload?.evidence?.underlyingBarQuality?.generatedAtUtc)&&typeof payload?.evidence?.underlyingBarQuality?.totals?.bars==='number'&&readRepo('app.js','utf8').includes('Immutable underlying-bar quality')
checks.eventSurpriseMeasurementTruth=payload?.evidence?.eventSurpriseOutcomes?.state==='available'&&(payload?.evidence?.eventSurpriseOutcomes?.rowCount||0)>0&&typeof payload?.evidence?.eventSurpriseOutcomes?.forwardRows==='number'&&typeof payload?.evidence?.eventSurpriseOutcomes?.forwardClusters==='number'&&readRepo('app.js','utf8').includes('EXP-2026-004 event-surprise measurements')&&readRepo('app.js','utf8').includes('eventSurpriseRows')&&readRepo('server.mjs','utf8').includes('eventSurpriseOutcomes')
checks.eventActualizationReviewTruth=payload?.evidence?.eventActualizationReview?.state==='available'&&typeof payload?.evidence?.eventActualizationReview?.dueNowCount==='number'&&typeof payload?.evidence?.eventActualizationReview?.dueWithin24hCount==='number'&&(payload?.evidence?.eventActualizationReview?.rows||[]).some(row=>row?.measurementSymbolCoverage?.totalCount>0)&&readRepo('app.js','utf8').includes('actualization review due now')&&readRepo('app.js','utf8').includes('measurement bars')&&readRepo('server.mjs','utf8').includes('eventActualizationReview')
checks.manualConsensusReviewTruth=(payload?.evidence?.eventActualizationReview?.rows||[]).filter(row=>row?.consensusSource==='manual-curated-point-in-time-survey').every(row=>row?.consensus&&row?.consensusEvidence?.source)&&(payload?.evidence?.eventActualizationReview?.manualConsensusOverrideAudit?.rowCount||0)>0&&payload?.evidence?.eventActualizationReview?.manualConsensusOverrideAudit?.matchingCount===payload?.evidence?.eventActualizationReview?.manualConsensusOverrideAudit?.rowCount&&payload?.evidence?.eventActualizationReview?.manualConsensusOverrideAudit?.mismatchCount===0&&payload?.evidence?.eventActualizationReview?.manualConsensusOverrideAudit?.missingCount===0&&readRepo('app.js','utf8').includes('(manual survey)')&&readRepo('app.js','utf8').includes('manual consensus overrides replicated')&&readRepo('server.mjs','utf8').includes('eventActualizationReview')
checks.fdaManualConsensusReviewTruth=(payload?.evidence?.eventActualizationReview?.fdaManualConsensusOverrideAudit?.rowCount||0)>=1&&payload?.evidence?.eventActualizationReview?.fdaManualConsensusOverrideAudit?.matchingCount===payload?.evidence?.eventActualizationReview?.fdaManualConsensusOverrideAudit?.rowCount&&payload?.evidence?.eventActualizationReview?.fdaManualConsensusOverrideAudit?.mismatchCount===0&&payload?.evidence?.eventActualizationReview?.fdaManualConsensusOverrideAudit?.missingCount===0&&readRepo('app.js','utf8').includes('FDA manual consensus override audit')
checks.macroCalendarManualConsensusTruth=(payload?.evidence?.macroCalendar?.rows||[]).some(row=>row?.title==='Core PCE Price Index YoY'&&row?.manualConsensusOverride?.forecast===3.3&&row?.manualConsensusOverride?.previous===3.3)&&(payload?.evidence?.macroCalendar?.manualConsensusOverrideRows||0)>=1&&readRepo('app.js','utf8').includes('manual survey baseline forecast')
checks.macroCalendarCorrectedAuctionTruth=(payload?.evidence?.macroCalendar?.rows||[]).some(row=>row?.title==='5-Year TIPS Auction'&&row?.date==='2026-12-23T18:00:00.000Z'&&row?.correctedSchedule===true)&&!(payload?.evidence?.macroCalendar?.rows||[]).some(row=>String(row?.title||'').startsWith('5-Year TIPS Auction')&&row?.date==='2026-12-22T18:00:00.000Z')&&(payload?.evidence?.macroCalendar?.supersededSourceRows||[]).length>=1&&readRepo('app.js','utf8').includes('corrected schedule')
checks.macroMeasurementCoverageAuditTruth=payload?.evidence?.macroEventSeederState?.state==='available'&&typeof payload?.evidence?.macroEventSeederState?.unmappedHighSignalFutureCount==='number'&&readRepo('app.js','utf8').includes('Macro measurement coverage audit')&&readRepo('server.mjs','utf8').includes('macroEventSeederState')
checks.fdaOutcomeEvidenceTruth=payload?.evidence?.fdaOutcomeEvidence?.state==='available'&&typeof payload?.evidence?.fdaOutcomeEvidence?.approvalReviewCount==='number'&&Array.isArray(payload?.evidence?.fdaOutcomeEvidence?.rows)&&readRepo('app.js','utf8').includes('FDA outcome review')&&readRepo('server.mjs','utf8').includes('fdaOutcomeEvidence')
checks.holidaySeasonalityTruth=Boolean(payload?.evidence?.holidaySeasonality?.generatedAtUtc)&&(payload?.evidence?.holidaySeasonality?.equityCohort?.discovery?.n||0)>=20&&readRepo('app.js','utf8').includes('EXP-2026-014 holiday seasonality')
checks.turnOfMonthSeasonalityTruth=Boolean(payload?.evidence?.turnOfMonthSeasonality?.generatedAtUtc)&&(payload?.evidence?.turnOfMonthSeasonality?.equityCohort?.discovery?.n||0)>=200&&readRepo('app.js','utf8').includes('EXP-2026-015 turn-of-month seasonality')
checks.backupChunkDedupTruth=readRepo('app.js','utf8').includes('chain SQLite chunked')&&payload?.unification?.backup?.chainSqliteChunks?.format==='wwv-sqlite-chunked-backup/v0'&&(payload?.unification?.backup?.chainSqliteChunks?.chunkCount||0)>0&&typeof payload?.unification?.backup?.backupRoot?.deduplicatedInodeCount==='number'
checks.backupCapacityTruth=typeof payload?.unification?.backup?.backupRoot?.bytes==='number'&&typeof payload?.unification?.backup?.backupRoot?.availableBytes==='number'&&readRepo('app.js','utf8').includes('at current rate')
checks.backupAtomicVisibilityTruth=readRepo('server.mjs','utf8').includes('completeSnapshots')&&readRepo('server.mjs','utf8').includes('exportInProgress')&&readRepo('app.js','utf8').includes('showing latest complete')
const shadowRestoreMatchesSelected=payload?.unification?.shadowRestore?.passed===true&&typeof payload?.unification?.shadowRestore?.manifestPath==='string'&&typeof payload?.unification?.backup?.snapshot==='string'&&payload.unification.shadowRestore.manifestPath.includes(`/${payload.unification.backup.snapshot}/manifest-`)&&(Date.now()-Date.parse(payload?.unification?.shadowRestore?.verifiedAt||0))<90*60*1000
const backupVerificationPendingAllowed=payload?.unification?.backup?.verificationState==='pending-latest-complete'&&typeof payload?.unification?.backup?.verificationPendingAgeMinutes==='number'&&payload.unification.backup.verificationPendingAgeMinutes<15&&payload?.unification?.backup?.verificationPendingFailed!==true
checks.shadowRestoreLatestTruth=shadowRestoreMatchesSelected&&(payload?.unification?.backup?.verificationState==='verified-current'||backupVerificationPendingAllowed)&&readRepo('app.js','utf8').includes('shadowRestoreMatchesLatest')
checks.backupVerificationStateTruth=typeof payload?.unification?.backup?.verificationState==='string'&&(payload?.unification?.backup?.verificationPendingSnapshot==null||typeof payload?.unification?.backup?.verificationPendingSnapshot==='string')&&readRepo('app.js','utf8').includes('verification pending')&&readRepo('app.js','utf8').includes('latest scratch-verified restorable snapshot')
checks.weekendPackFullMarkdown=Boolean(payload?.evidence?.weekendReopeningPackMarkdown)&&readRepo('app.js','utf8').includes("markdownPanel('Weekend reopening evidence pack'")
checks.chainSessionContextTruth=typeof payload?.evidence?.chainQualityAudit?.latestHourSessionState==='string'&&typeof payload?.evidence?.chainQualityAudit?.latestHourQuoteAgeContext==='string'&&readRepo('app.js','utf8').includes('latestHourQuoteAgeContext')
checks.branchUnknownTruth=readRepo('app.js','utf8').includes('batchUnknownCount')&&readRepo('app.js','utf8').includes('unknown')
checks.branchCheckPartitionTruth=(payload?.evidence?.branchEntryBatch?.rows||[]).some(row=>Array.isArray(row?.orderCandidate?.failedChecks)&&Array.isArray(row?.orderCandidate?.unknownChecks)&&row.orderCandidate.unknownChecks.length>0)&&readRepo('app.js','utf8').includes('orderCandidate.unknownChecks')
checks.branchCommandMatrix=(payload?.evidence?.armedTheoryReadiness?.rows||[]).length>=10&&(payload?.evidence?.triggerDistanceMap?.rows||[]).length>=10&&readRepo('app.js','utf8').includes('Conditional branch command matrix')&&readRepo('app.js','utf8').includes('branchCommandRows')
checks.branchEntryTriageTruth=Boolean(payload?.evidence?.branchEntryBatch?.generatedAtUtc)&&(payload?.evidence?.branchEntryBatch?.rows||[]).length>0&&readRepo('app.js','utf8').includes('Parallel branch-entry triage')&&readRepo('app.js','utf8').includes('branchBatchTruth')
checks.branchCausalEvidenceTruth=(payload?.evidence?.branchEntryBatch?.rows||[]).some(row=>row?.causalEvidence&&typeof row.causalEvidence==='object'&&Object.keys(row.causalEvidence).length>0)&&readRepo('app.js','utf8').includes('causalDetail')&&readRepo('app.js','utf8').includes('causal evidence')&&readRepo('app.js','utf8').includes('causalnested')&&readRepo('app.js','utf8').includes('Complete replicated evaluator evidence')
checks.verticalLiquidityTruth=Boolean(payload?.evidence?.verticalLiquidityHistory?.generatedAtUtc)&&(payload?.evidence?.verticalLiquidityHistory?.rows||[]).length>=10&&readRepo('app.js','utf8').includes('exact-liq history')
checks.triggerEvaluatedTruthSupport=readRepo('app.js','utf8').includes('trigger-eval')&&readRepo('server.mjs','utf8').includes('branchEntryLive')
checks.openVerticalLiquidityTruth=Boolean(payload?.evidence?.openVerticalLiquidity?.generatedAtUtc)&&readRepo('app.js','utf8').includes('exact-leg liquidity')&&readRepo('server.mjs','utf8').includes('openVerticalLiquidity')
checks.directPerformanceTruth=Boolean(payload?.evidence?.performanceReconcile?.asOf)&&(payload?.evidence?.performanceReconcile?.roundTripCount||0)>0&&readRepo('app.js','utf8').includes('Direct broker performance truth')
checks.mondayPreflightTruth=Boolean(payload?.evidence?.mondayPreflight?.generatedAtUtc)&&(payload?.evidence?.mondayPreflight?.checks||[]).length>=20&&readRepo('app.js','utf8').includes('Monday preflight')&&readRepo('app.js','utf8').includes('evidence gate only')
checks.energyProductTransmissionTruth=readRepo('app.js','utf8').includes('products supportive')&&readRepo('app.js','utf8').includes('strict refiner-product pillar')&&readRepo('app.js','utf8').includes('refiner-product pillar')&&readRepo('app.js','utf8').includes('confirmation pillars')&&(payload?.evidence?.catalystGate?.energy||{}).hasOwnProperty('productPositiveOrOutperformingCount')&&(payload?.evidence?.catalystGate?.energy||{}).hasOwnProperty('productRows')
checks.directPerformanceEntrySessionTruth=typeof payload?.evidence?.performanceReconcile?.entrySessionBucketStats==='object'&&Object.values(payload?.evidence?.performanceReconcile?.entrySessionBucketStats||{}).some(row=>(row?.count||0)>0)&&payload?.evidence?.performanceReconcile?.correlationClusteredByEntryDate===true&&Object.values(payload?.evidence?.performanceReconcile?.entrySessionBucketStats||{}).some(row=>(row?.correlationClusterCount||0)>0)&&readRepo('app.js','utf8').includes('Entry time:')&&readRepo('app.js','utf8').includes('hypothesis-generating only')&&readRepo('app.js','utf8').includes('correlation clusters')
checks.strataDirectPerformanceTruth=readRepo('app.js','utf8').includes('Authoritative broker performance')&&readRepo('server.mjs','utf8').includes('directBrokerPerformance')&&readRepo('server.mjs','utf8').includes('Broker evidence rows are canonical')
checks.canonicalFifoAttributionTruth=readRepo('ledger/attribution.mjs','utf8').includes('FIFO allocation per exact contract/mode')&&readRepo('server.mjs','utf8').includes('canonicalMergedOrderRows(ledgerOrders,readSasLiveDeskEvidence())')&&(payload?.portfolio?.attributionSummary?.brokerVerifiedCount||0)>0&&(payload?.portfolio?.allAttributionSummary?.brokerVerifiedCount||0)>0&&readRepo('app.js','utf8').includes('all canonical FIFO rows')
checks.brokerEvidenceTransportTruth=payload?.evidence?.brokerTruthEvidence?.state==='available'&&typeof payload?.evidence?.brokerTruthEvidence?.freshnessSeconds==='number'&&readRepo('app.js','utf8').includes('Broker evidence transport')
checks.cryptoContinuationWatcherTruth=Boolean(payload?.evidence?.cryptoContinuationGate?.updatedAtUtc)&&readRepo('app.js','utf8').includes('crypto transition watcher')
checks.cryptoUnknownRenderingTruth=Boolean(payload?.evidence?.cryptoBroadDerivatives?.latestBySymbol?.BTC?.broadPositioningEvidence)&&readRepo('app.js','utf8').includes('pctText(row.longAccountPct')&&readRepo('app.js','utf8').includes('Broad positioning evidence is incomplete/unknown')
checks.manualConsensusOperatorTruth=(payload?.evidence?.eventActualizationReview?.manualConsensusOverrideAudit?.rows||[]).some(row=>String(row?.sourceEventKey||'').includes('Core PCE Price Index YoY')&&String(row?.expectedConsensus||'').includes('forecast=3.3')&&row.matches===true)&&readRepo('app.js','utf8').includes('manualConsensusDetail')
checks.casualtyTruthPresentation=readRepo('app.js','utf8').includes('casualty truth')&&readRepo('app.js','utf8').includes('missing crew is unaccounted status')
checks.xleOverlayCompletenessTruth=Boolean(payload?.evidence?.xleOverlay?.gulfAttackIntensityAndHormuzTraffic)&&readRepo('app.js','utf8').includes('xleOverlayEvidenceKeys')&&readRepo('app.js','utf8').includes('adaptation-fragility evidence')
checks.tacticalAlertTruth=Array.isArray(payload?.evidence?.tacticalTriggerAlerts?.rows)&&readRepo('app.js','utf8').includes('Tactical evidence alerts')
checks.armedQuotePriorityCoverage=['KRE','LEN','IBIT','XLE'].every(symbol=>readRepo('app.js','utf8').includes(`'${symbol}'`))
checks.curveInputTruth=readRepo('app.js','utf8').includes(`'^FVX'`)&&readRepo('app.js','utf8').includes('Ten-five curve proxy')&&(payload?.evidence?.macroFutures?.latest?.rows||[]).some(row=>row.symbol==='^FVX')
checks.executionAuditTruth=readRepo('app.js','utf8').includes('Mutation/audit wire')&&Array.isArray(payload?.evidence?.executionAuditTail)&&payload.evidence.executionAuditTail.length>0
checks.quantSignalEvidenceTruth=readRepo('app.js','utf8').includes('WWV options signal snapshot')&&(payload?.evidence?.quantSignalLatest?.latest?.signals||null)!==null
checks.scannerEvidenceTruth=readRepo('app.js','utf8').includes('WWV scanner evidence')&&(payload?.evidence?.intradayScan?.candidates||null)!==null&&(payload?.evidence?.intradayScan?.generatedAt||null)!==null
checks.migrationApprovalOperatorClarity=readRepo('app.js','utf8').includes('NO LIVE CONTROL AUTHORITY')&&readRepo('app.js','utf8').includes('Expired/rejected migration review history')&&readRepo('app.js','utf8').includes('Exact limited-control-plane scope')&&readRepo('app.js','utf8').includes('ALWAYS BLOCKED HERE')&&readRepo('app.js','utf8').includes('DECISION SEQUENCE')
checks.controlPlaneTruthMatrix=readRepo('app.js','utf8').includes('Control-plane rehearsal matrix')&&payload?.unification?.controlPlaneRehearsal?.passed===true&&payload?.unification?.processControlRehearsal?.passed===true&&payload?.unification?.executionIntentRehearsal?.passed===true&&payload?.migrationApproval?.productionControlEnabled===false&&payload?.migrationApproval?.executionMigrationPromoted===false
checks.copperCausalTruth=readRepo('app.js','utf8').includes('copper scarcity repricing')&&(payload?.evidence?.catalystGate?.metals?.rows||{}).hasOwnProperty('HG=F')&&(payload?.evidence?.catalystGate?.equityRelative?.rows||{}).hasOwnProperty('CPER')
checks.silverCyberCausalTruth=readRepo('app.js','utf8').includes('silver soft-inflation tape')&&readRepo('app.js','utf8').includes('cyber sector continuation')&&(payload?.evidence?.catalystGate?.metals||{}).hasOwnProperty('silverSoftInflationTapeConfirmed')&&(payload?.evidence?.catalystGate?.equityRelative||{}).hasOwnProperty('cyberSectorContinuationConfirmed')
checks.overnightExecutionTimingTruth=readRepo('app.js','utf8').includes('regime-dependent: 2017-21')&&readRepo('server.mjs','utf8').includes('overnight-intraday-decomposition.json')&&readRepo('server.mjs','utf8').includes('entry-timing-close-comparison.json')&&readRepo('app.js','utf8').includes('EXP-2026-016 overnight/intraday decomposition')&&(payload?.evidence?.overnightIntraday?.equityCohort?.discovery?.overnight?.n||0)>0&&(payload?.evidence?.entryTimingCloseComparison?.state==='instrumenting'||payload?.evidence?.entryTimingCloseComparison?.state==='measuring')
checks.preopenEvidenceBrief=Boolean(payload?.evidence?.preopenEvidenceBrief?.generatedAtUtc)&&readRepo('app.js','utf8').includes('Pre-open evidence brief')
checks.lprReleaseDecisionTruth=Boolean(payload?.evidence?.lprReleaseDecision?.generatedAtUtc)&&Boolean(payload?.evidence?.lprReleaseDecision?.releaseClass)&&readRepo('app.js','utf8').includes('CN LPR release decision evidence')
checks.branchPortfolioTruth=readRepo('app.js','utf8').includes('portfolioTruth')&&readRepo('app.js','utf8').includes('no mechanical warnings')&&readRepo('app.js','utf8').includes('explicit exclusion')
checks.branchEntryPrepTruth=readRepo('app.js','utf8').includes('orderCandidateTruth')&&readRepo('app.js','utf8').includes('entry-prep')
checks.executionQualityTruth=readRepo('app.js','utf8').includes('executionQualityTruth')&&readRepo('app.js','utf8').includes('quote-relative slippage unavailable')
checks.entryAttributionTruth=readRepo('app.js','utf8').includes('entryAttributionTruth')&&readRepo('app.js','utf8').includes('artifact-time market movement not separated')
checks.wwvUpstreamSearch=readRepo('app.js','utf8').includes('/wwv/api/v1/entities/search')&&readRepo('app.js','utf8').includes('Live upstream WWV read-only search result')&&readRepo('app.js','utf8').includes('wwvGeoUpstreamRenderRows')
checks.wwvEmbeddedFramePreserved=readRepo('app.js','utf8').includes('__wwvEmbeddedFrame')&&readRepo('app.js','utf8').includes('wwvgeoiframe')
checks.migrationInlineDecision=readRepo('app.js','utf8').includes('Approve after reading packet')&&readRepo('app.js','utf8').includes('Read exact decision packet')&&readRepo('server.mjs','utf8').includes('/migration-decision-packet')
checks.positionRiskTelemetry=readRepo('app.js','utf8').includes('Live position risk telemetry')
checks.evidenceArtifactAudit=readRepo('app.js','utf8').includes('Evidence artifact audit')&&readRepo('app.js','utf8').includes('evidenceAuditRows')&&readRepo('app.js','utf8').includes('not automatic staleness')
checks.blissNativeMemoryOutlets=readRepo('app.js','utf8').includes('Latest memory vault entries')&&readRepo('app.js','utf8').includes('Outbound/evidence outlets')&&readRepo('app.js','utf8').includes('provider chain')
checks.triggerValidityTruth=readRepo('app.js','utf8').includes('valid through')&&readRepo('app.js','utf8').includes('quote age')
checks.positionStructuralRisk=readRepo('app.js','utf8').includes('max loss')&&readRepo('app.js','utf8').includes('width value')&&readRepo('app.js','utf8').includes('breakeven')&&readRepo('app.js','utf8').includes('% BP')&&readRepo('app.js','utf8').includes('buying power')&&readRepo('app.js','utf8').includes('Defined-risk portfolio utilization')
checks.cryptoBroadPanel=readRepo('app.js','utf8').includes('Broad crypto positioning gate')&&readRepo('app.js','utf8').includes('cryptoBroadRows')&&readRepo('app.js','utf8').includes('cryptoAltRows')&&readRepo('app.js','utf8').includes('crowdedLongPersistenceMinutes')&&readRepo('server.mjs','utf8').includes('cryptoBroadDerivatives')
checks.cryptoGapTranslationTruth=Boolean(payload?.evidence?.cryptoWeekendGapTranslation?.assets?.IBIT?.rowCount)&&Boolean(payload?.evidence?.cryptoWeekendGapTranslation?.assets?.ETHA?.rowCount)&&readRepo('app.js','utf8').includes('Weekend crypto gap translation')&&readRepo('app.js','utf8').includes('cryptoGapRows')&&readRepo('server.mjs','utf8').includes('cryptoWeekendGapTranslation')
checks.macroCalendarPanel=readRepo('app.js','utf8').includes('Macro catalyst calendar')&&readRepo('app.js','utf8').includes('macroRows')&&readRepo('server.mjs','utf8').includes('macroCalendar')&&readRepo('app.js','utf8').includes('lprOfficialRows')&&readRepo('server.mjs','utf8').includes('lprOfficial')
checks.executionBoundary=readRepo('app.js','utf8').includes('Broker execution boundary')
checks.artifactShadowTruth=readRepo('app.js','utf8').includes('Artifact &amp; shadow evidence truth')
checks.backupContinuityDetail=readRepo('app.js','utf8').includes('Cloud backup continuity')&&readRepo('app.js','utf8').includes('Local encrypted restore')&&readRepo('app.js','utf8').includes('Offsite ciphertext replication')
checks.watcherFreshnessPanel=readRepo('app.js','utf8').includes('Critical watcher freshness')&&readRepo('app.js','utf8').includes('watcherRows')
checks.blissOrchestrationPanel=readRepo('app.js','utf8').includes('Bliss orchestration state')&&readRepo('app.js','utf8').includes('orchestrationTruth')
if(!checks.unifiedDefaultView)errors.push('unified dashboard is not the default operator view')
if(!checks.wwvNativeProjection)errors.push('native WWV bounded geospatial projection is missing from dashboard client')
if(!checks.cockpitKeylessGeoReplication)errors.push('zero-secret replicated geospatial service fallback is missing')
if(!checks.cockpitProcessKeyless)errors.push('running cockpit process does not verify as keyless')
checks.brokerPublisherHeartbeatTruth=payload?.evidence?.brokerEvidencePublisher?.state==='available'&&Number(payload?.evidence?.brokerEvidencePublisher?.lastCheckAgeSeconds??999999)<480&&readRepo('server.mjs','utf8').includes('function brokerEvidencePublisherEvidence()')&&readRepo('app.js','utf8').includes('publisher check')
if(!checks.atlasScaleTruth)errors.push('native Atlas zero-key scale proof is missing, stale, or failing')
if(!checks.brokerPublisherHeartbeatTruth)errors.push('broker evidence publisher heartbeat is missing or stale')
if(!checks.wwvNativeLazyDetail)errors.push('native WWV lazy read-only entity detail path is missing from dashboard client')
if(!checks.wwvNativeSourceFilters)errors.push('native WWV source/label filters are missing from dashboard client')
if(!checks.wwvNativeTimeFilter)errors.push('native WWV time-window filter is missing from dashboard client')
if(!checks.wwvNativeZoom)errors.push('native WWV globe zoom interaction is missing')
if(!checks.wwvNativeRegionFocus)errors.push('native WWV globe region filtering/focus is missing')
if(!checks.wwvNativeSeverityAlerts)errors.push('native WWV severity alert rows are missing')
if(!checks.wwvNativeTimeWindowParity)errors.push('native WWV trailing time-window parity is missing')
if(!checks.wwvNativeTimelineReplay)errors.push('native WWV snapshot timeline replay is missing')
if(!checks.wwvNativeCourseVectors)errors.push('native WWV vessel course-vector projection is missing')
if(!checks.wwvNativeTrackAccumulation)errors.push('native WWV rolling track accumulation is missing')
if(!checks.wwvNativeMovingTrackBrowser)errors.push('native WWV moving-track browser is missing')
if(!checks.wwvNativeClusterExpansion)errors.push('native WWV cluster expansion is missing')
if(!checks.wwvNativeMultiLayerToggles)errors.push('native WWV independent layer toggles are missing')
if(!checks.wwvNativeEntityFocus)errors.push('native WWV entity focus/highlight/reset interaction is missing')
if(!checks.wwvNativeCameraFollow)errors.push('native WWV camera follow interaction is missing')
if(!checks.unifiedMissionOrchestration)errors.push('unified mission orchestration surface is not wired')
if(!checks.embeddedWwvPassedSectionActivation)errors.push('embedded WWV activation does not handle passed sections')
if(!checks.unifiedNativeSurfaceDirectory)errors.push('native surface directory is incomplete')
if(!checks.curatedMacroCalendarTruth)errors.push('curated macro calendar truth is not wired')
if(!checks.wwvNativeSolarTerminator)errors.push('native WWV live solar terminator is missing')
if(!checks.wwvNativeDensityLayer)errors.push('native WWV bounded density layer is missing')
if(!checks.wwvNativeKindShapes)errors.push('native geospatial kind-shaped entity rendering is missing')
if(!checks.wwvNativeTouchKeyboardControls)errors.push('native geospatial touch/keyboard controls are missing')
if(!checks.mobileResponsiveOperatorSurface)errors.push('mobile responsive operator surface evidence-stat wrapping is missing')
if(!checks.wwvNativeAlertIndexCoverage)errors.push('native high-severity alerts do not cover the lightweight entity index or counts remain ambiguous')
if(!checks.wwvMacroFuturesPanel)errors.push('weekend macro futures replication/panel is missing')
if(!checks.macroCountdown)errors.push('macro catalyst countdown truth is missing')
if(!checks.energyProductFutures)errors.push('refined-product futures coverage is missing')
if(!checks.weekendReopeningPack)errors.push('weekend reopening evidence pack is missing')
if(!checks.weekendPackXleOverlay)errors.push('weekend reopening pack does not expose the open XLE evidence overlay')
if(!checks.causalGateTruth)errors.push('continuous causal gate truth panel is missing')
if(!checks.fdaLabelWatchTruth)errors.push('official FDA label watch evidence/panel is missing')
if(!checks.copperCausalTruth)errors.push('copper causal gate truth is missing')
if(!checks.silverCyberCausalTruth)errors.push('silver/cyber causal gate truth is missing')
if(!checks.energyProductTransmissionTruth)errors.push('refined product transmission truth is missing')
if(!checks.runtimeToolDriftTruth)errors.push('runtime tool drift truth is missing from watcher health panel')
if(!checks.chainQualityAuditTruth)errors.push('option-chain measurement quality truth is missing')
if(!checks.shadowGateInapplicabilityTruth)errors.push('shadow-gate not-yet-applicable truth is missing')
if(!checks.underlyingBarQuality)errors.push('immutable underlying-bar quality truth is missing')
if(!checks.fdaManualConsensusReviewTruth)errors.push('FDA manual consensus override replication truth is missing')
if(!checks.eventSurpriseMeasurementTruth)errors.push('event-surprise causal measurement truth is missing')
if(!checks.eventActualizationReviewTruth)errors.push('event actualization review truth is missing')
if(!checks.manualConsensusReviewTruth)errors.push('manual consensus review truth is malformed')
if(!checks.macroCalendarManualConsensusTruth)errors.push('macro calendar manual consensus correction is not visibly replicated')
if(!checks.macroCalendarCorrectedAuctionTruth)errors.push('corrected Treasury auction schedule is not visibly replicated')
if(!checks.macroMeasurementCoverageAuditTruth)errors.push('macro measurement coverage audit truth is missing')
if(!checks.fdaOutcomeEvidenceTruth)errors.push('FDA outcome evidence truth is missing')
if(!checks.holidaySeasonalityTruth)errors.push('holiday seasonality quant truth is missing')
if(!checks.turnOfMonthSeasonalityTruth)errors.push('turn-of-month seasonality quant truth is missing')
if(!checks.backupChunkDedupTruth)errors.push('chunked/deduplicated chain SQLite backup truth is missing')
if(!checks.backupCapacityTruth)errors.push('cloud backup capacity truth is missing')
if(!checks.backupAtomicVisibilityTruth)errors.push('backup export-in-progress visibility/complete-snapshot selection is missing')
if(!checks.backupVerificationStateTruth)errors.push('backup scratch-verification pending/verified state truth is missing')
if(!checks.shadowRestoreLatestTruth)errors.push('selected restorable backup snapshot lacks current scratch restore verification or pending grace')
if(!checks.weekendPackFullMarkdown)errors.push('full weekend reopening markdown panel is missing')
if(!checks.xleLiveOverlayTruth)errors.push('live XLE evidence overlay replication is missing')
if(!checks.chainSessionContextTruth)errors.push('chain-quality session context is missing')
if(!checks.branchUnknownTruth)errors.push('branch unknown-state rendering is missing')
if(!checks.branchCheckPartitionTruth)errors.push('branch failed/unknown check partition is missing')
if(!checks.branchCommandMatrix)errors.push('conditional branch command matrix is missing')
if(!checks.branchEntryTriageTruth)errors.push('parallel branch-entry triage truth is missing')
if(!checks.branchCausalEvidenceTruth)errors.push('branch causal evaluator detail truth is missing')
if(!checks.verticalLiquidityTruth)errors.push('exact vertical liquidity history truth is missing')
if(!checks.triggerEvaluatedTruthSupport)errors.push('trigger-evaluated branch truth support is missing')
if(!checks.openVerticalLiquidityTruth)errors.push('open vertical liquidity truth is missing')
if(!checks.directPerformanceTruth)errors.push('direct broker performance truth is missing')
if(!checks.directPerformanceEntrySessionTruth)errors.push('direct broker entry-session correlation-cluster truth is missing')
if(!checks.preopenEvidenceBrief)errors.push('pre-open evidence brief is missing')
if(!checks.lprReleaseDecisionTruth)errors.push('LPR release decision truth is missing')
if(!checks.branchPortfolioTruth)errors.push('branch portfolio-fit truth rendering is missing')
if(!checks.branchEntryPrepTruth)errors.push('branch entry preparation truth rendering is missing')
if(!checks.executionQualityTruth)errors.push('direct execution-quality truth rendering is missing')
if(!checks.entryAttributionTruth)errors.push('entry execution-attribution truth rendering is missing')
if(!checks.strataDirectPerformanceTruth)errors.push('strata direct broker performance authority truth is missing')
if(!checks.canonicalFifoAttributionTruth)errors.push('canonical FIFO broker-evidence attribution is missing')
if(!checks.brokerEvidenceTransportTruth)errors.push('broker evidence transport freshness/provenance truth is missing')
if(!checks.cryptoContinuationWatcherTruth)errors.push('crypto continuation watcher evidence truth is missing')
if(!checks.cryptoUnknownRenderingTruth)errors.push('crypto unknown/partial positioning rendering truth is missing')
if(!checks.manualConsensusOperatorTruth)errors.push('manual consensus rows are not operator-visible with corrected core-PCE truth')
if(!checks.casualtyTruthPresentation)errors.push('maritime casualty truth presentation is missing')
if(!checks.xleOverlayCompletenessTruth)errors.push('XLE overlay completeness/interpretation truth is missing')
if(!checks.tacticalAlertTruth)errors.push('tactical evidence alert replication/surface truth is missing')
if(!checks.wwvUpstreamSearch)errors.push('native upstream WWV entity search is missing')
if(!checks.cryptoBroadPanel)errors.push('broad crypto positioning dashboard panel is missing')
if(!checks.cryptoGapTranslationTruth)errors.push('weekend crypto gap translation evidence or dashboard panel is missing')
if(!checks.macroCalendarPanel)errors.push('macro catalyst calendar dashboard panel is missing')
if(!checks.wwvEmbeddedFramePreserved)errors.push('embedded WWV frame is not preserved across dashboard refreshes')
if(!checks.migrationInlineDecision)errors.push('migration approval rows are missing inline operator decision controls')
if(!checks.positionRiskTelemetry)errors.push('live position risk telemetry panel is missing from dashboard client')
if(!checks.positionStructuralRisk)errors.push('open spread structural max-loss/payoff/breakeven truth is missing')
if(!checks.triggerValidityTruth)errors.push('trigger validity/quote-age truth is missing')
if(!checks.blissNativeMemoryOutlets)errors.push('native Bliss memory/provider/outlet truth is missing from unified orchestration panel')
if(!checks.evidenceArtifactAudit)errors.push('evidence artifact manifest audit panel is missing')
if(!checks.executionBoundary)errors.push('broker execution boundary panel is missing from dashboard client')
if(!checks.artifactShadowTruth)errors.push('artifact and shadow evidence truth panel is missing from dashboard client')
if(!checks.backupContinuityDetail)errors.push('backup/local continuity detail is missing from dashboard client')
if(!checks.watcherFreshnessPanel)errors.push('critical watcher freshness panel is missing from dashboard client')
if(!checks.blissOrchestrationPanel)errors.push('Bliss orchestration state panel is missing from dashboard client')
checks.migrationBoundedExecutor=migrationApproval.boundedProductionExecutor?.state||null
 checks.migrationProductionControl=migrationApproval.productionControlEnabled===true
 checks.executionMigrationPromoted=migrationApproval.executionMigrationPromoted===true
 if(migrationApproval.format!=='migration-cutover-approval/v0')errors.push('migration-cutover approval state is missing or malformed')
 if(checks.migrationApprovalScopes<2)errors.push('migration-cutover approval scopes are incomplete')
 if(checks.migrationProductionControl)errors.push('production control is unexpectedly enabled')
 if(checks.executionMigrationPromoted)errors.push('execution migration is unexpectedly marked promoted')
if(migrationApproval.boundedProductionExecutor?.promoted!==false)errors.push('bounded production executor is unexpectedly marked promoted')
if(migrationApproval.boundedProductionExecutor?.requiredApprovalActionRef!=='migration-cutover:limited-control-plane')errors.push('bounded production executor approval boundary is missing or wrong')
if(!(migrationApproval.boundedProductionExecutor?.actions||[]).includes('export-backup'))errors.push('bounded production executor backup action is missing')
if(!(migrationApproval.boundedProductionExecutor?.actions||[]).includes('refresh-desk-snapshot'))errors.push('bounded production executor desk-refresh action is missing')
if(!(migrationApproval.boundedProductionExecutor?.actions||[]).includes('rotate-log'))errors.push('bounded production executor log-rotation action is missing')
if(!(migrationApproval.boundedProductionExecutor?.actions||[]).includes('restart-observational-watcher'))errors.push('bounded production executor observational-watcher restart action is missing')
 const local=payload?.localContinuity||{}
 checks.localMonitorState=local.monitorState?.healthy===true?'healthy':local.monitorState?.healthy===false?'unhealthy':'unknown'
 checks.offsiteBackupTruth=payload?.evidence?.offsiteBackup?.ciphertextOnly===true&&payload?.evidence?.offsiteBackup?.plaintextUploaded===false&&typeof payload?.evidence?.offsiteBackup?.state==='string'&&payload.evidence.offsiteBackup.state!=='unavailable'
checks.offsiteRemoteDigestTruth=payload?.evidence?.offsiteBackup?.remoteVerification?.state==='verified'&&payload?.evidence?.offsiteBackup?.remoteVerification?.hashMatches===true&&payload?.evidence?.offsiteBackup?.remoteVerification?.bytesMatch===true
checks.backupDedupeDeltaTruth=payload?.unification?.backup?.latestSnapshotDelta?.chainSqliteChunkTotal>0&&typeof payload?.unification?.backup?.latestSnapshotDelta?.chainSqliteChunkReusePct==='number'&&typeof payload?.unification?.backup?.latestSnapshotDelta?.reusePct==='number'
checks.latestLocalSnapshot=local.latestSync?.snapshot||null
checks.localInspectionTruth=local.latestSync?.chunkedSqlite?.restored===true&&Number(local.latestSync?.chunkedSqlite?.chunkCount||0)>0&&local.latestSync?.localStackSync?.stackStatus?.verifiedLater?.wwv8080===true&&local.latestSync?.localStackSync?.stackStatus?.verifiedLater?.meridian4317===true&&readRepo('app.js','utf8').includes('inspection ports')&&readRepo('app.js','utf8').includes('chain sqlite')
 if(!local.monitorState||typeof local.monitorState!=='object'||typeof local.monitorState.healthy!=='boolean')errors.push('local backup monitor state is not explicit')
 if(!['present','missing','unavailable'].includes(local.latestSync?.state))errors.push('latest local backup sync state is not explicit')
if(local.latestSync?.state==='present'&&!checks.localInspectionTruth)errors.push('local inspection restore/service truth is missing')
if(!checks.offsiteBackupTruth)errors.push('offsite backup ciphertext state is not explicit')
if(!checks.offsiteRemoteDigestTruth)errors.push('offsite backup remote digest is not verified')
if(!checks.backupDedupeDeltaTruth)errors.push('backup dedupe delta truth is missing')
if(!local.agentLink||typeof local.agentLink.pendingCount!=='number'||typeof local.agentLink.stale!=='boolean')errors.push('agent-link local continuity state is not explicit')
if(!readRepo('app.js','utf8').includes('agent-link ${esc(agentLink.state'))errors.push('agent-link queue truth is missing from dashboard client')
 if(containsSecretKey(payload))errors.push('secret-like object keys present in unified dashboard payload')
 return {passed:errors.length===0,errors,checks,verifiedAt:new Date(now).toISOString()}
}
async function fetchJson(url){
 const response=await fetch(url,{headers:{'X-Meridian':'desk'},signal:AbortSignal.timeout(10000)})
 if(!response.ok)throw Error(`dashboard fetch failed ${response.status}`)
 return response.json()
}
async function proxyBoundaryChecks(baseUrl){
 const errors=[]
 const health=await fetch(`${baseUrl}/api/health`,{signal:AbortSignal.timeout(10000)})
 if(health.status!==200)errors.push(`embedded WWV health proxy returned ${health.status}`)
 const mutation=await fetch(`${baseUrl}/api/ai/execution/status`,{method:'POST',signal:AbortSignal.timeout(10000)})
 if(mutation.status!==405)errors.push(`embedded WWV POST boundary returned ${mutation.status}, expected 405`)
 const forbidden=await fetch(`${baseUrl}/api/ai/execution/enter`,{signal:AbortSignal.timeout(10000)})
 if(forbidden.status!==403)errors.push(`embedded WWV mutation endpoint returned ${forbidden.status}, expected 403`)
 const asset=await fetch(`${baseUrl}/wwv/wasm/wwv-web.js`,{method:'HEAD',signal:AbortSignal.timeout(10000)})
 if(asset.status!==200)errors.push(`embedded WWV wasm asset returned ${asset.status}`)
 const login=await fetch(`${baseUrl}/wwv/login`,{signal:AbortSignal.timeout(10000)})
 const loginText=login.ok?await login.text():''
 if(!loginText.includes('READ-ONLY MIGRATION SURFACE'))errors.push('embedded WWV visible read-only migration banner is missing')
 const icon=await fetch(`${baseUrl}/wwv/icons/semantic/aviation.png`,{method:'HEAD',signal:AbortSignal.timeout(10000)})
 if(icon.status!==200||!(icon.headers.get('content-type')||'').includes('image/png'))errors.push(`embedded WWV semantic icon returned ${icon.status}/${icon.headers.get('content-type')||'unknown'}`)
 const bridge=await fetch(`${baseUrl}/wwv/cesium-bridge.js`,{signal:AbortSignal.timeout(10000)})
 const bridgeText=bridge.ok?await bridge.text():''
 if(!bridgeText.includes('resolveEmbeddedAssetUrl'))errors.push('embedded WWV bridge does not resolve root-relative dynamic icon assets under the migration prefix')
 const directHealth=await fetch('http://127.0.0.1:8080/api/health',{signal:AbortSignal.timeout(10000)}).catch(error=>({status:0,error:error.message}))
 const directRoot=await fetch('http://127.0.0.1:8080/',{signal:AbortSignal.timeout(10000)}).catch(error=>({status:0,ok:false,text:async()=>'',error:error.message}))
 const directRootText=directRoot.ok?await directRoot.text():''
 if(directHealth.status!==200)errors.push(`direct WWV rollback health returned ${directHealth.status}`)
 if(!directRootText.includes('<html'))errors.push('direct WWV rollback operator surface is not serving HTML')
 return {passed:errors.length===0,errors,checks:{wwvHealthStatus:health.status,wwvPostStatus:mutation.status,wwvMutationGetStatus:forbidden.status,wwvWasmStatus:asset.status,wwvReadOnlyBanner:loginText.includes('READ-ONLY MIGRATION SURFACE'),wwvIconStatus:icon.status,wwvIconType:icon.headers.get('content-type')||null,wwvEmbeddedAssetResolver:bridgeText.includes('resolveEmbeddedAssetUrl'),wwvDirectRollbackHealth:directHealth.status,wwvDirectRollbackHtml:directRootText.includes('<html')}}
}

async function browserSmokeChecks(baseUrl,expectedCausalDetails=0){
 const errors=[]
 const chrome=process.env.UNIFIED_DASHBOARD_CHROME||'/home/ubuntu/.local/bin/google-chrome'
 try{
  const {stdout}=await execFileAsync(chrome,[
   '--headless','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--virtual-time-budget=10000','--dump-dom',`${baseUrl.replace(/\/$/,'')}/`
  ],{timeout:35000,maxBuffer:12*1024*1024})
  const causalCount=(stdout.match(/class="causaldetail"/g)||[]).length
  const nestedCausalCount=(stdout.match(/class="causalnested"/g)||[]).length
  const errorMatch=stdout.match(/<div role="alert" id="error"[^>]*>([\s\S]*?)<\/div>/)
  const visibleError=(errorMatch?.[1]||'').replace(/<[^>]+>/g,'').trim()
  if(!stdout.includes('Conditional branch command matrix'))errors.push('browser smoke did not render the conditional branch command matrix')
  if(!stdout.includes('Parallel branch-entry triage'))errors.push('browser smoke did not render parallel branch-entry triage')
  if(!stdout.includes('Theory-attributed round trips'))errors.push('browser smoke did not render theory-attributed broker performance')
  if(!stdout.includes('Exact vertical liquidity measurement caveat'))errors.push('browser smoke did not render exact vertical liquidity measurement caveat')
  if(expectedCausalDetails>0&&causalCount<1)errors.push('browser smoke did not render any causal evaluator details despite causal evidence rows')
  if(expectedCausalDetails>0&&nestedCausalCount<1)errors.push('browser smoke did not render nested complete causal evidence despite causal evidence rows')
  if(visibleError)errors.push(`browser smoke rendered a client error: ${visibleError.slice(0,160)}`)
  return {passed:errors.length===0,errors,checks:{domBytes:stdout.length,causalDetailCount:causalCount,nestedCausalCount,clientError:visibleError||null}}
 }catch(error){
  return {passed:false,errors:[`browser smoke failed to execute: ${String(error.message||error).slice(0,220)}`],checks:{domBytes:0,causalDetailCount:0,nestedCausalCount:0,clientError:null}}
 }
}

async function researchEndpointChecks(baseUrl){
 const errors=[]
 const searchResponse=await fetch(`${baseUrl}/unification-research?q=${encodeURIComponent('XLE LPR')}`,{headers:{'X-Meridian':'desk'},signal:AbortSignal.timeout(10000)})
 const fileResponse=await fetch(`${baseUrl}/unification-research-file?kind=journal&path=${encodeURIComponent('2026-12-19.md')}`,{headers:{'X-Meridian':'desk'},signal:AbortSignal.timeout(10000)})
 const traversalResponse=await fetch(`${baseUrl}/unification-research-file?kind=journal&path=${encodeURIComponent('../2026-12-19.md')}`,{headers:{'X-Meridian':'desk'},signal:AbortSignal.timeout(10000)})
 if(!searchResponse.ok)errors.push(`research search endpoint returned ${searchResponse.status}`)
 if(!fileResponse.ok)errors.push(`research file endpoint returned ${fileResponse.status}`)
 if(traversalResponse.ok)errors.push('research traversal path unexpectedly succeeded')
 const search=searchResponse.ok?await searchResponse.json():{}
 const file=fileResponse.ok?await fileResponse.json():{}
 if(!(search.results||[]).length)errors.push('research search returned no results for live desk terms')
 if(!/Unified cockpit-cutover advanced materially/.test(file.text||''))errors.push('current journal evidence is not searchable/readable through cockpit endpoint')
 return {passed:errors.length===0,errors,checks:{searchStatus:searchResponse.status,fileStatus:fileResponse.status,traversalStatus:traversalResponse.status,searchResults:(search.results||[]).length,journalBytes:file.bytes||0}}
}

async function geoIndexEndpointChecks(baseUrl){
 const errors=[]
 const response=await fetch(`${baseUrl}/unification-geo-entity-index`,{headers:{'X-Meridian':'desk'},signal:AbortSignal.timeout(10000)})
 if(!response.ok)errors.push(`geo entity index endpoint returned ${response.status}`)
 const payload=response.ok?await response.json():{}
 const rows=payload.entities||[]
 if(rows.length<1000)errors.push(`geo entity index endpoint returned too few rows: ${rows.length}`)
 if(payload.truncated!==true)errors.push('geo entity index does not explicitly mark upstream truncation')
 const row=rows.find(item=>item?.latitude!=null&&item?.longitude!=null)||{}
 if(!row.entityId||!row.pluginId||typeof row.latitude!=='number'||typeof row.longitude!=='number')errors.push('geo entity index rows are malformed')
 if(Object.keys(row).some(key=>/secret|token|password|credential|private[-_]?key/i.test(key)))errors.push('geo entity index row exposes secret-like keys')
 return {passed:errors.length===0,errors,checks:{status:response.status,rows:rows.length,truncated:payload.truncated===true,generatedAtUtc:payload.generatedAtUtc||null}}
}

if(import.meta.url===`file://${process.argv[1]}`){
 const baseUrl=process.argv[2]||'http://127.0.0.1:4317'
 const outArg=process.argv[3]||'runtime/unification-dashboard-verification.json'
 const out=isAbsolute(outArg)?outArg:join(repoRoot,outArg)
 try{
  const payload=await fetchJson(`${baseUrl.replace(/\/$/,'')}/unification-dashboard`)
  const result=evaluateUnifiedDashboard(payload)
  const proxy=await proxyBoundaryChecks(baseUrl.replace(/\/$/,''))
  result.errors.push(...proxy.errors)
  result.checks.embeddedWwv=proxy.checks
  const research=await researchEndpointChecks(baseUrl.replace(/\/$/,''))
  result.errors.push(...research.errors)
  result.checks.researchEndpoints=research.checks
  const geoIndex=await geoIndexEndpointChecks(baseUrl.replace(/\/$/,''))
  result.errors.push(...geoIndex.errors)
  result.checks.geoIndexEndpoint=geoIndex.checks
  const expectedCausalDetails=(payload?.evidence?.branchEntryBatch?.rows||[]).filter(row=>row?.causalEvidence&&typeof row.causalEvidence==='object'&&Object.keys(row.causalEvidence).length>0).length
  const browserSmoke=await browserSmokeChecks(baseUrl.replace(/\/$/,''),expectedCausalDetails)
  result.errors.push(...browserSmoke.errors)
  result.checks.browserSmoke=browserSmoke.checks
  result.passed=result.errors.length===0
  mkdirSync(dirname(out),{recursive:true})
  writeFileSync(out,JSON.stringify(result,null,2)+'\n')
  console.log(JSON.stringify(result,null,2))
  if(!result.passed)process.exit(1)
 }catch(error){
  const result={passed:false,errors:[error.message],checks:{},verifiedAt:new Date().toISOString()}
  mkdirSync(dirname(out),{recursive:true})
  writeFileSync(out,JSON.stringify(result,null,2)+'\n')
  console.log(JSON.stringify(result,null,2))
  process.exit(1)
 }
}
