import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {rows} from './ledger/index.mjs'
import {summarizeTrips} from './ledger/attribution.mjs'
import {packRecall} from './corpus/recall.mjs'
import {requestApproval} from './approvals.mjs'

const operatingKinds=new Set(['pnl','rebate','fee'])
const money=value=>Math.round((Number(value)||0)*100)/100
const fmt=value=>`${Number(value)<0?'-':''}$${Math.abs(Number(value)||0).toFixed(2)}`

export function reviewMonthFor(now=new Date()){
 return new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)-864e5).toISOString().slice(0,7)
}

export function monthTrips(attribution,month){
 const trips=(attribution?.trips||[]).filter(trip=>String(trip.closedAt||'').startsWith(month))
 return {...(attribution||{}),trips,summary:summarizeTrips(trips)}
}

export function monthlyCenterPnl(db,month){
 const canonical=new Map()
 for(const center of rows(db,'centers')){
  const id=String(center.id).toUpperCase()
  if(!canonical.has(id)||center.id===id)canonical.set(id,{...center,id})
 }
 const centers=[...canonical.values()]
 const cashflows=rows(db,'cashflows').filter(row=>String(row.occurred_at||'').startsWith(month))
 const currencies=[...new Set(['USD',...cashflows.map(row=>row.currency||'USD')])]
 const entries=[]
 for(const center of centers)for(const mode of ['paper','live'])for(const currency of currencies){
  const relevant=cashflows.filter(row=>String(row.center_id).toUpperCase()===String(center.id).toUpperCase()&&row.mode===mode&&(row.currency||'USD')===currency&&operatingKinds.has(row.kind))
  const revenue=money(relevant.filter(row=>row.amount>0).reduce((sum,row)=>sum+Number(row.amount),0))
  const cost=money(relevant.filter(row=>row.amount<0).reduce((sum,row)=>sum+Math.abs(Number(row.amount)),0))
  entries.push({centerId:center.id,centerName:center.name,month,mode,currency,revenue,cost,net:money(revenue-cost),cashflowCount:relevant.length,reconciles:money(revenue-cost)===money(relevant.reduce((sum,row)=>sum+Number(row.amount),0))})
 }
 return entries
}

function citationsFor(entries,query){
 if(!entries?.length)return []
 const packed=packRecall(entries,query,500)
 const citations=packed.citations.length?packed.citations:entries.slice(-3).map(entry=>entry.id)
 return citations.slice(0,4)
}

export function businessReview({db=null,pnl=null,allocation,attribution,expectancy,entries=[],now=new Date()}={}){
 const month=reviewMonthFor(now)
 const centers=db?monthlyCenterPnl(db,month):(pnl?.entries||[])
 const verdicts=expectancy?.verdicts||[]
 const recommendations=[]
 for(const verdict of verdicts.filter(item=>item.promotionRecommended)){
  recommendations.push({action:'scale-review',centerId:verdict.centerId,title:`Review scale-up: ${verdict.centerId} ${verdict.strategy}`,reason:`positive expectancy mean R ${verdict.meanR}, 90% CI [${verdict.ci90R.join(', ')}]`,verdict,autoApply:false})
 }
 for(const center of centers.filter(item=>item.cost>=50&&item.net<0)){
  recommendations.push({action:'kill-review',centerId:center.centerId,title:`Review kill/pause: ${center.centerId}`,reason:`${month} ${center.mode} ${center.currency} cost ${fmt(center.cost)} exceeded revenue ${fmt(center.revenue)}; net ${fmt(center.net)}`,center,autoApply:false})
 }
 const citations=citationsFor(entries,`${month} business review center pnl allocation expectancy scale kill`)
 return {month,generatedAt:now.toISOString(),centers,allocation,attribution,expectancy,recommendations,citations}
}

export function businessReviewMarkdown(review){
 const centerRows=review.centers.map(center=>`| ${center.centerId} | ${center.centerName||''} | ${center.mode} | ${center.currency} | ${fmt(center.revenue)} | ${fmt(center.cost)} | ${fmt(center.net)} | ${center.cashflowCount} |`).join('\n')
 const allocationRows=(review.allocation?.rows||[]).map(row=>`| ${row.outletId} | ${row.centerId} | ${(row.share*100).toFixed(1)}% | ${row.gate} |`).join('\n')
 const recommendations=review.recommendations.length?review.recommendations.map(item=>`- **${item.action}** ${item.title} — ${item.reason} (approval-gated; autoApply=false)`).join('\n'):'- No scale or kill recommendation crossed the deterministic review gates.'
 const citations=review.citations.map(id=>`[entry:${id}]`).join(' ')
 const summary=review.attribution?.summary||{}
 return `<!-- business-review-month:${review.month} -->\n# Monthly business review — ${review.month}\n\nGenerated ${review.generatedAt}. Evidence citations: ${citations||'none available'}\n\n## Center P&L\n\n| Center | Name | Mode | Currency | Revenue | Cost | Net | Cashflows |\n|---|---|---|---:|---:|---:|---:|\n${centerRows||'| — | No centers | $0.00 | $0.00 | $0.00 | 0 |'}\n\n## Gates and allocation\n\n| Outlet | Center | Agent-time share | Gate |\n|---|---:|---:|---|\n${allocationRows||'| — | — | 0% | No allocation rows |'}\n\n## Trading evidence\n\nReconstructed round trips: ${summary.count||0}; wins ${summary.wins||0}; losses ${summary.losses||0}; net ${fmt(summary.netPnlUsd||0)}; mean ${summary.meanR||0}R. These figures remain mode-labeled and do not prove a live edge.\n\n## Kill / scale recommendations\n\n${recommendations}\n\nRecommendations are review prompts only. They never spend, publish, trade, raise clamps or stop a desk without an operator approval decision.\n`
}

export function reviewApprovalPayload(review,recommendation){
 const discriminator=String(recommendation.verdict?.strategy||`${recommendation.center?.mode||'center'}-${recommendation.center?.currency||''}`).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80)||'review'
 return {
  kind:'clamp-change',
  actionRef:`business-review:${review.month}:${recommendation.centerId}:${recommendation.action}:${discriminator}`,
  title:recommendation.title,
  detail:`${recommendation.reason}. This monthly business-review recommendation is a prompt for operator review only; no cap, autonomy, publication or runtime state is changed automatically.`,
  payload:{month:review.month,...recommendation,autoApply:false}
 }
}

export function fileBusinessReview(file,approvalFile,corpusDir,review,{now=new Date(),force=false}={}){
 if(!force&&now.getUTCDate()!==1)return {created:false,skipped:'not-first-of-month'}
 mkdirSync(dirname(file),{recursive:true})
 writeFileSync(file+'.tmp',businessReviewMarkdown(review))
 renameSync(file+'.tmp',file)
 const requests=review.recommendations.map(recommendation=>requestApproval(approvalFile,corpusDir,reviewApprovalPayload(review,recommendation),{now}))
 return {created:true,file,month:review.month,requests}
}

export function readBusinessReviewMarker(file){
 return existsSync(file)?readFileSync(file,'utf8').match(/^<!-- business-review-month:(\d{4}-\d{2}) -->/m)?.[1]||null:null
}
