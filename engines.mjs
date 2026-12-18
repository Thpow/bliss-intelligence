const money=value=>Math.round((Number(value)||0)*100)/100
const signedMoney=value=>`${Number(value)>0?'+':''}${money(value)}`
const clamp=(value,lo=0,hi=1)=>Math.max(lo,Math.min(hi,value))

const ENGINE_META={
 PC1:{name:'Letter pipeline',engine:'Research → grading → vigil letter',outlets:['signal-brief','risk-memo'],key:'letter'},
 PC2:{name:'Alert precision',engine:'Atlas events → analyst refresh',outlets:['atlas-api'],key:'alerts'},
 PC3:{name:'Desk journal & risk',engine:'Theory → execution → attribution',outlets:['replay-pro'],key:'desk'},
 PC4:{name:'Maker fills & replay',engine:'Crypto quoting → fills → replay',outlets:[],key:'maker'},
 PC5:{name:'Kit distribution',engine:'Desk artifacts → operator adoption',outlets:['desk-kit','shuffle-calc'],key:'kits'}
}

export function outletProgress(outlet){
 const status={draft:.12,holdout:.35,armed:.68,live:1}[outlet.status]??.2
 const delivery=clamp((outlet.deliverables||0)/Math.max(1,outlet.target||1))
 return clamp(status*.72+delivery*.28)
}

