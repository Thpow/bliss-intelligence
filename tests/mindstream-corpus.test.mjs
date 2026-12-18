import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import test from 'node:test'
import {mindstreamSignalCandidates,syncMindstreamEvidence} from '../corpus/mindstream-evidence.mjs'
import {readEntries,verifyCorpus} from '../corpus/sealed.mjs'

const thesis='long_straddle: SPY shows volatility pressure from ai-semiconductors, china-trade, cybersecurity across 5 source(s)'

function event(provider,confidence=.92){
 return {provider,source:provider,symbol:'SPY',centerId:'PC3',confidence,brief:thesis}
}

test('mindstream evidence groups equivalent desk and world-model signals into one stable candidate',()=>{
 const enriched=event('wwv-ai')
 enriched.source='wwv-ai · SPY'
 enriched.brief=`${thesis}; market movement confirms elevated volatility`
 const candidates=mindstreamSignalCandidates([event('sas-desk'),enriched,event('kalshi-market',.99)])
 assert.equal(candidates.length,1)
 assert.deepEqual(candidates[0].providers,['sas-desk','wwv-ai'])
 assert.match(candidates[0].marker,/^mindstream-signal:[a-f0-9]{24}$/)
})

test('mindstream evidence sync seals once and keeps the hash chain valid',()=>{
 const corpusDir=mkdtempSync(join(tmpdir(),'mindstream-corpus-'))
 const first=syncMindstreamEvidence({events:[event('sas-desk'),event('wwv-ai')],corpusDir,at:'2026-12-18T12:00:00Z'})
 assert.equal(first.added,1)
 const duplicate=syncMindstreamEvidence({events:[event('sas-desk'),event('wwv-ai')],corpusDir,at:'2026-12-18T12:05:00Z'})
 assert.equal(duplicate.added,0)
 assert.equal(duplicate.existing,1)
 const entries=readEntries(corpusDir)
 assert.equal(entries.length,1)
 assert.match(entries[0].body,/Provider evidence sas-desk/)
 assert.match(entries[0].body,/not causal proof or an execution instruction/)
 assert.match(entries[0].body,/sas-desk \+ wwv-ai|wwv-ai \+ sas-desk/)
 assert.equal(verifyCorpus(corpusDir).ok,true)
})

test('low confidence and ephemeral market rows are not sealed as synthesized evidence',()=>{
 assert.equal(mindstreamSignalCandidates([event('sas-desk',.7)]).length,0)
 assert.equal(mindstreamSignalCandidates([event('kalshi-market',.95)]).length,0)
})
