import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('overview gate modals link machine proof artifacts for the same task',()=>{
 const app=readFileSync('app.js','utf8')
 for(const needle of ["api('plan-evidence')",'planEvidenceData','MACHINE PROOF ARTIFACTS','artifact.id===task.id','No machine evidence artifact is currently linked'])assert.ok(app.includes(needle),needle)
 assert.ok(app.indexOf("api('plan-evidence')")<app.indexOf('missionGateStrip'),'overview loads proof evidence with plan status')
 assert.ok(app.includes("api('artifact-mirror'),api('plan-evidence')"),'mission control loads proof evidence too')
})