export function engineCockpits({outlets=[],pnlEntries=[],allocationRows=[],pipeline={},mindstream={},strata={},nebula={},atlasAlerts={},recorder={},deskSnapshot={},edge={},letter={},plan={},now=new Date()}={}){
 return Object.entries(ENGINE_META).map(([centerId,meta])=>{
  const linked=outlets.filter(outlet=>meta.outlets.includes(outlet.id))
  const allocation=allocationRows.filter(row=>row.centerId===centerId)
  const pnlBuckets=pnlEntries.filter(entry=>String(entry.centerId).toUpperCase()===centerId&&Number(entry.cashflowCount||0)>0).map(entry=>({mode:entry.mode,currency:entry.currency||'USD',net:money(entry.net),revenue:money(entry.revenue),cost:money(entry.cost),cashflowCount:entry.cashflowCount}))
  const net=pnlBuckets.length?money(Math.min(...pnlBuckets.map(entry=>Number(entry.net||0)))):0
  const cost=pnlBuckets.length===1?pnlBuckets[0].cost:0
  const revenue=pnlBuckets.length===1?pnlBuckets[0].revenue:0
  const outletGate=linked.length?linked.reduce((sum,outlet)=>sum+outletProgress(outlet),0)/linked.length:0
  const share=allocation.reduce((sum,row)=>sum+Number(row.share||0),0)
  let activity=0,metric='no runtime evidence',next='Produce the first evidence artifact.',progress=outletGate,edgeTruth=null,edgeTruthDetail=null,economicNet=net,economicTruthDetail='conservative minimum across cash-flow modes'
  if(meta.key==='letter'){
   const graded=(mindstream.events||[]).filter(event=>event.role==='Research'&&String(event.eventId||'').startsWith('pulse:')&&['accepted','review'].includes(event.decision)).length
   const researchCount=(letter.sources?.gradedResearch||[]).length
   const digestCount=Number(letter.sources?.digestBullets||0)
   const theoryCount=Number(letter.sources?.theoryCount||0)
   const hasDraft=!!letter.week&&!!letter.disclaimer
   activity=hasDraft?clamp((researchCount/3)*.5+(digestCount/5)*.25+(theoryCount/10)*.25):clamp(graded/8)
   metric=hasDraft?`${letter.week} draft · ${researchCount} research · ${digestCount} digest · ${theoryCount} theories`:`${graded} graded pulse research events`
   next=hasDraft?researchCount?'Review the sealed draft in Outlets; publication remains operator-gated.':'Run a graded research pulse before the next weekly draft.':graded?'Review the highest-scoring research for the next letter draft.':'Run a research pulse before drafting.'
  }else if(meta.key==='alerts'){
   const precisionRows=atlasAlerts.precision||[]
   const labeled=precisionRows.reduce((sum,row)=>sum+row.truePositive+row.falsePositive,0)
   const shown=precisionRows.reduce((sum,row)=>sum+row.alerts,0)
   const decided=precisionRows.filter(row=>row.precision!==null&&row.precision!==undefined)
   const minPrecision=decided.length?Math.min(...decided.map(row=>row.precision)):null
   const acceptanceRows=precisionRows.filter(row=>row.evidenceState||row.acceptanceMet!==undefined)
   const acceptedTypes=acceptanceRows.filter(row=>row.acceptanceMet).length
   const insufficient=acceptanceRows.filter(row=>!row.acceptanceMet).map(row=>`${row.type} ${row.evidenceState||'unaccepted'}`)
   const hasAcceptanceTruth=acceptanceRows.length>0
   activity=clamp(labeled/30)
   progress=hasAcceptanceTruth?clamp(outletGate*.25+clamp(shown?labeled/shown:0)*.25+clamp(acceptanceRows.length?acceptedTypes/acceptanceRows.length:0)*.4+activity*.1):clamp(outletGate*.25+clamp(shown?labeled/shown:0)*.3+clamp((minPrecision||0)/.7)*.35+activity*.1)
   metric=hasAcceptanceTruth?`M6.3 ${acceptedTypes}/${acceptanceRows.length} types · ${labeled}/${shown} labels · evidence insufficient`:`${labeled}/${shown} alerts labeled · min precision ${minPrecision===null?'—':Math.round(minPrecision*100)+'%'}`
   next=!labeled?'Label real derived Atlas alerts correct/false; do not judge precision from implementation alone.':hasAcceptanceTruth&&insufficient.length?`${insufficient.join(' · ')}; continue the two-week operator-label soak before accepting M6.3.`:minPrecision===null?'Label enough alerts to measure each product type.':minPrecision<.7?'Improve the weakest detector before outreach; approval-gated publishing remains closed.':'Continue the two-week operator-label soak before accepting M6.3.'
  }else if(meta.key==='desk'){
   const count=Number(strata.summary?.count||0)
   const meanR=Number(strata.summary?.meanR||0)
   const openCount=Number(deskSnapshot.openCount||0)
   const openPnlPct=Number(deskSnapshot.openPnlPct||0)
   const inputById=new Map((edge.datasets||[]).map(dataset=>[dataset.id,dataset]))
   const replayLabels={'options-spread':'options','vertical-spreads':'verticals','spy-rules':'SPY'}
   const replayRows=['options-spread','vertical-spreads','spy-rules'].map(id=>{
    const input=inputById.get(id)
    const result=edge.runner?.datasets?.[id]
    const label=replayLabels[id]||id
    if(!result?.verdict)return `${label} unobserved`
    const pending=input?.hash&&result.hash&&input.hash!==result.hash
    const verdict=String(result.verdict).replace('insufficient-evidence','insufficient').replace('research-accepted','accepted')
    return `${label} ${pending?'reeval pending':`${verdict} · ${result.outOfSampleTrades??'—'} OOS`}`
   })
   edgeTruth=replayRows.join(' · ')
   edgeTruthDetail=replayRows.some(row=>row.includes('reeval pending'))?'input changed since the sealed verdict; continuous replay is catching up':'latest directional walk-forward replay truth · no execution authority'
   activity=clamp(count/10+openCount/4)
   progress=clamp(outletGate*.45+(meanR>0?.3:meanR===0?.12:0)+clamp(count/10)*.15+(openCount?.18:0))
   metric=`${count} round trips · mean ${count?meanR:'—'}R · ${openCount} open ${openCount?`(${openPnlPct>=0?'+':''}${Math.round(openPnlPct*10)/10}% unrlzd)`:''}`
   if(!pnlBuckets.length&&count>0&&Number.isFinite(Number(strata.summary?.netPnlUsd))){
    economicNet=money(strata.summary.netPnlUsd)
    economicTruthDetail=`reconstructed track record · ${strata.summary.unverifiedCount??0}/${count||strata.summary.count||0} unverified`
   }
   next=count?meanR>0?'Review scale only through expectancy approval.':'Fix negative expectancy before scaling; inspect attribution splits.':openCount?'Manage the live open book honestly; closed round trips are still required before expectancy or coach conclusions.':'Produce the first closed round trip before judging expectancy.'
  }else if(meta.key==='maker'){
   const count=Number(nebula.summary?.pointCount||0)
   const pnl=Number(nebula.summary?.realizedPnlUsd||0)
   const books=Number(recorder.counts?.book||0)
   const errors=Number(recorder.counts?.error||0)
   const gaps=Number(recorder.gapCount||0)
   const captureAt=Number(recorder.liveCaptureAt||recorder.latestHeartbeatAt||recorder.generatedAt||0)
   const ageSeconds=captureAt?Math.max(0,(now.getTime()/1000)-captureAt):null
   const recorderFresh=ageSeconds!==null&&ageSeconds<150
   const recorderAgeText=ageSeconds===null?'':` (${Math.round(ageSeconds)}s since last cycle)`
   const replay=nebula.edgeVerdict||null
   const replayScore=replay?.verdict==='research-accepted'?.2:replay?.verdict==='insufficient-evidence'?.06:0
   activity=clamp(count/40+books/500)
   progress=clamp((count/40)*.25+(pnl>0?.15:0)+(books?0.15:0)+(recorderFresh?.1:0)+replayScore+outletGate*.05)
   const replayLabel=replay?.verdict?` · M3.2 ${replay.verdict}`:' · M3.2 unobserved'
   const acceptanceWindow=recorder.acceptanceWindow&&typeof recorder.acceptanceWindow==='object'?recorder.acceptanceWindow:null
   const windowGapParts=acceptanceWindow?['heartbeatGapCount','bookGapCount','spotGapCount'].map(key=>Number(acceptanceWindow[key])).filter(Number.isFinite):[]
   const captureGaps=windowGapParts.length===3?windowGapParts.reduce((sum,value)=>sum+value,0):gaps
   const criticalErrors=acceptanceWindow&&Number.isFinite(Number(acceptanceWindow.captureCriticalErrorCount))?Number(acceptanceWindow.captureCriticalErrorCount):errors
   const maintenanceErrors=acceptanceWindow&&Number.isFinite(Number(acceptanceWindow.maintenanceErrorCount))?Number(acceptanceWindow.maintenanceErrorCount):null
   const errorTruth=maintenanceErrors===null?`${errors} errors`:`${criticalErrors} critical · ${maintenanceErrors} maint errors`
   const gapTruth=acceptanceWindow?`${captureGaps} capture gaps (30d)`:`${gaps} heartbeat/book capture gaps`
   const verdictLabel=replay?.verdict?String(replay.verdict).replace('insufficient-evidence','insufficient').replace('research-accepted','accepted'):'unobserved'
   metric=books?`M3.2 ${verdictLabel} · ${count} fills · ${criticalErrors} critical · ${captureGaps} gaps/30d`:`${count} fills · realized ${money(pnl)} USD${replayLabel}`
   if(replay){
    const prospectiveNet=replay.oosNet===null||replay.oosNet===undefined?'—':`${signedMoney(replay.oosNet)}${replay.oosNetUnit?` ${replay.oosNetUnit}`:''}`
    const formationNet=replay.formationNet===null||replay.formationNet===undefined?'—':`${signedMoney(replay.formationNet)}${replay.formationNetUnit?` ${replay.formationNetUnit}`:''}`
    edgeTruth=`prospective ${replay.oosTrades??'—'} · net ${prospectiveNet} · formation ${formationNet}`
    edgeTruthDetail='prospective rows are acceptance-relevant; formation rows are diagnostic-motivated research lead only'
   }
   const evidence=replay?.evidenceGate||{}
   const trades=Number(evidence.trades??replay?.oosTrades)
   const minTrades=Number(evidence.minTrades??30)
   const evidenceText=evidence.status==='insufficient'?Number.isFinite(trades)&&trades>=minTrades?` Trade count satisfied; independent-day evidence is ${evidence.days??'—'}/${evidence.minDays??10} UTC days.`:` Evidence gate ${evidence.trades??replay?.oosTrades??'—'}/${evidence.minTrades??30} trades · ${evidence.days??'—'}/${evidence.minDays??10} independent UTC days.`:''
   next=replay?.verdict==='rejected'?`M3.2 replay rejected; continue recorder capture and model research, with no promotion or execution authority.${evidenceText}`:replay?.verdict==='insufficient-evidence'?`M3.2 positive evidence is not yet sufficient; continue independent-day capture before any acceptance interpretation.${evidenceText}`:replay?.verdict==='research-accepted'?'M3.2 replay is research-accepted only; M3.1 clean-capture completion and operator review still gate any promotion.':count?'Collect more independent 15m windows before any promotion.':books?`Recorder is ${recorderFresh?'fresh':'stale'}${recorderAgeText}; keep the 30-day continuous capture soaking before replay acceptance.`:'Start the recorder/paper replay to produce maker evidence.'
   if(replay?.formationNet!==null&&replay?.formationNet!==undefined)next+=` Formation lead ${signedMoney(replay.formationNet)}${replay.formationNetUnit?` ${replay.formationNetUnit}`:''} is diagnostic-motivated and excluded from acceptance.`
  }else if(meta.key==='kits'){
   const deliverables=linked.reduce((sum,outlet)=>sum+(outlet.deliverables||0),0)
   const kitDeliverables=linked.filter(outlet=>outlet.id==='desk-kit').reduce((sum,outlet)=>sum+(outlet.deliverables||0),0)
   const companionDeliverables=deliverables-kitDeliverables
   const tasks=new Map((plan.tasks||[]).map(task=>[task.id,task]))
   const gateIds=['M5.2','M5.3','M5.5']
   const gateRows=gateIds.map(id=>tasks.get(id)).filter(Boolean)
   const complete=gateRows.filter(task=>task.status==='completed').length
   const openGates=gateRows.filter(task=>task.status!=='completed').map(task=>`${task.id} ${task.status==='human_required'?'human':task.status}`)
   activity=clamp(deliverables/4)
   metric=gateRows.length?`M5 ${complete}/${gateRows.length} · ${kitDeliverables} kit packages · ${companionDeliverables} companion artifacts`:`${deliverables} kit/tool artifacts`
   next=openGates.length?`${openGates.join(' · ')}; validate one operator setup end-to-end before distribution claims.`:deliverables?'Validate one operator setup end-to-end.':'Package the first operator checklist artifact.'
  }
  progress=clamp(progress*.62+activity*.28+clamp(share*2)*.1)
  const state=progress>=.65&&economicNet>=0?'healthy':progress>=.35?'progressing':activity>0?'attention':'idle'
  return {centerId,...meta,outlets:linked,allocationShare:share,net:economicNet,economicTruthDetail,revenue,cost,pnlBuckets,activity,progress,state,metric,next,edgeTruth,edgeTruthDetail,replayVerdict:meta.key==='maker'?nebula.edgeVerdict||null:null,generatedAt:now.toISOString()}
 })
}
