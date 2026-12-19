import {existsSync,readFileSync,readdirSync} from 'node:fs'

export const symbols=['SPY','QQQ','IWM','SMH','XLK','XLE','USO','XLF','XLV','XLI','ITA','JETS','GLD','SLV','TLT','HYG','UUP','DBA']

export async function history(symbol){
  if(!symbols.includes(symbol))throw Error('Unsupported ticker')
  const url=`https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?range=1y&interval=1d`
  const res=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(12000)})
  if(!res.ok)throw Error(`Yahoo Finance: ${res.status}`)
  const data=(await res.json()).chart.result[0]
  const prices=data.indicators.adjclose[0].adjclose
  const bars=data.timestamp.map((t,i)=>[new Date(t*1000).toISOString().slice(0,10),prices[i]])
    .filter(([date,p])=>Number.isFinite(p)&&p>0&&date<new Date().toISOString().slice(0,10))
  if(data.meta.symbol!==symbol||bars.length<60)throw Error('Incomplete market history')
  return {symbol,bars,updated:new Date().toISOString()}
}

export function replay({symbol,bars,updated},window=20){
  let equity=10000,high=equity,drawdown=0,held=false,fees=0
  const trades=[],points=[]
  for(let i=window;i<bars.length;i++){
    const [date,close]=bars[i],previous=bars[i-1][1]
    const target=previous>bars.slice(i-window,i).reduce((a,b)=>a+b[1],0)/window
    if(held)equity*=close/previous
    if(target!==held){
      const fee=equity*.0005
      fees+=fee
      equity-=fee
      trades.push({date,close,side:target?'Buy':'Sell',fee})
      held=target
    }
    high=Math.max(high,equity)
    drawdown=Math.max(drawdown,1-equity/high)
    points.push({date,equity,benchmark:10000*close/bars[window][1],close})
  }
  const split=Math.max(1,Math.floor(points.length*.7)),base=points[split-1]||points[0]
  return {symbol,window,updated,drawdown,fees,trades,points,held,
    holdout:{from:points[split]?.date||points.at(-1).date,train:points[split-1].equity/10000-1,
      test:points.at(-1).equity/base.equity-1,benchmark:points.at(-1).benchmark/base.benchmark-1,
      fills:trades.filter(t=>t.date>=(points[split]?.date||'')).length}}
}

const anchors=[
  ['Attu Station',-173.2,52.8,'Geophysical','SPY',/Attu|Aleutian|Rat Islands|Alaska|Spurr|Ugashik|Kanaga|Pavlof|Semisopochnoi|Aniakchak|Akutan|Okmok|Makushin|Veniaminof|Bogoslof/i],
  ['Hormuz',56.3,26.6,'Energy','USO',/Hormuz|tanker|Iran|IRGC|OPEC|Jeddah|Saudi gas|oil-export|crude/i],
  ['Sanaa',44.2,15.35,'Conflict','USO',/Yemen|Houthi/i],
  ['Kyiv',30.52,50.45,'Conflict','ITA',/Ukraine|Kyiv|Odesa|Black Sea|Zelenskyy|Russian strikes/i],
  ['Moscow',37.62,55.75,'Conflict','ITA',/Russia|Baltic|Kamchatka/i],
  ['Gaza City',34.47,31.5,'Conflict','ITA',/Gaza|Palestinian|West Bank|Israel|Hezbollah|Lebanon/i],
  ['Washington',-77.04,38.91,'Policy','SPY',/Nvidia.*Congress|Congress|Trump|Obamacare|Medicare|Buffett|Vanguard|Ackman|Court rejects/i],
  ['Vienna',16.37,48.21,'Energy','USO',/OPEC\+/i],
  ['Accra',-.19,5.56,'Banking','HYG',/Ghana.*bank/i],
  ['Beijing',116.4,39.9,'Chips','SMH',/chip.*China|China.*AI|loophole/i],
  ['Madrid',-3.7,40.42,'Policy','SPY',/Spain|Sánchez/i],
  ['London',-.13,51.51,'AI policy','QQQ',/UK PM|Britain|Burnham|Galway|Kerry/i],
  ['Mumbai',72.88,19.08,'Capital','SPY',/Rs |IPO|ONGC|Jindal|Seamec|Mirae|Woori|Hanwha/i],
  ['Sydney',151.21,-33.87,'Finance','HYG',/ASIC|Australia|Victorian|Qld/i],
  ['Seattle',-122.33,47.6,'Cloud','QQQ',/Amazon|AWS/i],
  ['San Francisco',-122.42,37.77,'AI','QQQ',/OpenAI|Anthropic|AI capabilities|AI bots|Tesla|SpaceX|Bitmine|Buterin|Ethereum/i],
  ['Quito',-78.47,-.18,'Climate','DBA',/Peru|Ecuador|El Niño/i],
  ['Cairo',31.24,30.04,'Conflict','SPY',/Cairo|Egypt/i],
  ['Bern',7.45,46.95,'Policy','ITA',/Switzerland|Swiss/i],
  ['Manila',120.98,14.6,'Policy','SPY',/Duterte|Philippines/i],
  ['Islamabad',73.05,33.68,'Policy','SPY',/Pakistan/i],
  ['Mexico City',-99.13,19.43,'Geophysical','SPY',/Mexico/i],
  ['Honolulu',-157.86,21.31,'Geophysical','SPY',/Hualalai|Haleakala|Hawaii/i],
  ['Dubai',55.27,25.2,'Capital','SPY',/Dubai/i],
  ['Singapore',103.82,1.35,'Finance','HYG',/Telemarketers|super|Singapore/i],
  ['Paris',2.35,48.86,'Policy','SPY',/Sarkozy|Libya/i]
]
const clean=s=>s.replace(/&apos;/g,"'").replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16))).replace(/&quot;/g,'"').trim()
const section=(text,name)=>text.split('## '+name)[1]?.split('\n##')[0]||''
const locate=line=>anchors.find(([,,,,,pattern])=>pattern.test(line))

