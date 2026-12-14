import {readFileSync} from 'node:fs'
import {loadApprovals,requestApproval} from './approvals.mjs'

export const vigilDisclaimer=`> **Important disclaimer:** The Vigil Letter is for education and research only. It is not investment, legal, accounting or tax advice, and it is not an offer, solicitation or recommendation to buy or sell any security, contract or prediction-market instrument. Trading involves substantial risk of loss. Paper, simulated, replay and backtested results are labeled as such and do not predict live performance. Live-mode records may be incomplete, unconfirmed or revised by broker reconciliation. The operator is responsible for every publication and trading decision.`

function money(value){return `${Number(value)<0?'-':''}$${Math.abs(Number(value)||0).toFixed(2)}`}
function excerpt(text,size=220){
 const clean=String(text||'').replace(/\s+/g,' ').trim()
 return clean.length>size?`${clean.slice(0,size-1)}…`:clean
}
function digestBullets(markdown,limit=5){
 return String(markdown||'').split('\n').filter(line=>line.startsWith('- ')).slice(0,limit)
}
export function weekKey(date){
 const utc=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()))
 const day=(utc.getUTCDay()+6)%7
 utc.setUTCDate(utc.getUTCDate()-day+3)
 const first=new Date(Date.UTC(utc.getUTCFullYear(),0,4))
 const firstDay=(first.getUTCDay()+6)%7
 first.setUTCDate(first.getUTCDate()-firstDay+3)
 const week=1+Math.round((utc-first)/(7*86400000))
 return `${utc.getUTCFullYear()}-W${String(week).padStart(2,'0')}`
}
export function isFriday(date,timeZone='America/New_York'){
 return new Intl.DateTimeFormat('en-US',{timeZone,weekday:'short'}).format(date)==='Fri'
}

function jobTime(job){
 const value=job.finished??job.completedAt??job.created??job.createdAt
 const date=typeof value==='number'?new Date(value):new Date(value||0)
 return Number.isNaN(+date)?null:date
}

export function vigilLetter({jobs=[],digest='',attribution,expectancy,now=new Date()}={}){
 const week=weekKey(now)
 const gradedResearch=jobs.filter(job=>job.role==='Research'&&job.status==='complete'&&job.grade&&weekKey(jobTime(job)||new Date(0))===week).sort((a,b)=>b.grade.score-a.grade.score).slice(0,3)
 const theories=attribution?.trips||[]
 const summary=attribution?.summary||{count:0,wins:0,losses:0,netPnlUsd:0,meanR:0}
 const bullets=digestBullets(digest)
 const markdown=`# Vigil Letter — ${week}

*Draft generated ${now.toISOString()}. Publication requires explicit operator approval.*

## Editor's note

This week's issue is assembled from the sealed mind corpus, graded research jobs, the live signal digest, theory-linked trade attribution and the unified ledger. It is a research draft, not a publication.

## Evidence radar

${gradedResearch.length?gradedResearch.map((job,index)=>`${index+1}. **${excerpt(job.brief,90)}** — grader ${job.grade.score}/10. ${excerpt(job.output,240)}`).join('\n'):'No completed graded research job is available this week.'}

## Signal digest watch

${bullets.length?bullets.join('\n'):'- No digest items captured this week.'}

## Desk track record

Attribution audit: ${summary.count} closed round trips, ${summary.wins} wins / ${summary.losses} losses, net ${money(summary.netPnlUsd)}, mean ${summary.meanR}R. Historical sas records are reconstructed order intents and remain labeled by mode in the unified ledger; unconfirmed records are not represented as broker truth.

## Theory ledger

${theories.length?theories.map(trip=>`- **${trip.theoryId}** (${trip.underlying} ${trip.strategy}): ${trip.outcome}, ${money(trip.netPnlUsd)}, ${trip.r}R; exit: ${trip.exitReason.replaceAll('_',' ')}`).join('\n'):'- No closed theory-linked round trips yet.'}

## Expectancy and risk gates

${expectancy?.verdicts?.length?expectancy.verdicts.map(verdict=>`- ${verdict.centerId} ${verdict.strategy}: ${verdict.verdict}, mean ${verdict.meanR}R, 90% CI [${verdict.ci90R.join(', ')}], ${verdict.tradeCount} trips.`).join('\n'):'- No expectancy verdicts yet.'}

## What we are watching

- Whether new evidence changes the theory ledger rather than merely confirming existing positions.
- Whether any positive expectancy survives out-of-sample evidence and operator review.
- Whether the next graded research cycle produces a falsifiable, evidence-backed setup worth paper validation.

---

${vigilDisclaimer}
`
 return {week,markdown,disclaimer:vigilDisclaimer,generatedAt:now.toISOString(),sources:{gradedResearch:gradedResearch.map(job=>job.id),digestBullets:bullets.length,theoryCount:theories.length}}
}

export function vigilApprovalPayload(letter){
 return {
  kind:'publish',
  actionRef:`vigil-letter:${letter.week}`,
  title:`Publish Vigil Letter ${letter.week}`,
  detail:`Review and approve publication of the weekly Vigil Letter draft. The mandatory disclaimer is embedded at the end. No send occurs without this explicit approval. Generated ${letter.generatedAt}.`,
  payload:{
   week:letter.week,
   generatedAt:letter.generatedAt,
   markdown:letter.markdown,
   disclaimer:letter.disclaimer,
   sources:letter.sources,
   autoSend:false
  }
 }
}

export function fileVigilLetter(approvalFile,corpusDir,letter,{now=new Date(),force=false,timeZone='America/New_York'}={}){
 if(!force&&!isFriday(now,timeZone))return {created:false,skipped:'not-friday'}
 if(!letter.markdown.includes(vigilDisclaimer))throw Error('Vigil Letter disclaimer missing')
 const actionRef=`vigil-letter:${letter.week}`
 const existing=loadApprovals(approvalFile).find(approval=>approval.actionRef===actionRef&&approval.status!=='expired')
 if(existing)return {approval:existing,created:false,deduped:true}
 return requestApproval(approvalFile,corpusDir,vigilApprovalPayload(letter),{now})
}
