import {existsSync,readFileSync,statSync} from 'node:fs'

const cache=new Map()

export function readJsonFileCached(file){
 if(!existsSync(file))throw Error('dataset file unavailable')
 const stat=statSync(file)
 const key=`${stat.dev}:${stat.ino}:${stat.mtimeMs}:${stat.size}`
 const cached=cache.get(file)
 if(cached?.key===key)return cached.value
 const value=JSON.parse(readFileSync(file,'utf8'))
 cache.set(file,{key,value})
 return value
}
