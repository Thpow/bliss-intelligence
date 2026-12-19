#!/usr/bin/env node
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'

const root=join(dirname(fileURLToPath(import.meta.url)),'..')
const forbiddenArchivePattern=/(^|\/)\.env$|secret|credential|token/i
const volatileCountTables=new Set(['session'])

function optionValue(name,fallback=null){
 const index=process.argv.indexOf(name)
 return index>=0?process.argv[index+1]:fallback
}
function sha256(file){return createHash('sha256').update(readFileSync(file)).digest('hex')}
function atomicWrite(file,value){
 mkdirSync(dirname(file),{recursive:true})
 const tmp=`${file}.tmp-${process.pid}`
 writeFileSync(tmp,`${JSON.stringify(value,null,2)}\n`)
 renameSync(tmp,file)
}
function run(command,args,{env=process.env,input=null,timeout=120000}={}){
 const result=spawnSync(command,args,{encoding:'utf8',env,input,timeout,maxBuffer:20*1024*1024})
 return {status:result.status,stdout:result.stdout||'',stderr:result.stderr||'',error:result.error?.message||null,signal:result.signal||null}
}
function psql({host,port,user,database,sql,password}){
 return run('psql',['-h',host,'-p',String(port),'-U',user,'-d',database,'-X','-q','-t','-A','-c',sql],{env:{...process.env,PGPASSWORD:password}})
}

export function validateShadowTarget({host,port,database}){
 const errors=[]
 if(!['127.0.0.1','localhost'].includes(host))errors.push('shadow restore host must be loopback')
 if(String(port)==='55432')errors.push('refusing production WWV Postgres port 55432')
 if(!/^[a-zA-Z0-9_]+$/.test(database))errors.push('shadow database name must be a simple identifier')
 if(!/shadow|rehearsal/i.test(database))errors.push('shadow database name must contain shadow or rehearsal')
 return errors
}

export function validateFallbackContainer(container){
 return /shadow|rehearsal/i.test(container||'')?null:'fallback docker container name must contain shadow or rehearsal'
}

export function verifyManifestFiles(manifest,baseDir){
 const rows=[]
 const errors=[]
 for(const file of manifest.files||[]){
  const path=resolve(baseDir,file.name)
  if(!path.startsWith(resolve(baseDir)))errors.push(`${file.name}: path escapes backup directory`)
  const row={name:file.name,path,exists:false,bytes:null,sha256:null,expectedBytes:file.bytes,expectedSha256:file.sha256,passed:false}
  if(existsSync(path)){
   row.exists=true
   row.bytes=statSync(path).size
   row.sha256=sha256(path)
   row.passed=row.bytes===file.bytes&&row.sha256===file.sha256
   if(!row.passed)errors.push(`${file.name}: byte or sha256 mismatch`)
  }else errors.push(`${file.name}: missing`)
  rows.push(row)
 }
 return {rows,errors}
}

