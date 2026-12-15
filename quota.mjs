import {existsSync,readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs'
import {dirname} from 'node:path'

const DAY=864e5

export function dayKey(date=new Date(),timeZone='America/New_York'){
 return new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(date)
}

export function marketMinute(date=new Date(),timeZone='America/New_York'){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone,weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(date)
 const values=Object.fromEntries(parts.map(part=>[part.type,part.value]))
 return {weekday:values.weekday,minute:Number(values.hour)*60+Number(values.minute)}
}

export function withinMarketHours(date=new Date(),timeZone='America/New_York'){
 const {weekday,minute}=marketMinute(date,timeZone)
 return !['Sat','Sun'].includes(weekday)&&minute>=9*60&&minute<=16*60+15
}

export function loadQuota(file='runtime/quota.json'){
 if(!existsSync(file))return {version:1,dailyUnitCap:40,alertFraction:.7,days:{}}
 return {...{version:1,dailyUnitCap:40,alertFraction:.7,days:{}},...JSON.parse(readFileSync(file,'utf8'))}
}

export function writeQuota(file,quota){
 mkdirSync(dirname(file),{recursive:true})
 writeFileSync(file+'.tmp',JSON.stringify(quota,null,2))
 renameSync(file+'.tmp',file)
 return quota
}

const MAX_QUOTA_EVENTS=5000
export function appendQuotaEvent(quota,event){
 quota.events??=[]
 quota.events.push(event)
 if(quota.events.length>MAX_QUOTA_EVENTS)quota.events.splice(0,quota.events.length-MAX_QUOTA_EVENTS)
}

export function quotaStatus(quota,{now=new Date(),timeZone='America/New_York'}={}){
 const day=dayKey(now,timeZone)
 const used=Number(quota.days?.[day]?.units||0)
 return {day,unitsUsed:used,dailyUnitCap:quota.dailyUnitCap,remaining:Math.max(0,quota.dailyUnitCap-used),alert:used>=quota.dailyUnitCap*quota.alertFraction,marketHours:withinMarketHours(now,timeZone)}
}

export function canSpendUnits(status,units){
 return Number(status.unitsUsed||0)+Math.max(0,Number(units)||0)<=Number(status.dailyUnitCap||0)
}

export function recordCycle(file,cycle,{now=new Date(),timeZone='America/New_York',units=1,manual=false}={}){
 const quota=loadQuota(file)
 const day=dayKey(now,timeZone)
 quota.days??={}
 quota.days[day]??={units:0,cycles:{}}
 quota.days[day].units+=units
 quota.days[day].cycles[cycle]=(quota.days[day].cycles[cycle]||0)+1
 appendQuotaEvent(quota,{kind:'cycle',at:now.toISOString(),day,cycle,units,manual:!!manual})
 writeQuota(file,quota)
 return quotaStatus(quota,{now,timeZone})
}

export function hourKey(date=new Date(),timeZone='America/New_York'){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hour12:false}).formatToParts(date)
 const values=Object.fromEntries(parts.map(part=>[part.type,part.value]))
 return `${values.year}-${values.month}-${values.day}T${values.hour}`
}

export function offHoursWakeDue(quota,{now=new Date(),timeZone='America/New_York'}={}){
 return !withinMarketHours(now,timeZone)&&quota.lastOffHoursWake!==hourKey(now,timeZone)
}

export function recordOffHoursWake(file,{now=new Date(),timeZone='America/New_York'}={}){
 const quota=loadQuota(file)
 if(!offHoursWakeDue(quota,{now,timeZone}))return {recorded:false,status:quotaStatus(quota,{now,timeZone})}
 quota.lastOffHoursWake=hourKey(now,timeZone)
 writeQuota(file,quota)
 return {recorded:true,status:recordCycle(file,'offhours-wake',{now,timeZone,units:0,manual:false})}
}

export function governorDecision(file,cycle,{now=new Date(),timeZone='America/New_York',manual=false}={}){
 const quota=loadQuota(file)
 const status=quotaStatus(quota,{now,timeZone})
 if(status.unitsUsed>=quota.dailyUnitCap)return {allow:false,reason:'daily agent budget exhausted',status}
 if(!manual&&!status.marketHours)return {allow:false,reason:'outside market heartbeat window',status}
 return {allow:true,reason:manual?'manual operator run':'automatic market-hours run',status}
}
