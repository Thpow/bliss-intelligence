#!/usr/bin/env node
import {
 gitHistoryRecords,
 importObsidianVault,
 importRecords,
 sessionLogRecords,
 slackExportRecords,
 watchObsidianVault,
 webChatRecords
} from '../corpus/importers.mjs'

function usage(){
 console.log(`usage: node tools/import-captures.mjs --corpus=DIR [capture switches]

Independent capture switches (repeatable, comma-separated, file or directory):
  --claude=PATH       Claude Code session JSONL logs
  --codex=PATH        Codex session JSONL logs
  --web-chat=PATH     ChatGPT/Claude web export JSON
  --obsidian=DIR      Obsidian vault markdown scan
  --git=DIR           git repository history
  --slack=PATH        Slack export JSON
  --watch             keep watching the Obsidian vault after import
`)
}

function values(argv,name){
 return argv.filter(arg=>arg===`--${name}`||arg.startsWith(`--${name}=`)).flatMap(arg=>{
  if(arg===`--${name}`)return []
  return arg.slice(name.length+3).split(',').filter(Boolean)
 })
}

const argv=process.argv.slice(2)
if(argv.includes('--help')||argv.includes('-h')){usage();process.exit(0)}
const corpus=values(argv,'corpus')[0]||'runtime/corpus'
const results=[]

function run(source,paths,recordsFor){
 for(const path of paths){
  const result=importRecords(corpus,source,recordsFor(path))
  results.push(result)
  console.log(`${source}: ${path} imported=${result.imported} revised=${result.revised} skipped=${result.skipped} errors=${result.errors.length}`)
  for(const error of result.errors)console.error(`  ${error}`)
 }
}

run('claude',values(argv,'claude'),path=>sessionLogRecords(path,'claude'))
run('codex',values(argv,'codex'),path=>sessionLogRecords(path,'codex'))
run('web-chat',values(argv,'web-chat'),path=>webChatRecords(path))
run('git',values(argv,'git'),path=>gitHistoryRecords(path))
run('slack',values(argv,'slack'),path=>slackExportRecords(path))

for(const path of values(argv,'obsidian')){
 const result=importObsidianVault(corpus,path)
 results.push(result)
 console.log(`obsidian: ${path} imported=${result.imported} revised=${result.revised} skipped=${result.skipped} errors=${result.errors.length}`)
 for(const error of result.errors)console.error(`  ${error}`)
}

if(argv.includes('--watch')){
 const watchers=values(argv,'obsidian').map(path=>watchObsidianVault(corpus,path,{
  onImport(result){
   if(result.imported||result.revised||result.errors.length)console.log(`obsidian-watch: imported=${result.imported} revised=${result.revised} errors=${result.errors.length}`)
  },
  onError(error){console.error(`obsidian-watch: ${error.message}`)}
 }))
 if(watchers.length){
  console.log(`watching ${watchers.length} obsidian vault(s); ctrl-c to stop`)
  process.stdin.resume()
 }
}

if(!results.length&&!argv.includes('--watch'))usage()
process.exitCode=results.some(result=>result.errors.length)?1:0
