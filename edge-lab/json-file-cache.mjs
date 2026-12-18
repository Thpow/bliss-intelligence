import {createHash} from 'node:crypto'
import {existsSync,readFileSync,statSync} from 'node:fs'

const cache=new Map()

export function readJsonFileCachedMetadata(file){
 if(!existsSync(file))throw Error('dataset file unavailable')
 const stat=statSync(file)
 const key=`${stat.dev}:${stat.ino}:${stat.mtimeMs}:${stat.size}`
 const cached=cache.get(file)
 if(cached?.key===key)return cached
 const text=readFileSync(file,'utf8')
 const value=JSON.parse(text)
 const sourceHash=createHash('sha256').update(text).digest('hex')
 const entry={key,value,sourceHash}
 cache.set(file,entry)
 return entry
}

export function readJsonFileCached(file){
 return readJsonFileCachedMetadata(file).value
}
