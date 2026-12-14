import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmp} from './helpers/tmp.mjs'
import {canSpendUnits,governorDecision,marketMinute,offHoursWakeDue,recordCycle,recordOffHoursWake,withinMarketHours} from '../quota.mjs'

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
