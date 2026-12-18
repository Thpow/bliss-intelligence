import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {readJsonFileCached} from '../edge-lab/json-file-cache.mjs'

test('json file cache shares unchanged parses and refreshes changed files',()=>{
 const dir=mkdtempSync(join(tmpdir(),'meridian-json-cache-'))
 const file=join(dir,'rows.json')
 writeFileSync(file,JSON.stringify([{a:1}]))
 const first=readJsonFileCached(file)
 const second=readJsonFileCached(file)
 assert.equal(second,first)
 writeFileSync(file,JSON.stringify([{a:1},{a:2}]))
 const third=readJsonFileCached(file)
 assert.notEqual(third,first)
 assert.equal(third.length,2)
})
