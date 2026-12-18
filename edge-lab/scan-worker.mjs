import {scanEdgeEvidence} from './runner.mjs'
import {resolveEdgeLabDataDir} from '../edge-data-dir.mjs'

try{
 const result=scanEdgeEvidence({
  dataDir:resolveEdgeLabDataDir(),
  corpusDir:'runtime/corpus',
  vaultDir:'vault',
  stateFile:'runtime/edge-runner.json',
  force:process.env.EDGE_SCAN_FORCE==='1'
 })
 process.stdout.write(`${JSON.stringify({ok:result.errors.length===0,ran:result.ran.length,skipped:result.skipped.length,missing:result.missing.length,errors:result.errors})}\n`)
}catch(error){
 process.stderr.write(`${error?.stack||error}\n`)
 process.exitCode=1
}
