#!/usr/bin/env node
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {loadQuota,withinMarketHours} from '../quota.mjs'

export function quotaEvidence(quota,{now=new Date(),timeZone='America/New_York'}={}){
 const events=(quota.events||[]).filter(event=>event?.kind==='cycle'&&event.at&&event.day&&event.cycle)
 const days=Object.entries(quota.days||{}).sort(([left],[right])=>left.localeCompare(right))
 const cap=Number(quota.dailyUnitCap||0)
 const capReachedDays=days.filter(([,day])=>Number(day.units||0)>=cap).map(([day])=>day)
 const exceededDays=days.filter(([,day])=>Number(day.units||0)>cap).map(([day])=>day)
 const violations=[]
 for(const event of events){
  const at=new Date(event.at)
  if(Number.isNaN(+at))violations.push({kind:'invalid-event-time',event})
  else if(event.cycle!=='offhours-wake'&&!event.manual&&!withinMarketHours(at,timeZone))violations.push({kind:'automatic-cycle-outside-market-hours',cycle:event.cycle,at:event.at,day:event.day})
  if(!Number.isFinite(Number(event.units))||Number(event.units)<0)violations.push({kind:'invalid-cycle-units',cycle:event.cycle,at:event.at,day:event.day})
  if(event.cycle==='offhours-wake'&&Number(event.units)!==0)violations.push({kind:'offhours-wake-spent-units',at:event.at,day:event.day,units:event.units})
  if(event.cycle==='offhours-wake'&&!Number.isNaN(+at)&&withinMarketHours(at,timeZone))violations.push({kind:'offhours-wake-inside-market-hours',at:event.at,day:event.day})
 }
 const coverage=[]
 let legacyCycles=0
 let negativeCycleMismatch=false
 for(const [day,row] of days){
  for(const [cycle,count] of Object.entries(row.cycles||{})){
   const eventCount=events.filter(event=>event.day===day&&event.cycle===cycle).length
   const legacy=Number(count||0)-eventCount
   legacyCycles+=Math.max(0,legacy)
   if(legacy<0)negativeCycleMismatch=true
   coverage.push({day,cycle,recorded:Number(count||0),events:eventCount,legacyBeforeEventLog:Math.max(0,legacy)})
  }
 }
 const firstEventAt=events.map(event=>event.at).sort()[0]||null
 const latestEventAt=events.map(event=>event.at).sort().at(-1)||null
 const observedDays=days.length
 const thirtyDaysObserved=observedDays>=30
 return {
  generatedAt:now.toISOString(),
  firstEventAt,
  latestEventAt,
  observedDays,
  cycleEvents:events.length,
  legacyCyclesBeforeEventLog:legacyCycles,
  budgetFileUpdatedEveryCycle:!negativeCycleMismatch,
  eventLogCompleteSince:firstEventAt,
  automaticMarketHoursViolations:violations,
  capReachedDays,
  exceededDays,
  zeroQuotaExhaustionSoFar:capReachedDays.length===0,
  acceptance:{
   thirtyDaysObserved,
   zeroExhaustion30d:thirtyDaysObserved&&capReachedDays.length===0&&violations.length===0&&!negativeCycleMismatch,
   status:thirtyDaysObserved?'evidence-window-complete':'insufficient-history'
  },
  coverage
 }
}

export function writeQuotaEvidence(quotaFile='runtime/quota.json',outFile='runtime/m2-10-quota-evidence.json'){
 const evidence=quotaEvidence(loadQuota(quotaFile))
 evidence.quotaFileExists=existsSync(quotaFile)
 evidence.acceptance.zeroExhaustion30d=evidence.acceptance.zeroExhaustion30d&&evidence.quotaFileExists
 mkdirSync(dirname(outFile),{recursive:true})
 writeFileSync(outFile,JSON.stringify(evidence,null,2)+'\n')
 return evidence
}

if(import.meta.url===`file://${process.argv[1]}`){
 const evidence=writeQuotaEvidence(process.argv[2]||'runtime/quota.json',process.argv[3]||'runtime/m2-10-quota-evidence.json')
 console.log(JSON.stringify({status:evidence.acceptance.status,cycleEvents:evidence.cycleEvents,observedDays:evidence.observedDays,zeroQuotaExhaustionSoFar:evidence.zeroQuotaExhaustionSoFar,violations:evidence.automaticMarketHoursViolations.length},null,2))
}
