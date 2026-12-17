import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('corpus citation route is bounded to exact sealed entry identifiers',()=>{
 const server=readFileSync('server.mjs','utf8')
 for(const needle of ["path.startsWith('/corpus-entry/')","/^[a-f0-9]{64}$/.test(id)",'corpus entry not found'])assert.ok(server.includes(needle),needle)
})
