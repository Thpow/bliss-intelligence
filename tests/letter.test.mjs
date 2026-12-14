import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {fileVigilLetter,isFriday,vigilDisclaimer,vigilLetter,weekKey} from '../letter.mjs'
import {verifyCorpus} from '../corpus/sealed.mjs'

const friday=new Date('2026-12-11T17:00:00Z')
const input={
 now:friday,
 jobs:[{id:'job-1',role:'Research',status:'complete',brief:'Energy evidence',output:'Shipping impairment remains the key evidence.',grade:{score:8},finished:Date.parse('2026-12-11T15:00:00Z')},{id:'job-2',role:'Research',status:'complete',brief:'Rates evidence',output:'Duration pressure persists.',grade:{score:9},finished:Date.parse('2026-12-10T15:00:00Z')}],
 digest:'# Digest\n- first signal\n- second signal\n',
 attribution:{summary:{count:10,wins:3,losses:7,netPnlUsd:-41.84,meanR:-.04},trips:[{theoryId:'T-2026-003',underlying:'TLT',strategy:'long_put',outcome:'win',netPnlUsd:21.94,r:.55,exitReason:'agent_tlt_profit'}]},
 expectancy:{verdicts:[{centerId:'PC3',strategy:'long_put',verdict:'inconclusive',meanR:.1,ci90R:[-.2,.4],tradeCount:2}]}
}
test('letter combines graded research, digest, theories, track record and disclaimer',()=>{
 const letter=vigilLetter(input)
 assert.equal(letter.week,'2026-W50')
 assert.match(letter.markdown,/Rates evidence[\s\S]*grader 9\/10/)
 assert.match(letter.markdown,/first signal/)
 assert.match(letter.markdown,/T-2026-003/)
 assert.match(letter.markdown,/3 wins \/ 7 losses/)
 assert.match(letter.markdown,/PC3 long_put: inconclusive/)
 assert.ok(letter.markdown.trimEnd().endsWith(vigilDisclaimer))
})
test('older higher-scoring research does not crowd out the current week',()=>{
 const mixed={
  ...input,
  jobs:[
   {id:'old',role:'Research',status:'complete',brief:'Old perfect research',output:'old',grade:{score:10},finished:Date.parse('2026-12-04T15:00:00Z')},
   {id:'new',role:'Research',status:'complete',brief:'New current research',output:'current',grade:{score:5},finished:Date.parse('2026-12-11T15:00:00Z')}
  ]
 }
 const letter=vigilLetter(mixed)
 assert.match(letter.markdown,/New current research/)
 assert.doesNotMatch(letter.markdown,/Old perfect research/)
})
test('weekly filing creates one sealed publish approval on Friday only',()=>{
 const dir=mkdtempSync(join(tmpdir(),'letter-'))
 const file=join(dir,'approvals.json')
 const corpus=join(dir,'corpus')
 const letter=vigilLetter(input)
 assert.equal(isFriday(friday),true)
 const skipped=fileVigilLetter(file,corpus,letter,{now:new Date('2026-12-14T17:00:00Z')})
 assert.equal(skipped.skipped,'not-friday')
 const filed=fileVigilLetter(file,corpus,letter,{now:friday})
 assert.equal(filed.created,true)
 assert.equal(filed.approval.kind,'publish')
 assert.equal(filed.approval.payload.autoSend,false)
 assert.match(filed.approval.payload.markdown,new RegExp(vigilDisclaimer.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')))
 assert.equal(verifyCorpus(corpus).ok,true)
 const again=fileVigilLetter(file,corpus,letter,{now:friday})
 assert.equal(again.created,false)
 assert.equal(JSON.parse(readFileSync(file,'utf8')).length,1)
})
test('expired letters can be refiled while decided letters stay deduped',()=>{
 const dir=mkdtempSync(join(tmpdir(),'letter-expired-'))
 const file=join(dir,'approvals.json')
 const corpus=join(dir,'corpus')
 const letter=vigilLetter(input)
 const filed=fileVigilLetter(file,corpus,letter,{now:friday})
 assert.equal(filed.created,true)
 const rows=JSON.parse(readFileSync(file,'utf8'))
 rows[0].status='expired'
 rows[0].expiredAt=friday.toISOString()
 writeFileSync(file,JSON.stringify(rows))
 const refiled=fileVigilLetter(file,corpus,letter,{now:new Date('2026-12-11T17:20:00Z')})
 assert.equal(refiled.created,true)
 assert.notEqual(refiled.approval.id,filed.approval.id)
 const refiledRows=JSON.parse(readFileSync(file,'utf8'))
 refiledRows[1].status='rejected'
 writeFileSync(file,JSON.stringify(refiledRows))
 const rejected=fileVigilLetter(file,corpus,letter,{now:friday})
 assert.equal(rejected.created,false)
 assert.equal(rejected.approval.id,refiled.approval.id)
})
test('week keys are stable ISO week labels',()=>{
 assert.equal(weekKey(new Date('2026-01-01T00:00:00Z')),'2026-W01')
 assert.equal(weekKey(friday),'2026-W50')
})
