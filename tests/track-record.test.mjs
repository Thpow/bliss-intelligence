import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {trackRecordData,trackRecordFromLedger,trackRecordHtml,writeTrackRecord} from '../track-record.mjs'

const attribution={summary:{count:10,wins:3,losses:7,netPnlUsd:-41.84,meanR:-.04},trips:[{theoryId:'T-2026-003',underlying:'TLT',strategy:'long_put',mode:'live',outcome:'win',netPnlUsd:21.94,r:.55,exitReason:'agent_tlt_profit'},{theoryId:'T-2026-016',underlying:'XLE',strategy:'long_call_spread',mode:'live',outcome:'loss',netPnlUsd:-15.08,r:-.17,exitReason:'agent_xle_invalidation'}]}
const pnl={entries:[{centerId:'PC3',centerName:'Options desk',mode:'live',revenue:10,cost:52,net:-42,cashflowCount:10}],totals:[]}
test('track record renders ledger-matching losses and wins',()=>{
 const data=trackRecordData({attribution,pnl,now:new Date('2026-12-14T00:00:00Z')})
 const html=trackRecordHtml(data)
 assert.match(html,/-\$41\.84/)
 assert.match(html,/T-2026-016/)
 assert.match(html,/-\$15\.08/)
 assert.match(html,/PC3/)
 assert.match(html,/-\$42\.00/)
 assert.match(html,/Losses are included/)
})
test('ledger track record uses every reconstructed round trip and reports audit subset separately',()=>{
 const data=trackRecordFromLedger('runtime/ledger.sqlite',{now:new Date('2026-12-14T00:00:00Z')})
 assert.equal(data.attribution.summary.count,12)
 assert.equal(data.attribution.summary.losses,9)
 assert.equal(data.attribution.theoryAudit.count,10)
 assert.equal(data.attribution.theoryAudit.losses,7)
})
test('missing ledger reads as empty without creating a database',()=>{
 const dir=mkdtempSync(join(tmpdir(),'track-missing-'))
 const file=join(dir,'ledger.sqlite')
 const data=trackRecordFromLedger(file,{now:new Date('2026-12-14T00:00:00Z')})
 assert.equal(data.attribution.summary.count,0)
 assert.equal(existsSync(file),false)
})
test('track record writes html and machine json',()=>{
 const dir=mkdtempSync(join(tmpdir(),'track-'))
 const file=join(dir,'track-record.html')
 const data=trackRecordData({attribution,pnl,now:new Date('2026-12-14T00:00:00Z')})
 writeTrackRecord(file,data)
 assert.match(readFileSync(file,'utf8'),/Track record/)
 const machine=JSON.parse(readFileSync(file.replace('.html','.json'),'utf8'))
 assert.equal(machine.attribution.summary.netPnlUsd,-41.84)
})
