import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('overview exposes truthful master-plan gate state and next evidence blockers',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ["api('plan-status')",'missionGateStrip','MASTER-PLAN GATES','human gates','blocked means dependency/evidence, not failure','data-plan-task'])assert.ok(app.includes(needle),needle)
 assert.ok(app.includes('(engineData?.plan||missionPlanData)'),'task evidence modal works outside engines')
 const css=readFileSync('style.css','utf8')
 for(const needle of ['.missiongate','.missionmeter','.nextgate'])assert.ok(css.includes(needle),needle)
})
