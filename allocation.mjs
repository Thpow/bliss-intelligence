import {existsSync,readdirSync,readFileSync,statSync,writeFileSync,mkdirSync,renameSync} from 'node:fs'
import {dirname,join} from 'node:path'

const round=value=>Math.round(value*10000)/10000
const money=value=>Math.round(value*100)/100

export function isoWeek(now=new Date()){
 const date=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()))
 const day=(date.getUTCDay()+6)%7
 date.setUTCDate(date.getUTCDate()-day+3)
 const first=new Date(Date.UTC(date.getUTCFullYear(),0,4))
 const week=1+Math.round(((date-first)/864e5-3+((first.getUTCDay()+6)%7))/7)
 return `${date.getUTCFullYear()}-W${String(week).padStart(2,'0')}`
}

export function readAllocatorOverrides(root='mailbox'){
 const overrides={}
 const files=[]
 for(const dir of ['inbox','archive']){
  const path=join(root,dir)
  if(!existsSync(path))continue
  for(const name of readdirSync(path).filter(name=>name.endsWith('.md'))){
   const file=join(path,name)
   files.push({file,time:statSync(file).mtimeMs})
  }
 }
 for(const {file} of files.sort((a,b)=>a.time-b.time)){
  for(const line of readFileSync(file,'utf8').split('\n')){
   const match=line.trimEnd().match(/^allocator-override:\s*([a-z0-9-]+)\s+(10|\d(?:\.\d+)?)(?:\s+(.+))?$/i)
   if(match)overrides[match[1]]={multiplier:Number(match[2]),reason:match[3]||'operator mailbox override',source:file}
  }
 }
 return overrides
}

function progressFor(outlet){
 const base={armed:.5,holdout:.3,draft:.15}[outlet.status]??.2
 return round(Math.min(.9,base+Math.min(outlet.deliverables||0,4)*.1))
}

export function allocateAgentTime({outlets=[],monthlyCosts=[],overrides={},now=new Date()}={}){
 const month=now.toISOString().slice(0,7)
 const rows=outlets.map(outlet=>{
  const ledgerCost=monthlyCosts.filter(cost=>cost.month===month&&cost.centerId===outlet.centerId).reduce((sum,cost)=>sum+Number(cost.amount||0),0)
  const costBasis=money(Number(outlet.fixed||0)+ledgerCost+1)
  const gateProgress=progressFor(outlet)
  const rawExpectedValue=(Number(outlet.targetMrr||0)*gateProgress)/costBasis
  const expectedValue=round(rawExpectedValue)
  const override=overrides[outlet.id]||overrides[outlet.centerId]
  const multiplier=override?override.multiplier:1
  const rawScore=rawExpectedValue*multiplier
  const score=round(rawScore)
  return {
   outletId:outlet.id,
   centerId:outlet.centerId,
   name:outlet.name,
   targetMrr:outlet.targetMrr,
   gate:outlet.gate,
   status:outlet.status,
   gateProgress,
   fixedCost:Number(outlet.fixed||0),
   ledgerCost:money(ledgerCost),
   costBasis,
   expectedValue,
   rawScore,
   overrideMultiplier:multiplier,
   overrideReason:override?.reason||null,
   score,
   rationale:`${outlet.gate}; (${money(outlet.targetMrr||0)} target MRR × ${gateProgress} gate progress) ÷ $${money(costBasis)} cost basis${override?` × ${multiplier} operator override`:''}`
  }
 })
 const total=rows.reduce((sum,row)=>sum+row.rawScore,0)
 for(const row of rows)row.share=total?round(row.rawScore/total):0
 rows.sort((a,b)=>b.rawScore-a.rawScore||b.targetMrr-a.targetMrr||a.outletId.localeCompare(b.outletId))
 return {week:isoWeek(now),month,generatedAt:now.toISOString(),formula:'share ∝ (target monthly revenue × gate progress) ÷ cost basis; operator multipliers override',rows}
}

export function chooseOutlet(candidates,allocation){
 const byId=new Map((allocation?.rows||[]).map(row=>[row.outletId,row]))
 const scored=candidates.map(candidate=>({candidate,score:byId.has(candidate.id)?byId.get(candidate.id).rawScore:1})).filter(item=>item.score>0)
 return scored.sort((a,b)=>b.score-a.score||b.candidate.targetMrr-a.candidate.targetMrr||a.candidate.id.localeCompare(b.candidate.id))[0]?.candidate||null
}

export function allocationNote(allocation){
 const lines=allocation.rows.map(row=>`| ${row.outletId} | ${row.centerId} | ${(row.share*100).toFixed(1)}% | ${row.score} | ${row.rationale} |`).join('\n')
 return `<!-- allocation-week:${allocation.week} -->\n# Weekly agent-time allocation — ${allocation.week}\n\nGenerated ${allocation.generatedAt}. Formula: \`${allocation.formula}\`. Cost basis includes outlet fixed cost plus current-month ledger cost and a $1 denominator floor. This note allocates agent time only; it does not authorize spending, publishing, live trading or clamp changes.\n\n| Outlet | Center | Agent-time share | EV score | Rationale |\n|---|---:|---:|---:|---|\n${lines}\n\nOperator override format in mailbox notes: \`allocator-override: <outlet-or-center-id> <0-10 multiplier> [reason]\`. Later mailbox notes win.\n`
}

export function writeAllocationNote(file,allocation){
 mkdirSync(dirname(file),{recursive:true})
 writeFileSync(file+'.tmp',allocationNote(allocation))
 renameSync(file+'.tmp',file)
 return {file,week:allocation.week}
}

export function ensureWeeklyAllocationNote(file,allocation,{force=false}={}){
 const marker=`<!-- allocation-week:${allocation.week} -->`
 if(!force&&existsSync(file)&&readFileSync(file,'utf8').startsWith(marker))return {file,week:allocation.week,created:false,deduped:true}
 return {...writeAllocationNote(file,allocation),created:true}
}
