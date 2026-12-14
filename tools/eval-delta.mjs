#!/usr/bin/env node
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {compareEvalReports,evalDeltaMarkdown,improvementProposals} from '../improvement.mjs'

function args(){
 const out={baseline:'runtime/grader-eval-baseline.json',candidate:'runtime/grader-eval.json',report:'runtime/eval-delta.json',markdown:'runtime/eval-delta.md'}
 for(const arg of process.argv.slice(2)){
  const [key,value]=arg.replace(/^--/,'').split('=',2)
  out[key]=value??true
 }
 return out
}
const opts=args()
const baseline=JSON.parse(readFileSync(opts.baseline,'utf8'))
const candidate=JSON.parse(readFileSync(opts.candidate,'utf8'))
const comparison=compareEvalReports(baseline,candidate)
const proposals=improvementProposals(candidate)
const result={...comparison,proposals}
mkdirSync(dirname(opts.report),{recursive:true})
writeFileSync(opts.report,JSON.stringify(result,null,2)+'\n')
writeFileSync(opts.markdown,evalDeltaMarkdown(comparison,proposals))
console.log(JSON.stringify({passed:comparison.passed,providers:comparison.providers,regressions:comparison.regressions,report:opts.report,markdown:opts.markdown},null,2))
if(!comparison.passed)process.exit(1)
