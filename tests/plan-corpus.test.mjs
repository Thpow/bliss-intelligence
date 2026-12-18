import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import test from 'node:test'
import {masterPlanDigest,syncMasterPlanEvidence} from '../corpus/plan-status.mjs'
import {readEntries,verifyCorpus} from '../corpus/sealed.mjs'

function task(id,status,title,extra={}){
 return {id,status,title,blockedBy:[],...extra}
}

function mission(){
 return {total:4,completed:1,tasks:[
  task('M0.1','completed','completed foundation'),
  task('M0.8','human_required','notify owner about exposed key'),
  task('M2.10','in_progress','quota governor'),
  task('M3.1','blocked','continuous Kalshi capture',{blockedBy:['M2.2'],notes:'Live recorder authority at 2026-12-18T12:20:04Z: insufficient-history; rolling window still has gaps.'})
 ]}
}

test('master-plan digest answers next/blocked gate questions without volatile telemetry',()=>{
 const digest=masterPlanDigest(mission())
 assert.match(digest,/Master-plan gate status: 1\/4 complete/)
 assert.match(digest,/next incomplete gate M0\.8 human required/)
 assert.match(digest,/blocked gates M3\.1/)
 assert.match(digest,/M3\.1 insufficient-history/)
 assert.doesNotMatch(digest,/2026-12-18T12:20/)
 assert.match(digest,/not trading authority/)
})

test('master-plan evidence sync is idempotent and appends only semantic changes',()=>{
 const corpusDir=mkdtempSync(join(tmpdir(),'plan-corpus-'))
 const first=syncMasterPlanEvidence({mission:mission(),corpusDir,at:'2026-12-18T12:00:00Z'})
 assert.equal(first.added,true)
 const duplicate=syncMasterPlanEvidence({mission:mission(),corpusDir,at:'2026-12-18T12:05:00Z'})
 assert.equal(duplicate.added,false)
 const changed=mission()
 changed.tasks[2].status='completed'
 changed.completed=2
 const second=syncMasterPlanEvidence({mission:changed,corpusDir,at:'2026-12-18T12:10:00Z'})
 assert.equal(second.added,true)
 const entries=readEntries(corpusDir)
 assert.equal(entries.length,2)
 assert.equal(verifyCorpus(corpusDir).ok,true)
})
