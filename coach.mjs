import {createHash} from 'node:crypto'
import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {runEdgeLab} from './edge-lab/harness.mjs'
import {kalshiMakerAdapter,optionSpreadAdapter,spyMomentumAdapter} from './edge-lab/strategies.mjs'

const money=value=>Math.round((Number(value)||0)*100)/100
const stat=value=>Math.round((Number(value)||0)*10000)/10000
const adapterFactories={'kalshi-maker':kalshiMakerAdapter,'options-spread':optionSpreadAdapter,'spy-rules':spyMomentumAdapter}

export function mineSetupPatterns(trips,{minTrades=2}={}){
 const groups=new Map()
 for(const trip of trips||[]){
  if(trip?.brokerVerified===false)continue
  if(!trip?.underlying||!trip?.strategy)continue
  const setup=`${trip.underlying} ${String(trip.strategy).replaceAll('_',' ')}`
  if(!groups.has(setup))groups.set(setup,[])
  groups.get(setup).push(trip)
 }
 return [...groups.entries()].map(([setup,rows])=>{
  const count=rows.length
  const netPnlUsd=money(rows.reduce((sum,trip)=>sum+Number(trip.netPnlUsd||0),0))
  const meanR=stat(rows.reduce((sum,trip)=>sum+Number(trip.r||0),0)/Math.max(1,count))
  const attribution=['thesis','timing','exit','haircut'].reduce((acc,key)=>(
   acc[key+'Usd']=money(rows.reduce((sum,trip)=>sum+Number(trip.attribution?.[key+'Usd']||0),0)),acc
  ),{})
  return {
   setup,
   underlying:rows[0].underlying,
   strategy:rows[0].strategy,
   centerId:rows[0].centerId||'PC3',
   tradeCount:count,
   wins:rows.filter(trip=>trip.outcome==='win').length,
   losses:rows.filter(trip=>trip.outcome==='loss').length,
   netPnlUsd,
   meanR,
   attribution,
   sufficient:count>=minTrades
  }
 }).sort((a,b)=>a.meanR-b.meanR||b.tradeCount-a.tradeCount||a.setup.localeCompare(b.setup))
}

function isoWeek(date){
 const at=new Date(date)
 const day=new Date(Date.UTC(at.getUTCFullYear(),at.getUTCMonth(),at.getUTCDate()))
 const weekday=(day.getUTCDay()+6)%7
 day.setUTCDate(day.getUTCDate()-weekday+3)
 const firstThursday=new Date(Date.UTC(day.getUTCFullYear(),0,4))
 const firstWeekday=(firstThursday.getUTCDay()+6)%7
 firstThursday.setUTCDate(firstThursday.getUTCDate()-firstWeekday+3)
 const week=1+Math.round((day-firstThursday)/(7*864e5))
 return `${day.getUTCFullYear()}-W${String(week).padStart(2,'0')}`
}

function adapterIdFor(pattern){
 const text=`${pattern.underlying} ${pattern.strategy}`.toLowerCase().replaceAll('_',' ')
 if(/maker|kalshi|binary/.test(text)||pattern.centerId==='PC4')return 'kalshi-maker'
 if(/stock|shares|momentum|spy rule|spy rules/.test(text))return 'spy-rules'
 return 'options-spread'
}

function genomePatchFor(adapterId,pattern){
 const tightening=pattern.meanR<0
 if(adapterId==='kalshi-maker')return {minEdge:Number((.03+(tightening?.02:.01)).toFixed(3))}
 if(adapterId==='spy-rules')return {lookback:tightening?7:6,threshold:tightening?.015:.012}
 return {ivMultiple:tightening?1.25:1.1,maxSpreadPct:tightening?.012:.016}
}