if(import.meta.url===`file://${process.argv[1]}`){
 const manifestPath=optionValue('--manifest')
 const outPath=optionValue('--out',join(root,'runtime','unification-shadow-restore.json'))
 const host=optionValue('--pg-host','127.0.0.1')
 const port=String(optionValue('--pg-port','55433'))
 const user=optionValue('--pg-user','postgres')
 const database=optionValue('--pg-database','wwv_unification_shadow')
 const password=optionValue('--pg-password',process.env.PGPASSWORD||'postgres')
 const skipRestore=process.argv.includes('--verify-only')
 const report={format:'bliss-unification-shadow-restore/v0',verifiedAt:new Date().toISOString(),manifestPath,scratchOnly:true,liveAuthority:false,passed:false,errors:[],warnings:[],checks:{}}
 try{
  if(!manifestPath)throw Error('--manifest is required')
  const manifest=JSON.parse(readFileSync(manifestPath,'utf8'))
  const baseDir=dirname(resolve(manifestPath))
  report.checks.target={host,port,user,database,scratchValidationErrors:validateShadowTarget({host,port,database})}
  report.errors.push(...report.checks.target.scratchValidationErrors)
  const files=verifyManifestFiles(manifest,baseDir)
  report.checks.files=files.rows
  report.errors.push(...files.errors)
  const archive=(manifest.files||[]).find(file=>/\.tar\.(gz|xz)$/.test(file.name))
  const dump=(manifest.files||[]).find(file=>file.name.endsWith('.dump'))
  if(!archive)report.errors.push('compressed artifact tar missing from manifest')
  if(!dump)report.errors.push('Postgres dump missing from manifest')
  if(archive){
   const archivePath=resolve(baseDir,archive.name)
   const list=run('tar',['-tf',archivePath],{timeout:120000})
   report.checks.archiveList={status:list.status,entries:list.stdout?list.stdout.trim().split('\n').filter(Boolean).length:0,error:list.error,stderr:list.stderr.slice(0,500)}
   if(list.status!==0)report.errors.push(`artifact archive listing failed: ${list.stderr.slice(0,200)||list.error}`)
   else{
    const forbidden=list.stdout.split('\n').filter(name=>forbiddenArchivePattern.test(name))
    report.checks.archiveList.forbiddenNames=forbidden.length
    if(forbidden.length)report.errors.push(`artifact archive contains forbidden secret/credential/token-like filenames: ${forbidden.slice(0,5).join(', ')}`)
   }
  }
  if(!skipRestore&&report.errors.length===0){
   const target={host,port,user,database,password}
   for(const sql of [`DROP DATABASE IF EXISTS ${database}`,`CREATE DATABASE ${database}`]){
    const result=psql({...target,database:'postgres',sql})
    if(result.status!==0)report.errors.push(`scratch database setup failed: ${result.stderr.slice(0,300)||result.error}`)
   }
   if(report.errors.length===0){
    const dumpPath=resolve(baseDir,dump.name)
    const restore=run('pg_restore',['-h',host,'-p',String(port),'-U',user,'-d',database,'--no-owner','--no-privileges',dumpPath],{env:{...process.env,PGPASSWORD:password},timeout:120000})
    report.checks.pgRestore={status:restore.status,error:restore.error,stderr:restore.stderr.slice(0,1000),method:'host'}
    if(restore.status!==0&&/unsupported version/.test(restore.stderr)){
     const container=optionValue('--docker-pg-container','wwv-rehearsal-pg')
     const containerError=validateFallbackContainer(container)
     if(containerError)report.errors.push(containerError)
     else{
      const remoteDump=`/tmp/unification-shadow-${process.pid}.dump`
      const copy=run('docker',['cp',dumpPath,`${container}:${remoteDump}`],{timeout:120000})
      const dockerRestore=copy.status===0?run('docker',['exec',container,'pg_restore','-U',user,'-d',database,'--no-owner','--no-privileges',remoteDump],{timeout:120000}):copy
      const cleanup=run('docker',['exec',container,'rm','-f',remoteDump],{timeout:30000})
      report.checks.pgRestore={status:dockerRestore.status,error:dockerRestore.error,stderr:dockerRestore.stderr.slice(0,1000),method:`docker:${container}`,copyStatus:copy.status,cleanupStatus:cleanup.status,hostUnsupportedVersion:true}
      if(dockerRestore.status!==0)report.errors.push(`pg_restore failed in fallback container: ${dockerRestore.stderr.slice(0,300)||dockerRestore.error}`)
     }
    }else if(restore.status!==0)report.errors.push(`pg_restore failed: ${restore.stderr.slice(0,300)||restore.error}`)
   }
   if(report.errors.length===0){
    const counts={}
    for(const [table,expected] of Object.entries(manifest.databaseCounts||{})){
     if(!/^[a-z][a-z0-9_]*$/i.test(table)){
      report.errors.push(`manifest table name is unsafe: ${table}`)
      continue
     }
     const result=psql({...target,database,sql:`select count(*) from "${table}"`})
     const actual=result.status===0?Number(result.stdout.trim()):null
     counts[table]={expected,actual,passed:actual===expected,volatileNonCritical:volatileCountTables.has(table)}
     if(result.status!==0)report.errors.push(`count query failed for ${table}: ${result.stderr.slice(0,200)||result.error}`)
     else if(actual!==expected&&volatileCountTables.has(table))report.warnings.push(`volatile non-critical count drift for ${table}: manifest ${expected}, restored ${actual}; auth/session rows are not migration authority`)
     else if(actual!==expected)report.errors.push(`count mismatch for ${table}: expected ${expected} restored ${actual}`)
    }
    report.checks.databaseCounts=counts
   }
   if(archive){
    const temp=mkdtempSync(join(tmpdir(),'bliss-shadow-artifacts-'))
    try{
     const extract=run('tar',['-xf',resolve(baseDir,archive.name),'-C',temp],{timeout:120000})
     report.checks.artifactExtract={status:extract.status,error:extract.error,stderr:extract.stderr.slice(0,500)}
     if(extract.status!==0)report.errors.push(`artifact extraction failed: ${extract.stderr.slice(0,200)||extract.error}`)
     else{
      if(manifest.chainSqliteChunks){
       const reconstruct=run('python3',[join(root,'tools','restore-chunked-sqlite.py'),baseDir,temp],{timeout:120000})
       report.checks.chunkedSqliteReconstruction={status:reconstruct.status,stdout:reconstruct.stdout.trim().slice(0,500),stderr:reconstruct.stderr.slice(0,500),error:reconstruct.error}
       if(reconstruct.status!==0)report.errors.push(`chunked chain SQLite reconstruction failed: ${reconstruct.stderr.slice(0,200)||reconstruct.error}`)
      }
      const chainPath=join(temp,'runtime','trading-desk','intelligence','chain-timeseries.sqlite3')
      const trackPath=join(temp,'runtime','unification','dashboard','geo-track-history.json')
      if(!existsSync(chainPath))report.errors.push('artifact archive/chunk reconstruction is missing runtime chain-timeseries.sqlite3')
      else{
       const probe=run('python3',['-c','import sqlite3,sys,json;db=sqlite3.connect(sys.argv[1]);print(json.dumps(db.execute("select interval,count(*),count(distinct symbol) from underlying_bars group by interval order by interval").fetchall()))',chainPath],{timeout:30000})
       report.checks.chainTimeseriesCounts={status:probe.status,rows:probe.stdout.trim(),stderr:probe.stderr.slice(0,300)}
       if(probe.status!==0)report.errors.push(`archived chain-timeseries.sqlite3 cannot be queried: ${probe.stderr.slice(0,160)||probe.error}`)
       else{
        try{
         const rows=JSON.parse(probe.stdout.trim()||'[]')
         report.checks.chainTimeseriesCounts.parsed=rows
         const daily=rows.find(row=>row[0]==='1d'),fiveMinute=rows.find(row=>row[0]==='5m')
         if(!daily||daily[1]<=0||!fiveMinute||fiveMinute[1]<=0)report.errors.push('archived chain-timeseries.sqlite3 lacks nonzero daily or 5m underlying bars')
        }catch(error){report.errors.push(`archived chain-timeseries count output is invalid: ${error.message}`)}
       }
      }
      if(!existsSync(trackPath))report.errors.push('artifact archive is missing native geo-track-history.json')
      else{
       try{
        const track=JSON.parse(readFileSync(trackPath,'utf8'))
        const entities=track.entities||{}
        const pointCount=Object.values(entities).reduce((sum,row)=>sum+((row.points||[]).length),0)
        report.checks.geoTrackHistory={format:track.format,entityCount:Object.keys(entities).length,pointCount}
        if(track.format!=='wwv-geo-track-history/v0')report.errors.push('archived geo-track-history format is not wwv-geo-track-history/v0')
       }catch(error){report.errors.push(`archived geo-track-history cannot be parsed: ${error.message}`)}
      }
     }
    }finally{rmSync(temp,{recursive:true,force:true})}
   }
  }
  if(skipRestore)report.warnings.push('verify-only mode: scratch database restore was not attempted')
 }catch(error){
  report.errors.push(error.message)
 }
 report.passed=report.errors.length===0
 atomicWrite(outPath,report)
 if(!report.passed){
  console.error(`unification shadow restore rehearsal failed: ${report.errors.join('; ')}`)
  process.exit(1)
 }
 console.log(`unification shadow restore rehearsal ok: tables=${Object.keys(report.checks.databaseCounts||{}).length} archiveEntries=${report.checks.archiveList?.entries??0}`)
}
