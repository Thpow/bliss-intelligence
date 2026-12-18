const colors={research:'#62d8ff',trading:'#70eeb6',operations:'#f7ba7c',outlets:'#df8c88',human:'#bba1ff'}
const regionOrder=['operations','research','trading','outlets','human']
const replayStates=new Map()
const topicColors=[
 ['conflict',['conflict','war','geopolitical','sanction'],'#ff607e'],
 ['aviation',['aviation','aircraft','flight','adsb','airport'],'#8fe7ff'],
 ['energy',['energy','power','electric','caiso','oil','gas'],'#ffd166'],
 ['maritime',['maritime','vessel','ship','tanker','port','ais'],'#bba1ff'],
 ['weather',['weather','aurora','storm','climate','noaa'],'#8ab4ff'],
 ['market',['market','finance','treasury','yield','stock','macro'],'#70eeb6'],
 ['environment',['environment','natural-disaster','wildfire','earthquake','volcano','disaster'],'#ff9b62'],
 ['infrastructure',['infrastructure','data-center','datacenter','grid','logistics'],'#f7ba7c'],
 ['space',['space','satellite','orbital','launch'],'#d8b4fe'],
 ['economic',['economic','macro-calendar','macro','rates','inflation'],'#70eeb6'],
 ['military',['military','defense','missile','navy'],'#ff4d88'],
 ['intelligence',['intelligence','news','sentiment'],'#ff8ab7']
]
function topicFor(entry){
 const text=`${(entry.sourceRefs||[]).join(' ')} ${entry.body||entry.excerpt||''}`.toLowerCase()
 for(const [topic,terms] of topicColors)if(terms.some(term=>text.includes(term)))return topic
 return null
}
function neuronColor(entry){
 const topic=topicFor(entry)
 return topicColors.find(([key])=>key===topic)?.[2]||colors[entry.region]||'#62d8ff'
}
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')

function firstLine(entry){
 const text=String(entry?.body||entry?.excerpt||'').split('\n').map(line=>line.trim()).find(Boolean)||''
 return text.length>190?`${text.slice(0,187)}…`:text
}

function brainOperatorSummary(brain){
 const entries=brain?.entries||[]
 const latest=entries.at(-1)
 const count=brain?.count||entries.length||0
 const latestAt=latest?.at?new Date(latest.at).toLocaleString():'no sealed entry'
 const line=firstLine(latest)||'No sealed memory is available yet; the graph is truthful structure rather than evidence.'
 return `<div class="brainoperator"><section><small>MEMORY STATE</small><b>${count.toLocaleString()} sealed · hash-chained</b><span>head ${esc(brain?.head?.slice(0,12)||'empty')} · provenance-preserving recall</span></section><section><small>LATEST MEMORY</small><b>${esc(latest?.region||'none')} · ${esc(latestAt)}</b><span>${esc(line)}</span></section><section><small>OPERATOR USE</small><b>lens → neuron → lineage</b><span>Click a neuron for exact provenance; raw machine evidence remains preserved below.</span></section></div>`
}