export function atlas(){
  const candidates=[process.env.SAS_BORDERS,'/sas-web/borders.geojson','../sas-geo-intelligence/web/borders.geojson'].filter(Boolean)
  const path=candidates.find(candidate=>existsSync(candidate))
  if(!path)return []
  return JSON.parse(readFileSync(path,'utf8')).features.map(f=>({name:f.properties.admin,geometry:f.geometry}))
}

function theories(){
  const dir='../sas-geo-intelligence/trading-desk/theories'
  if(!existsSync(dir))return []
  return readdirSync(dir).filter(f=>/^T-\d{4}-\d+\.md$/.test(f)).sort().map(file=>{
    const text=readFileSync(dir+'/'+file,'utf8'),meta=Object.fromEntries([...text.matchAll(/^([a-z_]+):\s*(.+)$/gim)].map(m=>[m[1],m[2].trim()]))
    const verdict=(section(text,'Verdict')||section(text,'Verdict (analyst appends)')).match(/APPROVED|REJECTED|PROPOSED/i)?.[0].toUpperCase()||'PENDING'
    return {id:meta.id||file.slice(0,-3),status:meta.status||'unknown',created:meta.created,underlying:meta.underlying,
      structure:meta.structure,dte:+meta.dte||null,sizing:+meta.sizing_pct||null,confidence:meta.confidence,
      title:clean(text.match(/^# (.+)$/m)?.[1]||file),verdict}
  })
}


export function representativeEvents(events,limit=10000){
 if(events.length<=limit)return events
 const groups=new Map()
 for(const event of events){
  const kind=event.kind||'event'
  if(!groups.has(kind))groups.set(kind,[])
  groups.get(kind).push(event)
 }
 const selected=[]
 while(selected.length<limit){
  let advanced=false
  for(const group of groups.values()){
   if(!group.length)continue
   selected.push(group.shift())
   advanced=true
   if(selected.length>=limit)break
  }
  if(!advanced)break
 }
 return selected
}

export function deskFromIntelligence(snapshot,{source='wwv:market-intelligence'}={}){
  const news=Array.isArray(snapshot?.news)?snapshot.news:[]
  const correlations=Array.isArray(snapshot?.correlations)?snapshot.correlations:[]
  const newsById=new Map(news.map(item=>[item.id,item]))
  const tickerByEntity=new Map()
  for(const correlation of correlations){
    const entity=correlation.entityId||correlation.entity_id
    const item=newsById.get(correlation.newsId||correlation.news_id)
    const ticker=item?.impactedAssets?.[0]||item?.impacted_assets?.[0]
    if(entity&&ticker&&!tickerByEntity.has(entity))tickerByEntity.set(entity,ticker)
  }
  const worldEvents=Array.isArray(snapshot?.worldEvents)?snapshot.worldEvents:Array.isArray(snapshot?.world_events)?snapshot.world_events:[]
  const events=representativeEvents(worldEvents).map((event,index)=>{
    const entity=event.entityId||event.entity_id||`entity-${index+1}`
    return {
      id:`wwv-${entity}`,
      kind:event.kind||'event',
      title:event.label||entity,
      severity:Number.isFinite(Number(event.severity))?Number(event.severity):null,
      city:event.label||entity,
      coords:[Number(event.longitude),Number(event.latitude)],
      theme:event.kind||'World',
      ticker:tickerByEntity.get(entity)||null,
      source:event.pluginId||event.plugin_id||source,
      date:event.timestamp||snapshot?.generatedAt||snapshot?.generated_at||null
    }
  }).filter(event=>Number.isFinite(event.coords[0])&&Number.isFinite(event.coords[1]))
  const quotes=(snapshot?.quotes||[]).map(quote=>({ticker:quote.symbol,price:quote.price,change:quote.changePercent??quote.change_percent}))
  const signalDetails=(snapshot?.optionSignals||snapshot?.option_signals||[]).map(signal=>({
    ticker:signal.underlying||signal.symbol||signal.ticker,
    direction:signal.direction||signal.bias||'unknown',
    structure:signal.structure||signal.strategy||'signal',
    confidence:signal.confidence??null,
    score:signal.score??null,
    summary:signal.thesis||signal.summary||''
  }))
  return {
    date:snapshot?.generatedAt||snapshot?.generated_at||null,
    source,
    signals:signalDetails.map(item=>`${item.ticker} ${item.direction} ${item.structure} conf=${item.confidence} score=${item.score} | ${item.summary}`),
    signalDetails,
    quotes,
    events,
    theories:[],
    unmatched:Math.max(0,news.length-correlations.length),
    issues:[...(snapshot?.errors||[]),'Live wwv API snapshot consumed through the cross-service interface']
  }
}

export function desk(){
  const path=process.env.SAS_DESK_LATEST||['/sas-desk-output/intelligence/latest.md','/sas-intelligence/latest.md','../sas-geo-intelligence/trading-desk/intelligence/latest.md'].find(candidate=>existsSync(candidate))||'../sas-geo-intelligence/trading-desk/intelligence/latest.md'
  if(!existsSync(path))return {date:null,source:path,signals:[],signalDetails:[],quotes:[],events:[],theories:theories(),unmatched:0,issues:['Desk snapshot unavailable']}
  const text=readFileSync(path,'utf8')
  const date=text.split('\n')[0].match(/\d{4}-\d\d-\d\dT[\d:.]+Z/)?.[0]
  const quotes=section(text,'Quotes').split('\n').map(line=>line.match(/^- ([A-Z]+): ([\d.]+) \((-?[\d.]+)%\)$/))
    .filter(Boolean).map(m=>({ticker:m[1],price:+m[2],change:+m[3]}))
  const signalDetails=section(text,'Option signals').split('\n').map(line=>line.match(/^- ([A-Z]+) (bullish|bearish) (\S+) conf=([\d.]+) score=([\d.]+) \| (.+)$/))
    .filter(Boolean).map(m=>({ticker:m[1],direction:m[2],structure:m[3],confidence:+m[4],score:+m[5],summary:clean(m[6])}))
  const signals=signalDetails.map(s=>`${s.ticker} ${s.direction} ${s.structure} conf=${s.confidence} score=${s.score} | ${s.summary}`)
  const seen=new Set(),located=[]
  let unlocated=0
  const add=(kind,title,severity,source)=>{
    title=clean(title)
    if(seen.has(title))return
    seen.add(title)
    const anchor=locate(title)
    if(anchor)located.push({id:`geo-${located.length+1}`,kind,title,severity,city:anchor[0],coords:[anchor[1],anchor[2]],theme:anchor[3],ticker:anchor[4],source,date})
    else unlocated++
  }
  const world=section(text,'World events (severity >= 0.7)').split('\n').map(line=>line.match(/^- \[([^\]]+)\]\s+(.+?)\s*\(sev ([\d.]+)\)$/)).filter(Boolean)
  world.forEach(m=>add(m[1],m[2],+m[3],'World events'))
  section(text,'Top news').split('\n').filter(l=>l.startsWith('- ')).forEach(l=>add('news',l.slice(2),null,'Top news'))
  return {date,source:path,signals,signalDetails,quotes,events:located.slice(0,10000),theories:theories(),unmatched:unlocated,
    issues:['Point-in-time desk snapshot, not a live streaming feed','World-event labels are known to misclassify some Polymarket and conflict items']}
}
