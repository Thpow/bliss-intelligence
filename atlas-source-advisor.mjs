const CATEGORY_RELEVANCE={
 'prediction-markets':95,
 'macro-calendar':92,
 'official-rates':92,
 'fiscal-markets':90,
 'economic':86,
 'energy':84,
 'corporate-fundamentals':82,
 'etf-holdings':78,
 'maritime':78,
 'logistics':76,
 'cyber':74,
 'conflict':72,
 'aviation':70,
 'clinical-trials':66,
 'natural-disaster':64,
 'space':58,
 'infrastructure':54,
 'intelligence':50,
 'technology':42,
 'industrial':40,
 'market':80,
 'military':62,
}
const VALUE_PATTERN=/trading|market|price|rate|yield|treasury|commodity|energy|power|oil|gas|shipping|port|vessel|cargo|aviation|flight|weather|storm|conflict|war|cyber|sec|economic|inflation|employment|clinical|fda|prediction|polymarket|kalshi/i
const LOW_VALUE_PATTERN=/\btest\b|^test|fixture|example|covid|assessment.site|hospital|school|polling|water.well|recreational|cemetery|library/i

function sourceFamily(id){
 const parts=String(id||'').split('.')
 return String(parts[1]||parts[0]||'unknown').split('-')[0]
}

export function sourceActivationAdvice(source,{activeIds=[],categoryTotals=[]}={}){
 const active=new Set(activeIds)
 if(active.has(source.id))return null
 const id=String(source.id||'')
 const name=String(source.name||'')
 const category=String(source.category||'uncategorized')
 const profile=String(source.profile||'unknown')
 const text=`${id} ${name} ${category} ${source.format||''}`
 const totals=categoryTotals instanceof Map?categoryTotals.get(category):categoryTotals.find(row=>row.category===category)
 const total=Math.max(1,Number(totals?.total||1))
 const activeCount=Number(totals?.active||0)
 const activeRatio=activeCount/total
 let score=CATEGORY_RELEVANCE[category]??35
 const reasons=[]
 if(CATEGORY_RELEVANCE[category])reasons.push(`${category} evidence relevance ${CATEGORY_RELEVANCE[category]}`)
 if(activeRatio===0){score+=28;reasons.push('category currently unrepresented')}
 else if(activeRatio<0.005){score+=22;reasons.push('category coverage under 0.5%')}
 else if(activeRatio<0.02){score+=14;reasons.push('category coverage under 2%')}
 else if(activeRatio<0.08){score+=7;reasons.push('category coverage still sparse')}
 else {score-=8;reasons.push('category already comparatively represented')}
 if(profile==='core'){score+=12;reasons.push('curated core package')}
 if(profile.startsWith('generated')){score-=24;reasons.push('generated catalog candidate')}
 if(VALUE_PATTERN.test(text)){score+=12;reasons.push('name/category suggests continuing market or operational evidence')}
 if(LOW_VALUE_PATTERN.test(text)){score-=90;reasons.push('test/static civic-looking source penalty')}
 const cautions=['activation is one-way persistent; inspect the package before activating']
 if(profile.startsWith('generated'))cautions.push('generated metadata does not prove endpoint quality')
 cautions.push('inactive source has no runtime health yet')
 if(!VALUE_PATTERN.test(text))cautions.push('trading/evidence value is uncertain from catalog metadata')
 return {
  id:source.id,
  name:source.name,
  category,
  format:source.format,
  profile,
  score:Math.round(score),
  activeInCategory:activeCount,
  categoryTotal:total,
  categoryActiveRatio:Math.round(activeRatio*10000)/10000,
  reasons,
  cautions,
  recommendation:'inspect-first',
 }
}

export function activationAdvisor(catalog,{limit=8}={}){
 const sources=Array.isArray(catalog?.sources)?catalog.sources:[]
 const activeIds=catalog?.activeIds||[]
 const active=new Set(activeIds)
 const totals=new Map()
 for(const source of sources){
  const category=String(source.category||'uncategorized')
  const row=totals.get(category)||{category,total:0,active:0}
  row.total++
  if(active.has(source.id))row.active++
  totals.set(category,row)
 }
 const ranked=sources
  .map(source=>sourceActivationAdvice(source,{activeIds,categoryTotals:totals}))
  .filter(Boolean)
  .sort((a,b)=>b.score-a.score||String(a.name||a.id).localeCompare(String(b.name||b.id)))
 const candidates=[]
 const selectedCategories=new Map()
 const selectedFamilies=new Map()
 for(const candidate of ranked){
  if(candidates.length>=limit)break
  const count=selectedCategories.get(candidate.category)||0
  const family=sourceFamily(candidate.id)
  if(count>=2||selectedFamilies.has(family))continue
  selectedCategories.set(candidate.category,count+1)
  selectedFamilies.set(family,true)
  candidates.push(candidate)
 }
 for(const candidate of ranked){
  if(candidates.length>=limit)break
  if(!candidates.includes(candidate))candidates.push(candidate)
 }
 return {
  method:'metadata-heuristic-v1',
  evaluatedInactive:Math.max(0,sources.length-active.size),
  candidateCount:candidates.length,
  candidates,
  limitations:[
   'Recommendations use catalog metadata and active-category coverage only; they do not prove endpoint cost, redistribution rights, or trading value.',
   'Activation remains one-way persistent and operator-gated; inspect the source package and activate selectively.',
  ],
 }
}
