import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('evidence cockpit exposes bounded master-plan machine proof vault',()=>{
 const server=readFileSync('server.mjs','utf8')
 for(const needle of ['planEvidenceReport',"path==='/plan-evidence'",'readdirSync(\'runtime\')','highlights','slackCredentialMode','supersededBy','continuousGreen','blockingChecks','fresh production','edgeLabProofRows','edge-lab-verdict/${adapter}/v1','sealed corpus proof','mooneyRecorderProofRow','documentedProofRows','grader-eval/frozen20/v1','visual-performance/nebula/v1','visual-performance/earth/v1','m31-recorder-acceptance/v1','m34-chain-timeseries/v1','clean capture','30d window','coverage gaps','capture-critical','maintenance','missing settlements','in window','archive truncation present','chainTimeseriesProofRow','bliss-kit.m5-2-separate-machine/v1','strategy-lab.m5-3-separate-machine/v1' ,'install commands','Separate-machine install evidence','conservativeMarketMsSince','weekday===0||weekday===6','queryable ${latest.symbol'])assert.ok(server.includes(needle),needle)
 const app=readFileSync('app.js','utf8')
 for(const needle of ['planEvidenceData','planProofVault','documented machine evidence','instrumentdataset proof','MASTER-PLAN PROOF VAULT','machine evidence artifacts','planProofDetail','hosted CI remains separate','superseded',"api('plan-evidence')"])assert.ok(app.includes(needle),needle)
 assert.ok(app.indexOf('if(b.planProof!==undefined)')<app.indexOf('if(b.planTask)'),'proof cards are clickable independently of plan tasks')
 assert.ok(app.indexOf('${planProofVault(planEvidenceData)}${shadow}')>=0,'proof vault leads evidence before the large shadow panel')
 const css=readFileSync('style.css','utf8')
 for(const needle of ['.proofvault','.proofgrid','.proofcard.pass','.proofcard.superseded'])assert.ok(css.includes(needle),needle)
 for(const needle of ['planProofLabel','recorder capture acceptance','options chain time series','frozen grader evaluation','earth interaction performance','nebula visual performance','replay verdict','Bliss Kit fresh-machine install','Strategy Lab fresh-machine install'])assert.ok(app.includes(needle),needle)
 assert.ok(css.includes('-webkit-line-clamp:2'),'proof summaries may use two readable lines instead of disappearing into one truncated hash-heavy line')
 assert.ok(app.includes('title="${esc(summary)}"'),'full proof summary remains available as bounded browser chrome')
})
