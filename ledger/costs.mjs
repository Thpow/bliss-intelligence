import {createHash} from 'node:crypto'
import {upsertCashflow,upsertCenter,rows} from './index.mjs'

export const opsCenter={id:'OPS',name:'Ops center',source:'cost-ledger',sourceRef:'default-cost-center'}
const centerNames={PC1:'Vigil Letter',PC2:'Atlas Alerts',PC3:'Options Desk',PC4:'Kalshi Maker',PC5:'Bliss Kit + Strategy Lab',OPS:'Ops center'}

function sha(value){return createHash('sha256').update(JSON.stringify(value)).digest('hex')}
function required(value,name){
 if(value===undefined||value===null||String(value).trim()==='')throw Error(`${name} is required`)
 return String(value).trim()
}
function money(value,name='amount'){
 const n=Number(value)
 if(!Number.isFinite(n)||n===0)throw Error(`${name} must be a non-zero number`)
 return Math.round(n*100)/100
}
function isoDate(value){
 const date=new Date(required(value,'occurred_at'))
 if(Number.isNaN(date))throw Error('occurred_at must be a date')
 return date.toISOString()
}
export function parseCsv(text){
 const rows=[];let row=[],cell='',quoted=false
 for(let i=0;i<text.length;i++){
  const ch=text[i]
  if(quoted){
   if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++}else quoted=false}
   else cell+=ch
  }else if(ch==='"')quoted=true
  else if(ch===','){row.push(cell);cell=''}
  else if(ch==='\n'){row.push(cell);rows.push(row);row=[];cell=''}
  else if(ch!=='\r')cell+=ch
 }
 if(cell||row.length){row.push(cell);rows.push(row)}
 if(!rows.length)return []
 const headers=rows.shift().map(h=>h.trim().toLowerCase().replaceAll('-','_'))
 return rows.filter(r=>r.some(cell=>cell.trim())).map((cells,index)=>{
  const out={rowNumber:index+2}
  headers.forEach((h,i)=>out[h]=cells[i]?.trim()??'')
  return out
 })
}
function first(row,names){for(const name of names)if(row[name])return row[name]}
function normalizeCost(row,sourceLabel){
 const provider=required(first(row,['provider','vendor','source'])||'unknown','provider').toLowerCase()
 const costType=required(first(row,['cost_type','type','category'])||'operations','cost_type').toLowerCase()
 const centerId=(first(row,['center_id','center','profit_center'])||'OPS').trim().toUpperCase()
 const occurredAt=isoDate(first(row,['occurred_at','date','at','timestamp']))
 const inputAmount=money(first(row,['amount','cost','usd','total']))
 const mode=(first(row,['mode'])||'live').toLowerCase()
 if(!['paper','live'].includes(mode))throw Error('mode must be paper or live')
 const currency=(first(row,['currency'])||'USD').toUpperCase()
 const sourceRef=first(row,['source_ref','invoice','id','object_id'])||`${sourceLabel}:row-${row.rowNumber??sha(row).slice(0,12)}`
 const description=first(row,['description','memo','name'])||`${provider} ${costType}`
 return {
  id:`cost-${sha({provider,costType,centerId,occurredAt,inputAmount,currency,sourceRef}).slice(0,32)}`,
  centerId,
  mode,
  source:'cost-ledger',
  sourceRef,
  accountId:first(row,['account_id','account'])||null,
  amount:-Math.abs(inputAmount),
  currency,
  kind:'fee',
  occurredAt,
  raw:{provider,costType,description,inputAmount}
 }
}
export function ensureCostCenter(db,centerId){
 upsertCenter(db,{id:centerId,name:centerNames[centerId]||`${centerId} center`,source:'cost-ledger',sourceRef:'cost-center'})
}
export function importCostRows(db,inputRows,sourceLabel='cost-input'){
 const imported=[]
 for(const row of inputRows){
  const cost=normalizeCost(row,sourceLabel)
  ensureCostCenter(db,cost.centerId)
  upsertCashflow(db,cost)
  imported.push(cost)
 }
 return imported
}
export function importCostCsv(db,text,sourceLabel='cost.csv'){
 return importCostRows(db,parseCsv(text),sourceLabel)
}
export function providerApiRows(payload,provider){
 const data=Array.isArray(payload)?payload:payload.data||payload.results||payload.costs||[]
 return data.map((item,index)=>({
  rowNumber:index+1,
  provider,
  cost_type:item.cost_type||item.type||item.bucket||item.line_item||'llm',
  center:item.center_id||item.center||item.metadata?.center||'OPS',
  occurred_at:item.occurred_at||item.date||item.start_time||item.timestamp,
  amount:item.amount??item.cost??item.amount_usd??item.value,
  currency:(item.currency||'USD').toUpperCase(),
  source_ref:item.id||item.object_id||`${provider}-api-${item.date||item.start_time||index}`,
  description:item.description||item.name||`${provider} API cost`,
  mode:'live'
 }))
}
export function monthlyCosts(db){
 const grouped=new Map()
 for(const row of rows(db,'cashflows')){
  if(row.source!=='cost-ledger')continue
  const raw=JSON.parse(row.raw_json||'{}')
  const month=row.occurred_at.slice(0,7)
  const key=[month,row.center_id,row.mode,raw.provider||'unknown',raw.costType||'operations'].join('|')
  const item=grouped.get(key)||{month,centerId:row.center_id,mode:row.mode,provider:raw.provider||'unknown',costType:raw.costType||'operations',amount:0,currency:row.currency,count:0}
  item.amount+=Math.abs(row.amount)
  item.count++
  grouped.set(key,item)
 }
 return [...grouped.values()].map(item=>({...item,amount:Math.round(item.amount*100)/100})).sort((a,b)=>a.month.localeCompare(b.month)||a.centerId.localeCompare(b.centerId)||a.provider.localeCompare(b.provider))
}
