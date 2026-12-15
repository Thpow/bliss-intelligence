import {readFileSync,existsSync} from 'node:fs'

const money=n=>Math.round(n*100)/100
const delivered=id=>{try{return readFileSync(`vault/outlets/${id}.md`,'utf8').split('\n').filter(l=>l.startsWith('- ')).length}catch{return 0}}

export const outletNames={
  'signal-brief':'Signal Brief','replay-pro':'Replay Pro','atlas-api':'Catalyst Atlas',
  'desk-kit':'Agent Desk Kit','risk-memo':'Risk Memo','shuffle-calc':'Forever Shuffle'}

export function outlets({market,desk,jobs}){
  const active=jobs.filter(j=>['queued','waiting','running'].includes(j.status)).length
  const queued=jobs.filter(j=>['queued','waiting'].includes(j.status)).length
  const signal=desk.signalDetails.find(s=>s.ticker===market.symbol)||desk.signalDetails[0]
  const theory=desk.theories.find(t=>t.underlying===market.symbol&&t.verdict==='APPROVED')||desk.theories.find(t=>t.underlying===market.symbol)
  const mapped=desk.eventCount??desk.events.length
  const stale=!desk.date
  let shuffleItems=0
  try{shuffleItems=(readFileSync('../src/data.js','utf8').match(/item\(/g)||[]).length}catch{}
  const catalog=[
    {id:'signal-brief',centerId:'PC1',name:'Signal Brief',owner:'Editorial',channel:'paid email',price:9,fixed:45,target:10,
      evidence:signal?`${signal.ticker} ${signal.direction} / conf ${signal.confidence}`:'No matching archived signal',
      gate:'3 qualified readers request the second issue',status:signal?'armed':'draft',note:'Geo catalysts'},
    {id:'replay-pro',centerId:'PC3',name:'Replay Pro',owner:'Strategy',channel:'research tool',price:19,fixed:120,target:15,
      evidence:`${market.symbol} ${market.window}D replay / ${market.holdout.fills} holdout fills`,
      gate:'out-of-sample return stays positive after costs',status:market.holdout.test>0?'armed':'holdout',note:'SPY trend study'},
    {id:'atlas-api',centerId:'PC2',name:'Catalyst Atlas',owner:'Builder',channel:'embeddable map',price:29,fixed:160,target:12,
      evidence:`${mapped} located events / ${desk.unmatched} unmapped headlines`,
      gate:'2 analysts renew after one dated refresh',status:mapped>=6?'armed':'draft',note:'Geo catalysts'},
    {id:'desk-kit',centerId:'PC5',name:'Agent Desk Kit',owner:'Product',channel:'templates + skills',price:49,fixed:220,target:8,
      evidence:theory?`${theory.id} ${theory.underlying} / ${theory.verdict.toLowerCase()} ${theory.structure}`:'No matching theory',
      gate:'1 buyer completes the local setup checklist',status:theory?'armed':'draft',note:'Desk architecture'},
    {id:'risk-memo',centerId:'PC1',name:'Risk Memo',owner:'Risk',channel:'weekly memo',price:15,fixed:80,target:10,
      evidence:`max drawdown ${(market.drawdown*100).toFixed(1)}% / fees $${money(market.fees)}`,
      gate:'memo flags one decision someone would otherwise miss',status:'armed',note:'Holdout checklist'},
    {id:'shuffle-calc',centerId:'PC5',name:'Forever Shuffle',owner:'Product',channel:'companion web tool',price:6,fixed:60,target:25,
      evidence:shuffleItems?`${shuffleItems} priced items / engine + path tests present`:'Sibling app not found',
      gate:'100 sessions or 5 wishlist signups before any spend',status:existsSync('../src/data.js')?'armed':'draft',note:'wolc sibling app'}
  ].map(o=>({...o,breakEven:Math.ceil(o.fixed/o.price),targetMrr:o.price*o.target,deliverables:delivered(o.id)}))
  return {
    asOf:new Date(Math.floor(Date.now()/60000)*60000).toISOString(),
    gate:{cap:3,active,queued,paperPnl:market.points.at(-1).equity-10000,externalSpend:0,
      policy:'Research, drafts and paper experiments only. No broker, publishing, checkout or ad spend is connected.',
      skipped:[
        stale?'Every outlet: archive missing':mapped<6?'Catalyst Atlas: not enough located events':null,
        market.holdout.test<=0?'Replay Pro: holdout is not yet positive':null,
        desk.unmatched>20?'Atlas route density: too many unlocated items':null
      ].filter(Boolean)},
    outlets:catalog
  }
}
