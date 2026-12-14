#!/usr/bin/env node
import {trackRecordFromLedger,writeTrackRecord} from '../track-record.mjs'

const result=writeTrackRecord('docs/research/track-record.html',trackRecordFromLedger())
console.log(JSON.stringify(result))
