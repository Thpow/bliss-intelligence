import Ajv2020 from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'
import {appendFileSync,mkdirSync,readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const contractRoot=fileURLToPath(new URL('.',import.meta.url))

export function contractNames(root=contractRoot){
 return readdirSync(root).filter(file=>file.endsWith('.schema.json')).map(file=>file.slice(0,-'.schema.json'.length)).sort()
}

export function loadValidators(root=contractRoot){
 const ajv=new Ajv2020({allErrors:true,strict:true})
 addFormats(ajv)
 const validators=new Map()
 for(const name of contractNames(root)){
  const schema=JSON.parse(readFileSync(join(root,`${name}.schema.json`),'utf8'))
  validators.set(name,ajv.compile(schema))
 }
 return validators
}

function errorText(errors){
 return (errors||[]).map(error=>`${error.instancePath||'/'} ${error.message}`).join('; ')
}

export function validateContract(name,payload,validators=loadValidators()){
 const validate=validators.get(name)
 if(!validate)return {valid:false,errors:[`unknown contract: ${name}`]}
 const valid=validate(payload)
 return valid?{valid:true,errors:[]}:{valid:false,errors:errorText(validate.errors).split('; ')}
}

export function writeContractRecord({dir,name,payload,at}){
 if(!dir)throw Error('dir is required')
 const validators=loadValidators()
 const result=validateContract(name,payload,validators)
 mkdirSync(dir,{recursive:true})
 if(result.valid){
  const file=join(dir,`${name}.jsonl`)
  appendFileSync(file,`${JSON.stringify(payload)}\n`)
  return {...result,file,quarantined:false}
 }
 const quarantineDir=join(dir,'quarantine')
 mkdirSync(quarantineDir,{recursive:true})
 const file=join(quarantineDir,`${name}.jsonl`)
 appendFileSync(file,`${JSON.stringify({quarantinedAt:at||new Date().toISOString(),contract:name,errors:result.errors,payload})}\n`)
 return {...result,file,quarantined:true}
}
