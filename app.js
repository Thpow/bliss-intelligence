import {brainView,paintBrain,brainDetail} from './brain.js'
import {torusPoint,spiralPoint,torusSurfacePoint} from './nebula.mjs'
import {buildGlobeLineCoordinates,paintEarthGl} from './globe/earthgl.js'
import {mindlinkHits} from './atlas-mindlinks.mjs'
const $=s=>document.querySelector(s)
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const usd=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'})
const pct=n=>(n*100).toFixed(2)+'%'
const time=t=>new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
const stableJson=value=>JSON.stringify(value,(key,item)=>['asOf','generatedAt'].includes(key)?undefined:item)
function atlasFingerprint(desk){
  const events=desk?.events||[]
  return {date:desk?.date?.slice(0,10),eventCount:events.length,entityStats:desk?.entityStats,quotes:desk?.quotes,signalDetails:desk?.signalDetails,unmatched:desk?.unmatched,issues:desk?.issues}
}
const geoExpansionCache=new WeakMap()
const atlasWorldCache={key:'',canvas:null}
const atlasEntityCache={key:'',bloom:null,core:null}
const nebulaSceneCache={torus:{key:''},spiral:{key:''}}
const earthLayerSpec=[
 ['all','All','#eaf6f4'],
 ['aurora','Aurora','#bba1ff'],
 ['airports','Airports','#8fe7ff'],
 ['aircraft','Aircraft','#70eeb6'],
 ['buoys','Buoys','#ffd166'],
 ['ports','Ports','#f7ba7c'],
 ['quakes','Quakes','#ff9b62'],
 ['other','Other','#81bdf7']
]
function earthLayerKey(entity){
 const source=String(entity?.source||'')
 if(source==='earth.noaa-aurora-ovation')return 'aurora'
 if(source==='earth.ourairports-airports')return 'airports'
 if(source.includes('adsb'))return 'aircraft'
 if(source==='earth.noaa-ndbc-buoys')return 'buoys'
 if(source==='earth.naturalearth-ports')return 'ports'
 if(source==='earthquakes')return 'quakes'
 return 'other'
}
function filteredEarthEvents(events,layer=earthLayer){
 return layer==='all'?events||[]:(events||[]).filter(entity=>earthLayerKey(entity)===layer)
}
function earthObservedText(entity){
 const raw=entity?.date||entity?.at||entity?.observedAt
 const at=raw?new Date(raw):null
 if(!at||Number.isNaN(at.valueOf()))return 'time unavailable'
 const ageMs=Date.now()-at.valueOf()
 const absolute=at.toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
 if(ageMs<0)return `${absolute} · future timestamp`
 const minutes=Math.floor(ageMs/60000)
 if(minutes<1)return `${absolute} · just observed`
 if(minutes<60)return `${absolute} · ${minutes}m ago`
 const hours=Math.floor(minutes/60)
 if(hours<48)return `${absolute} · ${hours}h ago`
 return `${absolute} · ${Math.floor(hours/24)}d ago`
}
function earthHitParts(hit){
 const packed=hit?.row||hit||{}
 const entity=packed.entity||hit?.entity||{}
 return {entity,color:packed.color||hit?.color||'#56c9ff',x:hit?.x||0,y:hit?.y||0}
}
window.__updateEarthInspector=function updateEarthInspector(canvas,hit){
 let tip=canvas.__earthInspector
 if(!tip){
  tip=document.createElement('div')
  tip.className='earthtip'
  tip.hidden=true
  canvas.parentElement?.append(tip)
  canvas.__earthInspector=tip
 }
 if(!hit){tip.hidden=true;return tip}
 const {entity,color,x,y}=earthHitParts(hit)
 const coords=entity.coords||[]
 const lat=Number(coords[1]),lon=Number(coords[0])
 const observed=entity.date?new Date(entity.date):null
 const observedText=observed&&!Number.isNaN(observed.valueOf())?observed.toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'time unavailable'
 tip.innerHTML=`<b>${esc(entity.title||'unnamed entity')}</b><small>${esc(entity.city||'unknown location')} · ${esc(entity.source||'unknown source')}</small><div><span>SEV<b>${esc(entity.severity??'—')}</b></span><span>THEME<b>${esc(entity.theme||'uncategorized')}</b></span><span>COORD<b>${Number.isFinite(lat)?lat.toFixed(2):'—'}, ${Number.isFinite(lon)?lon.toFixed(2):'—'}</b></span><span>OBSERVED<b>${esc(observedText)}</b></span></div><em>click to seal exact corpus evidence</em>`
 tip.style.borderColor=color
 tip.style.boxShadow=`0 0 24px ${color}33,inset 0 0 18px ${color}10`
 const left=Math.max(8,Math.min(x+16,(canvas.clientWidth||320)-238))
 const top=Math.max(8,Math.min(y-8,(canvas.clientHeight||320)-118))
 tip.style.transform=`translate(${left}px,${top}px)`
 tip.hidden=false
 return tip
}
let earthLayer='all'
try{earthLayer=earthLayerSpec.some(([key])=>key===localStorage.getItem('earth-layer'))?localStorage.getItem('earth-layer'):'all'}catch{}
let wwvGeoKind='all'
try{wwvGeoKind=localStorage.getItem('wwv-geo-kind')||'all'}catch{}
let wwvGeoPlugin='all'
try{wwvGeoPlugin=localStorage.getItem('wwv-geo-plugin')||'all'}catch{}
let wwvGeoQuery=''
try{wwvGeoQuery=localStorage.getItem('wwv-geo-query')||''}catch{}
let wwvGeoAge='all'
try{wwvGeoAge=localStorage.getItem('wwv-geo-age')||'all'}catch{}
let wwvGeoRegion='global'
try{wwvGeoRegion=localStorage.getItem('wwv-geo-region')||'global'}catch{}
let wwvGeoPlayback=false
let wwvGeoPlaybackOffset=0
let wwvGeoFollowEntityId=''
let wwvGeoUpstreamResults=[]
let wwvGeoUpstreamState='idle'
let wwvGeoUpstreamError=''
let wwvGeoUpstreamQuery=''
let wwvGeoLayerCounts=null
let wwvGeoLayerCatalogState='idle'
let wwvGeoLayerCatalogError=''
let wwvGeoLayerCatalogNextAttempt=0
function expandGeoPayload(desk){
  if(desk?.eventEncoding!=='wwv-geo-compact-v1')return desk
  if(geoExpansionCache.has(desk))return geoExpansionCache.get(desk)
  const value=(field,index)=>desk.dicts[field][index]||null
  const expanded={...desk,
    events:(desk.events||[]).map((row,index)=>({
      id:`geo-${index+1}`,
      coords:[row[0],row[1]],
      kind:value('kind',row[2]),
      title:value('title',row[3]),
      city:value('city',row[4])||value('title',row[3]),
      theme:value('theme',row[5])||value('kind',row[2]),
      source:value('source',row[6]),
      severity:row[7],
      ticker:value('ticker',row[8]),
      date:value('date',row[9])
    }))
  }
  delete expanded.dicts
  delete expanded.eventEncoding
  geoExpansionCache.set(desk,expanded)
  return expanded
}
const active=j=>['waiting','running','queued'].includes(j.status)
const hashViews={memory:'Memory',atlas:'Atlas',earth:'Earth',outlets:'Outlets',mind:'Mind',mindstream:'Mindstream',nebula:'Nebula',engines:'Engines',brain:'Brain',workspace:'Workspace',strata:'Strata',pipeline:'Pipeline',budget:'Budget',pnl:'Pnl',approvals:'Approvals',agents:'Agents',markets:'Markets',evidence:'Evidence',unified:'Unified'}
const engineCenterFromHash=()=>location.hash.slice(1).match(/^engines-(pc[1-5])$/i)?.[1]?.toUpperCase()
const viewForHash=()=>engineCenterFromHash()?'Engines':hashViews[location.hash.slice(1)]||'Unified'
let state,graph,borders,brain,brainInfo,costs,pipeline,budgetGate,pnlBoard,trackRecordData,expectancyData,businessReviewData,approvalInbox,letterPreviewData,strataJournal,mindstreamData,mindstreamIngestData,nebulaData,engineData,atlasAlertData,artifactMirrorData,shadowDataGateData,sasMirrorConnectorData,missionPlanData,quotaEvidenceData,workerIsolationData,planEvidenceData,unificationData,unifiedDashboardData,selectedBrainId,brainRegion='all',workspaceChat=[],workspaceTerms=[],renderFingerprint,view=viewForHash(),timer,geoLoadedAt=0,geoVersion=0
function resetViewData(){
 if(view==='Brain')brain=null
 if(view==='Mindstream'){mindstreamData=null;mindstreamIngestData=null}
 if(view==='Nebula')nebulaData=null
 if(view==='Engines')engineData=null
 if(view==='Strata')strataJournal=null
 if(view==='Atlas')atlasAlertData=null
 if(view==='Pipeline')pipeline=null
 if(view==='Budget')budgetGate=null
 if(view==='Pnl'){pnlBoard=null;trackRecordData=null;expectancyData=null;businessReviewData=null}
 if(view==='Outlets')letterPreviewData=null
 if(view==='Approvals')approvalInbox=null
 if(view==='Evidence'){artifactMirrorData=null;shadowDataGateData=null;sasMirrorConnectorData=null;unificationData=null}
 if(view==='Unified')unifiedDashboardData=null
}
const responseCache=new Map()
async function api(path,data){
  const cached=!data?responseCache.get(path):null
  const headers={'X-Meridian':'desk','Content-Type':'application/json'}
  if(cached?.etag)headers['If-None-Match']=cached.etag
  const r=await fetch('/'+path,{method:data?'POST':'GET',headers,body:JSON.stringify(data)})
  if(r.status===304&&cached)return cached.data
  const result=await r.json()
  if(!r.ok)throw Error(result.error)
  if(!data&&r.headers.get('etag'))responseCache.set(path,{etag:r.headers.get('etag'),data:result})
  return result
}
function error(e){
  const el=$('#modal').open?$('#detail'):document.body
  el.append($('#error'))
  $('#error').textContent=e.message
  $('#error').hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>$('#error').hidden=true,6000)
}
async function load(force=true){
  try{
    const refreshGeo=(view==='Atlas'||view==='Earth')&&(!state?.desk?.events?.length||Date.now()-geoLoadedAt>15000)
    const graphPromise=graph?Promise.resolve(graph):api('graph')
    const bordersPromise=borders?Promise.resolve(borders):api('atlas')
    const statePromise=api('state-core')
    const geoPromise=refreshGeo?api('geo-state'):Promise.resolve(null)
    const costsPromise=api('costs')
    const atlasAlertsPromise=view==='Atlas'?api('atlas-alerts-cockpit'):Promise.resolve(null)
    const [graphResult,bordersResult,next,geoResult,costsResult,atlasAlertsResult]=await Promise.all([graphPromise,bordersPromise,statePromise,geoPromise,costsPromise,atlasAlertsPromise])
    graph??=graphResult
    borders??=bordersResult
    let geoUpdated=false
    if(view==='Atlas'||view==='Earth'){
      if(refreshGeo){
        const expanded=expandGeoPayload(geoResult.desk)
        geoUpdated=expanded!==state?.desk
        if(geoUpdated){
          geoVersion++
          expanded.geoVersion=geoVersion
        }
        next.desk=expanded
        geoLoadedAt=Date.now()
      }else if(state?.desk)next.desk=state.desk
    }
    if(view==='Mind'||view==='Memory')next.notes=(await api('notes-full')).notes
    if(view==='Brain'||view==='Workspace')brain=await api('brain')
    costs=costsResult
    if(view==='Overview')[brainInfo,artifactMirrorData,sasMirrorConnectorData,trackRecordData,mindstreamData,mindstreamIngestData,missionPlanData,planEvidenceData]=await Promise.all([api('brain-summary'),api('artifact-mirror'),api('sas-mirror-connector'),api('track-record'),api('mindstream'),api('mindstream-ingest'),api('plan-status'),api('plan-evidence')])
    if(view==='Atlas')atlasAlertData=atlasAlertsResult
    if(view==='Strata')strataJournal=await api('strata')
    if(view==='Mindstream')[mindstreamData,mindstreamIngestData]=await Promise.all([api('mindstream'),api('mindstream-ingest')])
    if(view==='Markets')mindstreamData=await api('mindstream')
    if(view==='Nebula'&&!window.__nebulaBench?.active)nebulaData=await api('nebula')
    if(view==='Engines'){
      const [engines,plan,mirror,proofs]=await Promise.all([api('engines'),api('plan-status'),api('artifact-mirror'),api('plan-evidence')])
      engineData=engines;engineData.plan=plan;artifactMirrorData=mirror;planEvidenceData=proofs
    }else if(view==='Pnl')[engineData,trackRecordData,expectancyData,businessReviewData]=await Promise.all([api('engines'),api('track-record'),api('expectancy'),api('business-review')])
    if(view==='Pipeline')pipeline=await api('pipeline')
    if(view==='Budget')[budgetGate,quotaEvidenceData]=await Promise.all([api('budgets'),api('quota-evidence')])
    if(view==='Agents')workerIsolationData=await api('worker-isolation-evidence')
    if(view==='Overview'||view==='Pnl')pnlBoard=await api('pnl')
    if(view==='Outlets')letterPreviewData=await api('letter/preview')
    if(view==='Approvals')[approvalInbox,missionPlanData]=await Promise.all([api('approvals'),api('plan-status')])
    if(view==='Evidence')[artifactMirrorData,shadowDataGateData,sasMirrorConnectorData,planEvidenceData,unificationData]=await Promise.all([api('artifact-mirror'),api('sas-shadow-data-gate'),api('sas-mirror-connector'),api('plan-evidence'),api('unification')])
    if(view==='Unified'){
      ;[unifiedDashboardData,missionPlanData,planEvidenceData]=await Promise.all([api('unification-dashboard'),api('plan-status'),api('plan-evidence')])
      const geoIndex=unifiedDashboardData?.evidence?.geoEntityIndex
      const cachedGeoIndex=window.__wwvGeoEntityIndexCache
      if(geoIndex&&!geoIndex.entities&&cachedGeoIndex?.entities?.length&&Math.abs(Date.parse(cachedGeoIndex.generatedAtUtc)-Date.parse(geoIndex.generatedAtUtc))<10*60*1000){
       geoIndex.entities=cachedGeoIndex.entities
       geoIndex.indexGeneratedAtUtc=cachedGeoIndex.generatedAtUtc
      }
    }
    const fingerprintState=(view==='Atlas'||view==='Earth')?{desk:atlasFingerprint(next.desk),notes:next.notes,market:next.market}:next
    const fingerprint=stableJson({view,state:fingerprintState,costs:(view==='Atlas'||view==='Earth')?null:costs,brain:brain?{count:brain.count,head:brain.head}:null,strataJournal,mindstreamData,mindstreamIngestData,nebulaData,engineData,atlasAlertData:atlasAlertData?{count:atlasAlertData.count,labelStates:atlasAlertData.labelStates,precision:atlasAlertData.precision,alerts:atlasAlertData.alerts,skipDiagnostics:atlasAlertData.ingest?.ingest?.skipped}:null,pipeline,budgetGate,pnlBoard,trackRecord:trackRecordData?{generatedAt:trackRecordData.generatedAt,summary:trackRecordData.attribution?.summary}:null,expectancy:expectancyData?.verdicts,businessReview:businessReviewData?{month:businessReviewData.month,recommendations:businessReviewData.recommendations}:null,letterPreview:letterPreviewData?{week:letterPreviewData.week,generatedAt:letterPreviewData.generatedAt,sources:letterPreviewData.sources}:null,approvalInbox,shadowDataGate:shadowDataGateData?{state:shadowDataGateData.state,data:shadowDataGateData.data}:null,sasMirrorConnector:sasMirrorConnectorData?{state:sasMirrorConnectorData.state,lastSuccess:sasMirrorConnectorData.lastSuccess,lastError:sasMirrorConnectorData.lastError,totals:sasMirrorConnectorData.totals}:null,missionPlan:missionPlanData?{completed:missionPlanData.completed,total:missionPlanData.total,tasks:missionPlanData.tasks?.map(task=>[task.id,task.status])}:null,artifactMirror:artifactMirrorData?{artifactCount:artifactMirrorData.artifactCount,unresolvedDivergences:artifactMirrorData.unresolvedDivergences,highWater:artifactMirrorData.highWater,recentArtifacts:artifactMirrorData.recentArtifacts?.length,recentEvents:artifactMirrorData.recentEvents?.length}:null,planEvidence:planEvidenceData?{count:planEvidenceData.count,artifacts:planEvidenceData.artifacts?.map(artifact=>[artifact.id,artifact.file,artifact.status,artifact.generatedAt,artifact.passed,artifact.total,artifact.highlights])}:null,unification:unificationData?{inventoryState:unificationData.inventoryVerification?.migrationState,reconciliationPassed:unificationData.wwvReconciliation?.passed,reconciliationAt:unificationData.wwvReconciliation?.verifiedAt,errors:unificationData.wwvReconciliation?.errors,shadowRestorePassed:unificationData.shadowRestore?.passed,shadowRestoreAt:unificationData.shadowRestore?.verifiedAt,parallelSoakPassed:unificationData.parallelSoak?.passed,parallelSoakAt:unificationData.parallelSoak?.verifiedAt,watcherHealthPass:unificationData.watcherHealth?.pass,watcherHealthAt:unificationData.watcherHealth?.generatedAtUtc,cockpitVerificationPassed:unificationData.cockpitVerification?.passed,cockpitVerificationAt:unificationData.cockpitVerification?.verifiedAt}:null,unifiedDashboard:unifiedDashboardData?{generatedAt:unifiedDashboardData.generatedAt,manifest:unifiedDashboardData.evidence?.manifest?.generatedAtUtc,readiness:unifiedDashboardData.evidence?.armedTheoryReadiness?.generatedAtUtc,branchBatch:unifiedDashboardData.evidence?.branchEntryBatch?.generatedAtUtc,branchEntryLive:unifiedDashboardData.evidence?.branchEntryLive?.generatedAtUtc,openVerticalLiquidity:unifiedDashboardData.evidence?.openVerticalLiquidity?.generatedAtUtc,performanceReconcile:unifiedDashboardData.evidence?.performanceReconcile?.asOf,preopenEvidenceBrief:unifiedDashboardData.evidence?.preopenEvidenceBrief?.generatedAtUtc,lprReleaseDecision:unifiedDashboardData.evidence?.lprReleaseDecision?.generatedAtUtc,verticalLiquidity:unifiedDashboardData.evidence?.verticalLiquidityHistory?.generatedAtUtc,triggerMap:unifiedDashboardData.evidence?.triggerDistanceMap?.generatedAtUtc,quant:unifiedDashboardData.evidence?.quantEdgeStatus?.generatedAtUtc,localSync:unifiedDashboardData.localContinuity?.latestSync?.snapshot}:null})
    const changed=!renderFingerprint||fingerprint!==renderFingerprint
    renderFingerprint=fingerprint
    state=next
    const n=state.jobs.filter(active).length
    const fresh=state.pulse?.lastRun&&Date.now()-new Date(state.pulse.lastRun)<4e6
    $('#health').innerHTML=[['DESK','mint'],[`JOBS ${n}`,n?'mint':'dim'],[`PULSE ${state.pulse?.lastRun?(fresh?'ON':'STALE'):'OFF'}`,state.pulse?.lastRun?(fresh?'mint':'gold'):'dim'],[`MAIL ${state.mailbox?.length||0}`,state.mailbox?.length?'gold':'dim'],[`QUOTA ${state.quota?.unitsUsed??0}/${state.quota?.dailyUnitCap??40}`,state.quota?.alert?'gold':'dim']]
      .map(([t,c])=>`<span class="led ${c}">${t}</span>`).join('')
    if(force||changed) render()
    else if((view==='Atlas'||view==='Earth')&&geoUpdated){
      const canvas=$('#unified')
      if(canvas)unified(canvas)
      const earth=$('#earthglobe')
      if(earth)paintEarth(earth)
    }
  }catch(e){$('#health').textContent='Disconnected';error(e)}
}
async function action(path,data){
  try{await api(path,data);$('#modal').close();await load()}catch(e){error(e)}
}
function modal(html){
  document.body.append($('#error'))
  $('#error').hidden=true
  $('#detail').innerHTML=html
  $('#modal').showModal()
}
function mission(j){
  const list=[...(state.providers||[]).map(p=>p.id),'openai-api','anthropic-api','openrouter','gemini','openai-compatible']
  modal(`<h2>${j?'Run again':'New mission'}</h2><form id="mission">
    ${j?.outlet?`<input type="hidden" name="outlet" value="${esc(j.outlet)}"><p>Deliverable files to <b>vault/outlets/${esc(j.outlet)}.md</b> on completion.</p>`:''}
    <label>Research brief / ${state.market.symbol}<textarea required maxlength="600" name="brief">${esc(j?.brief||`Stress-test the ${state.market.symbol} trend rule against passive exposure. Identify one low-cost product experiment.`)}</textarea></label>
    ${Object.entries(state.roles).map(([role,text])=>`<label><input type="checkbox" name="team" value="${role}" ${(j?role===j.role:true)?'checked':''}> <b>${role}</b> &middot; ${text}</label>`).join('')}
    <div class="grid"><label>Provider<input list="providers" name="provider" required value="${esc(j?.provider||'omni')}"></label>
    <label>Model<input name="model" required value="${esc(j?.model||'auto')}"></label></div>
    <datalist id="providers">${list.map(p=>`<option>${p}</option>`).join('')}</datalist>
    <p>${(state.providers||[]).map(p=>`<b>${p.id}</b>: ${p.detail}`).join(' &middot; ')}. External JCode providers require local setup and receive the brief, selected notes and desk excerpts. Risk waits for the other roles.</p>
    <button class="primary">Launch team &rarr;</button></form>`)
  $('#mission [name=provider]').oninput=e=>{e.target.form.model.value={omni:'auto',devin:'swe-2-1',ollama:'qwen3.5:9b',rules:'none'}[e.target.value]||''}
  $('#mission').onsubmit=async e=>{
    e.preventDefault()
    const f=new FormData(e.target)
    e.submitter.disabled=true
    await action('run',{...Object.fromEntries(f),team:f.getAll('team')})
    e.submitter.disabled=false
  }
}
function outletMission(id){
 const o=state.revenue.outlets.find(x=>x.id===id)
 if(o)mission({brief:`Advance outlet "${o.name}" (${o.channel}, ${usd(o.price)}/mo, target MRR ${usd(o.targetMrr)}). Evidence: ${o.evidence}. Gate: ${o.gate}. Produce the next concrete artifact or validation step.`,role:o.owner,provider:'omni',model:'auto',outlet:o.id})
}
function jobDetail(j){
  modal(`<h2>${j.role} / ${j.symbol}</h2><small>${esc(j.provider)} &middot; ${esc(j.model)} &middot; ${j.status}</small>
    <h3>MISSION ${j.batch}</h3><p>${esc(j.brief)}</p><h3>WORKSPACE</h3><p>runtime/${j.id} &middot; ${new Date(j.created).toLocaleString()}${j.worker?` &middot; via ${esc(j.worker)}`:''}</p>
    ${j.grade?`<h3>GRADER</h3><p><b class="${j.grade.offTask?'negative':'mint'}">${j.grade.score}/10${j.grade.offTask?' · OFF-TASK':''}</b> ${esc((j.grade.reasons||[]).join('; '))}</p>`:''}
    <pre>${esc(j.output||'Processing. Reopen this report for the latest result.')}</pre>
    <button id="jobAction">${active(j)?'Cancel job':'Run again'}</button>`)
  $('#jobAction').onclick=()=>active(j)?action('cancel',{id:j.id}):mission(j)
}
function agentLattice(){
 const roles=Object.keys(state.roles||{})
 const cx=100,cy=31,rx=86,ry=23
 const nodes=roles.map((role,index)=>{
  const angle=(-90+index*360/Math.max(roles.length,1))*Math.PI/180
  const x=cx+rx*Math.cos(angle),y=cy+ry*Math.sin(angle)
  const job=state.jobs.find(item=>item.role===role)
  const status=job?.status||'idle'
  return {role,x:x.toFixed(2),y:y.toFixed(2),status,job}
 })
 const links=nodes.map(node=>`<line class="latticelink ${node.status}" x1="${cx}" y1="${cy}" x2="${node.x}" y2="${node.y}"/>`).join('')
 const points=nodes.map(node=>{
  const label=node.job?`${node.status}${node.job.grade?` · G${node.job.grade.score}`:''}`:node.status
  const title=node.job?`${node.role} ${node.job.status} · ${node.job.provider}${node.job.worker?`/${node.job.worker}`:''} · ${node.job.brief}`:`${node.role} idle · awaiting a graded mission brief`
  return `<g class="latticenode ${node.status}${node.job?' clickable':''}" ${node.job?`data-job="${esc(node.job.id)}" tabindex="0" role="button"`:''}><title>${esc(title)}</title><circle cx="${node.x}" cy="${node.y}" r="4.1"/><circle class="nodehalo" cx="${node.x}" cy="${node.y}" r="6.4"/><text x="${node.x}" y="${Number(node.y)+8.3}">${esc(node.role)}</text><text class="nodestatus" x="${node.x}" y="${Number(node.y)+11.8}">${esc(label)}</text></g>`
 }).join('')
 return `<div class="latticepanel"><div class="row"><h3>Mission control lattice</h3><small>omni router · isolated workspaces · grader → risk → output</small></div><svg class="agentlattice" viewBox="0 0 200 66" role="img" aria-label="Agent fleet mission control lattice"><defs><radialGradient id="coreglow"><stop offset="0" stop-color="#56f4b7" stop-opacity=".42"/><stop offset=".55" stop-color="#56c9ff" stop-opacity=".12"/><stop offset="1" stop-color="#071018" stop-opacity="0"/></radialGradient></defs><circle class="coreaura" cx="${cx}" cy="${cy}" r="24"/><circle class="coreorbit" cx="${cx}" cy="${cy}" r="14"/>${links}<g class="latticecore"><circle cx="${cx}" cy="${cy}" r="8.2"/><text x="${cx}" y="${cy-1}">OMNI</text><text class="nodestatus" x="${cx}" y="${cy+3.8}">ROUTER</text></g>${points}</svg></div>`
}
function workerIsolationStrip(report){
 if(!report)return ''
 const available=report.evidenceState==='available'
 const pass=available&&report.pass
 const generated=available&&report.generatedAt?new Date(report.generatedAt).toLocaleString():'not generated'
 const scope=report.scope||{}
 const facts=available?[
  `${report.passed??0}/${report.total??0} checks passed`,
  scope.realServerProcess?'real server process':'no server proof',
  scope.realWorkerChildProcesses?'real worker children':'no child proof',
  scope.inheritedProcessEnv===false?'clean env':'env inheritance unknown',
  scope.realSecretsUsed===false?'no real secrets':'real secrets used',
  `${report.teardownAuditRecords?.length||0} teardown audits`
 ]:[report.evidenceState==='unreadable'?'evidence file unreadable':'evidence has not been generated in this runtime']
 return `<section class="workerisolation ${pass?'pass':available?'attention':'missing'}"><div><small>M7.4 WORKER ISOLATION · VERIFIED EVIDENCE</small><b>${available?(pass?'isolation proof passing':'isolation proof failing'):'no local evidence artifact'}</b><span>generated ${esc(generated)} · read-only display; rerun verifier to refresh</span></div><div class="workerfacts">${facts.map(fact=>`<span>${esc(fact)}</span>`).join('')}</div></section>`
}

function jobs(){
  const list=view==='Overview'?state.jobs.slice(0,5):state.jobs
  const rows=list.map(j=>`<button class="job" data-job="${j.id}"><b>${j.role}${j.outlet?` <span class="tag layer on">${esc(j.outlet)}</span>`:''}</b><small>${esc(j.provider==='rules'?'Rules engine':j.worker?`${j.provider} → ${j.worker}`:j.model)}</small><em>${esc(j.brief)}</em><span class="status ${j.status}">${j.status}</span><small>${time(j.created)}${j.grade?` · G${j.grade.score}`:''}</small></button>`).join('')
  const roles=Object.keys(state.roles||{})
  const standby=[0,1,2].map(index=>`<div class="agentslot dormant"><small>SLOT 0${index+1} · STANDBY</small><b>${esc(roles[index]||'Worker')}</b><em>awaiting a graded mission brief</em><div class="slotchain"><span>BRIEF</span><span>GRADE</span><span>RISK</span><span>OUTPUT</span></div><small>${index===0?'provider chain ready':index===1?'quota gate armed':'workspace isolated'}</small></div>`).join('')
  const empty=`<div class="fleetempty"><div class="fleetring"><i></i><i></i><i></i><b>0</b></div><div><h3>Fleet command dormant</h3><p>No workers are running; this is truthful idle state, not missing telemetry. Launching a mission provisions isolated workspaces, grades output and routes risk review before any protected action.</p><button class="primary" data-new-mission>Provision first worker</button></div></div><div class="slots">${standby}</div>${agentLattice()}`
  const populatedLattice=view==='Agents'&&rows?agentLattice():''
  return `<article class="stack"><div class="row"><h2>Agent activity</h2>${view==='Overview'?'<button class="link" data-view="Agents">All runs &rarr;</button>':`<small>${list.length} runs / 3 slots</small>`}</div>${view==='Agents'?workerIsolationStrip(workerIsolationData):''}${populatedLattice}<div class="jobs ${rows?'':'fleetgrid'}">
    ${rows||empty}</div></article>`
}
let replayKey, cursor, playing=false
const canvasAnimations=new Map()
function scheduleCanvasFrame(canvas,paint){
 if(canvasAnimations.has(canvas))return
 const id=requestAnimationFrame(now=>{
  canvasAnimations.delete(canvas)
  if(canvas.isConnected)paint(now)
 })
 canvasAnimations.set(canvas,id)
}
function cancelCanvasFrame(canvas){
 const id=canvasAnimations.get(canvas)
 if(id!==undefined){cancelAnimationFrame(id);canvasAnimations.delete(canvas)}
}
function cancelCanvasAnimations(){
 for(const id of canvasAnimations.values())cancelAnimationFrame(id)
 canvasAnimations.clear()
}
function flow(){
  const m=state.market,key=`${m.symbol}-${m.window}-${m.updated}`
  if(key!==replayKey){cursor=m.points.length-1;playing=false;replayKey=key}
  const stations=Object.keys(state.roles).map((role,i)=>{
    const j=state.jobs.find(j=>j.role===role&&j.symbol===m.symbol)
    return `<button class="station" ${j?`data-job="${j.id}"`:'data-view="Agents"'}><small>0${i+1}</small> ${role} <span class="status ${j?.status||''}">${j?.status||'idle'}</span></button>`
  }).join('')
  return `<article class="flow">
    <div class="row flowbar"><h2><span class="mint">&#9678;</span> &nbsp;Legacy signal flow <small>/ ${m.symbol} &middot; MA ${m.window} donor baseline</small></h2>
    <div class="tools"><span class="tag">DONOR BASELINE · HISTORICAL REPLAY</span><button id="play"></button></div></div>
    <div class="console">
      <div class="result"><small>NET P&amp;L &nbsp;/&nbsp; $10K BASE</small><div id="pnl"></div><div id="stats"></div>
      <small>MONTHLY P&amp;L</small><div id="months"></div></div>
      <div class="orbit"><canvas id="radar" aria-label="Daily returns and routes to the five most recent simulated fills"></canvas><div id="tape"></div></div>
    </div>
    <div class="timeline"><small>${m.points[0].date}</small><input id="seek" type="range" min="0" max="${m.points.length-1}" value="${cursor}" aria-label="Replay date"><output id="asof"></output></div>
    <div class="stations">${stations}</div>
  </article>`
}
function playFlow(){
  const {points,trades,symbol}=state.market
  const canvas=$('#radar'),{ctx:c,w,h}=surface(canvas)
  const cx=(w-$('#tape').offsetWidth)*.47,cy=h/2,r=Math.min(cx*.77,h*.384)
  const pos=new Map(points.map((p,i)=>[p.date,i]))
  const green='#53fac0',red='#ff607e',blue='#56c9ff'
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const signed=n=>(n>=0?'+':'')+usd(n)
  let recent,idx=-1,tick=0,last=0
  function sync(){
    idx=cursor
    const p=points[idx],delta=p.equity-10000
    const fills=trades.filter(t=>t.date<=p.date)
    recent=fills.slice(-5).reverse()
    const closed=fills.filter(t=>t.side==='Sell')
    const wins=closed.filter((t,i)=>t.close*.9995*.9995>fills[i*2].close).length
    $('#pnl').textContent=signed(delta)
    $('#pnl').className=delta<0?'negative':'mint'
    $('#stats').innerHTML=`<div><small>FILLS</small>${fills.length}</div><div class="mint"><small>WINS</small>${wins}</div><div class="negative"><small>LOSSES</small>${closed.length-wins}</div><div class="gold"><small>WIN %</small>${closed.length?Math.round(100*wins/closed.length):'--'}</div>`
    const monthly={}
    points.slice(0,idx+1).forEach((q,i)=>{
      const month=q.date.slice(0,7)
      monthly[month]=(monthly[month]||0)+q.equity-(points[i-1]?.equity??10000)
    })
    const peak=Math.max(1,...Object.values(monthly).map(Math.abs))
    $('#months').innerHTML=Object.entries(monthly).map(([month,v])=>`<div title="${month}: ${signed(v)}"><meter min="0" max="${peak}" value="${Math.abs(v)}" class="${v<0?'down':'up'}"></meter><small>${'JFMAMJJASOND'[+month.slice(-2)-1]}</small></div>`).join('')
    $('#tape').innerHTML=recent.map(t=>`<div class="${t.side==='Buy'?'mint':'negative'}"><b>${t.side.toUpperCase()}</b><small>${t.date.slice(5)}</small>${usd(t.close)}</div>`).join('')||'<small>No fills yet</small>'
    $('#seek').value=idx
    $('#asof').textContent=p.date
    $('#play').textContent=playing?'Ⅱ Pause':'▶ Replay'
  }
  function dot(x,y,size,color){
    c.fillStyle=color;c.beginPath();c.arc(x,y,size,0,Math.PI*2);c.fill()
  }
  function paint(now){
    if(playing&&now-tick>135){
      cursor=Math.min(cursor+1,points.length-1)
      if(cursor===points.length-1)playing=false
      tick=now
    }
    if(idx!==cursor)sync()
    if(now-last>40||!last){
      last=now
      const phase=reduced?0:now/1000
      c.clearRect(0,0,w,h)
      c.lineWidth=1
      for(const f of [.36,.57,.8,1,1.1]){
        c.beginPath();c.arc(cx,cy,r*f,0,Math.PI*2)
        c.setLineDash(f===1?[]:[2,5]);c.strokeStyle='#47738765';c.stroke()
      }
      c.setLineDash([])
      const angle=i=>i/points.length*Math.PI*2-Math.PI/2
      for(let i=0;i<points.length;i++){
        const a=angle(i),p=points[i],move=p.close/(points[i-1]?.close||p.close)-1
        const color=i>idx?'#334050':move>=0?green:red
        const x=Math.cos(a),y=Math.sin(a),distance=r*(.81+Math.min(.36,Math.abs(move)*12))
        c.strokeStyle=color+'88';c.beginPath();c.moveTo(cx+x*r*.8,cy+y*r*.8);c.lineTo(cx+x*distance,cy+y*distance);c.stroke()
        dot(cx+x*distance,cy+y*distance,i===idx?3:1,color)
        if(i<=idx){
          const radius=r*(.41+.31*Math.abs(Math.sin(i*13.44)))
          dot(cx+x*radius,cy+y*radius,1,color+'90')
        }
      }
      const end=w-$('#tape').offsetWidth
      const names=Object.keys(state.roles)
      const shortRole={Research:'RESEARCH',Strategy:'STRATEGY',Editorial:'EDITORIAL',Product:'PRODUCT',Builder:'BUILDER',Distribution:'DISTRIB',Ops:'OPS',Ledger:'LEDGER',Risk:'RISK'}
      names.forEach((role,i)=>{
        const a=i/names.length*Math.PI*2-Math.PI/2+(reduced?0:now/60000)
        const orbit=r*(i%2?1.16:1.38)
        const x=cx+Math.cos(a)*orbit,y=cy+Math.sin(a)*orbit
        const j=state.jobs.find(j=>j.role===role)
        const color={complete:green,running:blue,queued:blue,failed:red,waiting:'#efb376'}[j?.status]||'#3a4a52'
        c.strokeStyle=color+'55';c.beginPath();c.moveTo(cx+Math.cos(a)*r*1.02,cy+Math.sin(a)*r*1.02);c.lineTo(x,y);c.stroke()
        c.fillStyle=c.shadowColor=color;c.shadowBlur=j&&j.status!=='complete'?12:6
        c.beginPath();c.arc(x,y,j?3.4:2.2,0,Math.PI*2);c.fill();c.shadowBlur=0
        const lx=Math.max(34,Math.min(end-34,cx+Math.cos(a)*(orbit+18)))
        const ly=Math.max(16,Math.min(h-10,cy+Math.sin(a)*(orbit+18)))
        c.fillStyle=j?'#dcebe8':'#657780';c.font='bold 8px Consolas,monospace'
        c.textAlign=Math.cos(a)>.25?'left':Math.cos(a)<-.25?'right':'center'
        c.fillText(shortRole[role]||role.toUpperCase(),lx,ly)
        c.textAlign='left'
      })
      recent.forEach((t,i)=>{
        const a=angle(pos.get(t.date)),x=cx+Math.cos(a)*r*.8,y=cy+Math.sin(a)*r*.8
        const ty=$('#tape').children[i].offsetTop+$('#tape').children[i].offsetHeight/2
        const color=t.side==='Buy'?green:red
        const bx=cx+r*1.4
        c.beginPath();c.moveTo(cx,cy);c.quadraticCurveTo(cx+r*.45,cy,x,y)
        c.bezierCurveTo(bx,y,bx,ty,end,ty)
        c.strokeStyle=color+'a0';c.stroke()
        c.shadowColor=color;c.shadowBlur=9;dot(x,y,3,color)
        const u=(phase*.38+i*.23)%1,v=1-u
        dot(v**3*x+3*v*u*bx+u**3*end,v*v*(1+2*u)*y+u*u*(1+2*v)*ty,2.5,'#ffffff')
        c.shadowBlur=0
      })
      const core=Math.max(20,r*.29)
      dot(cx,cy,core+3,blue+'22');dot(cx,cy,core,green);dot(cx,cy,core-1.3,'#0a2429')
      c.textAlign='center';c.fillStyle=green;c.font='bold 14px Consolas,monospace';c.fillText(symbol,cx,cy+5)
    }
    if(!reduced||playing)scheduleCanvasFrame(canvas,paint)
  }
  function update(){
    cancelCanvasFrame(canvas);last=0;tick=window.performance.now();sync();paint(tick)
  }
  $('#seek').oninput=e=>{playing=false;cursor=+e.target.value;update()}
  $('#play').onclick=()=>{playing=!playing;if(cursor===points.length-1)cursor=0;update()}
  update()
}
function performance(){
  const m=state.market,p=m.points.at(-1),r=p.equity/10000-1
  const select=(key,options,suffix='')=>`<select aria-label="${key}" id="${key}">${options.map(x=>`<option value="${x}" ${x===m[key]?'selected':''}>${x}${suffix}</option>`).join('')}</select>`
  return `<article><div class="row"><span class="tag">BACKTEST / USD</span><div class="tools">${select('symbol',state.symbols)}${select('window',[10,20,50],'D MA')}<button id="refresh" title="Refresh Yahoo Finance history" aria-label="Refresh prices">&#8635;</button></div></div>
    <div class="value">${usd(p.equity)}<span class="${r<0?'negative':'mint'}">${r>0?'+':''}${pct(r)}</span></div>
    <div class="key"><span class="mint">Trend rule</span><span class="gold">Buy &amp; hold ${pct(p.benchmark/10000-1)}</span></div>
    <canvas id="chart" aria-label="Equity versus buy and hold"></canvas>
    <div class="metrics">${Object.entries({'Max drawdown':pct(m.drawdown),'Fills':m.trades.length,'Costs':usd(m.fees),'Last close':p.date}).map(([k,v])=>`<small>${k}<b>${v}</b></small>`).join('')}</div></article>`
}
function loopConstellation(steps){
 const cx=220,cy=57,pts=steps.slice(0,5).map((step,index)=>{const a=(-90+index*72)*Math.PI/180;return {step,index,x:cx+150*Math.cos(a),y:cy+34*Math.sin(a)}})
 const shell=[24,57,90].map(y=>`<line class="loopscan" x1="10" y1="${y}" x2="430" y2="${y}"/>`).join('')+`<rect class="loopaura" x="8" y="8" width="424" height="98" rx="20"/><ellipse class="looporbit outer" cx="${cx}" cy="${cy}" rx="190" ry="41"/><ellipse class="looporbit mid" cx="${cx}" cy="${cy}" rx="120" ry="27"/><ellipse class="looporbit inner" cx="${cx}" cy="${cy}" rx="55" ry="14"/>`
 const chain=pts.map((p,i)=>{const q=pts[(i+1)%pts.length];return `<path class="looplink" d="M${p.x.toFixed(1)} ${p.y.toFixed(1)} Q${cx} ${cy+(i%2?28:-28)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}"><title>operating sequence grouping · no autonomous authority</title></path>`}).join('')
 const nodes=pts.map(p=>{const [num,verb,title,metric,detail,target,tone]=p.step;return `<g class="loopnode ${esc(tone)}" data-view="${esc(target)}" tabindex="0" role="button" aria-label="Open ${esc(target)} cockpit for ${esc(verb)} evidence"><title>${esc(num)} ${esc(verb)} · exact ${esc(metric)} · ${esc(detail)}</title><circle class="loopnodehalo" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="11.5"/><circle class="loopnodecore" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="7"/><text class="loopnum" x="${p.x.toFixed(1)}" y="${(p.y+1).toFixed(1)}">${esc(num)}</text><text class="loopverb" x="${p.x.toFixed(1)}" y="${(p.y-14).toFixed(1)}">${esc(verb)}</text><text class="loopmetric" x="${p.x.toFixed(1)}" y="${(p.y+16).toFixed(1)}">${esc(metric)}</text></g>`}).join('')
 return `<div class="loopconstellation"><div class="row"><h3>Evidence operating constellation</h3><small>EXACT METRICS · CLICK NODE FOR COCKPIT EVIDENCE</small></div><div class="loopfieldwrap"><svg class="loopfield" viewBox="0 0 440 114" role="group" aria-label="Dense operating evidence constellation">${shell}${chain}${pts.map(p=>`<path class="loopspoke ${esc(p.step[7])}" d="M${cx} ${cy} L${p.x.toFixed(1)} ${p.y.toFixed(1)}"/>`).join('')}<g class="loophub"><circle class="hubhalo" cx="${cx}" cy="${cy}" r="14"/><circle class="hubring" cx="${cx}" cy="${cy}" r="9"/><text x="${cx}" y="56">TRUTH</text><text class="hubsub" x="${cx}" y="61">FIRST</text></g>${nodes}</svg></div><small>Nodes restate exact metrics from the operating cards. Links show sequence/grouping only; sparse or zero values are truthful idle telemetry, not hidden activity or authority.</small></div>`
}
function missionGateStrip(plan){
 if(!plan)return ''
 const tasks=plan.tasks||[]
 const count=status=>tasks.filter(task=>task.status===status).length
 const completed=plan.completed??count('completed')
 const total=plan.total||tasks.length||0
 const active=count('in_progress')
 const blocked=count('blocked')
 const human=count('human_required')
 const next=tasks.filter(task=>task.status!=='completed').sort((a,b)=>(a.pri||'P9').localeCompare(b.pri||'P9')||String(a.id).localeCompare(String(b.id))).slice(0,3)
 return `<section class="missiongate"><div class="missiongatehead"><div><small>MASTER-PLAN GATES</small><b>${completed}/${total} complete</b></div><div class="missionmeter" aria-label="${completed} of ${total} master-plan gates complete"><i style="width:${total?Math.round(completed/total*100):0}%"></i></div><a href="#engines">MISSION CONTROL</a></div><div class="missiongatestats"><span>${active} active</span><span>${blocked} blocked</span><span class="${human?'gold':''}">${human} human gates</span><span>blocked means dependency/evidence, not failure</span></div><div class="nextgates">${next.map(task=>`<button class="nextgate ${esc(task.status)}" data-plan-task="${esc(task.id)}"><small>${esc(task.id)} · ${esc(task.pri)} · ${esc(task.status)}</small><b>${esc(task.title)}</b></button>`).join('')}</div></section>`
}

function operatingLoop(){
  const graded=state.jobs.filter(j=>j.grade)
  const meanGrade=graded.length?(graded.reduce((sum,j)=>sum+j.grade.score,0)/graded.length).toFixed(1):'--'
  const total=mode=>pnlBoard?.totals?.find(row=>row.mode===mode&&row.currency==='USD')||{}
  const trackSummary=trackRecordData?.attribution?.summary
  const liveNet=trackSummary?trackSummary.netPnlUsd??0:total('live').net??0
  const liveDetail=trackSummary?`${trackSummary.unverifiedCount??0} unverified trips · mean ${trackSummary.meanR??'—'}R`:`${usd(total('paper').net??0)} paper`
  const pulseFresh=state.pulse?.lastRun&&Date.now()-new Date(state.pulse.lastRun)<4e6
  const signalCount=(mindstreamData?.events||[]).length
  const lanesFlowing=mindstreamIngestData?.sourcesFlowing??0
  const laneTotal=(mindstreamIngestData?.sources||[]).length
  const signalDetail=`bounded · ${lanesFlowing}/${laneTotal||'—'} lanes${state.pulse?.lastRun?' · pulse active':' · pulse idle'}`
  const steps=[
    ['01','SENSE','Signals enter',`${signalCount} signals`,signalDetail,'Mindstream',lanesFlowing>=4?'mint':lanesFlowing?'gold':'dim'],
    ['02','REMEMBER','Evidence is sealed',`${brainInfo?.count??state.notes.length} sealed`,`${graph.nodes.length} graph nodes`,'Brain','mint'],
    ['03','DECIDE','Graded agents act',`${state.jobs.filter(active).length} active`,`mean grade ${meanGrade}/10`,'Agents',state.jobs.some(active)?'mint':'dim'],
    ['04','PROVE','Ledger separates truth',`${usd(liveNet)} live`,liveDetail,'Pnl',liveNet<0?'negative':trackSummary?.unverifiedCount?'gold':'mint'],
    ['05','ALLOCATE','Agent time follows gates',`${state.quota?.unitsUsed??0}/${state.quota?.dailyUnitCap??40} units`,'approval-gated scale','Engines',state.quota?.alert?'gold':'mint']
  ]
  return `<article class="systemloop"><div class="row loophead"><div><h2>Operating loop</h2><small>MEMORY BEFORE AUTOMATION · EVIDENCE BEFORE DISTRIBUTION · SAFETY BEFORE SCALE</small></div><span class="tag">END-TO-END PURPOSE</span></div>${sasTruthStrip(artifactMirrorData,sasMirrorConnectorData)}${missionGateStrip(missionPlanData)}${loopConstellation(steps)}<div class="loopgrid">
    ${steps.map(([num,verb,title,metric,detail,target,tone])=>`<button class="loopstep" data-view="${target}" data-focus-key="loop-${num}"><small>${num} · ${verb}</small><b>${title}</b><strong class="${esc(tone)}">${esc(metric)}</strong><em>${esc(detail)}</em></button>`).join('')}
  </div></article>`
}
function costLedger(){
  const items=costs?.monthlyCosts||[]
  return `<article><div class="row"><h2>Cost ledger</h2><small>MONTHLY / CENTER</small></div>
    <div class="scroll">${items.map(item=>`<div class="line row"><b>${item.month}</b> ${esc(item.centerId)} <small>${esc(item.provider)} · ${esc(item.costType)} · ${item.mode}</small> <span class="negative">${usd(item.amount)}</span></div>`).join('')||'<small>No imported costs. Use tools/import-cost-ledger.mjs; unattributed costs default to OPS.</small>'}</div></article>`
}
function network(){
  return `<article><div class="row"><h2>Knowledge graph</h2><small>GRAPHIFY</small></div><canvas id="network" aria-label="Broker code relationships"></canvas>
    <div class="key"><span class="mint">${graph.nodes.length} nodes</span><span class="gold">${graph.links.length} edges</span>${state.notes.length} notes</div>
    <small id="node">Geo Intelligence / broker code &middot; Select a node to inspect.</small></article>`
}
function steer(){
  const box=state.mailbox||[]
  return `<article><div class="row"><h2>Steer the operator</h2><small>MAILBOX ${box.length?`/ ${box.length} PENDING`:''}</small></div>
    <form id="steer" class="row"><input name="text" required maxlength="2000" placeholder="Directive for the agent — checked before every phase" aria-label="Steering directive"><button class="primary">File</button></form>
    <div class="scroll">${box.map(m=>`<div class="line"><small>${m.priority?'<b class="gold">HIGH</b> ':''}${time(m.time)}</small> ${esc(m.preview)}</div>`).join('')||'<small>Inbox empty. File here, drop a .md in mailbox/inbox/, or use the configured Slack steer mention.</small>'}</div></article>`
}
function workspaceNote(entry){
 if(!entry)return '<div class="noteempty"><b>AWAITING FIRST SEALED ENTRY</b><span>The hash chain is empty in this workspace snapshot; no synthetic memory is shown.</span><div><i>CAPTURE</i><i>SEAL</i><i>RECALL</i><i>CITE</i></div></div>'
 const body=esc(entry.body||entry.excerpt)
 const highlighted=workspaceTerms.reduce((text,term)=>text.replace(new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`,'gi'),match=>`<mark>${match}</mark>`),body)
 return `<div class="row"><small>ENTRY ${esc(entry.shortId)} / ${esc(entry.region)} / ${esc(entry.provenance)}</small><span class="tag">${new Date(entry.at).toLocaleDateString()}</span></div>
 <div class="page workspacetext"><p>${highlighted}</p></div><small>full entry ${esc(entry.id)}</small>`
}
const workspacePrompts=['What did the evidence engine reject most recently?','Summarize the newest geo-intelligence evidence.','What blocks the next master-plan gate?','What volatility signal is SPY showing?']
function memoryContinuum(active){
 const items=[
  ['Brain','brain','SEALED BRAIN','canonical hash-chain memory'],
  ['Workspace','workspace','WORKSPACE','inspect · ask · cite'],
  ['Memory','memory','VAULT','source notes + files'],
  ['Mind','mind','LEGACY MIND','donor graph + recall']
 ]
 return `<nav class="memorycontinuum" aria-label="Memory continuum"><small>ONE MEMORY, FOUR LENSES</small>${items.map(([name,hash,label,detail])=>`<a class="${name===active?'active':''}" href="#${hash}"><b>${label}</b><span>${detail}</span></a>`).join('')}</nav>`
}

function workspaceChatText(message){
 const numbers=new Map((message.citations||[]).map((id,index)=>[id,index+1]))
 return esc(message.text)
  .replace(/\n\nCitations: entry:[\s\S]*$/,'')
  .replace(/\[entry:([0-9a-f]{64})\]/g,(match,id)=>numbers.has(id)?`[${numbers.get(id)}]`:match)
}
function workspaceView(){
 const entries=brain?.entries||[]
 const selectedEntry=selectedBrainId?entries.find(entry=>entry.id===selectedBrainId):entries.at(-1)
 const messages=workspaceChat.map(message=>`<div class="chatmsg ${message.role}"><small>${message.role==='user'?'OPERATOR':'BLISS'} · ${new Date(message.at).toLocaleTimeString()}</small><p>${workspaceChatText(message)}</p>${message.citations?.length?`<div class="citations">${message.citations.map((id,index)=>`<button class="citation" data-cite="${esc(id)}">[${index+1}] ${esc(id.slice(0,10))}</button>`).join('')}</div>`:''}</div>`).join('')
 const emptyChat=`<div class="chatzero"><div class="chatcore"><i></i><i></i><b>SEALED<br>MIND<br>ONLINE</b></div><p>Ask across the hash-chained corpus. Answers pack ranked evidence under a token budget and cite sealed entries — no ungrounded memory.</p><div class="chatprompts">${workspacePrompts.map((prompt,index)=>`<button type="button" data-workspace-prompt="${index}">${esc(prompt)}</button>`).join('')}</div></div>`
 return `<article class="workspaceview"><div class="row"><h2>Obsidian workspace</h2><small>BRAIN + NOTE + CORPUS-GROUNDED CHAT</small></div>
 <div class="workgrid"><section class="workbrain"><h3>Living corpus</h3><canvas id="workspacebrain"></canvas><small>${entries.length?`latest ${Math.min(180,entries.length).toLocaleString()} of ${entries.length.toLocaleString()} entries`:'awaiting first sealed entry'} · pan/zoom · click a neuron</small></section>
 <section class="worknote"><h3>Sealed note</h3><div id="workspacenote">${workspaceNote(selectedEntry)}</div></section>
 <section class="workchat"><h3>Agent chat</h3><div id="chatlog" class="chatlog">${messages||emptyChat}</div><form id="workspaceask"><input name="query" required maxlength="600" placeholder="Ask the corpus…"><button class="primary">Ask</button></form></section></div></article>`
}function strataView(){
 const report=strataJournal||{trips:[],summary:{},coach:{}}
 const cards=report.trips.map((trip,index)=>`<button class="tradecard grade${trip.grade}" data-theory="${esc(trip.theoryId)}" data-focus-key="trade-${index}-${esc(trip.theoryId)}"><span class="grade">${trip.grade}</span><b>${esc(trip.underlying)} / ${esc(trip.strategy.replaceAll('_',' '))}</b><small>${esc(trip.theoryId)} · ${esc(trip.mode)} · ${esc(trip.outcome)} · ${trip.brokerVerified===false?'UNVERIFIED INTENT':'BROKER FILL'}</small><em>${trip.r}R · ${usd(trip.netPnlUsd)}</em><span class="tag">THEORY NOTE</span></button>`).join('')
 const openRows=(report.openBook||[]).map(position=>`<div class="openbookrow"><b>${esc(position.label)}</b><span>${position.units} units · cost ${usd(position.cost)} · value ${usd(position.value)}</span><em class="${position.pnlPct>=0?'up':'down'}">${position.pnlPct>=0?'+':''}${Math.round(position.pnlPct*10)/10}% unrealized</em>${position.captureAt!=null?`<small style="display:block;font-size:9px;color:#7d97a8;margin-top:2px">capture at ${usd(position.captureAt)} · stop at ${usd(position.stopAt)} · ${position.dte??'?'} DTE (floor ${position.minDte??'?'}) · ${esc(position.theoryId||'')}</small>`:''}</div>`).join('')
 const risk=report.unifiedRisk
 const riskLine=risk?`<div style="padding:4px 0 8px;font-size:10px;color:#9fb7c9;letter-spacing:.04em">UNIFIED OPEN RISK · cost ${usd(risk.totalCost)} · value ${usd(risk.totalValue)}${risk.captureUpside!=null?` · capture upside +${usd(risk.captureUpside)}`:''}${risk.worstCaseStops!=null?` · worst-case-all-stops ${usd(risk.worstCaseStops)}`:''}</div>`:''
 const lanes=report.researchLanes?.rows?.length?`<h3>Research lanes</h3><div style="font-size:9px;color:#7d97a8;line-height:1.5">${report.researchLanes.rows.map(row=>`<div>· ${esc(row.summary)}</div>`).join('')}</div><small style="color:#5a7688">${esc(report.researchLanes.meaning)}</small>`:''
 const directPerf=report.directBrokerPerformance
 const directTruth=directPerf?` · DIRECT BROKER FIFO ${directPerf.roundTripCount??'—'} TRIPS · NET $${Number(directPerf.roundTripNetPnl||0).toFixed(2)} · CASHFLOW $${Number(directPerf.netOptionCashFlow||0).toFixed(2)} · AUTHORITATIVE`:''
 const geo=report.geoEvidence
 const geoStrip=geo?.themes?Object.entries(geo.themes).map(([name,t])=>{
  const top=t.top?.[0]
  const rel=Object.entries(geo.positionRelevance||{}).filter(([sym,list])=>list.includes(name)&&(report.openBook||[]).some(p=>String(p.label||'').toUpperCase().includes(sym))).map(([sym])=>sym)
  const tip=(t.top||[]).map(e=>`${e.label||''} sev ${e.severity??'—'} ${e.at?.slice(0,16)||''}`).join('\n')
  return `<span title="${esc(tip)}" style="display:inline-flex;gap:6px;align-items:center;padding:3px 10px;margin-right:8px;border:1px solid #1e3a4d;border-radius:999px;background:#0a1622ee;font-size:10px;letter-spacing:.06em"><b style="color:#56c9ff">${name.toUpperCase()}</b><span style="color:#9fb7c9">${t.count} entities · sev ${(t.maxSeverity??0).toFixed(2)} · ${t.ageMinutes!=null?t.ageMinutes+'m old':'stale'}</span>${rel.length?`<em style="color:#56f4b7;font-style:normal">${rel.join(' · ')} LIVE</em>`:''}</span>`
 }).join(''):''
 const x402=report.x402Lane
 const x402Strip=x402?.endpoints?`<div style="padding:2px 0 8px;display:flex;flex-wrap:wrap;align-items:center"><span style="font-size:9px;color:#5a7688;letter-spacing:.14em;padding:4px 10px 0 0">X402 REVENUE LANE · MACHINE-PAID PUBLIC DATA</span><span style="display:inline-flex;gap:6px;align-items:center;padding:3px 10px;margin-right:8px;border:1px solid #1e3a4d;border-radius:999px;background:#0a1622ee;font-size:10px"><b style="color:#56f4b7">${x402.healthyCount}/${x402.endpointCount} LIVE</b><span style="color:#9fb7c9">402 rails probed strict-ok</span></span>${x402.endpoints.map(e=>`<span title="${esc(Object.entries(e.registrations).map(([c,s])=>c+': '+s).join('\n')||'unregistered')}" style="display:inline-flex;gap:5px;padding:2px 8px;margin-right:6px;border:1px solid #14293a;border-radius:999px;font-size:9px;color:${e.ok?'#9fb7c9':'#e26d6d'}">${esc(e.service)} · $${e.priceUsd!=null?e.priceUsd.toFixed(3):'?'}${Object.keys(e.registrations).length?' · reg':''}</span>`).join('')}<span style="font-size:9px;color:${x402.paymentMade?'#56f4b7':'#c9a44d'};letter-spacing:.08em;padding-left:4px">${x402.paymentMade?'FIRST PAYMENT PROVEN':'AWAITING FIRST PAYMENT — distribution metadata only, not revenue'}</span></div>`:''
 return `<article class="strataview"><div class="row"><h2>Strata journal</h2><small>ORBITAL TRADE MEMORY · ${report.summary?.brokerVerifiedCount||0} BROKER-VERIFIED · ${report.summary?.unverifiedCount||0} UNVERIFIED RECONSTRUCTIONS${directTruth}${report.liveDeskEvidence?` · LIVE DESK EVIDENCE ${report.liveDeskEvidence.generatedAt?.slice(0,16).replace('T',' ')}Z · ${report.liveDeskEvidence.freshnessSeconds!==null&&report.liveDeskEvidence.freshnessSeconds!==undefined?Math.round(report.liveDeskEvidence.freshnessSeconds/60)+'m old':'age unknown'} · sha ${report.liveDeskEvidence.contentSha256} · positions ${esc(report.liveDeskEvidence.positionsProvenance?.state||'unknown')} · reconciliation ${esc(report.liveDeskEvidence.reconciliationProvenance?.state||'unknown')}`:''}</small></div>
 ${geoStrip?`<div style="padding:2px 0 8px;display:flex;flex-wrap:wrap"><span style="font-size:9px;color:#5a7688;letter-spacing:.14em;padding:4px 10px 0 0">GEO EVIDENCE · READ-ONLY PUBLIC FEEDS</span>${geoStrip}</div>`:''}
 ${x402Strip}
 <div class="stratagrid"><section class="orbitpanel"><canvas id="strataorbit"></canvas><div class="orbitkey"><span><i class="win"></i>WIN</span><span><i class="loss"></i>LOSS</span><span><i class="open"></i>OPEN BOOK</span><span>A inner / B mid / C outer</span></div></section>
 <aside class="coachpanel" data-preserve-scroll="strata-coach"><h3>Coach panel</h3><b>${esc(report.coach?.setup||'no setup')}</b><p>${esc(report.coach?.proposal||'Coach evidence has not loaded yet.')}</p><small>${esc(report.coach?.verdict||'waiting for evidence')}</small><span class="tag">REVIEW ONLY · autoApply false</span>${report.edgeCoach?.proposal?`<h3>Edge Lab experiment</h3><b>${esc(report.edgeCoach.proposal.setup)}</b><p>${esc(report.edgeCoach.proposal.hypothesis)}</p><small>${esc(report.edgeCoach.status)} · OOS trades ${report.edgeCoach.edgeLab?.results?.[0]?.outOfSampleMetrics?.trades??'—'} · expectancy ${report.edgeCoach.edgeLab?.results?.[0]?.outOfSampleMetrics?.expectancy??'—'} · verdict ${esc(report.edgeCoach.edgeLab?.results?.[0]?.verdict||report.edgeCoach.status)}</small><span class="tag">TESTED · NEVER AUTO-APPLIED</span>`:''}${directPerf?`<h3>Authoritative broker performance</h3><p><b>$${Number(directPerf.roundTripNetPnl||0).toFixed(2)}</b> closed-trip P&L · ${directPerf.roundTripCount??0} direct FIFO round trips · $${Number(directPerf.netOptionCashFlow||0).toFixed(2)} net option cashflow · ${directPerf.coverage?.inputOrderRows??'—'} broker rows</p>${directPerf.holdBucketTruth&&directPerf.holdBucketTruth.intradayTrips?`<p><b class="${directPerf.holdBucketTruth.intradayNet<0?'loss':'profit'}">CHURN COST ${usd(directPerf.holdBucketTruth.intradayNet)}</b> sub-6h exits · ${directPerf.holdBucketTruth.intradayTrips} trips · ${Math.round((directPerf.holdBucketTruth.intradayWinRate??0)*100)}% win across ${directPerf.holdBucketTruth.intradayClusters} independent clusters vs swing 6-36h <b class="${directPerf.holdBucketTruth.swingNet>=0?'profit':'loss'}">${usd(directPerf.holdBucketTruth.swingNet)}</b> at ${Math.round((directPerf.holdBucketTruth.swingWinRate??0)*100)}% · discretionary intraday exits are measured evidence, never validated edge</p>`:''}<small>${directPerf.orderCoverage?`evidence rows merged ${directPerf.orderCoverage.mergedRows??'—'} (${directPerf.orderCoverage.committedRuntimeRows??'—'} committed · ${directPerf.orderCoverage.directBrokerRows??'—'} direct · ${directPerf.orderCoverage.liveServerRows??'—'} live) · ${directPerf.overlayFillCount??0} fills completed by direct broker overlay · `:''}${esc(directPerf.reconstructionContrast||'')}</small>`:''}<h3>Open book</h3>${riskLine}<div class="openbook">${openRows||'<small>No open desk positions in the read-only sas snapshot.</small>'}</div>${lanes}<h3>Trade cards</h3><div class="tradecards">${cards||'<div class="strataempty"><b>NO CLOSED ROUND TRIPS YET</b><span>When a real position closes, its card links back to the exact theory note.</span><div><i>CAPTURE</i><i>ATTRIBUTE</i><i>COACH</i><i>REVIEW</i></div></div>'}</div></aside></div></article>`
}
function paintStrata(canvas){
 const report=strataJournal||{trips:[]}
 const {ctx:c,w,h}=surface(canvas)
 const cx=w*.5,cy=h*.52,maxR=Math.min(w,h)*.39
 const trips=report.trips.map((trip,index)=>{
  const ring={A:.34,B:.58,C:.82}[trip.grade]||.82
  const angle=index*2.399963+({A:0,B:.7,C:1.3}[trip.grade]||0)
  return {...trip,x:cx+Math.cos(angle)*maxR*ring,y:cy+Math.sin(angle)*maxR*ring,angle,ring}
 })
 const openPositions=(report.openBook||[]).map((position,index)=>{
  const angle=-Math.PI/2+index*.58+.62
  return {...position,x:cx+Math.cos(angle)*maxR*.92,y:cy+Math.sin(angle)*maxR*.92,angle}
 })
 c.fillStyle='#04090f';c.fillRect(0,0,w,h)
 for(const [ratio,color,inner] of [[.34,'#56f4b7',0],[.58,'#56c9ff',.34],[.82,'#ffbc61',.58],[1.05,'#ffbc61',.82]]){
  c.fillStyle=color+'09';c.beginPath();c.arc(cx,cy,maxR*ratio,0,Math.PI*2);c.arc(cx,cy,maxR*inner,0,Math.PI*2,true);c.fill()
 }
 for(const [label,ratio,color] of [['A',.34,'#56f4b7'],['B',.58,'#56c9ff'],['C',.82,'#ffbc61']]){
  c.strokeStyle=color+'55';c.lineWidth=1;c.beginPath();c.arc(cx,cy,maxR*ratio,0,Math.PI*2);c.stroke()
  c.fillStyle=color;c.fillText(label,cx+maxR*ratio+4,cy-4)
 }
 const byTheory=new Map()
 for(const trip of trips){
  if(!byTheory.has(trip.theoryId))byTheory.set(trip.theoryId,[])
  byTheory.get(trip.theoryId).push(trip)
 }
 for(const group of byTheory.values()){
  c.strokeStyle='#56c9ff22';c.lineWidth=.8;c.beginPath()
  group.forEach((trip,index)=>index?c.lineTo(trip.x,trip.y):c.moveTo(trip.x,trip.y))
  c.stroke()
 }
 const gradient=c.createRadialGradient(cx,cy,0,cx,cy,48)
 gradient.addColorStop(0,'#eaf6f4');gradient.addColorStop(.25,'#56c9ff88');gradient.addColorStop(1,'#56c9ff00')
 c.fillStyle=gradient;c.beginPath();c.arc(cx,cy,48,0,Math.PI*2);c.fill()
 c.fillStyle='#071014';c.beginPath();c.arc(cx,cy,25,0,Math.PI*2);c.fill()
 c.fillStyle='#eaf6f4';c.textAlign='center';c.fillText(`${report.summary?.count||0} trips`,cx,cy-2);c.fillText(`${report.summary?.meanR||0} mean R`,cx,cy+12);c.textAlign='left'
 for(const position of openPositions){
  const color=position.pnlPct>=0?'#56f4b7':'#ff607e'
  c.strokeStyle='#56c9ff30';c.lineWidth=.8;c.beginPath();c.moveTo(cx,cy);c.lineTo(position.x,position.y);c.stroke()
  c.strokeStyle=color;c.lineWidth=1.5;c.beginPath();c.arc(position.x,position.y,7,0,Math.PI*2);c.stroke()
  c.strokeStyle=color+'55';c.lineWidth=4;c.beginPath();c.arc(position.x,position.y,10,0,Math.PI*2);c.stroke()
  c.fillStyle=color;c.font='8px Consolas,monospace';c.fillText(`OPEN ${position.pnlPct>=0?'+':''}${Math.round(position.pnlPct)}%`,position.x+11,position.y+3)
 }
 const labelBoxes=[{x:cx-38,y:cy-20,w:76,h:40}]
 const overlaps=(box)=>labelBoxes.some(other=>box.x<other.x+other.w&&box.x+box.w>other.x&&box.y<other.y+other.h&&box.y+box.h>other.y)
 const gradeRank={A:0,B:1,C:2}
 for(const trip of trips){
  const color=trip.outcome==='win'?'#56f4b7':trip.outcome==='loss'?'#ff607e':'#ffbc61'
  c.strokeStyle=color+'44';c.beginPath();c.moveTo(cx,cy);c.lineTo(trip.x,trip.y);c.stroke()
  c.fillStyle=c.shadowColor=color;c.shadowBlur=13
  c.beginPath();c.arc(trip.x,trip.y,trip.grade==='A'?5.5:trip.grade==='B'?4.5:3.8,0,Math.PI*2);c.fill();c.shadowBlur=0
 }
 c.font='8px Consolas,monospace'
 for(const trip of [...trips].sort((a,b)=>(gradeRank[a.grade]??3)-(gradeRank[b.grade]??3))){
  const label=`${trip.grade} ${trip.r}R`
  const width=c.measureText(label).width+4
  const right=Math.cos(trip.angle)>=0
  const x=right?trip.x+8:trip.x-8-width
  const y=trip.y+3
  const box={x,y:y-8,w:width,h:11}
  if(overlaps(box))continue
  labelBoxes.push(box)
  c.fillStyle='#d8edf3';c.fillText(label,x,y)
 }
 if(!trips.length){
  c.save()
  c.setLineDash([2,7]);c.strokeStyle='#56c9ff28';c.beginPath();c.arc(cx,cy,maxR*.92,0,Math.PI*2);c.stroke();c.setLineDash([])
  const stages=[['CAPTURE',-Math.PI/2,'#56c9ff'],['ATTRIBUTE',0,'#56f4b7'],['COACH',Math.PI/2,'#ffbc61'],['REVIEW',Math.PI,'#bba1ff']]
  c.font='9px Consolas,monospace';c.textAlign='center'
  for(const [label,angle,color] of stages){
   const x=cx+Math.cos(angle)*maxR*.92,y=cy+Math.sin(angle)*maxR*.92
   c.strokeStyle=color+'aa';c.lineWidth=1.2;c.beginPath();c.arc(x,y,6,0,Math.PI*2);c.stroke()
   c.fillStyle=color;c.fillText(label,x,y+18)
  }
  c.fillStyle='#8fdcff';c.font='bold 10px Consolas,monospace';c.fillText('AWAITING FIRST CLOSED ROUND TRIP',cx,cy+maxR*.52)
  c.fillStyle='#89aab7';c.font='9px Consolas,monospace';c.fillText('real fills will crystallize into orbital memory',cx,cy+maxR*.52+14)
  c.restore()
  c.textAlign='left'
 }
 canvas.onclick=e=>{
  const near=trips.map(trip=>({trip,d:Math.hypot(trip.x-e.offsetX,trip.y-e.offsetY)})).sort((a,b)=>a.d-b.d)[0]
  if(near&&near.d<18)openTheory(near.trip.theoryId)
 }
}
async function openTheory(theoryId){
 try{
  const result=await api('theory-note',{theoryId})
  modal(`<h2>${esc(theoryId)}</h2><pre>${esc(result.note)}</pre>`)
 }catch(err){error(err)}
}
async function openStreamTrace(id){
 try{
  const {trace}=await api('mindstream-trace',{id})
  const focus=trace.focus
  const context={PC3:['Strata','Open PC3 trade journal'],PC4:['Nebula','Open PC4 execution field'],PC2:['Engines','Open PC2 evidence engines']}[focus.centerId]
  const stageRows=trace.stages.map(stage=>`<div class="tracestage ${stage.state}"><span>${esc(stage.label)}</span><b>${esc(stage.state.toUpperCase())}</b><small>${esc(stage.detail)}</small></div>`).join('')
  const chainRows=trace.chain.map(event=>`<div class="tracechainrow"><b>${esc(event.role)}</b><span>${esc(event.provider)}</span><small>${esc(event.decision)}${event.grade?` · G${event.grade.score}`:''} · ${time(event.created)}</small><em>${esc((event.brief||'').slice(0,180))}</em></div>`).join('')
  modal(`<h2>Mindstream event trace</h2><small>${esc(focus.source)} · ${esc(focus.decision)} · event ${esc(String(trace.summary.eventId).slice(0,120))}</small>
   <div class="tracestages">${stageRows}</div>
   <h3>Exact same-event lineage</h3><div class="tracechain">${chainRows||'<small>No exact lineage rows.</small>'}</div>
   <p class="tracenote">Exact means the same event reference is stored on both rows. Missing links are shown rather than inferred. Context navigation is not evidence of causality.</p>
   ${context?`<button id="tracecontext" class="primary" data-view="${context[0]}">${context[1]} &rarr;</button>`:''}`)
  $('#tracecontext')?.addEventListener('click',()=>$('#modal').close())
 }catch(err){error(err)}
}
function mindstreamView(){
 const report=mindstreamData||{events:[],counts:{}}
 const diverseCards=[]
 const seenCardProviders=new Set()
 for(const event of report.events){
  const provider=event.provider||event.source||'unknown'
  if(seenCardProviders.has(provider))continue
  seenCardProviders.add(provider)
  diverseCards.push(event)
 }
 for(const event of report.events)if(!diverseCards.includes(event))diverseCards.push(event)
 const cards=diverseCards.map(event=>`<article class="alertcard ${event.decision}" data-focus-key="stream-${esc(event.id)}" data-stream-id="${esc(event.id)}" tabindex="0" role="button"><div class="row"><b>${esc(event.source)}</b><span class="tag">${esc(event.decision)}</span></div>
 <small>${esc(event.role)} · ${esc(event.provider)}${event.worker?' · '+esc(event.worker):''} · ${time(event.created)}</small><p>${esc((event.brief||'').slice(0,220))}</p>
 <div class="streamgrade"><span>GRADE ${event.grade?`${event.grade.score}/10`:'—'}</span><span>DECISION ${esc(event.decision.toUpperCase())}</span>${event.grade?.offTask?'<span class="down">OFF TASK</span>':''}</div>${event.grade?.reasons?.length?`<small>${esc(event.grade.reasons.join(' · '))}</small>`:''}</article>`).join('')
 const ingest=mindstreamIngestData||{sources:[],totals:{}}
 const durationLabel=ms=>ms===null||ms===undefined?'—':ms<1000?'<1s':ms<60000?`${Math.round(ms/1000)}s`:`${Math.round(ms/60000)}m`
 const evidenceBadge=source=>({'new-evidence':'NEW','stale-input':'STALE INPUT','deduped-no-new-evidence':'NO NEW','stale-no-new-evidence':'STALE NO NEW'})[source.evidenceState]||''
 const semanticBadge=source=>source.semanticFreshnessRequired&&source.newestSemanticNovel===false?'SEMANTIC CARRYOVER':''
 const evidenceLabel=source=>(source.evidenceState||'evidence unknown').replaceAll('-',' ')
 const latencyMeasurementLabel=source=>(source.latencyMeasurementBasis||'latency measurement unknown').replaceAll('-',' ')
 const sourceHealth=source=>`rows ${source.rows||0} · valid ${source.valid||0} · deduped ${source.deduped||0} · quarantined ${source.quarantined||0}`
 const sourceLatencyHealth=source=>`pipeline first-seen latency ${durationLabel(source.newestPipelineLatencyMs)} + since first seen ${durationLabel(source.newestSinceFirstSeenMs)} = first-observed age ${durationLabel(source.newestFirstObservedSourceAgeMs)} · latency proof ${latencyMeasurementLabel(source)} · source-data age ${durationLabel(source.newestSourceAgeMs)} of ${durationLabel(source.freshnessWindowMs)} freshness window · latest first seen ${source.latestFirstSeenAt||'unknown'} · evidence ${evidenceLabel(source)} · fresh production ${source.freshProduction?'yes':'no'} · production+latency under 2m ${source.freshProductionUnder2Min?'yes':'no'} · ${source.freshnessModel||'freshness model unknown'} · ${source.freshnessBasis||'freshness basis unknown'} · producer cadence ${durationLabel(source.producerCadenceMs)} · ${source.producerOutputModel||'producer model unknown'} · semantic production ${(source.semanticProductionState||'not tracked').replaceAll('-',' ')} · ${source.producerCadenceBasis||'producer cadence basis unknown'}`
 const sourceState=source=>source.flowing?'flowing':source.error||(source.sourceDataStale?'stale evidence':source.rows?'no schema-valid rows':'no rows')
 const sourceRows=(ingest.sources||[]).map(source=>`<span class="sourcepill ${source.flowing?'flowing':source.pending?'pending':'blocked'}" title="${esc(sourceState(source))} · ${sourceHealth(source)} · ${esc(sourceLatencyHealth(source))}">${esc(source.name)} <b>V${source.valid||0}</b> <i>D${source.deduped||0}</i> <em>Q${source.quarantined||0}</em> <u>pipe ${durationLabel(source.newestPipelineLatencyMs)}</u><var>age ${durationLabel(source.newestSourceAgeMs)}/${durationLabel(source.freshnessWindowMs)}</var>${evidenceBadge(source)?` <strong>${evidenceBadge(source)}</strong>`:''}${semanticBadge(source)?` <strong>${semanticBadge(source)}</strong>`:''}</span>`).join('')
 const latencyProof=ingest.acceptance?.latencyMeasurement
 const productionEvidence=ingest.acceptance?.productionEvidence
 const semanticProduction=ingest.acceptance?.semanticProduction
 const ingestPollMs=Number(ingest.ingestPollIntervalMs)||90e3
 const ingestAgeMs=ingest.lastRun?Math.max(0,Date.now()-+new Date(ingest.lastRun)):null
 const ingestEvidenceFresh=ingestAgeMs!==null&&ingestAgeMs<=2*ingestPollMs+30e3
 const ingestEvidenceLabel=ingestAgeMs===null?'ingest evidence missing':`ingest evidence ${durationLabel(ingestAgeMs)} old · ${ingestEvidenceFresh?'current':'stale'}`
 const freshProductionGreen=!!(ingest.acceptance?.freshProductionUnder2Min&&ingestEvidenceFresh)
 const actionRows=(ingest.sources||[]).filter(source=>source.nextAction&&!['none','await-first-ingest'].includes(source.nextAction.kind)).map(source=>`<span class="sourceaction" title="${esc(source.nextAction.kind)}">${esc(source.name)}: ${esc(source.nextAction.summary)}</span>`).join('')
 const ingestSummary=`${ingest.sourcesFlowing||0}/${(ingest.sources||[]).length||0} flowing · M2.9 ${ingest.acceptance?.atLeastFourSources&&ingest.acceptance?.latencyUnder2Min?'green':'open'}${actionRows?' · diagnostics available':''}`
 const ingestPanel=`<details class="ingestdetails"><summary><span>INGEST TELEMETRY</span><b>${esc(ingestSummary)}</b><small>${ingestEvidenceLabel}</small></summary><div class="ingeststatus"><div><b>${ingest.sourcesFlowing||0}/${(ingest.sources||[]).length||0}</b> sources flowing</div><div class="sourcepills">${sourceRows}</div>${actionRows?`<div class="sourceactions">${actionRows}</div>`:''}<small>${ingest.totals?`added ${ingest.totals.added||0} · deduped ${ingest.totals.deduped||0} · quarantined ${ingest.totals.quarantined||0}`:'awaiting first ingest cycle'} · M2.9 ${ingest.acceptance?.atLeastFourSources?'source-count green':'source-count open'} · ${ingest.acceptance?.latencyUnder2Min?'first-seen latency green':'first-seen latency open'}${latencyProof?` · latency proof ${latencyProof.measuredThisCycle} now/${latencyProof.firstSeenCarryover} carryover/${latencyProof.unknownProvenance} unknown`:''}${productionEvidence?` · production ${productionEvidence.fresh} fresh/${productionEvidence.validityCarryover} carryover/${productionEvidence.unknown||0} unknown`:''}${semanticProduction?` · semantic ${semanticProduction.novel} novel/${semanticProduction.carryover} carryover/${semanticProduction.notApplicable} n/a`:''}${productionEvidence?` · fresh-production ${freshProductionGreen?'green':'open'} ${ingest.acceptance?.freshProductionSources||0}/4`:''} · ${ingestEvidenceLabel}${ingest.error?` · ${esc(ingest.error)}`:''}</small></div></details>`
 return `<article class="mindstreamview"><div class="row"><h2>Mindstream</h2><small>RADIAL LIVE EVENTS · ${report.events.length||0} CARDS · ${new Set((report.events||[]).map(event=>event.provider)).size||0} SOURCES</small></div>
 ${ingestPanel}<div class="streamgrid"><section class="streamringpanel"><canvas id="mindstreamring" aria-label="Radial live event field"></canvas><small id="streamprobe">Hover or tap a node to inspect the linked card.</small><div class="streamcounts">${Object.entries(report.counts).map(([key,count])=>`<span><i class="${key}"></i>${esc(key.toUpperCase())} ${count}</span>`).join('')}</div></section>
 <section class="streamcards" data-preserve-scroll="mindstream-cards">${cards||'<div class="streamempty"><b>AWAITING FIRST LIVE EVENT</b><span>No pulse or outlet event has arrived; the empty ring is truthful, not missing telemetry.</span><div><i>SIGNAL</i><i>CONTRACT</i><i>GRADE</i><i>DECISION</i><i>TRACE</i></div></div>'}</section></div></article>`
}
function paintMindstream(canvas){
 const report=mindstreamData||{events:[]}
 const {ctx:c,w,h}=surface(canvas)
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const cx=w*.5,cy=h*.5,radius=Math.min(w,h)*.37
 const colors={'in-flight':'#56c9ff',accepted:'#56f4b7',review:'#ffbc61','retry-required':'#ff607e',ungraded:'#a8b6c2','high-confidence':'#f7ba7c',observed:'#81bdf7'}
 let positioned=[],hoverId=null,pointer=null,shownHoverId=null,frozenDrift=null
 const hit=e=>positioned.map(event=>({event,distance:Math.hypot(event.x-e.offsetX,event.y-e.offsetY)})).sort((a,b)=>a.distance-b.distance)[0]
 const repaintIfStill=()=>{paint(window.performance.now())}
 canvas.onpointermove=e=>{
  if(!pointer)frozenDrift=window.performance.now()/26000
  pointer={x:e.offsetX,y:e.offsetY}
  const target=hit(e)
  hoverId=target?.distance<18?target.event.id:null
  canvas.style.cursor=hoverId?'pointer':'default'
  repaintIfStill()
 }
 canvas.onpointerleave=()=>{pointer=null;frozenDrift=null;hoverId=null;canvas.style.cursor='default';repaintIfStill()}
 canvas.onclick=e=>{
  const target=hit(e)
  if(!target||target.distance>=18)return
  const card=document.querySelector(`[data-stream-id="${CSS.escape(target.event.id)}"]`)
  card?.scrollIntoView({behavior:reduced?'auto':'smooth',block:'center'})
  card?.focus({preventScroll:true})
  card?.classList.add('tracepulse')
  setTimeout(()=>card?.classList.remove('tracepulse'),1400)
 }
 const paint=now=>{
  c.clearRect(0,0,w,h)
  c.fillStyle='#03080d';c.fillRect(0,0,w,h)
  const drift=reduced?0:pointer?frozenDrift??now/26000:now/26000
  for(let ring=0;ring<4;ring++){
   c.strokeStyle=`rgba(86,201,255,${.08+ring*.025})`;c.lineWidth=1;c.beginPath();c.arc(cx,cy,radius*(.35+ring*.2),0,Math.PI*2);c.stroke()
  }
  const tickerEvents=report.events.slice(0,28)
  if(tickerEvents.length){
   const tickerRadius=radius*1.13
   const tickerText=tickerEvents.map(event=>`${String(event.symbol||event.provider||'signal').toUpperCase().slice(0,10)} ${event.grade?.score!==null&&event.grade?.score!==undefined?event.grade.score+'/10':'·'}`).join('  ✦  ')+'  ✦  '
   c.save()
   c.translate(cx,cy)
   c.rotate(reduced?0:drift*2.399963*.35)
   c.font='10px Consolas,monospace'
   let cursor=0
   const step=(Math.PI*2)/Math.max(48,tickerText.length*1.15)
   for(const char of tickerText.repeat(Math.ceil((Math.PI*2/step)/tickerText.length))){
    if(cursor>=Math.PI*2)break
    c.save()
    c.rotate(cursor)
    c.translate(0,-tickerRadius)
    c.fillStyle='rgba(86,201,255,.55)'
    if(char==='✦')c.fillStyle='rgba(86,244,183,.7)'
    c.fillText(char,0,0)
    c.restore()
    cursor+=step*(char===' '?1.4:1)
   }
   c.restore()
   c.font='11px Consolas,monospace'
  }
  const events=report.events.map(event=>{
   const seed=[...String(event.id)].reduce((value,char)=>((value*33+char.charCodeAt(0))>>>0),5381)
   const angle=seed*2.399963+drift
   const rr=radius*(.62+(seed%4)*.1)
   return {...event,x:cx+Math.cos(angle)*rr,y:cy+Math.sin(angle)*rr,angle}
  })
  positioned=events
  if(pointer){
   const target=hit({offsetX:pointer.x,offsetY:pointer.y})
   hoverId=target?.distance<18?target.event.id:null
   canvas.style.cursor=hoverId?'pointer':'default'
  }
  const glow=c.createRadialGradient(cx,cy,0,cx,cy,62)
  glow.addColorStop(0,'#eaf6f4');glow.addColorStop(.22,'#56f4b766');glow.addColorStop(1,'#56f4b700')
  c.fillStyle=glow;c.beginPath();c.arc(cx,cy,62,0,Math.PI*2);c.fill()
  c.fillStyle='#061014';c.beginPath();c.arc(cx,cy,34,0,Math.PI*2);c.fill()
  c.strokeStyle='#56f4b788';c.stroke()
  c.fillStyle='#eaf6f4';c.textAlign='center';c.font='9px Consolas,monospace';c.fillText('AI HUB',cx,cy-8);c.fillText(`${report.events.length} EVENTS`,cx,cy+14);c.font='11px Consolas,monospace';c.textAlign='left'
  if(!events.length){
   const sources=mindstreamIngestData?.sources||[]
   sources.forEach((source,index)=>{
    const angle=index/Math.max(1,sources.length)*Math.PI*2-Math.PI/2+drift*.35
    const rr=radius*(.62+(index%3)*.16)
    const x=cx+Math.cos(angle)*rr,y=cy+Math.sin(angle)*rr
    const color=source.flowing?'#56f4b7':source.pending?'#56c9ff':'#ffbc61'
    c.strokeStyle=color+'55';c.setLineDash([2,5]);c.beginPath();c.moveTo(cx,cy);c.lineTo(x,y);c.stroke();c.setLineDash([])
    c.fillStyle=color;c.globalAlpha=source.flowing?.9:.55;c.beginPath();c.arc(x,y,4,0,Math.PI*2);c.fill();c.globalAlpha=1
    c.fillStyle='#7f9da8';c.font='8px Consolas,monospace';c.textAlign='center';c.fillText(source.name.toUpperCase(),x,y+15);c.textAlign='left';c.font='11px Consolas,monospace'
   })
  }
  const labelBoxes=[]
  for(const [index,event] of events.entries()){
   const color=colors[event.decision]||'#a8b6c2'
   const mx=(cx+event.x)/2,my=(cy+event.y)/2,dx=event.x-cx,dy=event.y-cy,length=Math.max(1,Math.hypot(dx,dy))
   const bend=(index%2?1:-1)*Math.min(34,length*.14)
   const qx=mx+(-dy/length)*bend,qy=my+(dx/length)*bend
   c.strokeStyle=color+'55';c.lineWidth=event.grade?.score>=7?1.7:.9;c.beginPath();c.moveTo(cx,cy);c.quadraticCurveTo(qx,qy,event.x,event.y);c.stroke()
   if(!reduced){
    const u=(now/2200+index*.173)%1,v=1-u
    const px=v*v*cx+2*u*v*qx+u*u*event.x,py=v*v*cy+2*u*v*qy+u*u*event.y
    c.fillStyle=c.shadowColor=color;c.shadowBlur=10;c.beginPath();c.arc(px,py,1.6,0,Math.PI*2);c.fill();c.shadowBlur=0
   }
   c.fillStyle=c.shadowColor=color;c.shadowBlur=14
   c.beginPath();c.arc(event.x,event.y,event.decision==='in-flight'?6:4.5,0,Math.PI*2);c.fill();c.shadowBlur=0
   if(event.grade?.score!==null&&event.grade?.score!==undefined){
    const frac=Math.max(0,Math.min(1,event.grade.score/10))
    c.strokeStyle=color+'aa';c.lineWidth=1.6;c.beginPath();c.arc(event.x,event.y,8,-Math.PI/2,-Math.PI/2+frac*Math.PI*2);c.stroke();c.lineWidth=1
   }
   const labelSide=Math.cos(event.angle)<0?-1:1
   const eventLabel=String(event.symbol||event.provider||'signal').toUpperCase().slice(0,8)
   const labelX=event.x+labelSide*8,labelWidth=Math.max(28,c.measureText(eventLabel).width+4),left=labelSide<0?labelX-labelWidth:labelX
   const labelBox={left,right:left+labelWidth,top:event.y-8,bottom:event.y+5}
   if(!labelBoxes.some(box=>labelBox.left<box.right&&labelBox.right>box.left&&labelBox.top<box.bottom&&labelBox.bottom>box.top)){
    labelBoxes.push(labelBox)
    c.fillStyle='#d8edf3';c.textAlign=labelSide<0?'right':'left';c.fillText(eventLabel,labelX,event.y+3);c.textAlign='left'
   }
  }
  const hover=positioned.find(event=>event.id===hoverId)
  if(shownHoverId!==hoverId){
   shownHoverId=hoverId
   const probe=document.querySelector('#streamprobe')
   if(probe)probe.textContent=hover?`${hover.source} · ${hover.decision}${hover.grade?` · grade ${hover.grade.score}/10`:''}`:'Hover or tap a node to inspect the linked card.'
  }
  if(hover){
   const color=colors[hover.decision]||'#a8b6c2'
   c.strokeStyle=color;c.lineWidth=1.6;c.beginPath();c.arc(hover.x,hover.y,11,0,Math.PI*2);c.stroke()
   const label=`${hover.source} · ${hover.decision}`.slice(0,72)
   const width=c.measureText(label).width+16
   const x=Math.max(6,Math.min(hover.x+12,w-width-6)),y=Math.max(16,hover.y-20)
   c.fillStyle='rgba(3,8,13,.92)';c.fillRect(x-6,y-12,width,20)
   c.strokeStyle=color+'88';c.strokeRect(x-6,y-12,width,20)
   c.fillStyle='#eaf6f4';c.fillText(label,x,y+2)
  }
  if(!reduced)scheduleCanvasFrame(canvas,paint)
 }
 paint(window.performance.now())
}
function nebulaView(){
 const report=nebulaData||{points:[],days:[],summary:{}}
 const gate=report.captureGate||{}
 const clean=gate.continuousSeconds===null||gate.continuousSeconds===undefined?'—':`${Math.round(gate.continuousSeconds/360)/10}/${Math.round((gate.requiredSeconds||2592000)/3600)}h clean`
 const errorTruth=gate.captureCriticalErrorCount===null||gate.captureCriticalErrorCount===undefined?`${gate.errorCount} errors`:`${gate.captureCriticalErrorCount} critical${gate.maintenanceErrorCount===null||gate.maintenanceErrorCount===undefined?'':` · ${gate.maintenanceErrorCount} maint`}`
 const windowTruth=gate.errorCount===null||gate.errorCount===undefined||gate.coverageGapCount===null||gate.coverageGapCount===undefined?'—':`${errorTruth} · ${gate.coverageGapCount} gaps`
 const captureAge=gate.latestCaptureAgeSeconds===null||gate.latestCaptureAgeSeconds===undefined?'—':`${Math.round(gate.latestCaptureAgeSeconds)}s old${gate.latestFinalMinuteSpotSamples===null||gate.latestFinalMinuteSpotSamples===undefined?'':` · settle ${gate.latestFinalMinuteSpotSamples} pub spots`}`
 const settlementTruth=gate.missingSettlementCount===null||gate.missingSettlementCount===undefined?'—':gate.missingSettlementCount===0?`${gate.settledCount??0} settled · complete`:`${gate.missingSettlementCount} missing${gate.missingSettlementWindowCount===null||gate.missingSettlementWindowCount===undefined?'':` · ${gate.missingSettlementWindowCount} in window`}${gate.pendingSettlementCount?` · ${gate.pendingSettlementCount} pending`:''}`
 const storage=gate.projectedBytesPerMonth===null||gate.projectedBytesPerMonth===undefined||!gate.budgetBytesPerMonth?'—':`${(gate.projectedBytesPerMonth/1e9).toFixed(2)}/${(gate.budgetBytesPerMonth/1e9).toFixed(1)} GB`
 const edge=report.edgeVerdict||{}
 const edgeTone=edge.verdict==='research-accepted'?'pass':edge.verdict==='rejected'?'fail':'watch'
 const evidence=edge.evidenceGate||{}
 const evidenceTruth=evidence.status==='satisfied'?`${evidence.trades??'—'} trades · ${evidence.days??'—'} UTC days`:evidence.status==='insufficient'?`${evidence.trades??edge.oosTrades??'—'}/${evidence.minTrades??30} trades · ${evidence.days??'—'}/${evidence.minDays??10} UTC days`:'unparsed'
 const stressTruth=edge.stressCount===null||edge.stressCount===undefined?'—':`${edge.stressCount-(edge.stressRuined||0)}/${edge.stressCount} stress survive · ${edge.beatsIncumbent===null||edge.beatsIncumbent===undefined?'incumbent n/a':`beats incumbent ${edge.beatsIncumbent}`}`
 const formationTruth=edge.formationTrades===null||edge.formationTrades===undefined?'—':`${edge.formationTrades} trades · net ${edge.formationNet===null||edge.formationNet===undefined?'—':`${edge.formationNet>=0?'+':''}${edge.formationNet}${edge.formationNetUnit?` ${edge.formationNetUnit}`:''}`}`
 const tapeTruth=edge.formationTapeCoverageLowNet===null||edge.formationTapeCoverageLowNet===undefined?'':` · tape cov low/mid/high ${edge.formationTapeCoverageLowNet>=0?'+':''}${edge.formationTapeCoverageLowNet}/${edge.formationTapeCoverageMiddleNet>=0?'+':''}${edge.formationTapeCoverageMiddleNet}/${edge.formationTapeCoverageHighNet>=0?'+':''}${edge.formationTapeCoverageHighNet}${edge.formationTapeCoverageNetUnit?` ${edge.formationTapeCoverageNetUnit}`:''}`
 const fillTruth=row=>row?.formationFillMeasured===null||row?.formationFillMeasured===undefined?'':` · fill ${row.formationFillEligible}/${row.formationFillMeasured} eligible · timing ${row.formationFillTimingExcluded} · capacity ${row.formationFillCapacityInsufficient}`
 const fillScenarioDetails=row=>row?.formationStressDetail&&row.formationStressDetail.includes('fill ')?`<details class="filltruth"><summary>scenario fill timing/capacity</summary><code>${esc(row.formationStressDetail)}</code></details>`:''
 const formationStressTruth=edge.formationStressCount===null||edge.formationStressCount===undefined?'':` · formation stress ${edge.formationStressCount-(edge.formationStressRuined||0)}/${edge.formationStressCount} survive`
 const band=report.edgeBandVerdict||{}
 const bandEvidence=band.evidenceGate||{}
 const bandProspective=band.oosTrades===null||band.oosTrades===undefined?'—':`${band.oosTrades} trades · net ${band.oosNet===null||band.oosNet===undefined?'—':`${band.oosNet>=0?'+':''}${band.oosNet}${band.oosNetUnit?` ${band.oosNetUnit}`:''}`}`
 const bandFormation=band.formationTrades===null||band.formationTrades===undefined?'—':`${band.formationTrades} trades · net ${band.formationNet===null||band.formationNet===undefined?'—':`${band.formationNet>=0?'+':''}${band.formationNet}${band.formationNetUnit?` ${band.formationNetUnit}`:''}`}`
 const bandPrices=band.minNoPrice===null||band.minNoPrice===undefined?'40–75':`${Math.round(band.minNoPrice*100)}–${Math.round((band.maxNoPrice??.75)*100)}`
 const bandStress=band.formationStressCount===null||band.formationStressCount===undefined?'':` · stress ${band.formationStressCount-(band.formationStressRuined||0)}/${band.formationStressCount} survive`
 const taker=report.edgeTakerVerdict||{}
 const takerEvidence=taker.evidenceGate||{}
 const takerProspective=taker.oosTrades===null||taker.oosTrades===undefined?'—':`${taker.oosTrades} trades · net ${taker.oosNet===null||taker.oosNet===undefined?'—':`${taker.oosNet>=0?'+':''}${taker.oosNet}${taker.oosNetUnit?` ${taker.oosNetUnit}`:''}`}`
 const takerFormation=taker.formationTrades===null||taker.formationTrades===undefined?'—':`${taker.formationTrades} trades · net ${taker.formationNet===null||taker.formationNet===undefined?'—':`${taker.formationNet>=0?'+':''}${taker.formationNet}${taker.formationNetUnit?` ${taker.formationNetUnit}`:''}`}`
 const takerPrices=taker.minNoPrice===null||taker.minNoPrice===undefined?'40–75':`${Math.round(taker.minNoPrice*100)}–${Math.round((taker.maxNoPrice??.75)*100)}`
 const takerStress=taker.formationStressCount===null||taker.formationStressCount===undefined?'':` · stress ${taker.formationStressCount-(taker.formationStressRuined||0)}/${taker.formationStressCount} survive`
 const latencyTruth=row=>{
  const measured=row?.diagnostics?.postLatencyMeasuredTrades
  if(measured===null||measured===undefined)return ''
  const maintained=row.diagnostics.postLatencyMaintainedTrades??0
  const worse=row.diagnostics.postLatencyWorseTrades??0
  const capacity=row.diagnostics.postLatencyQuantityInsufficientTrades??0
  const missing=row.diagnostics.postLatencyMissingTrades??0
  const excludedMissing=row.diagnostics.postLatencyMissingEvidenceExcluded??0
  const excludedStale=row.diagnostics.postLatencyStaleEvidenceExcluded??0
  const excludedWorse=row.diagnostics.postLatencyDeterioratedExcluded??0
  const excludedCapacity=row.diagnostics.postLatencyCapacityExcluded??0
  return ` · 5s quote ${maintained}/${measured} held · worse ${worse} · depth-short ${capacity} · unmeasured ${missing} · excl miss${excludedMissing}/stale${excludedStale}/worse${excludedWorse}/depth${excludedCapacity}`
 }
 const blind=report.edgeBlindVerdict||{}
 const blindEvidence=blind.evidenceGate||{}
 const blindProspective=blind.oosTrades===null||blind.oosTrades===undefined?'—':`${blind.oosTrades} trades · net ${blind.oosNet===null||blind.oosNet===undefined?'—':`${blind.oosNet>=0?'+':''}${blind.oosNet}${blind.oosNetUnit?` ${blind.oosNetUnit}`:''}`}`
 const blindFormation=blind.formationTrades===null||blind.formationTrades===undefined?'—':`${blind.formationTrades} trades · net ${blind.formationNet===null||blind.formationNet===undefined?'—':`${blind.formationNet>=0?'+':''}${blind.formationNet}${blind.formationNetUnit?` ${blind.formationNetUnit}`:''}`}`
 const blindStress=blind.formationStressCount===null||blind.formationStressCount===undefined?'':` · stress ${blind.formationStressCount-(blind.formationStressRuined||0)}/${blind.formationStressCount} survive`
 const takerIncumbent=taker.formationIncumbentNet===null||taker.formationIncumbentNet===undefined?'':` · vs YES ${taker.formationIncumbentNet>=0?'+':''}${taker.formationIncumbentNet}${taker.formationNetUnit?` ${taker.formationNetUnit}`:''}`
 const takerBlind=taker.diagnostics?.blindBandTrades?` · blind band ${taker.diagnostics.blindBandTrades}tr ${taker.diagnostics.blindBandNet>=0?'+':''}${Math.round(taker.diagnostics.blindBandNet*100)/100} win ${Math.round((taker.diagnostics.blindBandWinRate||0)*1000)/10}%`:''
 const edgePanel=`<div class="nebulaedge ${edgeTone}"><section><small>M3.2 REPLAY VERDICT</small><b>${esc(edge.verdict||'unobserved')}</b><span>${edge.maxVolatilityPerSecond?`low-vol ≤${Math.round(edge.maxVolatilityPerSecond*100000)/10}bp/s · NO≥${Math.round((edge.minNoPrice||0)*100)}¢ · tape≥${edge.minPreEntryTrades30||0}/30s · post-open≥${Math.max(0,900-(edge.maxSecondsToClose||900))/60}m`:'all-volatility candidate'} · ${edge.at?time(edge.at):'no sealed verdict'}</span></section><section><small>PROSPECTIVE OOS</small><b>${edge.oosTrades??'—'} trades · net ${edge.oosNet===null||edge.oosNet===undefined?'—':`${edge.oosNet}${edge.oosNetUnit?` ${edge.oosNetUnit}`:''}`}</b><span>acceptance-relevant · expectancy ${edge.expectancy??'—'}${edge.expectancyUnit?` ${edge.expectancyUnit}`:''} · win ${edge.winRate===null||edge.winRate===undefined?'—':Math.round(edge.winRate*1000)/10+'%'} · model overest ${edge.diagnostics?.calibrationGap===null||edge.diagnostics?.calibrationGap===undefined?'—':`${edge.diagnostics.calibrationGap>=0?'+':''}${Math.round(edge.diagnostics.calibrationGap*1000)/10}pp`} · 30s adverse ${edge.diagnostics?.postEntry30AdverseRatio===null||edge.diagnostics?.postEntry30AdverseRatio===undefined?'—':Math.round(edge.diagnostics.postEntry30AdverseRatio*1000)/10+'%'}${edge.diagnostics?.postEntry30MeanDeltaCents===null||edge.diagnostics?.postEntry30MeanDeltaCents===undefined?'':` (${edge.diagnostics.postEntry30MeanDeltaCents>=0?'+':''}${Math.round(edge.diagnostics.postEntry30MeanDeltaCents*10)/10}¢)`} · drawdown ${edge.drawdown??'—'}${edge.drawdownUnit?` ${edge.drawdownUnit}`:''}</span></section><section><small>FORMATION LEAD</small><b>${esc(formationTruth)}</b><span>diagnostic-motivated · low/high vol ${edge.formationLowVolatilityNet===null||edge.formationLowVolatilityNet===undefined?'—':`${edge.formationLowVolatilityNet>=0?'+':''}${edge.formationLowVolatilityNet}`}/${edge.formationHighVolatilityNet===null||edge.formationHighVolatilityNet===undefined?'—':`${edge.formationHighVolatilityNet>=0?'+':''}${edge.formationHighVolatilityNet}`}${edge.formationVolatilityNetUnit?` ${edge.formationVolatilityNetUnit}`:''} · ${edge.maxVolatilityPerSecond?'median split inside admitted low-vol sample':'in-sample median split'}${tapeTruth}${fillTruth(edge)}${formationStressTruth} · excluded from acceptance</span>${fillScenarioDetails(edge)}</section><section><small>EVIDENCE GATE</small><b>${esc(evidenceTruth)}</b><span>${evidence.status==='insufficient'?'insufficient evidence; positives cannot validate':'minimum evidence before positive validation'}</span></section><section><small>STRESS / INCUMBENT</small><b>${esc(stressTruth)}</b><span>prospective stress · no execution authority</span></section><section><small>BAND CANDIDATE</small><b>${esc(band.verdict||'first scan pending')}</b><span>NO ${bandPrices}¢ · prospective ${bandProspective} · formation ${bandFormation}${fillTruth(band)}${bandStress} · gate ${bandEvidence.trades??band.oosTrades??0}/${bandEvidence.minTrades??30} trades · ${bandEvidence.days??0}/${bandEvidence.minDays??10} days · research only</span></section><section><small>TAKER CANDIDATE</small><b>${esc(taker.verdict||'first scan pending')}</b><span>NO ask ${takerPrices}¢ · prospective ${takerProspective} · formation ${takerFormation}${takerStress}${latencyTruth(taker)}${takerIncumbent}${takerBlind} · gate ${takerEvidence.trades??taker.oosTrades??0}/${takerEvidence.minTrades??30} trades · ${takerEvidence.days??0}/${takerEvidence.minDays??10} days · snapshot liquidity not fill proof · research only</span></section><section><small>BLIND BASELINE</small><b>${esc(blind.verdict||'first scan pending')}</b><span>regime-only, no model edge · prospective ${blindProspective} · formation ${blindFormation}${blindStress}${latencyTruth(blind)} · gate ${blindEvidence.trades??blind.oosTrades??0}/${blindEvidence.minTrades??30} trades · ${blindEvidence.days??0}/${blindEvidence.minDays??10} days · frozen 02:15Z baseline lane · research only</span></section></div>`
 return `<article class="nebulaview"><div class="row"><h2>Nebula execution field</h2><small>15M CRYPTO TORUS + DAILY P&amp;L SPIRAL</small></div>
 <div class="nebulasummary"><section><small>FILLS</small><b>${report.summary.pointCount||0}</b></section><section><small>DAYS</small><b>${report.summary.dayCount||0}</b></section><section><small>GROSS NOTIONAL</small><b>${usd(report.summary.grossNotionalUsd||0)}</b></section><section><small>REALIZED P&amp;L</small><b class="${(report.summary.realizedPnlUsd||0)>=0?'up':'down'}">${usd(report.summary.realizedPnlUsd||0)}</b></section><section><small>RESEARCH POINTS</small><b>${report.summary.researchCount||0}</b></section><section><small>MODEL EDGE+</small><b>${report.summary.positiveResearchEdgeCount||0}</b></section></div>
 <div class="nebulatruth ${report.summary.pointCount?'execution':'research'}"><b>${report.summary.pointCount?'EXECUTION TRUTH FOREGROUNDED':'RESEARCH FIELD ONLY · NO BROKER FILLS'}</b><span>${report.summary.pointCount?'Mint/red fill trails are broker-linked execution; cyan/violet points remain replay research observations.':`${(report.summary.researchCount||0).toLocaleString()} public observations train and stress-test models; they are not orders, queue positions, broker fills, or live-trading authority.`}</span></div>
 <div class="nebulagrid"><section class="nebulapanel"><div class="row"><h3>15-minute crypto torus</h3><small>PC4 · FILLS MINT/RED · RESEARCH CYAN/VIOLET</small></div><div class="nebulacanvas"><canvas id="nebulatorus"></canvas><i class="nebulaphase" aria-hidden="true"></i></div></section><section class="nebulapanel"><div class="row"><h3>Daily P&amp;L spiral</h3><small>PC4 · ONE LOOP PER DAY · SCAN SWEEP ANIMATED</small></div><div class="nebulacanvas spiralscan"><canvas id="nebulaspiral"></canvas><i class="nebulasweep" aria-hidden="true"></i></div><small id="spiralprobe">Hover or tap a fill to inspect it.</small></section><aside class="nebuladays" data-preserve-scroll="nebula-days"><h3>Execution days</h3>${report.days.map(day=>`<button type="button" class="nebuladay" data-nebuladay="${esc(day.day)}"><b>${esc(day.day)}</b><span>${day.pointCount} fills</span><em class="${day.pnlUsd>=0?'up':'down'}">${usd(day.pnlUsd)}</em></button>`).join('')||'<div class="nebulaempty"><b>AWAITING FIRST FILL</b><span>Ledger-linked execution days will crystallize here.</span><div><i>DISCOVER</i><i>RECORD</i><i>REPLAY</i><i>APPROVE</i><i>EXECUTE</i></div></div>'}</aside></div>
 <div class="nebulagate ${gate.accepted?'pass':'watch'}"><section><small>M3.1 CAPTURE GATE</small><b>${esc(gate.status||'unobserved')}</b></section><section><small>CLEAN STREAK</small><b>${clean}</b></section><section><small>30D WINDOW</small><b>${windowTruth}</b></section><section><small>SETTLEMENTS</small><b>${settlementTruth}</b></section><section><small>CAPTURE</small><b>${captureAge}</b></section><section><small>STORAGE</small><b>${storage}</b></section></div>
 ${edgePanel}</article>`
}
function paintTorus(canvas){
 const report=nebulaData||{points:[]}
 const {ctx:c,w,h}=surface(canvas,{maxDpr:1})
 const cx=w/2,cy=h/2
 const rotation=.13
 const projectGrid=(phase,minor)=>{
  const position=torusSurfacePoint(phase/(Math.PI*2),minor,{width:w,height:h,rotation})
  return [position.x,position.y]
 }
 const staticCanvas=document.createElement('canvas')
 staticCanvas.width=canvas.width;staticCanvas.height=canvas.height
 const staticContext=staticCanvas.getContext('2d')
 staticContext.scale(canvas.width/w,canvas.height/h)
 let staticKey=''
 function paintStatic(){
  const x=staticContext
  x.clearRect(0,0,w,h)
  x.fillStyle='#03080d';x.fillRect(0,0,w,h)
  const stars=new Path2D()
  for(let star=0;star<120;star++){
   const sx=(star*73%997)/997*w,sy=(star*149%991)/991*h
   stars.rect(sx,sy,star%9===0?2:1,star%9===0?2:1)
  }
  x.fillStyle='rgba(134,210,255,.18)';x.fill(stars)
  const nebulaGradient=x.createRadialGradient(cx,cy,0,cx,cy,Math.min(w,h)*.58)
  nebulaGradient.addColorStop(0,'rgba(86,244,183,.13)');nebulaGradient.addColorStop(.42,'rgba(139,92,246,.11)');nebulaGradient.addColorStop(.76,'rgba(86,201,255,.055)');nebulaGradient.addColorStop(1,'rgba(86,201,255,0)')
  x.fillStyle=nebulaGradient;x.fillRect(0,0,w,h)
  x.strokeStyle='rgba(86,201,255,.24)';x.lineWidth=1
  for(const scale of [.36,.48,.6]){
   x.setLineDash(scale===.48?[]:[2,8]);x.beginPath();x.ellipse(cx,cy,Math.min(w,h)*scale,Math.min(w,h)*scale*.58,0,0,Math.PI*2);x.stroke()
  }
  x.setLineDash([])
  x.strokeStyle='rgba(216,237,243,.1)';x.beginPath();x.moveTo(cx-Math.min(w,h)*.58,cy);x.lineTo(cx+Math.min(w,h)*.58,cy);x.moveTo(cx,cy-Math.min(w,h)*.34);x.lineTo(cx,cy+Math.min(w,h)*.34);x.stroke()
  for(let ring=0;ring<24;ring++){
   const phase=ring/24*Math.PI*2
   x.strokeStyle=ring%4===0?'rgba(187,161,255,.24)':'rgba(86,201,255,.16)';x.lineWidth=ring%4===0?1.05:.72;x.beginPath()
   for(let step=0;step<=64;step++){
    const [px,py]=projectGrid(phase,step/64*Math.PI*2)
    step?x.lineTo(px,py):x.moveTo(px,py)
   }
   x.stroke()
  }
  for(let band=0;band<10;band++){
   const minor=band/10*Math.PI*2
   x.strokeStyle=band%3===0?'rgba(86,244,183,.2)':'rgba(86,244,183,.115)';x.lineWidth=.78;x.beginPath()
   for(let step=0;step<=88;step++){
    const [px,py]=projectGrid(step/88*Math.PI*2,minor)
    step?x.lineTo(px,py):x.moveTo(px,py)
   }
   x.stroke()
  }
  x.strokeStyle='rgba(234,246,244,.18)';x.lineWidth=1.15;x.beginPath()
  for(let step=0;step<=128;step++){
   const [px,py]=projectGrid(step/128*Math.PI*2,0)
   step?x.lineTo(px,py):x.moveTo(px,py)
  }
  x.stroke()
  x.font='8px Consolas,monospace';x.textAlign='center'
  for(let minute=0;minute<15;minute++){
   const phase=minute/15*Math.PI*2,[tx,ty]=projectGrid(phase,0)
   const outward=Math.hypot(tx-cx,ty-cy)||1,tick=minute%5===0?7:3.5
   x.strokeStyle=minute%5===0?'rgba(234,246,244,.34)':'rgba(134,210,255,.18)';x.lineWidth=minute%5===0?1.1:.7
   x.beginPath();x.moveTo(tx,ty);x.lineTo(tx+(tx-cx)/outward*tick,ty+(ty-cy)/outward*tick);x.stroke()
   if(minute%5===0){
    const lx=tx+(tx-cx)/outward*15,ly=ty+(ty-cy)/outward*15+3
    x.fillStyle='rgba(180,220,228,.72)';x.fillText(`${String(minute).padStart(2,'0')}M`,lx,ly)
   }
  }
  x.textAlign='left';x.font='9px Consolas,monospace'
  x.fillStyle='rgba(180,220,228,.9)';x.fillText('PC4 EXECUTION MANIFOLD',cx-Math.min(w,h)*.52,cy-Math.min(w,h)*.31);x.fillText('15M PHASE',cx+Math.min(w,h)*.28,cy+Math.min(w,h)*.31)
  x.fillStyle='#d8edf3';x.textAlign='center';x.fillText(`${report.points.length} fills · ${report.researchPoints?.length||0}/${report.summary?.researchCount||0} research observations`,cx,22)
  if(!report.points.length){
   x.fillStyle='rgba(86,244,183,.92)';x.font='bold 10px Consolas,monospace';x.fillText('STANDBY · INSTRUMENT FIELD ACTIVE',cx,cy+Math.min(w,h)*.27)
   x.font='11px Consolas,monospace'
  }
  x.textAlign='left'
 }
 const paint=now=>{
  const key=[w,h,canvas.width,report.points.length,report.points.at(-1)?.at||0,report.researchPoints?.length||0,report.researchPoints?.at(-1)?.at||0].join(':')
  const cache=nebulaSceneCache.torus
  if(cache.key!==key){
   paintStatic()
   const x=staticContext
   const researchProjected=(report.researchPoints||[]).map(point=>({point,position:torusPoint(point,{width:w,height:h,rotation})})).sort((a,b)=>a.position.z-b.position.z)
   if(researchProjected.length){
    const researchDots={positive:new Path2D(),negative:new Path2D()}
    for(const {point,position} of researchProjected){
     const radius=Math.max(.75,1.35*position.scale),path=researchDots[point.edge>=0?'positive':'negative']
     path.moveTo(position.x+radius,position.y);path.arc(position.x,position.y,radius,0,Math.PI*2)
    }
    const researchDim=report.points.length?1:.62
    x.fillStyle=`rgba(86,201,255,${.56*researchDim})`;x.fill(researchDots.positive)
    x.fillStyle=`rgba(187,161,255,${.44*researchDim})`;x.fill(researchDots.negative)
   }
   const projected=report.points.map(point=>({point,position:torusPoint(point,{width:w,height:h,rotation})})).sort((a,b)=>a.position.z-b.position.z)
   const chronological=[...projected].sort((a,b)=>a.point.at-b.point.at)
   canvas.torusHits=[...researchProjected.map(item=>({...item,kind:'research'})),...projected.map(item=>({...item,kind:'fill'}))]
   x.lineWidth=1.1
   const dense=projected.length>500
   if(dense){
    x.save();x.globalCompositeOperation='lighter'
    const trails={yes:new Path2D(),no:new Path2D()},trailStride=Math.max(1,Math.ceil(chronological.length/260))
    for(let index=trailStride;index<chronological.length;index+=trailStride){
     const a=chronological[index-trailStride],b=chronological[index],path=trails[a.point.side==='yes'?'yes':'no']
     path.moveTo(a.position.x,a.position.y);path.lineTo(b.position.x,b.position.y)
    }
    x.strokeStyle='rgba(86,244,183,.13)';x.stroke(trails.yes)
    x.strokeStyle='rgba(255,96,126,.13)';x.stroke(trails.no)
    const minorRadius=Math.min(w,h)*.128
    const depthBands=[
     {match:depth=>depth<-.2,alpha:.28,boost:.72,dots:{yes:new Path2D(),no:new Path2D()}},
     {match:depth=>depth>=-.2&&depth<.35,alpha:.62,boost:.94,dots:{yes:new Path2D(),no:new Path2D()}},
     {match:depth=>depth>=.35,alpha:1,boost:1.16,dots:{yes:new Path2D(),no:new Path2D()}},
    ]
    for(const {point,position} of projected){
     const depth=position.z/minorRadius,band=depthBands.find(item=>item.match(depth))
     const radius=Math.max(.9,(2+Math.min(4,point.count*.22))*position.scale*band.boost),path=band.dots[point.side==='yes'?'yes':'no']
     path.moveTo(position.x+radius,position.y);path.arc(position.x,position.y,radius,0,Math.PI*2)
    }
    for(const band of depthBands){
     x.fillStyle=`rgba(86,244,183,${band.alpha})`;x.fill(band.dots.yes)
     x.fillStyle=`rgba(255,96,126,${band.alpha})`;x.fill(band.dots.no)
    }
    x.restore()
   }else{
    for(let index=1;index<chronological.length;index++){
     const a=chronological[index-1],b=chronological[index]
     const trailColor=a.point.side==='yes'?'86,244,183':'255,96,126'
     x.strokeStyle=`rgba(${trailColor},.24)`;x.beginPath();x.moveTo(a.position.x,a.position.y);x.lineTo(b.position.x,b.position.y);x.stroke()
    }
    for(const {point,position} of projected){
     const color=point.side==='yes'?'#56f4b7':'#ff607e'
     const radius=(2.15+Math.min(4.4,point.count*.3))*position.scale
     x.fillStyle=color+'24';x.beginPath();x.arc(position.x,position.y,radius*3.1,0,Math.PI*2);x.fill()
     x.fillStyle=x.shadowColor=color;x.shadowBlur=15
     x.beginPath();x.arc(position.x,position.y,radius,0,Math.PI*2);x.fill();x.shadowBlur=0
    }
   }
   cache.key=key;cache.canvas=staticCanvas
  }
  c.clearRect(0,0,w,h)
  c.drawImage(cache.canvas,0,0,w,h)
  const focus=canvas.torusFocus
  if(focus){
   c.strokeStyle=c.shadowColor=focus.kind==='research'?(focus.point.edge>=0?'#56c9ff':'#bba1ff'):(focus.point.side==='yes'?'#56f4b7':'#ff607e')
   c.shadowBlur=14;c.lineWidth=1.7;c.beginPath();c.arc(focus.position.x,focus.position.y,7,0,Math.PI*2);c.stroke();c.shadowBlur=0
  }
 }
 canvas.onpointermove=e=>{
  let best=null,distance=12
  for(const hit of canvas.torusHits||[]){
   const d=Math.hypot(hit.position.x-e.offsetX,hit.position.y-e.offsetY)
   if(d<distance){best=hit;distance=d}
  }
  canvas.torusFocus=best
  canvas.style.cursor=best?'pointer':'default'
  paint(window.performance.now())
 }
 canvas.onpointerleave=()=>{canvas.torusFocus=null;canvas.style.cursor='default';paint(window.performance.now())}
 canvas.onclick=()=>{
  const hit=canvas.torusFocus
  if(!hit)return
  if(hit.kind==='research'){
   modal(`<h2>PC4 research observation</h2><small>${esc(hit.point.ticker)} · ${esc(hit.point.symbol)} · ${new Date(hit.point.at).toLocaleString()}</small>
    <div class="approvalmeta"><span>yes bid ${usd(hit.point.price)}</span><span>fair ${(hit.point.fairProbability*100).toFixed(1)}%</span><span>edge ${(hit.point.edge*100).toFixed(1)}%</span><span>${hit.point.settledYes?'SETTLED YES':'SETTLED NO'}</span></div>
    <p>${esc(hit.point.model)}. This is a recorded public observation used for walk-forward research, not a fill, order, queue position or live-trading recommendation.</p>`)
   return
  }
  modal(`<h2>PC4 torus fill ${esc(hit.point.id)}</h2><small>${esc(hit.point.ticker)} · ${esc(hit.point.side).toUpperCase()}</small><div class="approvalmeta"><span>count ${esc(String(hit.point.count))}</span><span>price ${usd(hit.point.price)}</span><span>notional ${usd(hit.point.notionalUsd)}</span></div>`)
 }
 paint(window.performance.now())
}
function paintSpiral(canvas){
 const report=nebulaData||{points:[],days:[]}
 const {ctx:c,w,h}=surface(canvas,{maxDpr:1})
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const cx=w/2,cy=h/2
 const projectionDays=Math.max(7,report.days.length)
 const grouped=new Map()
 for(const point of report.points){
  const day=new Date(point.at).toISOString().slice(0,10)
  if(!grouped.has(day))grouped.set(day,[])
  grouped.get(day).push(point)
 }
 const dayRows=report.days.map((day,index)=>({day,index,points:(grouped.get(day.day)||[]).map(point=>({point,position:spiralPoint(point,{width:w,height:h,dayIndex:index,dayCount:projectionDays})}))}))
 const hits=[]
 for(const row of dayRows)for(const item of row.points)hits.push({point:item.point,day:row.day,x:item.position.x,y:item.position.y})
 const staticCanvas=document.createElement('canvas')
 staticCanvas.width=canvas.width;staticCanvas.height=canvas.height
 const staticContext=staticCanvas.getContext('2d')
 staticContext.scale(canvas.width/w,canvas.height/h)
 let staticKey=''
 function paintStatic(){
  const x=staticContext,size=Math.min(w,h),base=size*.17,spacing=Math.min(size*.052,(size*.44-base)/(Math.max(1,projectionDays-1)+.72)),radiusFor=index=>base+index*spacing
  x.clearRect(0,0,w,h)
  x.fillStyle='#03080d';x.fillRect(0,0,w,h)
  const stars=new Path2D()
  for(let star=0;star<96;star++)stars.rect((star*97%997)/997*w,(star*131%991)/991*h,star%11===0?1.7:1,star%11===0?1.7:1)
  x.fillStyle='rgba(134,210,255,.13)';x.fill(stars)
  const core=x.createRadialGradient(cx,cy,0,cx,cy,size*.52)
  core.addColorStop(0,'rgba(86,244,183,.13)');core.addColorStop(.42,'rgba(187,161,255,.075)');core.addColorStop(.68,'rgba(86,201,255,.06)');core.addColorStop(1,'rgba(86,201,255,0)')
  x.fillStyle=core;x.fillRect(0,0,w,h)
  x.lineWidth=.9;x.strokeStyle='rgba(86,201,255,.17)';x.beginPath()
  for(let dayIndex=0;dayIndex<projectionDays;dayIndex++)for(let step=0;step<96;step++){
   const fraction=step/96,angle=-Math.PI/2+fraction*Math.PI*2,radius=base+dayIndex*spacing+fraction*spacing*.72
   const px=cx+Math.cos(angle)*radius,py=cy+Math.sin(angle)*radius;
   (dayIndex||step)?x.lineTo(px,py):x.moveTo(px,py)
  }
  x.stroke()
  x.strokeStyle='rgba(216,237,243,.22)';x.beginPath();x.moveTo(cx,cy-size*.33);x.lineTo(cx,cy-size*.39);x.stroke()
  x.fillStyle='#a9c7d1';x.fillText('MIDNIGHT',cx+6,cy-size*.35)
  for(let guide=0;guide<projectionDays;guide++){
   x.strokeStyle=guide<report.days.length?'rgba(216,237,243,.2)':'rgba(86,201,255,.17)';x.setLineDash(guide<report.days.length?[]:[2,7]);x.beginPath();x.arc(cx,cy,radiusFor(guide),0,Math.PI*2);x.stroke()
  }
  x.setLineDash([])
  for(let hour=0;hour<24;hour++){
   const angle=-Math.PI/2+hour/24*Math.PI*2,inner=size*.14,outer=size*(hour%6===0?.45:.42)
   x.strokeStyle=hour%6===0?'rgba(216,237,243,.2)':'rgba(216,237,243,.085)';x.beginPath();x.moveTo(cx+Math.cos(angle)*inner,cy+Math.sin(angle)*inner);x.lineTo(cx+Math.cos(angle)*outer,cy+Math.sin(angle)*outer);x.stroke()
  }
  x.fillStyle='rgba(180,220,228,.9)';x.font='9px Consolas,monospace';x.textAlign='center'
  for(const [label,angle] of [['00Z',-Math.PI/2],['06Z',0],['12Z',Math.PI/2],['18Z',Math.PI]])x.fillText(label,cx+Math.cos(angle)*size*.47,cy+Math.sin(angle)*size*.47+3)
  x.textAlign='left'
  const densePoints=report.points.length>500,densePaths={yes:new Path2D(),no:new Path2D()},dayLabels=[],labelIndexes=new Set()
  if(dayRows.length){
   let best=0,worst=0
   dayRows.forEach((row,index)=>{
    if(row.day.pnlUsd>dayRows[best].day.pnlUsd)best=index
    if(row.day.pnlUsd<dayRows[worst].day.pnlUsd)worst=index
   })
   for(const index of [0,dayRows.length-1,best,worst])labelIndexes.add(index)
  }
  for(const row of dayRows){
   const color=row.day.pnlUsd>=0?'#56f4b7':'#ff607e'
   x.strokeStyle=color+'aa';x.lineWidth=1.5;x.beginPath()
   x.arc(cx,cy,radiusFor(row.index),0,Math.PI*2);x.stroke()
   if(!densePoints&&row.points.length>1){
    x.lineWidth=1.05;x.strokeStyle=color+'55';x.beginPath()
    row.points.forEach(({position},pointIndex)=>pointIndex?x.lineTo(position.x,position.y):x.moveTo(position.x,position.y))
    x.stroke()
   }
   for(const {point,position} of row.points){
    if(densePoints){const path=densePaths[point.side==='yes'?'yes':'no'];path.moveTo(position.x+2.2,position.y);path.arc(position.x,position.y,2.2,0,Math.PI*2);continue}
    const pointColor=point.side==='yes'?'#56f4b7':'#ff607e',radius=2.15+Math.min(2.7,point.count*.28)
    x.fillStyle=pointColor+'22';x.beginPath();x.arc(position.x,position.y,radius*2.7,0,Math.PI*2);x.fill()
    x.fillStyle=x.shadowColor=pointColor;x.shadowBlur=10
    x.beginPath();x.arc(position.x,position.y,radius,0,Math.PI*2);x.fill();x.shadowBlur=0
   }
   if(labelIndexes.has(row.index)){
    const noon=spiralPoint({at:(Math.floor((row.points[0]?.point.at||Date.now())/86400000)+.5)*86400000},{width:w,height:h,dayIndex:row.index,dayCount:projectionDays})
    dayLabels.push({day:row.day,index:row.index,color,x:noon.x,y:noon.y})
   }
  }
  if(densePoints){
   x.fillStyle='#56f4b7';x.fill(densePaths.yes)
   x.fillStyle='#ff607e';x.fill(densePaths.no)
  }
  if(dayLabels.length){
   const labelX=w-8,laneTop=cy+size*.02,laneBottom=cy+size*.42,gap=14
   x.textAlign='right';x.font='10px Consolas,monospace'
   const lanes=dayLabels.sort((a,b)=>a.index-b.index).map(label=>({...label,targetY:Math.max(laneTop,Math.min(label.y,laneBottom))}))
   let cursor=laneTop
   for(const label of lanes){label.laneY=Math.max(label.targetY,cursor);cursor=label.laneY+gap}
   const overflow=Math.max(0,cursor-gap-laneBottom)
   for(const label of lanes)label.laneY-=overflow
   lanes.forEach(label=>{
    const y=label.laneY,bendX=labelX-76
    x.strokeStyle=label.color+'44';x.lineWidth=.8;x.beginPath();x.moveTo(label.x+3,label.y);x.lineTo(bendX,y-3);x.lineTo(labelX-5,y-3);x.stroke()
    x.fillStyle='rgba(3,8,13,.78)';x.fillRect(labelX-122,y-10,116,13)
    x.fillStyle=label.color;x.fillText(`${label.day.day.slice(5)} ${usd(label.day.pnlUsd)}`,labelX-8,y)
   })
   x.textAlign='left';x.font='11px Consolas,monospace'
  }
  if(!report.days.length){
   x.fillStyle='rgba(86,201,255,.92)';x.font='bold 9px Consolas,monospace';x.textAlign='center';x.fillText('AWAITING FIRST EXECUTION DAY',cx,cy+30)
   x.fillStyle='rgba(137,170,183,.82)';x.font='8px Consolas,monospace';x.fillText('GHOST SCAFFOLD · NO OBSERVED FILLS',cx,cy+42)
   x.textAlign='left';x.font='11px Consolas,monospace'
  }
 }
 const paint=now=>{
  if(!canvas.isConnected)return
  const key=[w,h,canvas.width,report.points.length,report.days.length,report.summary?.realizedPnlUsd||0].join(':')
  const cache=nebulaSceneCache.spiral
  if(cache.key!==key){paintStatic();cache.key=key;cache.canvas=staticCanvas}
  c.clearRect(0,0,w,h)
  c.drawImage(cache.canvas,0,0,w,h)
  const focus=canvas.nebulaFocus
  if(focus){
   c.strokeStyle=c.shadowColor=focus.point.side==='yes'?'#56f4b7':'#ff607e';c.shadowBlur=18;c.lineWidth=2
   c.beginPath();c.arc(focus.x,focus.y,7,0,Math.PI*2);c.stroke();c.shadowBlur=0
  }
  c.textAlign='center'
  c.fillStyle='#eaf6f4';c.font='600 11px Consolas,monospace';c.fillText(`${report.days.length} OBSERVED LOOPS`,cx,cy-5)
  c.fillStyle='#89aab7';c.font='9px Consolas,monospace';c.fillText(`${projectionDays}-LOOP PERSISTENT SCAFFOLD`,cx,cy+10)
  c.textAlign='left';c.font='11px Consolas,monospace'
  canvas.nebulaHits=hits
 }
 canvas.onpointermove=e=>{
  const hits=canvas.nebulaHits||[]
  let best=null,distance=14
  for(const hit of hits){
   const d=Math.hypot(hit.x-e.offsetX,hit.y-e.offsetY)
   if(d<distance){best=hit;distance=d}
  }
  canvas.nebulaFocus=best
  canvas.style.cursor=best?'pointer':'default'
  const probe=$('#spiralprobe')
  if(probe)probe.textContent=best?`${best.day.day} · ${best.point.ticker} · ${best.point.side} ${best.point.count} @ ${usd(best.point.price)} · ${usd(best.point.notionalUsd)} notional`:'Hover or tap a fill to inspect it.'
  paint(window.performance.now())
 }
 canvas.onpointerleave=()=>{canvas.nebulaFocus=null;canvas.style.cursor='default';const probe=$('#spiralprobe');if(probe)probe.textContent='Hover or tap a fill to inspect it.';paint(window.performance.now())}
 canvas.onclick=()=>{
  const hit=canvas.nebulaFocus
  if(!hit)return
  modal(`<h2>PC4 fill ${esc(hit.point.id)}</h2><small>${esc(hit.day.day)} · ${esc(hit.point.ticker)} · ${esc(hit.point.side).toUpperCase()}</small>
   <div class="approvalmeta"><span>count ${esc(String(hit.point.count))}</span><span>price ${usd(hit.point.price)}</span><span>notional ${usd(hit.point.notionalUsd)}</span><span>fee ${usd(hit.point.fee||0)}</span></div>
   <p>Observed at ${new Date(hit.point.at).toLocaleString()}. Daily realized P&amp;L: <b class="${hit.day.pnlUsd>=0?'up':'down'}">${usd(hit.day.pnlUsd)}</b> across ${hit.day.pointCount} fills.</p>`)
 }
 paint(window.performance.now())
}
const artifactColors={
 'policy-version':'#ffbc61','decision-point-snapshot':'#9d8cff','order-intent':'#56c9ff','broker-order-transition':'#56f4b7','broker-position-observation':'#66e6c8','broker-position-instance':'#7dd6a7','market-evidence-snapshot':'#f3e87d','execution-lifecycle-event':'#ff8bd1','reconciliation-event':'#ffbc61','runtime-ownership-event':'#8fe7ff','operator-control-event':'#f47d7d','exit-decision-event':'#ff7189'
}
function artifactTypeColor(type){return artifactColors[type]||'#a8c7d1'}
function artifactPreviewEntries(artifact){
 return Object.entries(artifact?.payloadPreview||{}).filter(([,value])=>value!==null&&value!==undefined&&value!=='').slice(0,8)
}
function artifactPrimaryFact(artifact){
 const first=artifactPreviewEntries(artifact)[0]
 return first?` · ${first[0]} ${first[1]}`:''
}
function artifactTypeMatrix(report){
 const types=[
  ['runtime-ownership-event','ownership','runtime'],
  ['operator-control-event','control','operator'],
  ['policy-version','policy','registry'],
  ['market-evidence-snapshot','market','evidence'],
  ['decision-point-snapshot','decision','lineage'],
  ['order-intent','intent','order'],
  ['broker-order-transition','transition','broker'],
  ['execution-lifecycle-event','lifecycle','execution'],
  ['broker-position-instance','instance','position'],
  ['broker-position-observation','observation','position'],
  ['reconciliation-event','reconcile','fault'],
  ['exit-decision-event','exit','exit']
 ]
 const totals={}
 for(const generation of report.generations||[])for(const [type,count] of Object.entries(generation.artifactTypes||{}))totals[type]=(totals[type]||0)+count
 const latest={}
 const artifactNewer=(candidate,current)=>(candidate.runtimeGeneration||0)!==(current.runtimeGeneration||0)?(candidate.runtimeGeneration||0)>(current.runtimeGeneration||0):(candidate.sequence||0)>(current.sequence||0)
 for(const artifact of report.recentArtifacts||[])if(!latest[artifact.artifactType]||artifactNewer(artifact,latest[artifact.artifactType]))latest[artifact.artifactType]=artifact
 const mirrored=types.reduce((sum,[type])=>sum+(totals[type]||0),0)
 const active=types.filter(([type])=>totals[type]).length
 const tiles=types.map(([type,label,family])=>{
  const count=totals[type]||0
  const artifact=latest[type]
  const state=count?artifact?'live':'bounded':'dormant'
  const detail=count?artifact?`latest seq ${artifact.sequence} · gen ${artifact.runtimeGeneration}`:'outside bounded recent window':'no verified mirror evidence'
  return `<div class="artifacttype ${family} ${state}"><small>${esc(family).toUpperCase()}</small><strong>${esc(label)}</strong><b>${count}</b><span>${esc(detail)}</span><em>${esc(type)}</em></div>`
 }).join('')
 return `<section class="artifacttypes ${active?'live':'dormant'}"><div class="row"><div><h3>Artifact truth constellation</h3><small>VERIFIED TYPE COVERAGE · PASSIVE MIRROR · PRESENCE NEVER PROVES COMPLETE OPERATIONAL TRUTH</small></div><b>${active}/12 types · ${mirrored} artifacts</b></div><div class="artifacttypegrid">${tiles}</div></section>`
}
function runtimeOwnershipPanel(report){
 const recent=[...(report.recentArtifacts||[])].filter(artifact=>artifact.artifactType==='runtime-ownership-event').sort((a,b)=>b.runtimeGeneration-a.runtimeGeneration||b.sequence-a.sequence)
 const mirroredTotal=(report.generations||[]).reduce((sum,generation)=>sum+(generation.artifactTypes?.['runtime-ownership-event']||0),0)
 const generationCount=(report.generations||[]).filter(generation=>generation.artifactTypes?.['runtime-ownership-event']).length
 const cards=recent.slice(0,6).map(artifact=>{
  const preview=artifact.payloadPreview||{}
  const event=preview.event||'unknown'
  const recovery=preview.recovery||'no recovered tail event previewed'
  const metrics=[['event',event],['reason',preview.reasonCode],['broker truth',preview.brokerTruthHealth],['generation',artifact.runtimeGeneration],['sequence',artifact.sequence],['recovery',recovery]].filter(([,value])=>value!==null&&value!==undefined&&value!=='').map(([label,value])=>`<span><small>${label}</small><b>${esc(String(value))}</b></span>`).join('')
  return `<div class="operatorcontrol ownership-${esc(event)}"><div class="operatorcontrolhead"><small>gen ${artifact.runtimeGeneration} · seq ${artifact.sequence}</small><b>${esc(event).toUpperCase()}</b><em>${time(artifact.observedAt)}</em></div><div class="operatorcontrolbody"><strong>${esc(preview.reasonCode||'UNKNOWN START REASON')}</strong><span title="${esc(artifact.artifactId)}">${esc(artifact.streamId)}</span></div><div class="operatorcontrolmetrics">${metrics||'<span><small>ownership facts</small><b>not previewed</b></span>'}</div><small class="operatorhash">verified hash ${esc(artifact.artifactHash.slice(0,14))}… · passive writer capture</small></div>`
 }).join('')
 const emptyText=mirroredTotal?`${mirroredTotal} verified runtime ownership event${mirroredTotal===1?'':'s'} exist outside the bounded recent-artifact window.`:'No verified runtime-ownership artifacts are present in the mirror. Absence of evidence is not evidence that the writer or trading runtime never started, restarted, or owned broker truth.'
 return `<section class="operatorcontrols runtimeownership count-${Math.min(recent.length,3)} ${recent.length?'live':'dormant'}${recent.length===1?' single':''}"><div class="row"><div><h3>Runtime ownership stream</h3><small>VERIFIED START/RESTART LINEAGE · PASSIVE CAPTURE · NEVER ACCOUNT OR BROKER PROOF</small></div><b>${mirroredTotal||0} mirrored · ${generationCount} generations</b></div>${cards||`<div class="operatorcontrolzero"><b>NO RECENT VERIFIED RUNTIME OWNERSHIP</b><p>${emptyText}</p></div>`}</section>`
}
function operatorControlPanel(report){
 const recent=[...(report.recentArtifacts||[])].filter(artifact=>artifact.artifactType==='operator-control-event').sort((a,b)=>String(a.streamId).localeCompare(String(b.streamId))||b.runtimeGeneration-a.runtimeGeneration||b.sequence-a.sequence)
 const mirroredTotal=(report.generations||[]).reduce((sum,generation)=>sum+(generation.artifactTypes?.['operator-control-event']||0),0)
 const cards=recent.slice(0,6).map(artifact=>{
  const preview=artifact.payloadPreview||{}
  const action=preview.action||'unknown'
  const mode=[preview.fromMode,preview.toMode].filter(value=>value!==null&&value!==undefined&&value!=='').join(' → ')||'mode unchanged/not recorded'
  const metrics=[['action',action],['actor',preview.actor],['mode',mode],['entries',preview.entriesPaused===true?'paused':preview.entriesPaused===false?'not paused':null],['automation',preview.automationPaused===true?'paused':preview.automationPaused===false?'not paused':null],['reason',preview.reasonCode],['config',preview.controlConfigHash]].filter(([,value])=>value!==null&&value!==undefined&&value!=='').map(([label,value])=>`<span><small>${label}</small><b>${esc(String(value))}</b></span>`).join('')
  return `<div class="operatorcontrol ${esc(action)}"><div class="operatorcontrolhead"><small>seq ${artifact.sequence} · gen ${artifact.runtimeGeneration}</small><b>${esc(action).toUpperCase()}</b><em>${time(artifact.observedAt)}</em></div><div class="operatorcontrolbody"><strong>${esc(preview.actor||'UNKNOWN ACTOR')}</strong><span title="${esc(preview.controlId||'control id not previewed')}">${esc(preview.controlId||'control id not previewed')}</span></div><div class="operatorcontrolmetrics">${metrics||'<span><small>control facts</small><b>not previewed</b></span>'}</div><small class="operatorhash">verified hash ${esc(artifact.artifactHash.slice(0,14))}… · ${esc(artifact.streamId)}</small></div>`
 }).join('')
 const emptyText=mirroredTotal?`${mirroredTotal} verified operator control${mirroredTotal===1?'':'s'} exist outside the bounded recent-artifact window.`:'No verified operator-control artifacts are present in the mirror. Absence of evidence is not evidence that no control action occurred or that automation was safe.'
 return `<section class="operatorcontrols ${recent.length?'live':'dormant'}${recent.length===1?' single':''}"><div class="row"><div><h3>Operator control stream</h3><small>VERIFIED CONTROL-PLANE TRUTH · PASSIVE CAPTURE · NEVER SAFETY OR PROFIT PROOF</small></div><b>${mirroredTotal||0} mirrored</b></div>${cards||`<div class="operatorcontrolzero"><b>NO RECENT VERIFIED OPERATOR CONTROLS</b><p>${emptyText}</p></div>`}</section>`
}
function policyVersionPanel(report){
 const recent=[...(report.recentArtifacts||[])].filter(artifact=>artifact.artifactType==='policy-version').sort((a,b)=>String(a.streamId).localeCompare(String(b.streamId))||b.runtimeGeneration-a.runtimeGeneration||b.sequence-a.sequence)
 const mirroredTotal=(report.generations||[]).reduce((sum,generation)=>sum+(generation.artifactTypes?.['policy-version']||0),0)
 const cards=recent.slice(0,6).map(artifact=>{
  const preview=artifact.payloadPreview||{}
  const state=preview.registryState||'unknown'
  const version=preview.policyVersion!==null&&preview.policyVersion!==undefined?`v${preview.policyVersion}`:'version unknown'
  const structure=[preview.direction,preview.optionType,preview.expiration].filter(value=>value!==null&&value!==undefined&&value!=='').join(' · ')||'structure not previewed'
  const trigger=[preview.triggerKind,preview.triggerLevel&&`@ ${preview.triggerLevel}`,preview.triggerDirection].filter(value=>value!==null&&value!==undefined&&value!=='').join(' ')
  const invalidation=[preview.invalidationType,preview.invalidationLevel&&`@ ${preview.invalidationLevel}`].filter(value=>value!==null&&value!==undefined&&value!=='').join(' ')
  const metrics=[['version',version],['underlying',preview.underlying],['structure',structure],['legs',preview.structureLegs||preview.legCount],['trigger',trigger],['invalidates',invalidation],['gates',preview.chainGateCount],['confidence',preview.confidence],['approved',preview.approvedBy],['valid through',preview.validThrough]].filter(([,value])=>value!==null&&value!==undefined&&value!=='').map(([label,value])=>`<span><small>${label}</small><b>${esc(String(value))}</b></span>`).join('')
  return `<div class="policyversion ${esc(state)}"><div class="policyversionhead"><small>seq ${artifact.sequence} · gen ${artifact.runtimeGeneration}</small><b>${esc(state).toUpperCase()}</b><em>${time(artifact.observedAt)}</em></div><div class="policyversionbody"><strong>${esc(preview.theoryId||preview.policyId||'UNKNOWN POLICY')}</strong><span title="${esc(preview.policyId||'policy id not previewed')}">${esc(preview.policyId||'policy id not previewed')}</span></div><div class="policyversionmetrics">${metrics||'<span><small>registry facts</small><b>not previewed</b></span>'}</div><small class="policyhash">verified hash ${esc(artifact.artifactHash.slice(0,14))}… · ${esc(artifact.streamId)}</small></div>`
 }).join('')
 const emptyText=mirroredTotal?`${mirroredTotal} verified policy version${mirroredTotal===1?'':'s'} exist outside the bounded recent-artifact window.`:'No verified policy-version artifacts are present in the mirror. Absence of evidence is not evidence that no policy existed, was approved, or was profitable.'
 return `<section class="policyversions ${recent.length?'live':'dormant'}${recent.length===1?' single':''}"><div class="row"><div><h3>Policy version stream</h3><small>VERIFIED REGISTRY TRUTH · PASSIVE CAPTURE · NEVER APPROVAL OR PROFIT PROOF</small></div><b>${mirroredTotal||0} mirrored</b></div>${cards||`<div class="policyversionzero"><b>NO RECENT VERIFIED POLICY VERSIONS</b><p>${emptyText}</p></div>`}</section>`
}
function marketEvidencePanel(report){
 const recent=[...(report.recentArtifacts||[])].filter(artifact=>artifact.artifactType==='market-evidence-snapshot').sort((a,b)=>String(a.streamId).localeCompare(String(b.streamId))||b.runtimeGeneration-a.runtimeGeneration||b.sequence-a.sequence)
 const mirroredTotal=(report.generations||[]).reduce((sum,generation)=>sum+(generation.artifactTypes?.['market-evidence-snapshot']||0),0)
 const cards=recent.slice(0,6).map(artifact=>{
  const preview=artifact.payloadPreview||{}
  const coverage=preview.chainCoverage||'unknown'
  const unknowns=preview.chainUnknowns?`unknowns: ${preview.chainUnknowns}`:'coverage truth previewed'
  const coverageCount=(preview.chainRequested!==null&&preview.chainRequested!==undefined)||(preview.chainReturned!==null&&preview.chainReturned!==undefined)?`${preview.chainReturned??'?'}/${preview.chainRequested??'?'}`:preview.chainCoverage
  const metrics=[['underlying',preview.underlyingPrice],['expiration',preview.expiration],['quotes',preview.quoteCount],['coverage',coverageCount],['freshness',preview.sourceFreshness],['trigger',preview.triggerState],['catalyst',preview.catalystState],['hours',preview.marketHours]].filter(([,value])=>value!==null&&value!==undefined&&value!=='').slice(0,6).map(([label,value])=>`<span><small>${label}</small><b>${esc(String(value))}</b></span>`).join('')
  return `<div class="marketevidence ${esc(coverage)}"><div class="marketevidencehead"><small>seq ${artifact.sequence} · gen ${artifact.runtimeGeneration}</small><b>${esc(coverage).toUpperCase()}</b><em>${time(artifact.observedAt)}</em></div><div class="marketevidencebody"><strong>${esc(preview.symbol||'UNKNOWN SYMBOL')}</strong><span title="${esc(unknowns)}">${esc(unknowns)}</span></div><div class="marketevidencemetrics">${metrics||'<span><small>market facts</small><b>not previewed</b></span>'}</div><small class="markethash">verified hash ${esc(artifact.artifactHash.slice(0,14))}… · ${esc(artifact.streamId)}</small></div>`
 }).join('')
 const emptyText=mirroredTotal?`${mirroredTotal} verified market evidence snapshot${mirroredTotal===1?'':'s'} exist outside the bounded recent-artifact window.`:'No verified market-evidence artifacts are present in the mirror. Absence of evidence is not evidence that market data was unavailable or that any decision was sound.'
 return `<section class="marketevidences ${recent.length?'live':'dormant'}${recent.length===1?' single':''}"><div class="row"><div><h3>Market evidence stream</h3><small>VERIFIED INPUT PROVENANCE · PASSIVE CAPTURE · NEVER DECISION AUTHORITY</small></div><b>${mirroredTotal||0} mirrored</b></div>${cards||`<div class="marketevidencezero"><b>NO RECENT VERIFIED MARKET EVIDENCE</b><p>${emptyText}</p></div>`}</section>`
}
function decisionLineagePanel(report){
 const recent=[...(report.recentArtifacts||[])].filter(artifact=>artifact.artifactType==='decision-point-snapshot').sort((a,b)=>String(a.streamId).localeCompare(String(b.streamId))||b.runtimeGeneration-a.runtimeGeneration||b.sequence-a.sequence)
 const mirroredTotal=(report.generations||[]).reduce((sum,generation)=>sum+(generation.artifactTypes?.['decision-point-snapshot']||0),0)
 const cards=recent.slice(0,6).map(artifact=>{
  const preview=artifact.payloadPreview||{}
  const action=preview.action||'unknown'
  const state=preview.decisionState||'unknown'
  const policy=[preview.policyId,preview.policyVersion!==null&&preview.policyVersion!==undefined?`v${preview.policyVersion}`:null].filter(value=>value!==null&&value!==undefined&&value!=='').join(' ')||'policy not linked'
  const portfolio=[preview.positionCount!==null&&preview.positionCount!==undefined?`${preview.positionCount} positions`:null,preview.openPremiumUsd!==null&&preview.openPremiumUsd!==undefined?`$${preview.openPremiumUsd} open`:null].filter(Boolean).join(' · ')
  const metrics=[['state',state],['action',action],['by',preview.decidedBy],['theory',preview.theoryId],['candidate',preview.candidateId],['policy',policy],['inputs',preview.inputArtifactCount],['evidence',preview.marketEvidenceCount],['memory',preview.memoryCitationCount],['portfolio',portfolio],['override',preview.overrideType]].filter(([,value])=>value!==null&&value!==undefined&&value!=='').map(([label,value])=>`<span><small>${label}</small><b>${esc(String(value))}</b></span>`).join('')
  const reasons=Array.isArray(preview.reasonCodes)?preview.reasonCodes.join(', '):preview.reasonCodes||'no reason code preview'
  return `<div class="decisionlineage ${esc(action)} ${esc(state)}"><div class="decisionlineagehead"><small>seq ${artifact.sequence} · gen ${artifact.runtimeGeneration}</small><b>${esc(state).toUpperCase()}</b><em>${time(artifact.observedAt)}</em></div><div class="decisionlineagebody"><strong>${esc(action).toUpperCase()} · ${esc(preview.theoryId||preview.candidateId||'UNKNOWN CANDIDATE')}</strong><span title="${esc(preview.decisionId||'decision id not previewed')}">${esc(preview.decisionId||'decision id not previewed')} · ${esc(reasons)}</span></div><div class="decisionlineagemetrics">${metrics||'<span><small>lineage facts</small><b>not previewed</b></span>'}</div><small class="decisionhash">verified hash ${esc(artifact.artifactHash.slice(0,14))}… · ${esc(artifact.streamId)}</small></div>`
 }).join('')
 const emptyText=mirroredTotal?`${mirroredTotal} verified decision snapshot${mirroredTotal===1?'':'s'} exist outside the bounded recent-artifact window.`:'No verified decision-point artifacts are present in the mirror. Absence of evidence is not evidence that no decision occurred or that any decision was correct.'
 return `<section class="decisionlineages ${recent.length?'live':'dormant'}${recent.length===1?' single':''}"><div class="row"><div><h3>Decision lineage stream</h3><small>VERIFIED DECISION LINEAGE · PASSIVE CAPTURE · NEVER CORRECTNESS OR PROFIT PROOF</small></div><b>${mirroredTotal||0} mirrored</b></div>${cards||`<div class="decisionlineagezero"><b>NO RECENT VERIFIED DECISIONS</b><p>${emptyText}</p></div>`}</section>`
}
function executionOrderPanel(report){
 const types=new Set(['order-intent','broker-order-transition','execution-lifecycle-event'])
 const recent=[...(report.recentArtifacts||[])].filter(artifact=>types.has(artifact.artifactType)).sort((a,b)=>String(a.streamId).localeCompare(String(b.streamId))||b.runtimeGeneration-a.runtimeGeneration||b.sequence-a.sequence)
 const mirroredTotal=(report.generations||[]).reduce((sum,generation)=>sum+['order-intent','broker-order-transition','execution-lifecycle-event'].reduce((inner,type)=>inner+(generation.artifactTypes?.[type]||0),0),0)
 const cards=recent.slice(0,8).map(artifact=>{
  const preview=artifact.payloadPreview||{}
  const kind=artifact.artifactType==='order-intent'?'intent':artifact.artifactType==='broker-order-transition'?'transition':'lifecycle'
  const state=preview.state||preview.event||preview.positionEffect||'unknown'
  const transition=[preview.previousState,preview.state].filter(value=>value!==null&&value!==undefined&&value!=='').join(' → ')
  const lifecycle=[preview.fromState,preview.toState].filter(value=>value!==null&&value!==undefined&&value!=='').join(' → ')
  const identity=preview.orderIntentId||preview.brokerOrderId||preview.correlationKey||preview.clientOrderId||'unlinked order evidence'
  const metricRows={
   intent:[['kind','intent'],['effect',preview.positionEffect],['qty',preview.quantity],['limit',preview.limitPrice],['max loss',preview.expectedMaxLossUsd],['underlying',preview.underlying],['structure',preview.structure],['legs',preview.legCount],['tif',preview.timeInForce],['decision',preview.decisionId]],
   transition:[['kind','transition'],['state',transition||preview.state],['qty',preview.quantity],['processed',preview.processedQuantity],['pending',preview.pendingQuantity],['limit',preview.limitPrice],['premium',preview.processedPremium],['origin',preview.origin],['source',preview.transitionSource],['unknowns',preview.unknownCount]],
   lifecycle:[['kind','lifecycle'],['event',preview.event],['states',lifecycle],['reason',preview.reasonCode],['inputs',preview.inputArtifactCount],['broker order',preview.brokerOrderId],['details',preview.detailKeys]],
  }
  const metrics=(metricRows[kind]||[]).filter(([,value])=>value!==null&&value!==undefined&&value!=='').map(([label,value])=>`<span><small>${label}</small><b>${esc(String(value))}</b></span>`).join('')
  const reason=Array.isArray(preview.reasonCodes)?preview.reasonCodes.join(', '):preview.reasonCodes||preview.reasonCode||'no reason code preview'
  return `<div class="executionorder ${kind} ${esc(state)}"><div class="executionorderhead"><small>seq ${artifact.sequence} · gen ${artifact.runtimeGeneration}</small><b>${esc(kind).toUpperCase()} · ${esc(state).toUpperCase()}</b><em>${time(artifact.observedAt)}</em></div><div class="executionorderbody"><strong>${esc(identity)}</strong><span>${esc(reason)}</span></div><div class="executionordermetrics">${metrics||'<span><small>execution facts</small><b>not previewed</b></span>'}</div><small class="executionhash">verified hash ${esc(artifact.artifactHash.slice(0,14))}… · ${esc(artifact.streamId)}</small></div>`
 }).join('')
 const emptyText=mirroredTotal?`${mirroredTotal} verified execution artifact${mirroredTotal===1?'':'s'} exist outside the bounded recent-artifact window.`:'No verified order-intent, broker-transition, or lifecycle artifacts are present in the mirror. Absence of evidence is not evidence that no order existed, filled, or failed.'
 return `<section class="executionorders ${recent.length?'live':'dormant'}${recent.length===1?' single':''} count-${Math.min(recent.length,8)}"><div class="row"><div><h3>Execution order lattice</h3><small>VERIFIED EXECUTION TRUTH · PASSIVE CAPTURE · NEVER FILL COMPLETENESS OR PROFIT PROOF</small></div><b>${mirroredTotal||0} mirrored</b></div>${cards||`<div class="executionorderzero"><b>NO RECENT VERIFIED EXECUTION EVIDENCE</b><p>${emptyText}</p></div>`}</section>`
}
function positionTruthPanel(report){
 const types=new Set(['broker-position-instance','broker-position-observation'])
 const recent=[...(report.recentArtifacts||[])].filter(artifact=>types.has(artifact.artifactType)).sort((a,b)=>String(a.streamId).localeCompare(String(b.streamId))||b.runtimeGeneration-a.runtimeGeneration||b.sequence-a.sequence)
 const mirroredTotal=(report.generations||[]).reduce((sum,generation)=>sum+['broker-position-instance','broker-position-observation'].reduce((inner,type)=>inner+(generation.artifactTypes?.[type]||0),0),0)
 const cards=recent.slice(0,8).map(artifact=>{
  const preview=artifact.payloadPreview||{}
  const kind=artifact.artifactType==='broker-position-instance'?'instance':'observation'
  const state=preview.status||preview.coverageState||'unknown'
  const identity=kind==='instance'?[preview.underlying,preview.structure].filter(value=>value!==null&&value!==undefined&&value!=='').join(' · ')||'position instance':`broker observation · ${preview.positionCount??'unknown'} positions`
  const attribution=[preview.openingAttribution,preview.managementAttribution].filter(value=>value!==null&&value!==undefined&&value!=='').join(' / ')
  const metricRows={
   instance:[['kind','instance'],['status',preview.status],['units',preview.units],['cost',preview.costBasisTotal],['origin',preview.origin],['attribution',attribution],['legs',preview.legCount],['opens',preview.openingOrderCount],['closes',preview.closingOrderCount],['policy',preview.policyId],['decision',preview.decisionId],['unknowns',preview.unknownCount]],
   observation:[['kind','observation'],['coverage',preview.coverageState],['returned',preview.returnedPositionCount],['positions',preview.positionCount],['truncated',preview.coverageTruncated===true?'yes':preview.coverageTruncated===false?'no':null],['cursor',preview.nextCursor],['source',preview.source],['retrieved',preview.retrievedAt],['coverage unknowns',preview.coverageUnknownCount],['position unknowns',preview.positionUnknownCount]],
  }
  const metrics=(metricRows[kind]||[]).filter(([,value])=>value!==null&&value!==undefined&&value!=='').map(([label,value])=>`<span><small>${label}</small><b>${esc(String(value))}</b></span>`).join('')
  const detail=kind==='instance'?[preview.positionInstanceId,preview.groupId].filter(value=>value!==null&&value!==undefined&&value!=='').join(' · '):[preview.positionRows,preview.unknownCount?`${preview.unknownCount} top-level unknowns`:null].filter(Boolean).join(' · ')
  return `<div class="positiontruth ${kind} ${esc(state)}"><div class="positiontruthhead"><small>seq ${artifact.sequence} · gen ${artifact.runtimeGeneration}</small><b>${esc(kind).toUpperCase()} · ${esc(state).toUpperCase()}</b><em>${time(artifact.observedAt)}</em></div><div class="positiontruthbody"><strong>${esc(identity)}</strong><span>${esc(detail||'no additional position detail preview')}</span></div><div class="positiontruthmetrics">${metrics||'<span><small>position facts</small><b>not previewed</b></span>'}</div><small class="positionhash">verified hash ${esc(artifact.artifactHash.slice(0,14))}… · ${esc(artifact.streamId)}</small></div>`
 }).join('')
 const emptyText=mirroredTotal?`${mirroredTotal} verified position artifact${mirroredTotal===1?'':'s'} exist outside the bounded recent-artifact window.`:'No verified broker-position artifacts are present in the mirror. Absence of evidence is not evidence that the account is flat or that positions are fully known.'
 return `<section class="positiontruths ${recent.length?'live':'dormant'}${recent.length===1?' single':''} count-${Math.min(recent.length,8)}"><div class="row"><div><h3>Broker position truth</h3><small>VERIFIED POSITION EVIDENCE · PASSIVE CAPTURE · NEVER FLATNESS OR EXPOSURE PROOF</small></div><b>${mirroredTotal||0} mirrored</b></div>${cards||`<div class="positiontruthzero"><b>NO RECENT VERIFIED POSITION EVIDENCE</b><p>${emptyText}</p></div>`}</section>`
}
function reconciliationPanel(report){
 const recent=[...(report.recentArtifacts||[])].filter(artifact=>artifact.artifactType==='reconciliation-event').sort((a,b)=>String(a.streamId).localeCompare(String(b.streamId))||b.runtimeGeneration-a.runtimeGeneration||b.sequence-a.sequence)
 const mirroredTotal=(report.generations||[]).reduce((sum,generation)=>sum+(generation.artifactTypes?.['reconciliation-event']||0),0)
 const cards=recent.slice(0,8).map(artifact=>{
  const preview=artifact.payloadPreview||{}
  const severity=preview.severity||'info'
  const identity=[preview.kind,preview.subjectType].filter(value=>value!==null&&value!==undefined&&value!=='').join(' · ')||'reconciliation event'
  const metrics=[['severity',severity],['resolution',preview.resolutionState],['visible',preview.operatorVisible===true?'yes':preview.operatorVisible===false?'no':null],['subjects',preview.subjectCount],['expected fields',preview.expectedFieldCount],['observed fields',preview.observedFieldCount],['created',preview.createdAt],['resolved',preview.resolvedAt]].filter(([,value])=>value!==null&&value!==undefined&&value!=='').map(([label,value])=>`<span><small>${label}</small><b>${esc(String(value))}</b></span>`).join('')
  const detail=[preview.reconciliationId,preview.subjectRows].filter(value=>value!==null&&value!==undefined&&value!=='').join(' · ')
  const diff=[preview.expectedSummary?`expected ${preview.expectedSummary}`:null,preview.observedSummary?`observed ${preview.observedSummary}`:null].filter(Boolean).join(' · ')
  return `<div class="reconciliationevent ${esc(severity)} ${esc(preview.resolutionState||'open')}"><div class="reconciliationhead"><small>seq ${artifact.sequence} · gen ${artifact.runtimeGeneration}</small><b>${esc(severity).toUpperCase()} · ${esc(preview.resolutionState||'unknown').toUpperCase()}</b><em>${time(artifact.observedAt)}</em></div><div class="reconciliationbody"><strong>${esc(identity)}</strong><span>${esc(detail||'no reconciliation subject preview')}</span><span>${esc(diff||'expected/observed scalar differences not previewed')}</span></div><div class="reconciliationmetrics">${metrics||'<span><small>reconciliation facts</small><b>not previewed</b></span>'}</div><small class="reconciliationhash">verified hash ${esc(artifact.artifactHash.slice(0,14))}… · ${esc(artifact.streamId)}</small></div>`
 }).join('')
 const emptyText=mirroredTotal?`${mirroredTotal} verified reconciliation event${mirroredTotal===1?'':'s'} exist outside the bounded recent-artifact window.`:'No verified reconciliation events are present in the mirror. Absence of events is not evidence that broker truth is internally consistent or safe.'
 return `<section class="reconciliationevents ${recent.length?'live':'dormant'}${recent.length===1?' single':''} count-${Math.min(recent.length,8)}"><div class="row"><div><h3>Reconciliation fault lattice</h3><small>VERIFIED RECONCILIATION TRUTH · PASSIVE CAPTURE · NEVER CONSISTENCY OR SAFETY PROOF</small></div><b>${mirroredTotal||0} mirrored</b></div>${cards||`<div class="reconciliationzero"><b>NO RECENT VERIFIED RECONCILIATION EVIDENCE</b><p>${emptyText}</p></div>`}</section>`
}
function exitDecisionPanel(report){
 const recent=[...(report.recentArtifacts||[])].filter(artifact=>artifact.artifactType==='exit-decision-event').sort((a,b)=>String(a.streamId).localeCompare(String(b.streamId))||b.runtimeGeneration-a.runtimeGeneration||b.sequence-a.sequence)
 const mirroredTotal=(report.generations||[]).reduce((sum,generation)=>sum+(generation.artifactTypes?.['exit-decision-event']||0),0)
 const cards=recent.slice(0,6).map(artifact=>{
  const preview=artifact.payloadPreview||{}
  const decision=preview.decision||'unknown'
  const reason=Array.isArray(preview.reasonCodes)?preview.reasonCodes.join(', '):preview.reasonCodes||'no reason code preview'
  const metrics=[['symbol',preview.symbol],['P&L',preview.pnlPct],['DTE',preview.dte],['limit',preview.proposedLimit],['mode',preview.exitMode]].filter(([,value])=>value!==null&&value!==undefined&&value!=='').map(([label,value])=>`<span><small>${label}</small><b>${esc(String(value))}</b></span>`).join('')
  return `<div class="exitdecision ${esc(decision)}"><div class="exitdecisionhead"><small>seq ${artifact.sequence} · gen ${artifact.runtimeGeneration}</small><b>${esc(decision).toUpperCase()}</b><em>${time(artifact.observedAt)}</em></div><div class="exitdecisionbody"><strong>${esc(preview.symbol||'UNKNOWN SYMBOL')}</strong><span>${esc(reason)}</span></div><div class="exitdecisionmetrics">${metrics||'<span><small>rule inputs</small><b>not previewed</b></span>'}</div><small class="exithash">verified hash ${esc(artifact.artifactHash.slice(0,14))}… · ${esc(artifact.streamId)}</small></div>`
 }).join('')
 const emptyText=mirroredTotal?`${mirroredTotal} verified exit decision${mirroredTotal===1?'':'s'} exist outside the bounded recent-artifact window.`:'No verified exit-decision artifacts are present in the mirror. Absence of evidence is not evidence that no exit occurred.'
 return `<section class="exitdecisions ${recent.length?'live':'dormant'}${recent.length===1?' single':''}"><div class="row"><div><h3>Exit decision stream</h3><small>VERIFIED RULE OUTCOMES · PASSIVE EVIDENCE · NEVER EXECUTION AUTHORITY</small></div><b>${mirroredTotal||0} mirrored</b></div>${cards||`<div class="exitdecisionzero"><b>NO RECENT VERIFIED EXIT DECISIONS</b><p>${emptyText}</p></div>`}</section>`
}
function planProofLabel(artifact){
 const schema=artifact.schema||''
 if(schema.startsWith('edge-lab-verdict/'))return `${schema.split('/')[1]?.replaceAll('-',' ')||'strategy'} replay verdict`
 const schemaLabels={
  'm31-recorder-acceptance/v1':'recorder capture acceptance',
  'm34-chain-timeseries/v1':'options chain time series',
  'grader-eval/frozen20/v1':'frozen grader evaluation',
  'visual-performance/earth/v1':'earth interaction performance',
  'visual-performance/nebula/v1':'nebula visual performance',
  'bliss-kit.m5-2-separate-machine/v1':'Bliss Kit fresh-machine install',
  'strategy-lab.m5-3-separate-machine/v1':'Strategy Lab fresh-machine install'
 }
 if(schemaLabels[schema])return schemaLabels[schema]
 return artifact.file.replace(/^m\d+-?\d*-?/,'').replace(/\.json$/,'').replaceAll('-',' ')||artifact.id
}
function planProofVault(report){
 if(!report)return ''
 const artifacts=report.artifacts||[]
 const cards=artifacts.map((artifact,index)=>{
  const tone=artifact.status==='passing'?'pass':artifact.status==='failing'?'fail':artifact.status==='unreadable'?'fail':artifact.status==='superseded'?'superseded':'observe'
  const summary=(artifact.highlights||[]).join(' · ')||'summary only'
  return `<button class="proofcard ${tone}" data-plan-proof="${index}"><small>${esc(artifact.id)} · ${esc(artifact.status)}</small><b>${esc(planProofLabel(artifact))}</b><span>${artifact.generatedAt?esc(new Date(artifact.generatedAt).toLocaleString()):'no timestamp'}</span><em title="${esc(summary)}">${esc(summary)}</em></button>`
 }).join('')
 return `<section class="proofvault"><div class="proofhead"><div><small>MASTER-PLAN PROOF VAULT</small><b>${report.count||0} machine evidence artifacts</b><span>local validation truth · hosted CI remains separate</span></div><div class="proofstats"><span class="mint">${report.passing||0} passing</span><span class="${report.failing?'red':''}">${report.failing||0} failing</span><span>${report.observing||0} observing</span><span>${report.superseded||0} superseded</span></div></div><div class="proofgrid">${cards||'<small>No machine evidence artifacts are present in this runtime.</small>'}</div></section>`
}
function planProofDetail(index){
 const artifact=planEvidenceData?.artifacts?.[index]
 if(!artifact)return
 modal(`<h2>${esc(artifact.id)} machine evidence</h2><small>${esc(artifact.file)} · ${esc(artifact.schema||'unschemaed local evidence')}</small><div class="approvalmeta"><span class="status ${artifact.status==='passing'?'active':artifact.status==='failing'?'blocked':'pending'}">${esc(artifact.status)}</span>${artifact.passed!==undefined?`<span>${artifact.passed}/${artifact.total??'—'} checks</span>`:''}${artifact.generatedAt?`<span>generated ${esc(new Date(artifact.generatedAt).toLocaleString())}</span>`:''}${artifact.supersededBy?`<span>superseded by ${esc(artifact.supersededBy)}</span>`:''}</div><div class="tracechain">${(artifact.highlights||[]).map(fact=>`<div class="tracechainrow exactevidence"><b>${esc(fact)}</b><small>artifact summary fact</small><em>raw evidence remains local runtime state; this panel is a bounded read-only projection</em></div>`).join('')||'<div class="tracechainrow"><b>NO SUMMARY FACTS</b><small>artifact exists but exposes no standard summary fields</small><em>inspect the runtime artifact directly for detail</em></div>'}</div><p>${artifact.noteCount||0} notes and ${artifact.limitationCount||0} limitations are recorded in the underlying artifact. This vault proves local validation state only; it does not mark hosted CI passed or retire branch protections.</p>`)
}

function unificationPanel(){
 const data=unificationData
 if(!data)return ''
 const inventory=data.inventory||{}
 const verification=data.inventoryVerification||{}
 const reconciliation=data.wwvReconciliation||{}
 const checks=reconciliation.checks||{}
 const migrationState=inventory.migrationState||verification.migrationState||'unknown'
 const passed=reconciliation.passed===true
 const tone=passed?'pass':'fail'
 const stat=(label,value,note)=>`<div class="proofcard ${tone}"><small>${esc(label)}</small><b>${esc(String(value??'—'))}</b><span>${esc(note||'')}</span></div>`
 const shadowRestoreMatchesLatest=data.shadowRestore?.passed===true&&typeof data.shadowRestore?.manifestPath==='string'&&typeof data.backup?.snapshot==='string'&&data.shadowRestore.manifestPath.includes(`/${data.backup.snapshot}/manifest-`)
 const stats=[
  stat('MIGRATION STATE',migrationState,'federated mega-project phase gate'),
  stat('INVENTORY',verification.passed===true?'verified':verification.passed===false?'failing':'unknown',`${verification.mutationSurfaceCount??'—'} mutation surfaces prohibited`),
  stat('WWV RECONCILIATION',passed?'passing':'failing',reconciliation.verifiedAt?`verified ${time(reconciliation.verifiedAt)}`:'no verification timestamp'),
  stat('OPEN POSITIONS',checks.positionCounts?.reconstructedTotal,'reconstructed broker truth'),
  stat('WORKING ORDERS',checks.workingOrderCounts?.positions,'status/positions/ledger cross-check'),
  stat('ORDER LEDGER',checks.orderLedger?.rowCount,'contract-validated broker mutations'),
  stat('ARMED THEORIES',checks.registry?.armedCount,'registry rows in bounded read'),
  stat('SHADOW RESTORE',data.shadowRestore?.passed===true?'passing':data.shadowRestore?.passed===false?'failing':'not rehearsed',`${data.shadowRestore?.verifiedAt?`verified ${time(data.shadowRestore.verifiedAt)}`:'no scratch rehearsal yet'} · ${shadowRestoreMatchesLatest?'current verified snapshot':'not verified for selected restorable snapshot'}${data.backup?.verificationPendingSnapshot?` · verification pending ${data.backup.verificationPendingSnapshot}`:''}`),
  stat('PARALLEL SOAK',data.parallelSoak?.passed===true?'passing':data.parallelSoak?.passed===false?'failing':'not running',data.parallelSoak?.verifiedAt?`verified ${time(data.parallelSoak.verifiedAt)}`:'no soak evidence yet'),
  stat('CONTROL REHEARSAL',data.controlPlaneRehearsal?.passed===true?'shadow passing':data.controlPlaneRehearsal?.passed===false?'failing':'not rehearsed',data.controlPlaneRehearsal?.generatedAt?`generated ${time(data.controlPlaneRehearsal.generatedAt)}`:'no fixture adapter evidence'),
  stat('WATCHER HEALTH',data.watcherHealth?.pass===true?'passing':data.watcherHealth?.pass===false?'failing':'unknown',data.watcherHealth?.generatedAtUtc?`verified ${time(data.watcherHealth.generatedAtUtc)}`:'no watcher audit yet'),
  stat('LATEST BACKUP',data.backup?.state==='present'?data.backup.snapshot:'missing',data.backup?.createdAtUtc?`captured ${time(data.backup.createdAtUtc)}`:'no backup evidence'),
  stat('JOURNAL',data.journal?.state==='present'?data.journal.file:'missing',data.journal?.modifiedAt?`modified ${time(data.journal.modifiedAt)}`:'no journal evidence'),
  stat('COCKPIT VERIFICATION',data.cockpitVerification?.passed===true?'passing':data.cockpitVerification?.passed===false?'failing':'unknown',data.cockpitVerification?.verifiedAt?`verified ${time(data.cockpitVerification.verifiedAt)}`:'no cockpit verification yet')
 ].join('')
 const errors=(reconciliation.errors||[]).map(errorText=>`<div class="line"><small class="negative">RECONCILIATION ERROR</small> ${esc(errorText)}</div>`).join('')
 const warnings=(reconciliation.warnings||[]).map(warning=>`<div class="line"><small class="gold">WARNING</small> ${esc(warning)}</div>`).join('')
 const parallelErrors=(data.parallelSoak?.errors||[]).map(errorText=>`<div class="line"><small class="negative">PARALLEL SOAK ERROR</small> ${esc(errorText)}</div>`).join('')
 const parallelWarnings=(data.parallelSoak?.warnings||[]).map(warning=>`<div class="line"><small class="gold">PARALLEL SOAK WARNING</small> ${esc(warning)}</div>`).join('')
 const shadowErrors=(data.shadowRestore?.errors||[]).map(errorText=>`<div class="line"><small class="negative">SHADOW RESTORE ERROR</small> ${esc(errorText)}</div>`).join('')
 const shadowWarnings=(data.shadowRestore?.warnings||[]).map(warning=>`<div class="line"><small class="gold">SHADOW RESTORE WARNING</small> ${esc(warning)}</div>`).join('')
 const evidence=reconciliation.evidence||{}
 const fmtMoney=value=>value==null?'—':`$${Number(value).toFixed(Math.abs(Number(value))>=10?0:2)}`
 const spreadRows=(evidence.spreads||[]).slice(0,5).map(row=>`<div class="line row"><div><b>${esc(row.symbol||'?')} ${esc(String(row.longStrike??'?'))}/${esc(String(row.shortStrike??'?'))} ${esc(row.optionType||'')} spread ×${esc(String(row.units??'?'))}</b><br><small>${esc(row.theoryId||'unattributed')} · cost ${fmtMoney(row.costBasisPerUnit)} · mark ${fmtMoney(row.valuePerUnit)} · pnl ${row.pnlPct==null?'—':`${Number(row.pnlPct).toFixed(1)}%`} · dte ${esc(String(row.dte??'—'))}</small></div></div>`).join('')
 const theoryRows=(evidence.armedTheories||[]).filter(row=>row.state==='armed').slice(0,8).map(row=>`<div class="line row"><div><b>${esc(row.theoryId||'?')} ${esc(row.underlying||'')} ${esc(row.direction||'')}</b><br><small>v${esc(String(row.version??'?'))} · confidence ${row.confidence==null?'—':`${Math.round(Number(row.confidence)*100)}%`} · ${row.updatedAt?esc(time(row.updatedAt)):'no update timestamp'}</small></div></div>`).join('')
 const orderRows=(evidence.recentOrders||[]).slice(0,6).map(row=>`<div class="line row"><div><b>${esc(row.underlying||'?')} ${esc(row.strategy||'order')} ×${esc(String(row.quantity??'?'))}</b><br><small>${esc(row.status||'unknown')} · ${esc(row.mode||'unknown')} · ${esc(row.theoryId||'no theory')} · premium ${fmtMoney(row.processedPremiumUsd??row.estimatedPremiumUsd)}</small></div></div>`).join('')
 const brokerTruth=`<h3>Broker truth snapshot</h3><div class="evidencegrid"><section><h4>Open reconstructed positions</h4>${spreadRows||'<small>No open reconstructed positions.</small>'}</section><section><h4>Armed registry theories</h4>${theoryRows||'<small>No armed theories in bounded read.</small>'}</section><section><h4>Recent broker mutations</h4>${orderRows||'<small>No order ledger rows in bounded read.</small>'}</section></div>`
 const watcherErrors=[...(data.watcherHealth?.processIssues?Object.keys(data.watcherHealth.processIssues).map(name=>`${name} process issue`):[]),...(data.watcherHealth?.freshnessIssues?Object.keys(data.watcherHealth.freshnessIssues).map(name=>`${name} freshness issue`):[])].map(errorText=>`<div class="line"><small class="negative">WATCHER HEALTH ERROR</small> ${esc(errorText)}</div>`).join('')
 const cockpitErrors=(data.cockpitVerification?.errors||[]).map(errorText=>`<div class="line"><small class="negative">COCKPIT VERIFICATION ERROR</small> ${esc(errorText)}</div>`).join('')
 const phases=(inventory.phases||[]).map(phase=>`<div class="line row"><div><b>${esc(phase.id)}</b> <span class="status ${phase.state==='passed'?'active':phase.state==='in-progress'?'pending':'blocked'}">${esc(phase.state)}</span><br><small>${esc(phase.name)} · rollback: ${esc(phase.rollback||'missing')}</small></div></div>`).join('')
 return `<section class="proofvault unificationpanel"><div class="proofhead"><div><small>WWV + BLISS LIVE MIGRATION</small><b>${esc(migrationState)}</b><span>${esc(data.authorityBoundary||'authority boundary unavailable')}</span></div><div class="proofstats"><span class="${passed?'mint':'red'}">${passed?'reconciled':'not reconciled'}</span><span>${esc(data.migrationDoc||'migration runbook missing')}</span></div></div><div class="proofgrid">${stats}</div>${errors}${warnings}${shadowErrors}${shadowWarnings}${parallelErrors}${parallelWarnings}${watcherErrors}${cockpitErrors}${brokerTruth}<h3>Migration phases</h3>${phases||'<small>No phase inventory loaded.</small>'}</section>`
}



function researchCount(index,kind){return (index?.files||[]).filter(file=>file.kind===kind&&!file.state).length}
function researchResultsHtml(rows){
 return (rows||[]).map(row=>`<button class="researchhit" data-research-file="${esc(row.kind)}|${esc(row.path)}"><b>${esc(row.title||row.path)}</b><small>${esc(row.kind)} · ${esc(row.path)} · ${row.mtime?esc(new Date(row.mtime).toLocaleString()):'no timestamp'}</small>${row.snippet?`<em>${esc(row.snippet)}</em>`:row.preview?`<em>${esc(row.preview)}</em>`:''}</button>`).join('')||'<p class="payloadnote">No replicated research files match.</p>'
}
function researchBrowser(index){
 const files=(index?.files||[]).filter(file=>file.path&&!file.state).sort((a,b)=>String(b.mtime||'').localeCompare(String(a.mtime||'')))
 return `<section class="card wide researchpack"><h2>Research, journal &amp; theory parity</h2><small>${files.length||0} replicated markdown files · journal ${researchCount(index,'journal')} · theories ${researchCount(index,'theory')} · notes ${researchCount(index,'note')} · ${index?.generatedAtUtc?time(index.generatedAtUtc):'no replication timestamp'}</small><form id="researchsearch" class="researchsearch"><input name="q" data-focus-key="research-query" placeholder="Search XLE, LPR, crypto, sizing, migration…" maxlength="120"><button class="primary">Search replicated evidence</button></form><div id="researchout" data-preserve-scroll="researchout">${researchResultsHtml(files.slice(0,8))}</div><small class="payloadnote">Files are read-only public-repo markdown replicated by credentialed desk_sync; runtime databases, credentials, and token material are outside this boundary.</small></section>`
}

function migrationApprovalPanel(report={}){
 const approvalRow=row=>{
  const expired=Date.parse(row.expiresAt||'')<=Date.now()
  const valid=row.status==='approved'&&!expired
  const actionable=row.status==='pending'&&!expired
  const statusLabel=row.status==='pending'&&expired?'expired':row.status||'unknown'
  const decisionButtons=actionable?`<div class="approvalactions"><button class="tag layer" data-decision-packet="${esc(row.decisionPacketSha256||'unbound')}">Read exact packet</button><button class="primary" data-approve="${esc(row.id)}">Approve after reading packet</button><button class="danger" data-reject="${esc(row.id)}">Reject</button></div>`:''
  return `<div class="line row"><div><b>${esc(row.title||row.actionRef||row.id)}</b> <span class="status ${valid?'active':actionable?'pending':'blocked'}">${esc(statusLabel)}</span><br><small>${esc(row.actionRef||'no action ref')} · requested ${time(row.requestedAt)} · expires ${time(row.expiresAt)}${row.decision?` · ${esc(row.decision.decision)} by ${esc(row.decision.operator)}`:''}${row.decisionPacketSha256?` · packet ${esc(row.decisionPacketSha256.slice(0,12))}`:' · packet unbound'}</small></div>${decisionButtons}</div>`
 }
 const allApprovalRows=report.approvals||[]
 const activeRows=allApprovalRows.filter(row=>{
  const expired=Date.parse(row.expiresAt||'')<=Date.now()
  return !expired&&(row.status==='pending'||row.status==='approved')
 }).slice(0,6).map(approvalRow).join('')
 const inactiveRows=allApprovalRows.filter(row=>{
  const expired=Date.parse(row.expiresAt||'')<=Date.now()
  return expired||!['pending','approved'].includes(row.status)
 }).slice(0,12).map(approvalRow).join('')
 const inactiveCount=allApprovalRows.filter(row=>{
  const expired=Date.parse(row.expiresAt||'')<=Date.now()
  return expired||!['pending','approved'].includes(row.status)
 }).length
 const approved=(report.validApproved||[]).length
 const limited=(report.validApproved||[]).find(row=>row.actionRef==='migration-cutover:limited-control-plane')
 const executorAvailable=report.boundedProductionExecutor?.state==='available-approval-gated'
 const scopeButton=(scope,label)=>`<button class="tag layer" data-migration-review="${esc(scope)}">${esc(label)}</button>`
 const taskButtons=limited&&executorAvailable?`<button class="tag layer" data-control-task="research" data-approval-id="${esc(limited.id)}">Run approved research task</button><button class="tag layer" data-control-task="evidence" data-approval-id="${esc(limited.id)}">Run approved evidence check</button><button class="tag layer" data-control-task="backup" data-approval-id="${esc(limited.id)}">Run approved backup export</button><button class="tag layer" data-control-task="refresh" data-approval-id="${esc(limited.id)}">Run approved desk refresh</button><button class="tag layer" data-control-task="rotate" data-approval-id="${esc(limited.id)}">Rotate approved server log</button><button class="tag layer" data-control-task="restartwatch" data-approval-id="${esc(limited.id)}">Restart approved desk sync</button>`:'<small>No unexpired approved limited-control-plane decision is available, so bounded task execution is disabled.</small>'
 const executorBoundary=report.boundedProductionExecutor?.boundary||'boundary unavailable'
 const exactScopeLine=`<div class="line"><b>Exact limited-control-plane scope</b><br><small><span class="status active">ALLOWED ONLY WITH MATCHING UNEXPIRED APPROVAL</span> ${esc((report.boundedProductionExecutor?.actions||[]).join(' · ')||'no bounded actions exposed')}<br><span class="status blocked">ALWAYS BLOCKED HERE</span> broker orders/cancels/exits · autonomy · broad process control · restore authority · credentials/secrets · production database mutation · execution migration promotion<br><span class="status pending">DECISION SEQUENCE</span> read the exact hash-bound packet first, then approve or reject before expiry; doing nothing expires safely. Executor boundary: ${esc(executorBoundary)}</small></div>`
 return `<section class="card wide migrationapproval"><h2>Live-cutover operator approval gate</h2><small>${approved} unexpired approved migration decision${approved===1?'':'s'} · standing production control ${report.productionControlEnabled?'ENABLED':'disabled'} · execution migration ${report.executionMigrationPromoted?'PROMOTED':'not promoted'} · bounded mailbox/evidence executor ${executorAvailable?'approval-gated':'unavailable'}</small><div class="approvalchain"><span>FILE REVIEW</span><i></i><span>OPERATOR DECIDES</span><i></i><span>SEALED CORPUS</span><i></i><span>EXECUTOR CHECKS</span></div><p>No approval row currently promotes anything. Filing a review creates a 30-minute sealed decision request only; the approvals inbox must still approve or reject it. The bounded non-broker mailbox/evidence executor already refuses action without the exact matching unexpired limited-control-plane approval; broader production executors must enforce the same boundary before they exist.</p><div class="approvalactions">${scopeButton('limited-control-plane','File limited control-plane review')}${scopeButton('execution-control-plane','File execution migration review')}<a class="tag layer" href="#approvals">Open approval inbox</a></div><div class="approvalactions">${taskButtons}</div>${exactScopeLine}<div class="line"><small class="negative">NO LIVE CONTROL AUTHORITY</small> exact unexpired approval is only decision evidence for bounded non-broker tasks; broker orders, autonomy, broad process control, restore authority, and execution migration remain blocked.</div><div class="scroll">${activeRows||'<small>No active migration-cutover approval requests. Expired/rejected history is collapsed below.</small>'}</div>${inactiveCount?`<details class="unifiedmarkdown"><summary>Expired/rejected migration review history (${inactiveCount})</summary><div class="scroll">${inactiveRows}</div></details>`:''}<small class="payloadnote">Required understanding remains explicit: scanner/theory/quant outputs are evidence, exactly one broker writer is mandatory, truth failure freezes new risk rather than blind-liquidating, and automation enablement is a separate decision.</small></section>`
}


function wwvEntityColor(entity){
 const palette=['#87efc0','#81bdf7','#f7ba7c','#df8c88','#ece5ad','#bba1ff','#56c9ff','#ff8ab7']
 const key=String(entity?.kind||entity?.pluginId||'entity')
 let hash=0
 for(const char of key)hash=(hash*31+char.charCodeAt(0))>>>0
 return palette[hash%palette.length]
}
const WWV_GEO_REGIONS={
 global:{label:'Global',focus:null},
 americas:{label:'Americas',lat:[-60,75],lon:[-170,-30],focus:{lat:18,lon:-92,zoom:1.25}},
 europe:{label:'Europe',lat:[34,72],lon:[-25,45],focus:{lat:52,lon:12,zoom:1.45}},
 mena:{label:'MENA',lat:[10,45],lon:[-20,65],focus:{lat:27,lon:32,zoom:1.45}},
 asiaPacific:{label:'Asia',lat:[0,75],lon:[55,180],focus:{lat:34,lon:108,zoom:1.35}},
 africa:{label:'Africa',lat:[-38,37],lon:[-20,55],focus:{lat:4,lon:20,zoom:1.35}},
 oceania:{label:'Oceania',lat:[-50,5],lon:[105,180],focus:{lat:-25,lon:145,zoom:1.45}},
 arctic:{label:'Arctic',lat:[60,90],lon:[-180,180],focus:{lat:72,lon:-35,zoom:1.12}},
}
function wwvGeoRegionMatch(entity,regionId='global'){
 const spec=WWV_GEO_REGIONS[regionId]||WWV_GEO_REGIONS.global
 if(!spec.lat)return true
 const lat=Number(entity.latitude),lon=Number(entity.longitude)
 return Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=spec.lat[0]&&lat<=spec.lat[1]&&lon>=spec.lon[0]&&lon<=spec.lon[1]
}
function wwvEntityDetail(entity){
 const lat=Number(entity.latitude),lon=Number(entity.longitude)
 return {
  id:entity.entityId,
  title:entity.label||entity.entityId||'unnamed WWV entity',
  city:entity.pluginId||'WWV plugin',
  source:entity.pluginId||'WWV',
  severity:entity.severity,
  theme:entity.kind||'entity',
  coords:[lon,lat],
  date:entity.timestamp,
  entityId:entity.entityId,
  kind:entity.kind,
  facts:{...(entity.course!=null?{course:entity.course}:{}),...(entity.speed!=null?{speed:entity.speed}:{}),...(entity.facts||{})},
  track:entity.track||null,
  projection:entity.projection||'Native bounded WWV projection row'
 }
}
function wwvUpstreamEntityDetail(row){
 const lat=Number(row.latitude),lon=Number(row.longitude)
 return {
  id:row.id,
  title:row.name||row.label||row.id||'unnamed WWV entity',
  city:row.pluginId||'WWV upstream',
  source:row.pluginId||'WWV',
  severity:row.severity??row.properties?.severity,
  theme:row.kind||row.properties?.theme||'entity',
  coords:[lon,lat],
  date:row.timestamp,
  entityId:row.id,
  kind:row.kind,
  facts:row.properties||{},
  projection:'Live upstream WWV read-only search result',
 }
}
function wwvGeoReferenceTime(){
 return Date.now()+Number(wwvGeoPlayback?wwvGeoPlaybackOffset:0)*3600e3
}
function wwvGeoKindSelection(){
 if(wwvGeoKind==='all')return new Set()
 return new Set(String(wwvGeoKind).split(',').map(kind=>kind.trim()).filter(Boolean))
}
function wwvGeoPluginSelection(){
 if(wwvGeoPlugin==='all')return new Set()
 return new Set(String(wwvGeoPlugin).split(',').map(plugin=>plugin.trim()).filter(Boolean))
}
function wwvGeoEnsureLayerCatalog(){
 if(wwvGeoLayerCatalogState==='loading'||wwvGeoLayerCatalogState==='ready'||Date.now()<wwvGeoLayerCatalogNextAttempt)return
 wwvGeoLayerCatalogState='loading'
 fetch('/wwv/api/entities/summary').then(r=>r.ok?r.json():Promise.reject(Error(`WWV layer summary HTTP ${r.status}`))).then(result=>{
  wwvGeoLayerCounts=result.layers||{}
  wwvGeoLayerCatalogState='ready'
  wwvGeoLayerCatalogError=''
 }).catch(err=>{
  wwvGeoLayerCatalogState='unavailable'
  wwvGeoLayerCatalogNextAttempt=Date.now()+10*60*1000
  wwvGeoLayerCatalogError=err.message||'layer catalog unavailable'
 }).finally(()=>render())
}
function wwvGeoResolvePlugin(query){
 const counts=wwvGeoLayerCounts||{}
 const ids=Object.keys(counts)
 const q=String(query||'').trim().toLowerCase()
 if(!q)return ''
 const exact=ids.find(id=>id.toLowerCase()===q)
 if(exact)return exact
 const starts=ids.filter(id=>id.toLowerCase().startsWith(q))
 const includes=ids.filter(id=>id.toLowerCase().includes(q))
 const ranked=(starts.length?starts:includes).sort((a,b)=>(Number(counts[b])||0)-(Number(counts[a])||0)||a.localeCompare(b))
 return ranked[0]||''
}
function wwvGeoEnsureTrackHistory(){
 const evidence=unifiedDashboardData?.evidence?.geoTrackHistory
 if(!evidence?.generatedAtUtc)return
 const cached=window.__wwvGeoTrackHistoryCache
 const cacheFresh=cached?.generatedAtUtc&&Math.abs(Date.parse(cached.generatedAtUtc)-Date.parse(evidence.generatedAtUtc))<2*60*1000
 if(cacheFresh||window.__wwvGeoTrackHistoryPromise)return
 window.__wwvGeoTrackHistoryPromise=api('unification-geo-track-history').then(result=>{
  window.__wwvGeoTrackHistoryCache=result
 }).catch(err=>{window.__wwvGeoTrackHistoryError=err.message||'track history fetch failed'}).finally(()=>{
  window.__wwvGeoTrackHistoryPromise=null
  render()
 })
}
function wwvGeoTrackRecord(entityId){
 return window.__wwvGeoTrackHistoryCache?.entities?.[entityId]||null
}
function wwvGeoTrackPointAt(entityId,cutoff){
 const points=(wwvGeoTrackRecord(entityId)?.points||[]).slice().sort((a,b)=>Date.parse(a.timestamp||0)-Date.parse(b.timestamp||0))
 let chosen=null
 for(const point of points){
  const ts=Date.parse(point.timestamp||'')
  if(!Number.isFinite(ts)||ts>cutoff)break
  chosen={...point,ts}
 }
 return chosen
}
function wwvGeoTrackDistanceKm(points){
 let total=0
 for(let index=1;index<(points||[]).length;index++){
  const a=points[index-1],b=points[index]
  const lat1=Number(a.lat)*Math.PI/180,lat2=Number(b.lat)*Math.PI/180
  const dlat=lat2-lat1,dlon=(Number(b.lon)-Number(a.lon))*Math.PI/180
  const h=Math.sin(dlat/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dlon/2)**2
  total+=6371*2*Math.asin(Math.min(1,Math.sqrt(h)))
 }
 return total
}
function wwvGeoMovingTrackRows(limit=8){
 const entities=window.__wwvGeoTrackHistoryCache?.entities||{}
 return Object.entries(entities).map(([entityId,record])=>{
  const points=record?.points||[]
  return {entityId,record,points,distanceKm:wwvGeoTrackDistanceKm(points)}
 }).filter(row=>row.points.length>1&&row.distanceKm>0.05).sort((a,b)=>b.distanceKm-a.distanceKm||b.points.length-a.points.length).slice(0,limit)
}
function wwvGeoTrackFallbackEntity(entityId){
 const record=wwvGeoTrackRecord(entityId)
 const latest=record?.points?.at(-1)
 if(!record||!latest)return null
 return wwvEntityDetail({
  entityId,
  label:record.label||entityId,
  kind:record.kind||'entity',
  pluginId:record.pluginId||'WWV',
  latitude:latest.lat,
  longitude:latest.lon,
  timestamp:latest.timestamp,
  facts:{nativeTrack:'bounded rolling replication track',...(latest.course!=null?{course:latest.course}:{}),...(latest.speed!=null?{speed:latest.speed}:{}),trackPointCount:record.points.length},
  track:record,
 })
}
function wwvGeoCameraFocus(){
 const regionFocus=WWV_GEO_REGIONS[wwvGeoRegion]?.focus||null
 if(!wwvGeoFollowEntityId)return regionFocus
 const record=wwvGeoTrackRecord(wwvGeoFollowEntityId)
 const latest=record?.points?.at(-1)
 if(latest&&Number.isFinite(Number(latest.lat))&&Number.isFinite(Number(latest.lon))){
  return {lat:Number(latest.lat),lon:Number(latest.lon),zoom:1.85,entityId:wwvGeoFollowEntityId,label:record.label||wwvGeoFollowEntityId,source:'native rolling track'}
 }
 const entity=wwvGeoEntityById(wwvGeoFollowEntityId)
 const lat=Number(entity?.latitude),lon=Number(entity?.longitude)
 if(Number.isFinite(lat)&&Number.isFinite(lon))return {lat,lon,zoom:1.85,entityId:wwvGeoFollowEntityId,label:entity.label||entity.entityId||wwvGeoFollowEntityId,source:'current replicated position'}
 return regionFocus
}
function wwvGeoFollowEntity(entityId){
 wwvGeoFollowEntityId=String(entityId||'')
 const focus=wwvGeoCameraFocus()
 if(wwvGeoFollowEntityId&&focus?.entityId===wwvGeoFollowEntityId)document.querySelector('#wwvminiearth')?.__earthGlApi?.focus?.(focus.lat,focus.lon,focus.zoom)
 render()
}
function wwvGeoReleaseFollow(){
 wwvGeoFollowEntityId=''
 document.querySelector('#wwvminiearth')?.__earthGlApi?.reset?.()
 render()
}
function wwvGeoEntityMatches(entity){
 return wwvGeoRegionMatch(entity,wwvGeoRegion)&&(wwvGeoKind==='all'||wwvGeoKindSelection().has(entity.kind||'unknown'))&&(wwvGeoPlugin==='all'||wwvGeoPluginSelection().has(entity.pluginId||'unknown'))&&(!wwvGeoQuery||String(entity.label||entity.entityId||'').toLowerCase().includes(wwvGeoQuery.toLowerCase()))&&(()=>{
  if(wwvGeoPlayback){
   const cutoff=wwvGeoReferenceTime()
   const trailingHours=wwvGeoAge==='all'?24:Number(wwvGeoAge)
   const trackPoint=wwvGeoTrackPointAt(entity.entityId,cutoff)
   if(trackPoint)return cutoff-trackPoint.ts<=trailingHours*3600e3
   const ts=Date.parse(entity.timestamp||'')
   if(!Number.isFinite(ts))return false
   return ts<=cutoff&&cutoff-ts<=trailingHours*3600e3
  }
  if(wwvGeoAge==='all')return true
  const ts=Date.parse(entity.timestamp||'')
  if(!Number.isFinite(ts))return false
  return ts<=Date.now()&&Date.now()-ts<=Number(wwvGeoAge)*3600e3
 })()
}
function wwvGeoIndexEntities(){
 const evidence=unifiedDashboardData?.evidence?.geoEntityIndex
 if(!evidence)return []
 if(Array.isArray(evidence.entities))return evidence.entities
 const cached=window.__wwvGeoEntityIndexCache
 const cacheAge=cached?.generatedAtUtc&&evidence.generatedAtUtc?Math.abs(Date.parse(cached.generatedAtUtc)-Date.parse(evidence.generatedAtUtc)):Number.POSITIVE_INFINITY
 if(cached?.entities?.length&&cacheAge<10*60*1000){
  evidence.entities=cached.entities
  evidence.indexGeneratedAtUtc=cached.generatedAtUtc
  return evidence.entities
 }
 if(!window.__wwvGeoEntityIndexPromise){
  window.__wwvGeoEntityIndexPromise=api('unification-geo-entity-index').then(result=>{
   window.__wwvGeoEntityIndexCache=result
   const current=unifiedDashboardData?.evidence?.geoEntityIndex
   if(current?.generatedAtUtc&&Math.abs(Date.parse(current.generatedAtUtc)-Date.parse(result.generatedAtUtc))<10*60*1000){
    current.entities=result.entities||[]
    current.indexGeneratedAtUtc=result.generatedAtUtc
   }
  }).catch(err=>{window.__wwvGeoEntityIndexError=err.message||'geo index fetch failed'}).finally(()=>{
   window.__wwvGeoEntityIndexPromise=null
   render()
  })
 }
 if(cached?.entities?.length){
  evidence.entities=cached.entities
  evidence.indexGeneratedAtUtc=cached.generatedAtUtc
  evidence.indexRefresh='refreshing'
  return evidence.entities
 }
 return []
}
function wwvGeoFiltersActive(){
 return wwvGeoPlayback||wwvGeoRegion!=='global'||wwvGeoKind!=='all'||wwvGeoPlugin!=='all'||wwvGeoAge!=='all'||Boolean(wwvGeoQuery)
}
function wwvGeoDrilldownRows(geoEntities={}){
 const projected=geoEntities.entities||[]
 if(!wwvGeoFiltersActive())return projected
 const indexRows=wwvGeoIndexEntities()
 if(!indexRows.length)return projected
 return indexRows
}
function wwvGeoEntityById(entityId){
 const projected=unifiedDashboardData?.evidence?.geoEntities?.entities||[]
 const curated=projected.find(row=>row.entityId===entityId)
 if(curated)return curated
 return wwvGeoIndexEntities().find(row=>row.entityId===entityId)
}
function wwvGeoDensityRows(detailRows){
 if(wwvGeoFiltersActive())return []
 const indexRows=wwvGeoIndexEntities()
 if(!indexRows.length)return []
 const detailIds=new Set((detailRows||[]).map(row=>row.entity?.entityId).filter(Boolean))
 const candidates=indexRows.filter(entity=>{
  const lat=Number(entity.latitude),lon=Number(entity.longitude)
  return entity.entityId&&!detailIds.has(entity.entityId)&&Number.isFinite(lat)&&Number.isFinite(lon)&&wwvGeoEntityMatches(entity)
 })
 if(!candidates.length)return []
 let cellDeg=2
 let groups=new Map()
 for(const candidateDeg of [2,3,4,6,9]){
  cellDeg=candidateDeg
  groups=new Map()
  for(const entity of candidates){
   const lat=Number(entity.latitude),lon=Number(entity.longitude)
   const key=`${Math.floor((lat+90)/cellDeg)}:${Math.floor((lon+180)/cellDeg)}`
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(entity)
  }
  if(groups.size<=840)break
 }
 return Array.from(groups.entries()).map(([key,members],index)=>{
  const lat=members.reduce((sum,entity)=>sum+Number(entity.latitude),0)/members.length
  const lon=members.reduce((sum,entity)=>sum+Number(entity.longitude),0)/members.length
  const kindCounts={}
  for(const entity of members)kindCounts[entity.kind||'unknown']=(kindCounts[entity.kind||'unknown']||0)+1
  const dominantKind=Object.entries(kindCounts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0]||'entity'
  const shownMembers=members.slice().sort((a,b)=>(Number(b.severity)||0)-(Number(a.severity)||0)||String(b.timestamp||'').localeCompare(String(a.timestamp||''))).slice(0,12).map(member=>wwvEntityDetail({...member,projection:'Lightweight service-index member of an aggregate density cell; live detail enrichment loads read-only on selection'}))
  const entity=wwvEntityDetail({
   entityId:`density-cell:${key}`,
   label:`${members.length} lightweight entit${members.length===1?'y':'ies'} in one bounded density cell`,
   kind:dominantKind,
   pluginId:'multiple-sources',
   latitude:lat,
   longitude:lon,
   timestamp:members.map(row=>row.timestamp).filter(Boolean).sort().at(-1),
   facts:{densityCellEntities:members.length,cellDegrees:cellDeg,dominantKind,shownMembers:shownMembers.length,representation:'aggregate lightweight-index density cell'},
   projection:'Aggregated bounded lightweight service-index density cell; every non-curated candidate is represented once, with up to 12 highest-severity member rows expandable for individual read-only drilldown'
  })
  entity.members=shownMembers
  return {entity,index:-1-index,lat:lat*Math.PI/180,lon:lon*Math.PI/180,color:wwvEntityColor({kind:dominantKind,pluginId:'multiple-sources'}),densityOnly:true,densityCount:members.length}
 })
}

function wwvGeoRenderRows(geoEntities={}){
 const projected=geoEntities.entities||[]
 const detailById=new Map(projected.map(entity=>[entity.entityId,entity]))
 let rows=wwvGeoDrilldownRows(geoEntities).filter(entity=>wwvGeoEntityMatches(entity))
 if(rows.length>600){
  const query=(wwvGeoQuery||'').toLowerCase()
  rows=rows.map(entity=>{
   const ageHours=(wwvGeoReferenceTime()-Date.parse(entity.timestamp||0))/3600e3
   const exact=query&&String(entity.label||'').toLowerCase().includes(query)?2:0
   return [entity,(Number(entity.severity)||0)+exact-(Number.isFinite(ageHours)?Math.min(ageHours,168)/168:1)]
  }).sort((a,b)=>b[1]-a[1]).slice(0,600).map(([entity])=>entity)
 }
 return rows.map((entity,index)=>{
  const enriched=detailById.get(entity.entityId)
  const track=wwvGeoTrackRecord(entity.entityId)
  let merged={...entity,...(enriched?{facts:enriched.facts||entity.facts||{}}:{}),...(track?{track}:{})}
  if(wwvGeoPlayback&&track){
   const trackPoint=wwvGeoTrackPointAt(entity.entityId,wwvGeoReferenceTime())
   if(trackPoint)merged={...merged,latitude:trackPoint.lat,longitude:trackPoint.lon,timestamp:trackPoint.timestamp,facts:{...(merged.facts||{}),...(trackPoint.course!=null?{course:trackPoint.course}:{}),...(trackPoint.speed!=null?{speed:trackPoint.speed}:{}),nativeTrackReplay:'observed rolling replication position'}}
  }
  const lat=Number(merged.latitude),lon=Number(merged.longitude)
  if(!Number.isFinite(lat)||!Number.isFinite(lon))return null
  return {entity:wwvEntityDetail(merged),index,lat:lat*Math.PI/180,lon:lon*Math.PI/180,color:wwvEntityColor(merged)}
 }).filter(Boolean)
}
function wwvClusterRenderRows(rows){
 if((rows||[]).length<=240)return rows||[]
 const cellDeg=5
 const groups=new Map()
 const output=[]
 for(const row of rows){
  const speed=Number(row.entity?.facts?.speed)
  const course=Number(row.entity?.facts?.course??row.entity?.facts?.hdg)
  if((Number.isFinite(course)&&Number.isFinite(speed)&&speed>=2)||Number(row.entity?.severity)>=0.8){
   output.push(row)
   continue
  }
  const latDeg=row.lat*180/Math.PI,lonDeg=row.lon*180/Math.PI
  const key=[Math.floor(latDeg/cellDeg),Math.floor(lonDeg/cellDeg),row.entity?.kind||'unknown'].join(':')
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(row)
 }
 for(const [key,members] of groups){
  if(members.length<3){
   output.push(...members)
   continue
  }
  const dominant=members.slice().sort((a,b)=>(Number(b.entity?.severity)||0)-(Number(a.entity?.severity)||0))[0]
  const lat=members.reduce((sum,row)=>sum+row.lat,0)/members.length
  const lon=members.reduce((sum,row)=>sum+row.lon,0)/members.length
  const kind=dominant.entity?.kind||'entity'
  output.push({
   entity:{
    ...dominant.entity,
    id:'wwv-cluster:'+key,
    entityId:'wwv-cluster:'+key,
    title:`${members.length} clustered ${kind} entities`,
    theme:kind,
    severity:dominant.entity?.severity,
    coords:[lon*180/Math.PI,lat*180/Math.PI],
    facts:{
     clusterSize:members.length,
     expansion:'open this cluster to inspect individual replicated entities',
     memberPreview:members.slice(0,12).map(row=>row.entity?.title).filter(Boolean).join(' · '),
    },
    members:members.map(row=>row.entity),
    projection:'Native client-side cluster of bounded WWV rows; open the cluster for expansion. Clustering is visual aggregation, not a source event.'
   },
   index:'cluster-'+key,
   lat,
   lon,
   color:dominant.color
  })
 }
 return output
}
const WWV_FACT_PRIORITY=['eventType','newsCategory','publisher','shipName','direction','flowSignal','destination','flag','deadweightTonnage','vesselLengthMeters','gapHours','severity','probability','keyLevel','keyLevels','price','value','assetClass','theme']
function wwvSortedFactEntries(facts){
 const rank=key=>{
  const exact=WWV_FACT_PRIORITY.indexOf(key)
  if(exact>=0)return exact
  const lower=String(key).toLowerCase()
  if(/event|type|probability|severity|price|value|ship|vessel|direction|destination|flow|operator|issuer|rate|yield|mmsi|crossing/.test(lower))return WWV_FACT_PRIORITY.length+10
  if(/correlation|analysisdomains|relatedlayers|anchorlabel/.test(lower))return WWV_FACT_PRIORITY.length+100
  return WWV_FACT_PRIORITY.length+50
 }
 return Object.entries(facts||{}).sort((a,b)=>rank(a[0])-rank(b[0])||a[0].localeCompare(b[0]))
}
function wwvFactText(value){
 if(value===null||value===undefined)return 'unavailable'
 if(typeof value==='object'){
  try{return JSON.stringify(value).slice(0,300)}catch{return String(value).slice(0,300)}
 }
 return String(value).slice(0,300)
}
function wwvCasualtyTruthRows(facts){
 if(!facts||facts.casualty===undefined)return ''
 const summary=String(facts.summary||facts.text||facts.description||'')
 const denied=/\bno\s+(?:reported\s+)?casualties\b|all crew accounted for and safe|no loss of life/i.test(summary)
 const missing=/crew[^.]{0,80}missing|missing[^.]{0,80}crew/i.test(summary)
 let truth
 if(denied)truth=`explicitly denied by incident text; raw casualty flag ${facts.casualty===true?'conflicts with that denial':'is consistent'}`
 else if(facts.casualty===true)truth='raw upstream positive flag only; independent casualty confirmation unknown'
 else truth='raw upstream flag false; absence of casualties is not independent confirmation unless text says so'
 if(missing&&!denied)truth+='; missing crew is unaccounted status, not confirmed death'
 return `<div class="line row"><div><b>casualty truth</b><br><small>${esc(truth)}</small></div></div>`
}
function openWwvEntity(entity){
 document.querySelector('#wwvminiearth')?.__earthGlApi?.focus?.(entity.coords?.[1],entity.coords?.[0],1.7)
 const factRows=facts=>wwvSortedFactEntries(facts).slice(0,18).map(([key,value])=>`<div class="line row"><div><b>${esc(key)}</b><br><small>${esc(wwvFactText(value))}</small></div></div>`).join('')+wwvCasualtyTruthRows(facts)
 const memberRows=(entity.members||[]).map((member,index)=>`<button class="researchhit" data-wwv-member="${index}"><b>${esc(member.title||member.entityId||'unnamed entity')}</b><small>${esc(member.kind||'entity')} · severity ${esc(member.severity??'—')} · ${member.date?esc(time(member.date)):'no timestamp'}</small></button>`).join('')
 const trackPoints=entity.track?.points||[]
 const trackTruth=trackPoints.length?`<p><b>Native track</b> ${trackPoints.length} replicated positions · ${esc(trackPoints[0]?.timestamp||'unknown')} → ${esc(trackPoints.at(-1)?.timestamp||'unknown')} · bounded rolling observation, not upstream historical replay</p>`:''
 const cameraActions=entity.entityId?`<div class="approvalactions"><button class="tag layer" data-wwv-follow-modal="${esc(entity.entityId)}">follow native camera</button><button class="tag layer" data-wwv-release-follow="1">release follow</button></div>`:''
 const html=(facts,note)=>`<h2>${esc(entity.title)}</h2><div class="approvalmeta"><span>${esc(entity.theme||'entity')}</span><span>${esc(entity.source||'WWV')}</span><span>severity ${esc(entity.severity??'—')}</span></div><p>${esc(entity.projection||'Native bounded WWV projection row')}. Observation-only migration evidence; not execution or control authority.</p><p><b>Coordinates</b> ${Number(entity.coords?.[1]).toFixed(3)}, ${Number(entity.coords?.[0]).toFixed(3)} · <b>timestamp</b> ${esc(entity.date||'unavailable')}</p>${cameraActions}${trackTruth}${note||''}${entity.members?.length?`<h3>Cluster expansion</h3><div class="researchresults">${memberRows}</div>`:''}${factRows(facts)||'<p>No additional structured facts replicated in the bounded projection.</p>'}`
 const bindMembers=()=>document.querySelectorAll('[data-wwv-member]').forEach(button=>button.onclick=()=>{
  const member=(entity.members||[])[Number(button.dataset.wwvMember)]
  if(member)openWwvEntity(member)
 })
 const bindModalControls=()=>{
  bindMembers()
  document.querySelectorAll('[data-wwv-follow-modal]').forEach(button=>button.onclick=()=>wwvGeoFollowEntity(button.dataset.wwvFollowModal))
  document.querySelectorAll('[data-wwv-release-follow]').forEach(button=>button.onclick=wwvGeoReleaseFollow)
 }
 modal(html(entity.facts,entity.members?.length?'<p><small>Visual cluster expanded locally; member rows remain bounded replicated evidence.</small></p>':'<p><small>Loading read-only WWV entity detail…</small></p>'))
 bindModalControls()
 if(entity.members?.length)return
 const plugin=encodeURIComponent(entity.source||'')
 const q=encodeURIComponent(entity.title||entity.entityId||'')
 fetch(`/wwv/api/v1/entities/search?q=${q}&pluginId=${plugin}&details=1&limit=5`).then(r=>r.ok?r.json():Promise.reject(Error(`WWV detail HTTP ${r.status}`))).then(result=>{
  const exact=(result.entities||[]).find(row=>row.id===entity.entityId)||(result.entities||[])[0]
  if($('#modal').open){$('#detail').innerHTML=html(exact?.properties||entity.facts,exact?'<p><small>Read-only detail enriched through the embedded WWV proxy.</small></p>':'<p><small>No exact live detail match found; showing bounded replicated row.</small></p>');bindModalControls()}
 }).catch(err=>{
  if($('#modal').open){$('#detail').innerHTML=html(entity.facts,`<p><small>Live detail unavailable: ${esc(err.message)}; showing bounded replicated row.</small></p>`);bindModalControls()}
 })
}
function wwvGeoUpstreamRenderRows(baseRows=[]){
 const existing=new Set(baseRows.map(row=>row.entity?.entityId))
 return (wwvGeoUpstreamResults||[]).map((row,index)=>{
  const detail=wwvUpstreamEntityDetail(row)
  const lat=Number(row.latitude),lon=Number(row.longitude)
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||existing.has(detail.entityId))return null
  return {entity:detail,index:`upstream-${index}`,lat:lat*Math.PI/180,lon:lon*Math.PI/180,color:'#ffd37a'}
 }).filter(Boolean)
}
function paintWwvMiniEarth(canvas){
 wwvGeoEnsureTrackHistory()
 const geo=unifiedDashboardData?.evidence?.geoEntities||{}
 const baseRows=wwvGeoRenderRows(geo)
 const clusteredBaseRows=wwvClusterRenderRows(baseRows)
 const rows=wwvGeoDensityRows(baseRows).concat(clusteredBaseRows,wwvGeoUpstreamRenderRows(baseRows))
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const probe=document.createElement('canvas').getContext('webgl')
 if(probe&&paintEarthGl(canvas,{entities:rows,borders,reduced,onOpen:openWwvEntity,focus:wwvGeoCameraFocus()}))return
 const {ctx:c,w,h}=surface(canvas)
 c.fillStyle='#071018';c.fillRect(0,0,w,h)
 c.fillStyle='#81bdf7';c.font='12px Consolas,monospace'
 c.fillText(`${rows.length} bounded WWV entities replicated; WebGL unavailable`,14,24)
}
function unifiedDashboardView(){
 const data=unifiedDashboardData||{}
 const unification=data.unification||{}
 const reconciliation=unification.wwvReconciliation||{}
 const checks=reconciliation.checks||{}
 const evidence=data.evidence||{}
 const readiness=evidence.armedTheoryReadiness||{}
 const triggerMap=evidence.triggerDistanceMap||{}
 const quant=evidence.quantEdgeStatus||{}
 const eventSurprise=evidence.eventSurpriseOutcomes||{}
 const eventActualization=evidence.eventActualizationReview||{}
 const macroEventSeeder=evidence.macroEventSeederState||{}
 const fdaOutcome=evidence.fdaOutcomeEvidence||{}
 const marketIntel=evidence.marketIntelligence||{}
 const cryptoBroad=evidence.cryptoBroadDerivatives?.latest||{}
 const cryptoBroadBySymbol=evidence.cryptoBroadDerivatives?.latestBySymbol||{}
 const cryptoGap=evidence.cryptoWeekendGapTranslation||{}
 const macroCalendar=evidence.macroCalendar||{}
 const macroFuturesEvidence=evidence.macroFutures||{}
 const macroFutures=macroFuturesEvidence.latest||{}
 const reopeningPack=evidence.weekendReopeningPack||{}
 const geopoliticalLiveblog=evidence.geopoliticalLiveblogStatus||{}
 const googleNews=evidence.googleNewsCatalyst||{}
 const lprOfficial=evidence.lprOfficial?.latest||{}
 const geoEntities=evidence.geoEntities||{}
 const geoEntityIndex=evidence.geoEntityIndex||{}
 const geoTrackHistory=evidence.geoTrackHistory||{}
 const atlasAcceptance=evidence.atlasAcceptance||{}
 const inventory=data.inventory||{}
 const local=data.localContinuity||{}
 const portfolio=data.portfolio||{}
 const manifest=evidence.manifest||{}
 const reconEvidence=reconciliation.evidence||{}
 const pass=reconciliation.passed===true
 const tone=pass?'pass':'fail'
 const stat=(label,value,note,extra='')=>`<div class="proofcard ${extra||tone}"><small>${esc(label)}</small><b>${esc(String(value??'—'))}</b><span>${esc(note||'')}</span></div>`
 const truthStats=[
  stat('MIGRATION',unification.inventoryVerification?.migrationState||unification.inventory?.migrationState,'federated live cockpit migration'),
  stat('BROKER TRUTH',pass?'reconciled':'failing',`${checks.positionCounts?.reconstructedTotal??'—'} positions · ${checks.workingOrderCounts?.positions??'—'} working`),
  stat('ARMED THEORIES',checks.registry?.armedCount??readiness.armedCount,`${readiness.readyStaticCount??'—'} statically ready · ${readiness.issueCount??'—'} issues`),
  stat('SHADOW GATE',unification.parallelSoak?.passed===true?'soak passing':'not ready','observation only · no execution authority'),
  stat('WATCHERS',unification.watcherHealth?.pass===true?'passing':'attention',`${unification.watcherHealth?.processIssueCount??0} process issues`),
  stat('BACKUP',unification.backup?.snapshot||'missing',unification.backup?.createdAtUtc?`captured ${time(unification.backup.createdAtUtc)}`:'no backup evidence'),
  stat('LOCAL SYNC',local.latestSync?.snapshot||'offline/missing',local.monitorState?.healthy===true?'local link healthy':'local link not healthy',local.monitorState?.healthy===true?'pass':'observe'),
  stat('CONTROL PLANE',unification.controlPlaneRehearsal?.passed===true&&unification.executionIntentRehearsal?.passed===true&&unification.processControlRehearsal?.passed===true?'shadow + intents + process passing':unification.controlPlaneRehearsal?.passed===true?'partial rehearsal passing':'not promoted','scratch/fixture only · zero live execution · production control blocked','observe'),
 ].join('')
 const openLiquidityRows=(evidence.openVerticalLiquidity?.rows||[])
 const spreadRows=(reconEvidence.spreads||[]).map(row=>{
  const units=Number(row.units)||1
  const cost=Number(row.costBasisPerUnit)
  const mark=Number(row.valuePerUnit)
  const width=Math.abs(Number(row.shortStrike)-Number(row.longStrike))*100
  const structural=Number.isFinite(cost)&&Number.isFinite(width)&&width>0?(()=>{
   const maxLoss=cost*units
   const maxProfit=Math.max(0,width-cost)*units
   const payoff=maxLoss>0?maxProfit/maxLoss:null
   const widthCapture=Number.isFinite(mark)?mark/width*100:null
   const breakeven=Number.isFinite(Number(row.longStrike))?Number(row.longStrike)+(String(row.optionType).toLowerCase()==='put'?-1:1)*cost/100:null
   const buyingPower=Number(evidence.executionStatus?.execution?.state?.buyingPower)
   const maxLossPctBp=Number.isFinite(buyingPower)&&buyingPower>0?maxLoss/buyingPower*100:null
   return ` · width $${width.toFixed(0)} · max loss $${maxLoss.toFixed(0)}${maxLossPctBp==null?'':' / '+maxLossPctBp.toFixed(1)+'% BP'} / max profit $${maxProfit.toFixed(0)} · payoff ${payoff==null?'—':payoff.toFixed(2)+':1'} · breakeven ${breakeven==null?'—':breakeven.toFixed(2)} · width value ${widthCapture==null?'—':widthCapture.toFixed(1)+'%'}`
  })():''
  const openLiq=openLiquidityRows.find(item=>(item.groupId&&item.groupId===row.groupId)||(item.theoryId&&item.theoryId===row.theoryId)||(item.symbol===row.symbol&&Number(item.longStrike)===Number(row.longStrike)&&Number(item.shortStrike)===Number(row.shortStrike)))||null
  const liquidityTruth=openLiq?` · exact-leg liquidity ${esc(openLiq.liquidityState||'unknown')}${openLiq.lastProbe?.quality?.costUsd!=null?` · probe cost $${Number(openLiq.lastProbe.quality.costUsd).toFixed(2)}`:''}${openLiq.lastProbe?.atUtc?` · probe ${esc(openLiq.lastProbe.atUtc.slice(11,16))}`:''}`:''
  return `<div class="line row"><div><b>${esc(row.symbol||'?')} ${esc(String(row.longStrike??'?'))}/${esc(String(row.shortStrike??'?'))} ${esc(row.optionType||'')} spread ×${esc(String(row.units??'?'))}</b><br><small>${esc(row.theoryId||'unattributed')} · cost $${esc(String(row.costBasisPerUnit??'—'))} · mark $${esc(String(row.valuePerUnit??'—'))} · pnl ${row.pnlPct==null?'—':Number(row.pnlPct).toFixed(1)+'%'} · dte ${esc(String(row.dte??'—'))}${structural}${liquidityTruth}</small></div><span class="status ${Number(row.pnlPct)>=0?'active':'blocked'}">${esc(row.decision?.action||'hold')}</span></div>`
 }).join('')
 const triggerRows=(triggerMap.rows||[]).map(row=>{
  const distance=Number(row.closeVsTriggerPct)
  const cls=row.quoteState==='stale-or-unknown'?'pending':Math.abs(distance)<1?'active':'pending'
  const quoteAgeHours=Number.isFinite(Number(row.quoteAgeSeconds))?Number(row.quoteAgeSeconds)/3600:null
  return `<div class="line row"><div><b>${esc(row.symbol)} ${esc(row.direction)} ${esc(String(row.trigger))}</b> <span class="status ${cls}">${esc(row.interpretation||'unknown')}</span><br><small>${esc(row.theoryId)} · last ${esc(String(row.last))} · distance ${Number.isFinite(distance)?distance.toFixed(2)+'%':'—'} · rebound reset ${row.requiresReboundReset?'required':'no'} · valid through ${esc(row.validThrough||'unknown')} · quote age ${quoteAgeHours==null?'unknown':quoteAgeHours.toFixed(1)+'h'} · ${esc(row.quoteState||'unknown')}</small></div></div>`
 }).join('')
 const branchBatch=evidence.branchEntryBatch||{}
 const batchRows=branchBatch.rows||[]
 const entryLiveRows=(evidence.branchEntryLive?.rows||[])
 const liquidityRows=(evidence.verticalLiquidityHistory?.rows||[])
 const liquidityHistoryStates={}
 for(const row of liquidityRows){const state=row.liquidityHistoryState||'unknown';liquidityHistoryStates[state]=(liquidityHistoryStates[state]||0)+1}
 const liquidityCaveatTruth=evidence.verticalLiquidityHistory?.exactLegRetentionCaveat?`<div class="line row"><div><b>Exact vertical liquidity measurement caveat</b> <span class="status pending">${Object.entries(liquidityHistoryStates).map(([state,count])=>`${count} ${esc(state)}`).join(' · ')||'state unknown'}</span><br><small>${esc(evidence.verticalLiquidityHistory.exactLegRetentionCaveat)}</small></div></div>`:''
 const batchAgeMin=branchBatch.generatedAtUtc?Math.max(0,(Date.now()-new Date(branchBatch.generatedAtUtc).getTime())/60000):null
 const causalDetail=causal=>{
  if(!causal||typeof causal!=='object')return ''
  const scalar=value=>value==null||['string','number','boolean'].includes(typeof value)
  const display=value=>{
   if(value==null)return 'unknown'
   return typeof value==='string'?value:JSON.stringify(value)
  }
  const facts=Object.entries(causal).filter(([key,value])=>!['kind','pass'].includes(key)&&scalar(value)).map(([key,value])=>`<div><b>${esc(key)}</b> ${esc(display(value))}</div>`).join('')
  const nested=Object.entries(causal).filter(([key,value])=>!['kind','pass'].includes(key)&&value&&typeof value==='object').map(([key,value])=>`<details class="causalnested"><summary>${esc(key)}</summary><pre>${esc(JSON.stringify(value,null,2))}</pre></details>`).join('')
  return `<details class="causaldetail"><summary>causal evidence · ${esc(causal.kind||'unknown')} · ${causal.pass===true?'pass':causal.pass===false?'blocked':'unknown'}</summary><div class="causalfacts">${facts}${nested}</div><small>Complete replicated evaluator evidence; trigger, chain, portfolio, and final desk gates remain separate. Never order authority.</small></details>`
 }
 const branchCommandRows=(readiness.rows||[]).map(row=>{
  const trig=(triggerMap.rows||[]).find(item=>item.theoryId===row.theoryId)||{}
  const batchRow=batchRows.find(item=>item.theoryId===row.theoryId)||null
  const liquidityRow=liquidityRows.find(item=>item.theoryId===row.theoryId)||null
  const liveRow=entryLiveRows.find(item=>item.theoryId===row.theoryId)||null
  const issues=(row.issues||[])
  const dist=Number(trig.closeVsTriggerPct)
  const quoteAgeHours=Number.isFinite(Number(trig.quoteAgeSeconds))?Number(trig.quoteAgeSeconds)/3600:null
  const batchCheckValues=Object.values(batchRow?.checks||{})
  const batchUnknownCount=batchCheckValues.filter(value=>value===null||value===undefined).length
  const batchTruth=batchRow?` · live triage ${batchRow.passCount??0}/${batchCheckValues.length||0} pass/${batchRow.failCount??0} fail/${batchUnknownCount} unknown · causal ${batchRow.causalPass===true?'pass':batchRow.causalPass===false?'blocked':'unknown'} · ${batchRow.allHardChecksPass?'all hard checks pass':'not executable'}${(batchRow.chainBlockers||[]).length?` · ${esc(batchRow.chainBlockers.join(','))}`:''}`:(batchRows.length?' · not in current triage selection':'')
  const liquidityTruth=liquidityRow?` · exact-liq history ${esc(liquidityRow.liquidityHistoryState||'unknown')} ${liquidityRow.freshRegularExactRows??0} fresh rows${liquidityRow.maxLegSpreadStatsFresh?.median!=null?` med/max ${liquidityRow.maxLegSpreadStatsFresh.median}/${liquidityRow.maxLegSpreadStatsFresh.max}%`:''}`:''
  const portfolioFacts=(liveRow?.portfolioFit&&Object.keys(liveRow.portfolioFit).length?liveRow.portfolioFit:batchRow?.portfolioFit)||null
  const portfolioTruth=portfolioFacts?` · portfolio ${portfolioFacts.openPositionCount??0} open/${portfolioFacts.openSlotsRemaining??'?'} slots · ${(portfolioFacts.factorOverlapTags||[]).length?`factor overlap ${esc((portfolioFacts.factorOverlapTags||[]).join(','))} · `:''}${(portfolioFacts.mutuallyExclusiveOpenTheoryIds||[]).length?`explicit exclusion ${esc((portfolioFacts.mutuallyExclusiveOpenTheoryIds||[]).join(','))} · `:''}${(portfolioFacts.warnings||[]).length?`warnings ${esc((portfolioFacts.warnings||[]).join(','))}`:'no mechanical warnings'}`:''
  const orderCandidate=(liveRow?.orderCandidate&&Object.keys(liveRow.orderCandidate).length?liveRow.orderCandidate:batchRow?.orderCandidate)||null
  const orderCandidateTruth=orderCandidate?` · entry-prep ${orderCandidate.readyForAgentReview===true?'ready':'blocked'}${(orderCandidate.failedChecks||[]).length?` failed ${esc((orderCandidate.failedChecks||[]).slice(0,3).join(','))}`:''}${(orderCandidate.unknownChecks||[]).length?` unknown ${esc((orderCandidate.unknownChecks||[]).slice(0,3).join(','))}`:''}${!(orderCandidate.failedChecks||[]).length&&!(orderCandidate.unknownChecks||[]).length&&(orderCandidate.missingChecks||[]).length?` missing ${esc((orderCandidate.missingChecks||[]).slice(0,4).join(','))}`:''}`:''
  const liveTruth=liveRow?` · trigger-eval ${Object.values(liveRow.checks||{}).filter(Boolean).length}/${Object.keys(liveRow.checks||{}).length||0} pass · ${liveRow.allHardChecksPass?'hard checks pass':'not executable'} · cost $${Number(liveRow.costUsd||0).toFixed(2)} RR ${Number(liveRow.rewardRisk||0).toFixed(2)}${liveRow.generatedAtUtc?` · ${esc(liveRow.generatedAtUtc.slice(11,16))}Z`:''}`:''
  return `<div class="line row"><div><b>${esc(row.theoryId)} ${esc(row.underlying||trig.symbol||'?')} ${esc(row.direction||trig.direction||'')}</b> <span class="status ${issues.length?'blocked':liveRow?.allHardChecksPass||batchRow?.allHardChecksPass?'active':'pending'}">${issues.length?'blocked':liveRow?.allHardChecksPass||batchRow?.allHardChecksPass?'hard-checks-pass':'static-ready'}</span><br><small>${esc(trig.interpretation||'distance unknown')} · distance ${Number.isFinite(dist)?dist.toFixed(2)+'%':'—'} · worst cost $${Number(row.effectiveWorstCostUsd||0).toFixed(2)} / max loss ${Number(row.worstMaxLossPctBuyingPower||0).toFixed(2)}% BP · RR ${Number(row.effectiveRewardRiskAtWorstCost||0).toFixed(2)} · confidence ${Number(row.confidence||0).toFixed(2)} · valid ${esc(row.validThrough||trig.validThrough||'unknown')} · quote age ${quoteAgeHours==null?'unknown':quoteAgeHours.toFixed(1)+'h'}${liveTruth}${batchTruth}${portfolioTruth}${orderCandidateTruth}${liquidityTruth}${issues.length?` · ${esc(issues.join('; '))}`:''}</small>${causalDetail(batchRow?.causalEvidence)}</div></div>`
 }).join('')
 const branchBatchTruth=branchBatch.generatedAtUtc?`<div class="line row"><div><b>Parallel branch-entry triage</b> <span class="status ${branchBatch.passingCount?'active':'pending'}">${branchBatch.passingCount??0} passing</span><br><small>${branchBatch.evaluatedCount??0} evaluated · ${branchBatch.skippedCount??0} skipped · coverage ${esc(branchBatch.selection?.coverage||'unknown')} · generated ${time(branchBatch.generatedAtUtc)}${batchAgeMin==null?'':` · age ${batchAgeMin.toFixed(1)}m`} · evidence only, never order permission</small></div></div>${liquidityCaveatTruth}`:''
 const readinessRows=(readiness.rows||[]).map(row=>{
  const cls=row.issues?.length?'blocked':'active'
  const issue=row.issues?.length?row.issues.join('; '):`worst cost $${Number(row.effectiveWorstCostUsd||0).toFixed(2)} · max loss ${Number(row.worstMaxLossPctBuyingPower||0).toFixed(2)}% BP`
  return `<div class="line row"><div><b>${esc(row.underlying)} ${esc(row.direction)}</b> <span class="status ${cls}">${row.issues?.length?'attention':'statically ready'}</span><br><small>${esc(row.theoryId)} v${esc(String(row.version??'?'))} · confidence ${Math.round(Number(row.confidence||0)*100)}% · RR ${Number(row.effectiveRewardRiskAtWorstCost||0).toFixed(2)} · ${esc(issue)}</small></div></div>`
 }).join('')
 const holiday=evidence.holidaySeasonality||{}
 const holidayEquity=holiday.equityCohort?.discovery||{}
 const holidayGld=(holiday.symbols||[]).find(row=>row.symbol==='GLD')||{}
 const holidayGldPath=holidayGld.expiryMovementDiscovery?.closeAtExpiry||{}
 const holidayRows=holiday.generatedAtUtc?`<div class="line row"><div><b>EXP-2026-014 holiday seasonality</b> <span class="status pending">measuring</span><br><small>pre-registered before 2026 window · equity discovery mean excess ${Number(holidayEquity.meanExcessPct||0).toFixed(2)}% / t ${Number(holidayEquity.tStatByYear||0).toFixed(2)} across ${holidayEquity.n||0} years · GLD expiry path mean ${Number(holidayGldPath.meanReturnPct||0).toFixed(2)}% / positive ${Math.round(Number(holidayGldPath.positiveRatio||0)*100)}% · executable reconstruction negative; no capital authorization</small></div></div>`:''
 const turnOfMonth=evidence.turnOfMonthSeasonality||{}
 const turnEquity=turnOfMonth.equityCohort?.discovery||{}
 const turnRows=turnOfMonth.generatedAtUtc?`<div class="line row"><div><b>EXP-2026-015 turn-of-month seasonality</b> <span class="status pending">measuring</span><br><small>pre-registered before next window · equity discovery mean excess ${Number(turnEquity.meanExcessPct||0).toFixed(2)}% / t ${Number(turnEquity.tStatByMonth||0).toFixed(2)} / positive ${Math.round(Number(turnEquity.positiveRatio||0)*100)}% across ${turnEquity.n||0} months · insignificant discovery; no capital authorization</small></div></div>`:''
 const overnight=evidence.overnightIntraday||{}
 const overnightDiscovery=overnight.equityCohort?.discovery||{}
 const overnightOn=overnightDiscovery.overnight||{}
 const overnightIn=overnightDiscovery.intraday||{}
 const overnightPeriods=overnight.equityCohort?.periods||{}
 const overnightStrongPeriod=overnightPeriods['2017-2021']?.overnight||{}
 const overnightRecentPeriod=overnightPeriods['2022-2026']?.overnight||{}
 const overnightWeekday=overnight.equityDailyDiagnostics?.weekday||{}
 const overnightTuesday=overnightWeekday.tuesday?.overnight||{}
 const overnightFriday=overnightWeekday.friday?.overnight||{}
 const overnightRegimeTruth=overnightStrongPeriod.meanPct!=null?` · regime-dependent: 2017-21 ${Number(overnightStrongPeriod.meanPct).toFixed(3)}%/t ${Number(overnightStrongPeriod.tStat||0).toFixed(2)} vs 2022-26 ${Number(overnightRecentPeriod.meanPct||0).toFixed(3)}%/t ${Number(overnightRecentPeriod.tStat||0).toFixed(2)}; Tuesday overnight ${Number(overnightTuesday.meanPct||0).toFixed(3)}% vs Friday ${Number(overnightFriday.meanPct||0).toFixed(3)}%`:''
 const timing=evidence.entryTimingCloseComparison||{}
 const overnightRows=overnight.generatedAtUtc?`<div class="line row"><div><b>EXP-2026-016 overnight/intraday decomposition</b> <span class="status pending">measuring</span><br><small>discovery overnight mean ${Number(overnightOn.meanPct||0).toFixed(3)}%/day / t ${Number(overnightOn.tStatByMonth||0).toFixed(2)} vs intraday ${Number(overnightIn.meanPct||0).toFixed(3)}%/day / t ${Number(overnightIn.tStatByMonth||0).toFixed(2)} across ${overnightOn.n||0} months${overnightRegimeTruth} · execution-timing pairs ${timing.summary?.pairs??0}/${timing.summary?.days??0} days · discovery only, no capital authorization</small></div></div>`:''
 const chainQuality=evidence.chainQualityAudit||{}
 const chainLatestCounts=Object.entries(chainQuality.latestHourAnomalyCounts||{}).slice(0,4).map(([key,value])=>`${key} ${value}`).join(' / ')||'none'
 const chainIdentity=chainQuality.contractIdentityRollup||{}
 const chainIdentityCounts=chainIdentity.counts||{}
 const chainIdentityTruth=chainIdentity.contractObservations?` · exact identity core ${chainIdentity.exactCoreIdentityCoveragePct??0}%/${chainIdentityCounts.exactCoreIdentityComplete??0} of ${chainIdentity.contractObservations} compact rows · instrument-id coverage ${chainIdentity.instrumentIdCoveragePct??0}% · schema-unavailable legacy rows ${chainIdentityCounts.instrumentIdSchemaUnavailable??0} · truthfully missing multipliers ${chainIdentityCounts.multiplierMissing??0} · identity conflicts ${chainIdentity.identityKeyConflictCount??0}`:''
 const chainQualityRows=chainQuality.generatedAtUtc?`<div class="line row"><div><b>Option-chain measurement quality</b> <span class="status ${chainQuality.latestHourStatus==='pass'?'active':chainQuality.latestHourStatus==='watch'?'pending':'blocked'}">latest hour ${esc(chainQuality.latestHourStatus||'unknown')}</span><br><small>trailing ${chainQuality.sinceHours??'all'}h status ${esc(chainQuality.status||'unknown')} across ${chainQuality.snapshots??0} snapshots · latest bucket ${esc(chainQuality.latestHourBucket||'unknown')} · latest-hour anomalies ${esc(chainLatestCounts)} · session ${esc(chainQuality.latestHourSessionState||'unknown')} · ${esc(chainQuality.latestHourQuoteAgeContext||'quote-age context unknown')}${chainIdentityTruth} · generated ${time(chainQuality.generatedAtUtc)} · trailing window can include legacy pre-repair rows; schema-unavailable legacy rows are not broker omissions; measurement evidence only, never order authority</small></div></div>`:''
 const barQuality=evidence.underlyingBarQuality||{}
 const invalidRecent=(barQuality.invalidRecent||[]).map(row=>`${row.window.replace('last','')}: ${row.rows}`).join(' / ')||'unavailable'
 const restateRecent=(barQuality.restatementRecent||[]).map(row=>`${row.window.replace('last','')}: ${row.rows}`).join(' / ')||'unavailable'
 const barQualityRows=barQuality.generatedAtUtc?`<div class="line row"><div><b>Immutable underlying-bar quality</b> <span class="status ${barQuality.state==='ok'?'active':barQuality.state==='attention'?'pending':'blocked'}">${esc(barQuality.state)}</span><br><small>${barQuality.totals?.bars??0} bars · invalid audit ${barQuality.totals?.invalidAuditRows??0} (${invalidRecent}) · restatement audit ${barQuality.totals?.restatementAuditRows??0}/${barQuality.totals?.restatementDistinctTransitions??0} distinct (${restateRecent}) · issues ${(barQuality.issues||[]).join(', ')||'none'}</small></div></div>`:''
 const eventMeasurementRows=(eventSurprise.rows||[]).slice(0,5).map(row=>{
  const valid=Object.entries(row.forwardReturnsPct||{}).filter(([,value])=>value?.validHorizon).map(([horizon,value])=>`${horizon} ${Number(value.returnPct||0).toFixed(1)}%`).join(' / ')||'no valid matured horizons'
  const excess=Object.entries(row.excessReturnsPct||{}).map(([horizon,value])=>`${horizon} ${Number(value||0).toFixed(1)}pp`).join(' / ')||'no aligned excess'
  const state=row.preRegistered&&!row.discoveryBackfilled?'forward':row.discoveryBackfilled?'backfilled':'manual'
  const consensusTruth=row.consensusCausality?` · consensus ${esc(row.consensusCausality)}${row.consensusSource==='manual-curated-point-in-time-survey'?'/manual-survey':''}${row.consensusHistoryCount?`/${row.consensusHistoryCount} audited refresh${row.consensusHistoryCount===1?'':'es'}`:''}`:''
  const officialTruth=row.officialActualizationValidationState?` · official ${esc(row.officialActualizationValidationState)}`:row.officialActualizationSource?' · official actualization source present':''
  return `<div class="line row"><div><b>${esc(row.symbol||'?')} ${esc(row.surpriseDirection||'unknown')}</b> <span class="status ${state==='forward'?'active':'pending'}">${state}</span><br><small>${esc(row.eventCluster||row.eventId||'event')} · ${time(row.eventUtc)} · ${valid} · excess ${excess} · baseline ${row.baselineValidForEventReaction===true?'valid':'stale/missing'} · cluster events ${row.clusterEventCount??1}${consensusTruth}${officialTruth} · evidence only</small></div></div>`
 }).join('')
 const eventReviewRows=(eventActualization.rows||[]).filter(row=>row.reviewState==='due-now-unactualized'||row.reviewState==='due-within-24h').slice(0,5).map(row=>{
  const minutes=Number(row.minutesRelativeToMeasurementBoundary)
  const timing=minutes>=0?`due now ${Math.round(minutes)}m late`:`T-${Math.round(Math.abs(minutes)/60)}h`
  const label=String(row.sourceEventKey||row.eventId||'event').split('|').slice(0,3).join(' · ')
  const coverage=row.measurementSymbolCoverage||{}
  const missing=(coverage.missingSymbols||[]).length
  const coverageTruth=coverage.totalCount!=null?` · measurement bars ${coverage.coveredCount??0}/${coverage.totalCount}${missing?` missing ${esc((coverage.missingSymbols||[]).slice(0,3).join('/'))}`:''}`:''
  const consensusTruth=row.consensus?` · consensus ${esc(row.consensus)}${row.consensusSource==='manual-curated-point-in-time-survey'?' (manual survey)':''}`:''
  return `<div class="line row"><div><b>${esc(label)}</b> <span class="status ${minutes>=0||missing?'blocked':'pending'}">${timing}${missing?' / coverage gap':''}</span><br><small>${time(row.eventUtc)} · symbols ${esc((row.symbols||[]).slice(0,5).join('/'))}${coverageTruth}${consensusTruth} · verify official/company outcome before actualization · price reaction is never outcome evidence</small></div></div>`
 }).join('')
 const macroCoverage=macroEventSeeder.coverageAudit||{}
 const fdaConsensusAudit=eventActualization.fdaManualConsensusOverrideAudit||{}
 const fdaConsensusOk=Number(fdaConsensusAudit.mismatchCount||0)===0&&Number(fdaConsensusAudit.missingCount||0)===0
 const fdaConsensusRows=(eventActualization.state==='available'&&Number(fdaConsensusAudit.rowCount||0)>0)?`<div class="line row"><div><b>FDA manual consensus override audit</b> <span class="status ${fdaConsensusOk?'active':'blocked'}">${fdaConsensusAudit.matchingCount??0}/${fdaConsensusAudit.rowCount??0} replicated</span><br><small>${fdaConsensusAudit.mismatchCount??0} mismatches/${fdaConsensusAudit.missingCount??0} missing · pre-release expectation evidence only · actualized rows immutable · low-quality market evidence is never a validated probability or order authority</small></div></div>`:''
 const manualConsensusAudit=eventActualization.manualConsensusOverrideAudit||{}
 const manualConsensusOk=Number(manualConsensusAudit.mismatchCount||0)===0&&Number(manualConsensusAudit.missingCount||0)===0
 const manualConsensusDetail=(manualConsensusAudit.rows||[]).map(row=>{
  const parts=String(row.sourceEventKey||'unknown').split('|')
  const label=parts.length>=3?`${parts[0]} · ${parts[1]} · ${parts[2]}`:row.sourceEventKey
  return `<div><b>${esc(label||'unknown event')}</b> ${row.present&&row.matches?'replicated exact':row.present?'mismatch':'missing'} · ${esc(row.expectedConsensus||'no expected consensus')} · evidence ${time(row.evidencePublishedAtUtc)}</div>`
 }).join('')
 const macroCoverageRows=macroEventSeeder.state==='available'?`<div class="line row"><div><b>Macro measurement coverage audit</b> <span class="status ${Number(macroCoverage.unmappedHighSignalFutureCount||0)===0&&manualConsensusOk?'active':'blocked'}">${macroCoverage.unmappedHighSignalFutureCount??'unknown'} unmapped high-signal future rows</span><br><small>generated ${time(macroCoverage.generatedAtUtc||macroEventSeeder.sourceMtime)} · consensus refreshes are pre-release-audited only · manual consensus overrides replicated ${manualConsensusAudit.matchingCount??0}/${manualConsensusAudit.rowCount??0} with ${manualConsensusAudit.mismatchCount??0} mismatches/${manualConsensusAudit.missingCount??0} missing · zero gaps required before outcome actualization</small><details class="unifiedmarkdown"><summary>manual consensus rows</summary><div class="causalfacts">${manualConsensusDetail||'<div>no replicated manual consensus rows</div>'}</div></details></div></div>`:''
 const eventSurpriseRows=eventSurprise.state==='available'?`<div class="line row"><div><b>EXP-2026-004 event-surprise measurements</b> <span class="status ${eventSurprise.forwardRows?'active':'pending'}">${eventSurprise.forwardRows??0} forward rows</span><br><small>${eventSurprise.rowCount??0} causal rows / ${eventSurprise.distinctClusters??0} clusters / ${eventSurprise.distinctEventDays??0} event days · actualization review due now ${eventActualization.dueNowCount??0}/next24h ${eventActualization.dueWithin24hCount??0} · forward validation ${eventSurprise.forwardRows??0} rows / ${eventSurprise.forwardClusters??0} clusters / ${eventSurprise.forwardEventDays??0} days · simultaneous macro rows deduplicated but non-independent · never order authority</small></div></div>${macroCoverageRows}${fdaConsensusRows}${eventReviewRows}${eventMeasurementRows}`:''
 const quantRows=(quant.experiments||[]).map(row=>`<div class="line row"><div><b>${esc(row.experiment)}</b> <span class="status ${row.status==='research-validated'?'active':row.status==='rejected'?'blocked':'pending'}">${esc(row.status)}</span><br><small>${esc(row.forwardEvidence)} · minimum: ${esc(row.minimum)} · blocker: ${esc(row.blocker)}</small></div></div>`).join('')
 const featureRows=(inventory.features||[]).map(feature=>`<div class="line row"><div><b>${esc(feature.name)}</b> <span class="status ${feature.state==='passing'?'active':feature.state==='blocked'?'blocked':'pending'}">${esc(feature.state)}</span><br><small>${esc(feature.criticality)} · ${esc(feature.mode)} · ${esc(feature.note)}</small></div></div>`).join('')
 const gateRows=(inventory.acceptanceGates||[]).map(gate=>`<div class="line row"><div><b>${esc(gate.id)}</b> <span class="status ${gate.state==='passing'?'active':gate.state==='blocked'?'blocked':'pending'}">${esc(gate.state)}</span><br><small>${esc(gate.rule)}</small></div></div>`).join('')
 const nonBrokerWriteRows=(inventory.nonBrokerWriteDispositions||[]).map(row=>`<div class="line row"><div><b>${esc(row.id)}</b> <span class="status ${String(row.disposition||'').startsWith('prohibited')?'blocked':row.disposition==='native-allowed'?'active':'pending'}">${esc(row.disposition)}</span><br><small>${esc(row.surface)} · ${esc(row.preCutoverRule)} · audit: ${esc(row.auditTruth)} · rollback: ${esc(row.rollback)}</small></div></div>`).join('')
 const performanceReconcile=evidence.performanceReconcile||{}
const holdStats=performanceReconcile.holdBucketStats||{}
const entrySessionStats=performanceReconcile.entrySessionBucketStats||{}
const executionQuality=performanceReconcile.executionQuality||{}
const entryAttribution=performanceReconcile.entryExecutionAttribution||{}
const theoryPerformance=performanceReconcile.theoryPerformance||{}
const theoryStats=theoryPerformance.stats||{}
const theoryRows=Object.entries(theoryStats).filter(([,row])=>Number(row.roundTripCount||0)>0).map(([name,row])=>`<div class="line row"><div><b>Theory: ${esc(name)}</b> <span class="status ${Number(row.netPnl||0)>=0?'active':'blocked'}">${row.roundTripCount??0} trips · net $${Number(row.netPnl||0).toFixed(2)}</span><br><small>win rate ${row.winRate==null?'—':(Number(row.winRate)*100).toFixed(0)+'%'} · expectancy $${row.expectancy==null?'—':Number(row.expectancy).toFixed(2)} · mean return ${row.meanReturnOnOpenCash==null?'—':(Number(row.meanReturnOnOpenCash)*100).toFixed(1)+'%'} · tiny non-independent sample; never a mechanical promotion rule</small></div></div>`).join('')
const theoryAttributionTruth=theoryPerformance.meaning?`<div class="line row"><div><b>Theory-attributed round trips</b> <span class="status ${Number(theoryPerformance.unmatchedRoundTripCount||0)===0?'active':'pending'}">${theoryPerformance.matchedRoundTripCount??0} attributed · ${theoryPerformance.unmatchedRoundTripCount??0} unmatched</span><br><small>${esc(theoryPerformance.meaning)}</small></div></div>${theoryRows}`:''
const entryAttributionTruth=entryAttribution.meaning?`<div class="line row"><div><b>Entry execution attribution</b> <span class="status ${entryAttribution.measuredCount?'active':'pending'}">${entryAttribution.measuredCount??0} measured · ${entryAttribution.unmatchedCount??0} unmatched</span><br><small>total improvement vs conservative $${Number(entryAttribution.totalImprovementVsConservativeUsd||0).toFixed(2)} · structure matches ${entryAttribution.structureMatchCount??0}/${entryAttribution.measuredCount??0} · artifacts ${entryAttribution.artifactCount??0}/${entryAttribution.artifactTheoryCount??0} theories · ${entryAttribution.unmatchedCount?`unmatched reason ${esc((entryAttribution.unmatched||[])[0]?.reason||'unknown')}`:'all opening fills matched'} · artifact-time market movement not separated</small></div></div>`:''
const executionQualityTruth=executionQuality.filledLimitOrderCount?`<div class="line row"><div><b>Direct execution quality</b> <span class="status ${Number(executionQuality.adverseVsLimitCount||0)===0?'active':'blocked'}">${executionQuality.adverseVsLimitCount??0} adverse vs limit</span><br><small>${executionQuality.filledLimitOrderCount} filled limit rows · total directional improvement $${Number(executionQuality.totalDirectionalPriceImprovementUsd||0).toFixed(2)} · favorable/exact/adverse ${executionQuality.favorableFillCount??0}/${executionQuality.exactLimitFillCount??0}/${executionQuality.adverseVsLimitCount??0} · median first execution ${executionQuality.medianSubmitToFirstExecutionMs==null?'unknown':Number(executionQuality.medianSubmitToFirstExecutionMs).toFixed(0)+'ms'} · quote-relative slippage unavailable</small></div></div>`:''
const clusterTruth=row=>row.correlationClusterCount!=null?` · correlation clusters ${row.correlationClusterCount} · positive ${row.positiveClusterRate==null?'—':(Number(row.positiveClusterRate)*100).toFixed(0)+'%'} · expectancy/cluster $${row.expectancyPerCluster==null?'—':Number(row.expectancyPerCluster).toFixed(2)}`:''
const performanceRows=performanceReconcile.asOf?`<div class="line row"><div><b>Direct broker cashflow reconciliation</b> <span class="status ${Number(performanceReconcile.roundTripNetPnl||0)>=0?'active':'blocked'}">${performanceReconcile.roundTripCount??0} round trips · net $${Number(performanceReconcile.roundTripNetPnl||0).toFixed(2)}</span><br><small>${performanceReconcile.filledOrderCount??0} filled order rows · net option cashflow $${Number(performanceReconcile.netOptionCashFlow||0).toFixed(2)} · residual open lots ${(performanceReconcile.residualOpenLots||[]).length} · refreshed ${time(performanceReconcile.asOf)} · ${esc(performanceReconcile.coverage?.pagination||'coverage unknown')}</small></div></div>${executionQualityTruth}${entryAttributionTruth}${theoryAttributionTruth}${Object.entries(holdStats).map(([name,row])=>`<div class="line row"><div><b>${esc(name)}</b> <span class="status ${Number(row.netPnl||0)>=0?'active':'blocked'}">${row.count??0} trips · net $${Number(row.netPnl||0).toFixed(2)}</span><br><small>win rate ${row.winRate==null?'—':(Number(row.winRate)*100).toFixed(0)+'%'} · expectancy $${row.expectancy==null?'—':Number(row.expectancy).toFixed(2)} · mean return ${row.meanReturnOnOpenCash==null?'—':(Number(row.meanReturnOnOpenCash)*100).toFixed(1)+'%'}${clusterTruth(row)}</small></div></div>`).join('')}${Object.entries(entrySessionStats).filter(([,row])=>Number(row.count||0)>0).map(([name,row])=>`<div class="line row"><div><b>Entry time: ${esc(name)}</b> <span class="status ${Number(row.netPnl||0)>=0?'active':'blocked'}">${row.count??0} trips · net $${Number(row.netPnl||0).toFixed(2)}</span><br><small>win rate ${row.winRate==null?'—':(Number(row.winRate)*100).toFixed(0)+'%'} · expectancy $${row.expectancy==null?'—':Number(row.expectancy).toFixed(2)} · mean return ${row.meanReturnOnOpenCash==null?'—':(Number(row.meanReturnOnOpenCash)*100).toFixed(1)+'%'}${clusterTruth(row)} · hypothesis-generating only, mixed-era small sample</small></div></div>`).join('')}<small>Direct broker reconciliation is more authoritative than the legacy reconstructed ledger, but still measurement evidence only; strict Kelly/promotion remains zero. ${esc(performanceReconcile.independenceWarning||'same-day correlation clusters required')}</small>`:''
const expectancyRows=(portfolio.expectancy?.verdicts||[]).slice(0,5).map(row=>`<div class="line row"><div><b>${esc(row.strategy)}</b> <span class="status ${row.promotionRecommended?'active':row.verdict==='inconclusive'?'pending':'blocked'}">${esc(row.verdict)}</span><br><small>${row.tradeCount} round trips · net $${Number(row.netPnlUsd||0).toFixed(2)} · mean R ${Number(row.meanR||0).toFixed(3)} · 90% CI ${Number(row.ci90R?.[0]||0).toFixed(2)} to ${Number(row.ci90R?.[1]||0).toFixed(2)}</small></div></div>`).join('')
 const attribution=portfolio.attributionSummary||{}
 const tripRows=(portfolio.recentTrips||[]).slice(0,4).map(trip=>`<div class="line row"><div><b>${esc(trip.underlying||'?')} ${esc(trip.strategy||'')}</b> <span class="status ${Number(trip.netPnlUsd)>=0?'active':'blocked'}">${esc(trip.outcome||'unknown')}</span><br><small>${esc(trip.theoryId||'unattributed')} · net $${Number(trip.netPnlUsd||0).toFixed(2)} · ${Number(trip.r||0).toFixed(2)}R · broker verified ${trip.brokerVerified?'yes':'no'}</small></div></div>`).join('')
 const executionAuditRows=(evidence.executionAuditTail||[]).slice(0,8).map(row=>{
  const details=row.details||{}
  const bits=[details.why?`why ${details.why}`:null,details.tool?`tool ${details.tool}`:null,details.symbol?`symbol ${details.symbol}`:null,details.mutationKey?`mutation ${String(details.mutationKey).slice(0,8)}`:null].filter(Boolean).join(' · ')
  return `<div class="line row"><div><b>${esc(row.eventType||'audit')}</b> <span class="status ${/error|failed|uncertain/.test(String(row.eventType||''))?'blocked':'pending'}">${time(row.createdAt)}</span><br><small>${esc(row.message||'')} · ${esc(bits||'no compact details')}</small></div></div>`
 }).join('')
 const orderRows=(reconEvidence.recentOrders||[]).slice(0,5).map(row=>`<div class="line row"><div><b>${esc(row.underlying||'?')} ${esc(row.strategy||'order')} ×${esc(String(row.quantity??'?'))}</b><br><small>${esc(row.status||'unknown')} · ${esc(row.mode||'unknown')} · ${esc(row.theoryId||'no theory')}</small></div></div>`).join('')
 const prioritySymbols=['XLE','SPY','QQQ','IWM','SMH','TLT','GLD','SLV','USO','UUP','EEM','IBIT','NKE','NVO','NVDA','RGTI','BB','UUUU','LEN','KRE','CPER','FCX','COPX']
 const intradayScan=evidence.intradayScan||{}
 const scannerCandidateRows=(intradayScan.candidates||[]).slice(0,6).map(row=>`<div class="line row"><div><b>${esc(row.symbol||'?')} ${esc(row.direction||'')} ${esc(String(row.longStrike??'?'))}/${esc(String(row.shortStrike??'?'))}</b> <span class="status pending">score ${Number(row.score||0).toFixed(1)}</span><br><small>cost $${Number(row.costUsd||0).toFixed(0)} · RR ${Number(row.rewardRiskRatio||0).toFixed(2)} · breakeven ${Number(row.breakevenDistancePct||0).toFixed(1)}% away · haircut ${Number(row.executionHaircutPct||0).toFixed(0)}% · exp ${esc(row.expiration||'')} · scanner candidate, never a trade</small></div></div>`).join('')
 const quantSignal=evidence.quantSignalLatest?.latest||{}
 const quantQuoteTimes=Object.values(quantSignal.quotes||{}).map(row=>Date.parse(row?.timestamp||'')).filter(Number.isFinite)
 const quantLatestQuoteTs=quantQuoteTimes.length?new Date(Math.max(...quantQuoteTimes)).toISOString():null
 const quantQuoteAgeHours=quantLatestQuoteTs?(Date.now()-Date.parse(quantLatestQuoteTs))/3600000:null
 const quantQuoteTruth=quantLatestQuoteTs?`latest underlying quote ${time(quantLatestQuoteTs)} · quote tape ${quantQuoteAgeHours!=null&&quantQuoteAgeHours<2?'fresh':'stale/weekend-closed'}; never treat regenerated weekend signals as fresh regular-hours confirmation`:'underlying quote timestamps unavailable; fail closed'
 const quantSignalRows=(quantSignal.signals||[]).slice().sort((a,b)=>Number(b.score||0)-Number(a.score||0)).slice(0,7).map(row=>`<div class="line row"><div><b>${esc(row.underlying||'?')} ${esc(row.direction||'')} ${esc(row.strategy||'')}</b> <span class="status ${row.marketConfirmation==='confirmed'?'active':row.marketConfirmation==='conflicted'?'blocked':'pending'}">${Number(row.confidence||0).toFixed(2)} · score ${Number(row.score||0).toFixed(1)}</span><br><small>${esc(row.thesis||'no thesis')} · catalysts ${row.catalystCount??0} · evidence ${row.evidenceCount??0} · confirmation ${esc(row.marketConfirmation||'unknown')} · heuristic signal evidence, never order authority</small></div></div>`).join('')
 const quantSignalTruth=quantSignal.timestampUtc?`<div class="line row"><div><b>WWV options signal snapshot</b> <span class="status pending">${(quantSignal.signals||[]).length} signals</span><br><small>captured ${time(quantSignal.timestampUtc)} · ${quantQuoteTruth} · server quant autonomy remains off · repeated/24h-window pseudoreplication suppressed in calibration · signals are evidence, not theories or trades</small></div></div>${quantSignalRows}`:''
 const scannerRows=intradayScan.generatedAt?`<div class="line row"><div><b>WWV intraday scanner artifact</b> <span class="status pending">${(intradayScan.candidates||[]).length} candidates</span><br><small>generated ${time(intradayScan.generatedAt)} · tape rows ${(intradayScan.tape||[]).length} · market-open rows ${intradayScan.marketOpenCount??0} · errors ${(intradayScan.errors||[]).length} · stale weekend snapshots are evidence history, never order authority</small></div></div>${scannerCandidateRows}`:''
 const quotes=(marketIntel.quotes||[]).slice().sort((a,b)=>(prioritySymbols.indexOf(a.symbol)===-1?99:prioritySymbols.indexOf(a.symbol))-(prioritySymbols.indexOf(b.symbol)===-1?99:prioritySymbols.indexOf(b.symbol))).slice(0,12).map(row=>{
  const pct=Number(row.changePercent)
  return `<div class="line row"><div><b>${esc(row.symbol)}</b> <span class="status ${pct>=0?'active':'blocked'}">${Number.isFinite(pct)?(pct>=0?'+':'')+pct.toFixed(2)+'%':'—'}</span><br><small>${esc(row.name||'')} · ${esc(row.sector||'')} · $${Number(row.price||0).toFixed(2)}</small></div></div>`
 }).join('')
 const macroFmt=value=>value===null||value===undefined?'—':String(value)
 const seenMacro=new Set()
 const macroRelevance=row=>{
  const title=row.title||''
  if(row.manualCurated)return 3
  if(/Loan Prime Rate|CB Consumer Confidence|20-Year Bond Auction|Core PCE|PCE Price Index|Durable Orders|Personal Income|Personal Spending|New Home Sales/i.test(title))return 3
  if(row.country==='US'&&/GDP Growth Rate|Real GDP/i.test(title))return 3
  if(/API Crude Oil Stock|MBA Mortgage|Building Permits/i.test(title))return 2
  return row.priority?1:0
 }
 const lprDecision=evidence.lprReleaseDecision||{}
const lprDecisionRows=lprDecision.generatedAtUtc?`<div class="line row"><div><b>CN LPR release decision evidence</b> <span class="status ${lprDecision.releaseClass==='surprise-cut'?'active':lprDecision.releaseClass==='pending'?'pending':'blocked'}">${esc(lprDecision.releaseClass||'unknown')}</span><br><small>${esc(lprDecision.theoryImpact||'impact unavailable')} · generated ${time(lprDecision.generatedAtUtc)}</small></div></div>`:''
const lprOfficialRows=lprOfficial.timestampUtc?`<div class="line row"><div><b>CN official LPR watcher</b> <span class="status ${lprOfficial.state==='ok'?'active':'blocked'}">${esc(lprOfficial.state||'unknown')}</span><br><small>latest official ${esc(lprOfficial.latestDateCn||'unknown')} · 1y ${esc(String(lprOfficial.oneYearLprPct??'—'))}% · 5y ${esc(String(lprOfficial.fiveYearLprPct??'—'))}% · expected release present ${lprOfficial.expectedReleasePresent===true?'yes':lprOfficial.expectedReleasePresent===false?'no':'unknown'} · checked ${time(lprOfficial.timestampUtc)}</small></div></div>`:''
 const macroRows=(macroCalendar.rows||[]).map(row=>{
  let title=row.title||'macro event'
  if(title.includes('20-Year Bond Auction'))title='20-Year Bond Auction'
  const key=`${row.date}|${row.country}|${title}`
  if(seenMacro.has(key))return null
  seenMacro.add(key)
  return {...row,title,relevance:macroRelevance({...row,title})}
 }).filter(Boolean).filter(row=>row.relevance>=2||Number(row.importance)>=1).sort((a,b)=>b.relevance-a.relevance||String(a.date||'').localeCompare(String(b.date||''))).slice(0,20).map(row=>{
  const hot=row.priority?'active':'pending'
  const eventTs=Date.parse(row.date||'')
  const minutes=Number.isFinite(eventTs)?Math.round((eventTs-Date.now())/60000):null
  const countdown=minutes==null?'time unknown':minutes>=0?`T-${minutes>=120?Math.round(minutes/60)+'h':minutes+'m'}`:`released/late ${Math.abs(minutes)>=120?Math.round(Math.abs(minutes)/60)+'h':Math.abs(minutes)+'m'} ago`
  const relevanceDetail=row.manualCurated&&row.deskRelevance?` · ${esc(row.deskRelevance)}`:''
  const manualConsensus=row.manualConsensusOverride?` · manual survey baseline forecast ${esc(macroFmt(row.manualConsensusOverride.forecast))}/previous ${esc(macroFmt(row.manualConsensusOverride.previous))} overrides vendor ${esc(macroFmt(row.forecast))}`:''
  return `<div class="line row"><div><b>${esc(row.country||'?')} ${esc(row.title)}</b> <span class="status ${hot}">${row.correctedSchedule?'corrected schedule':row.manualCurated?'curated catalyst':row.priority?'desk catalyst':'calendar'}</span><br><small>${time(row.date)} · ${countdown} · forecast ${esc(macroFmt(row.forecast))} · previous ${esc(macroFmt(row.previous))} · actual ${esc(macroFmt(row.actual))} · ${esc(row.period||'')}${relevanceDetail}${manualConsensus}</small></div></div>`
 }).join('')
 const macroFuturePriority=['NQ=F','ES=F','RTY=F','^TNX','^FVX','^TYX','DX-Y.NYB','CL=F','BZG27.NYM','RB=F','HO=F','GC=F','BTC-USD','ETH-USD','JPY=X','^N225','000300.SS']
 const tenFive=macroFutures.derived?.tenFiveSpreadBp
 const tenFiveState=macroFutures.derived?.tenFiveSpreadState||'unknown'
 const tenFiveCurveRow=Number.isFinite(Number(tenFive))?`<div class="line row"><div><b>Ten-five curve proxy</b> <span class="status ${tenFiveState==='fresh'?(Number(tenFive)<=25?'blocked':'active'):'pending'}">${Number(tenFive).toFixed(1)}bp · ${esc(tenFiveState)}</span><br><small>liquid ^TNX minus ^FVX evidence · ≤25bp flattening stress · &gt;35bp repudiates KRE bank-curve stress; stale/unknown is explicit</small></div></div>`:''
 const macroFutureRows=macroFuturePriority.map(symbol=>(macroFutures.rows||[]).find(row=>row.symbol===symbol)).filter(Boolean).map(row=>{
  const pct=Number(row.vsBaselinePct)
  const active=row.newBarSinceBaseline===true
  return `<div class="line row"><div><b>${esc(row.label||row.symbol)}</b> <span class="status ${active?(pct>=0?'active':'blocked'):'pending'}">${active?`${Number.isFinite(pct)?(pct>=0?'+':'')+pct.toFixed(2)+'%':'—'} vs Friday close`:'weekend closed/unchanged'}</span><br><small>${esc(row.symbol)} · ${Number(row.price||0).toFixed(row.symbol?.includes('^T')?3:2)} · baseline ${esc(row.baselineBarTimeUtc||'unknown')} · ${esc(row.baselineSource||'baseline unknown')}</small></div></div>`
 }).join('')
 const finiteNumber=value=>value===null||value===undefined||value===''||!Number.isFinite(Number(value))?null:Number(value)
 const pctText=(value,digits=1)=>{
  const n=finiteNumber(value)
  return n==null?'unknown':`${n.toFixed(digits)}%`
 }
 const compactUsd=value=>{
  const n=finiteNumber(value)
  if(n==null)return 'unknown'
  const abs=Math.abs(n)
  const sign=n<0?'-':''
  if(abs>=1e9)return `${sign}$${(abs/1e9).toFixed(2)}b`
  if(abs>=1e6)return `${sign}$${(abs/1e6).toFixed(1)}m`
  return `${sign}$${abs.toFixed(0)}`
 }
 const cryptoAltRows=['ETH','SOL'].map(symbol=>{
  const row=cryptoBroadBySymbol[symbol]
  if(!row?.timestampUtc)return ''
  const price=finiteNumber(row.priceUsd)
  return `<div class="line row"><div><b>${symbol} broad perpetuals</b> <span class="status ${row.broadPositioningState==='crowded-long-rebuild'?'blocked':row.broadPositioningState==='unknown'?'pending':'active'}">${esc(row.broadPositioningState||row.state||'unknown')}</span><br><small>${price==null?'price unknown':`$${price>=100?price.toFixed(0):price.toFixed(2)}`} · ${pctText(row.priceChange24hPct)} 24h · funding ${pctText(row.fundingAnnualizedPct)} APR · ${pctText(row.longAccountPct,0)} long · OI ${compactUsd(row.openInterestUsd)} (${pctText(row.openInterestChange24hPct)})${(row.missingFields||[]).length?` · missing ${esc((row.missingFields||[]).join(','))}`:''}</small></div></div>`
 }).join('')
 const xleOverlay=evidence.xleOverlay?.evidenceAtUtc?evidence.xleOverlay:reopeningPack.xleOverlay
const xleOverlayEvidenceKeys=xleOverlay?(()=>{
 const preferred=['physicalImpairment','refinedProductImpairment','aggregateExports','iranProductionRecoveryClaim','usSupplyResponse','shipToShipAdaptationThreat','rubioHormuzRestorationClaim','blackSeaCrimeaEscalation','ilskyRefineryPhysicalDamageEvidence','hormuzTrafficMeasurementContradiction','redSeaMeasuredPortBehavior','taraGasRepeatedAttackCrewEvidence','redSeaAdaptationThreat','forwardPriceRepudiationRisk','majorContractAlphaContamination','regionalEquityReaction','gulfAttackIntensityAndHormuzTraffic']
 const metadata=new Set(['evidenceAtUtc','updatedAtUtc','broadSupplyShockLeg','freshMainstreamImpairmentConfirmed','reviewEnergyAlphaRequired'])
 const extras=Object.keys(xleOverlay).filter(key=>!metadata.has(key)&&!preferred.includes(key)&&['string','number','boolean'].includes(typeof xleOverlay[key]))
 return [...preferred,...extras]
})():[]
 const reopeningRows=reopeningPack.generatedAtUtc?`<div class="line row"><div><b>Reopening synthesis</b> <span class="status active">${esc(reopeningPack.cryptoInterpretation||'unknown')}</span><br><small>generated ${time(reopeningPack.generatedAtUtc)} · macro replication ${time(reopeningPack.macroGeneratedAtUtc)} · ${reopeningPack.readinessRowCount??0} readiness rows · ${reopeningPack.staticReadyTheoryIds?.length??0} statically ready</small></div></div><div class="line row"><div><b>Official China LPR</b><br><small>state ${esc(reopeningPack.lpr?.state||'unknown')} · release present ${reopeningPack.lpr?.expectedReleasePresent===true?'yes':reopeningPack.lpr?.expectedReleasePresent===false?'no':'unknown'} · next official ${esc(reopeningPack.lpr?.nextOfficialEventUtc||'unknown')} · T-2026-098 activates only on an official cut</small></div></div>${xleOverlay?.evidenceAtUtc?`<div class="line row"><div><b>Open XLE evidence overlay</b> <span class="status pending">${esc(xleOverlay.broadSupplyShockLeg||'unknown')}</span><br><small>evidence ${time(xleOverlay.evidenceAtUtc)} · updated ${time(xleOverlay.updatedAtUtc||xleOverlay.evidenceAtUtc)} · fresh mainstream impairment ${xleOverlay.freshMainstreamImpairmentConfirmed===true?'yes':'no'} · review energy alpha required ${xleOverlay.reviewEnergyAlphaRequired===true?'yes':'no'} · attack/loading evidence is adaptation-fragility evidence, not terminal impact/export-loss proof or permission to add · manual research overlay only, never exit/order authority</small><details class="unifiedmarkdown"><summary>physical/product/adaptation evidence</summary><div class="causalfacts">${xleOverlayEvidenceKeys.map(key=>xleOverlay[key]!=null?`<div><b>${esc(key)}</b> ${esc(String(xleOverlay[key]).slice(0,650))}</div>`:'').join('')}</div></details></div></div>`:''}${(reopeningPack.nearestTriggerRows||[]).slice(0,4).map(row=>`<div class="line row"><div><b>${esc(row.symbol||'?')} ${esc(row.direction||'')} ${esc(String(row.trigger??'—'))}</b><br><small>${esc(row.theoryId||'unknown')} · stale-weekend distance ${row.closeVsTriggerPct??'—'}% · valid ${esc(row.validThrough||'unknown')} · preparation evidence only</small></div></div>`).join('')}<small>Full machine-readable pack is replicated through desk-sync; weekend/extended evidence never validates regular-hours triggers and never creates order authority.</small>`:''
 const cryptoBroadRows=cryptoBroad.timestampUtc?`<div class="line row"><div><b>BTC broad perpetuals</b> <span class="status ${cryptoBroad.t089ContinuationEvidenceBlockedByCrowding?'blocked':'active'}">${esc(cryptoBroad.broadPositioningState||'unknown')}</span><br><small>$${finiteNumber(cryptoBroad.priceUsd)==null?'unknown':Number(cryptoBroad.priceUsd).toFixed(0)} · ${pctText(cryptoBroad.priceChange24hPct)} 24h · funding ${pctText(cryptoBroad.fundingAnnualizedPct)} APR · percentile ${finiteNumber(cryptoBroad.fundingYearPercentile)==null?'unknown':Number(cryptoBroad.fundingYearPercentile).toFixed(0)+'th'}</small></div></div><div class="line row"><div><b>Positioning</b><br><small>${pctText(cryptoBroad.longAccountPct,0)} accounts long · ${finiteNumber(cryptoBroad.longAccountsPerShort)==null?'unknown':Number(cryptoBroad.longAccountsPerShort).toFixed(2)} long/short · OI ${compactUsd(cryptoBroad.openInterestUsd)} (${pctText(cryptoBroad.openInterestChange24hPct)} 24h)${(cryptoBroad.missingFields||[]).length?` · missing ${esc((cryptoBroad.missingFields||[]).join(','))}`:''}${cryptoBroad.crowdedLongPersistenceMinutes!=null?` · crowded ${Number(cryptoBroad.crowdedLongPersistenceMinutes).toFixed(0)}m/${cryptoBroad.crowdedLongPersistenceSamples||0} samples`:''}</small></div></div><div class="line row"><div><b>Liquidations / ETF flow</b><br><small>24h liq ${compactUsd(cryptoBroad.liquidations24hUsd)} · shorts ${compactUsd(cryptoBroad.shortLiquidations24hUsd)} vs longs ${compactUsd(cryptoBroad.longLiquidations24hUsd)} · ETF latest ${compactUsd(cryptoBroad.spotEtfLatestNetFlowUsd)} / 5d ${compactUsd(cryptoBroad.spotEtfFiveDayNetFlowUsd)}</small></div></div>${cryptoAltRows}<small>${cryptoBroad.t089ContinuationEvidenceBlockedByCrowding?'T-2026-089 bullish continuation is evidence-blocked while this broad crowding persists; T-2026-097 still requires actual price rejection.':evidence.catalystGate?.crypto?.broadPositioning?.state!=='ok'?'Broad positioning evidence is incomplete/unknown, so the bullish capitulation-quality gate cannot fully validate; this is not a bearish activation.':'Broad crowding gate is not currently blocking T-2026-089; this does not create entry permission.'} Source ${esc(cryptoBroad.source||'broad crypto evidence')} · replicated ${time(cryptoBroad.timestampUtc)}.</small>`:''
 const cryptoGapRows=cryptoGap.generatedAtUtc?['IBIT','ETHA'].map(symbol=>{
  const row=cryptoGap.assets?.[symbol]||{}
  const dc=row.directionalContinuation||{}
  const ratio=row.gapTranslationRatioAbsMoveAtLeast1Pct||{}
  return `<div class="line row"><div><b>${symbol}/${esc(row.spotSymbol||'?')} gap translation</b> <span class="status ${row.forwardPointInTimeRows?'active':'pending'}">${row.forwardPointInTimeRows?'forward measuring':'discovery-only'}</span><br><small>${row.rowCount??0} weekly rows · forward ${row.forwardPointInTimeRows??0} · spot/gap corr ${Number(row.correlations?.weekendSpotVsOpeningGap??0).toFixed(3)} · median translation ${Number(ratio.median??0).toFixed(3)}</small></div><div><small>directional continuation all ${Number(dc.all?.meanPct??0).toFixed(3)}% / t ${Number(dc.all?.tStat??0).toFixed(2)} · ≥2% weekend ${Number(dc.absWeekendAtLeast2Pct?.meanPct??0).toFixed(3)}% / t ${Number(dc.absWeekendAtLeast2Pct?.tStat??0).toFixed(2)}</small></div></div>`
 }).join('')+`<small>Generated ${time(cryptoGap.generatedAtUtc)}. Weekend spot movement is already mostly impounded into opening ETF gaps; this is execution-timing evidence against naive chasing, never a reversal edge or order authority.</small>`:''
 const geopoliticalLiveblogRows=geopoliticalLiveblog.generatedAtUtc?`<div class="line row"><div><b>Liveblog watcher</b> <span class="status ${geopoliticalLiveblog.state==='ok'?'active':'blocked'}">${esc(geopoliticalLiveblog.state||'unknown')}</span><br><small>generated ${time(geopoliticalLiveblog.generatedAtUtc)} · parsed ${geopoliticalLiveblog.entriesParsed??0} · relevant ${geopoliticalLiveblog.relevantEntries??0} · new ${geopoliticalLiveblog.newEntries??0} · claim attribution preserved</small></div></div><div class="line row"><div><b>Latest relevant row</b><br><small>${esc(geopoliticalLiveblog.latestRelevantTitle||'none captured')} · ${geopoliticalLiveblog.latestRelevantTimeUtc?time(geopoliticalLiveblog.latestRelevantTimeUtc):'time unknown'}</small></div></div><small>Mainstream liveblog evidence is read-only scanning; claims are not independent verification, trigger validation, or order authority.</small>`:''
 const googleNewsRows=(()=>{
  if(!googleNews.generatedAtUtc)return ''
  const lanes={}
  for(const row of googleNews.rows||[]){
   if(!lanes[row.query])lanes[row.query]=[]
   lanes[row.query].push(row)
  }
  const laneRows=Object.entries(lanes).map(([lane,rows])=>{
   const preferredSource=source=>/^(Reuters|AP News|BBC|Bloomberg\.com|CNBC|WSJ|Al Jazeera|Los Angeles Times|The Globe and Mail|DW\.com|Le Monde\.fr|ABC News|PBS|Barron's|The New York Times|The Washington Post)/.test(source||'')
   const latest=rows.slice().reverse().find(row=>row.sourceQualityWarning)||rows.slice().reverse().find(row=>preferredSource(row.source))||rows[rows.length-1]||{}
   const source=latest.source||'source unknown'
   const quality=preferredSource(source)?'active':'pending'
   const theoryTags=(latest.theoryIds||[]).map(id=>`<span class="tag layer">${esc(id)}</span>`).join('')
   const link=latest.canonicalUrl||latest.googleNewsUrl||'#'
   const warning=latest.sourceQualityWarning?` · WARNING ${esc(latest.sourceQualityWarning)}${latest.manualSourceQualityReason?` — ${esc(latest.manualSourceQualityReason)}`:` canonical path ${esc(latest.canonicalPathDate||'unknown')} older than RSS; possible republication`}`:''
   return `<div class="line row"><div><b>${esc(lane)}</b> <span class="status ${quality}">${esc(source)}</span><br><small><a href="${esc(link)}" target="_blank" rel="noreferrer">${esc(latest.title||'none captured')}</a> · published ${latest.publishedAtUtc?time(latest.publishedAtUtc):'time unknown'} · rows ${rows.length}${warning}</small>${theoryTags?`<div class="factorchips">${theoryTags}</div>`:''}</div></div>`
  }).join('')
  const canonicalCount=(googleNews.rows||[]).filter(row=>row.canonicalUrl).length
  const warningCount=(googleNews.rows||[]).filter(row=>row.sourceQualityWarning).length
  const theoryCoverage=googleNews.theoryCoverage||{}
  const theoryCoverageCount=Object.keys(theoryCoverage).length
  const retainedEvidenceRows=googleNews.retainedEvidenceRows??(googleNews.rows||[]).length
  return `<div class="line row"><div><b>Google News catalyst scan</b> <span class="status ${googleNews.state==='ok'?'active':'blocked'}">${esc(googleNews.state||'unknown')} · ${googleNews.queriesOk??0}/${googleNews.queryCount??0} lanes</span><br><small>generated ${time(googleNews.generatedAtUtc)} · rows ${googleNews.rowsParsed??0} · new ${googleNews.newEntries??0} · canonical resolved ${canonicalCount} · republication warnings ${warningCount} · theory coverage ${theoryCoverageCount} across ${retainedEvidenceRows} retained rows · mixed-source discovery, not verified evidence</small></div></div>${laneRows}<small>Open the underlying publisher before treating any lead as causal evidence; source quality and claim attribution remain mandatory.</small>`
 })()
 const newsRows=(marketIntel.news||[]).slice().sort((a,b)=>(Number(b.impactScore||0)-Number(a.impactScore||0))||String(b.publishedAt||'').localeCompare(String(a.publishedAt||''))).slice(0,8).map(row=>`<div class="line"><b>${esc(row.title)}</b><br><small>${esc(row.source||'unknown source')} · ${time(row.publishedAt)} · impact ${Number(row.impactScore||0).toFixed(1)} · assets ${esc((row.impactedAssets||[]).slice(0,5).join(', ')||'—')}</small><br><small>${esc(row.summary||'')}</small></div>`).join('')
 const worldRows=(marketIntel.worldEvents||[]).slice().sort((a,b)=>String(b.timestamp||'').localeCompare(String(a.timestamp||''))).filter(row=>Number(row.severity||0)>=0.75).slice(0,10).map(row=>{
  const facts=Object.entries(row.facts||{}).slice(0,4).map(([key,value])=>`${key}: ${value}`).join(' · ')
  return `<div class="line"><b>${esc(row.label||row.entityId||'unnamed event')}</b> <span class="status ${row.kind==='maritime'?'active':'pending'}">${esc(row.kind||'unknown')}</span><br><small>${time(row.timestamp)} · severity ${Number(row.severity||0).toFixed(2)} · ${Number(row.latitude||0).toFixed(2)},${Number(row.longitude||0).toFixed(2)} · ${esc(facts)}</small></div>`
 }).join('')
 const geoCounts=Object.entries(geoEntities.kindCounts||{}).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([kind,count])=>`<span class="tag layer">${esc(kind)} ${count}</span>`).join('')
 const geoPluginCounts=Object.entries(geoEntities.topPluginCounts||{}).slice(0,8).map(([plugin,count])=>`<div class="line row"><div><b>${esc(plugin)}</b><br><small>${count} entities in bounded projection input</small></div></div>`).join('')
 const executionStatus=evidence.executionStatus||{}
 const execConfig=executionStatus.execution?.config||{}
 const execState=executionStatus.execution?.state||{}
 const executionTruth=executionStatus.capturedAt?`<div class="line"><b>Broker execution boundary</b> <span class="status ${execState.connectionStatus==='connected'&&!execState.autonomyEnabled?'active':'blocked'}">${esc(execState.connectionStatus||'unknown')} · autonomy ${execState.autonomyEnabled?'ON':'off'}</span><br><small>captured ${time(executionStatus.capturedAt)} · mode ${esc(execState.mode||execConfig.mode||'unknown')} · positions ${execState.openPositions??'—'}/${execConfig.maxOpenPositions??'—'} · buying power ${execState.buyingPower==null?'unavailable':`$${Number(execState.buyingPower).toFixed(2)}`} · portfolio read ${execState.portfolioReadComplete===true?'complete':execState.portfolioReadComplete===false?'incomplete':'unknown'} · daily premium $${Number(execState.dailyPremiumUsd||0).toFixed(0)}/$${Number(execConfig.maxDailyPremiumUsd||0).toFixed(0)}</small><div class="factorchips"><span class="tag layer">order ≤$${Number(execConfig.maxPremiumUsd||0).toFixed(0)}</span><span class="tag layer">confidence ≥${Math.round(Number(execConfig.minConfidence||0)*100)}%</span><span class="tag layer">contracts ≤${execConfig.maxContractsPerSignal??'—'}</span><span class="tag layer">stop ${Number(execConfig.exitStopLossPct||0).toFixed(0)}%</span><span class="tag layer">take-profit gate ${Number(execConfig.exitTakeProfitPct||0).toFixed(0)}%</span><span class="tag layer">min exit DTE ${execConfig.exitMinDte??'—'}</span></div>${execState.lastError?`<small class="negative">last execution error: ${esc(execState.lastError)}</small>`:'<small>No current execution error. Autonomy remains off; agent-directed execution is delegated.</small>'}</div>`:'<small>Execution status evidence unavailable.</small>'
 const spreadRiskTotals=(reconEvidence.spreads||[]).reduce((acc,row)=>{
  const units=Number(row.units)||1
  const cost=Number(row.costBasisPerUnit)
  const mark=Number(row.valuePerUnit)
  const width=Math.abs(Number(row.shortStrike)-Number(row.longStrike))*100
  if(Number.isFinite(cost)&&Number.isFinite(width)&&width>0){
   acc.maxLossUsd+=cost*units
   acc.maxProfitUsd+=Math.max(0,width-cost)*units
   acc.widthUsd+=width*units
  }
  if(Number.isFinite(mark))acc.markValueUsd+=mark*units
  if(Number.isFinite(cost))acc.costUsd+=cost*units
  return acc
 },{maxLossUsd:0,maxProfitUsd:0,widthUsd:0,markValueUsd:0,costUsd:0})
 const buyingPower=Number(execState.buyingPower)
 const riskUtilization=executionStatus.capturedAt?`<div class="line"><b>Defined-risk portfolio utilization</b> <span class="status ${spreadRiskTotals.maxLossUsd>0&&Number.isFinite(buyingPower)&&spreadRiskTotals.maxLossUsd/buyingPower<=.05?'active':'pending'}">${(reconEvidence.spreads||[]).length} spread${(reconEvidence.spreads||[]).length===1?'':'es'} · max loss $${spreadRiskTotals.maxLossUsd.toFixed(0)}${Number.isFinite(buyingPower)&&buyingPower>0?` / ${(spreadRiskTotals.maxLossUsd/buyingPower*100).toFixed(1)}% BP`:''}</span><br><small>cost $${spreadRiskTotals.costUsd.toFixed(0)} · mark $${spreadRiskTotals.markValueUsd.toFixed(0)} · unrealized $${(spreadRiskTotals.markValueUsd-spreadRiskTotals.costUsd).toFixed(0)} · max profit $${spreadRiskTotals.maxProfitUsd.toFixed(0)} · width value ${spreadRiskTotals.widthUsd>0?(spreadRiskTotals.markValueUsd/spreadRiskTotals.widthUsd*100).toFixed(1)+'%':'—'} · working ${executionStatus.positions?.workingOrderCount??'—'} · unmanaged ${executionStatus.positions?.unmanagedCount??'—'}</small></div>`:''
 const riskRows=(evidence.positionRiskMonitors?.monitors||[]).map(row=>{
  const payload=row.payload||{}
  const decision=row.exitDecision||{}
  const reviews=Object.entries(row.reviewFlags||{}).filter(([,value])=>value===true).map(([key])=>key.replaceAll('_',' '))
  const facts=[['underlying',payload.xleLatest],['spread value',payload.spreadValuePerUnit],['pnl %',payload.pnlPct==null?null:Number(payload.pnlPct).toFixed(1)],['Brent',payload.activeBrent],['products',payload.productPositiveOrOutperformingCount!=null?`${payload.productPositiveOrOutperformingCount}/${payload.productEvidenceCount??'—'}`:null],['refiner-product pillar',payload.refinerProductPillarConfirmed===true?'yes':payload.refinerProductPillarConfirmed===false?'no':payload.refinerProductPillarConfirmed===null?'unknown':null],['confirmation pillars',payload.energyAlphaConfirmationCount!=null?`${payload.energyAlphaConfirmationCount}/${payload.energyAlphaEvidenceCount??'—'}`:null],['Hormuz crossings',payload.hormuzCrossings24h],['UKMTO tanker attacks 24h',payload.ukmtoTankerAttacks24h]].filter(([,value])=>value!==null&&value!==undefined).map(([label,value])=>`<span class="tag layer">${esc(label)} ${esc(String(value))}</span>`).join('')
  const cls=decision.action==='exit'||reviews.length?'blocked':decision.action==='skip'?'pending':'active'
  return `<div class="line row"><div><b>${esc(row.id.toUpperCase())} risk monitor</b> <span class="status ${cls}">${esc(decision.action||row.state||'unknown')}</span><br><small>${esc(decision.reason||'no exit reason')} · observed ${time(row.observedAtUtc)} · age ${row.ageSeconds??'—'}s · ${esc(row.authority||'observation-only')}</small><div class="factorchips">${facts}</div>${reviews.length?`<small class="negative">active review: ${esc(reviews.join(', '))}</small>`:'<small>No active invalidation/review flags.</small>'}${payload.overlayPhysicalImpairment?`<br><small>${esc(payload.overlayPhysicalImpairment)}</small>`:''}</div></div>`
 }).join('')
 const quota=state?.quota||{}
 const pulse=state?.pulse||{}
 const activeJobs=(state?.jobs||[]).filter(active).length
 const mailboxRows=(state?.mailbox||[]).slice(0,4).map(row=>`<div class="line row"><div><b>${esc(row.name)}</b><br><small>${esc((row.preview||'').slice(0,160))}</small></div><span class="status ${row.priority?'pending':'active'}">${row.priority?'priority':'queued'}</span></div>`).join('')
 const memoryNotes=(state?.notes||[]).slice().sort((a,b)=>Number(b.time||0)-Number(a.time||0))
 const memoryRows=memoryNotes.slice(0,3).map(note=>`<div class="line row"><div><b>${esc(note.name||'untitled note')}</b><br><small>${esc(note.kind||'note')} · ${note.time?time(new Date(Number(note.time)).toISOString()):'time unknown'} · ${Math.round(Number(note.size||0)/1024)} KiB · version ${esc(String(note.version||'').slice(0,10)||'unversioned')}</small></div></div>`).join('')
 const outletGate=state?.revenue?.gate||{}
 const outletRows=(state?.revenue?.outlets||[]).slice(0,4).map(row=>`<div class="line row"><div><b>${esc(row.name||row.id)}</b> <span class="status ${row.status==='holdout'?'pending':row.status==='armed'?'active':'blocked'}">${esc(row.status||'unknown')}</span><br><small>${esc(row.channel||'channel unknown')} · evidence ${esc(row.evidence||'none')} · gate ${esc(row.gate||'none')}</small></div></div>`).join('')
 const providerRows=(state?.providers||[]).map(row=>`<span class="tag layer">${esc(row.label||row.id)} · ${esc(row.detail||'')}</span>`).join('')
 const missionEvidence=planEvidenceData||{}
 const orchestrationTruth=`<div class="line"><b>Bliss orchestration boundary</b> <span class="status ${quota.alert?'pending':'active'}">quota ${quota.unitsUsed??'—'}/${quota.dailyUnitCap??'—'}</span><br><small>pulse ${pulse.lastRun?time(pulse.lastRun):'not run'} · active jobs ${activeJobs} · mailbox directives ${state?.mailbox?.length??0} · market-hours gate ${quota.marketHours?'open':'closed/unknown'}</small></div><div class="line"><b>Mission proof artifacts</b> <span class="status ${missionEvidence.failing?'pending':'active'}">${missionEvidence.count??0} artifacts · ${missionEvidence.passing??0} passing · ${missionEvidence.failing??0} failing · ${missionEvidence.observing??0} observing</span><br><small>Machine-checked plan evidence is inspection truth, not permission to expand automation or authority.</small></div><div class="line"><b>Provider/native memory surfaces</b> <span class="status active">${state?.notes?.length??0} memory notes · ${(state?.revenue?.outlets||[]).length} outlets</span><br><small>Outlets gate: active ${outletGate.active??'—'}/${outletGate.cap??'—'} · queued ${outletGate.queued??'—'} · paper pnl $${Number(outletGate.paperPnl||0).toFixed(2)} · external spend $${Number(outletGate.externalSpend||0).toFixed(2)}. Memory vault, approvals, budget gates, artifact evidence, and Mind corpus remain native Bliss surfaces linked below; the unified panel does not duplicate or bypass their controls.</small><div class="factorchips">${providerRows||'<span class="tag layer">provider chain unavailable</span>'}</div></div><h4>Latest memory vault entries</h4>${memoryRows||'<small>No memory note summaries replicated.</small>'}<h4>Outbound/evidence outlets</h4>${outletRows||'<small>No outlet evidence replicated.</small>'}${mailboxRows||'<small>No mailbox directives visible.</small>'}`
 const watcherHealth=unification.watcherHealth||{}
 const watcherRows=(watcherHealth.freshness||[]).map(row=>`<div class="line row"><div><b>${esc(row.name)}</b><br><small>${esc(row.timestampUtc?time(row.timestampUtc):'timestamp unavailable')}</small></div><span class="status ${row.fresh?'active':'blocked'}">${row.fresh?'fresh':'stale'} · ${Number(row.ageMinutes??0).toFixed(1)}m</span></div>`).join('')
 const evidenceAuditRows=(manifest.files||[]).map(file=>{
  const ageMinutes=manifest.generatedAtUtc&&file.mtime?Math.max(0,(Date.parse(manifest.generatedAtUtc)-Date.parse(file.mtime))/60000):null
  const state=file.state||'replicated'
  const cls=file.error||state==='unavailable'?'blocked':state!=='replicated'?'pending':ageMinutes!=null&&ageMinutes>65?'pending':'active'
  return {file,ageMinutes,state,cls,html:`<div class="line row"><div><b>${esc(file.output||file.source||'evidence artifact')}</b> <span class="status ${cls}">${esc(state)}</span><br><small>${esc(file.source||'generated artifact')} · age ${ageMinutes==null?'—':ageMinutes.toFixed(1)+'m'} · ${(Number(file.bytes||0)/1024).toFixed(1)} KiB${file.error?` · ${esc(String(file.error).slice(0,100))}`:''}</small></div></div>`}
 }).sort((a,b)=>(a.cls==='blocked'?0:a.cls==='pending'?1:2)-(b.cls==='blocked'?0:b.cls==='pending'?1:2)||(b.ageMinutes??-1)-(a.ageMinutes??-1)).slice(0,12).map(row=>row.html).join('')
 const artifactEvidence=evidence.artifactMirror||{}
 const shadowEvidence=evidence.shadowDataGate||{}
 const connectorEvidence=evidence.sasMirrorConnector||{}
 const shadowGate=shadowEvidence.data?.rungOneDataGate||{}
 const shadowMeasurement=shadowEvidence.data?.measurement||{}
 const artifactTruth=`<div class="line"><b>Artifact/evidence truth</b> <span class="status ${artifactEvidence.unresolvedDivergences?'blocked':artifactEvidence.artifactCount?'active':'pending'}">${artifactEvidence.artifactCount??0} artifacts · ${artifactEvidence.unresolvedDivergences??'—'} unresolved divergences</span><br><small>mirror ${artifactEvidence.artifactCount?'populated':'truthfully empty/dormant'} · connector ${esc(connectorEvidence.state||'unknown')} · writer ${connectorEvidence.writerHealth?.enabled?'enabled':'disabled'} · replication is read-only evidence, never execution authority</small></div><div class="line"><b>Shadow data gate</b> <span class="status ${shadowGate.dataLayerReady?'active':'blocked'}">${shadowGate.dataLayerReady?'ready':'not ready'} · ${esc(shadowEvidence.state||'unavailable')}</span><br><small>input measured ${(Number(shadowMeasurement.inputMeasurementCoverageRatio||0)*100).toFixed(1)}% · captured ${(Number(shadowMeasurement.inputCapturedCoverageRatio||0)*100).toFixed(1)}% · hidden gate ${shadowGate.hiddenGateReady?'yes':'no'} · coverage sufficient ${shadowGate.inputCoverageSufficient?'yes':'no'}</small></div>`
 const backupEvidence=unification.backup||{}
 const backupFiles=backupEvidence.files||[]
 const cloudBytes=backupFiles.reduce((sum,file)=>sum+Number(file.bytes||0),0)
 const backupCounts=backupEvidence.databaseCounts||{}
 const latestLocal=local.latestSync||{}
 const agentLink=local.agentLink||{}
 const localCounts=latestLocal.restoreCounts||{}
 const offsiteBackup=evidence.offsiteBackup||{}
 const offsiteUpload=offsiteBackup.lastUpload||{}
 const offsiteRemote=offsiteBackup.remoteVerification||{}
 const localChunked=latestLocal.chunkedSqlite||{}
 const localStackVerified=latestLocal.localStackSync?.stackStatus?.verifiedLater||{}
 const localPortTruth=['postgres55432','meridian4317','localLink4318','wwv8080'].map(name=>`${name.replace(/\d+$/,'')}:${localStackVerified[name]===true?'open':localStackVerified[name]===false?'closed':'unknown'}`).join(' ')
 const catalystGate=evidence.catalystGate||{}
 const mondayPreflight=evidence.mondayPreflight||{}
 const preflightFailed=(mondayPreflight.checks||[]).filter(row=>row.pass!==true)
 const preflightTruth=mondayPreflight.generatedAtUtc?`<div class="line row"><div><b>Monday preflight</b> <span class="status ${mondayPreflight.pass===true?'active':'blocked'}">${mondayPreflight.pass===true?'passing':'failing'} · ${(mondayPreflight.checks||[]).length-preflightFailed.length}/${(mondayPreflight.checks||[]).length} checks</span><br><small>generated ${time(mondayPreflight.generatedAtUtc)} · failures ${preflightFailed.map(row=>esc(row.name||row.command||'unknown')).join(', ')||'none'} · evidence gate only, never order permission</small></div></div>`:''

 const catalystCrypto=catalystGate.crypto||{}
 const catalystEnergy=catalystGate.energy||{}
 const catalystRates=catalystGate.rates||{}
 const catalystRel=catalystGate.equityRelative||{}
 const catalystMetals=catalystGate.metals||{}
 const catalystLpr=catalystGate.lpr||{}
 const catalystPce=catalystGate.usPceInterpretation||{}
 const strictRefinerProductPillar=catalystEnergy.refinerProductTransmissionConfirmed===true?(Number(catalystEnergy.productEvidenceCount||0)>0?Number(catalystEnergy.productPositiveOrOutperformingCount||0)>=1:true):catalystEnergy.refinerProductTransmissionConfirmed
 const backupRoot=backupEvidence.backupRoot||{}
 const backupDelta=backupEvidence.latestSnapshotDelta||{}
 const backupChunks=backupEvidence.chainSqliteChunks||{}
 const backupChunkTruth=backupChunks.chunkCount?` · chain SQLite chunked ${(Number(backupChunks.bytes||0)/1048576).toFixed(0)} MiB as ${backupChunks.chunkCount} verified chunks/${backupChunks.uniqueChunkCount} unique`:''
 const backupCapacity=backupRoot.bytes?` · physical root ${(backupRoot.bytes/1073741824).toFixed(2)} GiB/${backupRoot.snapshotCount??0} snapshots (${backupRoot.deduplicatedInodeCount??'—'} unique inodes; logical ${(Number(backupRoot.logicalBytes||backupRoot.bytes)/1073741824).toFixed(2)} GiB) · free ${(Number(backupRoot.availableBytes||0)/1073741824).toFixed(1)} GiB · est ${Number(backupRoot.estimatedDaysCapacityAtCurrentRate||0).toFixed(1)}d at current rate`:''
 const backupDeltaTruth=backupDelta.logicalBytes?` · latest reuse ${Number(backupDelta.reusePct||0).toFixed(1)}% overall/${Number(backupDelta.chainSqliteChunkReusePct||0).toFixed(1)}% chain chunks vs prior (local capacity only; offsite packs stay self-contained)`:''
 const controlShadow=unification.controlPlaneRehearsal||{}
const controlProcess=unification.processControlRehearsal||{}
const controlIntent=unification.executionIntentRehearsal||{}
const controlApproval=data.migrationApproval||{}
const controlProcessChecks=controlProcess.checks||{}
const controlPlaneTruth=`<p><b>Control-plane rehearsal matrix</b> shadow actions ${controlShadow.checks?.actions??0}/${controlShadow.checks?.requests??0} ${controlShadow.passed===true?'passing':'not passing'} · clean restart ${controlProcessChecks.restartAfterCleanStop===true?'pass':'fail'} · SIGKILL detection ${controlProcessChecks.crashDetected===true?'pass':'fail'} · wrong-owner rejection ${controlProcessChecks.wrongOwnerRejected===true?'pass':'fail'} · stale-generation rejection ${controlProcessChecks.staleGenerationRejected===true?'pass':'fail'} · signed intents ${controlIntent.checks?.verifiedNotExecuted??0} verified / ${controlIntent.checks?.rejected??0} rejected / ${controlIntent.checks?.executedRows??0} executed · production control ${controlApproval.productionControlEnabled===true?'enabled':'disabled'} · executor ${esc(controlApproval.boundedProductionExecutor?.state||'unavailable')} · exact remaining gate: written operator signoff, never self-approved.</p>`
const atlasScaleTruth=`<p><b>Native Atlas scale proof</b> <span class="status ${atlasAcceptance.pass===true?'active':'pending'}">${atlasAcceptance.pass===true?'passing':'not currently passing'} · ${Number(atlasAcceptance.scale?.renderedEvents||0).toLocaleString()} rendered</span><br><small>${Number(atlasAcceptance.scale?.signedSampleEntities||geoEntityIndex.returnedEntities||0).toLocaleString()} bounded signed-service rows · ${Number(atlasAcceptance.scale?.storedEntities||geoEntityIndex.totalEntities||0).toLocaleString()} upstream total entities · ${Number(atlasAcceptance.scale?.layerCount||Object.keys(geoEntities.layers||{}).length).toLocaleString()} layers · artifact ${atlasAcceptance.generatedAt?time(atlasAcceptance.generatedAt):'unavailable'} · truncation ${atlasAcceptance.scale?.truncated?'explicit':'unknown'} · zero-key cockpit/producer split; bounded service sample proof, not full firehose ownership or complete interactive parity.</small></p>`
const continuityTruth=`${atlasScaleTruth}<p><b>Cloud backup continuity</b> ${esc(backupEvidence.snapshot||'missing')} · ${(cloudBytes/1048576).toFixed(1)} MiB logical protected payload${backupEvidence.exportInProgress?` · export in progress ${esc(backupEvidence.exportingSnapshot||'latest')}; showing latest complete`:''}${backupEvidence.verificationPendingSnapshot?` · verification pending ${esc(backupEvidence.verificationPendingSnapshot)}; showing latest scratch-verified restorable snapshot`:''}${backupCapacity}${backupChunkTruth}${backupDeltaTruth} · desk theories ${backupCounts.desk_theories??'—'} · theory events ${backupCounts.desk_theory_events??'—'} · broker orders ${backupCounts.broker_orders??'—'} · journal rows ${backupCounts.desk_journal??'—'}.</p><p><b>Local encrypted restore</b> ${esc(latestLocal.snapshot||'offline/missing')} · artifacts ${latestLocal.artifactMembers??'—'} · plaintext uploaded ${latestLocal.plaintextUploaded===false?'no':'unknown'} · private key transferred ${latestLocal.privateKeyTransferred===false?'no':'unknown'} · local link ${local.monitorState?.healthy===true?'healthy':'not healthy'} · agent-link ${esc(agentLink.state||'unavailable')} ${agentLink.statusAgeMinutes==null?'unknown age':Number(agentLink.statusAgeMinutes).toFixed(0)+'m stale'} · queued ${agentLink.pendingCount??'—'} · local theories ${localCounts.desk_theories??'—'} / broker orders ${localCounts.broker_orders??'—'}${localChunked.chunkCount?` · chain sqlite ${localChunked.chunkCount} chunks/${(Number(localChunked.bytes||0)/1048576).toFixed(0)} MiB verified`:''}${localStackVerified.wwv8080!=null?` · inspection ports ${localPortTruth} · local WWV ${esc(localStackVerified.wwvMode||'unknown')}`:''}.</p><p><b>Offsite ciphertext replication</b> ${esc(offsiteBackup.state||'unavailable')} · snapshot ${esc(offsiteBackup.snapshot||'—')} · plaintext uploaded ${offsiteBackup.plaintextUploaded===false?'no':'unknown'} · ciphertext only ${offsiteBackup.ciphertextOnly===true?'yes':'unknown'}${offsiteUpload.packBytes?` · pack ${(Number(offsiteUpload.packBytes)/1048576).toFixed(1)} MiB`:''} · remote ${esc(offsiteRemote.state||'unverified')}${offsiteRemote.hashMatches===true?' · digest match':''}${offsiteBackup.detail?` · ${esc(String(offsiteBackup.detail).slice(0,220))}`:''}</p><p><b>How to read backup truth</b> Physical root capacity is local disk after hardlink dedupe; logical payload is what would be restored if every snapshot were independent. Dedupe reduces local capacity use, not the self-contained offsite pack size. Ciphertext-only replication means the cloud can verify upload integrity but cannot read or decrypt the pack. A remote digest match proves the ciphertext arrived unchanged; it is not Windows-side decrypt/restore proof. The decrypting private key remains on Windows, so plaintext upload and cloud plaintext restore are impossible by design while local decrypt verification is pending reconnect.</p>${controlPlaneTruth}`
 const markdownPanel=(title,text,open=false)=>`<details class="unifiedmarkdown" ${open?'open':''}><summary>${esc(title)}</summary><div class="letterdraftwrap"><div class="letterdraft page">${markdown(text||'*Evidence unavailable.*')}</div></div></details>`
 const geoCountRows=(geoEntityIndex.entities||[]).length?geoEntityIndex.entities:(geoEntities.entities||[])
 const selectedKindCounts={}
 for(const entity of geoCountRows)selectedKindCounts[entity.kind||'unknown']=(selectedKindCounts[entity.kind||'unknown']||0)+1
 if(!Object.keys(selectedKindCounts).length)Object.assign(selectedKindCounts,geoEntities.selectedKindCounts||{})
 const selectedKinds=wwvGeoKindSelection()
 const wwvKindControls=['all',...Object.keys(selectedKindCounts)].map(kind=>`<button class="tag layer ${kind==='all'?(wwvGeoKind==='all'?'on':''):(selectedKinds.has(kind)?'on':'')}" data-wwv-geo-kind="${esc(kind)}" title="${kind==='all'?'Show all entity layers':'Toggle this entity layer independently'}">${esc(kind)}${kind==='all'?` ${geoCountRows.length} idx`:` ${selectedKindCounts[kind]} idx`}</button>`).join('')
 const wwvRegionControls=Object.entries(WWV_GEO_REGIONS).map(([id,spec])=>`<button class="tag layer ${wwvGeoRegion===id?'on':''}" data-wwv-geo-region="${esc(id)}">${esc(spec.label)}</button>`).join('')
 const alertCandidates=[]
 const alertSeen=new Set()
 for(const row of wwvGeoRenderRows(geoEntities)){
  if(row.entity?.entityId&&!alertSeen.has(row.entity.entityId)){
   alertSeen.add(row.entity.entityId)
   alertCandidates.push(row.entity)
  }
 }
 for(const entity of wwvGeoIndexEntities()){
  if(entity.entityId&&!alertSeen.has(entity.entityId)&&wwvGeoEntityMatches(entity)){
   alertSeen.add(entity.entityId)
   alertCandidates.push(wwvEntityDetail(entity))
  }
 }
 const gateLine=(label,value,detail)=>`<div class="line row"><div><b>${esc(label)}</b> <span class="status ${value===true?'active':value===false?'blocked':'pending'}">${value===true?'pass':value===false?'fail':'unknown'}</span><br><small>${esc(detail||'evidence unavailable')}</small></div></div>`
 const broadCrowd=(catalystCrypto.broadCrowdedLongSymbols||[]).join('/')||'none'
 const cryptoTransition=evidence.cryptoContinuationGate||{}
 const tacticalAlertRows=(evidence.tacticalTriggerAlerts?.rows||[]).map(row=>{
  const d=row.details||{}
  const bits=[d.activeBrent!=null?`Brent ${d.activeBrent}`:null,d.xleAlphaVsSpyPct!=null?`XLE alpha ${d.xleAlphaVsSpyPct}pp`:null,d.pnlPct!=null?`P&L ${Number(d.pnlPct).toFixed(1)}%`:null,d.broadCrowdedLongSymbols?.length?`crowded ${d.broadCrowdedLongSymbols.join('/')}`:null,d.blockers?.length?`blockers ${d.blockers.join('; ')}`:null,d.exitDecision?.action?`exit ${d.exitDecision.action}:${d.exitDecision.reason||''}`:null].filter(Boolean).join(' · ')
  return `<div class="line row"><div><b>${esc(row.kind||'alert')}</b> <span class="status pending">${esc(row.time?time(row.time):'time unknown')}</span><br><small>${esc(bits||row.note||'evidence-only alert')}</small></div></div>`
 }).join('')
 const fdaLabel=evidence.fdaLabelWatch||{}
 const fdaLabelRows=(fdaLabel.rows||[]).map(row=>`<div class="line row"><div><b>${esc(row.symbol||row.id||'FDA label')} ${esc(row.drug||'')}</b> <span class="status ${row.labelUpdateDetected===true?'pending':row.state==='ok'?'active':'blocked'}">${row.labelUpdateDetected===true?'label update — review required':row.labelUpdateDetected===false?'no new label':'unknown'}</span><br><small>SPL v${row.latestSplVersion??'—'} · published ${esc(row.latestPublishedDate||'—')} · baseline v${row.baselineSplVersion??'—'} · content/direction/commercial meaning require document review · never order authority</small></div></div>`).join('')
 const fdaOutcomeRows=fdaOutcome.state==='available'?`<div class="line row"><div><b>FDA outcome review</b> <span class="status ${fdaOutcome.approvalReviewCount?'pending':'active'}">${fdaOutcome.approvalReviewCount??0} approval reviews</span><br><small>${(fdaOutcome.rows||[]).slice(0,4).map(row=>`${esc(row.ticker||'?')} ${esc(row.state||'unknown')}`).join(' · ')||'no rows'} · absence is not CRL evidence · manual indication review required before actualization</small></div></div>`:''
 const gulfTape=['KSA','2222.SR'].map(sym=>{const row=(catalystEnergy.gulfRows||{})[sym];return row?`${sym==='KSA'?'KSA':'Aramco'} ${row.sessionChangePct??'—'}%/${row.quoteState||'unknown'}`:null}).filter(Boolean).join(' · ')||'no Gulf tape replicated'
 const catalystGateRows=[
  gateLine('crypto transition watcher',Boolean(cryptoTransition.updatedAtUtc),`last processed catalyst ${esc(cryptoTransition.lastCatalystGeneratedAtUtc||'none')} · alerts emitted ${esc((cryptoTransition.alertsEmitted||[]).join('/')||'none')} · blockers ${esc(((cryptoTransition.prior||{}).blockers||[]).join('; ')||'unknown')}`),
  gateLine('crypto bullish capitulation recovery',catalystCrypto.positioningCapitulationRecovery,`broad crowded ${broadCrowd} · BTC +3% UTC ${catalystCrypto.bitcoinUtcDayPositive3Pct===true?'yes':catalystCrypto.bitcoinUtcDayPositive3Pct===false?'no':'unknown'} · VWAP ${catalystCrypto.positioning?.markAboveRolling24hTurnoverVwap===true?'above':catalystCrypto.positioning?.markAboveRolling24hTurnoverVwap===false?'below':'unknown'} · positioning evidence age ${catalystCrypto.broadPositioning?.ageMinutes??'—'}m · large-cap basket ${catalystCrypto.marketStructure?.largeCapBasketChange24hPct??'—'}% · stable dominance ${catalystCrypto.marketStructure?.stablecoinDominanceCombinedPct??'—'}%/${catalystCrypto.marketStructure?.state||'missing'}`),
  gateLine('crypto continuation quality',catalystCrypto.bitcoinContinuationQualityConfirmed,`BTC ${catalystCrypto.bitcoinLast??'—'} · ≥48k acceptance ${catalystCrypto.bitcoinTrendlineAcceptance48000===true?'yes':catalystCrypto.bitcoinTrendlineAcceptance48000===false?'no':'unknown'} · spot-demand overlay ${catalystCrypto.spotDemandEvidence?.materiallyImproved===true?'improved':catalystCrypto.spotDemandEvidence?.materiallyImproved===false?'not improved':'unknown'} · ${catalystCrypto.spotDemandEvidence?.summary||'no bounded interpretation replicated'}`),
  gateLine('China official LPR cut',catalystLpr.officialCutConfirmed,`latest ${catalystLpr.latestDateCn||'—'} · 1y ${catalystLpr.oneYearLprPct??'—'}% · 5y ${catalystLpr.fiveYearLprPct??'—'}% · release present ${catalystLpr.expectedReleasePresent===true?'yes':catalystLpr.expectedReleasePresent===false?'no':'unknown'}`),
  gateLine('post-LPR Asia cash tape',catalystLpr.asiaTapeReaction?.asiaTapePositiveConfirmation,`${catalystLpr.asiaTapeReaction?.state||'pending/unknown'} · positive symbols ${catalystLpr.asiaTapeReaction?.positiveSymbolCount??0}/${catalystLpr.asiaTapeReaction?.evidenceSymbolCount??0} · event ${catalystLpr.asiaTapeReaction?.eventUtc||'—'} · release-to-open confounding explicit, never order authority`),
  gateLine('Wednesday hot-PCE duration evidence',catalystPce.hotConfirmed,`manual post-release interpretation · ${catalystPce.summary||'not released/unknown'}`),
  gateLine('Wednesday soft-PCE duration evidence',catalystPce.softConfirmed,`manual post-release interpretation · ${catalystPce.summary||'not released/unknown'}`),
  gateLine('crypto bearish rejection',catalystCrypto.bitcoinBelow45000===true&&catalystCrypto.ethOrSolNegative===true?true:catalystCrypto.bitcoinBelow45000===null||catalystCrypto.ethOrSolNegative===null?null:false,`BTC below45k ${catalystCrypto.bitcoinBelow45000===true?'yes':catalystCrypto.bitcoinBelow45000===false?'no':'unknown'} · ETH/SOL negative ${catalystCrypto.ethOrSolNegative===true?'yes':catalystCrypto.ethOrSolNegative===false?'no':'unknown'}`),
  gateLine('hawkish duration',catalystRates.hawkishDurationConfirmed,`30y ${catalystRates.thirtyYear?.last??'—'} · long-bond window ${catalystRates.longBondFuture?.windowChangePct??'—'}% · quote ages ${catalystRates.thirtyYear?.quoteAgeSeconds??'—'}s/${catalystRates.longBondFuture?.quoteAgeSeconds??'—'}s`),
  gateLine('energy physical/alpha review',catalystEnergy.aboveRoughly88===true&&(Number(catalystEnergy.xleAlphaVsSpyPct)>=0.5||Number(catalystEnergy.xopAlphaVsSpyPct)>=0.5)?true:catalystEnergy.aboveRoughly88==null?null:false,`Brent ${catalystEnergy.activeBrent?.last??'—'} · XLE alpha ${catalystEnergy.xleAlphaVsSpyPct??'—'}pp · XOP alpha ${catalystEnergy.xopAlphaVsSpyPct??'—'}pp · refiners strong ${catalystEnergy.refinerOutperformCount??'—'}/${catalystEnergy.refinerEvidenceCount??'—'} · products supportive ${catalystEnergy.productPositiveOrOutperformingCount??'—'}/${catalystEnergy.productEvidenceCount??'—'} · strict refiner-product pillar ${strictRefinerProductPillar===true?'yes':strictRefinerProductPillar===false?'no':'unknown'} · backwardated ${catalystEnergy.brentCurve?.backwardated===true?'yes':catalystEnergy.brentCurve?.backwardated===false?'no':'unknown'} · ${gulfTape}`),
  gateLine('copper scarcity repricing',catalystMetals.copperScarcityConfirmed,`HG ${catalystMetals.copperFutureWindowChangePct??'—'}% · CPER alpha ${catalystMetals.cperAlphaVsSpyPct??'—'}pp · FCX ${catalystMetals.fcxAlphaVsSpyPct??'—'}pp · COPX ${catalystMetals.copxAlphaVsSpyPct??'—'}pp · causal overlay ${catalystMetals.copperScarcityEvidence?.state||'missing'}/${catalystMetals.copperEvidenceNotRepudiated===true?'not repudiated':catalystMetals.copperEvidenceNotRepudiated===false?'repudiated':'unknown'} · stale/unknown fail closed`),
  gateLine('silver soft-inflation tape',catalystMetals.silverSoftInflationTapeConfirmed,`gold ${catalystMetals.goldReliefChangePct??'—'}% · silver ${catalystMetals.silverReliefChangePct??'—'}% · dollar ${catalystMetals.dollarReliefChangePct??'—'}% · post-soft-PCE relief tape only, never order authority`),
  gateLine('cyber sector continuation',catalystRel.cyberSectorContinuationConfirmed,`best HACK/BUG alpha ${catalystRel.cyberBestEtfAlphaVsQqqPct??'—'}pp vs QQQ · supportive leaders ${catalystRel.cyberPositiveOrOutperformingCount??'—'}/${catalystRel.cyberEvidenceCount??'—'} · diffuse-demand evidence only, stale/unknown fail closed`),
  gateLine('cannabis regulatory reversal',catalystRel.cannabisRegulatoryReversalConfirmed,`MSOS alpha ${catalystRel.msosAlphaVsSpyPct??'—'}pp vs SPY · supportive CURLF/GTBIF ${catalystRel.cannabisPositiveOrOutperformingPeerCount??'—'}/${catalystRel.cannabisPeerEvidenceCount??'—'} · unofficial political/headline evidence still requires desk review, stale/unknown fail closed`),
  gateLine('MLYS pre-PDUFA stabilization',catalystRel.mlysPdufaStabilizationConfirmed,`MLYS alpha ${catalystRel.mlysAlphaVsXbiPct??'—'}pp vs XBI · positive ${catalystRel.mlysPositive===true?'yes':catalystRel.mlysPositive===false?'no':'unknown'} · binary FDA/financing evidence, overnight gap-risk acceptance, chain liquidity, and portfolio fit still require desk review, stale/unknown fail closed`),
  gateLine('idiosyncratic equity confirmations',null,`NKE ${catalystRel.nkeAlphaVsXrtPct??'—'}pp vs XRT · NVO ${catalystRel.nvoAlphaVsXlvPct??'—'}pp vs XLV · quantum weak peers ${catalystRel.quantumWeakPeerCount??'—'} · UUUU outperform rows ${catalystRel.uuuuOutperformCount??'—'} · BB rows ${catalystRel.bbOutperformCount??'—'} · NVDA ${catalystRel.nvdaAlphaVsQqqPct??'—'}pp · IWM ${catalystRel.iwmAlphaVsSpyPct??'—'}pp · EEM ${catalystRel.eemAlphaVsSpyPct??'—'}pp`),
 ].join('')
 const alertPluginCounts={}
 const prioritizedAlerts=alertCandidates.filter(entity=>Number(entity.severity)>=.75).sort((a,b)=>(Number(b.severity)||0)-(Number(a.severity)||0)||String(b.date||'').localeCompare(String(a.date||''))).filter(entity=>{
  const plugin=entity.city||entity.source||'unknown'
  if((alertPluginCounts[plugin]||0)>=2)return false
  alertPluginCounts[plugin]=(alertPluginCounts[plugin]||0)+1
  return true
 }).slice(0,8)
 const wwvAlertRows=prioritizedAlerts.map(entity=>`<button class="tag layer" data-wwv-open-entity="${esc(entity.entityId)}" title="Open read-only entity detail">HIGH ${esc(entity.title).slice(0,64)} · ${esc(entity.theme)}</button>`).join('')
 const wwvMovingTrackRows=wwvGeoMovingTrackRows(7).map(row=>`<button class="tag layer" data-wwv-open-entity="${esc(row.entityId)}" title="Open bounded rolling native track evidence">TRACK ${esc((row.record.label||row.entityId).slice(0,52))} · ${row.distanceKm.toFixed(row.distanceKm>=10?0:1)}km · ${row.points.length}pts</button><button class="tag layer ${wwvGeoFollowEntityId===row.entityId?'on':''}" data-wwv-follow-entity="${esc(row.entityId)}" title="Keep the native globe camera centered on this moving replicated entity">follow</button>`).join('')
 const followFocus=wwvGeoCameraFocus()
 const wwvCameraControl=wwvGeoFollowEntityId?`<button class="tag layer on" data-wwv-release-follow="1" title="Release native camera follow and return to region/global control">following ${esc((followFocus?.label||wwvGeoFollowEntityId).slice(0,52))} · release</button>`:'<small>No native camera follow selected; open a track/entity and choose follow.</small>'
 const wwvUpstreamRows=wwvGeoUpstreamState==='loading'?'<small>Searching live upstream WWV entities…</small>':wwvGeoUpstreamError?`<small>Upstream WWV search unavailable: ${esc(wwvGeoUpstreamError)}</small>`:(wwvGeoUpstreamResults||[]).map((row,index)=>`<button class="tag layer" data-wwv-upstream-index="${index}" title="Open upstream read-only entity detail">${esc((row.name||row.label||row.id||'entity').slice(0,64))} · ${esc(row.pluginId||'WWV')}</button>`).join('')
 const pluginCounts={}
 for(const entity of geoCountRows)pluginCounts[entity.pluginId||'unknown']=(pluginCounts[entity.pluginId||'unknown']||0)+1
 const catalogCounts=wwvGeoLayerCounts&&Object.keys(wwvGeoLayerCounts).length?wwvGeoLayerCounts:pluginCounts
 wwvGeoEnsureLayerCatalog()
 const selectedPlugins=wwvGeoPluginSelection()
 const pluginOptions=Object.entries(catalogCounts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,24)
 for(const plugin of selectedPlugins)if(!catalogCounts[plugin])pluginOptions.unshift([plugin,0])
 const pluginChoices=pluginOptions.map(([plugin])=>plugin)
 const pluginChipIds=['all',...new Set([...selectedPlugins,...pluginChoices.slice(0,8)])]
 const wwvPluginChips=pluginChipIds.map(plugin=>{
  const count=plugin==='all'?Object.keys(catalogCounts).length||geoCountRows.length:catalogCounts[plugin]??pluginCounts[plugin]??0
  const on=plugin==='all'?wwvGeoPlugin==='all':selectedPlugins.has(plugin)
  return `<button class="tag layer ${on?'on':''}" data-wwv-geo-plugin="${esc(plugin)}" title="${plugin==='all'?'Show all source layers':'Toggle this source layer independently'}">${esc(plugin==='all'?'all sources':plugin.replace(/^earth\./,''))} ${count}</button>`
 }).join('')
 const wwvPluginControl=`${wwvPluginChips}<input id="wwvgeopluginadd" list="wwvgeopluginchoices" placeholder="add source layer · ${Object.keys(catalogCounts).length||'catalog'} streaming…" maxlength="120" aria-label="Add native WWV source layer filter"><datalist id="wwvgeopluginchoices">${pluginOptions.slice(0,18).map(([plugin,count])=>`<option value="${esc(plugin)}">${count} entities</option>`).join('')}</datalist><select id="wwvgeoage" aria-label="Filter native WWV globe by time window"><option value="all" ${wwvGeoAge==='all'?'selected':''}>all time</option>${[['1','last 1h'],['6','last 6h'],['24','last 24h'],['48','last 48h'],['168','last 7d']].map(([value,label])=>`<option value="${value}" ${wwvGeoAge===value?'selected':''}>${label}</option>`).join('')}</select><input id="wwvgeosearch" data-focus-key="wwvgeosearch" value="${esc(wwvGeoQuery)}" placeholder="filter label · Enter searches upstream WWV…" maxlength="60" aria-label="Filter native WWV globe labels">`
 const playbackWindow=wwvGeoAge==='all'?24:Number(wwvGeoAge)
 const playbackLabel=wwvGeoPlaybackOffset===0?'now':`T${wwvGeoPlaybackOffset}h`
 const wwvPlaybackControl=`<button class="tag layer ${wwvGeoPlayback?'on':''}" data-wwv-geo-replay="1" title="Toggle snapshot appearance replay">${wwvGeoPlayback?'replay on':'replay off'}</button><button class="tag layer" data-wwv-geo-play="1" title="Animate the last 72 hours of entity appearance">play 72h</button><input id="wwvgeoplayback" type="range" min="-72" max="0" step="1" value="${esc(String(wwvGeoPlaybackOffset))}" aria-label="Scrub native WWV appearance replay"><span class="tag layer">${esc(playbackLabel)} · trailing ${playbackWindow}h · snapshot replay</span>`
 const generated=manifest.generatedAtUtc?time(manifest.generatedAtUtc):'not replicated'
 const brokerPublisher=evidence.brokerEvidencePublisher||{}
 const brokerPublisherTruth=brokerPublisher.state?` · publisher check ${brokerPublisher.lastCheckAgeSeconds==null?'age unknown':Math.round(brokerPublisher.lastCheckAgeSeconds/60)+'m old'} · heartbeat ${brokerPublisher.latestRunHeartbeatOnly?'yes':'no'} · commit ${esc(String(brokerPublisher.lastPublishCommit||'none')).slice(0,10)}`:' · publisher heartbeat unavailable'
 const brokerEvidenceTransport=evidence.brokerTruthEvidence?.state?`<div class="line row"><div><b>Broker evidence transport</b> <span class="status ${evidence.brokerTruthEvidence.state==='available'?'active':'pending'}">${esc(evidence.brokerTruthEvidence.state)} · ${evidence.brokerTruthEvidence.orders??0} orders · ${evidence.brokerTruthEvidence.openPositions??0} open</span><br><small>generated ${esc(evidence.brokerTruthEvidence.generatedAt||'unknown')} · ${evidence.brokerTruthEvidence.freshnessSeconds==null?'age unknown':Math.round(evidence.brokerTruthEvidence.freshnessSeconds/60)+'m old'}${brokerPublisherTruth} · sha ${esc(evidence.brokerTruthEvidence.contentSha256||'unknown')} · positions ${esc(evidence.brokerTruthEvidence.positionsProvenance?.state||'unknown')} · read-only transport, never instructions</small></div></div>`:''
 return `<article class="evidenceview unifieddash"><div class="row"><div><h2>Unified live command</h2><small>WWV TRADING + GEOSPATIAL/RESEARCH/QUANT + BLISS EVIDENCE/ORCHESTRATION · OBSERVATION-ONLY PRE-CUTOVER</small></div><div class="evidencestats"><span><b>${esc(data.generatedAt?time(data.generatedAt):'—')}</b> dashboard generated</span><span><b>${esc(generated)}</b> WWV replication</span><span class="${pass?'mint':'red'}"><b>${pass?'PASS':'FAIL'}</b> reconciliation</span></div></div><section class="proofvault unificationpanel"><div class="proofhead"><div><small>NO-COMPROMISE MIGRATION TARGET</small><b>one operator dashboard</b><span>${esc(data.authorityBoundary||'authority boundary unavailable')}</span></div><div class="proofstats"><span class="${pass?'mint':'red'}">${pass?'truth reconciled':'truth failing'}</span><span>execution actions blocked pre-cutover</span></div></div><div class="proofgrid">${truthStats}</div></section>
 <div class="evidencegrid"><section><h3>Live portfolio truth</h3>${brokerEvidenceTransport}${executionTruth}${riskUtilization}${spreadRows||'<small>No open reconstructed positions.</small>'}<h4>Recent broker mutations</h4>${orderRows||'<small>No broker order rows.</small>'}<h4>Mutation/audit wire</h4>${executionAuditRows||'<small>No audit-tail rows replicated.</small>'}<h4>Realized attribution</h4><div class="line"><b>${attribution.count??0} theory round trips · net $${Number(attribution.netPnlUsd||0).toFixed(2)} · mean ${Number(attribution.meanR||0).toFixed(2)}R</b><br><small>${attribution.wins??0} wins / ${attribution.losses??0} losses · broker verified ${attribution.brokerVerifiedCount??0} · unverified ${attribution.unverifiedCount??0}; strict promotion remains blocked</small><br><small>all canonical FIFO rows: ${portfolio.allAttributionSummary?.count??0} round trips · net $${Number(portfolio.allAttributionSummary?.netPnlUsd||0).toFixed(2)} · broker verified ${portfolio.allAttributionSummary?.brokerVerifiedCount??0}/${portfolio.allAttributionSummary?.count??0}; memory evidence, direct cashflow remains authoritative</small></div>${tripRows}<h4>Direct broker performance truth</h4>${performanceRows}<h4>Legacy strategy expectancy</h4>${expectancyRows||'<small>No expectancy verdicts.</small>'}</section><section><h3>Trigger-distance map</h3><div class="scroll">${triggerRows||'<small>No armed trigger rows replicated.</small>'}</div></section><section><h3>Conditional branch command matrix</h3><small>merged trigger/readiness/sizing truth per armed theory · measurements only, never entry permission</small><div class="scroll">${branchBatchTruth}${branchCommandRows||'<small>No merged branch rows available.</small>'}</div></section><section><h3>Static branch readiness</h3>${preflightTruth}<div class="scroll">${readinessRows||'<small>No readiness rows replicated.</small>'}</div></section><section><h3>Live position risk telemetry</h3><small>${esc(evidence.positionRiskMonitors?.generatedAtUtc?`replicated ${time(evidence.positionRiskMonitors.generatedAtUtc)}`:'risk monitor evidence unavailable')} · observation-only, never exit authority</small><div class="scroll">${riskRows||'<small>No position risk monitor rows replicated.</small>'}</div></section><section><h3>Artifact &amp; shadow evidence truth</h3><small>native Bliss mirror plus replicated sas measurement gate · passive capture only</small>${artifactTruth}<p><a href="#evidence">Open full artifact evidence</a></p></section><section><h3>Critical watcher freshness</h3><small>${watcherHealth.pass===true?'passing':'attention'} · ${watcherHealth.processIssueCount??0} process issues · ${watcherHealth.freshnessIssueCount??0} freshness issues · ${watcherHealth.toolDriftIssueCount??0} runtime-tool drift rows</small><div class="scroll">${(watcherHealth.toolDriftIssues||[]).map(row=>`<div class="line"><small class="negative">RUNTIME TOOL DRIFT</small> ${esc(row.file)} · ${esc(row.issue)}</div>`).join('')}${watcherRows||'<small>No watcher freshness rows replicated.</small>'}</div></section><section><h3>Evidence artifact audit</h3><small>manifest generated ${manifest.generatedAtUtc?time(manifest.generatedAtUtc):'unknown'} · age is source artifact mtime, not automatic staleness</small><div class="scroll">${evidenceAuditRows||'<small>No replication manifest rows available.</small>'}</div></section><section><h3>Bliss orchestration state</h3><small>native mission/quota/pulse/mailbox/memory boundary · orchestration evidence only</small>${missionGateStrip(missionPlanData)}<div class="scroll">${orchestrationTruth}</div></section></div>
 <section class="proofvault"><div class="proofhead"><div><small>QUANT EDGE OUTLETS</small><b>${esc(quant.strictestCurrentTruth||'strict Kelly zero')}</b><span>evidence factories only · never order authority</span></div></div><div class="scroll">${eventSurpriseRows}${holidayRows}${turnRows}${overnightRows}${chainQualityRows}${barQualityRows}${quantRows||'<small>No quant status replicated.</small>'}</div></section>
 ${markdownPanel('Weekend reopening evidence pack',evidence.weekendReopeningPackMarkdown,true)}
 ${markdownPanel('Geopolitical liveblog evidence',evidence.geopoliticalLiveblogMarkdown)}
 ${markdownPanel('Executable opportunity board',evidence.opportunityBoard,true)}
 ${markdownPanel('Pre-open evidence brief',evidence.preopenEvidenceBriefMarkdown)}
 ${markdownPanel('WWV quant signal calibration',evidence.quantSignalPerformanceMarkdown)}
 ${markdownPanel('Sizing summary',evidence.sizingSummary)}
 ${markdownPanel('Monday execution priority',evidence.mondayExecutionPriority)}${migrationApprovalPanel(data.migrationApproval)}${markdownPanel('Live-cutover decision packet',data.decisionPacket)}
 <section class="proofvault wwvgeoembed"><div class="proofhead"><div><small>EMBEDDED WWV GEOSPATIAL INTELLIGENCE</small><b>live globe, layers, entities and intelligence panels</b><span>read-only embedded migration surface · websocket live · order/config mutations blocked by proxy</span></div><div class="proofstats"><span>embedded-then-native path</span><span class="mint">live</span></div></div><small>Full WWV cockpit activates near this section and is preserved across dashboard refreshes, so globe state and layer choices are not reset by evidence updates.</small><iframe id="wwvgeoiframe" data-src="/wwv/" title="Embedded WWV geospatial intelligence" loading="lazy"></iframe></section>
 <section class="proofvault wwvnativelayer"><div class="proofhead"><div><small>NATIVE WWV GEOSPATIAL PROJECTION</small><b>${geoEntities.projectedEntities??0} curated + bounded density rows on Bliss-native globe</b><span>first native parity layer · full interactive WWV replacement remains pending · truncation ${geoEntities.truncated?'explicit':'no'}</span></div><div class="proofstats"><span>${geoEntities.totalEntities??0} total upstream entities</span><span>${geoEntities.detailEnrichment?.enriched??0} detail-enriched rows</span><span>${geoEntityIndex.returnedEntities??0} lightweight index rows</span><span>${geoTrackHistory.pointCount??0} native track points</span><span class="mint">native render</span></div></div><canvas id="wwvminiearth" aria-label="Native bounded WWV geospatial globe"></canvas><small>Click an entity for replicated facts; kind/source chips are independent layer toggles; filters/search drill into up to 600 ranked rows from the lightweight service index and the default globe aggregates every non-curated lightweight service-index row into bounded dim density cells; replay uses observed rolling track positions where accumulated and otherwise reconstructs appearance times from the current snapshot (mixed, explicitly not full historical state); point shapes discriminate operational kinds (maritime triangles, conflict diamonds, weather rings, earthquake crosses, energy/infrastructure squares, aviation inverted triangles); amber vessel vectors are 3h course projections; cyan track lines are bounded rolling positions accumulated natively since replication deployment, not upstream historical replay; terrain shading is a live UTC solar day/night terminator approximation; top-ranked rows carry bounded detail even if live enrichment is unavailable. Drag/touch-drag to rotate, wheel or pinch to zoom, arrow keys/+/−/0 provide keyboard control, double-click to reset; follow keeps the camera centered on a selected moving replicated entity as bounded track evidence refreshes. This consumes the same bounded observation-only geo evidence as the panel below; it does not replace the embedded full WWV cockpit yet.</small><div class="factorchips">${wwvRegionControls}</div><div class="factorchips">${wwvKindControls}</div><div class="factorchips">${wwvPluginControl}</div><div class="factorchips">${wwvPlaybackControl}</div><div class="factorchips">${wwvCameraControl}</div><div class="factorchips">${wwvAlertRows||'<small>No high-severity entities in the current region/filter selection; up to two per source are prioritized.</small>'}</div><div class="factorchips">${wwvMovingTrackRows||'<small>No multi-point moving native tracks yet; rolling observation is accumulating truthfully.</small>'}</div><div class="factorchips">${wwvUpstreamRows||'<small>Press Enter in the label filter to search all live upstream WWV entities through the read-only proxy.</small>'}</div></section>
 <div class="evidencegrid"><section><h3>Causal gate truth</h3><small>continuous catalyst evidence · unknown/stale states explicit · never trigger validation or order authority</small><div class="scroll">${catalystGateRows||'<small>No causal gate evidence replicated.</small>'}</div></section><section><h3>FDA label watch</h3><small>official DailyMed version transitions · detection is not directional interpretation · never order authority</small><div class="scroll">${fdaOutcomeRows}${fdaLabelRows||'<small>No FDA label watches replicated.</small>'}</div></section><section><h3>Tactical evidence alerts</h3><small>bounded compacted alert rows · preparation evidence only · never order authority</small><div class="scroll">${tacticalAlertRows||'<small>No tactical alert rows replicated.</small>'}</div></section><section><h3>Weekend reopening pack</h3><small>operator synthesis across futures, crypto positioning, LPR, and branch distance · evidence only</small><div class="scroll">${reopeningRows||'<small>No weekend reopening pack replicated.</small>'}</div></section><section><h3>Live market tape</h3><small>${esc(marketIntel.generatedAt?`generated ${time(marketIntel.generatedAt)}`:'market intelligence unavailable')} · ${marketIntel.quotes?.length||0} quotes</small><div class="scroll">${quotes||'<small>No market quotes replicated.</small>'}</div></section><section><h3>Macro catalyst calendar</h3><small>TradingView public calendar replicated through WWV · snapshot values resnapshot after releases · ${macroCalendar.returnedRows??0}/${macroCalendar.totalSourceRows??0} rows · truncation ${macroCalendar.truncated?'explicit':'no'}</small><div class="scroll">${lprDecisionRows}${lprOfficialRows}${macroRows||'<small>No macro calendar rows replicated.</small>'}</div></section><section><h3>Weekend futures reopen</h3><small>Yahoo futures/yield evidence replicated through desk-sync · Friday-close baseline · delayed directional evidence only, never order authority</small><div class="scroll">${tenFiveCurveRow}${macroFutureRows||'<small>No futures reopen rows replicated.</small>'}</div></section><section><h3>Broad crypto positioning gate</h3><small>f1ow cross-exchange perpetual evidence · continuous crypto gate · never order authority</small><div class="scroll">${cryptoBroadRows||'<small>No broad crypto positioning rows replicated.</small>'}</div></section><section><h3>Weekend crypto gap translation</h3><small>EXP-2026-017 execution-timing evidence · discovery/forward separation explicit · never order authority</small><div class="scroll">${cryptoGapRows||'<small>No weekend crypto gap translation evidence replicated.</small>'}</div></section><section><h3>High-impact intelligence</h3><div class="scroll">${newsRows||'<small>No news intelligence replicated.</small>'}</div></section><section><h3>Google News catalyst scan</h3><small>hourly broad global discovery lanes · mixed-source leads explicit · evidence queue only</small><div class="scroll">${googleNewsRows||'<small>No Google News catalyst evidence replicated.</small>'}</div></section><section><h3>Geopolitical liveblog watch</h3><small>continuous mainstream escalation scanning · attributed claims explicit · evidence only</small><div class="scroll">${geopoliticalLiveblogRows||'<small>No geopolitical liveblog evidence replicated.</small>'}</div></section><section><h3>WWV scanner evidence</h3><small>ranked read-only scanner candidates · not theories, triggers, or order authority</small><div class="scroll">${quantSignalTruth}${scannerRows||'<small>No scanner artifact replicated.</small>'}</div></section><section><h3>Geospatial event layer</h3><small>${geoEntities.totalEntities??0} total entities · bounded projection ${geoEntities.projectedEntities??0} · truncation ${geoEntities.truncated?'explicit':'no'}</small><div class="factorchips">${geoCounts}</div><div class="scroll">${worldRows||geoPluginCounts||'<small>No geospatial entities replicated.</small>'}</div></section></div>
 ${researchBrowser(evidence.researchIndex)}<div class="evidencegrid"><section><h3>No-compromise feature inventory</h3><div class="scroll">${featureRows||'<small>Inventory missing.</small>'}</div></section><section><h3>Migration acceptance gates</h3><div class="scroll">${gateRows||'<small>Acceptance gates missing.</small>'}</div><h4>Non-broker write disposition freeze</h4><div class="scroll">${nonBrokerWriteRows||'<small>Non-broker write dispositions missing.</small>'}</div></section><section><h3>Geospatial/intelligence continuity</h3>${continuityTruth}<p>Bliss native <a href="#earth">Earth</a> and <a href="#atlas">Atlas</a> remain live, and this dashboard now consumes WWV market/geospatial service evidence directly. Full interactive WWV globe parity remains <b>embedded-then-native / pending</b>; WWV cannot be retired until that gate passes.</p><p><b>Control-plane intent rehearsal</b> ${unification.executionIntentRehearsal?.passed===true?`passing · ${unification.executionIntentRehearsal.checks?.verifiedNotExecuted??0} signed valid fixture intents · ${unification.executionIntentRehearsal.checks?.rejected??0} hostile/expired/duplicate rows rejected · ${unification.executionIntentRehearsal.checks?.executedRows??0} executed`:'not promoted'} Ownership fencing, idempotent restart semantics, torn-artifact quarantine, uncertain-mutation no-blind-liquidation, kill-switch representation, and crash/restart control of a scratch worker are rehearsal evidence only.</p><p><a href="#engines">Open mission control</a> · <a href="#outlets">Open outlets</a> · <a href="#approvals">Open approvals</a> · <a href="#evidence">Open artifact evidence</a> · <a href="#markets">Open market lab</a> · <a href="#pnl">Open P&amp;L</a> · <a href="#memory">Open memory vault</a></p><p><b>Native surfaces</b> <a href="#strata">Strata journal</a> · <a href="#agents">Agent fleet</a> · <a href="#budget">Budget gates</a> · <a href="#pipeline">Pipeline</a> · <a href="#earth">Earth</a> · <a href="#atlas">Atlas</a> · <a href="#workspace">Workspace</a></p></section></div>
 </article>`
}

function evidenceView(){
 const report=artifactMirrorData
 if(!report)return '<article class="evidenceview"><h2>Artifact evidence</h2><p>Loading verified mirror state…</p></article>'
 const generations=report.generations||[]
 const events=report.recentEvents||[]
 const divergences=events.filter(event=>event.type==='divergence')
 const reconciliations=events.filter(event=>event.type==='reconciliation')
 const empty=report.artifactCount===0
 const shadow=shadowDataGatePanel(shadowDataGateData,sasMirrorConnectorData,report.artifactCount)
 return `<article class="evidenceview"><div class="row"><div><h2>Artifact evidence</h2><small>VERIFIED sas v1 MIRROR · HASH CHAIN · REPLAY TRUTH</small></div><div class="evidencestats"><span><b>${report.artifactCount}</b> artifacts</span><span><b>${(report.highWater||[]).length}</b> generation heads</span><span class="${report.unresolvedDivergences?'red':'mint'}"><b>${report.unresolvedDivergences}</b> unresolved divergences</span></div></div>${unificationPanel()}${planProofVault(planEvidenceData)}${shadow}
 <div class="evidencehero"><canvas id="artifactchain" style="height:${Math.max(230,Math.min(380,140+(generations.length||1)*72))}px"></canvas><div id="artifactprobe">${empty?'GHOST SCAFFOLD · NO VERIFIED ARTIFACTS':'Hover or tap an artifact node to inspect verified hash lineage.'}</div></div>${artifactTypeMatrix(report)}${runtimeOwnershipPanel(report)}${operatorControlPanel(report)}${policyVersionPanel(report)}${marketEvidencePanel(report)}${decisionLineagePanel(report)}${executionOrderPanel(report)}${positionTruthPanel(report)}${reconciliationPanel(report)}${exitDecisionPanel(report)}
 <div class="evidencegrid"><section><h3>Generation heads</h3>${generations.length?generations.map(gen=>`<div class="generationcard"><div><b>${esc(gen.streamId)}</b><small>generation ${esc(gen.runtimeGeneration)} · sequence ${esc(gen.highSequence)}</small></div><div class="typechips">${Object.entries(gen.artifactTypes||{}).map(([type,count])=>`<span style="--typecolor:${artifactTypeColor(type)}">${esc(type.replaceAll('-',' '))} · ${count}</span>`).join('')}</div></div>`).join(''):`<div class="evidencezero"><b>NO VERIFIED ARTIFACTS</b><p>The artifact mirror is empty. This is truthful first-run state: no sas stream, broker fact, or synthetic execution evidence is being claimed. The luminous chain above is a ghost scaffold until a verified sequence-zero artifact arrives.</p></div>`}</section>
 <section><h3>Integrity journal</h3>${events.length?`<div class="eventledger">${events.slice(-9).reverse().map(event=>`<div class="eventrow ${event.type}"><b>${esc(event.type)}</b><span>${esc(event.reason||event.method||'chain event')}</span><small>${esc(event.streamId||'mirror')} · seq ${event.sequence??'—'} · ${time(event.at)}</small></div>`).join('')}</div>`:`<div class="evidencezero small"><b>NO INTEGRITY EVENTS</b><p>No divergence, reconciliation, or generation transition has been recorded.</p></div>`}<div class="integritycounts"><span>${divergences.length} divergences observed</span><span>${reconciliations.length} verified reconciliations</span></div></section></div>
 </article>`
}
function artifactWriterHealthMeta(connector){
 const health=connector?.writerHealth
 if(!health)return '<span class="writerhealth unknown">artifact writer health unavailable</span>'
 const endpoint=connector?.endpointHealth||{}
 const integrity=(endpoint.integrityViolations||0)+(endpoint.invalidLines||0)+(endpoint.orderingViolations||0)
 const bad=(health.dropped||0)>0||!!health.lastError||(health.enabled&&!health.workerRunning)||integrity>0
 const worker=health.workerRunning?'worker running':health.enabled?'worker not running':'writer disabled'
 const error=health.lastError?` · error ${esc(health.lastError)}`:' · no writer error'
 return `<span class="writerhealth ${bad?'error':'ok'}" title="current-runtime writer counters; never trading proof">artifact writer ${worker} · ${health.dropped||0} dropped · ${health.written||0} written this runtime · ${integrity===0?'integrity clean':`${integrity} integrity violations`}${error}</span>`
}
function sasConnectorBridge(connector,mirroredTotal=null){
 const state=connector?.state||'unknown'
 const totals=connector?.totals||{}
 const streams=connector?.streams||[]
 const streamText=streams.length?streams.slice(0,3).map(item=>`${esc(item.streamId)} +${item.appended||0} new`).join(' · '):'no replicated stream yet'
 const upstream=connector?.upstreamState?`upstream ${esc(connector.upstreamState)}`:'upstream state unknown'
 const truncation=connector?.backlogTruncated?'backlog capped · replication incomplete':connector?.streamsTruncated?'stream discovery capped · replication incomplete':'replication bounds respected'
 return `<div class="connectorbridge ${esc(state)}" role="group" aria-label="sas evidence replication bridge"><div class="bridgenode source"><small>SAS</small><b>artifact stream</b><span>read-only projection</span></div><div class="bridgebeam" aria-hidden="true"><i></i><i></i><i></i></div><div class="bridgenode mirror"><small>BLISS</small><b>sealed mirror</b><span>hash-chain replication</span></div><div class="bridgemeta"><span>${upstream}</span><span>${totals.appended||0} new in last sync · ${totals.duplicates||0} duplicates skipped · ${totals.pages||0} pages${typeof mirroredTotal==='number'?` · ${mirroredTotal} mirrored total`:''}</span><span>${streamText}</span>${artifactWriterHealthMeta(connector)}<span class="${connector?.backlogTruncated||connector?.streamsTruncated?'truncated':''}">${truncation}</span></div></div>`
}
function shadowRuntimeHealthPanel(health){
 if(!health)return `<div class="runtimehealth unknown"><div class="rhtitle"><small>SHADOW RUNTIME</small><b>UNKNOWN</b></div><p>No bounded current-runtime health projection is present. Runtime persistence health is unknown rather than assumed healthy.</p></div>`
 const drops=(health.measurementObservationsDroppedFull||0)+(health.measurementObservationsDroppedClosed||0)
 const decisionTotal=(health.decisionEventsInserted||0)+(health.decisionDuplicates||0)
 const lastError=health.lastMeasurementWriteErrorKind||health.lastDecisionWriteErrorKind||health.lastCycleErrorKind
 const failureAt=health.lastMeasurementWriteFailureAt||health.lastDecisionWriteFailureAt||health.lastCycleFailureAt
 const errorLine=lastError?`<small class="rherror">latest ${esc(lastError)}${failureAt?` · ${time(failureAt)}`:''}</small>`:''
 return `<div class="runtimehealth ${esc(health.status)}"><div class="rhtitle"><small>SHADOW RUNTIME</small><b>${esc(health.status).toUpperCase()}</b><span>${health.currentlyDegraded?'currently degraded':health.coverageLossObserved?'coverage loss observed':'no current degradation'}</span></div><div class="rhgrid"><span><small>cycles</small><b>${health.cyclesCompleted}/${health.cyclesStarted}</b><em>${health.cycleFailures} failures · ${health.overlapSkips} overlap skips</em></span><span><small>decision events</small><b>${decisionTotal}</b><em>${health.decisionEventsInserted} inserted · ${health.decisionDuplicates} duplicates · ${health.decisionWriteFailures} write failures</em></span><span><small>measurements</small><b>${health.measurementObservationsWritten}/${health.measurementObservationsEnqueued}</b><em>${drops} loud queue drops · ${health.measurementWriteFailures} write failures</em></span><span><small>coverage truth</small><b>${health.coverageLossObserved?'LOSS':'HELD'}</b><em>observability only · never execution authority</em></span></div>${errorLine}<small class="rhscope">current-runtime counters; restart recovery and duplicate suppression remain database-owned</small></div>`
}
function shadowDataGatePanel(snapshot,connector,mirroredTotal=null){
 const state=snapshot?.state||'unavailable'
 const current=state==='current'
 const badge=current?'LIVE-REPLICATED':state==='fixture'?'FIXTURE':state==='stale'?(snapshot?.source==='replicated-service-evidence'?'STALE LIVE EVIDENCE':'STALE FIXTURE'):'UNAVAILABLE'
 const provenanceLabel=current?'LIVE-REPLICATED OBSERVATION ONLY':'FIXTURE ONLY'
 const data=snapshot?.data
 const connectorLine=connector?`${sasConnectorBridge(connector,mirroredTotal)}<small class="shadowconnector ${esc(connector.state||'unknown')}">sas connector ${esc(connector.state||'unknown')}${connector.lastSuccess?` · last sync ${time(connector.lastSuccess)}`:''}${connector.totals?` · ${connector.totals.appended||0} new in last sync${typeof mirroredTotal==='number'?` · ${mirroredTotal} mirrored total`:''}`:''}${connector.backlogTruncated?' · backlog capped, replication incomplete':''}${connector.streamsTruncated?' · stream discovery capped':''}${connector.lastError?` · ${esc(connector.lastError)}`:''} · read-only evidence replication, not execution authority</small>`:''
 if(!data)return `<section class="shadowgate ${state}"><div class="row"><div><h3>sas shadow data gate</h3><small>${provenanceLabel} · NO LIVE BROKER READINESS CLAIM · NO EXECUTION AUTHORITY</small></div><b>${badge}</b></div><p>No valid shadow data gate evidence is available. This panel is not evidence of live broker readiness.</p>${connectorLine}</section>`
 const m=data.measurement,g=data.rungOneDataGate
 const ratioText=value=>typeof value==='number'&&Number.isFinite(value)?`${(value*100).toFixed(1)}%`:'unknown'
 const bit=value=>value?'YES':'NO'
 const rows=m.inputCoverage.slice(0,24).map(row=>{
  const notYet=row.notYetApplicable===true||row.expectedCompletedDays===0
  const rowState=notYet?'notyet':(row.measurementSufficient&&row.capturedSufficient?'ok':'insufficient')
  const measuredWidth=typeof row.measurementCoverageRatio==='number'&&Number.isFinite(row.measurementCoverageRatio)?Math.round(row.measurementCoverageRatio*100):0
  const coverageText=notYet?'not yet applicable — zero completed eligible days':`${ratioText(row.measurementCoverageRatio)} measured · ${ratioText(row.capturedCoverageRatio)} captured`
  return `<div class="shadowrow ${rowState}"><span title="${esc(row.theoryId)}">${esc(row.theoryId)}</span><em>${esc(row.inputKind)}</em><i><b style="width:${measuredWidth}%"></b></i><small>${coverageText}</small></div>`
 }).join('')
 const remaining=m.inputCoverage.length>24?`<small>${m.inputCoverage.length-24} additional input pairs withheld from this compact view</small>`:''
 const hasApplicableSlots=typeof m.expectedInputSlots==='number'?m.expectedInputSlots>0:(m.inputCoverage||[]).some(row=>Number(row.expectedCompletedDays)>0)
 const aggregateMeasured=hasApplicableSlots?ratioText(m.inputMeasurementCoverageRatio):'no applicable slots'
 const aggregateCaptured=hasApplicableSlots?ratioText(m.inputCapturedCoverageRatio):'no applicable slots'
 return `<section class="shadowgate ${state}"><div class="row"><div><h3>sas shadow data gate</h3><small>${provenanceLabel} · NO LIVE BROKER READINESS CLAIM · NO EXECUTION AUTHORITY</small></div><b>${badge}</b></div>${shadowRuntimeHealthPanel(data.runtimeHealth)}<div class="shadowmetrics"><span><small>Input measurement coverage</small><b>${aggregateMeasured}</b></span><span><small>Input captured coverage</small><b>${aggregateCaptured}</b></span><span><small>Zero evaluable ratio</small><b>${ratioText(g.zeroEvaluableRatio)}</b></span></div><div class="shadowbits">${[['Hidden gate ready',g.hiddenGateReady],['Input coverage sufficient',g.inputCoverageSufficient],['Theory coverage sufficient',g.theoryCoverageSufficient],['Data layer ready',g.dataLayerReady]].map(([label,value])=>`<span>${label}<b>${bit(value)}</b></span>`).join('')}</div><div class="shadowdates"><span>Sparse: ${esc(m.sparseCoverageDates.join(', ')||'none reported')}</span><span>Unmeasured: ${esc(m.unmeasuredDates.join(', ')||'none reported')}</span></div><div class="shadowrows">${rows||'<p>No input coverage rows supplied.</p>'}${remaining}</div><small class="shadowage">${current?'Replicated evidence age':'Fixture age'} ${Math.max(0,Math.floor((snapshot.ageMs||0)/1000))}s · stale after five minutes · ${state==='stale'?'stale values are historical evidence only':current?'current replicated values describe shadow inputs only':'fixture values describe shadow inputs only'}.</small>${connectorLine}</section>`
}
function paintArtifactChain(canvas){
 const report=artifactMirrorData||{}
 const {ctx:c,w,h}=surface(canvas)
 const cx=w/2,cy=h/2
 const bg=c.createRadialGradient(cx,cy,10,cx,cy,Math.max(w,h)*.72)
 bg.addColorStop(0,'rgba(86,244,183,.12)');bg.addColorStop(.42,'rgba(86,201,255,.045)');bg.addColorStop(1,'rgba(0,0,0,0)')
 c.fillStyle=bg;c.fillRect(0,0,w,h)
 c.strokeStyle='rgba(86,201,255,.07)';c.lineWidth=1
 for(let x=24;x<w;x+=48){c.beginPath();c.moveTo(x,16);c.lineTo(x,h-18);c.stroke()}
 for(let y=24;y<h;y+=36){c.beginPath();c.moveTo(14,y);c.lineTo(w-14,y);c.stroke()}
 const artifacts=[...(report.recentArtifacts||[])].sort((a,b)=>String(a.streamId).localeCompare(String(b.streamId))||a.runtimeGeneration-b.runtimeGeneration||a.sequence-b.sequence)
 const hits=[]
 canvas.artifactHits=hits
 if(report.unresolvedDivergences>0){
  c.save();c.fillStyle='rgba(255,96,126,.1)';c.strokeStyle='rgba(255,96,126,.48)';c.lineWidth=1
  c.beginPath();c.roundRect(14,14,Math.min(260,w-28),30,8);c.fill();c.stroke()
  c.fillStyle='#ff9aaa';c.textAlign='left';c.font='700 10px Consolas, monospace'
  c.fillText(`${report.unresolvedDivergences} UNRESOLVED DIVERGENCE${report.unresolvedDivergences===1?'':'S'} · INSPECT JOURNAL`,24,33)
  c.restore()
 }
 if(!artifacts.length){
  c.save();c.setLineDash([5,8]);c.strokeStyle='rgba(143,231,255,.2)';c.lineWidth=1.2
  c.beginPath();c.moveTo(54,cy);c.lineTo(w-54,cy);c.stroke();c.restore()
  for(let i=0;i<11;i++){
   const x=54+i*(w-108)/10
   c.strokeStyle='rgba(143,231,255,.22)';c.beginPath();c.arc(x,cy,8,0,Math.PI*2);c.stroke()
   c.fillStyle='rgba(86,201,255,.06)';c.beginPath();c.arc(x,cy,4,0,Math.PI*2);c.fill()
  }
  c.textAlign='center';c.fillStyle='#8fe7ff';c.font='700 12px Consolas, monospace';c.fillText('GHOST HASH CHAIN · AWAITING SEQUENCE ZERO',cx,cy-38)
  c.fillStyle='#7895a0';c.font='11px Consolas, monospace';c.fillText('empty mirror · no broker truth claimed · no synthetic evidence',cx,cy+43)
  return
 }
 const lanes=new Map()
 for(const artifact of artifacts){
  const key=`${artifact.streamId}:${artifact.runtimeGeneration}`
  if(!lanes.has(key))lanes.set(key,[])
  lanes.get(key).push(artifact)
 }
 const laneList=[...lanes.values()].slice(-5)
 const top=54,bottom=h-40
 const laneGap=laneList.length>1?Math.min(86,(bottom-top)/(laneList.length-1)):0
 laneList.forEach((lane,laneIndex)=>{
  const y=laneList.length===1?cy:cy+(laneIndex-(laneList.length-1)/2)*laneGap
  const step=Math.min(64,(w-116)/Math.max(1,lane.length-1||1))
  const startX=lane.length===1?cx:58
  const points=lane.map((artifact,index)=>({artifact,x:startX+index*step,y}))
  for(let index=1;index<points.length;index++){
   const prev=points[index-1].artifact,current=points[index].artifact
   const linked=current.prevArtifactHash===prev.artifactHash
   c.strokeStyle=linked?'rgba(86,244,183,.48)':'rgba(255,96,126,.72)'
   c.lineWidth=linked?1.5:2
   c.shadowColor=linked?'#56f4b7':'#ff607e';c.shadowBlur=linked?7:10
   c.beginPath();c.moveTo(points[index-1].x,y);c.lineTo(points[index].x,y);c.stroke()
   c.shadowBlur=0
  }
  for(const point of points){
   const {artifact,x}=point,color=artifactTypeColor(artifact.artifactType)
   c.fillStyle=color+'22';c.beginPath();c.arc(x,y,10,0,Math.PI*2);c.fill()
   c.strokeStyle=color;c.lineWidth=1.5;c.shadowColor=color;c.shadowBlur=9
   c.beginPath();c.arc(x,y,6.2,0,Math.PI*2);c.stroke()
   c.fillStyle=color;c.beginPath();c.arc(x,y,2.6,0,Math.PI*2);c.fill()
   c.shadowBlur=0
   hits.push({x,y,artifact})
  }
  const head=lane.at(-1)
  c.textAlign='left';c.fillStyle='#7895a0';c.font='9px Consolas, monospace'
  c.fillText(`${head.streamId} · gen ${head.runtimeGeneration}`,10,y-13)
 })
 const probe=$('#artifactprobe')
 const nearest=(x,y)=>hits.map(hit=>({...hit,distance:Math.hypot(hit.x-x,hit.y-y)})).sort((a,b)=>a.distance-b.distance)[0]
 const describe=hit=>hit&&hit.distance<20?`${hit.artifact.artifactType} · seq ${hit.artifact.sequence}${artifactPrimaryFact(hit.artifact)} · hash ${hit.artifact.artifactHash.slice(0,12)}… · observed ${time(hit.artifact.observedAt)}`:'Hover or tap an artifact node to inspect verified hash lineage.'
 canvas.onpointermove=e=>{
  const hit=nearest(e.offsetX,e.offsetY)
  if(probe)probe.textContent=describe(hit)
  canvas.style.cursor=hit?.distance<20?'pointer':'crosshair'
 }
 canvas.onclick=e=>{
  const hit=nearest(e.offsetX,e.offsetY)
  if(!hit||hit.distance>=20)return
  const artifact=hit.artifact
  const previewRows=artifactPreviewEntries(artifact).map(([key,value])=>`<div><small>${esc(key.replace(/([a-z0-9])([A-Z])/g,'$1 $2'))}</small><b>${esc(String(value))}</b></div>`).join('')
  modal(`<h2>${esc(artifact.artifactType)}</h2><div class="approvalmeta"><span>sequence ${artifact.sequence}</span><span>generation ${esc(artifact.runtimeGeneration)}</span><span>verified mirror copy</span></div><p><b>Stream</b> ${esc(artifact.streamId)}</p><p><b>Artifact hash</b> <code>${esc(artifact.artifactHash)}</code></p><p><b>Previous hash</b> <code>${esc(artifact.prevArtifactHash||'genesis')}</code></p><p><b>Observed</b> ${esc(artifact.observedAt)} · <b>emitted</b> ${esc(artifact.emittedAt)}</p>${previewRows?`<div class="payloadpreview">${previewRows}</div>`:''}<p class="payloadnote">Preview fields are curated from the schema-validated payload; the complete payload remains inside the verified append-only journal.</p>`)
 }
}


function sasTruthStrip(report,connector=null){
 const artifacts=report?.recentArtifacts||[]
 const totals={}
 for(const generation of report?.generations||[])for(const [type,count] of Object.entries(generation.artifactTypes||{}))totals[type]=(totals[type]||0)+count
 if(!Object.keys(totals).length)for(const artifact of artifacts)totals[artifact.artifactType]=(totals[artifact.artifactType]||0)+1
 const active=Object.values(totals).filter(Boolean).length
 const unresolved=report?.unresolvedDivergences??0
 const mirrored=report?.artifactCount??artifacts.length
 const generations=[...new Set(artifacts.map(artifact=>artifact.runtimeGeneration).filter(value=>value!==null&&value!==undefined))].sort((a,b)=>a-b)
 const latestGeneration=generations.at(-1)
 const latest=artifacts.reduce((best,artifact)=>{
  if(!best)return artifact
  const generationDelta=(artifact.runtimeGeneration||0)-(best.runtimeGeneration||0)
  if(generationDelta>0||(generationDelta===0&&(artifact.sequence||0)>(best.sequence||0)))return artifact
  return best
 },null)
 const writer=connector?.writerHealth
 const endpoint=connector?.endpointHealth||{}
 const integrityViolations=(endpoint.integrityViolations||0)+(endpoint.invalidLines||0)+(endpoint.orderingViolations||0)
 const writerDegraded=!!writer&&((writer.dropped||0)>0||!!writer.lastError||(writer.enabled&&!writer.workerRunning)||integrityViolations>0)
 const writerText=writer?writerDegraded?`writer degraded · ${writer.dropped||0} dropped`:`writer clean · ${writer.dropped||0} dropped`:connector?'writer health unavailable':'connector not loaded'
 const health=unresolved||writerDegraded?'fault':mirrored?'verified':'empty'
 const typeRows=Object.entries(totals).filter(([,count])=>count).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([type,count])=>`<span><i></i>${esc(type.replace(/^broker-|artifact-/,''))} ${count}</span>`).join('')
 return `<section class="sastruthstrip ${health}"><div><small>SAS VERIFIED TRUTH SPINE</small><b>${mirrored} artifacts · ${active}/12 types</b><span>${unresolved?`${unresolved} unresolved divergence${unresolved===1?'':'s'} · evidence degraded`:mirrored?`latest gen ${latestGeneration??'—'} seq ${latest?.sequence??'—'} · hash-chain mirror active · ${writerText}`:'no verified artifacts mirrored yet; empty is not operational proof'}</span></div><div class="sastruthtypes">${typeRows||'<span><i></i>awaiting first artifact</span>'}</div><a href="#evidence">OPEN EVIDENCE</a></section>`
}

const ENGINE_GATE_TASKS={
 PC1:['M3.6','M5.1','M5.5'],
 PC2:['M6.1','M6.2','M6.3','M6.5'],
 PC3:['M3.3','M3.7','M3.8','M6.4'],
 PC4:['M3.1','M3.2','M6.4'],
 PC5:['M5.2','M5.3','M5.5']
}
const ENGINE_SCREEN_LINKS={
 PC1:['#outlets','OPEN LETTER OUTLETS'],
 PC2:['#atlas','OPEN ALERT CONSOLE'],
 PC3:['#strata','OPEN DESK JOURNAL'],
 PC4:['#nebula','OPEN MAKER FIELD'],
 PC5:['#outlets','OPEN KIT OUTLETS']
}
const ENGINE_SCREEN_ACCENTS={PC1:'#56f4b7',PC2:'#56c9ff',PC3:'#ffbc61',PC4:'#c39bff',PC5:'#ff8ed4'}
function engineInstrumentScreen(engine,evidence,plan,allocation,proofs){
 const accent=ENGINE_SCREEN_ACCENTS[engine.centerId]||'#56c9ff'
 const datasets=(evidence.datasets||[]).filter(dataset=>dataset.center===engine.centerId)
 const datasetRows=datasets.reduce((sum,dataset)=>sum+Number(dataset.rows||0),0)
 const tasks=new Map((plan.tasks||[]).map(task=>[task.id,task]))
 const gateRows=(ENGINE_GATE_TASKS[engine.centerId]||[]).map(id=>{
  const task=tasks.get(id)
  if(!task)return ''
  return `<button class="missiontask ${esc(task.status)}" data-plan-task="${esc(task.id)}"><small>${esc(task.id)} · ${esc(task.pri)} · ${esc(task.status)}</small><b>${esc(task.title)}</b><span>${task.blockedBy?.length?`blocked by ${esc(task.blockedBy.join(', '))}`:esc(task.notes||task.accept||'')}</span></button>`
 }).join('')
 const datasetCards=datasets.map(dataset=>{
  const sev=dataset.quality?.severities||{}
  const quality=Object.keys(sev).length?`quality ${sev.pass||0} pass · ${sev.warning||0} warning · ${sev.high||0} high`:''
  const age=dataset.ageSeconds
  const ageLabel=age===null?'windowed':age<21600?'FRESH':age<86400?`LAST OBSERVED ${Math.max(1,Math.round(age/3600))}H AGO`:`LAST OBSERVED ${(age/86400).toFixed(1)}D AGO`
  return `<div class="instrumentdataset ${dataset.missing?'missing':''}"><small>${esc(dataset.id)}</small><b>${dataset.rows.toLocaleString()}</b><span>${dataset.missing?'awaiting truthful rows':`${esc((dataset.start||'').slice(0,10))} → ${esc((dataset.end||'').slice(0,10))}${quality?` · ${esc(quality)}`:''}`}</span><em>${dataset.error?esc(dataset.error):dataset.missing?'NO FABRICATED DATA':ageLabel}</em></div>`
 }).join('')
 const proofRows=(proofs?.artifacts||[]).filter(row=>(ENGINE_GATE_TASKS[engine.centerId]||[]).includes(row.id)&&row.status!=='superseded')
 const proofCards=proofRows.map(row=>`<div class="instrumentdataset proof"><small>${esc(row.id)} · ${esc(row.status||'observed')}</small><b>${esc(row.highlights?.[0]||`${row.passed??'—'}/${row.total??'—'} checks`)}</b><span>${esc(row.highlights?.slice(1,3).join(' · ')||'machine evidence')}</span><em>${esc(row.file||'proof artifact')}</em></div>`).join('')
 const evidenceCards=`${datasetCards}${proofCards}`
 const outletRows=engine.outlets.map(outlet=>`<div class="instrumentoutlet"><small>${esc(outlet.status)} · ${esc(outlet.id)}</small><b>${esc(outlet.name)}</b><span>${esc(outlet.gate)}</span><em>${outlet.deliverables||0} deliverables</em></div>`).join('')
 const deliverables=engine.outlets.reduce((sum,outlet)=>sum+Number(outlet.deliverables||0),0)
 const allocationRows=(allocation.rows||[]).filter(row=>row.centerId===engine.centerId)
 const leadAllocation=allocationRows[0]
 const [deepHref,deepLabel]=ENGINE_SCREEN_LINKS[engine.centerId]||['#engines','OPEN ENGINE FIELD']
 const flowNodes=[
  ['INPUT',datasets.length?`${datasetRows.toLocaleString()} rows`:proofRows.length?`${proofRows.length} proof artifacts`:'no live dataset',datasets.length?`${datasets.length} linked evidence streams`:proofRows.length?'documented machine evidence':'empty is truthful'],
  ['ENGINE',engine.metric,`${Math.round(engine.activity*100)}% activity input to gate`],
  ['OUTPUT',engine.outlets.length?`${engine.outlets.length} outlets · ${deliverables} artifacts`:'no commercial outlet',leadAllocation?`${(Number(leadAllocation.share||0)*100).toFixed(1)}% lead agent-time share`:'allocation awaiting evidence'],
  ['GATE',`${Math.round(engine.progress*100)}% complete`,engine.state.toUpperCase()]
 ]
 const flow=flowNodes.map(([label,value,detail],index)=>`<div class="instrumentnode"><small>${esc(label)}</small><b>${esc(value)}</b><span>${esc(detail)}</span><i>${index+1}</i></div>`).join('<div class="instrumentbeam"></div>')
 const moneyRows=engine.pnlBuckets?.length?engine.pnlBuckets.map(bucket=>`<span>${esc(bucket.mode.toUpperCase())} ${esc(bucket.currency)} NET <em class="${bucket.net>=0?'up':'down'}">${usd(bucket.net)}</em></span>`).join(''):`<span>NET <em>${usd(0)}</em></span>`
 return `<article class="engineinstrument ${esc(engine.state)}" style="--accent:${accent}"><div class="instrumenthero"><div class="instrumenttitle"><a class="instrumentback" href="#engines">← ALL ENGINES</a><small>${esc(engine.centerId)} / ${esc(engine.engine)}</small><h2>${esc(engine.name)}</h2><p>${esc(engine.next)}</p><div class="instrumentlinks"><a href="${deepHref}">${deepLabel}</a><span>instrument screen · evidence-derived · no execution authority</span></div></div><div class="instrumentdial" style="--p:${Math.round(engine.progress*360)}deg"><small>GATE</small><b>${Math.round(engine.progress*100)}%</b><span>${esc(engine.state).toUpperCase()}</span></div></div><div class="instrumentfacts"><div><small>ENGINE HEALTH</small><b>${esc(engine.state).toUpperCase()}</b><span>derived from gate, activity and outlet evidence</span></div><div><small>PRIMARY METRIC</small><b>${esc(engine.metric)}</b><span>the five-second operating answer</span></div><div><small>ECONOMIC TRUTH</small><b>${usd(engine.net||0)}</b><span>${esc(engine.economicTruthDetail||'conservative minimum across cash-flow modes')}</span></div><div><small>AGENT TIME</small><b>${(Number(engine.allocationShare||0)*100).toFixed(1)}%</b><span>evidence/cost allocation share, not spend authority</span></div>${engine.edgeTruth?`<div><small>REPLAY EVIDENCE</small><b>${esc(engine.edgeTruth)}</b><span>${esc(engine.edgeTruthDetail||'latest walk-forward replay truth · no execution authority')}</span></div>`:''}</div><div class="instrumentflow">${flow}</div><div class="instrumentcolumns"><section><div class="row"><h3>Gate path</h3><small>MASTER-PLAN DEPENDENCIES</small></div><div class="instrumenttasks">${gateRows||'<small>No mapped master-plan gates.</small>'}</div></section><section><div class="row"><h3>Evidence input</h3><small>REAL DATASETS ONLY</small></div><div class="instrumentdatasets">${evidenceCards||'<div class="instrumentempty"><b>NO LINKED DATASET</b><span>Empty input is shown truthfully rather than filled with synthetic evidence.</span></div>'}</div></section><section><div class="row"><h3>Commercial output</h3><small>APPROVAL-GATED OUTLETS</small></div><div class="instrumentoutlets">${outletRows||'<div class="instrumentempty"><b>NO OUTLET ATTACHED</b><span>This engine has evidence but no commercial distribution path yet.</span></div>'}</div><div class="enginemoney instrumentmoney">${moneyRows}</div></section></div></article>`
}

function enginesView(){
 const engines=engineData?.engines||[]
 const evidence=engineData?.evidence||{datasets:[],verdicts:[]}
 const plan=engineData?.plan||{groups:[],tasks:[]}
 const missionRows=(plan.groups||[]).map(group=>`<div class="missionrow"><span>${esc(group.id)}</span><div><i style="transform:scaleX(${group.total?group.completed/group.total:0})"></i></div><b>${group.completed}/${group.total}</b><small>${group.inProgress?group.inProgress+' active':group.humanRequired?group.humanRequired+' human':group.blocked?group.blocked+' blocked':'pending'}</small></div>`).join('')
 const critical=(plan.tasks||[]).filter(task=>task.status!=='completed').sort((a,b)=>(a.pri||'P9').localeCompare(b.pri||'P9')||a.id.localeCompare(b.id)).slice(0,8).map(task=>`<button class="missiontask ${esc(task.status)}" data-plan-task="${esc(task.id)}"><small>${esc(task.id)} · ${esc(task.pri)} · ${esc(task.status)}</small><b>${esc(task.title)}</b><span>${task.blockedBy?.length?`blocked by ${esc(task.blockedBy.join(', '))}`:esc(task.notes||task.accept||'')}</span></button>`).join('')
 const liveEvidence=(plan.liveEvidence||[]).map(item=>`<div class="liveevidence ${item.observed?'observed':'waiting'}"><small>${esc(item.label)}</small><b>${esc(item.value)}</b><span>${item.observed?'OBSERVED':'WAITING'}</span></div>`).join('')
 const missionPanel=`<section class="missionpanel"><div class="row"><h3>Mission control</h3><small>${plan.completed||0}/${plan.total||0} MASTER-PLAN GATES · GRAPH v${esc(plan.version||'?')} · NO CLAIM WITHOUT EVIDENCE</small></div><div class="liveevidencegrid">${liveEvidence}</div><div class="missiongrid">${missionRows}</div><div class="missiontasks">${critical||'<small>Every master-plan task is marked complete.</small>'}</div></section>`
 const allocation=engineData?.allocation||{rows:[],week:'untracked',formula:''}
 const centerColors={PC1:'#56f4b7',PC2:'#56c9ff',PC3:'#ffbc61',PC4:'#c39bff',PC5:'#ff8ed4'}
 const centerShares=new Map()
 for(const row of allocation.rows||[])centerShares.set(row.centerId,(centerShares.get(row.centerId)||0)+Number(row.share||0))
 let allocationCursor=0
 const allocationSegments=[...centerShares.entries()].map(([center,share])=>{
  const start=allocationCursor*360;allocationCursor+=Math.max(0,share)
  const end=Math.min(360,allocationCursor*360)
  return `${centerColors[center]||'#7895a0'} ${start.toFixed(2)}deg ${end.toFixed(2)}deg`
 })
 const topAllocation=(allocation.rows||[])[0]
 const allocationGradient=allocationSegments.length?`conic-gradient(${allocationSegments.join(',')})`:'conic-gradient(#263943 0deg 360deg)'
 const allocationLegend=[...centerShares.entries()].map(([center,share])=>`<span><i style="background:${centerColors[center]||'#7895a0'}"></i>${esc(center)} ${(share*100).toFixed(1)}%</span>`).join('')
 const allocationRowsHtml=(allocation.rows||[]).slice(0,6).map(row=>`<button class="allocationrow" data-allocation-outlet="${esc(row.outletId)}" title="${esc(row.rationale||'allocation rationale unavailable')}"><small>${esc(row.centerId)} · ${esc(row.status||'unknown')}${row.overrideMultiplier!==1?` · override ×${row.overrideMultiplier}`:''}</small><b>${esc(row.name)}</b><span><em>${(Number(row.share||0)*100).toFixed(1)}% time</em><em>EV ${esc(row.expectedValue)}</em><em>${usd(row.targetMrr||0)} target</em><em>${usd(row.costBasis||0)} cost</em></span><var>${esc(row.gate||'gate unavailable')}</var></button>`).join('')
 const allocationPanel=`<section class="allocationpanel"><div class="row"><h3>Allocation loop</h3><small>${esc(allocation.week||'weekly')} AGENT-TIME APPORTIONING · EVIDENCE/COST, NOT SPEND AUTHORITY</small></div><div class="allocationloopgrid"><div class="allocationorbit"><div class="allocationring" style="background:${allocationGradient}"><div><b>${topAllocation?`${(Number(topAllocation.share||0)*100).toFixed(1)}%`:'0%'}</b><small>${topAllocation?esc(topAllocation.centerId)+' lead':'awaiting outlets'}</small></div></div><div class="allocationlegend">${allocationLegend||'<span>No allocation rows yet.</span>'}</div></div><div class="allocationrows">${allocationRowsHtml||'<div class="allocationempty"><b>NO COMMERCIAL OUTLETS SCORED</b><span>Agent time remains unallocated until truthful outlet evidence exists.</span></div>'}</div></div><small>${esc(allocation.formula||'allocation formula unavailable')} · operator mailbox multipliers are visible before use</small></section>`
 const qualityLabel=quality=>{if(!quality)return '';const flags=Object.entries(quality.flags||{}).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([flag,count])=>`${flag} ${count}`).join(' · ');return `Q PASS ${quality.severities.pass||0} · WARN ${quality.severities.warning||0} · HIGH ${quality.severities.high||0} · CRIT ${quality.severities.critical||0}${quality.rowsWithoutQuality?` · LEGACY ${quality.rowsWithoutQuality}`:''} · REPORT-ONLY${flags?` · ${flags}`:''}`}
 const gapLabel=seconds=>seconds===null||seconds===undefined?'—':seconds<90?`${Math.round(seconds)}s`:seconds<5400?`${Math.round(seconds/60)}m`:`${(seconds/3600).toFixed(1)}h`
 const signed=value=>value>0?`+${value}`:String(value||0)
 const pointDelta=value=>`${value>0?'+':''}${((value||0)*100).toFixed(1)}pt`
 const trendLabel=trend=>{
  if(!trend)return ''
  const noun=trend.entries===1?'transition':'transitions'
  if(!trend.deltaFromPrevious)return `quality history baseline · ${trend.entries} ${noun}`
  if(!Object.keys(trend.deltaFromPrevious).length)return `quality Δ aggregate unchanged · ${trend.entries} ${noun}`
  const delta=trend.deltaFromPrevious
  return `quality Δ ${trend.explanation||`rows ${signed(delta.rows)} · inv ${signed(delta.invalidTimestampRows)} · dup ${signed(delta.duplicateTimestampRows)} · order ${signed(delta.outOfOrderRows)} · decision ${pointDelta(delta.decisionInputCoverage)} · outcome ${pointDelta(delta.realizedOutcomeCoverage)}`} · ${trend.entries} ${noun}`
 }
 const maturityLabel=maturity=>{
  const outOfSample=maturity?.outOfSample
  if(!outOfSample)return ''
  return `outcome maturity ${outOfSample.realizedTrades}/${outOfSample.causalDecisions} decisions realized · ${outOfSample.unmaturedDecisions} unmatured · ${outOfSample.diagnostic.replaceAll('-',' ')}`
 }
 const datasetCards=(evidence.datasets||[]).map(dataset=>{
  const integrity=!dataset.missing&&dataset.integrity?dataset.integrity:null
  const coverage=integrity?`decision fields ${integrity.coverage.decisionInputRows}/${dataset.rows} · realized outcomes ${integrity.coverage.realizedOutcomeRows}/${integrity.coverage.realizedOutcomeEligibleRows}`:''
  const timeIntegrity=integrity?`time invalid ${integrity.timestamps.invalidRows} · duplicate rows ${integrity.timestamps.duplicateTimestampRows} · out-of-order ${integrity.timestamps.outOfOrderRows} · gaps med ${gapLabel(integrity.timestamps.medianGapSeconds)} max ${gapLabel(integrity.timestamps.largestGapSeconds)}`:''
  const trend=trendLabel(evidence.runner?.datasets?.[dataset.id]?.dataQualityTrend)
  const maturity=maturityLabel(evidence.runner?.datasets?.[dataset.id]?.outcomeMaturity)
  return `<div class="evidencecard ${dataset.missing?'missing':'ready'}"><small>${esc(dataset.center)} · ${esc(dataset.id)}</small><b>${esc(dataset.label)}</b><strong>${dataset.rows.toLocaleString()}</strong><span>${dataset.missing?'awaiting truthful rows':`${esc((dataset.start||'').slice(0,10))} → ${esc((dataset.end||'').slice(0,10))}`}</span>${integrity?`<span class="integrityline">${esc(coverage)}</span><span class="integrityline">${esc(timeIntegrity)}</span>`:''}${trend?`<span class="integrityline">${esc(trend)}</span>`:''}${maturity?`<span class="integrityline">${esc(maturity)}</span>`:''}<em>${dataset.error?esc(dataset.error):dataset.missing?'NO FABRICATED DATA':dataset.ageSeconds===null?'windowed':dataset.ageSeconds<21600?'FRESH':'ACCUMULATING'}</em>${dataset.quality?`<var>${esc(qualityLabel(dataset.quality))}</var>`:''}</div>`
 }).join('')
 const verdictRows=(evidence.verdicts||[]).map(entry=>`<button class="evidenceverdict" data-entry="${esc(entry.id)}"><small>${time(entry.at)} · ${esc(entry.id.slice(0,10))}</small><span>${esc(entry.body)}</span></button>`).join('')
 const runner=evidence.runner||{};const runnerSummary=runner.lastScanAt?`continuous scan ${time(runner.lastScanAt)} · ${Object.keys(runner.datasets||{}).length} dataset hashes tracked`:'continuous scan armed'
 const evidencePanel=`<section class="evidencepanel"><div class="row"><h3>Evidence engine</h3><small>REAL DATASETS · WALK-FORWARD VERDICTS · NO SYNTHETIC FILLS</small></div><div class="evidencegrid">${datasetCards}</div><div class="evidenceverdicts">${verdictRows||'<small>No live Edge Lab verdict has been sealed yet.</small>'}</div><small>${esc(runnerSummary)} · unchanged datasets do not duplicate sealed verdicts</small></section>`
 const selectedCenter=engineCenterFromHash()
 if(selectedCenter){
  const selected=engines.find(engine=>engine.centerId===selectedCenter)
  if(selected)return engineInstrumentScreen(selected,evidence,plan,allocation,planEvidenceData)
 }
 return `<article class="enginesview"><div class="row"><h2>Profit-center engines</h2><small>HEALTH + GATE PROGRESS IN ONE LOOK</small></div><div class="enginegrid">${engines.map(engine=>`<a class="enginecard ${engine.state}" href="#engines-${engine.centerId.toLowerCase()}"><div class="enginehead"><div><small>${esc(engine.centerId)} / ${esc(engine.engine)}</small><h3>${esc(engine.name)}</h3></div><div class="engineorb">${esc(engine.state.toUpperCase())}</div></div>
 <div class="enginemain"><div class="enginedial" style="--p:${Math.round(engine.progress*360)}deg"><b>${Math.round(engine.progress*100)}%</b><small>GATE</small></div><div class="enginecopy"><b>${esc(engine.metric)}</b><p>${esc(engine.next)}</p><div class="enginemoney">${engine.pnlBuckets?.length?engine.pnlBuckets.map(bucket=>`<span>${esc(bucket.mode.toUpperCase())} ${esc(bucket.currency)} NET <em class="${bucket.net>=0?'up':'down'}">${usd(bucket.net)}</em></span>`).join(''):`<span>NET <em>${usd(0)}</em></span>`}</div></div></div>
 <div class="enginebar"><span style="transform:scaleX(${engine.progress})"></span></div><div class="engineoutlets">${engine.outlets.map(outlet=>`<div><b>${esc(outlet.name)}</b><small>${esc(outlet.status)} · ${esc(outlet.gate)}</small></div>`).join('')||'<small>No commercial outlet attached yet.</small>'}</div><small class="engineopen">OPEN INSTRUMENT →</small></a>`).join('')}</div>${sasTruthStrip(artifactMirrorData,sasMirrorConnectorData)}${allocationPanel}${missionPanel}${evidencePanel}</article>`
}

function pipelineObservatory(desks){
 const stationKeys=desks[0]?Object.keys(desks[0][1].stations||{}):[]
 const ledgerWitness=new Set(['listener','executor','exit-manager'])
 const positions=stationKeys.map((key,index)=>({key,x:24+index*42.4}))
 const rowY=[28,68]
 const all=desks.flatMap(([,desk])=>Object.values(desk.stations||{}))
 const activeCount=all.filter(station=>station.state==='active').length
 const blockedCount=all.filter(station=>station.state==='blocked').length
 const idleCount=all.length-activeCount-blockedCount
 if(!desks.length)return `<div class="pipelineobservatory"><div class="row"><h3>Signal refinery lattice</h3><small>NO PIPELINE DESKS CONFIGURED</small></div><small>No desk topology is available; nothing is drawn as active.</small></div>`
 const links=desks.map(([id,desk],rowIndex)=>{
  const y=rowY[rowIndex]??(28+rowIndex*40)
  return positions.slice(1).map((position,index)=>{
   const previous=positions[index]
   const a=desk.stations[previous.key],b=desk.stations[position.key]
   const flow=a?.state==='active'&&b?.state==='active'?'active':a?.state==='blocked'||b?.state==='blocked'?'blocked':'idle'
   const bend=index%2?4.8:-4.8
   const mx=((previous.x+position.x)/2).toFixed(2)
   return `<path class="pipeflowlink ${flow}" d="M${previous.x.toFixed(2)} ${y} Q${mx} ${(y+bend).toFixed(2)} ${position.x.toFixed(2)} ${y}"><title>${esc(id)} ${esc(previous.key)} → ${esc(position.key)} · adjacent state topology, not message proof</title></path>`
  }).join('')
 }).join('')
 const synchrony=desks.length===2?positions.map(position=>{
  const a=desks[0][1].stations[position.key],b=desks[1][1].stations[position.key]
  const hot=a?.state==='active'&&b?.state==='active'
  return `<line class="pipesynclink ${hot?'active':''}" x1="${position.x.toFixed(2)}" y1="${rowY[0]}" x2="${position.x.toFixed(2)}" y2="${rowY[1]}"><title>same station across desks · comparison axis, not a data transfer</title></line>`
 }).join(''):''
 const nodes=desks.map(([id,desk],rowIndex)=>{
  const y=rowY[rowIndex]??(28+rowIndex*40)
  return positions.map((position,index)=>{
   const station=desk.stations[position.key]
   if(!station)return ''
   const state=String(station.state||'idle').replace(/[^a-z-]/g,'')
   const ticks=Array.from({length:8},(_,tick)=>{
    const angle=tick*Math.PI/4
    const inner=7.4,outer=tick%2?8.7:9.8
    return `<line class="pipestationtick" x1="${(position.x+inner*Math.cos(angle)).toFixed(2)}" y1="${(y+inner*Math.sin(angle)).toFixed(2)}" x2="${(position.x+outer*Math.cos(angle)).toFixed(2)}" y2="${(y+outer*Math.sin(angle)).toFixed(2)}"/>`
   }).join('')
   const at=station.at?new Date(station.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'NO SIGNAL'
   const witness=ledgerWitness.has(position.key)?`<path class="ledgerwitness" d="M${(position.x-1.35).toFixed(2)} ${y+7.8} L${position.x.toFixed(2)} ${y+9.7} L${(position.x+1.35).toFixed(2)} ${y+7.8} L${position.x.toFixed(2)} ${y+8.35} Z"><title>listener/executor/exit-manager can use ledger activity as witness evidence</title></path>`:''
   return `<g class="pipesvgnode ${state}" data-pipe-station="${esc(id)}:${esc(position.key)}" tabindex="0" role="button" aria-label="Inspect ${esc(id)} ${esc(station.label)} station evidence"><title>${esc(id)} ${esc(station.label)} · ${esc(station.state)} · ${esc(station.detail)}</title>${ticks}<circle class="pipehalo" cx="${position.x.toFixed(2)}" cy="${y}" r="8.4"/><circle class="pipeorbitring" cx="${position.x.toFixed(2)}" cy="${y}" r="6.7"/><circle class="pipecore" cx="${position.x.toFixed(2)}" cy="${y}" r="4.7"/><circle class="pipepip" cx="${position.x.toFixed(2)}" cy="${y}" r="1.35"/>${witness}<text class="pipenodename" x="${position.x.toFixed(2)}" y="${y-11.2}">${esc(station.label)}</text><text class="pipenodestate" x="${position.x.toFixed(2)}" y="${y+15.2}">${esc(state.toUpperCase())} · ${esc(at)}</text></g>`
  }).join('')
 }).join('')
 const deskLabels=desks.map(([id,desk],rowIndex)=>{
  const y=rowY[rowIndex]??(28+rowIndex*40)
  return `<text class="pipedesklabel" x="4" y="${y-2}">${esc(id)}</text><text class="pipedeskcaption" x="4" y="${y+3.4}">${esc(desk.label).toUpperCase()}</text>`
 }).join('')
 const scanLines=[18,48,88].map(y=>`<line class="pipegridline" x1="8" y1="${y}" x2="252" y2="${y}"/>`).join('')
 const stateSummary=activeCount?`${activeCount} ACTIVE · ${blockedCount} BLOCKED · ${idleCount} IDLE`:'0 ACTIVE · NO LIVE ACTIVE HEARTBEATS'
 return `<div class="pipelineobservatory"><div class="row"><h3>Signal refinery lattice</h3><small>TWIN DESK TOPOLOGY · STATE EVIDENCE ONLY · ACTIVE WINDOW 10S</small></div><div class="pipelegend"><span><i class="legenddot running"></i>active heartbeat</span><span><i class="legenddot idle"></i>idle / missing evidence</span><span><i class="legenddot blocked"></i>blocked or stale</span><span><i class="ledgerkey"></i>ledger-witness eligible</span><b>${esc(stateSummary)}</b></div><div class="pipelinefieldwrap"><svg class="pipelinefield" viewBox="0 0 260 96" role="group" aria-label="Dense luminous pipeline station lattice"><defs><radialGradient id="pipeglow"><stop offset="0" stop-color="#56f4b7" stop-opacity=".34"/><stop offset=".52" stop-color="#56c9ff" stop-opacity=".11"/><stop offset="1" stop-color="#071018" stop-opacity="0"/></radialGradient></defs><rect class="pipelineaura" x="8" y="6" width="244" height="84" rx="18"/>${scanLines}${synchrony}${links}${deskLabels}${nodes}</svg></div><small>Station topology is persistent structure. Links illuminate only when both adjacent stations have fresh active evidence; select a node or card for exact derivation evidence.</small></div>`
}
function pipelineStationDetail(deskId,stationKey){
 const desk=pipeline?.desks?.[deskId]
 const station=desk?.stations?.[stationKey]
 if(!desk||!station)return
 const keys=Object.keys(desk.stations||{})
 const index=keys.indexOf(stationKey)
 const previous=keys[index-1],next=keys[index+1]
 const snapshot=pipeline.generatedAt?new Date(pipeline.generatedAt):null
 const ageSeconds=station.at&&snapshot?Math.round((snapshot-new Date(station.at))/1000):null
 const ageLabel=ageSeconds===null?'unknown':ageSeconds<0?`${Math.abs(ageSeconds)}s after the snapshot clock`:`${ageSeconds}s before the pipeline snapshot`
 const ledgerWitness=['listener','executor','exit-manager'].includes(stationKey)
 modal(`<h2>${esc(deskId)} / ${esc(station.label)}</h2><small>${esc(desk.label)} · station ${index+1} of ${keys.length} · state evidence, not fabricated flow</small><div class="approvalmeta"><span class="status ${esc(station.state)}">${esc(station.state)}</span><span>${station.at?`signal ${new Date(station.at).toLocaleString()}`:'no signal timestamp'}</span><span>${esc(ageLabel)}</span></div><h3>EXACT DERIVATION</h3><p>${esc(station.detail)}</p><div class="tracechain"><div class="tracechainrow"><b>UPSTREAM</b><small>${previous?esc(desk.stations[previous].label):'origin / external input'}</small><em>${previous?esc(desk.stations[previous].state):'not a pipeline station'}</em></div><div class="tracechainrow"><b>DOWNSTREAM</b><small>${next?esc(desk.stations[next].label):'terminal / protected action boundary'}</small><em>${next?esc(desk.stations[next].state):'not a pipeline station'}</em></div><div class="tracechainrow exactevidence"><b>LEDGER WITNESS</b><small>${ledgerWitness?'eligible':'not ledger-witness eligible'}</small><em>${ledgerWitness?'When heartbeat evidence is missing, this station may inspect newest unified-ledger activity. Ledger activity still expires or rejects future timestamps before becoming live evidence.':'This station is derived only from runtime heartbeat evidence; ledger rows do not fabricate activity here.'}</em></div></div><p>Missing, stale, idle and future-dated evidence remain visibly inactive. Active links in the lattice require fresh active evidence on both adjacent stations and do not prove message contents.</p>`)
}
function pipelineView(){
  const desks=Object.entries(pipeline?.desks||{})
  return `<article class="stack pipelineview"><div class="row"><h2>Pipeline stations</h2><small>LIVE STATE &middot; POLL 5S &middot; ACTIVE WINDOW 10S</small></div>
  ${pipelineObservatory(desks)}
  <div class="pipelines">${desks.map(([id,desk])=>`<section class="deskpipe"><div class="row"><h2>${id} <small>${esc(desk.label)}</small></h2><small>${Object.values(desk.stations).filter(s=>s.state==='active').length} ACTIVE</small></div>
    <div class="pipechain">${Object.entries(desk.stations).map(([key,station],index)=>`<button type="button" class="pipestation ${station.state}" data-pipe-station="${esc(id)}:${esc(key)}" title="${esc(station.detail)}"><small>0${index+1} / ${esc(station.label)}</small><b>${station.state.toUpperCase()}</b><em>${esc(station.detail)}</em><span>${station.at?new Date(station.at).toLocaleTimeString():'no signal'}</span></button>`).join('<i></i>')}</div>
  </section>`).join('')}</div>
  <small>States derive only from runtime heartbeats and ledger activity; missing runtimes remain idle rather than fabricated active.</small></article>`
}
function budgetCellId(center,mode){
 return [center,mode].map(encodeURIComponent).join(':')
}
function budgetObservatory(centers){
 const rows=centers||[]
 const cells=rows.flatMap(([center,value],centerIndex)=>Object.entries(value.modes||{}).map(([mode,data])=>({center,label:value.label||center,mode,data,centerIndex})))
 if(!cells.length)return `<section class="budgetobservatory"><div class="row"><h3>Capacitor gate constellation</h3><small>NO BUDGET CENTERS CONFIGURED</small></div><div class="budgetobszero"><b>NO CAP GATES</b><p>No budget center/mode caps are configured, so no consumption orbit is drawn. This empty scaffold does not imply hidden spending.</p></div></section>`
 const count=rows.length
 const xFor=index=>count===1?206:54+index*(152/(count-1))
 const modeY={paper:29,live:89}
 const positioned=cells.map(cell=>{
  const cx=xFor(cell.centerIndex),cy=modeY[cell.mode]??58
  const daily=Number(cell.data.cap?.daily||0),perTrade=Number(cell.data.cap?.perTrade||0),used=Number(cell.data.used||0)
  const usage=daily?used/daily:0
  const breach=used>daily||(cell.data.trades||[]).some(trade=>trade.overPerTrade||trade.wouldExceedDaily)
  const tone=breach?'breach':(cell.data.trades||[]).length?'consuming':'dormant'
  return {...cell,cx,cy,daily,perTrade,used,usage,breach,tone,id:budgetCellId(cell.center,cell.mode)}
 })
 const links=rows.map(([center],centerIndex)=>{
  const x=xFor(centerIndex)
  return `<line class="budgetmodelink" x1="${x.toFixed(2)}" y1="${modeY.paper}" x2="${x.toFixed(2)}" y2="${modeY.live}"><title>${esc(center)} paper/live comparison axis · modes remain separate; no transfer is implied</title></line>`
 }).join('')
 const scan=[20,59,104].map(y=>`<line class="budgetscan" x1="10" y1="${y}" x2="250" y2="${y}"/>`).join('')
 const provenance=positioned.map(cell=>{
  const bend=cell.cy<59?-8:8
  return `<path class="budgetprovenance ${cell.tone}" d="M130 58 Q${((130+cell.cx)/2).toFixed(2)} ${((58+cell.cy)/2+bend).toFixed(2)} ${cell.cx.toFixed(2)} ${cell.cy.toFixed(2)}"><title>ledger derivation provenance for ${esc(cell.center)} ${esc(cell.mode)} · accounting evidence axis, not cash movement</title></path>`
 }).join('')
 const ledgerHub=`<g class="budgetledgerhub"><circle class="hubhalo" cx="130" cy="58" r="15"/><circle class="huborbit" cx="130" cy="58" r="11"/><circle class="hubcore" cx="130" cy="58" r="7"/><text x="130" y="56.5">LEDGER</text><text class="hubsub" x="130" y="61.5">SAME-DAY</text></g>`
 const rowLabels=[['PAPER',modeY.paper],['LIVE',modeY.live]].map(([label,y])=>`<text class="budgetrowlabel" x="6" y="${y+1}">${label}</text>`).join('')
 const nodeHtml=positioned.map(cell=>{
  const ticks=Array.from({length:12},(_,tick)=>{
   const angle=tick*Math.PI/6
   const inner=14.5,outer=tick%3?16.1:17.2
   return `<line class="budgetcaptick" x1="${(cell.cx+inner*Math.cos(angle)).toFixed(2)}" y1="${(cell.cy+inner*Math.sin(angle)).toFixed(2)}" x2="${(cell.cx+outer*Math.cos(angle)).toFixed(2)}" y2="${(cell.cy+outer*Math.sin(angle)).toFixed(2)}"/>`
  }).join('')
  const capAngle=-Math.PI/2+(cell.daily?Math.min(1,cell.perTrade/cell.daily):0)*Math.PI*2
  const beadCount=Math.min(16,(cell.data.trades||[]).length)
  const beads=(cell.data.trades||[]).slice(0,16).map((trade,index)=>{
   const angle=-Math.PI/2+index*(Math.PI*2/Math.max(3,beadCount))
   const x=cell.cx+21.5*Math.cos(angle),y=cell.cy+21.5*Math.sin(angle)
   return `<circle class="budgettradebead ${trade.overPerTrade||trade.wouldExceedDaily?'over':''}" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="1.25"><title>${esc(trade.symbol)} · ${esc(trade.status)} · cost ${esc(usd(trade.cost))} · cumulative ${esc(usd(trade.before))} → ${esc(usd(trade.after))}</title></circle>`
  }).join('')
  const usagePct=Math.min(100,cell.usage*100).toFixed(2)
  const usageLabel=cell.daily?`${Math.round(cell.usage*100)}%`:'NO CAP'
  return `<g class="budgetnode ${cell.tone}" data-budget-cell="${esc(cell.id)}" tabindex="0" role="button" aria-label="Inspect ${esc(cell.center)} ${esc(cell.mode)} budget gate evidence"><title>${esc(cell.center)} ${esc(cell.mode.toUpperCase())} · used ${esc(usd(cell.used))} of ${esc(usd(cell.daily))} · ${Number(cell.data.trades?.length||0)} cap-consuming orders</title>${ticks}<circle class="budgetnodehalo" cx="${cell.cx}" cy="${cell.cy}" r="18.8"/><circle class="budgetcapbase" cx="${cell.cx}" cy="${cell.cy}" r="14.7"/><circle class="budgetusagearc" cx="${cell.cx}" cy="${cell.cy}" r="14.7" pathLength="100" stroke-dasharray="${usagePct} 100" transform="rotate(-90 ${cell.cx} ${cell.cy})"/><line class="budgetpertradetick" x1="${(cell.cx+11.8*Math.cos(capAngle)).toFixed(2)}" y1="${(cell.cy+11.8*Math.sin(capAngle)).toFixed(2)}" x2="${(cell.cx+18.4*Math.cos(capAngle)).toFixed(2)}" y2="${(cell.cy+18.4*Math.sin(capAngle)).toFixed(2)}"><title>per-trade cap threshold ${esc(usd(cell.perTrade))} inside daily cap ${esc(usd(cell.daily))}</title></line>${beads}<circle class="budgetcore" cx="${cell.cx}" cy="${cell.cy}" r="8.2"/><text class="budgetusagevalue" x="${cell.cx}" y="${cell.cy-1}">${esc(usageLabel)}</text><text class="budgetcoresub" x="${cell.cx}" y="${cell.cy+3.7}">USED</text><text class="budgetnodelabel" x="${cell.cx}" y="${cell.cy-23}">${esc(cell.center)} · ${esc(cell.mode.toUpperCase())}</text><text class="budgetnodevalue" x="${cell.cx}" y="${cell.cy+27.2}">${esc(usd(cell.used))} / ${esc(usd(cell.daily))} · ${Number(cell.data.skippedCount||0)} SKIP</text></g>`
 }).join('')
 const consuming=positioned.reduce((sum,cell)=>sum+Number(cell.data.trades?.length||0),0)
 const skipped=positioned.reduce((sum,cell)=>sum+Number(cell.data.skippedCount||0),0)
 const breaches=positioned.filter(cell=>cell.breach).length
 const summary=consuming?`${consuming} CAP-CONSUMING ORDERS · ${skipped} FILTER REJECTIONS`:`0 CAP-CONSUMING ORDERS · ${skipped} FILTER REJECTIONS · STRUCTURE ONLY`
 const compactCells=positioned.map(cell=>`<button class="budgetcompactcell ${cell.tone}" data-budget-cell="${esc(cell.id)}"><small>${esc(cell.center)} · ${esc(cell.mode).toUpperCase()}</small><b>${cell.daily?`${Math.round(cell.usage*100)}%`:'NO CAP'}</b><span>${esc(usd(cell.used))} / ${esc(usd(cell.daily))}${cell.breach?' · BREACH':''}</span></button>`).join('')
 return `<section class="budgetobservatory"><div class="row"><h3>Capacitor gate constellation</h3><small>LEDGER-MATCHED ORBITS · PAPER/LIVE SEPARATED</small></div><div class="budgetcompact">${compactCells}</div><div class="budgetlegend"><span><i class="consumekey"></i>consuming within caps</span><span><i class="breachkey"></i>cap breach evidence</span><span><i class="dormantkey"></i>dormant / no orders</span><span><i class="beadkey"></i>ledger order bead</span><b>${esc(summary)}${breaches?` · ${breaches} BREACH`:''}</b></div><small class="budgetswipehint">◂ swipe horizontally for the full ledger-centered constellation ▸</small><div class="budgetfieldwrap"><svg class="budgetfield" viewBox="0 0 260 126" role="group" aria-label="Dense luminous budget capacitor constellation"><rect class="budgetaura" x="8" y="6" width="244" height="114" rx="20"/>${scan}${provenance}${links}${ledgerHub}${rowLabels}${nodeHtml}</svg></div><small>Ring fill is exact same-day cap-consuming buy-order usage. The radial tick marks each mode's per-trade cap threshold; beads are actual ledger orders in chronological orbit positions. Filter rejections are counted as skips but never consume budget. Provenance lines are derivation axes, not cash movement. Select a capacitor for exact derivation evidence. On narrow screens the compact gate rows summarize every capacitor while the constellation pans horizontally.</small></section>`
}
function budgetModeDetail(encoded){
 const [center,mode]=String(encoded).split(':').map(decodeURIComponent)
 const cell=budgetGate?.centers?.[center]?.modes?.[mode]
 if(!cell)return
 const trades=(cell.trades||[]).slice(0,8).map((trade,index)=>`<div class="tracechainrow"><b>${String(index+1).padStart(2,'0')} · ${esc(trade.symbol)}</b><small>${esc(trade.status)} · ${trade.placedAt?esc(new Date(trade.placedAt).toLocaleString()):'no placed timestamp'}</small><em>cost ${esc(usd(trade.cost))} · cumulative ${esc(usd(trade.before))} → ${esc(usd(trade.after))}${trade.overPerTrade?' · OVER PER-TRADE CAP':''}${trade.wouldExceedDaily?' · WOULD CROSS DAILY CAP':''}</em></div>`).join('')
 const skipped=(cell.skipped||[]).slice(0,5).map(trade=>`<div class="tracechainrow exactevidence"><b>SKIP · ${esc(trade.symbol)}</b><small>${esc(trade.reason)} · ${trade.placedAt?esc(new Date(trade.placedAt).toLocaleString()):'no placed timestamp'}</small><em>rejected filters never consume budget · reference cost ${esc(usd(trade.cost))}</em></div>`).join('')
 modal(`<h2>${esc(center)} / ${esc(mode.toUpperCase())} budget gate</h2><small>${esc(cell.date)} · ledger-matched derivation · usage same-day · no action authority</small><div class="approvalmeta"><span class="status ${cell.used>cell.cap.daily?'blocked':'active'}">USED ${esc(usd(cell.used))}</span><span>remaining ${esc(usd(cell.remaining))}</span><span>daily cap ${esc(usd(cell.cap.daily))}</span><span>per-trade cap ${esc(usd(cell.cap.perTrade))}</span></div><h3>EXACT DERIVATION</h3><p>Usage sums same-day cap-consuming buy orders directly from unified-ledger rows. Only active statuses consume: staged · queued · unconfirmed · confirmed · partially filled · filled. Cancelled, failed and rejected rows do not consume budget.</p><div class="tracechain">${trades||'<div class="tracechainrow"><b>NO CAP-CONSUMING ORDERS</b><small>zero is truthful ledger state</small><em>the dormant orbit is structural, not missing telemetry</em></div>'}${skipped||'<div class="tracechainrow exactevidence"><b>NO FILTER REJECTIONS</b><small>skipped count zero</small><em>no rejected order evidence is hidden inside usage</em></div>'}</div><p>${cell.skippedCount||0} skipped / filter-rejection rows are evidence only and are excluded from usage. The per-trade tick marks ${esc(usd(cell.cap.perTrade))} inside the ${esc(usd(cell.cap.daily))} daily orbit.</p>`)
}
function quotaGovernanceStrip(evidence){
 if(!evidence)return ''
 const observed=Number(evidence.observedDays||0)
 const total=30
 const pct=Math.min(100,Math.round(observed/total*100))
 const violations=(evidence.automaticMarketHoursViolations||[]).length
 const reached=(evidence.capReachedDays||[]).length
 const exceeded=(evidence.exceededDays||[]).length
 const status=evidence.acceptance?.zeroExhaustion30d?'COMPLETE':violations||exceeded?'ATTENTION':'OBSERVING'
 const tone=violations||exceeded?'negative':reached?'gold':'mint'
 return `<section class="quotastrip ${tone}"><div><small>M2.10 QUOTA GOVERNOR · MACHINE EVIDENCE</small><b>${observed}/${total} budget days observed</b><span>${evidence.cycleEvents||0} cycle events · zero-exhaustion window ${evidence.zeroQuotaExhaustionSoFar?'clean so far':'not clean'}</span></div><div class="quotawindow" aria-label="${observed} of ${total} required budget days observed"><i style="width:${pct}%"></i></div><div class="quotastats"><span>${violations} market-hour violations</span><span>${reached} cap-reached days</span><span>${exceeded} cap-exceeded days</span><b>${status}</b></div></section>`
}

function budgetView(){
  const centers=Object.entries(budgetGate?.centers||{})
  const modeCard=(center,mode,data)=>`<section class="budgetmode"><div class="row"><h2>${esc(center)} ${esc(mode.toUpperCase())}</h2><small>${esc(data.date)} / LEDGER-MATCHED</small></div>
   <div class="caphead"><span>USED ${usd(data.used)}</span><span>REMAINING ${usd(data.remaining)}</span><span>DAY CAP ${usd(data.cap.daily)}</span><span>TRADE CAP ${usd(data.cap.perTrade)}</span></div>
   <div class="capline" aria-label="Daily budget usage"><span class="fill" style="transform:scaleX(${Math.min(1,data.cap.daily?data.used/data.cap.daily:0)})"></span><i style="left:${Math.min(100,(data.cap.perTrade/data.cap.daily)*100)||0}%"></i></div>
   <div class="tradebars">${data.trades.map(trade=>`<div class="tradebar ${trade.overPerTrade||trade.wouldExceedDaily?'over':''}" title="${esc(trade.symbol)} · ${trade.status}"><small>${esc(trade.symbol)}</small><div><span class="fill" style="transform:scaleX(${Math.min(1,data.cap.perTrade?trade.cost/data.cap.perTrade:1)})"></span><i style="left:100%"></i></div><span>${usd(trade.cost)}</span></div>`).join('')||'<small>No cap-consuming ledger orders on this date.</small>'}</div>
   <div class="budgetcards"><article><h3>Couldn't afford</h3>${data.couldntAfford.map(trade=>`<div class="line negative"><b>${esc(trade.symbol)}</b> ${usd(trade.cost)} <small>${trade.overPerTrade?'over per-trade cap':'would cross daily cap'}</small></div>`).join('')||'<small>None in the ledger.</small>'}</article>
   <article><h3>Skipped trades <span class="tag">${data.skippedCount} / FILTER REJECTIONS ${data.filterRejectionCount}</span></h3>${data.skipped.map(trade=>`<div class="line gold"><b>${esc(trade.symbol)}</b> ${usd(trade.cost)} <small>${esc(trade.reason)}</small></div>`).join('')||'<small>No filter rejections recorded.</small>'}</article></div>
  </section>`
  return `<article class="stack budgetview"><div class="row"><h2>Budget gates</h2><small>PAPER/LIVE SEPARATED &middot; LEDGER-DERIVED</small></div>
   ${quotaGovernanceStrip(quotaEvidenceData)}
   ${budgetObservatory(centers)}
   <div class="budgetgrid">${centers.map(([center,value])=>Object.entries(value.modes).map(([mode,data])=>modeCard(center,mode,data)).join('')).join('')}</div>
   <small>Usage sums same-day cap-consuming buy orders directly from the unified ledger; cancelled, failed and rejected rows do not consume budget. Skipped count is computed from filter-rejection orders.</small></article>`
}
function operatorDecisionPanel(){
 const tasks=(missionPlanData?.tasks||[]).filter(task=>task.status==='human_required')
 const guidance={
  'M0.8':{
   headline:'Revoke the exposed upstream secrets',
   stakes:'A third-party compositum repository reportedly contains rsa.pem, tracked .env and a hardcoded Kalshi key id. Treat those values as compromised even if this project never uses them.',
   actions:['Notify the upstream repository owner with the exact file names, not secret values.','Have the owner revoke/rotate the Kalshi credential and any private key material immediately.','Confirm in the mailbox only that revocation is complete; never paste the secret values or private key here.','Keep this project isolated: nothing at runtime may use that repository or key.'],
   boundary:'This is a security-notification decision only; do not copy, print, test or reuse exposed secret material.'
  },
  'M2.1':{
   headline:'Choose the always-on host',
   stakes:'Agents supervise; they never host critical loops. This is the root blocker for production restart, watchdog paging, Slack auth and always-on capture.',
   actions:['Choose a small VPS or always-on VM; record only the nonsecret provider/host identifier.','Create a secrets-manager entry outside chat and files.','Load Slack, database, service-signing and any broker credentials directly into that manager.','Send the nonsecret host/secrets inventory to the mailbox so M2.2 can be validated against real production.'],
   boundary:'Never paste secret values into chat, tickets, files or this cockpit.'
  },
  'M5.5':{
   headline:'Connect revenue accounts',
   stakes:'Revenue outlets cannot move from proof to operator-approved publication until payment, newsletter and storefront accounts exist.',
   actions:['Create or confirm the payment, newsletter and storefront accounts you intend to use.','Store only scoped keys in the secrets manager; broad banking or account-owner credentials do not belong there.','Record nonsecret account types and key names in the mailbox.'],
   boundary:'No account creation, paid plan, publication or spend is authorized by this panel.'
  },
  'M6.4':{
   headline:'Decide desk scaling only from positive expectancy',
   stakes:'Clamp raises and Kalshi micro-live are irreversible economic authority; current positive-expectancy candidates must exist before any raise is even reviewable.',
   actions:['Review the P&L expectancy evidence and any approval-only scale-review recommendations.','If a candidate is genuinely positive, write the exact new cap/clamp and expiry in the mailbox.','Require a kill-switch test after the written change before any scale-up is treated as active.'],
   boundary:'Absence of promotable candidates means no scale decision should be approved; negative or unverified evidence never justifies a clamp raise.'
  },
  'M6.5':{
   headline:'Decide the ELv2 lane',
   stakes:'wwv is Elastic License 2.0: Atlas Alerts cannot become a hosted third-party service until this decision is recorded.',
   actions:['Choose either commercial-license outreach or strictly internal/self-hosted wwv use.','Record the decision in the corpus Decisions log before any external Atlas Alert launch.','If keeping wwv internal, keep Atlas Alerts clean-room derived-alerts only and launch first with redistributable public-domain sources.'],
   boundary:'This panel is not legal advice and does not launch, license, redistribute or expose wwv as a managed service.'
  }
 }
 if(!tasks.length)return `<section class="operatordecisions resolved"><div class="row"><h3>Operator decision rail</h3><small>NO HUMAN-REQUIRED MASTER-PLAN GATES OPEN</small></div><p>All currently loaded master-plan gates are agent-actionable or complete. This panel remains a truthful negative state, not a claim that production is finished.</p></section>`
 const cards=tasks.map(task=>{
  const guide=guidance[task.id]||{headline:'Operator decision required',stakes:task.title,actions:[task.accept||'Record the exact operator decision in the mailbox.'],boundary:'No agent authority is implied.'}
  return `<details class="decisioncard" id="decision-${esc(task.id)}" ${task.pri==='P0'?'open':''}><summary><span class="decisionid">${esc(task.id)}</span><b>${esc(guide.headline)}</b><small>${esc(task.title)}</small></summary><div class="decisionbody"><p>${esc(guide.stakes)}</p><ol>${guide.actions.map(action=>`<li>${esc(action)}</li>`).join('')}</ol><div class="decisionaccept"><small>ACCEPTANCE</small><span>${esc(task.accept||'Written operator decision recorded.')}</span></div><p class="decisionboundary">${esc(guide.boundary)}</p></div></details>`
 }).join('')
 return `<section class="operatordecisions"><div class="row"><h3>Operator decision rail</h3><small>${tasks.length} HUMAN-REQUIRED MASTER-PLAN GATES · INPUTS PREPARED · NO AUTONOMOUS AUTHORITY</small></div><div class="decisionrail">${cards}</div><small>These cards are prepared decision inputs, not legal advice, account creation, production access, spend approval, publication approval, clamp approval or trading authority.</small></section>`
}
function approvalView(){
  const items=[...approvalInbox?.approvals||[]].sort((a,b)=>b.requestedAt.localeCompare(a.requestedAt))
  const counts=items.reduce((out,item)=>(out[item.status]=(out[item.status]||0)+1,out),{})
  const minutes=item=>Math.max(0,Math.ceil((new Date(item.expiresAt)-Date.now())/60000))
  const card=item=>{
   const payload=item.payload||{}
   const {markdown:draftMarkdown,disclaimer:draftDisclaimer,...payloadRest}=payload
   const publishDraft=item.kind==='publish'&&typeof draftMarkdown==='string'&&draftMarkdown
   const payloadEvidence=publishDraft?payloadRest:payload
   return `<section class="approval ${esc(item.status)}"><div class="row"><h2>${esc(item.title)}</h2><span class="tag">${esc(item.status.toUpperCase())}</span></div>
   <div class="approvalmeta"><span>${esc(item.id)}</span><span>${esc(item.kind)}</span><span>${esc(item.actionRef||'no action ref')}</span><span>expires ${time(item.expiresAt)} / ${minutes(item)}m left</span></div>
   ${item.detail?`<p>${esc(item.detail)}</p>`:''}
   ${publishDraft?`<details class="approvaldraft"><summary>Review exact formatted draft before deciding</summary><div class="letterdraft page">${markdown(draftMarkdown)}</div>${draftDisclaimer?`<div class="letterdisclaimer">${markdown(draftDisclaimer)}</div>`:''}</details>`:''}
   ${Object.keys(payloadEvidence).length?`<pre>${esc(JSON.stringify(payloadEvidence,null,2))}</pre>`:''}
   <small>requested by ${esc(item.requestedBy)} at ${new Date(item.requestedAt).toLocaleString()}</small>
   ${item.decision?`<small class="mint">${esc(item.decision.decision)} by ${esc(item.decision.operator)} · sealed entry ${esc(item.decision.corpusEntryId?.slice(0,12)||'')}</small>`:''}
   <div class="approvalactions">${item.kind==='migration-cutover'?`<button class="tag layer" data-decision-packet="${esc(item.payload?.decisionPacketSha256||'unbound')}">Read exact decision packet</button>`:''}${item.status==='pending'?`<button class="primary" data-approve="${esc(item.id)}">Approve</button><button class="danger" data-reject="${esc(item.id)}">Reject</button>`:''}</div>
  </section>`
  }
  const gateZero=items.length?'':`<section class="approvalzero"><div class="approvalgate"><i></i><i></i><b>GATE<br>CLOSED</b><span style="--a:0">REQUEST</span><span style="--a:90deg">OPERATOR</span><span style="--a:180deg">SEAL</span><span style="--a:270deg">EXECUTE</span></div><div><h3>Protected-action gate idle</h3><p>No approval is waiting. This is a truthful closed gate, not missing telemetry: live orders, publishes and clamp changes cannot execute until a signed human decision is sealed into the corpus.</p><div class="approvalchain"><span>PROPOSE</span><i></i><span>HUMAN SIGN</span><i></i><span>SEAL PROOF</span><i></i><span>EXECUTE ONCE</span></div></div></section>`
  return `<article class="stack approvalview"><div class="row"><h2>Approval inbox</h2><small>30-MINUTE EXPIRY &middot; EVERY DECISION SEALED IN CORPUS</small></div>
   <div class="approvalsummary">${['pending','approved','rejected','expired'].map(status=>`<section><small>${status.toUpperCase()}</small><b>${counts[status]||0}</b></section>`).join('')}</div>
   ${operatorDecisionPanel()}
   ${gateZero}
   <div class="approvallist">${items.map(card).join('')}</div>
   <form id="approvalrequest" class="approvalform"><h3>Request approval</h3><div><label>Kind<select name="kind"><option>live-order</option><option>publish</option><option>clamp-change</option><option>migration-cutover</option></select></label><label>Action reference<input name="actionRef" maxlength="160" placeholder="order/publish/clamp id"></label></div><label>Title<input required maxlength="140" name="title" placeholder="Human approval required"></label><label>Detail<textarea name="detail" maxlength="2000" placeholder="Evidence, payload and exact protected action"></textarea></label><button class="primary">File request</button></form>
   <small>Protected live-order, publish, clamp-change and migration-cutover executors must call /approvals/check with the matching approval id before acting. Pending approvals older than 30 minutes cannot execute.</small></article>`
}
function pnlReactorCellId(row){
 return [row.centerId,row.mode,row.currency].map(encodeURIComponent).join(':')
}
function pnlReactor(entries,totals){
 const cells=(entries||[]).slice(0,18)
 const omitted=Math.max(0,(entries||[]).length-cells.length)
 const operatingCount=(totals||[]).reduce((sum,row)=>sum+Number(row.cashflowCount||0),0)
 if(!cells.length)return `<section class="pnlreactor"><div class="row"><h3>Ledger reactor constellation</h3><small>NO CENTERS CONFIGURED</small></div><div class="pnlreactorzero"><b>NO LEDGER CENTERS</b><p>No center buckets exist in the ledger response, so no profit orbit is drawn. This is an empty scaffold, not hidden activity.</p></div></section>`
 const volume=row=>Math.abs(Number(row.revenue||0))+Math.abs(Number(row.cost||0))+Math.abs(Number(row.net||0))
 const maxVolume=Math.max(1,...cells.map(volume))
 const cx=112,cy=70
 const ticks=Array.from({length:16},(_,index)=>{
  const angle=index*Math.PI/8
  const inner=index%2?48:45,outer=52
  return `<line class="pnlreactortick" x1="${(cx+inner*Math.cos(angle)).toFixed(2)}" y1="${(cy+inner*.58*Math.sin(angle)).toFixed(2)}" x2="${(cx+outer*Math.cos(angle)).toFixed(2)}" y2="${(cy+outer*.58*Math.sin(angle)).toFixed(2)}"/>`
 }).join('')
 const nodes=cells.map((row,index)=>{
  const angle=-Math.PI/2+index*(Math.PI*2/cells.length)
  const x=cx+78*Math.cos(angle),y=cy+45*Math.sin(angle)
  const tone=row.net<0?'loss':row.net>0?'profit':'zero'
  const active=Number(row.cashflowCount||0)>0
  const ratio=volume(row)/maxVolume
  const width=(.22+ratio*.72).toFixed(2)
  const radius=(3.2+Math.sqrt(ratio)*3.8).toFixed(2)
  const id=pnlReactorCellId(row)
  return {row,x,y,tone,active,width,radius,id,angle}
 })
 const links=nodes.map(node=>{
  const bend=node.angle%(Math.PI/2)===0?0:node.x<cx?-9:9
  return `<path class="pnlreactorlink ${node.tone} ${node.active?'operating':'dormant'}" style="stroke-width:${node.width}" d="M${cx} ${cy} Q${((cx+node.x)/2+bend).toFixed(2)} ${((cy+node.y)/2).toFixed(2)} ${node.x.toFixed(2)} ${node.y.toFixed(2)}"><title>${esc(node.row.centerId)} ${esc(node.row.mode)} ${esc(node.row.currency)} · aggregate accounting topology, not cash movement</title></path>`
 }).join('')
 const nodeHtml=nodes.map(node=>{
  const modeShort=node.row.mode==='paper'?'PAPER':'LIVE'
  const gross=Number(node.row.revenue||0)+Number(node.row.cost||0)
  const revenueShare=gross?Number(node.row.revenue||0)/gross*100:0
  const costShare=gross?Number(node.row.cost||0)/gross*100:0
  const grossArc=gross?`<circle class="pnlgrossbase" cx="${node.x.toFixed(2)}" cy="${node.y.toFixed(2)}" r="${(Number(node.radius)+2.45).toFixed(2)}"/><circle class="pnlrevenuearc" cx="${node.x.toFixed(2)}" cy="${node.y.toFixed(2)}" r="${(Number(node.radius)+2.45).toFixed(2)}" pathLength="100" stroke-dasharray="${revenueShare.toFixed(2)} 100" transform="rotate(-90 ${node.x.toFixed(2)} ${node.y.toFixed(2)})"/><circle class="pnlcostarc" cx="${node.x.toFixed(2)}" cy="${node.y.toFixed(2)}" r="${(Number(node.radius)+2.45).toFixed(2)}" pathLength="100" stroke-dasharray="${costShare.toFixed(2)} 100" stroke-dashoffset="${(-revenueShare).toFixed(2)}" transform="rotate(-90 ${node.x.toFixed(2)} ${node.y.toFixed(2)})"/>`:''
  return `<g class="pnlreactornode ${node.tone} ${node.active?'operating':'dormant'}" data-pnl-cell="${esc(node.id)}" tabindex="0" role="button" aria-label="Inspect ${esc(node.row.centerId)} ${esc(modeShort)} ${esc(node.row.currency)} ledger evidence"><title>${esc(node.row.centerName)} · ${esc(modeShort)} · revenue ${esc(usd(node.row.revenue))} · cost ${esc(usd(node.row.cost))} · net ${esc(usd(node.row.net))}</title>${grossArc}<circle class="pnlnodehalo" cx="${node.x.toFixed(2)}" cy="${node.y.toFixed(2)}" r="${(Number(node.radius)+3.2).toFixed(2)}"/><circle class="pnlnodeorbit" cx="${node.x.toFixed(2)}" cy="${node.y.toFixed(2)}" r="${(Number(node.radius)+1.7).toFixed(2)}"/><circle class="pnlnodecore" cx="${node.x.toFixed(2)}" cy="${node.y.toFixed(2)}" r="${node.radius}"/><circle class="pnlnodepip" cx="${node.x.toFixed(2)}" cy="${node.y.toFixed(2)}" r="1.15"/><text class="pnlnodelabel" x="${node.x.toFixed(2)}" y="${node.y-8.8}">${esc(node.row.centerId)} · ${esc(modeShort)}</text><text class="pnlnodevalue" x="${node.x.toFixed(2)}" y="${node.y+12.4}">${esc(usd(node.row.net))} · ${Number(node.row.cashflowCount||0)} CF</text></g>`
 }).join('')
 const scan=[38,70,102].map(y=>`<line class="pnlgridscan" x1="16" y1="${y}" x2="208" y2="${y}"/>`).join('')
 const globalBadges=(totals||[]).slice(0,2).map((row,index)=>{
  const x=index?172:52,y=112,tone=row.net<0?'loss':row.net>0?'profit':'zero'
  return `<g class="pnlglobalbadge ${tone}"><line class="pnlbadgeline" x1="${x+(index?-17:17)}" y1="${y}" x2="${cx+(index?10:-10)}" y2="${y}"/><rect x="${x-20}" y="${y-8}" width="40" height="16" rx="4"/><text class="pnlbadgelabel" x="${x}" y="${y-2.5}">${esc(row.mode.toUpperCase())} NET</text><text class="pnlbadgevalue" x="${x}" y="${y+4.2}">${esc(usd(row.net))}</text></g>`
 }).join('')
 const summary=operatingCount?`${operatingCount} OPERATING CASHFLOWS`:'0 OPERATING CASHFLOWS · STRUCTURE ONLY'
 return `<section class="pnlreactor"><div class="row"><h3>Ledger reactor constellation</h3><small>AGGREGATE LEDGER TOPOLOGY · CAPITAL EXCLUDED</small></div><div class="pnlreactorlegend"><span><i class="profitkey"></i>net positive</span><span><i class="losskey"></i>net negative</span><span><i class="zerokey"></i>zero / dormant</span><b>${esc(summary)}</b></div><div class="pnlreactorwrap"><svg class="pnlreactorsvg" viewBox="0 0 224 140" role="group" aria-label="Dense luminous aggregate profit and loss reactor"><rect class="pnlreactoraura" x="10" y="8" width="204" height="124" rx="22"/>${scan}<ellipse class="pnlreactorring outer" cx="${cx}" cy="${cy}" rx="82" ry="49"/><ellipse class="pnlreactorring inner" cx="${cx}" cy="${cy}" rx="48" ry="28"/>${ticks}${links}${globalBadges}<g class="pnlreactorcore"><circle class="pnlcorehalo" cx="${cx}" cy="${cy}" r="18"/><circle class="pnlcoreorbit" cx="${cx}" cy="${cy}" r="13.5"/><circle class="pnlcorebody" cx="${cx}" cy="${cy}" r="9"/><text x="${cx}" y="${cy-1.5}">LEDGER</text><text class="coresub" x="${cx}" y="${cy+3.8}">CENT EXACT</text></g>${nodeHtml}</svg></div><small>Node size scales with absolute operating volume; the outer ring partitions gross operating volume into exact revenue/cost shares. Zero-volume center/mode buckets remain visible as dormant structure. Select a node for exact reconciliation evidence.${omitted?` ${omitted} additional buckets omitted from this dense overview.` : ''}</small></section>`
}
function pnlReactorDetail(encoded){
 const [centerId,mode,currency]=String(encoded).split(':').map(decodeURIComponent)
 const row=(pnlBoard?.entries||[]).find(entry=>entry.centerId===centerId&&entry.mode===mode&&entry.currency===currency)
 if(!row)return
 const formulaNet=row.revenue-row.cost
 const operatingKinds=(pnlBoard?.operatingKinds||['pnl','rebate','fee']).map(esc).join(' · ')
 modal(`<h2>${esc(row.centerId)} / ${esc(row.mode.toUpperCase())} ${esc(row.currency)}</h2><small>${esc(row.centerName)} · aggregate ledger bucket · no action authority</small><div class="approvalmeta"><span class="status ${row.net<0?'blocked':'active'}">NET ${esc(usd(row.net))}</span><span>${Number(row.cashflowCount||0)} operating cashflows</span><span>capital movement ${esc(usd(row.capitalNet))} excluded</span></div><h3>EXACT RECONCILIATION</h3><p><b>${esc(usd(row.revenue))} revenue − ${esc(usd(row.cost))} cost = ${esc(usd(formulaNet))}</b>; stored net is ${esc(usd(row.net))}. ${row.reconciles?'This bucket reconciles to the cent.':'This bucket has a reconciliation error and must not be visually smoothed over.'}</p><div class="tracechain"><div class="tracechainrow"><b>INCLUDED</b><small>${operatingKinds}</small><em>positive amounts aggregate as revenue; negative amounts aggregate as cost while preserving signed net</em></div><div class="tracechainrow exactevidence"><b>EXCLUDED</b><small>deposit · withdrawal · transfer</small><em>capital movement is reported separately as ${esc(usd(row.capitalNet))} and never blended into operating P&amp;L</em></div><div class="tracechainrow"><b>ZERO TRUTH</b><small>${Number(row.cashflowCount||0)?'activity present':'no operating cashflows'}</small><em>${Number(row.cashflowCount||0)?'The visual node is illuminated because aggregate ledger rows exist.':'The visual node is dormant structure; zero is truthful ledger state, not missing telemetry.'}</em></div></div>`)
}
function trackRecordPanel(){
 const track=trackRecordData||{}
 const summary=track.attribution?.summary||{count:0,wins:0,losses:0,netPnlUsd:0,meanR:0,brokerVerifiedCount:0,unverifiedCount:0,totalInitialRiskUsd:0}
 const audit=track.attribution?.theoryAudit||summary
 const trips=[...(track.attribution?.trips||[])].sort((a,b)=>String(a.closedAt||'').localeCompare(String(b.closedAt||'')))
 const width=620,height=150,pad=15
 let cumulative=0
 const points=trips.map((trip,index)=>{
  cumulative+=Number(trip.netPnlUsd||0)
  return {trip,index,cumulative}
 })
 const maxValue=Math.max(0,...points.map(point=>point.cumulative))
 const minValue=Math.min(0,...points.map(point=>point.cumulative))
 const span=Math.max(1,maxValue-minValue)
 const x=index=>pad+(points.length<=1?0:index/(points.length-1)*(width-pad*2))
 const y=value=>height-pad-((value-minValue)/span)*(height-pad*2)
 const line=points.map((point,index)=>`${index?'L':'M'}${x(index).toFixed(1)},${y(point.cumulative).toFixed(1)}`).join(' ')
 const zeroY=y(0).toFixed(1)
 const last=points.at(-1)
 const endClass=(last?.cumulative||0)>=0?'profit':'loss'
 const dots=points.map((point,index)=>`<circle class="${point.cumulative>=0?'profit':'loss'}" cx="${x(index).toFixed(1)}" cy="${y(point.cumulative).toFixed(1)}" r="2.4"><title>${esc(point.trip.underlying||'unknown')} ${esc(point.trip.theoryId||'no theory')} · ${usd(point.trip.netPnlUsd||0)} · cumulative ${usd(point.cumulative)}</title></circle>`).join('')
 const attributionTotals=(track.attribution?.trips||[]).reduce((totals,trip)=>{
  for(const key of ['thesisUsd','timingUsd','exitUsd','haircutUsd'])totals[key]=(totals[key]||0)+Number(trip.attribution?.[key]||0)
  return totals
 },{})
 const maxAttribution=Math.max(1,...Object.values(attributionTotals).map(Math.abs))
 const tripCards=[...trips].reverse().slice(0,12).map((trip,index)=>{
  const cls=trip.netPnlUsd>=0?'profit':'loss'
  const day=trip.closedAt?new Date(trip.closedAt).toLocaleDateString([],{month:'2-digit',day:'2-digit'}):'—'
  return `<button class="tripchip ${cls} ${trip.brokerVerified?'verified':'unverified'}" data-track-trip="${esc(trip.id)}"><small>${esc(day)} · ${esc(trip.mode||'unknown')} · ${esc(trip.theoryId||'no theory')}</small><b>${esc(trip.underlying||'UNKNOWN')} ${esc((trip.strategy||'strategy').replaceAll('_',' '))}</b><span>${usd(trip.netPnlUsd||0)} · ${trip.r||0}R</span><em>${esc(trip.outcome||'unknown')} · ${trip.brokerVerified?'broker verified':'unverified reconstruction'}</em></button>`
 }).join('')
const attributionRows=[['thesisUsd','THESIS'],['timingUsd','TIMING'],['exitUsd','EXIT'],['haircutUsd','HAIRCUT']].map(([key,label])=>{
  const value=attributionTotals[key]||0,positive=value>=0,widthPct=Math.min(100,Math.abs(value)/maxAttribution*100)
  return `<div class="trackattrrow"><span>${label}</span><div><i class="${positive?'profit':'loss'}" style="width:${widthPct.toFixed(1)}%"></i></div><b class="${positive?'profit':'loss'}">${usd(value)}</b></div>`
 }).join('')
 const modeRows=(track.modes||[]).map(mode=>`<span class="trackmode ${mode.summary?.netPnlUsd>=0?'profit':'loss'}">${esc(mode.mode).toUpperCase()} ${usd(mode.summary?.netPnlUsd||0)} · ${mode.summary?.count||0} trips</span>`).join('')
 const verdictRows=(expectancyData?.verdicts||[]).slice(0,4).map(verdict=>{
  const positive=verdict.ci90R?.[0]>0,negative=verdict.ci90R?.[1]<0
  return `<div class="trackverdict ${positive?'profit':negative?'loss':'inconclusive'}"><small>${esc(verdict.strategy)} · ${verdict.tradeCount} trades</small><b>${esc(verdict.verdict).replaceAll('-',' ')}</b><span>mean ${verdict.meanR}R · 90% CI [${(verdict.ci90R||[]).join(', ')}]</span><em>${verdict.promotionRecommended?'REVIEW SCALE — NEVER AUTO-APPLY':'NO PROMOTION'}</em></div>`
 }).join('')
 const promotionCandidates=(expectancyData?.verdicts||[]).filter(verdict=>verdict.promotionRecommended)
 const scaleAction=`<div class="scaleaction"><button class="tag layer ${promotionCandidates.length?'on':''}" data-expectancy-file="1" ${promotionCandidates.length?'':'disabled'}>File scale-review recommendations</button><span>${promotionCandidates.length?`${promotionCandidates.length} positive-expectancy candidate${promotionCandidates.length===1?'':'s'} can be filed as approval-only clamp reviews`:'0 positive-expectancy candidates · nothing can be filed from current evidence'}</span><small>Creates approval-inbox requests only; never changes clamps, autonomy, sizing, or live trading.</small></div>`
 const empty=trips.length? '' : `<div class="trackempty"><b>NO CLOSED ROUND TRIPS</b><span>The track record remains empty rather than inferring performance from open marks or cash movement.</span></div>`
 return `<section class="trackrecordpanel"><div class="row"><h3>Track-record truth</h3><small>THEORY-ATTRIBUTED ROUND TRIPS · LOSSES INCLUDED · NEVER BROKER-FILL CLAIMS WITHOUT PROOF</small></div><div class="tracksummary"><div><small>NET P&amp;L</small><b class="${summary.netPnlUsd>=0?'profit':'loss'}">${usd(summary.netPnlUsd||0)}</b></div><div><small>MEAN R</small><b class="${summary.meanR>=0?'profit':'loss'}">${summary.meanR||0}R</b></div><div><small>ROUND TRIPS</small><b>${summary.count||0}</b><span>${summary.wins||0}W / ${summary.losses||0}L</span></div><div><small>THEORY AUDIT</small><b>${audit.count||0}</b><span>${usd(audit.netPnlUsd||0)}</span></div><div><small>VERIFICATION</small><b>${summary.brokerVerifiedCount||0}/${summary.count||0}</b><span>${summary.unverifiedCount||0} unverified</span></div></div><div class="trackmain"><div class="trackchartwrap"><div class="trackmodes">${modeRows}</div>${trips.length?`<svg class="trackchart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Cumulative theory-attributed round-trip net profit"><path class="trackgrid" d="M${pad},${zeroY}H${width-pad}"/><path class="trackzero" d="M${pad},${zeroY}H${width-pad}"/><path class="trackline ${endClass}" d="${line}"/>${dots}<text x="${pad}" y="${pad-1}">cumulative reconstructed net</text><text class="trackend ${endClass}" x="${width-pad}" y="${Math.max(12,y(last?.cumulative||0)-5).toFixed(1)}">${usd(last?.cumulative||0)}</text></svg>`:empty}</div><div class="trackside"><h4>Attribution split</h4>${attributionRows}<h4>Expectancy gates</h4><div class="trackverdicts">${verdictRows||'<small>No expectancy verdicts yet.</small>'}</div></div></div><div class="tripaudit"><div class="row"><h4>Round-trip forensics</h4><small>CLICK FOR THESIS / ORDER / ATTRIBUTION EVIDENCE</small></div><div class="tripgrid">${tripCards||'<div class="allocationempty"><b>NO ROUND TRIPS RECONSTRUCTED</b><span>The empty audit is truthful; zero trades are not hidden.</span></div>'}</div></div>${scaleAction}<small>${esc(track.methodology||'Round-trip methodology unavailable.')}</small></section>`
}

function businessReviewPanel(){
 const review=businessReviewData||{}
 const centers=review.centers||[]
 const allocationRows=review.allocation?.rows||[]
 const summary=review.attribution?.summary||{}
 const verdicts=review.expectancy?.verdicts||[]
 const recommendations=review.recommendations||[]
 const reconciled=centers.filter(center=>center.reconciles).length
 const operating=centers.filter(center=>center.cashflowCount>0).length
 const monthlyTrips=(review.attribution?.trips||[]).filter(trip=>String(trip.closedAt||'').startsWith(review.month||''))
 const chain=[
  ['LEDGER',`${reconciled}/${centers.length||0} reconciled`,`${operating} operating buckets`],
  ['ALLOCATION',`${allocationRows.length} outlets`,review.allocation?.formula||'no formula'],
  ['ATTRIBUTION',`${monthlyTrips.length||summary.count||0} trips`,`${usd(monthlyTrips.reduce((sum,trip)=>sum+Number(trip.netPnlUsd||0),0))} reconstructed`],
  ['EXPECTANCY',`${verdicts.length} verdicts`,`${verdicts.filter(row=>row.promotionRecommended).length} scale-review candidates`],
  ['RECALL',`${(review.citations||[]).length} citations`,(review.citations||[]).length?'sealed memory evidence':'no citations available']
 ].map((node,index)=>`<div class="reviewnode"><i>${index+1}</i><small>${node[0]}</small><b>${esc(node[1])}</b><span title="${esc(node[2])}">${esc(node[2])}</span></div>${index<4?'<em class="reviewlink"></em>':''}`).join('')
 const recRows=recommendations.length?recommendations.map(rec=>`<div class="reviewrec ${rec.action==='kill-review'?'loss':'profit'}"><small>${esc(rec.action).replaceAll('-',' ')} · ${esc(rec.centerId)}</small><b>${esc(rec.title)}</b><span>${esc(rec.reason)}</span><em>APPROVAL-GATED · AUTO-APPLY FALSE</em></div>`).join(''):`<div class="reviewempty"><b>NO KILL / SCALE THRESHOLD CROSSED</b><span>Deterministic review gates found no automatic recommendation. This is not proof of health; it only means the configured kill/scale prompts did not trigger for ${esc(review.month||'the review month')}.</span></div>`
 const citationRow=(review.citations||[]).map(id=>`<button class="reviewcite" data-review-cite="${esc(id)}" title="Open sealed memory citation">${esc(String(id).slice(0,10))}</button>`).join('')
 return `<section class="businessreviewpanel"><div class="row"><h3>Monthly business review</h3><small>${esc(review.month||'UNTRACKED')} · EVIDENCE-CITED OPERATOR REVIEW · NO AUTOMATIC SPEND, PUBLISH, TRADE, CLAMP, OR STOP AUTHORITY</small></div><div class="reviewchain">${chain}</div><div class="reviewbody"><div class="reviewrecs">${recRows}</div><div class="reviewcites"><small>SEALED CITATIONS</small><div>${citationRow||'<span>No corpus citations available for this review.</span>'}</div><p>Recommendations are review prompts only. They never spend, publish, trade, raise clamps or stop a desk without an operator approval decision.</p></div></div></section>`
}

function pnlView(){
  const entries=pnlBoard?.entries||[]
  const totals=pnlBoard?.totals||[]
  const max=Math.max(1,...entries.flatMap(row=>[row.revenue,row.cost,Math.abs(row.net)]))
  const ratio=n=>Math.min(1,Math.abs(n)/max)
  const bar=(n,kind)=>`<div class="pnlbar"><span class="${kind}" style="transform:scaleX(${ratio(n)})"></span></div>`
  const modeCell=row=>`<div class="pnlmode ${row.net<0?'loss':'profit'}"><div class="row"><h3>${esc(row.mode.toUpperCase())} <small>${esc(row.currency)}</small></h3><b>${usd(row.net)}</b></div>
   <div class="pnlmetrics"><span>REVENUE ${usd(row.revenue)}</span><span>COST ${usd(row.cost)}</span><span>NET ${usd(row.net)}</span></div>
   <div class="pnlflow"><small>REVENUE</small>${bar(row.revenue,'revenue')}<small>COST</small>${bar(row.cost,'cost')}</div>
   <small>${row.cashflowCount} operating ledger cashflows · capital flows ${usd(row.capitalNet)} · ${row.reconciles?'reconciles to the cent':'reconciliation error'}</small></div>`
  const totalCard=row=>`<section class="pnltotal ${row.net<0?'loss':'profit'}"><small>GLOBAL ${esc(row.mode.toUpperCase())} / ${esc(row.currency)}</small><h3>${usd(row.net)}</h3><div><span>REVENUE ${usd(row.revenue)}</span><span>COST ${usd(row.cost)}</span></div>${bar(row.net,row.net<0?'cost':'revenue')}</section>`
  const byCenter=Map.groupBy(entries,row=>row.centerId)
  const anatomy=(engineData?.engines||[]).map(engine=>`<section class="pnlanatomycard ${esc(engine.state)}"><small>${esc(engine.centerId)} · ${esc(engine.engine)}</small><b>${esc(engine.name)}</b><div class="pnlflowline"><span>REVENUE</span><i></i><span>FEES</span><i></i><span>NET</span></div><em>gate ${Math.round((engine.progress||0)*100)}% · ${esc(engine.metric)}</em></section>`).join('')
  const hasOperatingCashflows=entries.some(row=>Number(row.cashflowCount||0)>0||Number(row.revenue||0)!==0||Number(row.cost||0)!==0||Number(row.net||0)!==0)
  const zeroState=hasOperatingCashflows? '' : `<section class="pnlzero"><div><h3>Ledger reactor at zero</h3><p>No operating cashflows exist yet; the zero totals are truthful ledger state, not placeholder performance. The first signed cashflow will split into revenue, cost, fees/rebates and net by center and mode.</p></div><div class="pnlanatomygrid">${anatomy}</div></section>`
  return `<article class="stack pnlview"><div class="row"><h2>Center P&amp;L</h2><small>REVENUE - COST = NET &middot; CENT-EXACT LEDGER RECONCILIATION</small></div>
   ${trackRecordPanel()}
   <div class="pnlhero">${totals.map(totalCard).join('')}</div>
   ${zeroState}
   ${businessReviewPanel()}
   <div class="pnlmain"><div class="pnlgrid">${[...byCenter].map(([center,rows])=>`<section class="pnlcenter"><div class="row"><h2>${esc(center)}</h2><small>${esc(rows[0]?.centerName||'')}</small></div><div class="pnlmodes">${rows.map(modeCell).join('')}</div></section>`).join('')}</div>${pnlReactor(entries,totals)}</div>
   <small>Operating revenue/cost uses signed ledger cashflows of kind pnl, rebate and fee. Deposits, withdrawals and transfers are capital movement, not operating P&amp;L.</small></article>`
}
let atlasSourceQuery='',atlasSourceCache={query:null,html:'',at:0},atlasSourceRequest=0,atlasSourceRows=new Map()
async function loadSources(query='',force=false){
 const el=$('#sources')
 if(!el)return
 const request=++atlasSourceRequest
 const fresh=!force&&atlasSourceCache.query===query&&Date.now()-atlasSourceCache.at<30000
 if(fresh){el.innerHTML=atlasSourceCache.html;return}
 if(atlasSourceCache.query===query&&atlasSourceCache.html)el.innerHTML=atlasSourceCache.html
 else el.innerHTML='<small>Scanning the indexed source constellation…</small>'
 try{
  const data=await api('wwv-sources?limit=60'+(query?`&q=${encodeURIComponent(query)}`:''))
  if(data.configured===false){
   if(request!==atlasSourceRequest)return
   el.innerHTML=`<small class="negative">Source catalog unavailable: ${esc(data.catalogError||'catalog service unconfigured')}</small>`
   atlasSourceCache={query,html:el.innerHTML,at:Date.now()}
   return
  }
  const active=new Set(data.activeIds||[])
  const profiles=(data.profileCounts||[]).map(item=>`${esc(item.profile)} ${Number(item.count||0)}`).join(' · ')
  const advisorCandidates=data.activationAdvisor?.candidates||[]
  atlasSourceRows=new Map()
  for(const candidate of advisorCandidates)if(!active.has(candidate.id))atlasSourceRows.set(candidate.id,{...candidate,active:false,entityCount:null})
  for(const source of data.sources||[]){
   const entityCount=state.desk?.entityStats?.layers?.[source.id]
   atlasSourceRows.set(source.id,{...atlasSourceRows.get(source.id),...source,active:active.has(source.id),entityCount:Number.isFinite(entityCount)?entityCount:null})
  }
  const advisor=advisorCandidates.length?`<details class="advisorbox" open><summary>Activation scout <b>${Number(data.activationAdvisor.evaluatedInactive||0).toLocaleString()}</b> inactive candidates evaluated · metadata heuristic · inspect-first</summary>${advisorCandidates.map(candidate=>`<div class="advisorrow" title="${esc(candidate.cautions.join(' · '))}"><b>${candidate.score}</b><div><span>${esc(candidate.name)}</span><small>${esc(candidate.id)} · ${esc(candidate.category)} · ${candidate.activeInCategory}/${candidate.categoryTotal.toLocaleString()} active in category · ${esc(candidate.reasons.slice(0,2).join(' · '))}</small></div><button class="tag" data-source-inspect="${esc(candidate.id)}">inspect</button></div>`).join('')}</details>`:''
  const rows=(data.sources||[]).map(source=>{
   const row=atlasSourceRows.get(source.id)||source
   const health=source.health
   const healthState=!row.active?'':health?.lastError?'ERROR':health?.stale?'STALE':health?'FLOWING':'NO SIGNAL'
   const healthDetail=health?`${healthState}${health.failureCount?` · ${health.failureCount} failures`:''}${health.lastRun?` · last ${new Date(health.lastRun).toLocaleTimeString()}`:''}`:''
   const entityDetail=row.active?` · ${row.entityCount===null?'entities —':`${row.entityCount.toLocaleString()} entities`}`:''
   return `<div class="line row sourceow"><div><b>${esc(source.name)}</b><br><small>${esc(source.id)} · ${esc(source.category)} · ${esc(source.format)} · ${esc(source.profile)}${healthDetail?` · ${esc(healthDetail)}`:''}${entityDetail}</small></div>${row.active?`<span class="tag">ACTIVE</span><span class="tag sourcehealth ${healthState.toLowerCase().replace(' ','-')}">${esc(healthState)}</span>`:''}<button class="tag" data-source-inspect="${esc(source.id)}">inspect</button></div>`
  }).join('')||'<small>No indexed sources matched.</small>'
  const categories=(data.categoryCounts||[]).slice(0,12)
  const maxCategory=Math.max(1,...categories.map(row=>row.total))
  const coverage=categories.length?`<div class="sourcecoverage">${categories.map(row=>`<div class="coveragerow" title="${esc(row.category)}: ${row.active} active of ${row.total.toLocaleString()} indexed"><span>${esc(row.category)}</span><div><i style="transform:scaleX(${Math.max(.01,row.total/maxCategory)})"></i><em style="transform:scaleX(${Math.min(1,row.active/Math.max(1,row.total))})"></em></div><b>${row.active}/${row.total.toLocaleString()}</b></div>`).join('')}</div>`:''
  if(request!==atlasSourceRequest)return
  const healthCounts=data.healthCounts?` · health ${data.healthCounts.flowing||0} flowing/${data.healthCounts.stale||0} stale/${data.healthCounts.error||0} error/${data.healthCounts.unknown||0} unknown`:''
  el.innerHTML=`<small>${Number(data.totalDiscovered||0).toLocaleString()} indexed sources · ${Number(data.activeCount||0)} active${healthCounts} · ${Number(data.totalMatches||0).toLocaleString()} matches${query?` for “${esc(query)}”`:''}<br>${profiles}${data.healthError?` · health unavailable: ${esc(data.healthError)}`:''}</small>${coverage}${advisor}`+rows
  atlasSourceCache={query,html:el.innerHTML,at:Date.now()}
 }catch(error){
  if(request!==atlasSourceRequest)return
  el.innerHTML=`<small class="negative">Source catalog unavailable: ${esc(error.message)}</small>`
 }
}
const layers={world:true,mind:true,routes:true}
function atlasAlertType(sourceRef){
 const ref=String(sourceRef||'')
 for(const type of ['sec-late-filing','grid-power','macro-surprise','hormuz-transit'])if(ref.includes(`atlas:product:${type}:`))return type
 if(ref.startsWith('wwv:correlation:'))return 'correlation'
 if(ref.startsWith('wwv:world:'))return 'world-event'
 return 'other'
}
function alertSkipDiagnostics(report){
 const totals={}
 for(const lane of Object.values(report.ingest?.ingest?.skipped||{})){
  for(const [detector,reasons] of Object.entries(lane?.byDetector||{})){
   totals[detector]??={}
   for(const [reason,count] of Object.entries(reasons||{}))totals[detector][reason]=(totals[detector][reason]||0)+count
  }
 }
 const rows=Object.entries(totals).map(([detector,reasons])=>{
  const total=Object.values(reasons).reduce((sum,count)=>sum+count,0)
  const detail=Object.entries(reasons).sort((a,b)=>b[1]-a[1]).map(([reason,count])=>`${reason} ${count}`).join(' · ')
  return `<small>${esc(detector)}<b>${total}</b><span>${esc(detail)}</span></small>`
 }).join('')
 return rows?`<div class="metrics alertskips" aria-label="Alert skip diagnostics">${rows}</div>`:''
}
function alertConsole(){
 const report=atlasAlertData
 if(!report)return ''
 const precision=(report.precision||[]).map(row=>`<small>${esc(row.type)}<b>${row.precision===null?'—':Math.round(row.precision*100)+'%'}</b><span>${row.labeled||0} labeled (${Math.round((row.coverage||0)*100)}%) · ${row.decided||0} decided · ${Math.min(14,Math.floor(row.labelSpanDays||0))}/14d · ${esc(String(row.evidenceState||'unknown').replaceAll('-',' '))}</span></small>`).join('')
 const skips=alertSkipDiagnostics(report)
 const queueItems=(report.labelQueue||[]).map(item=>({id:item.alertId,...item.evidencePacket,queueRank:item.queueRank,priorityReason:item.priorityReason}))
 const displayAlerts=queueItems.length?queueItems:(report.alerts||[]).slice(0,24)
 const queueSummary=report.labelQueueSummary||{}
 const queueText=queueSummary.unresolved?`${queueSummary.returned||queueItems.length}/${queueSummary.unresolved} unresolved shown · ${queueSummary.unlabeled||0} unlabeled · ${queueSummary.unclear||0} unclear`:'label queue clear · recent alerts'
 const audit=report.labelAudit||{}
 const auditRows=(audit.byType||[]).filter(row=>row.contradictoryAlerts||row.everUnclearAlerts||row.latestUnclearAlerts).map(row=>`<small>${esc(row.type)}<b>${row.contradictoryAlerts||0}</b><span>${row.contradictoryAlerts||0} contradictory · ${row.unresolvedContradictoryAlerts||0} unresolved · ${row.latestUnclearAlerts||0} unclear now · ${row.everUnclearAlerts||0} ever unclear · ${row.labelRows||0} labels on ${row.labeledAlerts||0}/${row.alerts||0} alerts</span></small>`).join('')
 const contradictionExamples=(audit.contradictions||[]).slice(0,6)
 const contradictionRows=contradictionExamples.map(item=>{
  const packet=item.evidencePacket||{}
  const summary=String(packet.message||'')
  const shortened=summary.length>140?`${summary.slice(0,140)}…`:summary
  const refs=(packet.entityRefs||[]).slice(0,3).join(' · ')
  const evidence=packet.sourceRef?`<small class="evidencepacket">evidence packet ${esc(packet.sourceRef)}${refs?` · refs ${esc(refs)}`:''}</small>`:''
  const label=report.labelStates?.[item.alertId]
  const sequence=(item.labelSequence||[]).map(row=>{
   const labelText={true_positive:'correct',false_positive:'false',unclear:'unclear'}[row.label]||row.label
   const at=row.at?`${row.at.slice(0,16).replace('T',' ')}Z`:'time —'
   return `${labelText} ${at}`
  })
  const sequenceLine=sequence.length?`<small class="labelsequence">history ${esc(sequence.join(' → '))}${item.labelRows>sequence.length?` · last ${sequence.length} of ${item.labelRows}`:''}</small>`:''
  const button=(value,text)=>`<button class="labelbtn ${label===value?'active':''}" data-alert-id="${esc(item.alertId)}" data-alert-label="${value}" data-focus-key="audit-label-${esc(item.alertId)}-${value}" aria-label="${esc(`resolve contradictory ${item.type} alert as ${text}`)}">${text}</button>`
  return `<div class="alertrow contradictionrow ${esc(packet.severity||'info')}" data-alert-row="${esc(item.alertId)}"><div><b>${esc(item.type)}</b><span class="tag ${item.needsResolution?'needsresolution':''}">${item.needsResolution?'needs resolution':'latest decided'}</span><small>${time(packet.at)} · latest ${esc(item.latestLabel||'—')} · ${item.truePositive||0} true/${item.falsePositive||0} false/${item.unclear||0} unclear · ${item.transitions||0} transitions</small><p>${esc(shortened)}</p>${evidence}${sequenceLine}</div><div class="labeltools">${button('true_positive','correct')}${button('false_positive','false')}${button('unclear','unclear')}</div></div>`
 }).join('')
 const unresolvedContradictions=audit.unresolvedContradictionCount||0
 const resolutionText=unresolvedContradictions?` · ${unresolvedContradictions} need${unresolvedContradictions===1?'s':''} resolution`:''
 const contradictionText=audit.contradictionCount?` · ${contradictionExamples.length}/${audit.contradictionCount} contradictions shown${resolutionText}`:''
 const auditPanel=`<div class="row"><h3>Label audit</h3><small>CONTRADICTIONS AND UNCLEAR HISTORY · MANUAL REVIEW ONLY${contradictionText}</small></div><div class="metrics alertprecision labelaudit">${auditRows||'<small>No contradictory or unclear label history.</small>'}</div>${contradictionRows?`<div class="alertrows auditrows">${contradictionRows}</div>`:''}`
 const delivery=report.delivery||{}
 const deliveryState=delivery.configured?`${delivery.delivered||0} delivered · ${delivery.pending||0} pending · ${delivery.failed||0} failed`:'webhook not configured'
 const distributionStrip=`<div class="alertdistribution"><div><small>PC2 DISTRIBUTION LOOP</small><b>${esc(deliveryState)}</b><span>publish approval → non-expired operator approval → signed webhook delivery · no raw source redistribution</span></div><button class="tag layer ${delivery.configured?'on':''}" data-alert-deliver="1" ${delivery.configured?'':'disabled'}>Deliver approved alerts</button></div>`
 const rows=displayAlerts.map(alert=>{
  const label=report.labelStates?.[alert.id]
  const type=atlasAlertType(alert.sourceRef)
  const allRefs=alert.entityRefs||[]
  const refs=allRefs.slice(0,5).join(' · ')
  const refSuffix=allRefs.length>5?` · +${allRefs.length-5} more`:''
  const evidence=alert.sourceRef?`<small class="evidencepacket">evidence packet ${esc(alert.sourceRef)}${refs?` · refs ${esc(refs+refSuffix)}`:''}</small>`:''
  const priority=alert.priorityReason?`<small class="queuepriority">queue #${alert.queueRank} · ${esc(alert.priorityReason)}</small>`:''
  const button=(value,text)=>`<button class="labelbtn ${label===value?'active':''}" data-alert-id="${esc(alert.id)}" data-alert-label="${value}" data-focus-key="alert-label-${esc(alert.id)}-${value}" aria-label="${esc(`mark ${type} alert as ${text}`)}">${text}</button>`
  const publishButton=`<button class="labelbtn publishbtn" data-alert-publish="${esc(alert.id)}" ${label==='true_positive'?'':'disabled'} title="${label==='true_positive'?'File an approval-only publish review for this correct alert':'Label this alert correct before filing publish review'}">publish review</button>`
  return `<div class="alertrow ${esc(alert.severity)}" data-alert-row="${esc(alert.id)}"><div><b>${alert.queueRank?`#${alert.queueRank} `:''}${esc(type)}</b><span class="tag">${esc(alert.severity)}</span><small>${time(alert.at)} · ${esc(alert.centerId)} · ${esc(alert.mode)}</small><p>${esc(alert.message)}</p>${evidence}${priority}</div><div class="labeltools">${button('true_positive','correct')}${button('false_positive','false')}${button('unclear','unclear')}${publishButton}</div></div>`
 }).join('')
 return `<article class="stack alertconsole"><div class="row"><h2>Atlas alert console</h2><small>${report.count||0} RECENT DERIVED ALERTS · ${report.labelAcceptance?.acceptedTypes||0}/${report.labelAcceptance?.evaluatedTypes||0} TYPES AT M6.3 EVIDENCE · ${esc(queueText)} · KEYS J/K MOVE · C/F/U LABEL</small></div>
 <div class="metrics alertprecision">${precision||'<small>No alert types yet.</small>'}</div>${distributionStrip}${skips}<div class="alertrows">${rows||'<small>No derived alerts yet.</small>'}</div>${auditPanel}</article>`
}
function atlasView(){
  const d=state.desk
  return `<article class="stack"><div class="row"><h2>Catalyst atlas</h2><div class="tools">
    ${Object.keys(layers).map(l=>`<button class="tag layer${layers[l]?' on':''}" data-layer="${l}">${l}</button>`).join('')}
    <span class="tag">ARCHIVE / ${esc(d.date?.slice(0,10)||'Unavailable')}</span></div></div>
    <canvas id="unified" aria-label="Unified view: geo events, memory constellation and market core"></canvas>
    <div class="key" id="themes"></div>
    <small id="probe">${d.events.length} located events &middot; ${d.unmatched} unmatched headlines &middot; ${esc(d.issues[0]||'')}</small>
    ${d.entityStats?`<div class="metrics atlasmetrics"><small>Stored entities<b>${Number(d.entityStats.storedEntities||0).toLocaleString()}</b></small><small>Signed sample<b>${Number(d.entityStats.signedSampleEntities||0).toLocaleString()}</b></small><small>Rendered<b>${Number(d.events.length||0).toLocaleString()}</b></small><small>Layers<b>${Number(d.entityStats.layerCount||0).toLocaleString()}</b></small><small>Sample<b>${d.entityStats.truncated?'bounded':'complete'}</b></small></div>`:''}</article>
  <div class="grid"><article><h2>Quotes <small class="gold">${esc(d.date?.slice(0,10)||'')}</small></h2><div class="scroll">${d.quotes.map(q=>`<div class="line row">${q.ticker} <b>${q.price}</b> <small class="${q.change<0?'negative':'mint'}">${q.change>0?'+':''}${q.change}%</small></div>`).join('')||'No archived quotes.'}</div>
    <h2>Desk theories</h2><div class="scroll">${d.theories.map(t=>`<div class="line row" title="${esc(t.title)}">${t.id} <b>${esc(t.underlying||'')}</b> ${esc(t.structure||'')} <small class="${t.verdict==='APPROVED'?'mint':t.verdict==='REJECTED'?'negative':'gold'}">${t.verdict}</small></div>`).join('')||'No theories archived.'}</div></article>
    <article><h2>Source constellation</h2><form id="sourcefilter" class="tools"><input id="sourceq" data-focus-key="sourceq" placeholder="Search 30k+ indexed world sources" value="${esc(atlasSourceQuery)}"><button>Filter</button></form><div class="scroll sourcebrowser" data-preserve-scroll="sources" id="sources"><small>Source catalog loading…</small></div><h2>Located events</h2><div class="scroll">${d.events.slice(0,200).map((e,index)=>`<button type="button" class="line atlasentity" data-atlas-entity="${index}">${e.ticker?`<b>${esc(e.ticker)}</b>`:''} ${esc(e.title)}<br><small>${esc(e.city)} &middot; ${esc(e.theme)} &middot; ${esc(e.source)} &middot; sev ${e.severity??'—'}</small></button>`).join('')||'No located events.'}${d.events.length>200?`<small>Showing first 200 of ${d.events.length}; use the map probe/click for dense entities.</small>`:''}</div></article></div>${alertConsole()}`
}
async function openAtlasEntity(entity){
 try{
  const evidence=await api('atlas-entity/evidence',{entity:{
   title:entity.title,source:entity.source,city:entity.city,theme:entity.theme,ticker:entity.ticker,severity:entity.severity,observedAt:entity.date||entity.at||entity.observedAt,lat:entity.coords?.[1]??entity.lat,lon:entity.coords?.[0]??entity.lon
  }})
  const query=[entity.ticker,entity.theme,entity.city,entity.title,entity.source].filter(Boolean).join(' ')
  const result=await api('corpus-recall',{query,budgetTokens:1000})
  const exact=`<div class="tracechainrow exactevidence"><b>[entry:${esc(evidence.entry.id.slice(0,16))}…]</b><small>${evidence.existing?'existing exact entity evidence':'new exact entity evidence'} · sealed corpus</small><em>${esc(evidence.entry.body)}</em></div>`
  const excerpts=result.excerpts.filter(item=>item.id!==evidence.entry.id).map(item=>`<div class="tracechainrow"><b>[entry:${esc(item.id.slice(0,16))}…]</b><small>score ${item.score} · ${item.tokens} tokens</small><em>${esc(item.text)}</em></div>`).join('')
  modal(`<h2>${esc(entity.title)}</h2><small>${esc(entity.city||'unknown location')} · ${esc(entity.theme||'uncategorized')} · ${esc(entity.ticker||'no ticker')} · ${esc(entity.source||'unknown source')}</small>
   <p>Exact entity evidence is sealed on operator inspection, then ranked corpus context follows. Scores are lexical recall rankings, not causal proof.</p>
   <div class="tracechain">${exact}${excerpts}</div>`)
 }catch(err){error(err)}
}

function diverseTopEntities(events,limit=18){
 const sorted=[...events].sort((a,b)=>(b.severity||0)-(a.severity||0))
 const picked=[],titles=new Set(),sources=new Set()
 const titleKey=entity=>String(entity.title||'untitled').toLowerCase().replace(/\W+/g,' ').trim().slice(0,96)
 const add=entity=>{
  if(picked.length>=limit)return false
  const key=titleKey(entity)
  if(titles.has(key))return false
  titles.add(key)
  picked.push(entity)
  return true
 }
 for(const entity of sorted){
  const source=String(entity.source||'unknown')
  if(sources.has(source))continue
  if(add(entity))sources.add(source)
 }
 for(const entity of sorted)add(entity)
 return picked
}

function earthView(){
 const d=state.desk||{events:[],entityStats:{}}
 const visibleEvents=filteredEarthEvents(d.events)
 const top=diverseTopEntities(visibleEvents,18)
 const counts={all:(d.events||[]).length}
 for(const entity of d.events||[])counts[earthLayerKey(entity)]=(counts[earthLayerKey(entity)]||0)+1
 const legend=earthLayerSpec.filter(([key])=>key==='all'||counts[key]).map(([key,label,color])=>`<button type="button" class="${earthLayer===key?'on':''}" data-earth-layer="${key}" aria-pressed="${earthLayer===key}" title="Filter the living-earth globe and evidence list to ${esc(label.toLowerCase())} entities"><i style="background:${color};box-shadow:0 0 8px ${color}"></i>${label}<em>${Number(counts[key]||0).toLocaleString()}</em></button>`).join('')
 const rows=top.map((entity)=>{
  const location=entity.city&&entity.city!==entity.title?entity.city:null
  const fullSource=entity.source||'unknown'
  const sourceLabel=String(fullSource).replace(/^earth\./,'')
  const detail=[location,entity.theme||'uncategorized',sourceLabel,`sev ${entity.severity??'—'}`].filter(Boolean).join(' · ')
  return `<button class="earthentity" data-atlas-entity="${d.events.indexOf(entity)}" title="${esc(String(fullSource))}"><b>${esc(entity.title)}</b><small>${esc(detail)}</small><em>${esc(earthObservedText(entity))}</em></button>`
 }).join('')
 return `<article class="earthview"><div class="row"><h2>Living earth</h2><small>ORTHOGRAPHIC geo-entity substrate · drag to rotate · click a point for sealed evidence</small></div>
 <div class="earthgrid"><section class="earthpanel"><canvas id="earthglobe" aria-label="Interactive living earth entity globe"></canvas><div class="earthhud" id="earthhud" aria-hidden="true"></div><div class="earthlegend">${legend}</div><small id="earthprobe">Drag the planet. Hover or tap a luminous entity for its evidence trail.</small></section>
 <aside class="earthside"><div class="metrics earthmetrics"><small title="Entities persisted in the living-earth substrate">Stored<b>${Number(d.entityStats?.storedEntities||0).toLocaleString()}</b></small><small title="Signed source-provenanced entities currently rendered by the selected living-earth lens">Rendered<b>${Number(visibleEvents.length||0).toLocaleString()}</b></small><small title="Distinct source layers contributing to this sample">Layers<b>${Number(d.entityStats?.layerCount||0).toLocaleString()}</b></small><small title="Bounded means the visible sample is intentionally capped; stored truth is larger">Sample<b>${d.entityStats?.truncated?'bounded':'complete'}</b></small></div><h3>Highest-severity entities</h3><div class="earthlist" data-preserve-scroll="earth-list">${rows||'<small>No geo entities yet.</small>'}</div></aside></div></article>`
}
function paintEarth2d(canvas){
 const d=state.desk||{events:[]}
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const {ctx:c,w,h}=surface(canvas,{maxDpr:d.events.length>2000?1:Infinity})
 const cx=w*.5,cy=h*.52,R=Math.min(w,h)*(h<500?.42:.49)
 const palette=['#87efc0','#81bdf7','#f7ba7c','#df8c88','#ece5ad','#bba1ff','#56c9ff','#ff8ab7']
 const themes={}
 for(const e of d.events)if(!(e.theme in themes))themes[e.theme]=palette[Object.keys(themes).length%palette.length]
 const entities=filteredEarthEvents(d.events||[]).map((entity,index)=>{
  const lon=Number(entity.coords?.[0])*Math.PI/180,lat=Number(entity.coords?.[1])*Math.PI/180
  const sourceColor=entity.source==='earth.noaa-aurora-ovation'?'#bba1ff':entity.source==='earth.ourairports-airports'?'#8fe7ff':String(entity.source||'').includes('adsb')?'#70eeb6':entity.source==='earth.noaa-ndbc-buoys'?'#ffd166':entity.source==='earth.naturalearth-ports'?'#f7ba7c':entity.source==='earthquakes'?'#ff9b62':null
  return {entity,index,lon,lat,color:sourceColor||themes[entity.theme]||'#81bdf7'}
 }).filter(row=>Number.isFinite(row.lon)&&Number.isFinite(row.lat))
 let rotation=0,ambientRotation=0,userRotation=0,tilt=-.36,drag=null,moved=0,rendered=[],hitGrid=new Map(),hitGridRotation=null,hitGridTilt=null,hover=null,dead=false,sceneKey='',paintFrame=0,ambientPaused=false
 const sceneCanvas=document.createElement('canvas')
 sceneCanvas.width=canvas.width;sceneCanvas.height=canvas.height
 const scene=sceneCanvas.getContext('2d')
 scene.scale(canvas.width/w,canvas.height/h)
 for(const row of entities){
  const cosLat=Math.cos(row.lat)
  row.baseX=cosLat*Math.sin(row.lon)
  row.baseY=Math.sin(row.lat)
  row.baseZ=cosLat*Math.cos(row.lon)
 }
 const lineCoordinates=buildGlobeLineCoordinates({borders})
 function appendMaskRing(context,ring,width,height){
  if(!ring?.length)return
  let previous=ring[0][0]
  ring.forEach(([rawLon,lat],index)=>{
   let lon=rawLon
   if(index){
    while(lon-previous>180)lon-=360
    while(lon-previous<-180)lon+=360
   }
   previous=lon
   const x=(lon+180)/360*width
   const y=(90-lat)/180*height
   if(index)context.lineTo(x,y)
   else context.moveTo(x,y)
  })
  context.closePath()
 }
 function buildMask(){
  const width=1024,height=512,maskCanvas=document.createElement('canvas')
  maskCanvas.width=width;maskCanvas.height=height
  const maskContext=maskCanvas.getContext('2d',{willReadFrequently:true})
  maskContext.fillStyle='#000';maskContext.fillRect(0,0,width,height)
  maskContext.fillStyle='#fff'
  for(const feature of borders||[]){
   const geometry=feature?.geometry||{}
   const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.type==='MultiPolygon'?geometry.coordinates:[]
   for(const polygon of polygons)for(const shift of [-width,0,width]){
    maskContext.save()
    maskContext.translate(shift,0)
    maskContext.beginPath()
    for(const ring of polygon||[])appendMaskRing(maskContext,ring,width,height)
    maskContext.fill('evenodd')
    maskContext.restore()
   }
  }
  return {width,height,pixels:maskContext.getImageData(0,0,width,height).data}
 }
 const landMask=buildMask()
 function createTerrainRenderer(size){
  const canvas=document.createElement('canvas')
  canvas.width=size;canvas.height=size
  const context=canvas.getContext('2d')
  return {size,canvas,context,image:context.createImageData(size,size),cacheKey:'',cache:null}
 }
 const terrainLow=createTerrainRenderer(144),terrainHigh=createTerrainRenderer(256)
 function terrainBase(renderer,tiltAngle){
  const key=String(Math.round(tiltAngle*200))
  if(key===renderer.cacheKey&&renderer.cache)return renderer.cache
  const size=renderer.size,data=new Float32Array(size*size*5)
  const cosTilt=Math.cos(tiltAngle),sinTilt=Math.sin(tiltAngle)
  for(let py=0;py<size;py++)for(let px=0;px<size;px++){
   const nx=((px+.5)/size-.5)*2,ny=(0.5-(py+.5)/size)*2,d2=nx*nx+ny*ny,index=(py*size+px)*5
   if(d2>1){data[index+4]=-1;continue}
   const shade=Math.sqrt(Math.max(0,1-d2))
   const tiltedY=ny*cosTilt+shade*sinTilt
   const tiltedZ=-ny*sinTilt+shade*cosTilt
   const lat=Math.asin(Math.max(-1,Math.min(1,tiltedY)))
   const orientedLon=Math.atan2(nx,tiltedZ)
   data[index]=(orientedLon+Math.PI)/(Math.PI*2)
   data[index+1]=0.5-lat/Math.PI
   data[index+2]=nx
   data[index+3]=ny
   data[index+4]=shade
  }
  renderer.cacheKey=key;renderer.cache=data
  return data
 }
 function paintTerrain(x,rot,tiltAngle){
  const renderer=drag?terrainLow:terrainHigh,size=renderer.size
  const base=terrainBase(renderer,tiltAngle),image=renderer.image,pixels=image.data
  for(let index=0,out=0;index<base.length;index+=5,out+=4){
   const shade=base[index+4]
   if(shade<0){pixels[out+3]=0;continue}
   let u=base[index]-rot/(Math.PI*2)
   u-=Math.floor(u)
   const v=Math.max(0,Math.min(0.999999,base[index+1]))
   const mx=Math.min(landMask.width-1,Math.floor(u*landMask.width)),my=Math.min(landMask.height-1,Math.floor(v*landMask.height))
   const land=landMask.pixels[(my*landMask.width+mx)*4]>90
   const nx=base[index+2],ny=base[index+3]
   const lit=0.48+0.52*Math.max(0,nx*-0.4435138+ny*0.6652707+shade*0.6005916)
   const shadeMix=0.58+0.42*shade
   let r,g,b
   if(land){
    const terrainMix=0.68+0.32*shade
    r=(6+(47-6)*lit)*terrainMix
    g=(37+(110-37)*lit)*terrainMix
    b=(31+(78-31)*lit)*terrainMix
   }else{
    r=(2.5+(14-2.5)*lit)*shadeMix
    g=(19+(62-19)*lit)*shadeMix
    b=(32+(86-32)*lit)*shadeMix
   }
   const limb=Math.max(0,Math.min(1,(Math.hypot(nx,ny)-0.965)/0.035))
   pixels[out]=Math.min(255,r+76*limb)
   pixels[out+1]=Math.min(255,g+209*limb)
   pixels[out+2]=Math.min(255,b+255*limb)
   pixels[out+3]=255
  }
  renderer.context.putImageData(image,0,0)
  x.drawImage(renderer.canvas,cx-R,cy-R,R*2,R*2)
 }
 function projectBase(ax,ay,az,cosRot,sinRot,cosTilt,sinTilt){
  const x0=ax*cosRot+az*sinRot
  const z0=az*cosRot-ax*sinRot
  const y=ay*cosTilt-z0*sinTilt
  const z=ay*sinTilt+z0*cosTilt
  return {x:cx+x0*R,y:cy-y*R,z}
 }
 function strokePackedLines(x,key,color,width,cosRot,sinRot,cosTilt,sinTilt){
  const rows=lineCoordinates[key]
  x.strokeStyle=color;x.lineWidth=width;x.lineCap='round';x.lineJoin='round'
  x.beginPath()
  for(let index=0;index<rows.length;index+=12){
   const a=projectBase(rows[index],rows[index+1],rows[index+2],cosRot,sinRot,cosTilt,sinTilt)
   const b=projectBase(rows[index+3],rows[index+4],rows[index+5],cosRot,sinRot,cosTilt,sinTilt)
   if(a.z<=0||b.z<=0)continue
   x.moveTo(a.x,a.y);x.lineTo(b.x,b.y)
  }
  x.stroke()
 }
 function hitTestEvent(e){
  const rect=canvas.getBoundingClientRect()
  if(!rect.width||!rect.height)return null
  const x=(e.clientX-rect.left)*(w/rect.width),y=(e.clientY-rect.top)*(h/rect.height)
  let best=null,bestD=15
  if(hitGridRotation!==rotation||hitGridTilt!==tilt)return null
  const gx=Math.floor(x/15),gy=Math.floor(y/15)
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
   for(const row of hitGrid.get(`${gx+dx}:${gy+dy}`)||[]){
    const distance=Math.hypot(row.x-x,row.y-y)
    if(distance<bestD){best=row;bestD=distance}
   }
  }
  return best
 }
 function setHover(next){
  if(next===hover)return
  hover=next
  canvas.style.cursor=drag?'grabbing':hover?'pointer':'grab'
  const probe=$('#earthprobe')
  if(probe)probe.textContent=hover?`${hover.entity.title} — ${hover.entity.city} / ${hover.entity.source} · click for corpus evidence`:`${entities.length.toLocaleString()} signed geo entities · drag the planet`
  window.__updateEarthInspector(canvas,hover)
  requestPaint()
 }
 canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,userRotation,tilt};moved=0;setHover(hitTestEvent(e));canvas.setPointerCapture?.(e.pointerId);canvas.style.cursor='grabbing'})
 canvas.addEventListener('pointermove',e=>{
  if(drag){
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y
   moved=Math.max(moved,Math.hypot(dx,dy))
   userRotation=drag.userRotation+dx*.008
   rotation=ambientRotation+userRotation
   tilt=Math.max(-1.2,Math.min(1.2,drag.tilt+dy*.006))
   setHover(null)
   requestPaint()
  }else setHover(hitTestEvent(e))
 })
 canvas.addEventListener('pointerup',e=>{drag=null;setHover(hitTestEvent(e));requestPaint()})
 canvas.addEventListener('pointerleave',()=>setHover(null))
 canvas.onclick=e=>{const hit=hitTestEvent(e);setHover(hit);if(moved<=5&&hit)openAtlasEntity(hit.entity)}
 function projector(rot,tiltAngle){
  const cosRot=Math.cos(rot),sinRot=Math.sin(rot),cosTilt=Math.cos(tiltAngle),sinTilt=Math.sin(tiltAngle)
  return row=>{
   const x0=row.baseX*cosRot+row.baseZ*sinRot
   const z0=row.baseZ*cosRot-row.baseX*sinRot
   const y=row.baseY*cosTilt-z0*sinTilt
   const z=row.baseY*sinTilt+z0*cosTilt
   return {x:cx+x0*R,y:cy-y*R,z,row}
  }
 }
 function paintScene(rot,tiltAngle){
  const x=scene
  x.clearRect(0,0,w,h)
  x.fillStyle='#02070d';x.fillRect(0,0,w,h)
  const atmosphere=x.createRadialGradient(cx,cy,R*.75,cx,cy,R*1.18)
  atmosphere.addColorStop(0,'#123a4d00');atmosphere.addColorStop(.68,'#2bc7ff18');atmosphere.addColorStop(1,'#2bc7ff00')
  x.fillStyle=atmosphere;x.beginPath();x.arc(cx,cy,R*1.18,0,Math.PI*2);x.fill()
  const ocean=x.createRadialGradient(cx-R*.35,cy-R*.42,R*.08,cx,cy,R)
  ocean.addColorStop(0,'#16465e');ocean.addColorStop(.48,'#071d2d');ocean.addColorStop(1,'#020911')
  x.fillStyle=ocean;x.beginPath();x.arc(cx,cy,R,0,Math.PI*2);x.fill()
  paintTerrain(x,rot,tiltAngle)
  const cosRot=Math.cos(rot),sinRot=Math.sin(rot),cosTilt=Math.cos(tiltAngle),sinTilt=Math.sin(tiltAngle)
  strokePackedLines(x,'coast','rgba(125,215,238,.13)',2.1,cosRot,sinRot,cosTilt,sinTilt)
  strokePackedLines(x,'coast','rgba(150,235,248,.48)',.65,cosRot,sinRot,cosTilt,sinTilt)
  strokePackedLines(x,'grid','#56c9ff24',.55,cosRot,sinRot,cosTilt,sinTilt)
  const projectEntity=projector(rot,tiltAngle)
  const projected=entities.map(row=>({...projectEntity(row),...row}))
  const visible=[]
  const occupied=new Set()
  for(const row of projected){
   if(row.z<=0)continue
   const key=`${Math.floor(row.x/2)}:${Math.floor(row.y/2)}`
   if(entities.length>1500&&occupied.has(key))continue
   occupied.add(key)
   visible.push(row)
  }
  rendered=visible
  hitGrid=new Map()
  for(const row of visible){
   const key=`${Math.floor(row.x/15)}:${Math.floor(row.y/15)}`
   if(!hitGrid.has(key))hitGrid.set(key,[])
   hitGrid.get(key).push(row)
  }
  hitGridRotation=rot
  hitGridTilt=tiltAngle
  x.save();x.globalCompositeOperation='lighter'
  const byColor=new Map()
  for(const row of visible){
   if(!byColor.has(row.color))byColor.set(row.color,[])
   byColor.get(row.color).push(row)
  }
  for(const [color,rows] of byColor){
   const aurora=rows[0]?.entity?.source==='earth.noaa-aurora-ovation'
   x.fillStyle=color+(aurora?'0a':'20');x.beginPath()
   for(const row of rows){const radius=2.6+row.z*1.7;x.moveTo(row.x+radius,row.y);x.arc(row.x,row.y,radius,0,Math.PI*2)}
   x.fill()
   x.fillStyle=color+(aurora?'86':'d8');x.beginPath()
   for(const row of rows){const radius=(row.entity.severity>=.8?1.7:1.1)*(0.75+row.z*.35);x.moveTo(row.x+radius,row.y);x.arc(row.x,row.y,radius,0,Math.PI*2)}
   x.fill()
  }
  x.restore()
  x.strokeStyle='#9beeff66';x.lineWidth=1;x.beginPath();x.arc(cx,cy,R,0,Math.PI*2);x.stroke()
  const hud=$('#earthhud')
  if(hud)hud.textContent=`${visible.length.toLocaleString()} VISIBLE / ${entities.length.toLocaleString()} SIGNED`
 }
 function present(){
  c.clearRect(0,0,w,h)
  c.drawImage(sceneCanvas,0,0,w,h)
  if(hover){
   c.strokeStyle=hover.color;c.lineWidth=1.5;c.beginPath();c.arc(hover.x,hover.y,8,0,Math.PI*2);c.stroke()
  }
 }
 function paint(now){
  if(dead||!canvas.isConnected){dead=true;return}
  if(!reduced){
   const ambient=Math.floor((now/90000)/.012)*.012
   if(hover||drag){
    ambientPaused=true
   }else{
    if(ambientPaused)userRotation+=ambientRotation-ambient
    ambientPaused=false
    ambientRotation=ambient
   }
   rotation=ambientRotation+userRotation
  }
  const key=[Math.round(rotation*10000),Math.round(tilt*10000),entities.length,w,h,d.geoVersion||0].join(':')
  if(key!==sceneKey){paintScene(rotation,tilt);sceneKey=key}
  present()
 }
 function requestPaint(){
  if(paintFrame)return
  paintFrame=requestAnimationFrame(()=>{paintFrame=0;paint(window.performance.now())})
 }
 function ambientTick(){
  if(dead||!canvas.isConnected){dead=true;return}
  paint(window.performance.now())
  if(!reduced)setTimeout(ambientTick,420)
 }
 canvas.style.cursor='grab'
 paint(window.performance.now())
 if(!reduced)setTimeout(ambientTick,420)
}
function paintEarth(canvas){
 const d=state.desk||{events:[]}
 const palette=['#87efc0','#81bdf7','#f7ba7c','#df8c88','#ece5ad','#bba1ff','#56c9ff','#ff8ab7']
 const themes={}
 for(const entity of d.events||[])if(!(entity.theme in themes))themes[entity.theme]=palette[Object.keys(themes).length%palette.length]
 const entities=filteredEarthEvents(d.events||[]).map((entity,index)=>{
  const lon=Number(entity.coords?.[0])*Math.PI/180,lat=Number(entity.coords?.[1])*Math.PI/180
  const sourceColor=entity.source==='earth.noaa-aurora-ovation'?'#bba1ff':entity.source==='earth.ourairports-airports'?'#8fe7ff':String(entity.source||'').includes('adsb')?'#70eeb6':entity.source==='earth.noaa-ndbc-buoys'?'#ffd166':entity.source==='earth.naturalearth-ports'?'#f7ba7c':entity.source==='earthquakes'?'#ff9b62':null
  return {entity,index,lon,lat,color:sourceColor||themes[entity.theme]||'#81bdf7'}
 }).filter(row=>Number.isFinite(row.lon)&&Number.isFinite(row.lat))
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const probe=document.createElement('canvas').getContext('webgl')
 if(probe&&paintEarthGl(canvas,{entities,borders,reduced,onOpen:openAtlasEntity}))return
 paintEarth2d(canvas)
}

function unified(canvas){
  const denseInput=(state.desk?.events||[]).length>40
  const {ctx:c,w,h}=surface(canvas,{maxDpr:denseInput?1:Infinity})
  const d=state.desk,m=state.market
  const proj=d3.geoNaturalEarth1().fitExtent([[10,10],[w-10,h-10]],{type:'Sphere'})
  const palette=['#87efc0','#81bdf7','#f7ba7c','#df8c88','#ece5ad','#bba1ff']
  const themes={}
  for(const e of d.events)if(!(e.theme in themes))themes[e.theme]=palette[Object.keys(themes).length%6]
  $('#themes').innerHTML=Object.entries(themes).map(([t,color])=>`<span data-c="${color}">&#9679; ${esc(t)}</span>`).join('')
  document.querySelectorAll('#themes [data-c]').forEach(el=>el.style.color=el.dataset.c)
  const pts=d.events.map(e=>({...e,p:proj(e.coords)})).filter(e=>e.p)
  const dense=pts.length>40
  const drawPts=[]
  const occupied=new Set()
  for(const e of pts){
    if(dense){
      const cell=`${e.theme}:${Math.floor(e.p[0]/3)}:${Math.floor(e.p[1]/3)}`
      if(occupied.has(cell))continue
      occupied.add(cell)
    }
    drawPts.push(e)
  }
  const byTheme=new Map()
  for(const e of drawPts){
    const color=themes[e.theme]||'#81bdf7'
    if(!byTheme.has(color))byTheme.set(color,[])
    byTheme.get(color).push(e)
  }
  const hub={x:w*.5,y:h*.52}
  const ring=state.notes.slice(0,70).map((n,i)=>{
    const a=i*2.4,r=Math.min(w,h)*(.2+.26*Math.sqrt((i+1)/70))
    return {n,x:hub.x+r*Math.cos(a)*1.35,y:hub.y+r*Math.sin(a)*.62,color:{Corpus:'#f7ba7c',Feed:'#df8c88',Agents:'#70eeb6',Notebook:'#bba1ff'}[n.kind]||'#62d8ff'}
  })
  const searchable=[]
  const searchableAt=index=>searchable[index]??=(drawPts[index].theme+' '+drawPts[index].city+' '+(drawPts[index].ticker||'')+' '+drawPts[index].title).toLowerCase()
  const ringTerms=ring.map(r=>r.n.name.toLowerCase().match(/[a-z]{4,}/g)||[])
  const hits=mindlinkHits((function*(){for(let index=0;index<drawPts.length;index++)yield searchableAt(index)})(),ringTerms)
  const mindlinks=[]
  const mindlinkLimit=dense?24:Infinity
  for(const [index,hitIndex] of hits.entries()){
    if(hitIndex<0)continue
    if(mindlinks.length>=mindlinkLimit)break
    mindlinks.push([ring[index],drawPts[hitIndex]])
  }
  const visibleMindlinks=mindlinks
  const routes=dense?[]:pts.map((e,i)=>{
    const [x,y]=e.p,mx=(x+hub.x)/2,my=Math.min(y,hub.y)-Math.abs(x-hub.x)*.18-14
    return {e,i,x,y,mx,my}
  })
  const delta=m.points.at(-1).equity-10000
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  canvas.repaint=()=>paint(window.performance.now())
  const hitCell=16
  const hitIndex=new Map()
  pts.forEach((p,index)=>{
    const key=`${Math.floor(p.p[0]/hitCell)}:${Math.floor(p.p[1]/hitCell)}`
    if(!hitIndex.has(key))hitIndex.set(key,[])
    hitIndex.get(key).push(index)
  })
  const hitEntity=e=>{
    const cx=Math.floor(e.offsetX/hitCell),cy=Math.floor(e.offsetY/hitCell)
    let best=null,bestDistance=Infinity
    for(let gx=cx-1;gx<=cx+1;gx++)for(let gy=cy-1;gy<=cy+1;gy++){
      for(const index of hitIndex.get(`${gx}:${gy}`)||[]){
        const p=pts[index]
        const distance=Math.hypot(p.p[0]-e.offsetX,p.p[1]-e.offsetY)
        if(distance<bestDistance){best=p;bestDistance=distance}
      }
    }
    return best?{p:best,d:bestDistance}:null
  }
  const idleProbe=`${d.events.length} located events · ${d.unmatched} unmatched headlines · ${ring.length} memory nodes${dense?' · density-optimized rendering':''}`
  let pendingHit=null,hitFrame=0,probeText='',cursorValue=''
  function applyHit(){
    hitFrame=0
    const e=pendingHit
    if(!e)return
    const near=hitEntity(e)
    const nextCursor=near&&near.d<14?'pointer':'default'
    if(nextCursor!==cursorValue){canvas.style.cursor=nextCursor;cursorValue=nextCursor}
    const nextText=near&&near.d<14?`${near.p.title} — ${near.p.city} / ${near.p.ticker||"unmapped"} / ${near.p.source} · click for corpus evidence`:idleProbe
    if(nextText!==probeText){$('#probe').textContent=nextText;probeText=nextText}
  }
  canvas.onpointermove=e=>{
    pendingHit={offsetX:e.offsetX,offsetY:e.offsetY}
    if(!hitFrame)hitFrame=requestAnimationFrame(applyHit)
  }
  canvas.onpointerleave=()=>{canvas.style.cursor='default'}
  canvas.onclick=e=>{
    const near=hitEntity(e)
    if(near&&near.d<14)openAtlasEntity(near.p)
  }

  const staticCanvas=document.createElement('canvas')
  staticCanvas.width=canvas.width;staticCanvas.height=canvas.height
  const staticContext=staticCanvas.getContext('2d')
  staticContext.scale(canvas.width/w,canvas.height/h)
  function worldBase(){
    const key=[canvas.width,canvas.height,w,h,borders?.length||0].join(':')
    if(atlasWorldCache.key!==key||!atlasWorldCache.canvas){
      const worldCanvas=atlasWorldCache.canvas||document.createElement('canvas')
      worldCanvas.width=canvas.width;worldCanvas.height=canvas.height
      const worldContext=worldCanvas.getContext('2d')
      worldContext.scale(canvas.width/w,canvas.height/h)
      worldContext.clearRect(0,0,w,h)
      const path=d3.geoPath(proj,worldContext)
      worldContext.strokeStyle='#2c3e46';worldContext.lineWidth=1;worldContext.beginPath();path({type:'Sphere'});worldContext.stroke()
      for(const f of borders||[]){worldContext.beginPath();path(f.geometry);worldContext.fillStyle='#08141d';worldContext.fill();worldContext.strokeStyle='#2a4652';worldContext.lineWidth=.55;worldContext.stroke()}
      atlasWorldCache.key=key
      atlasWorldCache.canvas=worldCanvas
    }
    return atlasWorldCache.canvas
  }
  function paintDenseEntityCache(x,core){
    const aurora=pts.filter(e=>e.source==='earth.noaa-aurora-ovation')
    if(aurora.length){
      x.save()
      x.globalCompositeOperation='lighter'
      x.fillStyle='#bba1ff12'
      for(const e of aurora){
        x.beginPath();x.arc(e.p[0],e.p[1],3.2,0,Math.PI*2);x.fill()
      }
      x.restore()
    }
    x.save()
    x.globalCompositeOperation='lighter'
    for(const [color,events] of byTheme){
      x.fillStyle=color+'16'
      x.beginPath()
      for(const e of events){
        if(e.source==='earth.noaa-aurora-ovation')continue
        x.moveTo(e.p[0]+4.6,e.p[1])
        x.arc(e.p[0],e.p[1],4.6,0,Math.PI*2)
      }
      x.fill()
    }
    x.restore()
    for(const [color,events] of byTheme){
      core.fillStyle=color+'b8'
      core.beginPath()
      for(const e of events){
        if(e.source==='earth.noaa-aurora-ovation')continue
        const radius=e.severity>=.8?2.2:1.45
        core.moveTo(e.p[0]+radius,e.p[1])
        core.arc(e.p[0],e.p[1],radius,0,Math.PI*2)
      }
      core.fill()
    }
  }
  function entityBase(){
    const key=[canvas.width,canvas.height,w,h,d.geoVersion||0,pts.length,drawPts.length,dense,[...byTheme.keys()].join(',')].join(':')
    if(atlasEntityCache.key!==key||!atlasEntityCache.bloom||!atlasEntityCache.core){
      const bloom=atlasEntityCache.bloom||document.createElement('canvas')
      const core=atlasEntityCache.core||document.createElement('canvas')
      bloom.width=core.width=canvas.width;bloom.height=core.height=canvas.height
      const bloomContext=bloom.getContext('2d')
      const coreContext=core.getContext('2d')
      bloomContext.scale(canvas.width/w,canvas.height/h)
      coreContext.scale(canvas.width/w,canvas.height/h)
      bloomContext.clearRect(0,0,w,h)
      coreContext.clearRect(0,0,w,h)
      paintDenseEntityCache(bloomContext,coreContext)
      atlasEntityCache.key=key
      atlasEntityCache.bloom=bloom
      atlasEntityCache.core=core
    }
    return atlasEntityCache
  }
  let staticKey=''
  function paintStatic(){
    const x=staticContext
    x.clearRect(0,0,w,h)
    if(layers.world)x.drawImage(worldBase(),0,0,w,h)
    if(layers.mind){
      for(const r of ring){
        x.strokeStyle=r.color+'22';x.lineWidth=.6
        x.beginPath();x.moveTo(r.x,r.y);x.lineTo(hub.x,hub.y);x.stroke()
        x.fillStyle=x.shadowColor=r.color+'88';x.shadowBlur=4
        x.beginPath();x.arc(r.x,r.y,2,0,Math.PI*2);x.fill();x.shadowBlur=0
      }
      for(const [r,e] of visibleMindlinks){
        x.strokeStyle=(themes[e.theme]||'#81bdf7')+'40';x.setLineDash([2,4])
        x.beginPath();x.moveTo(r.x,r.y);x.lineTo(e.p[0],e.p[1]);x.stroke()
        x.setLineDash([])
      }
    }
    if(layers.routes&&!dense){
      for(const route of routes){
        x.strokeStyle=(themes[route.e.theme]||'#81bdf7')+(route.e.ticker===m.symbol?'7a':'30');x.lineWidth=route.e.ticker===m.symbol?1.2:.7
        x.beginPath();x.moveTo(route.x,route.y);x.quadraticCurveTo(route.mx,route.my,hub.x,hub.y);x.stroke()
      }
    }
    if(dense){
      const entities=entityBase()
      x.save()
      x.globalCompositeOperation='lighter'
      x.drawImage(entities.bloom,0,0,w,h)
      x.restore()
      x.drawImage(entities.core,0,0,w,h)
    }else{
      for(const e of pts){
        x.fillStyle=x.shadowColor=themes[e.theme]||'#81bdf7';x.shadowBlur=7
        x.beginPath();x.arc(e.p[0],e.p[1],3,0,Math.PI*2);x.fill();x.shadowBlur=0
        x.fillStyle='#8fa7ac';x.font='bold 8px Consolas,monospace';if(e.ticker)x.fillText(e.ticker,e.p[0]+5,e.p[1]+3)
        x.font='11px Consolas,monospace'
      }
    }
  }
  function paint(now){
    const key=[w,h,d.date,d.geoVersion,pts.length,ring.length,layers.world,layers.mind,layers.routes,dense].join(':')
    if(key!==staticKey){paintStatic();staticKey=key}
    c.clearRect(0,0,w,h)
    c.drawImage(staticCanvas,0,0,w,h)
    if(layers.routes&&!dense&&!reduced){
      for(const route of routes){
        const u=(now/1600+route.i*.13)%1,v=1-u
        c.fillStyle='#fff';c.shadowColor=themes[route.e.theme]||'#81bdf7';c.shadowBlur=8
        c.beginPath();c.arc(v*v*route.x+2*u*v*route.mx+u*u*hub.x,v*v*route.y+2*u*v*route.my+u*u*hub.y,1.8,0,Math.PI*2);c.fill()
        c.shadowBlur=0
      }
    }
    const pulse=reduced?0:Math.sin(now/900)*(dense?1.5:4)
    const radius=(dense?11:17)+pulse
    c.fillStyle=c.shadowColor=delta<0?'#ff607e':'#53fac0';c.shadowBlur=dense?7:16
    c.beginPath();c.arc(hub.x,hub.y,radius,0,Math.PI*2);c.fill();c.shadowBlur=0
    c.fillStyle='#0a2429';c.beginPath();c.arc(hub.x,hub.y,radius-1.5,0,Math.PI*2);c.fill()
    c.fillStyle=delta<0?'#ff607e':'#53fac0';c.textAlign='center';c.font=`bold ${dense?10:13}px Consolas,monospace`
    c.fillText(m.symbol,hub.x,hub.y+1)
    c.font=`${dense?8:10}px Consolas,monospace`;c.fillText((delta<0?'':'+')+usd(delta),hub.x,hub.y+(dense?11:13))
    c.textAlign='left'
    if(!reduced&&!dense)scheduleCanvasFrame(canvas,paint)
  }
  paint(window.performance.now())
}
function revenueConstellation(r){
 const cx=100,cy=36,rx=84,ry=25
 const maxMrr=Math.max(...r.outlets.map(o=>o.targetMrr||0),1)
 const nodes=r.outlets.map((o,index)=>{
  const angle=(-90+index*360/Math.max(r.outlets.length,1))*Math.PI/180
  const x=cx+rx*Math.cos(angle),y=cy+ry*Math.sin(angle)
  const radius=3.8+2.2*((o.targetMrr||0)/maxMrr)
  return {...o,x:x.toFixed(2),y:y.toFixed(2),radius:radius.toFixed(2)}
 })
 const links=nodes.map(o=>{
  const dx=Number(o.x)-cx,dy=Number(o.y)-cy,distance=Math.hypot(dx,dy)||1
  const endScale=Math.max(0,(distance-Number(o.radius)-1.1)/distance)
  return `<line class="revlink ${o.status}" x1="${cx}" y1="${cy}" x2="${(cx+dx*endScale).toFixed(2)}" y2="${(cy+dy*endScale).toFixed(2)}"/>`
 }).join('')
 const points=nodes.map(o=>{
  const labelY=Number(o.y)+(Number(o.y)<cy?-8.6:8.6)
  const statusY=labelY+3.1
  const title=`${o.name} · ${o.status} · ${o.deliverables||0} deliverables filed · target MRR ${usd(o.targetMrr)} · gate: ${o.gate}`
  return `<g class="revnode ${o.status}" data-outlet="${esc(o.id)}" tabindex="0" role="button"><title>${esc(title)}</title><circle class="revhalo" cx="${o.x}" cy="${o.y}" r="${Number(o.radius)+2.3}"/><circle class="revcore" cx="${o.x}" cy="${o.y}" r="${o.radius}"/><circle class="revprogress" cx="${o.x}" cy="${o.y}" r="${Number(o.radius)+1.15}"/><text x="${o.x}" y="${labelY}">${esc(o.name)}</text><text class="revstatus" x="${o.x}" y="${statusY}">${esc(o.status)} · ${o.deliverables||0} filed</text></g>`
 }).join('')
 const armed=r.outlets.filter(o=>o.status==='armed').length
 const targetMrr=r.outlets.reduce((sum,o)=>sum+(o.targetMrr||0),0)
 return `<div class="revenuepanel"><div class="row"><h3>Revenue constellation</h3><small>${armed}/${r.outlets.length} armed · ${usd(targetMrr)} combined target MRR · ring color shows gate status; labels show filed deliverables, not revenue</small></div><svg class="revenueorbit" viewBox="0 0 200 74" role="img" aria-label="Revenue outlet constellation"><defs><radialGradient id="revglow"><stop offset="0" stop-color="#ffd166" stop-opacity=".32"/><stop offset=".58" stop-color="#56c9ff" stop-opacity=".1"/><stop offset="1" stop-color="#071018" stop-opacity="0"/></radialGradient></defs><circle class="revaura" cx="${cx}" cy="${cy}" r="24"/><circle class="revorbitring" cx="${cx}" cy="${cy}" r="15"/>${links}<g class="revenuecore ${r.gate.paperPnl<0?'negative':'positive'}"><circle cx="${cx}" cy="${cy}" r="8.6"/><text x="${cx}" y="${cy-1.3}">${esc(usd(r.gate.paperPnl))}</text><text class="revstatus" x="${cx}" y="${cy+3.5}">PAPER P&amp;L</text></g>${points}</svg></div>`
}
function letterPreviewPanel(){
 const letter=letterPreviewData||{}
 const markdownText=letter.markdown||''
 const words=markdownText.trim()?markdownText.trim().split(/\s+/).length:0
 const sections=[...markdownText.matchAll(/^##\s+(.+)$/gm)].map(match=>match[1])
 const sourceCards=[
  ['GRADED RESEARCH',letter.sources?.gradedResearch?.length||0,'sealed research jobs'],
  ['SIGNAL DIGEST',letter.sources?.digestBullets||0,'watch bullets'],
  ['THEORY LEDGER',letter.sources?.theoryCount||0,'attributed theories'],
  ['DRAFT SIZE',words,'words · operator review required']
 ].map(item=>`<div class="letterstat"><small>${item[0]}</small><b>${item[1]}</b><span>${item[2]}</span></div>`).join('')
 const flow=(sections.length?sections:['Evidence radar','Signal digest watch','Desk track record','Theory ledger']).slice(0,5).map((section,index)=>`<span><i>${index+1}</i>${esc(section)}</span>`).join('')
 return `<section class="letterpreviewpanel"><div class="row"><h3>Vigil Letter press proof</h3><small>${esc(letter.week||'UNTRACKED')} · DRAFT PREVIEW ONLY · PUBLICATION REQUIRES EXPLICIT OPERATOR APPROVAL</small></div><div class="letterstats">${sourceCards}</div><div class="letteractions"><button class="tag layer on" data-letter-file="1">File publish-review request</button><span>Creates an approval-inbox item only; it never sends, publishes, spends, or trades.</span></div><div class="letterflow">${flow}</div><div class="letterdraftwrap"><div class="letterdraft page">${markdown(markdownText||'*No letter preview available.*')}</div></div><div class="letterdisclaimer">${markdown(letter.disclaimer||'Draft unavailable; no publication authority is implied.')}</div></section>`
}

function outletsView(){
  const r=state.revenue
  const sw=state.sweep
  return `<article class="stack"><div class="row"><h2>Revenue outlets</h2><span class="tag">PAPER EXPERIMENTS ONLY</span><button class="tag layer" data-action="sweep">Sweep now</button></div>
    <small>Auto-sweep picks the least-served armed outlet daily and files deliverables into <b>vault/outlets/</b>. ${sw?.lastRun?`Last sweep: ${new Date(sw.lastRun).toLocaleString()} → ${esc(sw.outlet||'none armed')}`:'No sweep yet.'}${sw?.error?` <span class="neg">${esc(sw.error)}</span>`:''}</small>
    <p>${esc(r.gate.policy)}</p>
    <div class="metrics">${Object.entries({'Active jobs':r.gate.active,'Queued':r.gate.queued,'Paper P&amp;L':usd(r.gate.paperPnl),'External spend':usd(r.gate.externalSpend),'Concurrent cap':r.gate.cap}).map(([k,v])=>`<small>${k}<b>${v}</b></small>`).join('')}</div>
    ${revenueConstellation(r)}
    ${letterPreviewPanel()}
    ${r.outlets.map(o=>`<div class="line row"><div><b>${esc(o.name)}</b> <span class="status ${o.status}">${o.status}</span> <button class="tag layer on" data-outlet="${o.id}">ARM &rarr; ${o.owner.toUpperCase()}</button><br><small>${esc(o.owner)} &middot; ${esc(o.channel)} &middot; ${usd(o.price)}/mo &middot; break-even ${o.breakEven} subs &middot; target MRR ${usd(o.targetMrr)} &middot; <b>${o.deliverables||0}</b> deliverables</small><br><small class="gold">Evidence: ${esc(o.evidence)}</small><br><small>Gate: ${esc(o.gate)} &middot; source: ${esc(o.note)}</small></div></div>`).join('')}
    ${r.gate.skipped.map(s=>`<div class="line"><small class="negative">SKIPPED</small> ${esc(s)}</div>`).join('')||''}</article>`
}
function signalTraceMatch(signal){
 const ticker=String(signal.ticker||'').toUpperCase()
 const structure=String(signal.structure||'').toLowerCase()
 const core=String(signal.summary||'').split(';')[0].replace(/\s+/g,' ').trim().toLowerCase()
 if(!ticker||!core)return null
 return (mindstreamData?.events||[]).find(event=>{
  const thesis=String(event.thesis||event.brief||'').replace(/\s+/g,' ').trim()
  const eventCore=thesis.replace(/^[^:]+:\s*/,'').split(';')[0].toLowerCase()
  return String(event.symbol||'').toUpperCase()===ticker&&thesis.toLowerCase().startsWith(`${structure}:`)&&eventCore===core
 })||null
}
function signalCard(signal){
 const direction=String(signal.direction||'signal').toLowerCase()
 const cls=direction.includes('bear')?'bear':direction.includes('bull')?'bull':'neutral'
 const confidence=signal.confidence===null||signal.confidence===undefined?null:Number(signal.confidence)
 const score=signal.score===null||signal.score===undefined?null:Number(signal.score)
 const summary=String(signal.summary||'')
 const factorMatch=summary.match(/pressure from\s+(.+?)\s+across\s+\d+\s+source/i)
 const factors=(factorMatch?.[1]||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,6)
 const posture=summary.split(';').slice(1).join(';').trim()
 const trace=signalTraceMatch(signal)
 return `<div class="signalcard ${cls}${trace?' traceable':''}">
  <div class="signalhead"><b>${esc(signal.ticker||'—')}</b><span>${esc(direction)}</span><small>${esc(signal.structure||'signal')}</small></div>
  <div class="confbar" style="--conf:${Math.max(0,Math.min(100,(confidence||0)*100))}%"><i></i></div>
  <div class="signalmeta"><small>CONFIDENCE<b>${Number.isFinite(confidence)?Math.round(confidence*100)+'%':'—'}</b></small><small>SCORE<b>${Number.isFinite(score)?score.toFixed(1):'—'}</b></small></div>
  <p>${esc(summary.split(';')[0]||summary)}</p>
  ${posture?`<small class="posture">${esc(posture)}</small>`:''}
  ${factors.length?`<div class="factorchips">${factors.map(f=>`<span>${esc(f.replaceAll('-',' '))}</span>`).join('')}</div>`:''}
  ${trace?`<button type="button" class="tracechip" data-stream-id="${esc(trace.id)}">TRACE EXACT MINDSTREAM LINEAGE &rarr;</button>`:'<small class="tracenote">No exact live Mindstream trace in the bounded snapshot.</small>'}
 </div>`
}
function markets(){
  const {desk,market:m}=state
  const cards=(desk.signalDetails||[]).map(signalCard).join('')
  const fallback=(desk.signals||[]).map(s=>`<div class="line">${esc(s)}</div>`).join('')
  return `<div class="grid">${performance()}<article><h2>Geo Intelligence</h2><small class="gold">ARCHIVE / ${esc(desk.date||'Unavailable')}</small><div class="scroll signals">${cards||fallback||'No archived signals.'}</div></article></div>
    <article class="stack"><h2>Simulated fills / ${m.symbol}</h2><p>Yahoo Finance adjusted daily closes. $10,000 starting cash. Signal from the previous close, filled at the next close. All in or cash; 5 bps each way. No taxes or interest. In-sample only.</p><div class="scroll">${[...m.trades].reverse().map(t=>`<div class="line row">${t.date} <b class="${t.side==='Buy'?'mint':'gold'}">${t.side}</b> ${usd(t.close)} <small>Fee ${usd(t.fee)}</small></div>`).join('')}</div></article>`
}
const kindColor={Notebook:'#bba1ff',Agents:'#70eeb6',Corpus:'#f7ba7c',Feed:'#df8c88',Graphify:'#62d8ff'}
let mindcam={k:1,x:0,y:0},mindmatches=new Set(),mindsel=null,mindnodes,mindedges,mindhidden=new Set(),mindrepaint=null,mindLayoutKey='',mindFitKey=''
function mindView(){
  const n=state.notes.length
  return `<div class="grid mind"><article><div class="row"><h2>Mind corpus</h2><small>${n} NOTES &middot; CLUSTERED BY SOURCE &middot; DRAG PAN &middot; WHEEL ZOOM</small></div>
  <canvas id="mindgraph" aria-label="Vault note graph"></canvas>
  <div class="key" id="mkinds"></div><small id="mprobe">Hover a node &middot; click to open it &middot; overview emphasizes hub edges</small></article>
  <article><div class="row"><h2>Second mind</h2><small>RANKED RECALL</small></div>
  <form id="ask" class="row"><input name="q" required maxlength="300" placeholder="Ask across every session, note and feed item" aria-label="Ask the mind"><button class="primary">Query</button></form>
  <div class="scroll" id="askout"><small>Ranked matches across Notebook, Agents, Corpus, Feed and Graphify notes. Querying highlights nodes in the graph.</small></div>
  <div id="mindnote" class="scroll"></div></article></div>`
}
function layoutMind(cw,ch){
  const nodes=state.notes.map(n=>({n,deg:0}))
  const byname=new Map(nodes.map(x=>[x.n.name.toLowerCase(),x]))
  const edges=[]
  for(const x of nodes)for(const l of x.n.links){const t=byname.get(l.toLowerCase());if(t&&t!==x){edges.push([x,t]);x.deg++;t.deg++}}
  const clusters={
    Notebook:{x:245,y:235,radius:105,phase:.2},
    Agents:{x:500,y:205,radius:130,phase:1.4},
    Feed:{x:935,y:220,radius:170,phase:2.2},
    Graphify:{x:500,y:690,radius:255,phase:2.9},
    Corpus:{x:1050,y:665,radius:255,phase:.7}
  }
  const kinds=['Notebook','Agents','Corpus','Feed','Graphify']
  for(const kind of kinds){
    const group=nodes.filter(x=>x.n.kind===kind).sort((a,b)=>b.deg-a.deg||a.n.name.localeCompare(b.n.name))
    const cluster=clusters[kind]||{x:750,y:500,radius:220,phase:0}
    group.forEach((x,index)=>{
      const fraction=(index+.5)/Math.max(1,group.length)
      const radius=cluster.radius*Math.sqrt(fraction)
      const angle=cluster.phase+index*2.399963
      const wobble=(index%7-3)*.55
      x.x=cluster.x+Math.cos(angle)*(radius+wobble)*1.05
      x.y=cluster.y+Math.sin(angle)*(radius+wobble)*.82
    })
  }
  mindnodes=nodes;mindedges=edges
  fitMindCamera(cw,ch)
}
function fitMindCamera(cw,ch){
  const xs=mindnodes.map(n=>n.x),ys=mindnodes.map(n=>n.y)
  const bx=(Math.max(...xs)+Math.min(...xs))/2,by=(Math.max(...ys)+Math.min(...ys))/2
  mindcam={k:Math.min(cw*.9/(Math.max(...xs)-Math.min(...xs)||1),ch*.9/(Math.max(...ys)-Math.min(...ys)||1)),x:0,y:0}
  mindcam.x=cw*.5-cw*.06-mindcam.k*bx
  mindcam.y=-mindcam.k*by
}
function mindgraph(canvas){
  const {ctx:c,w,h}=surface(canvas)
  const layoutKey=state.notes.map(n=>`${n.name}:${n.version}`).join('|'),fitKey=`${w}x${h}`
  if(!mindnodes||mindLayoutKey!==layoutKey){layoutMind(w,h);mindLayoutKey=layoutKey;mindFitKey=fitKey}
  else if(mindFitKey!==fitKey){fitMindCamera(w,h);mindFitKey=fitKey}
  const kc=n=>kindColor[n.kind]||'#62d8ff'
  const counts={}
  for(const x of mindnodes)counts[x.n.kind]=(counts[x.n.kind]||0)+1
  $('#mkinds').innerHTML=Object.entries(counts).map(([k,v])=>`<span data-c="${kindColor[k]}" data-mk="${k}" class="${mindhidden.has(k)?'off':''}">&#9679; ${k} ${v}</span>`).join('')
  document.querySelectorAll('#mkinds [data-c]').forEach(el=>el.style.color=el.dataset.c)
  let hover=null,drag=null
  const overviewLabels=new Set([...mindnodes].sort((a,b)=>b.deg-a.deg||a.n.name.localeCompare(b.n.name)).slice(0,10))
  const overviewLabelKinds=new Set(['Notebook','Agents','Corpus'])
  const toWorld=e=>({x:(e.offsetX-w*.06-mindcam.x)/mindcam.k,y:(e.offsetY-h*.5-mindcam.y)/mindcam.k})
  function paint(){
    c.clearRect(0,0,w,h)
    c.save();c.translate(w*.06+mindcam.x,h*.5+mindcam.y);c.scale(mindcam.k,mindcam.k)
    c.lineWidth=.6/mindcam.k
    const overview=mindcam.k<.72
    for(const [A,B] of mindedges){
      if(mindhidden.has(A.n.kind)||mindhidden.has(B.n.kind))continue
      if(overview&&Math.max(A.deg,B.deg)<3)continue
      c.strokeStyle=kindColor[A.n.kind]+(overview?'1f':'22')
      c.beginPath();c.moveTo(A.x,A.y);c.lineTo(B.x,B.y);c.stroke()
    }
    c.globalCompositeOperation='lighter'
    for(const x of mindnodes){
      if(mindhidden.has(x.n.kind))continue
      const hot=mindmatches.has(x.n.name.toLowerCase()),sel=mindsel===x.n.name
      const r=Math.min(7,(1.4+Math.sqrt(x.deg)*1.2)*(hot?1.9:1)*(sel?1.7:1))
      c.fillStyle=kc(x.n)+(hot||sel?'55':'1e')
      c.beginPath();c.arc(x.x,x.y,r*3.2,0,Math.PI*2);c.fill()
      c.fillStyle=kc(x.n)+(hot||sel?'ff':'c8')
      c.beginPath();c.arc(x.x,x.y,r,0,Math.PI*2);c.fill()
    }
    c.globalCompositeOperation='source-over'
    c.restore()
    const candidates=[]
    for(const x of mindnodes){
      if(mindhidden.has(x.n.kind))continue
      const hot=mindmatches.has(x.n.name.toLowerCase()),sel=mindsel===x.n.name
      const r=Math.min(7,(1.4+Math.sqrt(x.deg)*1.2)*(hot?1.9:1)*(sel?1.7:1))
      const structural=mindcam.k<.9?overviewLabels.has(x)&&overviewLabelKinds.has(x.n.kind):x.deg>=3
      if(!structural&&!hot&&!sel&&x!==hover)continue
      const screenX=w*.06+mindcam.x+x.x*mindcam.k,screenY=h*.5+mindcam.y+x.y*mindcam.k
      if(screenX<-30||screenX>w+30||screenY<-20||screenY>h+20)continue
      candidates.push({node:x,x:screenX,y:screenY,r:r*mindcam.k,label:x.n.name.slice(0,38),color:x===hover||sel?'#eaf6f4':kc(x.n)})
    }
    c.font='10px Consolas,monospace'
    for(const item of candidates)item.width=Math.min(220,c.measureText(item.label).width)
    candidates.sort((a,b)=>a.y-b.y||a.x-b.x)
    const placed=[]
    for(const item of candidates){
     let x=Math.max(6,Math.min(item.x+item.r+5,w-item.width-8)),y=Math.max(12,Math.min(item.y+3,h-6))
     for(let guard=0;guard<24;guard++){
      const hit=placed.find(box=>x<box.x+box.width+7&&x+item.width+7>box.x&&y<box.y+11&&y+11>box.y)
      if(!hit)break
      y=hit.y+11
     }
     if(y>h-5)continue
     if(Math.abs(y-item.y)>2||Math.abs(x-(item.x+item.r+5))>2){
      c.strokeStyle=item.color+'44';c.lineWidth=.8;c.beginPath();c.moveTo(item.x,item.y);c.lineTo(x-2,y-3);c.stroke()
     }
     c.fillStyle='rgba(3,8,13,.72)';c.fillRect(x-3,y-9,item.width+6,12)
     c.fillStyle=item.color;c.fillText(item.label,x,y)
     placed.push({x,y,width:item.width})
    }
  }
  paint();mindrepaint=paint
  canvas.onpointermove=e=>{
    if(drag){mindcam.x+=e.offsetX-drag.x;mindcam.y+=e.offsetY-drag.y;drag={x:e.offsetX,y:e.offsetY,sx:drag.sx,sy:drag.sy};paint();return}
    const p=toWorld(e)
    const near=mindnodes.filter(x=>!mindhidden.has(x.n.kind)).map(x=>({x,d:Math.hypot(x.x-p.x,x.y-p.y)})).sort((a,b)=>a.d-b.d)[0]
    const hit=near&&near.d<12/mindcam.k?near.x:null
    if(hit!==hover){hover=hit;$('#mprobe').textContent=hit?`${hit.n.name} — ${hit.n.kind} · ${hit.deg} links`:'Hover a node · click to open it';paint()}
    canvas.style.cursor=hit?'pointer':drag?'grabbing':'grab'
  }
  canvas.onpointerdown=e=>{drag={x:e.offsetX,y:e.offsetY,sx:e.offsetX,sy:e.offsetY}}
  canvas.onpointerup=e=>{
    const moved=drag&&Math.hypot(e.offsetX-drag.sx,e.offsetY-drag.sy)>4
    drag=null
    if(moved||!hover)return
    mindsel=hover.n.name
    const n=hover.n
    $('#mindnote').innerHTML=`<div class="row"><small>${n.kind} / ${esc(n.name)}.md</small><a href="${esc(n.uri)}">Obsidian &#8599;</a></div>
      <div class="page">${markdown(n.text)}</div><h3>Linked</h3><div class="refs grouped">${[...n.links,...n.back].length?refsGrouped([...n.links,...n.back]):'<p>None</p>'}</div>`
    paint()
  }
  canvas.onpointerleave=()=>{drag=null}
  canvas.onwheel=e=>{
    e.preventDefault()
    const p=toWorld(e),f=e.deltaY<0?1.15:0.87
    mindcam.k=Math.min(8,Math.max(.15,mindcam.k*f))
    mindcam.x=e.offsetX-w*.06-p.x*mindcam.k;mindcam.y=e.offsetY-h*.5-p.y*mindcam.k
    paint()
  }
}
let current=localStorage.getItem('meridian-note')||'Meridian',filter=''
const noteByName=name=>state.notes.find(n=>n.name===name)
function ref(name,label=name){
  const n=noteByName(name)
  return n?`<button class="wikilink" data-note="${esc(name)}">${esc(label)}</button>`:`<span class="missing">${esc(label)}</span>`
}
function markdown(text){
  const format=escaped=>escaped.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>')
  const inline=line=>line.split(/(\[\[[^\]\n]+\]\])/g).map(s=>{
    if(!s.startsWith('[[')||!s.endsWith(']]'))return format(esc(s))
    const [target,label]=s.slice(2,-2).split('|')
    const name=target.split('#')[0].split('/').at(-1).replace(/\.md$/i,'')
    return ref(state.notes.find(n=>n.name.toLowerCase()===name.toLowerCase())?.name||name,label||name)
  }).join('')
  return text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/,'').split(/\r?\n/).map(line=>{
    if(!line.trim())return ''
    if(/^---+$/.test(line.trim()))return '<hr>'
    if(/^# /.test(line))return `<h1>${inline(line.slice(2))}</h1>`
    if(/^## /.test(line))return `<h2>${inline(line.slice(3))}</h2>`
    if(/^### /.test(line))return `<h3>${inline(line.slice(4))}</h3>`
    if(/^> /.test(line))return `<blockquote>${inline(line.slice(2))}</blockquote>`
    if(/^- /.test(line))return `<p class="mdbullet">${inline('• '+line.slice(2))}</p>`
    const ordered=line.match(/^(\d{1,3})\.\s+(.*)$/)
    if(ordered)return `<p class="mdbullet mdnum"><b>${ordered[1]}.</b><span>${inline(ordered[2])}</span></p>`
    return `<p>${inline(line)}</p>`
  }).join('')
}
function refsGrouped(names,{visible=8}={}){
 const order=['Notebook','Agents','Corpus','Feed','Graphify','Missing']
 const groups=Map.groupBy(names,name=>noteByName(name)?.kind||'Missing')
 return order.filter(kind=>groups.has(kind)).map(kind=>{
  const items=groups.get(kind)
  const shown=items.slice(0,visible).map(name=>ref(name)).join('')
  const rest=items.length>visible?`<details class="refmore"><summary>${items.length-visible} more ${esc(kind)} links</summary>${items.slice(visible).map(name=>ref(name)).join('')}</details>`:''
  return `<div class="refgroup"><small>${esc(kind)} · ${items.length}</small><div>${shown}${rest}</div></div>`
 }).join('')
}
function localGraph(n){
  const neighbors=[...new Set([...n.links,...n.back])].filter(name=>name!==n.name&&noteByName(name)).slice(0,30)
  const pos=new Map([[n.name,[140,108]]])
  neighbors.forEach((name,i)=>{
    const angle=i*2.4,r=45+53*Math.sqrt((i+1)/neighbors.length)
    pos.set(name,[140+1.15*r*Math.cos(angle),108+r*Math.sin(angle)])
  })
  let lines='',dots=''
  for(const [name,[x,y]] of pos){
    const item=noteByName(name)
    for(const dest of item.links){
      if(!pos.has(dest))continue
      const [a,b]=pos.get(dest)
      lines+=`<line x1="${x}" y1="${y}" x2="${a}" y2="${b}" stroke="#566377" stroke-opacity=".65"/>`
    }
    const color={Notebook:'#bba1ff',Graphify:'#62d8ff',Agents:'#70eeb6',Corpus:'#f7ba7c',Feed:'#df8c88'}[item.kind]
    dots+=`<g data-note="${esc(name)}"><title>${esc(name)}</title><circle cx="${x}" cy="${y}" r="${name===n.name?10:5}" fill="${color}"/><circle cx="${x}" cy="${y}" r="12" fill="transparent"/></g>`
  }
  return `<svg viewBox="0 0 280 218" id="localGraph" aria-label="Local note connections">${lines}${dots}</svg>`
}
function notebook(){
  const n=noteByName(current)||noteByName('Meridian')||state.notes[0]
  if(!n)return '<button id="write">Create first note</button>'
  current=n.name
  localStorage.setItem('meridian-note',current)
  return `<article class="notebook">
    <aside><div class="row"><small>FILE EXPLORER</small><button id="write">+ Note</button></div>
    <input id="search" placeholder="Search ${state.notes.length} notes" aria-label="Search vault" value="${esc(filter)}"><div id="notes"></div></aside>
    <section class="reader"><div class="row"><small>${n.kind} / ${esc(n.name)}.md</small><div class="tools"><a href="${esc(n.uri)}">Obsidian &#8599;</a>${n.kind==='Notebook'?'<button id="edit">Edit</button>':''}</div></div>
    <div class="page">${/^# /m.test(n.text)?'':`<h1>${esc(n.name)}</h1>`}${markdown(n.text)}</div></section>
    <aside><small>LOCAL GRAPH &middot; 1 HOP</small>${localGraph(n)}<div class="key"><span>Notes</span><span class="mint">Agents</span><span>Code</span></div>
    <h3>Backlinks &middot; ${n.back.length}</h3><div class="refs grouped">${n.back.length?refsGrouped(n.back):'<p>No incoming links</p>'}</div>
    <h3>Outgoing &middot; ${n.links.length}</h3><div class="refs grouped">${n.links.length?refsGrouped(n.links):'<p>No outgoing links</p>'}</div></aside>
  </article>`
}
function noteButton(n,label=n.name){
 return `<button class="file ${n.name===current?'chosen':''}" data-note="${esc(n.name)}" title="${esc(n.name)}">${esc(label)}</button>`
}
function noteFamily(name){
 const edge=name.match(/^Edge lab continuous-(kalshi-maker|options-spread|spy-rules)-(.+)$/)
 if(edge){
  const time=edge[2].match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})/)
  return {id:`edge-lab-${edge[1]}`,label:`Edge Lab · ${edge[1].replaceAll('-',' ')}`,short:time?`${time[2]}-${time[3]} ${time[4]}:${time[5]}Z`:edge[2]}
 }
 const research=name.match(/^SPY-Research-([0-9a-f-]+)$/i)
 if(research)return {id:'spy-research',label:'SPY research agents',short:research[1].slice(0,8)}
 return null
}
function groupedNotes(items){
 const loose=[]
 const families=new Map()
 for(const n of items){
  const family=noteFamily(n.name)
  if(!family){loose.push(n);continue}
  if(!families.has(family.id))families.set(family.id,{...family,notes:[]})
  families.get(family.id).notes.push(n)
 }
 const familyHtml=[...families.values()].map(family=>family.notes.length<3?family.notes.map(n=>noteButton(n)).join(''):`<details class="notesubgroup" ${filter?'open':''}><summary>${esc(family.label)} <small>${family.notes.length}</small></summary>${family.notes.map(n=>noteButton(n,noteFamily(n.name).short)).join('')}</details>`).join('')
 return loose.map(n=>noteButton(n)).join('')+familyHtml
}
function tree(){
  filter=$('#search').value
  const matches=state.notes.filter(n=>(n.name+' '+n.text).toLowerCase().includes(filter.toLowerCase()))
  $('#notes').innerHTML=['Notebook','Agents','Corpus','Feed','Graphify'].map(kind=>{
    const group=matches.filter(n=>n.kind===kind)
    return group.length?`<details ${filter||kind==='Notebook'||noteByName(current)?.kind===kind?'open':''}><summary>${kind} <small>${group.length}</small></summary>
      ${groupedNotes(group)}</details>`:''
  }).join('')||'<p>No matches</p>'
}
function editNote(n){
  modal(`<h2>${n?'Edit note':'New note'}</h2><form id="editor">
    <label>Title<input id="name" maxlength="90" required ${n?'readonly':''} value="${esc(n?.name)}"></label>
    <label>Markdown &middot; Link notes with [[title]]<textarea id="text" required maxlength="16000">${esc(n?.text??`[[${current}]]\n\n`)}</textarea></label>
    <button class="primary">Save to vault</button></form>`)
  $('#editor').onsubmit=async e=>{
    e.preventDefault()
    const name=$('#name').value.trim()
    try{
      await api('note',{name,text:$('#text').value,version:n?.version})
      current=name;filter='';$('#modal').close();await load()
    }catch(err){error(err)}
  }
}
function setEmbeddedWwvRenderLoop(frame,enabled){
 try{
  const viewer=frame?.contentWindow?.WwvCesiumBridge?.getViewer?.()
  const widget=viewer?.cesiumWidget
  if(widget&&widget.useDefaultRenderLoop!==enabled){
   widget.useDefaultRenderLoop=enabled
   if(enabled)viewer?.scene?.requestRender?.()
  }
 }catch(error){}
}
function mountEmbeddedWwvFrame(){
 const frame=$('#wwvgeoiframe')
 if(!frame)return
 const activate=()=>{
  if(frame.dataset.loaded!=='1'){
   frame.dataset.loaded='1'
   frame.src=frame.dataset.src||'/wwv/'
  }
  setEmbeddedWwvRenderLoop(frame,true)
 }
 window.__wwvFrameObserver?.disconnect?.()
 if(!('IntersectionObserver' in window)){activate();return}
 window.__wwvFrameObserver=new IntersectionObserver(entries=>{
  const entry=entries.find(row=>row.target===frame)||entries[0]
  if(entry?.isIntersecting||entry?.boundingClientRect?.top<0)activate()
  else if(frame.dataset.loaded==='1')setEmbeddedWwvRenderLoop(frame,false)
 },{rootMargin:'500px'})
 window.__wwvFrameObserver.observe(frame)
}
function render(){
  const scrollMemory={}
  document.querySelectorAll('[data-preserve-scroll]').forEach(el=>scrollMemory[el.dataset.preserveScroll]=el.scrollTop)
  const focusKey=document.activeElement?.dataset?.focusKey
  $('#title').textContent=({Overview:'Command desk',Atlas:'Catalyst atlas',Earth:'Living earth',Mind:'Mind corpus',Mindstream:'Mindstream',Nebula:'Nebula',Engines:'Profit engines',Brain:'Living mind corpus',Workspace:'Obsidian workspace',Pipeline:'Pipeline stations',Budget:'Budget gates',Pnl:'Center P&L',Approvals:'Approval inbox',Outlets:'Revenue outlets',Agents:'Agent fleet',Markets:'Market lab',Memory:'Memory vault',Evidence:'Artifact evidence',Unified:'Unified live command',Strata:'Strata journal'})[view]
  $('#stamp').textContent='BLISS  /  '+new Date().toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}).toUpperCase()
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('selected',b.dataset.view===view))
  const priorWwvFrame=$('#wwvgeoiframe')
  if(priorWwvFrame){window.__wwvEmbeddedFrame=priorWwvFrame;priorWwvFrame.remove()}
  $('#content').innerHTML=view==='Overview'?`${operatingLoop()}${flow()}<div class="grid">${performance()}${steer()}${costLedger()}${network()}</div>${jobs()}`:
    view==='Atlas'?atlasView():view==='Earth'?earthView():view==='Mind'?memoryContinuum('Mind')+mindView():view==='Brain'?memoryContinuum('Brain')+brainView(brain,brainRegion):view==='Workspace'?memoryContinuum('Workspace')+workspaceView():view==='Mindstream'?mindstreamView():view==='Nebula'?nebulaView():view==='Engines'?enginesView():view==='Strata'?strataView():view==='Pipeline'?pipelineView():view==='Budget'?budgetView():view==='Pnl'?pnlView():view==='Approvals'?approvalView():view==='Outlets'?outletsView():
    view==='Agents'?jobs():view==='Markets'?markets():view==='Unified'?unifiedDashboardView():view==='Evidence'?evidenceView():
    memoryContinuum('Memory')+notebook()
  const freshWwvFrame=$('#wwvgeoiframe')
  if(freshWwvFrame&&window.__wwvEmbeddedFrame)freshWwvFrame.replaceWith(window.__wwvEmbeddedFrame)
  mountEmbeddedWwvFrame()
  Object.entries(scrollMemory).forEach(([key,top])=>{const el=document.querySelector(`[data-preserve-scroll="${key}"]`);if(el)el.scrollTop=top})
  const focusedElement=focusKey?document.querySelector(`[data-focus-key="${focusKey}"]`):null
  if(focusedElement)focusedElement.focus({preventScroll:true})
  else if(focusKey?.startsWith('alert-label-'))document.querySelector('.alertconsole .alertrows:not(.auditrows) .labelbtn')?.focus({preventScroll:true})
  else if(focusKey?.startsWith('audit-label-'))document.querySelector('.alertconsole .auditrows .labelbtn')?.focus({preventScroll:true})
  if($('#ask'))$('#ask').onsubmit=async e=>{
    e.preventDefault()
    const q=e.target.q.value
    try{
      const r=await api('ask',{q})
      mindmatches=new Set(r.notes.map(n=>n.name.toLowerCase()))
      $('#askout').innerHTML=r.notes.map(n=>`<button class="line row hit" data-mind="${esc(n.name)}"><b>${esc(n.name)}</b> <span class="tag">${n.kind}</span><br><small>${esc(n.snippet)}</small></button>`).join('')||'<p>No matches.</p>'
        +(r.graph.length?`<small>GRAPH REFS &middot; ${r.graph.map(esc).join(' · ')}</small>`:'')
      draw()
    }catch(err){error(err)}
  }
  if($('#workspaceask'))$('#workspaceask').onsubmit=async e=>{
    e.preventDefault()
    const query=e.target.query.value.trim()
    if(!query)return
    e.target.reset()
    workspaceChat.push({role:'user',text:query,at:new Date().toISOString()})
    workspaceTerms=query.toLowerCase().match(/[a-z0-9][a-z0-9_-]{3,}/g)?.slice(0,10)||[]
    render()
    try{
      const result=await api('workspace-chat',{query})
      workspaceTerms=result.terms
      workspaceChat.push({role:'assistant',text:result.answer,citations:result.citations,at:result.at})
      render()
    }catch(err){error(err)}
  }
  if($('#approvalrequest'))$('#approvalrequest').onsubmit=async e=>{
    e.preventDefault()
    const form=new FormData(e.target)
    try{
      await api('approvals/request',{kind:form.get('kind'),actionRef:form.get('actionRef'),title:form.get('title'),detail:form.get('detail'),requestedBy:'operator:web'})
      approvalInbox=await api('approvals')
      render()
    }catch(err){error(err)}
  }
  if($('#steer'))$('#steer').onsubmit=async e=>{
    e.preventDefault()
    const text=e.target.text.value
    e.target.reset()
    await action('steer',{text,source:'ui'})
  }
  if($('#sourcefilter'))$('#sourcefilter').onsubmit=async e=>{
    e.preventDefault()
    atlasSourceQuery=$('#sourceq').value.trim()
    loadSources(atlasSourceQuery,true)
  }
  if($('#search')){$('#search').oninput=tree;tree()}
  if($('#write'))$('#write').onclick=()=>editNote()
  if($('#edit'))$('#edit').onclick=()=>editNote(noteByName(current))
  if($('#symbol')){
    const change=refresh=>action('market',{symbol:$('#symbol').value,window:+$('#window').value,refresh}).then(render)
    $('#symbol').onchange=$('#window').onchange=()=>change(false)
    $('#refresh').onclick=()=>{ $('#refresh').disabled=true;change(true) }
  }

  if($('#researchsearch'))$('#researchsearch').onsubmit=async e=>{
   e.preventDefault()
   const q=e.target.q.value.trim()
   try{
    const result=await api(`unification-research?q=${encodeURIComponent(q)}`)
    $('#researchout').innerHTML=researchResultsHtml(result.results)
   }catch(err){error(err)}
  }
  document.querySelectorAll('[data-wwv-geo-region]').forEach(button=>button.onclick=()=>{
   wwvGeoRegion=button.dataset.wwvGeoRegion||'global'
   try{localStorage.setItem('wwv-geo-region',wwvGeoRegion)}catch{}
   render()
  })
  document.querySelectorAll('[data-wwv-geo-kind]').forEach(button=>button.onclick=()=>{
   const kind=button.dataset.wwvGeoKind||'all'
   if(kind==='all')wwvGeoKind='all'
   else{
    const selected=wwvGeoKindSelection()
    if(selected.has(kind))selected.delete(kind)
    else selected.add(kind)
    wwvGeoKind=selected.size?[...selected].join(','):'all'
   }
   try{localStorage.setItem('wwv-geo-kind',wwvGeoKind)}catch{}
   render()
  })
  document.querySelectorAll('[data-wwv-follow-entity]').forEach(button=>button.onclick=()=>{
   wwvGeoFollowEntity(button.dataset.wwvFollowEntity)
  })
  document.querySelectorAll('[data-wwv-release-follow]').forEach(button=>button.onclick=wwvGeoReleaseFollow)
  document.querySelectorAll('[data-wwv-open-entity]').forEach(button=>button.onclick=()=>{
   const entityId=button.dataset.wwvOpenEntity
   const entity=wwvGeoEntityById(entityId)
   if(entity){
    const track=wwvGeoTrackRecord(entityId)
    openWwvEntity(wwvEntityDetail(track?{...entity,track}:entity))
   }else{
    const fallback=wwvGeoTrackFallbackEntity(entityId)
    if(fallback)openWwvEntity(fallback)
   }
  })
  document.querySelectorAll('[data-wwv-geo-plugin]').forEach(button=>button.onclick=()=>{
   const plugin=button.dataset.wwvGeoPlugin||'all'
   if(plugin==='all')wwvGeoPlugin='all'
   else{
    const selected=wwvGeoPluginSelection()
    if(selected.has(plugin))selected.delete(plugin)
    else selected.add(plugin)
    wwvGeoPlugin=selected.size?[...selected].join(','):'all'
   }
   try{localStorage.setItem('wwv-geo-plugin',wwvGeoPlugin)}catch{}
   render()
  })
  const addWwvPlugin=raw=>{
   const plugin=wwvGeoResolvePlugin(raw)||String(raw||'').trim()
   if(!plugin)return
   const selected=wwvGeoPluginSelection()
   selected.add(plugin)
   wwvGeoPlugin=[...selected].join(',')
   try{localStorage.setItem('wwv-geo-plugin',wwvGeoPlugin)}catch{}
   render()
  }
  if($('#wwvgeopluginadd')){
   $('#wwvgeopluginadd').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();addWwvPlugin(e.target.value)}}
   $('#wwvgeopluginadd').onchange=e=>{if(e.target.value.trim())addWwvPlugin(e.target.value)}
  }
  if($('#wwvgeoage'))$('#wwvgeoage').onchange=e=>{
   wwvGeoAge=e.target.value||'all'
   try{localStorage.setItem('wwv-geo-age',wwvGeoAge)}catch{}
   render()
  }
  document.querySelectorAll('[data-wwv-geo-replay]').forEach(button=>button.onclick=()=>{
   wwvGeoPlayback=!wwvGeoPlayback
   if(!wwvGeoPlayback)clearInterval(window.__wwvGeoPlaybackTimer)
   render()
  })
  document.querySelectorAll('[data-wwv-geo-play]').forEach(button=>button.onclick=()=>{
   clearInterval(window.__wwvGeoPlaybackTimer)
   wwvGeoPlayback=true
   if(wwvGeoPlaybackOffset===0)wwvGeoPlaybackOffset=-72
   render()
   window.__wwvGeoPlaybackTimer=setInterval(()=>{
    wwvGeoPlaybackOffset+=2
    if(wwvGeoPlaybackOffset>=0){
     wwvGeoPlaybackOffset=0
     clearInterval(window.__wwvGeoPlaybackTimer)
    }
    render()
   },650)
  })
  if($('#wwvgeoplayback'))$('#wwvgeoplayback').oninput=e=>{
   wwvGeoPlayback=true
   wwvGeoPlaybackOffset=Math.max(-72,Math.min(0,Number(e.target.value)||0))
   clearInterval(window.__wwvGeoPlaybackTimer)
   clearTimeout(window.__wwvGeoPlaybackRenderTimer)
   window.__wwvGeoPlaybackRenderTimer=setTimeout(render,120)
  }
  if($('#wwvgeosearch')){
   $('#wwvgeosearch').oninput=e=>{
    wwvGeoQuery=e.target.value.trim()
    if(wwvGeoQuery!==wwvGeoUpstreamQuery){wwvGeoUpstreamResults=[];wwvGeoUpstreamState='idle';wwvGeoUpstreamError=''}
    try{localStorage.setItem('wwv-geo-query',wwvGeoQuery)}catch{}
    clearTimeout(window.__wwvGeoSearchTimer)
    window.__wwvGeoSearchTimer=setTimeout(render,220)
   }
   $('#wwvgeosearch').onkeydown=async e=>{
    if(e.key!=='Enter')return
    e.preventDefault()
    wwvGeoQuery=e.target.value.trim()
    wwvGeoUpstreamState='loading';wwvGeoUpstreamError='';wwvGeoUpstreamResults=[];render()
    try{
     const result=await fetch(`/wwv/api/v1/entities/search?q=${encodeURIComponent(wwvGeoQuery)}&details=1&limit=12`).then(r=>r.ok?r.json():Promise.reject(Error(`HTTP ${r.status}`)))
     wwvGeoUpstreamResults=result.entities||[]
     wwvGeoUpstreamQuery=wwvGeoQuery
     wwvGeoUpstreamState=wwvGeoUpstreamResults.length?'results':'empty'
    }catch(err){wwvGeoUpstreamState='error';wwvGeoUpstreamError=err.message||'search failed'}
    render()
   }
  }
  document.querySelectorAll('[data-wwv-upstream-index]').forEach(button=>button.onclick=()=>{
   const row=wwvGeoUpstreamResults[Number(button.dataset.wwvUpstreamIndex)]
   if(row)openWwvEntity(wwvUpstreamEntityDetail(row))
  })
  draw()
}
function surface(canvas,{maxDpr=Infinity,willReadFrequently=false}={}){
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio,maxDpr)
  canvas.width=w*d;canvas.height=h*d
  const ctx=canvas.getContext('2d',{willReadFrequently})
  ctx.scale(d,d)
  ctx.font='11px Consolas, monospace'
  return {ctx,w,h}
}
function chart(canvas){
  const {ctx:c,w,h}=surface(canvas,{willReadFrequently:true})
  const points=state.market.points
  const all=points.flatMap(p=>[p.equity,p.benchmark]),lo=Math.min(...all),hi=Math.max(...all)
  const x=i=>i*(w-56)/(points.length-1),y=v=>h-30-(h-56)*(v-lo)/(hi-lo||1)
  c.fillStyle='#90a5aa'
  for(let i=0;i<=4;i++){
    const v=lo+i*(hi-lo)/4
    c.fillText('$'+(v/1000).toFixed(1)+'k',w-47,y(v)+4)
    c.fillText(points[Math.floor(i*(points.length-1)/4)].date.slice(5),Math.max(0,i*(w-56)/4-14),h-5)
    c.fillStyle='#263538';c.fillRect(0,y(v),w-55,1);c.fillStyle='#90a5aa'
  }
  for(const [k,color] of [['benchmark','#efb376'],['equity','#86edc1']]){
    c.beginPath();points.forEach((p,i)=>c.lineTo(x(i),y(p[k])))
    c.strokeStyle=color;c.lineWidth=k==='equity'?2:1.2;c.stroke()
    if(k==='equity'){
      const g=c.createLinearGradient(0,20,0,h)
      g.addColorStop(0,'#63deb738');g.addColorStop(1,'#63deb700')
      c.lineTo(w-56,h-26);c.lineTo(0,h-26);c.fillStyle=g;c.fill()
    }
  }
  const bg=c.getImageData(0,0,canvas.width,canvas.height)
  canvas.onpointermove=e=>{
    c.putImageData(bg,0,0)
    const i=Math.min(points.length-1,Math.max(0,Math.round(e.offsetX/(w-56)*(points.length-1))))
    c.fillStyle='#cce8e6';c.fillRect(x(i),22,1,h-50)
    c.fillText(points[i].date+'    '+usd(points[i].equity)+'  /  '+usd(points[i].benchmark),0,12)
  }
  canvas.onpointerleave=()=>c.putImageData(bg,0,0)
}
function map(canvas){
  const {ctx:c,w,h}=surface(canvas)
  const colors=['#87efc0','#81bdf7','#f7ba7c','#df8c88','#9cc4b8','#ece5ad']
  const groups=[...new Set(graph.nodes.map(n=>n.group))]
  const coords=new Map(),size=Math.min(w,h)
  groups.forEach((group,i)=>{
    const a=i*Math.PI*2/groups.length-.5
    const set=graph.nodes.filter(n=>n.group===group)
    set.forEach((n,j)=>{
      const r=size*.205*Math.sqrt(j/set.length),t=j*2.4
      coords.set(n.id,{...n,x:w*(.5+.255*Math.cos(a))+r*Math.cos(t),y:h*(.5+.24*Math.sin(a))+r*Math.sin(t),color:colors[i%6],degree:0})
    })
  })
  for(const [a,b] of graph.links){
    const p=coords.get(a),q=coords.get(b)
    if(!p||!q)continue
    p.degree++;q.degree++
    c.strokeStyle=p.color+(p.group===q.group?'39':'18')
    c.lineWidth=.7;c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.stroke()
  }
  for(const p of coords.values()){
    c.fillStyle=c.shadowColor=p.color;c.shadowBlur=p.degree>8?12:3
    c.beginPath();c.arc(p.x,p.y,Math.min(6,1.35+Math.sqrt(p.degree)*.59),0,Math.PI*2);c.fill()
  }
  canvas.onpointermove=canvas.onclick=e=>{
    const d=p=>Math.hypot(p.x-e.offsetX,p.y-e.offsetY)
    const p=[...coords.values()].sort((a,b)=>d(a)-d(b))[0]
    if(p)$('#node').textContent=`${p.file} / ${p.label} / ${p.degree} connections`
  }
}
function draw(){
  cancelCanvasAnimations()
  if($('#radar'))playFlow()
  if($('#chart'))chart($('#chart'))
  if($('#network'))map($('#network'))
  if($('#unified'))unified($('#unified'))
  if($('#earthglobe'))paintEarth($('#earthglobe'))
  if($('#wwvminiearth'))paintWwvMiniEarth($('#wwvminiearth'))
  if($('#sources'))loadSources(atlasSourceQuery)
  if($('#mindgraph'))mindgraph($('#mindgraph'))
  if($('#workspacebrain')){
   const workspaceBrain=brain?{...brain,entries:(brain.entries||[]).slice(-180)}:brain
   paintBrain($('#workspacebrain'),workspaceBrain,entry=>{selectedBrainId=entry.id;$('#workspacenote').innerHTML=workspaceNote(entry)},selectedBrainId)
   const selectedEntry=brain?.entries.find(entry=>entry.id===selectedBrainId)||brain?.entries.at(-1)
   if(selectedEntry)$('#workspacenote').innerHTML=workspaceNote(selectedEntry)
  }
  if($('#nebulatorus'))paintTorus($('#nebulatorus'))
  if($('#nebulaspiral'))paintSpiral($('#nebulaspiral'))
  document.querySelectorAll('.nebuladay').forEach(el=>el.onclick=()=>{
   const day=(nebulaData?.days||[]).find(item=>item.day===el.dataset.nebuladay)
   if(day)modal(`<h2>PC4 execution day ${esc(day.day)}</h2><div class="approvalmeta"><span>${day.pointCount} fills</span><span>realized P&amp;L ${usd(day.pnlUsd)}</span></div><p>Daily loop aggregates only ledger-derived PC4 fills and realized cashflow; no live autonomy is implied.</p>`)
  })
  if($('#artifactchain'))paintArtifactChain($('#artifactchain'))
  if($('#mindstreamring'))paintMindstream($('#mindstreamring'))
  if($('#strataorbit'))paintStrata($('#strataorbit'))
  if($('#braingraph')){
   document.querySelectorAll('[data-brain-region]').forEach(button=>button.onclick=()=>{brainRegion=button.dataset.brainRegion||'all';render()})
   const filteredBrain=brainRegion==='all'?brain:{...brain,entries:(brain?.entries||[]).filter(entry=>entry.region===brainRegion)}
   paintBrain($('#braingraph'),filteredBrain,entry=>{selectedBrainId=entry.id;$('#braindetail').innerHTML=brainDetail(entry)},selectedBrainId)
   const selectedEntry=filteredBrain?.entries.find(entry=>entry.id===selectedBrainId)||filteredBrain?.entries.at(-1)
   if(selectedEntry)$('#braindetail').innerHTML=brainDetail(selectedEntry)
  }
}
window.onresize=draw
if(new URLSearchParams(location.search).has('bench'))window.__nebulaBench={active:false,set(report){this.active=true;nebulaData=report;render()}}
let commandIndex=0
function commandItems(){
 const destinations=[...document.querySelectorAll('nav button')].map(button=>({label:button.textContent.trim(),view:button.dataset.view,hint:'cockpit'}))
 return [...destinations,{label:'New mission',action:'mission',hint:'bounded agent work'}]
}
function closeCommandPalette(){
 $('#commandpalette').hidden=true
}
function renderCommandPalette(){
 const query=($('#commandinput')?.value||'').trim().toLowerCase()
 const items=commandItems().filter(item=>!query||`${item.label} ${item.view||''} ${item.hint}`.toLowerCase().includes(query))
 commandIndex=Math.min(commandIndex,Math.max(0,items.length-1))
 $('#commandlist').innerHTML=items.map((item,index)=>`<button class="commanditem ${index===commandIndex?'active':''}" data-command-index="${index}" role="option" aria-selected="${index===commandIndex}"><b>${esc(item.label)}</b><small>${esc(item.hint)}${item.view?` · #${esc(item.view.toLowerCase())}`:''}</small></button>`).join('')||'<div class="commandempty">No cockpit or action matches.</div>'
 return items
}
function openCommandPalette(){
 commandIndex=0
 $('#commandpalette').hidden=false
 $('#commandinput').value=''
 renderCommandPalette()
 setTimeout(()=>$('#commandinput').focus(),0)
}
function runCommand(item){
 closeCommandPalette()
 if(item?.action==='mission'){mission();return}
 if(item?.view){
  const hash=item.view==='Overview'?'':`#${item.view.toLowerCase()}`
  if(location.hash===hash){resetViewData();load(true)}
  else location.hash=hash
 }
}

window.onhashchange=()=>{
 const next=viewForHash()
 if(next===view){
  if(next==='Engines'){
   resetViewData()
   load(true)
   scrollTo(0,0)
  }
  return
 }
 view=next
 resetViewData()
 load(true)
 scrollTo(0,0)
}
$('#close').onclick=()=>$('#modal').close()
$('#new').onclick=()=>mission()
document.onkeydown=e=>{
 const editable=e.target?.closest?.('input,textarea,select,[contenteditable]')
 const paletteOpen=!$('#commandpalette').hidden
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
  e.preventDefault()
  paletteOpen?closeCommandPalette():openCommandPalette()
  return
 }
 if(paletteOpen){
  const items=renderCommandPalette()
  if(e.key==='Escape'){e.preventDefault();closeCommandPalette();return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault()
   commandIndex=items.length?(commandIndex+(e.key==='ArrowDown'?1:-1)+items.length)%items.length:0
   renderCommandPalette()
   return
  }
  if(e.key==='Enter'&&items[commandIndex]){
   e.preventDefault()
   runCommand(items[commandIndex])
   return
  }
 }
 const alertRow=!editable?e.target?.closest?.('.alertrow'):null
 if(alertRow&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
  const key=e.key.length===1?e.key.toLowerCase():e.key
  const forward=key==='j'||key==='ArrowDown'
  const backward=key==='k'||key==='ArrowUp'
  if(forward||backward){
   const rows=[...alertRow.parentElement.children].filter(row=>row.classList?.contains('alertrow'))
   const target=rows[rows.indexOf(alertRow)+(forward?1:-1)]
   if(target){
    e.preventDefault()
    target.querySelector('.labelbtn')?.focus()
   }
  }
  const label={c:'true_positive',f:'false_positive',u:'unclear'}[key]
  if(label&&!e.repeat){
   e.preventDefault()
   alertRow.querySelector(`[data-alert-label="${label}"]`)?.click()
  }
 }
 if((e.key==='Enter'||e.key===' ')&&e.target?.dataset?.streamId){
  e.preventDefault()
  openStreamTrace(e.target.dataset.streamId)
 }
 if((e.key==='Enter'||e.key===' ')&&e.target?.dataset?.job){
  e.preventDefault()
  const job=state.jobs.find(j=>j.id===e.target.dataset.job)
  if(job)jobDetail(job)
 }
 if((e.key==='Enter'||e.key===' ')&&e.target?.dataset?.outlet){
  e.preventDefault()
  outletMission(e.target.dataset.outlet)
 }
 if((e.key==='Enter'||e.key===' ')&&e.target?.classList?.contains('pipesvgnode')){
  e.preventDefault()
  const [desk,station]=e.target.dataset.pipeStation.split(':')
  pipelineStationDetail(desk,station)
 }
 if((e.key==='Enter'||e.key===' ')&&e.target?.classList?.contains('pnlreactornode')){
  e.preventDefault()
  pnlReactorDetail(e.target.dataset.pnlCell)
 }
 if((e.key==='Enter'||e.key===' ')&&e.target?.classList?.contains('budgetnode')){
  e.preventDefault()
  budgetModeDetail(e.target.dataset.budgetCell)
 }
 if((e.key==='Enter'||e.key===' ')&&e.target?.classList?.contains('loopnode')){
  e.preventDefault()
  e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))
 }
}
document.querySelector('#commandinput').oninput=()=>{commandIndex=0;renderCommandPalette()}
document.querySelector('#commandpalette').onclick=e=>{
 if(e.target.id==='commandpalette')closeCommandPalette()
 const button=e.target.closest('[data-command-index]')
 if(button){
  const items=renderCommandPalette()
  runCommand(items[+button.dataset.commandIndex])
 }
}
document.onclick=e=>{
  const b=e.target.closest('button,[data-job],[data-outlet],[data-allocation-outlet],[data-note],[data-review-cite],[data-mk],[data-stream-id],[data-pipe-station],[data-pnl-cell],[data-budget-cell],[data-view],[data-track-trip],[data-research-file]')?.dataset
  if(!b)return
  if(b.layer!=null){layers[b.layer]=!layers[b.layer];e.target.classList.toggle('on',layers[b.layer]);$('#unified')?.repaint?.();return}
  if(b.newMission!=null)mission()
  if(b.view){view=b.view;history.replaceState(null,'',view==='Overview'?'/':'#'+view.toLowerCase());resetViewData();load(true);scrollTo(0,0)}
  if(b.earthLayer){earthLayer=b.earthLayer;try{localStorage.setItem('earth-layer',earthLayer)}catch{}render();return}
  if(b.cite){selectedBrainId=b.cite;render();return}
  if(b.workspacePrompt!=null){
   const form=$('#workspaceask'),input=form?.querySelector('input[name="query"]')
   if(form&&input){input.value=workspacePrompts[+b.workspacePrompt]||'';form.requestSubmit()}
   return
  }
  if(b.theory)openTheory(b.theory)
  if(b.atlasEntity!=null)openAtlasEntity(state.desk.events[+b.atlasEntity])
  if(b.streamId)openStreamTrace(b.streamId)
  if(b.entry){
   const entry=(engineData?.evidence?.verdicts||[]).find(row=>row.id===b.entry)
   if(entry)modal(`<h2>Sealed Edge Lab verdict</h2><small>${time(entry.at)} · corpus entry ${esc(entry.id)}</small><pre>${esc(entry.body)}</pre><small>${esc((entry.sourceRefs||[]).join(' · '))}</small>`)
  }
  if(b.expectancyFile)api('expectancy/file-recommendations',{}).then(result=>{
   const requests=result.requests||[]
   const created=requests.filter(row=>row.created).length
   const deduped=requests.length-created
   modal(`<h2>${created?'Expectancy scale review filed':'Expectancy scale review deduped'}</h2><small>${requests.length} positive-expectancy candidate${requests.length===1?'':'s'} · approval-only clamp review boundary</small><p>${created} new approval request${created===1?'':'s'} created${deduped?`; ${deduped} existing pending request${deduped===1?'':'s'} deduped`:''}. No clamp, autonomy, sizing, order, or live-trading change occurred.</p><div class="approvalmeta">${requests.map(row=>`<span>${esc(row.approval?.actionRef||'unavailable')}</span>`).join('')||'<span>no candidates filed</span>'}</div><p class="payloadnote">Review the exact evidence in Approvals before any decision.</p>`)
   load(false)
  }).catch(error)

  if(b.researchFile){
   const sep=b.researchFile.indexOf('|'),kind=b.researchFile.slice(0,sep),path=b.researchFile.slice(sep+1)
   api(`unification-research-file?kind=${encodeURIComponent(kind)}&path=${encodeURIComponent(path)}`).then(file=>{
    modal(`<h2>${esc(file.path)}</h2><small>${esc(file.kind)} · ${esc(file.mtime||'no timestamp')} · replicated public markdown</small><pre>${esc(file.text||'No text replicated.')}</pre><p class="payloadnote">Read-only journal/theory/research evidence. This file does not authorize orders or mutate the live desk.</p>`)
   }).catch(error)
  }
  if(b.trackTrip){
   const trip=(trackRecordData?.attribution?.trips||[]).find(row=>row.id===b.trackTrip)
   if(trip){
    const att=trip.attribution||{}
    const brokerEvidence=value=>value?`<pre>${esc(JSON.stringify(value,null,2))}</pre>`:'<p class="payloadnote">No broker evidence object is attached; this side remains unverified reconstruction.</p>'
    modal(`<h2>${esc(trip.underlying||'UNKNOWN')} ${esc((trip.strategy||'strategy').replaceAll('_',' '))}</h2><small>${esc(trip.theoryId||'no theory')} · ${esc(trip.centerId||'unknown center')} ${esc(trip.mode||'unknown')} · ${trip.brokerVerified?'broker verified':'unverified reconstruction'}</small><div class="approvalmeta"><span class="status ${trip.netPnlUsd>=0?'active':'blocked'}">NET ${esc(usd(trip.netPnlUsd||0))}</span><span>${esc(trip.r||0)}R</span><span>risk ${esc(usd(trip.initialRiskUsd||0))}</span><span>fees ${esc(usd(trip.feesUsd||0))}</span></div><h3>THESIS</h3><p>${esc(trip.thesis||'No thesis text was captured for this reconstruction.')}</p><h3>ECONOMIC RECONSTRUCTION</h3><p><b>${esc(usd(trip.exitProceedsUsd||0))} exit proceeds − ${esc(usd(trip.entryDebitUsd||0))} entry debit − ${esc(usd(trip.feesUsd||0))} fees = ${esc(usd(trip.netPnlUsd||0))}</b>; mark reference ${esc(usd(trip.markValueUsd||0))}. Exit reason: ${esc(trip.exitReason||'unavailable')}.</p><div class="tracechain"><div class="tracechainrow"><b>THESIS</b><small>${esc(usd(att.thesisUsd||0))}</small><em>attributed thesis contribution</em></div><div class="tracechainrow"><b>TIMING</b><small>${esc(usd(att.timingUsd||0))}</small><em>attributed entry-timing contribution</em></div><div class="tracechainrow"><b>EXIT</b><small>${esc(usd(att.exitUsd||0))}</small><em>attributed exit-management contribution</em></div><div class="tracechainrow exactevidence"><b>HAIRCUT</b><small>${esc(usd(att.haircutUsd||0))}</small><em>uncertainty / reconciliation haircut; never hidden</em></div></div><h3>ORDER LINEAGE</h3><div class="approvalmeta"><span>entry ${esc(trip.entryOrderId||'missing')}</span><span>exit ${esc(trip.exitOrderId||'missing')}</span><span>${esc(trip.openedAt||'unknown open')} → ${esc(trip.closedAt||'unknown close')}</span></div><h3>BROKER EVIDENCE</h3><h4>ENTRY</h4>${brokerEvidence(trip.brokerEvidence?.entry)}<h4>EXIT</h4>${brokerEvidence(trip.brokerEvidence?.exit)}<p class="payloadnote">${esc(trip.evidence||'Reconstructed audit evidence.')} This inspection is read-only and does not validate promotion, scale-up, or future trading authority.</p>`)
   }
  }
  if(b.allocationOutlet){
   const row=(engineData?.allocation?.rows||[]).find(item=>item.outletId===b.allocationOutlet)
   if(row)modal(`<h2>${esc(row.name)}</h2><small>${esc(row.outletId)} · ${esc(row.centerId)} · ${esc(row.status||'unknown')}</small><div class="approvalmeta"><span>${(Number(row.share||0)*100).toFixed(1)}% agent-time share</span><span>EV score ${esc(row.expectedValue)}</span><span>${esc(row.gateProgress)} gate progress</span></div><p><b>Allocation rationale</b> ${esc(row.rationale||'unavailable')}</p><p><b>Gate</b> ${esc(row.gate||'unavailable')}</p><p><b>Cost truth</b> fixed ${usd(row.fixedCost||0)} · current-month ledger ${usd(row.ledgerCost||0)} · denominator ${usd(row.costBasis||0)}</p>${row.overrideMultiplier!==1?`<p><b>Operator override</b> ×${esc(row.overrideMultiplier)} — ${esc(row.overrideReason||'no reason recorded')}</p>`:''}<p class="payloadnote">This allocates agent attention only; it does not authorize spending, publishing, live trading, or clamp changes.</p>`)
  }
  if(b.planProof!==undefined)planProofDetail(+b.planProof)
  if(b.planTask){
  const task=((engineData?.plan||missionPlanData)?.tasks||[]).find(row=>row.id===b.planTask)
   if(task){
    const proofs=(planEvidenceData?.artifacts||[]).filter(artifact=>artifact.id===task.id)
    const proofHtml=proofs.length?`<h3>MACHINE PROOF ARTIFACTS</h3><div class="tracechain">${proofs.map(artifact=>`<div class="tracechainrow ${artifact.status==='passing'?'exactevidence':''}"><b>${esc(artifact.file)} · ${esc(artifact.status)}</b><small>${artifact.generatedAt?esc(new Date(artifact.generatedAt).toLocaleString()):'no timestamp'}${artifact.passed!==undefined?` · ${artifact.passed}/${artifact.total??'—'} checks`:''}</small><em>${(artifact.highlights||[]).map(esc).join(' · ')||'summary only'}</em></div>`).join('')}</div>`:'<h3>MACHINE PROOF ARTIFACTS</h3><p class="payloadnote">No machine evidence artifact is currently linked to this gate in the local runtime proof vault.</p>'
    modal(`<h2>${esc(task.id)} — ${esc(task.title)}</h2><small>${esc(task.pri)} · ${esc(task.status)} · ${esc(task.repo)}</small><p><b>Acceptance:</b> ${esc(task.accept)}</p>${task.status==='human_required'?'<p><a class="tag layer on" href="#approvals">OPEN PREPARED DECISION PACKET</a></p>':''}<p><b>Dependencies:</b> ${esc((task.deps||[]).join(', ')||'none')}${task.blockedBy?.length?` · incomplete: ${esc(task.blockedBy.join(', '))}`:''}</p>${proofHtml}<pre>${esc(task.notes||'No implementation evidence recorded yet.')}</pre>`)
   }
  }
  if(b.reviewCite)api(`corpus-entry/${encodeURIComponent(b.reviewCite)}`).then(({entry})=>{
   if(entry)modal(`<h2>Sealed business-review citation</h2><small>${time(entry.at)} · corpus entry ${esc(entry.id)}</small><pre>${esc(entry.body)}</pre><small>${esc((entry.sourceRefs||[]).join(' · '))}</small><p class="payloadnote">Read-only verified memory evidence. This citation does not authorize any action.</p>`)
  }).catch(error)
  if(b.letterFile)api('letter/file',{force:true}).then(result=>{
   const approval=result.approval
   modal(`<h2>${result.created?'Vigil publish review filed':'Vigil publish review already exists'}</h2><small>${esc(approval?.title||letterPreviewData?.week||'Vigil Letter')} · approval-gated publication boundary</small><p>${result.created?'The current draft was filed into the approval inbox as a publish-review request.':'A non-expired approval request for this week already exists, so the request was deduped rather than duplicated.'} No send, publication, spend, or trade occurred.</p><div class="approvalmeta"><span>status ${esc(approval?.status||'unknown')}</span><span>autoSend false</span><span>action ${esc(approval?.actionRef||'unavailable')}</span></div><p class="payloadnote">Review the exact markdown in Approvals before any publication decision.</p>`)
   load(false)
  }).catch(error)
  if(b.job)jobDetail(state.jobs.find(j=>j.id===b.job))
  if(b.outlet)outletMission(b.outlet)
  if(b.pipeStation){const [desk,station]=b.pipeStation.split(':');pipelineStationDetail(desk,station);return}
  if(b.pnlCell){pnlReactorDetail(b.pnlCell);return}
  if(b.budgetCell){budgetModeDetail(b.budgetCell);return}
  if(b.migrationReview){
   const scope=b.migrationReview
   const execution=scope==='execution-control-plane'
   const actionRef=`migration-cutover:${scope}`
   api('approvals/request',{
    kind:'migration-cutover',
    actionRef,
    title:execution?'Execution control-plane migration review':'Limited control-plane promotion review',
    detail:execution?'Review whether broker execution authority may migrate during a future market-closed rehearsed window. Approval is decision evidence only; it does not promote authority.':'Review whether non-broker observability, backup, cockpit, and process-control authority may be promoted in a future verified implementation. Approval is decision evidence only; broker mutation remains in WWV.',
    payload:{scope,decisionPacket:'docs/unification-live-cutover-decision.md',notPromotion:true,evidenceOnly:true,productionControlEnabled:false,requiredStatements:['active-cash instructions do not waive sizing truth reconciliation or evidence gates','scanner theory and quant outputs are evidence not order authority','control-plane failure freezes new risk rather than blind-liquidating','exactly one broker writer is mandatory','automation enablement is separate from dashboard migration']},
    requestedBy:'operator:web'
   }).then(result=>{
    const approval=result.approval
    modal(`<h2>${result.created?'Migration review filed':'Migration review deduped'}</h2><small>${esc(approval?.title||'migration review')} · approval-inbox decision boundary</small><p>${result.created?'The migration decision request was filed.':'A pending non-expired request with this exact action reference and packet hash already exists.'} No control-plane, broker, autonomy, process, or execution authority changed. The request is bound to the current decision-packet content hash.</p><div class="approvalmeta"><span>status ${esc(approval?.status||'unknown')}</span><span>${esc(actionRef)}</span><span>expires ${time(approval?.expiresAt)}</span></div><p class="payloadnote">Open Approvals to approve or reject after reading the decision packet. Any future executor must require this exact unexpired approval.</p>`)
    load(false)
   }).catch(error)
  }
  if(b.controlTask){
   const kind=b.controlTask==='evidence'?'evidence':b.controlTask==='backup'?'backup':b.controlTask==='refresh'?'refresh':b.controlTask==='rotate'?'rotate':b.controlTask==='restartwatch'?'restartwatch':'research'
   const research=kind==='research'
   const backup=kind==='backup'
   const refresh=kind==='refresh'
   const rotate=kind==='rotate'
   const restartwatch=kind==='restartwatch'
   const actionName=research?'create-research-task':backup?'export-backup':refresh?'refresh-desk-snapshot':rotate?'rotate-log':restartwatch?'restart-observational-watcher':'create-evidence-task'
   const component=research?'mailbox-orchestration':backup?'backup-archive':refresh?'desk-sync':rotate?'log-continuity':restartwatch?'observational-watcher':'artifact-evidence'
   const title=research?'Review unified migration evidence':'Verify unified dashboard evidence'
   const brief=research?'Inspect current unified dashboard evidence, migration inventory, reconciliation, and backup continuity. Write a concise research note identifying missing safety gates and evidence conflicts.':'Verify current unified dashboard evidence endpoints, watcher freshness, reconciliation, backup continuity, and repository parity. Return explicit pass fail counts with stale or missing states named.'
   const uid=(crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2)).replace(/[^a-zA-Z0-9-]/g,'').slice(0,24)
   const now=new Date()
   const payload={
    schemaVersion:1,
    id:`req-${kind}-${uid}`,
    at:now.toISOString(),
    centerId:'bliss-unified-dashboard',
    mode:'live',
    source:'operator-web',
    sourceRef:'unified-dashboard-control-task',
    action:actionName,
    actor:{kind:'operator',id:'operator:web'},
    target:{system:(backup||refresh||rotate||restartwatch)?'wwv-observability':'bliss-cockpit',component},
    idempotencyKey:`dashboard-${kind}-${uid}`,
    approvalState:'approved',
    expiresAt:new Date(now.getTime()+5*60000).toISOString(),
    parameters:(backup||refresh||rotate||restartwatch)?{approvalId:b.approvalId}:{approvalId:b.approvalId,title,brief,deliverable:research?'research-note':'verification-artifact'}
   }
   api('control-plane/execute',payload).then(result=>{
    modal(`<h2>Bounded control task ${esc(result.status||'unknown')}</h2><small>${esc(actionName)} · approval-gated non-broker execution</small><div class="approvalmeta"><span>${esc(result.id||'no result id')}</span><span>${esc(result.error||'no execution error')}</span></div><p>${result.status==='succeeded'?'The bounded action completed once and sealed into corpus evidence.':'No task was executed unless the result explicitly says succeeded; inspect the durable result row before retrying.'}</p><pre>${esc((result.evidenceRefs||[]).join('\n')||'No evidence refs returned.')}</pre><p class="payloadnote">This is bounded mailbox/evidence/backup/observability-refresh/log-maintenance/single-watcher-restart orchestration only. It does not promote broad process control, live trading, restore authority, or execution migration.</p>`)
    load(false)
   }).catch(error)
  }
  if(b.decisionPacket){
   api('migration-decision-packet').then(result=>{
    const hashMatches=b.decisionPacket!=='unbound'&&result.sha256===b.decisionPacket
    modal(`<h2>Exact migration decision packet</h2><small>${esc(result.path)} · sha256 ${esc(result.sha256)} · ${result.bytes} bytes</small><div class="approvalmeta"><span class="status ${hashMatches?'active':'blocked'}">${hashMatches?'hash matches approval request':'hash mismatch or unbound request; do not approve'}</span></div><div class="letterdraft page">${markdown(result.markdown||'')}</div><p class="payloadnote">Reading this packet does not approve anything. Approval must be an explicit operator click in the approval inbox and remains decision evidence only; execution authority is not promoted.</p>`)
   }).catch(error)
  }
  if(b.approve)action('approvals/decide',{id:b.approve,decision:'approved',operator:'operator:web'}).then(async()=>{approvalInbox=await api('approvals');render()})
  if(b.reject)action('approvals/decide',{id:b.reject,decision:'rejected',operator:'operator:web'}).then(async()=>{approvalInbox=await api('approvals');render()})
  if(b.sourceInspect){
   const source=atlasSourceRows.get(b.sourceInspect)
   if(source){
    const entityLine=source.active?`<p><b>${source.entityCount===null?'Entity count unavailable':`${source.entityCount.toLocaleString()} entities in the bounded living-earth sample`}</b> · catalog → ingest → entity substrate → sealed evidence path is active for this source.</p>`:''
    const advice=source.score!==undefined?`<div class="approvalmeta"><span>Activation scout ${source.score} · ${esc(source.recommendation||'inspect-first')}</span></div><p><b>Why surfaced:</b> ${esc((source.reasons||[]).join(' · '))}</p><p><b>Cautions:</b> ${esc((source.cautions||[]).join(' · '))}</p>`:''
    const activation=source.active?'<div class="approvalmeta"><span>ACTIVE · persistent runtime polling enabled</span></div>':`<p>Runtime activation is one-way and persistent: wwv will start polling this source and store the activation for restart. Activate only sources with plausible continuing trading or evidence value; the full catalog remains discoverable without activating tens of thousands of feeds.</p><div class="approvalactions"><button class="primary" data-source-activate="${esc(source.id)}">Activate this source</button></div>`
    modal(`<h2>${esc(source.name)}</h2><small>${esc(source.id)} · ${esc(source.category)} · ${esc(source.format)} · ${esc(source.profile)}</small>${entityLine}${advice}<div class="approvalmeta"><span>${(source.mcpCapabilities||[]).map(esc).join(' · ')||'no declared capabilities'}</span></div>${activation}`)
   }
  }
  if(b.sourceActivate)action('wwv-sources/activate',{id:b.sourceActivate}).then(()=>loadSources(atlasSourceQuery,true)).catch(error)
  if(b.alertPublish)action('atlas-alerts/publish',{alertId:b.alertPublish,requestedBy:'operator:web'}).then(result=>{
   const approval=result.approval
   modal(`<h2>${result.created?'Atlas publish review filed':'Atlas publish review already exists'}</h2><small>${esc(approval?.title||'Atlas alert')} · approval-gated publication boundary</small><p>${result.created?'The alert was filed into the approval inbox as a publish-review request.':'A pending publish approval for this alert already exists, so the request was deduped.'} No webhook delivery or external publication occurred.</p><div class="approvalmeta"><span>status ${esc(approval?.status||'unknown')}</span><span>kind publish</span><span>action ${esc(approval?.actionRef||'unavailable')}</span></div><p class="payloadnote">Only a non-expired approved request can later unlock signed delivery.</p>`)
  }).catch(error)
  if(b.alertDeliver)action('atlas-alerts/deliver',{}).then(result=>{
   modal(`<h2>Atlas delivery ${result.skipped?'not configured':'attempted'}</h2><small>approval-gated signed webhook delivery report</small><div class="approvalmeta"><span>${result.considered||0} considered</span><span>${result.approved||0} approved candidates</span><span>${result.attempted||0} attempted</span><span>${result.delivered||0} delivered</span><span>${result.failed||0} failed</span><span>${result.deferred||0} deferred</span></div><p>${result.skipped?`Delivery was skipped: ${esc(result.reason||'webhook not configured')}.`:'The serialized delivery pass completed with the counts above.'} Unapproved alerts were not sent.</p><p class="payloadnote">Delivery uses HMAC signatures and never uses this control to bypass approval state.</p>`)
   api('atlas-alerts-cockpit').then(data=>{atlasAlertData=data;render()}).catch(()=>{})
  }).catch(error)
  if(b.alertLabel){
   const row=e.target.closest('.alertrow')
   const scope=row?.closest('.auditrows')?'.auditrows':'.alertrows:not(.auditrows)'
   const nextAlert=row?.nextElementSibling?.dataset?.alertRow
   action('atlas-alerts/label',{alertId:b.alertId,label:b.alertLabel,operator:'operator:web'}).then(async()=>{
    atlasAlertData=await api('atlas-alerts-cockpit')
    render()
    const rows=[...document.querySelectorAll(`${scope} [data-alert-row]`)]
    const nextRow=rows.find(item=>item.dataset.alertRow===nextAlert)||rows[0]
    nextRow?.querySelector('.labelbtn')?.focus({preventScroll:true})
   }).catch(error)
  }
  if(b.action)action(b.action,{}).then(render)
  if(b.note!=null){current=b.note;render();if(innerWidth<760)$('.reader').scrollIntoView()}
  if(b.mk!=null){mindhidden.has(b.mk)?mindhidden.delete(b.mk):mindhidden.add(b.mk);e.target.classList.toggle('off');mindrepaint?.();return}
  if(b.mind!=null){
    const n=noteByName(b.mind)
    if(!n)return
    mindsel=n.name
    $('#mindnote').innerHTML=`<div class="row"><small>${n.kind} / ${esc(n.name)}.md</small><a href="${esc(n.uri)}">Obsidian &#8599;</a></div>
      <div class="page">${markdown(n.text)}</div><h3>Linked</h3><div class="refs grouped">${[...n.links,...n.back].length?refsGrouped([...n.links,...n.back]):'<p>None</p>'}</div>`
    draw()
  }
}
await load()
setInterval(()=>{if(!document.hidden&&!$('#modal').open&&document.activeElement!==$('#search'))load(false)},5000)
