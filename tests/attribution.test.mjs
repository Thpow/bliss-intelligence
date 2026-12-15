import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {attributeRoundTrips,contractKey} from '../ledger/attribution.mjs'

const orders=JSON.parse(readFileSync(new URL('./fixtures/sas-audit-orders.json',import.meta.url)))
const audit=attributeRoundTrips(orders,{through:'2026-12-03T23:59:59Z',theoryAudit:true})

test('sas audit reproduces the ten historical round trips',()=>{
 assert.equal(audit.summary.count,10)
 assert.equal(audit.summary.wins,3)
 assert.equal(audit.summary.losses,7)
 assert.ok(audit.summary.netPnlUsd<=-39&&audit.summary.netPnlUsd>=-45,`expected approximately -$43, got ${audit.summary.netPnlUsd}`)
})
test('every audited round trip has theory id, R and reconciling attribution',()=>{
 for(const trip of audit.trips){
  assert.ok(trip.theoryId)
  assert.equal(typeof trip.r,'number')
  const split=trip.attribution
  const total=split.thesisUsd+split.timingUsd+split.exitUsd+split.haircutUsd
  assert.ok(Math.abs(total-trip.netPnlUsd)<0.02,`${trip.id}: ${total} != ${trip.netPnlUsd}`)
 }
})
test('every closed position receives a theory id end-to-end',()=>{
 const all=attributeRoundTrips(orders)
 assert.equal(all.summary.count,12)
 assert.ok(all.trips.every(trip=>trip.theoryId))
 assert.ok(all.trips.some(trip=>trip.theoryId.startsWith('LEGACY-')))
})
test('paper and live orders on the same contract are never paired',()=>{
 const open=JSON.parse(JSON.stringify(orders.find(order=>order.id.startsWith('6b0d9b09'))))
 const close=JSON.parse(JSON.stringify(orders.find(order=>order.id.startsWith('6b0efbd6'))))
 open.mode='paper'
 close.mode='robinhood'
 assert.equal(attributeRoundTrips([open,close]).summary.count,0)
 close.mode='paper'
 assert.equal(attributeRoundTrips([open,close]).summary.count,1)
})
test('contract keys are stable across open and close legs',()=>{
 const open=orders.find(order=>order.id.startsWith('6b0db023'))
 const close=orders.find(order=>order.id.startsWith('6b0eea1b'))
 assert.equal(contractKey(open),contractKey(close))
})

test('exact broker reconciliation snapshots make a round trip broker verified and replace order intent',()=>{
 const entry=JSON.parse(JSON.stringify(orders.find(order=>order.id.startsWith('6b0db023'))))
 const exit=JSON.parse(JSON.stringify(orders.find(order=>order.id.startsWith('6b0eea1b'))))
 entry.response.reconciliation={state:'filled',processedQuantity:1,processedPremium:100,processedPremiumPerUnit:100,updatedAt:'2026-12-01T15:00:00Z'}
 exit.response.reconciliation={state:'filled',processedQuantity:1,processedPremium:120,processedPremiumPerUnit:120,updatedAt:'2026-12-02T15:00:00Z'}
 exit.status='filled'
 const result=attributeRoundTrips([entry,exit])
 assert.equal(result.summary.count,1)
 assert.equal(result.summary.brokerVerifiedCount,1)
 assert.equal(result.trips[0].entryDebitUsd,100)
 assert.equal(result.trips[0].exitProceedsUsd,120)
 assert.equal(result.trips[0].netPnlUsd,19.88)
 assert.equal(result.trips[0].evidence,'broker-verified-round-trip')
})

test('filled status without matching broker reconciliation remains unverified',()=>{
 const entry=JSON.parse(JSON.stringify(orders.find(order=>order.id.startsWith('6b0db023'))))
 const exit=JSON.parse(JSON.stringify(orders.find(order=>order.id.startsWith('6b0eea1b'))))
 exit.status='filled'
 const result=attributeRoundTrips([entry,exit])
 assert.equal(result.summary.count,1)
 assert.equal(result.summary.brokerVerifiedCount,0)
 assert.ok(result.trips[0].evidence.includes('close-intent'))
})