export function brainView(brain,activeRegion='all'){
 const count=brain?.count||0
 const counts=brain?.counts||{}
 const ordered=[...regionOrder.filter(key=>counts[key]),...Object.keys(counts).filter(key=>!regionOrder.includes(key))]
 const lenses=[['all',count],...ordered.map(key=>[key,counts[key]])]
 return `<div class="grid brain"><article class="braincanvas"><div class="row"><h2>Growing brain</h2><small>SEALED CORPUS &middot; DRAG PAN &middot; WHEEL ZOOM</small></div>
 <div class="key brainlenses" id="brainkey">${lenses.map(([key,value])=>`<button type="button" class="brainlens ${activeRegion===key?'on':''}" data-brain-region="${esc(key)}" aria-pressed="${activeRegion===key}" style="color:${colors[key]||'#62d8ff'}">&#9679; ${esc(key)} ${value}</button>`).join('')}</div>
 <canvas id="braingraph" aria-label="Growing brain visualization of sealed corpus entries"></canvas>
 <div class="braintime"><button id="brainplay" type="button">REPLAY</button><input id="braintime" type="range" min="0" max="0" value="0" step="1" aria-label="Replay corpus growth through time"><small id="brainclock">live</small></div>
 <small id="brainprobe">${count} sealed entries &middot; lens ${esc(activeRegion)} &middot; head ${esc(brain?.head?.slice(0,12)||'empty')} &middot; hover/click a neuron</small></article>
 <article class="brainreaderpanel"><div class="row"><h2>Entry reader</h2><small>OPERATOR SUMMARY FIRST · RAW LINEAGE BELOW</small></div>${brainOperatorSummary(brain)}<div id="braindetail" class="scroll"><p>Select a neuron to inspect its sealed memory entry, provenance, parents and source references.</p></div></article></div>`
}

function noise(id,salt=0){
 return parseInt(id.slice(salt*2,salt*2+2),16)/255
}

function layout(entries,w,h){
 const n=Math.max(entries.length,1),golden=Math.PI*(3-Math.sqrt(5))
 return entries.map((entry,i)=>{
  const chain=n===1?0:i/(n-1),vertical=chain*2-1
  const spineX=Math.sin(vertical*Math.PI*2.25)*w*.045
  const spineY=vertical*h*.72
  const region=Math.max(0,regionOrder.indexOf(entry.region))
  const theta=i*golden+noise(entry.id,3)*.35
  const side=noise(entry.id,1)>.5?1:-1
  const spreadX=w*(.245+region*.028+noise(entry.id,2)*.095)
  const spreadY=Math.min(w,h)*(.16+region*.02+noise(entry.id,2)*.075)
  const x=w/2+spineX+side*Math.abs(Math.cos(theta))*spreadX+(noise(entry.id,4)-.5)*w*.026
  const y=h/2+spineY+Math.sin(theta)*spreadY+(noise(entry.id,5)-.5)*h*.026
  return {entry,x,y,chain}
 })
}

function neuron(c,node,active=false,fresh=false){
 const entry=node.entry,color=neuronColor(entry)
 const r=(active?4.6:fresh?3.8:2.15+noise(entry.id,6)*1.5)
 c.fillStyle=color+(active?'70':'2e')
 c.beginPath();c.arc(node.x,node.y,r*4.2,0,Math.PI*2);c.fill()
 c.fillStyle=color+(active?'ff':'e8')
 c.beginPath();c.arc(node.x,node.y,r,0,Math.PI*2);c.fill()
 c.fillStyle='#ffffffd8'
 c.beginPath();c.arc(node.x-r*.22,node.y-r*.22,Math.max(.55,r*.18),0,Math.PI*2);c.fill()
}
function curvedLink(c,a,b,color,alpha='30'){
 const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,dx=b.x-a.x,dy=b.y-a.y,length=Math.max(1,Math.hypot(dx,dy))
 const bend=Math.min(30,length*.16)*(noise(a.entry.id,7)>.5?1:-1)
 const qx=mx+(-dy/length)*bend,qy=my+(dx/length)*bend
 c.strokeStyle=color+(alpha==='3d'?'18':'0d');c.lineWidth=2.15
 c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo(qx,qy,b.x,b.y);c.stroke()
 c.strokeStyle=color+alpha;c.lineWidth=.62
 c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo(qx,qy,b.x,b.y);c.stroke()
}
function semanticLinks(nodes){
 const links=[]
 for(let i=1;i<nodes.length;i++)links.push([nodes[i-1],nodes[i],.95])
 for(const node of nodes){
  let best=null
  for(const other of nodes){
   if(other===node)continue
   const d=Math.hypot(other.x-node.x,other.y-node.y)
   if(d>1&&(!best||d<best.d))best={other,d}
  }
  if(best)links.push([node,best.other,.28])
 }
 return links
}

function renderGenesisScaffold(c,w,h){
 const cx=w/2,cy=h/2,radius=Math.min(w,h)*.305
 const glow=c.createRadialGradient(cx,cy,0,cx,cy,radius*1.65)
 glow.addColorStop(0,'rgba(86,244,183,.16)')
 glow.addColorStop(.45,'rgba(86,201,255,.07)')
 glow.addColorStop(1,'rgba(6,15,23,0)')
 c.fillStyle=glow
 c.fillRect(cx-radius*1.75,cy-radius*1.25,radius*3.5,radius*2.5)
 c.save()
 c.translate(cx,cy)
 for(const [index,scale] of [[0,1],[1,.72],[2,.48]]){
  c.strokeStyle=index?'#56c9ff24':'#56f4b735'
  c.lineWidth=index?0.75:1.15
  c.setLineDash(index?[3,7]:[])
  c.beginPath()
  c.ellipse(0,0,radius*1.32*scale,radius*.58*scale,index*.42-.32,0,Math.PI*2)
  c.stroke()
 }
 c.setLineDash([])
 const stages=['CAPTURE','SEAL','RECALL','CITE'].map((label,index)=>{
  const angle=(-90+index*90)*Math.PI/180
  return {label,x:Math.cos(angle)*radius*1.05,y:Math.sin(angle)*radius*.49}
 })
 c.strokeStyle='#8fe7ff32';c.lineWidth=.72
 for(let index=0;index<stages.length;index++){
  const a=stages[index],b=stages[(index+1)%stages.length]
  c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo(a.x*.28+b.x*.28,a.y*.28+b.y*.28,b.x,b.y);c.stroke()
 }
 for(const [index,stage] of stages.entries()){
  c.fillStyle=index===1?'#56f4b720':'#56c9ff18'
  c.beginPath();c.arc(stage.x,stage.y,8.5,0,Math.PI*2);c.fill()
  c.strokeStyle=index===1?'#56f4b7aa':'#56c9ff88';c.lineWidth=1
  c.beginPath();c.arc(stage.x,stage.y,5.4,0,Math.PI*2);c.stroke()
  c.fillStyle='#eaf6f4cc';c.font='bold 6.8px Consolas,monospace';c.textAlign='center'
  c.fillText(stage.label,stage.x,stage.y+(stage.y<0?-12:16))
 }
 c.fillStyle='#061219ee';c.strokeStyle='#56f4b7aa';c.lineWidth=1.4
 c.beginPath();c.arc(0,0,20,0,Math.PI*2);c.fill();c.stroke()
 c.strokeStyle='#56c9ff66';c.lineWidth=.8
 c.beginPath();c.arc(0,0,27,0,Math.PI*2);c.stroke()
 c.fillStyle='#56f4b7';c.font='bold 7px Consolas,monospace';c.textAlign='center'
 c.fillText('GENESIS',0,-2)
 c.fillStyle='#8fb3c7';c.font='6.5px Consolas,monospace'
 c.fillText('0 ENTRY',0,6)
 c.fillStyle='#67d6ff99';c.font='7px Consolas,monospace'
 c.fillText('STRUCTURE ONLY — NO SEALED MEMORY',0,radius*.86)
 c.restore()
}

function renderScene(nodes,w,h,scale){
 const scene=document.createElement('canvas')
 scene.width=Math.ceil(w*scale);scene.height=Math.ceil(h*scale)
 const c=scene.getContext('2d')
 c.scale(scale,scale)
 c.clearRect(0,0,w,h)
 c.lineWidth=.62
 for(const [a,b,weight] of semanticLinks(nodes))curvedLink(c,a,b,neuronColor(a.entry),weight>.5?'3d':'1f')
 c.lineWidth=1.05
 c.strokeStyle=nodes.length?'#e8fbff52':'#56c9ff20';c.lineWidth=nodes.length?3.1:1.35;c.beginPath()
 for(let i=0;i<=80;i++){
  const p=i/80,v=p*2-1,x=w/2+Math.sin(v*Math.PI*2.25)*w*.045,y=h/2+v*h*.72
  i?c.lineTo(x,y):c.moveTo(x,y)
 }
 c.stroke()
 if(!nodes.length)renderGenesisScaffold(c,w,h)
 c.globalCompositeOperation='lighter'
 for(const node of nodes){
  const color=neuronColor(node.entry)
  c.strokeStyle=color+'38';c.lineWidth=.58
  for(let branch=0;branch<5;branch++){
   const angle=noise(node.entry.id,8+branch)*Math.PI*2+branch*1.27
   const length=7+noise(node.entry.id,12+branch)*19
   const ex=node.x+Math.cos(angle)*length,ey=node.y+Math.sin(angle)*length
   const qx=node.x+Math.cos(angle+.45)*length*.58,qy=node.y+Math.sin(angle+.45)*length*.58
   c.beginPath();c.moveTo(node.x,node.y);c.quadraticCurveTo(qx,qy,ex,ey);c.stroke()
   const twigAngle=angle+(noise(node.entry.id,18+branch)>.5?.72:-.72)
   const twigLength=length*(.32+noise(node.entry.id,22+branch)*.24)
   c.beginPath();c.moveTo(ex,ey);c.lineTo(ex+Math.cos(twigAngle)*twigLength,ey+Math.sin(twigAngle)*twigLength);c.stroke()
  }
  neuron(c,node)
 }
 c.globalCompositeOperation='source-over'
 return scene
}

export function paintBrain(canvas,brain,onSelect,selectedId){
 if(canvas.brainFrame!==undefined){cancelAnimationFrame(canvas.brainFrame);canvas.brainFrame=undefined}
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 const d=devicePixelRatio||1,w=canvas.clientWidth,h=canvas.clientHeight
 canvas.width=w*d;canvas.height=h*d
 const c=canvas.getContext('2d')
 const nodes=layout(brain?.entries||[],w,h)
 const times=[...new Set(nodes.map(node=>+new Date(node.entry.at)).filter(Number.isFinite))].sort((a,b)=>a-b)
 const replayKey=canvas.id||'brain'
 if(!replayStates.has(replayKey))replayStates.set(replayKey,{index:null,playing:false,lastAdvance:0,followLive:true})
 const replay=replayStates.get(replayKey)
 if(replay.index===null||replay.index>=times.length||(replay.followLive&&!replay.playing))replay.index=Math.max(0,times.length-1)
 const cutoffTime=()=>times.length?times[Math.max(0,Math.min(replay.index,times.length-1))]:Infinity
 const live=()=>!times.length||replay.index>=times.length-1
 const visibleNodes=()=>nodes.filter(node=>{const at=+new Date(node.entry.at);return Number.isFinite(at)?at<=cutoffTime():live()})
 let cam={k:1,x:0,y:0},hover=null,drag=null,selected=selectedId?nodes.find(node=>node.entry.id===selectedId)?.entry||null:null
 let scene=null,sceneKey='',frame=null
 function ensureScene(visible){
  const key=`${w}x${h}:${brain?.count||0}:${brain?.head||''}:${visible.length}:${cutoffTime()}:${visible.at(-1)?.entry.id||'empty'}`
  if(!scene||sceneKey!==key){scene=renderScene(visible,w,h,Math.max(2,d));sceneKey=key}
 }
 function transform(){c.setTransform(d,0,0,d,0,0);c.translate(w/2+cam.x,h/2+cam.y);c.scale(cam.k,cam.k);c.translate(-w/2,-h/2)}
 function freshNodes(visible){
  const reference=live()?Date.now():cutoffTime()
  return visible.filter(node=>reference-+new Date(node.entry.at)>=0&&reference-+new Date(node.entry.at)<5*60e3)
 }
 function updateTransport(visible){
  const slider=document.querySelector('#braintime'),button=document.querySelector('#brainplay'),clock=document.querySelector('#brainclock')
  if(slider){slider.max=Math.max(0,times.length-1);if(+slider.value!==replay.index)slider.value=replay.index}
  if(button)button.textContent=replay.playing?'PAUSE':live()?'REPLAY':'RESUME'
  if(clock)clock.textContent=live()?`live · ${nodes.length} entries`:`${new Date(cutoffTime()).toLocaleString()} · ${visible.length}/${nodes.length} entries`
 }
 function advanceReplay(now){
  if(!replay.playing)return
  if(replay.index>=times.length-1){replay.playing=false;replay.followLive=true;return}
  if(now-(replay.lastAdvance||0)<65)return
  replay.lastAdvance=now
  replay.index++
 }
 function schedule(){
  if(frame!==null)return
  canvas.brainFrame=requestAnimationFrame(now=>{
   if(canvas.brainFrame!==undefined)canvas.brainFrame=undefined
   frame=null
   if(canvas.isConnected)paint(now)
  })
  frame=canvas.brainFrame
 }
 function paint(now=performance.now()){
  if(!canvas.isConnected)return
  advanceReplay(now)
  const visible=visibleNodes()
  if(hover&&!visible.includes(hover))hover=null
  ensureScene(visible)
  c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h)
  transform()
  c.drawImage(scene,0,0,w,h)
  c.globalCompositeOperation='lighter'
  const pulse=1+Math.sin(now/190)*.16
  const fresh=freshNodes(visible)
  for(const node of fresh){
   c.save();c.translate(node.x,node.y);c.scale(pulse,pulse);c.translate(-node.x,-node.y)
   neuron(c,node,false,true)
   c.restore()
  }
  for(const node of [hover,selected?visible.find(x=>x.entry===selected):null])if(node)neuron(c,node,true)
  c.globalCompositeOperation='source-over'
  if(hover){
   c.fillStyle='#eaf6f4';c.font=`${Math.max(10,11/cam.k)}px Consolas,monospace`
   c.fillText(`${hover.entry.shortId} · ${hover.entry.region}`,hover.x+8/cam.k,hover.y-8/cam.k)
  }
  c.setTransform(d,0,0,d,0,0)
  c.fillStyle='#67d6ff88';c.font='10px Consolas,monospace'
  c.fillText(`BRAINSTEM / HASH CHAIN — ${visible.length}/${nodes.length}`,14,18)
  updateTransport(visible)
  if(replay.playing||(!reduced&&live()&&fresh.length))schedule()
 }
 function point(e){return{x:(e.offsetX-w/2-cam.x)/cam.k+w/2,y:(e.offsetY-h/2-cam.y)/cam.k+h/2}}
 function nearest(e){
  const p=point(e)
  let best=null
  for(const node of visibleNodes()){
   const d=Math.hypot(node.x-p.x,node.y-p.y)
   if(!best||d<best.d)best={node,d}
  }
  return best
 }
 function hit(e){
  const near=nearest(e)
  return near&&near.d<14/cam.k?near.node:null
 }
 canvas.onpointermove=e=>{
  if(drag){cam.x+=e.offsetX-drag.x;cam.y+=e.offsetY-drag.y;drag={x:e.offsetX,y:e.offsetY,sx:drag.sx,sy:drag.sy};paint();return}
  const next=hit(e)
  if(next!==hover){hover=next;const probe=document.querySelector('#brainprobe');if(probe)probe.textContent=hover?`${hover.entry.shortId} · ${hover.entry.region} · ${hover.entry.provenance} · ${new Date(hover.entry.at).toLocaleString()}`:'Hover/click a neuron';paint()}
  canvas.style.cursor=hover?'pointer':'grab'
 }
 canvas.onwheel=e=>{
  e.preventDefault()
  const before=point(e),old=cam.k
  cam.k=Math.min(8,Math.max(.35,cam.k*(e.deltaY<0?1.14:.88)))
  cam.x+=(old-cam.k)*(before.x-w/2)
  cam.y+=(old-cam.k)*(before.y-h/2)
  paint()
 }
 canvas.onpointerdown=e=>{drag={x:e.offsetX,y:e.offsetY,sx:e.offsetX,sy:e.offsetY};canvas.setPointerCapture(e.pointerId)}
 canvas.onpointerup=e=>{
  const moved=drag&&Math.hypot(e.offsetX-drag.sx,e.offsetY-drag.sy)>4
  drag=null
  const target=hit(e)||hover
  if(!moved&&target){selected=target.entry;onSelect?.(target.entry);paint()}
 }
 const slider=document.querySelector('#braintime'),button=document.querySelector('#brainplay')
 if(slider)slider.oninput=()=>{replay.index=+slider.value;replay.playing=false;replay.followLive=replay.index>=times.length-1;paint()}
 if(button)button.onclick=()=>{
  if(replay.playing)replay.playing=false
  else{
   if(live())replay.index=0
   replay.playing=true
   replay.followLive=false
   replay.lastAdvance=performance.now()
  }
  paint()
 }
 paint()
}

export function brainDetail(entry){
 if(!entry)return '<p>Select a neuron to inspect its sealed memory entry.</p>'
 return `<div class="row"><small>ENTRY ${esc(entry.shortId)} &middot; ${esc(entry.region)} &middot; ${esc(entry.provenance)}</small><span class="tag">${new Date(entry.at).toLocaleString()}</span></div>
 <div class="page entrybody"><p>${esc(entry.body||entry.excerpt).replace(/\n/g,'<br>')}</p></div>
 <h3>Provenance</h3><div class="line">source refs: ${entry.sourceRefs.map(esc).join(' · ')||'none'}</div>
 <div class="line">previous chain hash: ${esc(entry.prev||'genesis')}</div>
 <div class="line">parent revisions: ${entry.parents.map(id=>esc(id.slice(0,12))).join(' · ')||'none'}</div>`
}
