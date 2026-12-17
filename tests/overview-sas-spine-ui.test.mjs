import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('overview operating loop carries the sas verified truth spine',()=>{
 const app=readFileSync('app.js','utf8')
 assert.ok(app.includes("[brainInfo,artifactMirrorData,sasMirrorConnectorData]=await Promise.all([api('brain-summary'),api('artifact-mirror'),api('sas-mirror-connector')])"),'overview loads mirror and connector truth')
 assert.ok(app.includes('${sasTruthStrip(artifactMirrorData,sasMirrorConnectorData)}${loopConstellation(steps)}'),'truth spine precedes operating constellation')
 assert.ok(app.includes('SAS VERIFIED TRUTH SPINE'),'shared truth strip is reused rather than duplicated')
})
