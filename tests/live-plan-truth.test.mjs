import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('mission status prepends live recorder and replay authority to gate notes',()=>{
 const server=readFileSync('server.mjs','utf8')
 for(const needle of ['livePlanTruthNotes','Live recorder authority','capture-critical coverage gaps','sparse-trade diagnostics','Live replay authority','Earlier positive or accepted outputs are historical and superseded','none is live trading authority or scale approval','Historical implementation notes follow'])assert.ok(server.includes(needle),needle)
 assert.ok(server.indexOf('const liveTruth=livePlanTruthNotes()')<server.indexOf('mission.liveEvidence'),'live truth is applied before plan-status responses are assembled')
})
