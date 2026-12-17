import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const app=readFileSync('app.js','utf8')
const css=readFileSync('style.css','utf8')

test('approval cockpit prepares human-required master-plan decisions without authority',()=>{
 for(const needle of ['OPEN PREPARED DECISION PACKET','function operatorDecisionPanel','${operatorDecisionPanel()}','Operator decision rail','HUMAN-REQUIRED MASTER-PLAN GATES','INPUTS PREPARED','NO AUTONOMOUS AUTHORITY','M0.8','M2.1','M5.5','M6.4','M6.5','Never paste secret values','not legal advice','no scale decision should be approved'])assert.ok(app.includes(needle),needle)
 assert.ok(app.includes("task.pri==='P0'?'open':''"))
 assert.ok(app.includes("[approvalInbox,missionPlanData]=await Promise.all([api('approvals'),api('plan-status')])"))
 for(const needle of ['.operatordecisions{','.decisionrail{','.decisioncard[open]','.decisionboundary'])assert.ok(css.includes(needle),needle)
})
