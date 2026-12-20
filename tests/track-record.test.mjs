import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {trackRecordData,trackRecordFromLedger,trackRecordHtml,writeTrackRecord} from '../track-record.mjs'
import {openLedger,upsertCenter,upsertOrder} from '../ledger/index.mjs'

const attribution={summary:{count:10,wins:3,losses:7,netPnlUsd:-41.84,meanR:-.04},trips:[{theoryId:'T-2026-003',underlying:'TLT',strategy:'long_put',mode:'live',outcome:'win',netPnlUsd:21.94,r:.55,exitReason:'agent_tlt_profit'},{theoryId:'T-2026-016',underlying:'XLE',strategy:'long_call_spread',mode:'live',outcome:'loss',netPnlUsd:-15.08,r:-.17,exitReason:'agent_xle_invalidation'}]}
const pnl={entries:[{centerId:'PC3',centerName:'Options desk',mode:'live',revenue:10,cost:52,net:-42,cashflowCount:10}],totals:[]}
test('track record renders ledger-matching losses and wins',()=>{
 const data=trackRecordData({attribution,pnl,now:new Date('2026-12-14T00:00:00Z')})
 const html=trackRecordHtml(data)
 assert.match(html,/T-2026-016/)
 assert.match(html,/-\$15\.08/)
 assert.match(html,/PC3/)
 assert.match(html,/-\$42\.00/)
 assert.match(html,/Losses are included/)
})
test('paper and live performance are summarized separately',()=>{
 const mixed={
  summary:{count:2,wins:1,losses:1,netPnlUsd:5,meanR:.1},
  trips:[
   {...attribution.trips[0],mode:'live',outcome:'win',netPnlUsd:20,r:.5},
   {...attribution.trips[1],mode:'paper',outcome:'loss',netPnlUsd:-15,r:-.3}
  ]
 }
 const data=trackRecordData({attribution:mixed,pnl,now:new Date('2026-12-14T00:00:00Z')})
 assert.equal(data.modes.find(mode=>mode.mode==='live').summary.netPnlUsd,20)
 assert.equal(data.modes.find(mode=>mode.mode==='paper').summary.netPnlUsd,-15)
 const html=trackRecordHtml(data)
 assert.match(html,/live mode round trips/)
 assert.match(html,/paper mode round trips/)
})
test('ledger track record uses every reconstructed round trip and reports audit subset separately',()=>{
 const dir=mkdtempSync(join(tmpdir(),'track-fixture-'))
 const file=join(dir,'ledger.sqlite')
 const orders=JSON.parse(readFileSync(new URL('./fixtures/sas-audit-orders.json',import.meta.url),'utf8'))
 const db=openLedger(file)
 upsertCenter(db,{id:'PC3',name:'Options desk',source:'fixture',sourceRef:'center'})
 for(const order of orders)upsertOrder(db,{id:order.id,centerId:'PC3',mode:'live',source:'fixture',sourceRef:order.id,broker:'robinhood',symbol:order.underlying,side:'buy',quantity:order.quantity,orderType:'limit',limitPrice:order.limitPrice,status:order.status,placedAt:order.createdAt,updatedAt:order.updatedAt,raw:order})
 db.close()
 const data=trackRecordFromLedger(file,{now:new Date('2026-12-14T00:00:00Z')})
 assert.equal(data.attribution.summary.count,12)
 assert.equal(data.attribution.summary.losses,9)
 assert.equal(data.attribution.theoryAudit.count,10)
 assert.equal(data.attribution.theoryAudit.losses,7)
 assert.equal(data.modes.find(mode=>mode.mode==='live').summary.count,12)
 assert.equal(data.modes.find(mode=>mode.mode==='paper').summary.count,0)
})
test('missing ledger reads as empty without creating a database',()=>{
 const dir=mkdtempSync(join(tmpdir(),'track-missing-'))
 const file=join(dir,'ledger.sqlite')
 const data=trackRecordFromLedger(file,{now:new Date('2026-12-14T00:00:00Z')})
 assert.equal(data.attribution.summary.count,0)
 assert.deepEqual(data.attribution.theoryAudit,{count:0,wins:0,losses:0,brokerVerifiedCount:0,unverifiedCount:0,netPnlUsd:0,meanR:0,totalInitialRiskUsd:0})
 assert.equal(existsSync(file),false)
})

test('unchanged track record content does not rewrite generated timestamps',()=>{
 const dir=mkdtempSync(join(tmpdir(),'track-stable-'))
 const file=join(dir,'track-record.html')
 const first=trackRecordData({attribution,pnl,now:new Date('2026-12-14T00:00:00Z')})
 const initial=writeTrackRecord(file,first)
 const htmlBefore=readFileSync(file,'utf8')
 const jsonBefore=readFileSync(file.replace('.html','.json'),'utf8')
 const second=trackRecordData({attribution,pnl,now:new Date('2026-12-14T01:00:00Z')})
 const repeated=writeTrackRecord(file,second)
 assert.equal(initial.unchanged,false)
 assert.equal(repeated.unchanged,true)
 assert.equal(repeated.generatedAt,first.generatedAt)
 assert.equal(readFileSync(file,'utf8'),htmlBefore)
 assert.equal(readFileSync(file.replace('.html','.json'),'utf8'),jsonBefore)
 const changed=trackRecordData({attribution:{...attribution,summary:{...attribution.summary,count:11}},pnl,now:new Date('2026-12-14T02:00:00Z')})
 const rewritten=writeTrackRecord(file,changed)
 assert.equal(rewritten.unchanged,false)
 assert.match(readFileSync(file,'utf8'),/2026-12-14T02:00:00\.000Z/)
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
