import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {openLedger} from './ledger/index.mjs'
import {centerPnl} from './ledger/pnl.mjs'
import {attributeRoundTrips,summarizeTrips} from './ledger/attribution.mjs'

const esc=value=>String(value??'').replace(/[&<>"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[char]))
const money=value=>`${Number(value)<0?'-':''}$${Math.abs(Number(value)||0).toFixed(2)}`
const signed=value=>`<b class="${Number(value)>=0?'up':'down'}">${money(value)}</b>`

export function trackRecordData({attribution,pnl,now=new Date()}={}){
 const trips=attribution?.trips||[]
 return {
  generatedAt:now.toISOString(),
  attribution,
  modes:['live','paper'].map(mode=>{
   const modeTrips=trips.filter(trip=>trip.mode===mode)
   return {mode,trips:modeTrips,summary:summarizeTrips(modeTrips)}
  }),
  centers:pnl?.entries||[],
  totals:pnl?.totals||[],
  methodology:'Generated directly from the unified ledger and attribution engine. Losses are included. Historical unconfirmed sas exits are labeled reconstructed order intent, not broker fill truth. Paper and live modes remain separate.'
 }
}

export function trackRecordHtml(data){
 const trips=data.attribution?.trips||[]
 const sections=(data.modes||[]).filter(section=>section.summary.count>0)
 const centerRows=data.centers.map(center=>`<tr><td>${esc(center.centerId)}</td><td>${esc(center.centerName||'')}</td><td>${esc(center.mode)}</td><td>${money(center.revenue||0)}</td><td>${money(center.cost||0)}</td><td>${signed(center.net||0)}</td><td>${center.cashflowCount||0}</td></tr>`).join('')
 const tripRows=trips.map(trip=>`<tr><td><a href="#${esc(trip.theoryId)}">${esc(trip.theoryId)}</a></td><td>${esc(trip.underlying)}</td><td>${esc(trip.strategy)}</td><td>${esc(trip.mode||'unknown')}</td><td>${esc(trip.outcome)}</td><td>${signed(trip.netPnlUsd)}</td><td>${trip.r}R</td><td>${esc(trip.exitReason.replaceAll('_',' '))}</td></tr>`).join('')
 return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bliss Intelligence track record</title><style>
:root{color-scheme:dark;--bg:#071014;--panel:#0d1b23;--line:#24414c;--text:#d8edf3;--dim:#7295a2;--cyan:#62d8ff;--green:#70eeb6;--red:#df8c88}
body{margin:0;background:radial-gradient(ellipse at top,#132637,#071014 60%);color:var(--text);font:14px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}main{max-width:1180px;margin:auto;padding:42px 22px}h1{font-size:38px;margin:0}h2{color:var(--cyan);text-transform:uppercase;font-size:14px;letter-spacing:.1em;margin-top:32px}.cards{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin:22px 0}.card,section{background:#0b1720cc;border:1px solid var(--line);border-radius:13px;padding:16px}.card small{color:var(--dim);text-transform:uppercase;font-size:10px}.card b{display:block;font-size:24px;margin-top:6px}.up{color:var(--green)}.down{color:var(--red)}table{width:100%;border-collapse:collapse;font-size:12px}td,th{padding:8px;border-bottom:1px solid #1c303a;text-align:left;vertical-align:top}th{color:var(--dim);text-transform:uppercase;font-size:10px}a{color:var(--cyan)}.note{color:var(--dim)}.warning{border-color:#805f38;background:#21170d}
</style></head><body><main><small>BLISS INTELLIGENCE RESEARCH PORTAL</small><h1>Track record</h1><p class="note">Generated ${esc(data.generatedAt)} directly from the unified ledger. Live and reconstructed results are labeled; losses are included.</p>
${sections.map(section=>`<h2>${esc(section.mode)} mode round trips</h2><div class="cards"><div class="card"><small>Closed round trips</small><b>${section.summary.count}</b></div><div class="card"><small>Wins</small><b class="up">${section.summary.wins}</b></div><div class="card"><small>Losses</small><b class="down">${section.summary.losses}</b></div><div class="card"><small>Net reconstructed P&amp;L</small><b class="${Number(section.summary.netPnlUsd)>=0?'up':'down'}">${money(section.summary.netPnlUsd)}</b></div><div class="card"><small>Mean R</small><b>${section.summary.meanR}R</b></div></div>`).join('')||'<div class="cards"><div class="card"><small>Closed round trips</small><b>0</b></div></div>'}
<section class="warning"><b>Evidence caveat.</b> ${esc(data.methodology)}</section>
<h2>Center ledger</h2><section><table><thead><tr><th>Center</th><th>Name</th><th>Mode</th><th>Revenue</th><th>Costs</th><th>Net</th><th>Cashflows</th></tr></thead><tbody>${centerRows||'<tr><td colspan="7">No ledger cashflows yet.</td></tr>'}</tbody></table></section>
<h2>Closed round trips</h2><section><table><thead><tr><th>Theory</th><th>Symbol</th><th>Strategy</th><th>Mode</th><th>Outcome</th><th>Net</th><th>R</th><th>Exit</th></tr></thead><tbody>${tripRows||'<tr><td colspan="8">No closed round trips yet.</td></tr>'}</tbody></table></section>
</main></body></html>`
}

export function trackRecordFromLedger(ledgerFile='runtime/ledger.sqlite',{now=new Date()}={}){
 if(!existsSync(ledgerFile)){
  const attribution=attributeRoundTrips([])
  attribution.theoryAudit=attributeRoundTrips([],{theoryAudit:true}).summary
  return trackRecordData({attribution,pnl:{entries:[],totals:[]},now})
 }
 const db=openLedger(ledgerFile)
 try{
  const rows=db.prepare("select raw_json from orders where center_id='PC3' order by placed_at").all()
  const orders=rows.map(row=>JSON.parse(row.raw_json))
  const attribution=attributeRoundTrips(orders)
  attribution.theoryAudit=attributeRoundTrips(orders,{theoryAudit:true}).summary
  return trackRecordData({attribution,pnl:centerPnl(db),now})
 }finally{db.close()}
}

function substantiveFingerprint(data){
 return JSON.stringify(data,(key,value)=>key==='generatedAt'?undefined:value)
}

export function writeTrackRecord(file,data){
 mkdirSync(dirname(file),{recursive:true})
 const jsonFile=file.replace(/\.html$/,'.json')
 if(existsSync(file)&&existsSync(jsonFile)){
  try{
   const existing=JSON.parse(readFileSync(jsonFile,'utf8'))
   if(substantiveFingerprint(existing)===substantiveFingerprint(data))return {file,generatedAt:existing.generatedAt,unchanged:true}
  }catch{}
 }
 writeFileSync(file,trackRecordHtml(data))
 writeFileSync(jsonFile,`${JSON.stringify(data,null,2)}\n`)
 return {file,generatedAt:data.generatedAt,unchanged:false}
}
