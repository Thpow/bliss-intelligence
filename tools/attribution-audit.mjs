#!/usr/bin/env node
import {readFileSync,writeFileSync} from 'node:fs'
import {attributeRoundTrips} from '../ledger/attribution.mjs'

const input=process.argv[2]||'tests/fixtures/sas-audit-orders.json'
const output=process.argv[3]||'docs/attribution-audit.json'
const orders=JSON.parse(readFileSync(input,'utf8'))
const audit={...attributeRoundTrips(orders,{theoryAudit:true}),all:attributeRoundTrips(orders)}
writeFileSync(output,`${JSON.stringify(audit,null,2)}\n`)
console.log(JSON.stringify(audit.summary))
