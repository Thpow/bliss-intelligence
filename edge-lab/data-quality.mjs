function finiteNumber(value){
 if(value===null||value===undefined||value==='')return null
 const number=Number(value)
 return Number.isFinite(number)?number:null
}

function positiveNumber(value){
 const number=finiteNumber(value)
 return number!==null&&number>0?number:null
}

function kalshiOutcomeKnown(row){
 const outcome=typeof row?.outcome==='string'?row.outcome.toLowerCase():''
 return typeof row?.settledYes==='boolean'||['yes','no'].includes(outcome)
}

const COVERAGE={
 'kalshi-maker':{
  decisionInput(row){return finiteNumber(row?.yesPrice??row?.price)!==null&&finiteNumber(row?.fairProbability??row?.modelProbability)!==null},
  realizedOutcome:kalshiOutcomeKnown
 },
 'options-spread':{
  decisionInput(row){return finiteNumber(row?.expectedMovePct)!==null&&finiteNumber(row?.atmIvPct??row?.ivPct)!==null&&finiteNumber(row?.spreadPct)!==null},
  realizedOutcome(row){return finiteNumber(row?.returnPct)!==null}
 },
 'vertical-spreads':{
  decisionInput(row){return finiteNumber(row?.signedMomentumPct)!==null&&finiteNumber(row?.rewardRiskRatio)!==null&&finiteNumber(row?.entryCostPctOfWidth)!==null&&['long','short'].includes(row?.direction)},
  realizedOutcome(row){return finiteNumber(row?.returnPct)!==null}
 },
 'spy-rules':{
  decisionInput(row){return positiveNumber(row?.close)!==null},
  realizedOutcome(row,index,rows){return positiveNumber(row?.close)!==null&&positiveNumber(rows[index+1]?.close)!==null},
  outcomeDenominator(rows){return Math.max(0,rows.length-1)}
 }
}

COVERAGE['kalshi-maker-band']=COVERAGE['kalshi-maker']
COVERAGE['kalshi-taker-band']=COVERAGE['kalshi-maker']

function median(values){
 if(!values.length)return null
 const sorted=[...values].sort((left,right)=>left-right)
 const middle=Math.floor(sorted.length/2)
 return sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2
}

function timestampQuality(rows){
 const parsed=rows.map(row=>Date.parse(row?.at))
 const valid=parsed.filter(time=>Number.isFinite(time))
 const counts=new Map()
 for(const time of valid)counts.set(time,(counts.get(time)||0)+1)
 let outOfOrderRows=0,maximumSeen=null
 for(const time of parsed){
  if(!Number.isFinite(time))continue
  if(maximumSeen!==null&&time<maximumSeen)outOfOrderRows++
  maximumSeen=maximumSeen===null?time:Math.max(maximumSeen,time)
 }
 const unique=[...counts.keys()].sort((left,right)=>left-right)
 const gaps=unique.slice(1).map((time,index)=>(time-unique[index])/1000)
 return {
  validRows:valid.length,
  invalidRows:rows.length-valid.length,
  duplicateTimestamps:[...counts.values()].filter(count=>count>1).length,
  duplicateTimestampRows:valid.length-unique.length,
  outOfOrderRows,
  observedIntervals:gaps.length,
  medianGapSeconds:median(gaps),
  largestGapSeconds:gaps.length?Math.max(...gaps):null
 }
}

export function edgeDatasetQuality(rows,{adapterId}={}){
 const input=Array.isArray(rows)?rows:[]
 const coverage=COVERAGE[adapterId]
 let decisionInputRows=0,realizedOutcomeRows=0
 for(const [index,row] of input.entries()){
  if(coverage?.decisionInput?.(row,index,input))decisionInputRows++
  if(coverage?.realizedOutcome?.(row,index,input))realizedOutcomeRows++
 }
 const outcomeDenominator=coverage?.outcomeDenominator?coverage.outcomeDenominator(input):input.length
 return {
  version:'edge-data-quality-v1',
  objectRows:input.filter(row=>row&&typeof row==='object'&&!Array.isArray(row)).length,
  nonObjectRows:input.filter(row=>!(row&&typeof row==='object'&&!Array.isArray(row))).length,
  timestamps:timestampQuality(input),
  coverage:{
   decisionInputRows,
   decisionInputCoverage:input.length?decisionInputRows/input.length:null,
   realizedOutcomeRows,
   realizedOutcomeEligibleRows:outcomeDenominator,
   realizedOutcomeCoverage:outcomeDenominator?realizedOutcomeRows/outcomeDenominator:null
  }
 }
}
