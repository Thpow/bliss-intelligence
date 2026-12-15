const money=value=>Math.round((Number(value)||0)*100)/100

export function gradeTrip(trip){
 if(trip.r>=.35)return 'A'
 if(trip.r>=0)return 'B'
 return 'C'
}

export function coachReview(attribution,expectancy){
 const groups=new Map()
 for(const trip of (attribution?.trips||[]).filter(trip=>trip.brokerVerified!==false)){
  const key=`${trip.underlying} ${trip.strategy}`
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(trip)
 }
 const scored=[...groups.entries()].map(([setup,trips])=>({setup,trips,tradeCount:trips.length,netPnlUsd:money(trips.reduce((sum,trip)=>sum+trip.netPnlUsd,0)),meanR:money(trips.reduce((sum,trip)=>sum+trip.r,0)/Math.max(1,trips.length)),losses:trips.filter(trip=>trip.outcome==='loss').length})).sort((a,b)=>a.meanR-b.meanR)
 const worst=scored.find(item=>item.tradeCount>=2&&item.meanR<0)||scored[0]
 if(!worst)return {proposal:'No closed setup has enough evidence for a coach proposal.',verdict:'insufficient-evidence',autoApply:false}
 const worstStrategy=worst.setup.split(/\s+/).slice(1).join(' ')
 const verdict=expectancy?.verdicts?.find(item=>item.strategy===worstStrategy)
 return {
  proposal:worst.meanR<0?`Pause fresh ${worst.setup} entries until the next replay/theory review explains the negative timing or exit split.`:`Scale ${worst.setup} only through the approval gate after expectancy remains positive.`,
  verdict:`retrospective ${worst.tradeCount} round trips: net ${money(worst.netPnlUsd)}, mean ${worst.meanR}R, losses ${worst.losses}${verdict?`; formal verdict ${verdict.verdict}`:'; no formal expectancy verdict yet'}`,
  setup:worst.setup,
  autoApply:false
 }
}

export function strataReport({attribution,expectancy}={}){
 const trips=(attribution?.trips||[]).map((trip,index)=>({...trip,grade:gradeTrip(trip),orbit:index})).sort((a,b)=>a.grade.localeCompare(b.grade)||a.r-b.r)
 return {generatedAt:new Date().toISOString(),trips,summary:attribution?.summary||{},coach:coachReview({...attribution,trips},expectancy)}
}

export function theoryNote(theoryId,trips){
 const rows=trips.filter(trip=>trip.theoryId===theoryId)
 if(!rows.length)return null
 return `# Theory ${theoryId}\n\n${rows.map(trip=>`- ${trip.closedAt?.slice(0,10)||'undated'} · ${trip.underlying} ${trip.strategy} · grade ${trip.grade} · ${trip.outcome} · net $${money(trip.netPnlUsd).toFixed(2)} · ${trip.r}R · exit: ${trip.exitReason}\n  - evidence: ${trip.evidence}\n  - attribution: thesis $${money(trip.attribution?.thesisUsd).toFixed(2)}, timing $${money(trip.attribution?.timingUsd).toFixed(2)}, exit $${money(trip.attribution?.exitUsd).toFixed(2)}, haircut $${money(trip.attribution?.haircutUsd).toFixed(2)}\n  - thesis: ${trip.thesis||'legacy reconstruction; no explicit thesis text'}`).join('\n')}\n`
}
