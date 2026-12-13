import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {randomBytes} from 'node:crypto'

// First launch only. Never replace an existing Obsidian registry.
const dir=resolve(process.env.APPDATA,'obsidian')
mkdirSync(dir,{recursive:true})
const id=randomBytes(8).toString('hex')
const vault={path:resolve(import.meta.dirname,'vault'),ts:Date.now(),open:true}
writeFileSync(resolve(dir,'obsidian.json'),JSON.stringify({vaults:{[id]:vault}}),{flag:'wx'})