export function proposeCoachExperiment(attribution,{now=new Date(),minTrades=2}={}){
 const patterns=mineSetupPatterns(attribution?.trips,{minTrades})
 const candidates=patterns.filter(pattern=>pattern.sufficient)
 if(!candidates.length)return {status:'insufficient-evidence',patterns,proposal:null}
 const negative=candidates.filter(pattern=>pattern.meanR<0).sort((a,b)=>a.meanR-b.meanR||b.tradeCount-a.tradeCount||a.setup.localeCompare(b.setup))
 const pattern=(negative[0]||[...candidates].sort((a,b)=>b.meanR-a.meanR||b.tradeCount-a.tradeCount||a.setup.localeCompare(b.setup))[0])
 const adapterId=adapterIdFor(pattern)
 const week=isoWeek(now)
 const id=`coach_${createHash('sha256').update(`${pattern.setup}|${week}|${adapterId}`).digest('hex').slice(0,16)}`
 const action=pattern.meanR<0?'tighten entry selection':'validate whether the positive setup survives a slightly tighter replay'
 const proposal={
  id,
  createdAt:now.toISOString(),
  week,
  setup:pattern.setup,
  underlying:pattern.underlying,
  strategy:pattern.strategy,
  adapterId,
  genomePatch:genomePatchFor(adapterId,pattern),
  hypothesis:`${action} for ${pattern.setup} improves out-of-sample expectancy without hiding the observed journal loss/behavior`,
  baseline:{tradeCount:pattern.tradeCount,netPnlUsd:pattern.netPnlUsd,meanR:pattern.meanR,wins:pattern.wins,losses:pattern.losses,attribution:pattern.attribution},
  autoApply:false,
  status:'proposed'
 }
 return {status:'proposed',patterns,proposal}
}

function normalizeText(value){
 return String(value||'').toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim()
}

function rowUnderlying(row){
 return row?.underlying??row?.symbol??row?.asset??row?.tickerUnderlying
}

function rowMatchesSetup(row,proposal){
 if(!row||typeof row!=='object')return false
 if(normalizeText(rowUnderlying(row))!==normalizeText(proposal.underlying))return false
 const setup=normalizeText(row.setup)
 if(setup){
  if(setup===normalizeText(proposal.setup))return true
  if(setup===normalizeText(proposal.strategy))return true
  return false
 }
 const strategy=normalizeText(row.strategy??row.setupStrategy??row.strategyId)
 return Boolean(strategy)&&strategy===normalizeText(proposal.strategy)
}

export function filterDatasetForProposal(dataset,proposal){
 return (dataset||[]).filter(row=>rowMatchesSetup(row,proposal))
}

export function loadEdgeLabDatasets(dir='runtime/edge-lab',{externalDir=process.env.EDGE_LAB_DATA_DIR||'/edge-data'}={}){
 const datasets={}
 for(const id of Object.keys(adapterFactories)){
  const external=join(externalDir,`${id}.json`)
  const local=join(dir,`${id}.json`)
  const file=existsSync(external)?external:local
  if(!existsSync(file))continue
  const parsed=JSON.parse(readFileSync(file,'utf8'))
  if(Array.isArray(parsed))datasets[id]=parsed
 }
 return datasets
}

export function runCoachExperiment({attribution,datasets,corpusDir='runtime/corpus',vaultDir='vault',now=new Date(),trainFraction=.7}={}){
 const mined=proposeCoachExperiment(attribution,{now})
 if(!mined.proposal)return {...mined,status:'insufficient-evidence'}
 const proposal=mined.proposal
 const factory=adapterFactories[proposal.adapterId]
 if(!factory)return {...mined,status:'unsupported-adapter'}
 const dataset=datasets?.[proposal.adapterId]
 if(!Array.isArray(dataset)||dataset.length<2)return {...mined,status:'missing-dataset',missingDataset:proposal.adapterId}
 const filteredDataset=filterDatasetForProposal(dataset,proposal)
 if(filteredDataset.length<2)return {...mined,status:'missing-setup-dataset',missingDataset:proposal.adapterId,matchedRows:filteredDataset.length}
 const adapter=factory(proposal.genomePatch)
 adapter.incumbent=factory()
 adapter.coachProposalId=proposal.id
 adapter.coachSetup=proposal.setup
 adapter.hypothesis=proposal.hypothesis
 const runId=`${proposal.id}-oos`
 const edgeLab=runEdgeLab({strategies:[adapter],datasets:{[adapter.id]:filteredDataset},corpusDir,vaultDir,at:now.toISOString(),trainFraction,runId})
 return {...mined,status:'tested',proposal:{...proposal,status:'tested'},edgeLab}
}
