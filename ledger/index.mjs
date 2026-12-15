import {DatabaseSync} from 'node:sqlite'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdirSync,readdirSync,readFileSync} from 'node:fs'

const migrationsDir=fileURLToPath(new URL('./migrations',import.meta.url))
const modes=new Set(['paper','live'])

function requiredText(value,name){
 if(typeof value!=='string'||!value.trim())throw Error(`${name} is required`)
 return value.trim()
}

function isoNow(){return new Date().toISOString()}

function serializeRaw(raw){
 if(raw===undefined)return '{}'
 return JSON.stringify(raw)
}

function validateCommon(row){
 if(!modes.has(row.mode))throw Error('mode must be paper or live')
 for(const field of ['id','centerId','source','sourceRef'])requiredText(row[field],field)
}

function ledgerFields(row){
 validateCommon(row)
 return {
  id:requiredText(row.id,'id'),
  center_id:requiredText(row.centerId,'centerId'),
  mode:row.mode,
  source:requiredText(row.source,'source'),
  source_ref:requiredText(row.sourceRef,'sourceRef')
 }
}

export function migrateLedger(db,dir=migrationsDir){
 db.exec('PRAGMA foreign_keys = ON')
 db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))")
 const versions=readdirSync(dir).filter(file=>file.endsWith('.sql')).sort()
 for(const version of versions){
  const applied=db.prepare('SELECT version FROM schema_migrations WHERE version = ?').get(version)
  if(applied)continue
  const sql=readFileSync(join(dir,version),'utf8')
  db.exec('BEGIN IMMEDIATE')
  try{
   db.exec(sql)
   db.prepare('INSERT INTO schema_migrations(version) VALUES (?)').run(version)
   db.exec('COMMIT')
  }catch(error){
   db.exec('ROLLBACK')
   throw error
  }
 }
 return versions
}

export function openLedger(file){
 mkdirSync(dirname(file),{recursive:true})
 const db=new DatabaseSync(file)
 migrateLedger(db)
 return db
}

function upsert(db,table,columns,row){
 const values=columns.map(column=>row[column])
 const updates=columns.filter(column=>column!=='id').map(column=>`${column}=excluded.${column}`).join(', ')
 db.prepare(`INSERT INTO ${table}(${columns.join(',')}) VALUES (${columns.map(()=>'?').join(',')}) ON CONFLICT(id) DO UPDATE SET ${updates}`).run(...values)
}

export function upsertCenter(db,row){
 upsert(db,'centers',['id','name','source','source_ref','created_at','updated_at'],{
  id:requiredText(row.id,'id'),
  name:requiredText(row.name,'name'),
  source:requiredText(row.source,'source'),
  source_ref:requiredText(row.sourceRef,'sourceRef'),
  created_at:row.createdAt||isoNow(),
  updated_at:row.updatedAt||isoNow()
 })
}

export function upsertAccount(db,row){
 upsert(db,'accounts',['id','center_id','mode','source','source_ref','broker','name','currency','created_at','updated_at'],{
  ...ledgerFields(row),
  broker:requiredText(row.broker,'broker'),
  name:requiredText(row.name,'name'),
  currency:row.currency||'USD',
  created_at:row.createdAt||isoNow(),
  updated_at:row.updatedAt||isoNow()
 })
}

export function upsertOrder(db,row){
 upsert(db,'orders',['id','center_id','mode','source','source_ref','account_id','broker','symbol','side','quantity','order_type','limit_price','status','theory_id','placed_at','updated_at','raw_json'],{
  ...ledgerFields(row),
  account_id:row.accountId??null,
  broker:requiredText(row.broker,'broker'),
  symbol:requiredText(row.symbol,'symbol'),
  side:row.side,
  quantity:row.quantity,
  order_type:row.orderType,
  limit_price:row.limitPrice??null,
  status:requiredText(row.status,'status'),
  theory_id:row.theoryId??null,
  placed_at:row.placedAt||isoNow(),
  updated_at:row.updatedAt||isoNow(),
  raw_json:serializeRaw(row.raw)
 })
}

export function upsertFill(db,row){
 upsert(db,'fills',['id','center_id','mode','source','source_ref','order_id','price','quantity','fee','filled_at','raw_json'],{
  ...ledgerFields(row),
  order_id:requiredText(row.orderId,'orderId'),
  price:row.price,
  quantity:row.quantity,
  fee:row.fee??0,
  filled_at:row.filledAt||isoNow(),
  raw_json:serializeRaw(row.raw)
 })
}

export function upsertPosition(db,row){
 upsert(db,'positions',['id','center_id','mode','source','source_ref','account_id','symbol','quantity','average_price','updated_at','raw_json'],{
  ...ledgerFields(row),
  account_id:row.accountId??null,
  symbol:requiredText(row.symbol,'symbol'),
  quantity:row.quantity,
  average_price:row.averagePrice,
  updated_at:row.updatedAt||isoNow(),
  raw_json:serializeRaw(row.raw)
 })
}

export function upsertCashflow(db,row){
 upsert(db,'cashflows',['id','center_id','mode','source','source_ref','account_id','amount','currency','kind','occurred_at','raw_json'],{
  ...ledgerFields(row),
  account_id:row.accountId??null,
  amount:row.amount,
  currency:row.currency||'USD',
  kind:requiredText(row.kind,'kind'),
  occurred_at:row.occurredAt||isoNow(),
  raw_json:serializeRaw(row.raw)
 })
}

export function rows(db,table){
 return db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()
}
