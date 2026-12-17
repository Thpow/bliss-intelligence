import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmp} from './helpers/tmp.mjs'
import {canSpendUnits,governorDecision,marketMinute,offHoursWakeDue,recordCycle,recordOffHoursWake,withinMarketHours} from '../quota.mjs'
import {quotaEvidence} from '../tools/quota-evidence.mjs'

test('team spend is atomic against the daily cap',()=>{
 assert.equal(canSpendUnits({unitsUsed:39,dailyUnitCap:40},1),true)
 assert.equal(canSpendUnits({unitsUsed:39,dailyUnitCap:40},5),false)
 assert.equal(canSpendUnits({unitsUsed:0,dailyUnitCap:40},0),true)
})

test('quota governor records cycles and enforces daily budget',()=>{
 const dir=mkdtempSync(join(tmp(),'quota-'))
 const file=join(dir,'quota.json')
 const now=new Date('2026-12-14T14:30:00Z')
 assert.equal(withinMarketHours(now),true)
 const first=recordCycle(file,'pulse',{now})
 assert.equal(first.unitsUsed,1)
 const denied=governorDecision(file,'pulse',{now})
 assert.equal(denied.allow,true)
 for(let index=0;index<39;index++)recordCycle(file,'pulse',{now})
 const blocked=governorDecision(file,'pulse',{now})
 assert.equal(blocked.allow,false)
 assert.equal(blocked.reason,'daily agent budget exhausted')
})
test('quota governor wakes at most hourly off-hours without spending units',()=>{
 const dir=mkdtempSync(join(tmp(),'quota-'))
 const file=join(dir,'quota.json')
 const now=new Date('2026-12-13T15:20:00Z')
 assert.equal(offHoursWakeDue({days:{}},{now}),true)
 const first=recordOffHoursWake(file,{now})
 assert.equal(first.recorded,true)
 assert.equal(first.status.unitsUsed,0)
 assert.equal(recordOffHoursWake(file,{now:new Date('2026-12-13T15:50:00Z')}).recorded,false)
 assert.equal(recordOffHoursWake(file,{now:new Date('2026-12-13T16:05:00Z')}).recorded,true)
})

test('quota governor restricts automatic work to market hours',()=>{
 const monday=new Date('2026-12-14T14:00:00Z')
 assert.deepEqual(marketMinute(monday),{weekday:'Mon',minute:540})
 assert.equal(withinMarketHours(new Date('2026-12-14T21:15:00Z')),true)
 assert.equal(withinMarketHours(new Date('2026-12-14T21:16:00Z')),false)
 assert.equal(withinMarketHours(new Date('2026-12-13T15:00:00Z')),false)
 const dir=mkdtempSync(join(tmp(),'quota-'))
 const off=governorDecision(join(dir,'quota.json'),'heartbeat',{now:new Date('2026-12-13T15:00:00Z')})
 assert.equal(off.allow,false)
 const manual=governorDecision(join(dir,'quota.json'),'heartbeat',{now:new Date('2026-12-13T15:00:00Z'),manual:true})
 assert.equal(manual.allow,true)
})


test('quota events prove budget-file updates and preserve manual/automatic separation',()=>{
 const dir=mkdtempSync(join(tmp(),'quota-'))
 const file=join(dir,'quota.json')
 const monday=new Date('2026-12-14T14:30:00Z')
 recordCycle(file,'pulse',{now:monday,units:0,manual:false})
 recordCycle(file,'agent-job',{now:monday,units:2,manual:true})
 const evidence=quotaEvidence(JSON.parse(readFileSync(file,'utf8')),{now:monday})
 assert.equal(evidence.cycleEvents,2)
 assert.equal(evidence.budgetFileUpdatedEveryCycle,true)
 assert.equal(evidence.automaticMarketHoursViolations.length,0)
 assert.equal(evidence.coverage.find(row=>row.cycle==='agent-job').events,1)
 assert.equal(evidence.zeroQuotaExhaustionSoFar,true)
 assert.equal(evidence.acceptance.status,'insufficient-history')
})

test('quota evidence accepts zero-unit off-hours wakes as designed',()=>{
 const monday=new Date('2026-12-14T14:30:00Z')
 const evidence=quotaEvidence({dailyUnitCap:40,days:{'2026-12-13':{units:0,cycles:{'offhours-wake':1}}},events:[{kind:'cycle',at:'2026-12-13T15:00:00Z',day:'2026-12-13',cycle:'offhours-wake',units:0,manual:false}]},{now:monday})
 assert.equal(evidence.automaticMarketHoursViolations.length,0)
 assert.equal(evidence.zeroQuotaExhaustionSoFar,true)
})

test('quota evidence flags automatic off-window cycles without hiding them',()=>{
 const monday=new Date('2026-12-14T14:30:00Z')
 const evidence=quotaEvidence({dailyUnitCap:40,days:{'2026-12-14':{units:0,cycles:{pulse:1}}},events:[{kind:'cycle',at:'2026-12-13T15:00:00Z',day:'2026-12-13',cycle:'pulse',units:0,manual:false}]},{now:monday})
 assert.equal(evidence.automaticMarketHoursViolations[0].kind,'automatic-cycle-outside-market-hours')
 assert.equal(evidence.budgetFileUpdatedEveryCycle,true)
})


test('server refreshes machine-readable quota evidence after every recorded cycle',()=>{
 const server=readFileSync(new URL('../server.mjs',import.meta.url),'utf8')
 assert.ok(server.includes("import {quotaEvidence,writeQuotaEvidence} from './tools/quota-evidence.mjs'"))
 assert.ok(server.includes('function recordServerCycle'))
 assert.ok(server.includes('refreshQuotaEvidence()'))
 assert.ok(server.includes("recordServerCycle('agent-job'"))
 assert.ok(server.includes('if(result.recorded)refreshQuotaEvidence()'))
})
