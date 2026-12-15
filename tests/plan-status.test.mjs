import test from 'node:test'
import assert from 'node:assert/strict'
import {missionStatus,parseTaskGraph} from '../plan-status.mjs'
import {readFileSync} from 'fs'

test('master plan task graph parses into mission status groups',()=>{
 const graph=parseTaskGraph(readFileSync('docs/master-plan.html','utf8'))
 assert.ok(graph.tasks.length>=60)
 const result=missionStatus({planHtml:readFileSync('docs/master-plan.html','utf8'),statusJson:readFileSync('docs/plan-status.json','utf8'),now:new Date('2026-12-15T00:00:00Z')})
 assert.equal(result.total,graph.tasks.length)
 assert.ok(result.completed>0)
 assert.equal(result.groups.length,8)
 const first=result.groups[0]
 assert.equal(first.completed+first.inProgress+first.pending+first.humanRequired,first.total)
 const incomplete=result.tasks.filter(task=>task.status!=='completed')
 assert.ok(incomplete.length>0)
 assert.ok(incomplete.every(task=>Array.isArray(task.blockedBy)))
})
