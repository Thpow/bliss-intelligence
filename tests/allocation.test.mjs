import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {allocateAgentTime,allocationNote,chooseOutlet,ensureWeeklyAllocationNote,readAllocatorOverrides} from '../allocation.mjs'

const outlets=[
 {id:'cheap',centerId:'PC1',name:'Cheap',targetMrr:100,fixed:10,status:'armed',deliverables:2,gate:'cheap gate'},
 {id:'costly',centerId:'PC5',name:'Costly',targetMrr:200,fixed:500,status:'armed',deliverables:2,gate:'costly gate'}
]
test('allocator applies target revenue times gate progress divided by cost',()=>{
 const allocation=allocateAgentTime({outlets,monthlyCosts:[{month:'2026-12',centerId:'PC1',amount:5}],now:new Date('2026-12-14T00:00:00Z')})
 const cheap=allocation.rows.find(row=>row.outletId==='cheap')
 const costly=allocation.rows.find(row=>row.outletId==='costly')
 assert.equal(cheap.gateProgress,.7)
 assert.equal(cheap.costBasis,16)
 assert.ok(cheap.score>costly.score)
 assert.ok(cheap.share>costly.share)
 assert.doesNotMatch(cheap.rationale,/operator override/)
})
test('mailbox operator overrides can suppress or boost allocation',()=>{
 const dir=mkdtempSync(join(tmpdir(),'alloc-mailbox-'))
 mkdirSync(join(dir,'inbox'),{recursive:true})
 writeFileSync(join(dir,'inbox','note.md'),'allocator-override: cheap 0 pause cheap outlet\r\nallocator-override: PC5 2 prioritize kit\r\n')
 const overrides=readAllocatorOverrides(dir)
 const allocation=allocateAgentTime({outlets,overrides,now:new Date('2026-12-14T00:00:00Z')})
 assert.equal(allocation.rows.find(row=>row.outletId==='cheap').score,0)
 assert.equal(allocation.rows.find(row=>row.outletId==='costly').overrideMultiplier,2)
 assert.equal(chooseOutlet(outlets,allocation).id,'costly')
})
test('zero-scored paused outlets are not chosen',()=>{
 const allocation=allocateAgentTime({outlets,overrides:{cheap:{multiplier:0},costly:{multiplier:0}},now:new Date('2026-12-14T00:00:00Z')})
 assert.equal(chooseOutlet(outlets,allocation),null)
})
test('positive tiny scores remain eligible even when display rounding reaches zero',()=>{
 const tiny=[{id:'tiny',centerId:'PC1',name:'Tiny',targetMrr:.00001,fixed:1000000,status:'armed',deliverables:0,gate:'tiny gate'}]
 const allocation=allocateAgentTime({outlets:tiny,now:new Date('2026-12-14T00:00:00Z')})
 assert.equal(allocation.rows[0].score,0)
 assert.ok(allocation.rows[0].rawScore>0)
 assert.equal(chooseOutlet(tiny,allocation).id,'tiny')
})
test('weekly allocation note carries rationale and is idempotent per week',()=>{
 const dir=mkdtempSync(join(tmpdir(),'alloc-note-'))
 const file=join(dir,'Allocation.md')
 const allocation=allocateAgentTime({outlets,now:new Date('2026-12-14T00:00:00Z')})
 const first=ensureWeeklyAllocationNote(file,allocation)
 assert.equal(first.created,true)
 const note=readFileSync(file,'utf8')
 assert.match(note,/share ∝/)
 assert.match(note,/cheap gate/)
 assert.match(note,/allocator-override: <outlet-or-center-id>/)
 const second=ensureWeeklyAllocationNote(file,allocation)
 assert.equal(second.created,false)
 assert.equal(allocationNote(allocation).startsWith('<!-- allocation-week:2026-W51 -->'),true)
})
