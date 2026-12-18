const FULLSCREEN_TRIANGLE=new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1])

export function projectLatLon(lat,lon,rotation,tilt,cx,cy,radius){
 const cosLat=Math.cos(lat),sinLat=Math.sin(lat),angle=lon+rotation
 const x0=cosLat*Math.sin(angle),z0=cosLat*Math.cos(angle),y0=sinLat
 const y=y0*Math.cos(tilt)-z0*Math.sin(tilt)
 const z=y0*Math.sin(tilt)+z0*Math.cos(tilt)
 return {x:cx+x0*radius,y:cy-y*radius,z}
}

export function hexColor(value){
 const hex=String(value||'#81bdf7').replace('#','')
 const number=Number.parseInt(hex.length===3?hex.split('').map(c=>c+c).join(''):hex,16)
 if(!Number.isFinite(number))return [0.506,0.741,0.969]
 return [((number>>16)&255)/255,((number>>8)&255)/255,(number&255)/255]
}

export function entityAttributeData(rows){
 const data=new Float32Array(rows.length*6)
 rows.forEach((row,index)=>{
  const base=index*6,[r,g,b]=hexColor(row.color)
  data[base]=row.lon
  data[base+1]=row.lat
  data[base+2]=r
  data[base+3]=g
  data[base+4]=b
  data[base+5]=row.entity?.severity>=.8?1.45:1
 })
 return data
}

function appendCoordinateSegment(target,first,second){
 const lonDelta=Math.abs(first[1]-second[1])
 if(lonDelta>30)return
 const a=[first[1]*Math.PI/180,first[0]*Math.PI/180],b=[second[1]*Math.PI/180,second[0]*Math.PI/180]
 target.push(a[0],a[1],b[0],b[1],b[0],b[1],a[0],a[1])
}

function appendCoordinatePolyline(target,points){
 for(let index=1;index<points.length;index++)appendCoordinateSegment(target,points[index-1],points[index])
}

function appendCoordinateRing(target,ring){
 const stride=ring.length>900?6:ring.length>240?3:2
 const sampled=[]
 for(let index=0;index<ring.length;index+=stride)sampled.push([ring[index][1],ring[index][0]])
 if(ring.length&&sampled[sampled.length-1]!==ring[ring.length-1])sampled.push([ring[ring.length-1][1],ring[ring.length-1][0]])
 appendCoordinatePolyline(target,sampled)
}

export function buildGlobeLineCoordinates({borders=[]}={}){
 const grid=[]
 for(let lat=-60;lat<=60;lat+=30)appendCoordinatePolyline(grid,Array.from({length:73},(_,i)=>[lat,i*5]))
 for(let lon=-180;lon<180;lon+=30)appendCoordinatePolyline(grid,Array.from({length:37},(_,i)=>[-90+i*5,lon]))
 const coast=[]
 for(const feature of borders){
  const geometry=feature?.geometry||{}
  const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.type==='MultiPolygon'?geometry.coordinates:[]
  for(const polygon of polygons)for(const ring of polygon||[])appendCoordinateRing(coast,ring)
 }
 return {grid:new Float32Array(grid),coast:new Float32Array(coast)}
}

function shader(gl,type,source){
 const out=gl.createShader(type)
 gl.shaderSource(out,source)
 gl.compileShader(out)
 if(!gl.getShaderParameter(out,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(out)||'shader compile failed')
 return out
}

function program(gl,vertex,fragment){
 const out=gl.createProgram()
 const vertexShader=shader(gl,gl.VERTEX_SHADER,vertex)
 const fragmentShader=shader(gl,gl.FRAGMENT_SHADER,fragment)
 gl.attachShader(out,vertexShader)
 gl.attachShader(out,fragmentShader)
 gl.linkProgram(out)
 if(!gl.getProgramParameter(out,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(out)||'program link failed')
 out.earthShaders=[vertexShader,fragmentShader]
 return out
}

const sphereVertex=`
attribute vec2 aClip;
void main(){gl_Position=vec4(aClip,0.0,1.0);}
`
const sphereFragment=`
precision mediump float;
uniform vec2 uResolution;
uniform vec2 uCenter;
uniform float uRadius;
void main(){
 vec2 uv=(gl_FragCoord.xy-uCenter)/uRadius;
 float d=length(uv);
 vec3 color=vec3(0.008,0.028,0.050);
 float atmosphere=smoothstep(0.82,1.0,d)*(1.0-smoothstep(1.0,1.34,d));
 color+=vec3(0.05,0.35,0.62)*atmosphere*0.32;
 if(d<=1.0){
  float limb=1.0-smoothstep(0.985,1.0,d);
  float shade=sqrt(max(0.0,1.0-d*d));
  vec2 light=normalize(vec2(-0.48,0.72));
  float lit=0.48+0.52*max(0.0,dot(normalize(vec3(uv,shade)),normalize(vec3(light,0.65))));
  vec3 deep=vec3(0.010,0.075,0.125);
  vec3 shallow=vec3(0.055,0.245,0.335);
  vec3 ocean=mix(deep,shallow,lit)*(0.58+0.42*shade);
  float rim=smoothstep(0.965,1.0,d);
  ocean+=vec3(0.30,0.82,1.0)*rim*0.24;
  color=mix(color,ocean,limb);
 }
 gl_FragColor=vec4(color,1.0);
}
`
const lineVertex=`
attribute vec4 aSegment;
uniform float uRotation;
uniform float uTilt;
uniform vec2 uCenter;
uniform float uRadius;
uniform vec2 uResolution;
vec3 projected(vec2 latLon){
 float lat=latLon.y;
 float lon=latLon.x+uRotation;
 float cosLat=cos(lat);
 float sinLat=sin(lat);
 float x0=cosLat*sin(lon);
 float z0=cosLat*cos(lon);
 float y0=sinLat;
 float y=y0*cos(uTilt)-z0*sin(uTilt);
 float z=y0*sin(uTilt)+z0*cos(uTilt);
 return vec3(uCenter+vec2(x0,-y)*uRadius,z);
}
void main(){
 vec3 self=projected(aSegment.xy);
 vec3 other=projected(aSegment.zw);
 float visible=step(0.0,self.z)*step(0.0,other.z);
 vec2 clip=vec2(self.x/uResolution.x*2.0-1.0,1.0-self.y/uResolution.y*2.0);
 gl_Position=vec4(mix(vec2(4.0,4.0),clip,visible),0.0,1.0);
}
`
const lineFragment=`
precision mediump float;
uniform vec4 uColor;
void main(){gl_FragColor=uColor;}
`
const pointVertex=`
attribute vec2 aLatLon;
attribute vec3 aColor;
attribute float aSize;
uniform float uRotation;
uniform float uTilt;
uniform vec2 uCenter;
uniform float uRadius;
uniform vec2 uResolution;
uniform float uDpr;
varying vec3 vColor;
varying float vVisible;
varying float vDepth;
void main(){
 float lat=aLatLon.y;
 float lon=aLatLon.x+uRotation;
 float cosLat=cos(lat);
 float sinLat=sin(lat);
 float x0=cosLat*sin(lon);
 float z0=cosLat*cos(lon);
 float y0=sinLat;
 float y=y0*cos(uTilt)-z0*sin(uTilt);
 float z=y0*sin(uTilt)+z0*cos(uTilt);
 vec2 screen=uCenter+vec2(x0,-y)*uRadius;
 vec2 clip=vec2(screen.x/uResolution.x*2.0-1.0,1.0-screen.y/uResolution.y*2.0);
 gl_Position=vec4(clip,0.0,1.0);
 vVisible=step(0.0,z);
 vDepth=z;
 vColor=aColor;
 gl_PointSize=(3.3*aSize+1.8*z)*uDpr*vVisible;
}
`
const pointFragment=`
precision mediump float;
varying vec3 vColor;
varying float vVisible;
varying float vDepth;
void main(){
 if(vVisible<0.5)discard;
 vec2 p=gl_PointCoord*2.0-1.0;
 float d=length(p);
 if(d>1.0)discard;
 float core=smoothstep(0.48,0.0,d);
 float glow=smoothstep(1.0,0.0,d)*0.34;
 float energy=(core*1.18+glow*1.25);
 vec3 color=vColor*energy*(0.62+0.38*vDepth);
 gl_FragColor=vec4(color,1.0);
}
`


function enableOnlyAttributes(gl,locations){
 for(let index=0;index<4;index++)gl.disableVertexAttribArray(index)
 for(const location of locations)if(location>=0)gl.enableVertexAttribArray(location)
}

export function paintEarthGl(canvas,{entities=[],borders=[],reduced=false,onOpen=null}={}){
 canvas.__earthGlCleanup?.()
 const gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'high-performance'})
 if(!gl)return false
 const probe=document.querySelector('#earthprobe')
 const hud=document.querySelector('#earthhud')
 let hoverEl=null
 let w=0,h=0,dpr=1,cx=0,cy=0,radius=1
 const sphereProgram=program(gl,sphereVertex,sphereFragment)
 const lineProgram=program(gl,lineVertex,lineFragment)
 const pointProgram=program(gl,pointVertex,pointFragment)
 const sphereBuffer=gl.createBuffer()
 gl.bindBuffer(gl.ARRAY_BUFFER,sphereBuffer)
 gl.bufferData(gl.ARRAY_BUFFER,FULLSCREEN_TRIANGLE,gl.STATIC_DRAW)
 const lineBuffers={grid:gl.createBuffer(),coast:gl.createBuffer()}
 const lineCoordinates=buildGlobeLineCoordinates({borders})
 for(const key of ['grid','coast']){
  gl.bindBuffer(gl.ARRAY_BUFFER,lineBuffers[key])
  gl.bufferData(gl.ARRAY_BUFFER,lineCoordinates[key],gl.STATIC_DRAW)
 }
 const entityBuffer=gl.createBuffer()
 gl.bindBuffer(gl.ARRAY_BUFFER,entityBuffer)
 gl.bufferData(gl.ARRAY_BUFFER,entityAttributeData(entities),gl.STATIC_DRAW)
 let rotation=0,ambientRotation=0,userRotation=0,tilt=-.36,drag=null,moved=0,hover=null,dead=false,lineKey='',frame=0,ambientTimer=0,ambientPaused=false
 let rendered=[],hitGrid=new Map(),hitGridRotation=null,hitGridTilt=null
 function resize(){
  const nextW=canvas.clientWidth||1,nextH=canvas.clientHeight||1
  const nextDpr=Math.min(window.devicePixelRatio||1,1.5)
  if(nextW===w&&nextH===h&&nextDpr===dpr)return
  w=nextW;h=nextH;dpr=nextDpr
  canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr))
  gl.viewport(0,0,canvas.width,canvas.height)
  cx=w*.5;cy=h*.52;radius=Math.min(w,h)*.435
  lineKey=''
 }
 function updateHits(){
  rendered=[]
  hitGrid=new Map()
  for(const row of entities){
   const p=projectLatLon(row.lat,row.lon,rotation,tilt,cx,cy,radius)
   if(p.z<=0)continue
   const hit={...p,row}
   rendered.push(hit)
   const key=`${Math.floor(hit.x/15)}:${Math.floor(hit.y/15)}`
   if(!hitGrid.has(key))hitGrid.set(key,[])
   hitGrid.get(key).push(hit)
  }
  hitGridRotation=rotation
  hitGridTilt=tilt
  if(hud)hud.textContent=`${rendered.length.toLocaleString()} VISIBLE / ${entities.length.toLocaleString()} SIGNED · WEBGL`
 }
 function drawSphere(){
  gl.useProgram(sphereProgram)
  const location=gl.getAttribLocation(sphereProgram,'aClip')
  gl.bindBuffer(gl.ARRAY_BUFFER,sphereBuffer)
  enableOnlyAttributes(gl,[location])
  gl.vertexAttribPointer(location,2,gl.FLOAT,false,0,0)
  gl.uniform2f(gl.getUniformLocation(sphereProgram,'uResolution'),canvas.width,canvas.height)
  gl.uniform2f(gl.getUniformLocation(sphereProgram,'uCenter'),cx*dpr,(h-cy)*dpr)
  gl.uniform1f(gl.getUniformLocation(sphereProgram,'uRadius'),radius*dpr)
  gl.disable(gl.BLEND)
  gl.drawArrays(gl.TRIANGLES,0,6)
 }
 function drawLines(key,color){
  const count=lineCoordinates[key].length/4
  if(!count)return
  gl.useProgram(lineProgram)
  const location=gl.getAttribLocation(lineProgram,'aSegment')
  gl.bindBuffer(gl.ARRAY_BUFFER,lineBuffers[key])
  enableOnlyAttributes(gl,[location])
  gl.vertexAttribPointer(location,4,gl.FLOAT,false,0,0)
  gl.uniform1f(gl.getUniformLocation(lineProgram,'uRotation'),rotation)
  gl.uniform1f(gl.getUniformLocation(lineProgram,'uTilt'),tilt)
  gl.uniform2f(gl.getUniformLocation(lineProgram,'uCenter'),cx,cy)
  gl.uniform1f(gl.getUniformLocation(lineProgram,'uRadius'),radius)
  gl.uniform2f(gl.getUniformLocation(lineProgram,'uResolution'),w,h)
  gl.uniform4f(gl.getUniformLocation(lineProgram,'uColor'),...color)
  gl.drawArrays(gl.LINES,0,count)
 }
 function drawEntities(){
  if(!entities.length)return
  gl.useProgram(pointProgram)
  const stride=24
  const latLon=gl.getAttribLocation(pointProgram,'aLatLon')
  const color=gl.getAttribLocation(pointProgram,'aColor')
  const size=gl.getAttribLocation(pointProgram,'aSize')
  gl.bindBuffer(gl.ARRAY_BUFFER,entityBuffer)
  enableOnlyAttributes(gl,[latLon,color,size])
  gl.vertexAttribPointer(latLon,2,gl.FLOAT,false,stride,0)
  gl.vertexAttribPointer(color,3,gl.FLOAT,false,stride,8)
  gl.vertexAttribPointer(size,1,gl.FLOAT,false,stride,20)
  gl.uniform1f(gl.getUniformLocation(pointProgram,'uRotation'),rotation)
  gl.uniform1f(gl.getUniformLocation(pointProgram,'uTilt'),tilt)
  gl.uniform2f(gl.getUniformLocation(pointProgram,'uCenter'),cx,cy)
  gl.uniform1f(gl.getUniformLocation(pointProgram,'uRadius'),radius)
  gl.uniform2f(gl.getUniformLocation(pointProgram,'uResolution'),w,h)
  gl.uniform1f(gl.getUniformLocation(pointProgram,'uDpr'),dpr)
  gl.blendFunc(gl.ONE,gl.ONE)
  gl.drawArrays(gl.POINTS,0,entities.length)
 }
 function render(now=performance.now()){
  if(dead||!canvas.isConnected){dead=true;return}
  resize()
  if(!reduced){
   const ambient=Math.floor((now/90000)/.0025)*.0025
   if(hover||drag){
    ambientPaused=true
   }else{
    if(ambientPaused)userRotation+=ambientRotation-ambient
    ambientPaused=false
    ambientRotation=ambient
   }
   rotation=ambientRotation+userRotation
  }else rotation=userRotation
  const key=[Math.round(rotation*10000),Math.round(tilt*10000),entities.length,w,h].join(':')
  if(key!==lineKey){updateHits();lineKey=key}
  gl.clearColor(0.008,0.028,0.05,1)
  gl.clear(gl.COLOR_BUFFER_BIT)
  drawSphere()
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
  drawLines('grid',[0.20,0.62,0.90,0.11])
  drawLines('coast',[0.46,0.86,0.98,0.34])
  drawEntities()
 }
 function requestRender(){
  if(frame)return
  frame=requestAnimationFrame(()=>{frame=0;render()})
 }
 function setHover(next){
  if(next===hover)return
  hover=next
  canvas.style.cursor=hover?'pointer':'grab'
  if(probe)probe.textContent=hover?`${hover.row.entity.title} — ${hover.row.entity.city} / ${hover.row.entity.source} · click for corpus evidence`:`${entities.length.toLocaleString()} signed geo entities · drag the planet`
  if(hover&&!hoverEl){
   hoverEl=document.createElement('div')
   hoverEl.className='earthhover'
   canvas.parentElement?.append(hoverEl)
  }
  if(hoverEl){
   hoverEl.hidden=!hover
   if(hover){
    hoverEl.style.borderColor=hover.row.color
    hoverEl.style.boxShadow=`0 0 18px ${hover.row.color}`
    hoverEl.style.transform=`translate(${hover.x-9}px,${hover.y-9}px)`
   }
  }
  window.__updateEarthInspector?.(canvas,hover)
 }
 function hitTestEvent(e){
  const rect=canvas.getBoundingClientRect()
  if(!rect.width||!rect.height)return null
  const x=(e.clientX-rect.left)*(w/rect.width),y=(e.clientY-rect.top)*(h/rect.height)
  let best=null,bestD=15
  if(hitGridRotation!==rotation||hitGridTilt!==tilt)updateHits()
  const gx=Math.floor(x/15),gy=Math.floor(y/15)
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
   for(const row of hitGrid.get(`${gx+dx}:${gy+dy}`)||[]){
    const distance=Math.hypot(row.x-x,row.y-y)
    if(distance<bestD){best=row;bestD=distance}
   }
  }
  return best
 }
 function pointerMove(e){
  if(drag){
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y
   moved=Math.max(moved,Math.hypot(dx,dy))
   userRotation=drag.userRotation+dx*.008
   rotation=ambientRotation+userRotation
   tilt=Math.max(-1.2,Math.min(1.2,drag.tilt+dy*.006))
   setHover(null)
   requestRender()
   return
  }
  setHover(hitTestEvent(e))
 }
 const onDown=e=>{drag={x:e.clientX,y:e.clientY,userRotation,tilt};moved=0;setHover(hitTestEvent(e));canvas.setPointerCapture?.(e.pointerId);canvas.style.cursor='grabbing'}
 const onUp=e=>{drag=null;setHover(hitTestEvent(e));requestRender()}
 const onLeave=()=>setHover(null)
 const onClick=e=>{const hit=hitTestEvent(e);setHover(hit);if(moved<=5&&hit&&onOpen)onOpen(hit.row.entity)}
 canvas.addEventListener('pointerdown',onDown)
 canvas.addEventListener('pointermove',pointerMove)
 canvas.addEventListener('pointerup',onUp)
 canvas.addEventListener('pointerleave',onLeave)
 canvas.addEventListener('click',onClick)
 canvas.style.cursor='grab'
 render()
 function ambientTick(){
  if(dead||!canvas.isConnected){dead=true;return}
  render()
  if(!reduced)ambientTimer=setTimeout(ambientTick,80)
 }
 if(!reduced)ambientTimer=setTimeout(ambientTick,80)
 canvas.__earthGlCleanup=()=>{
  dead=true
  clearTimeout(ambientTimer)
  if(frame)cancelAnimationFrame(frame)
  if(hoverEl){hoverEl.remove();hoverEl=null}
  if(canvas.__earthInspector){canvas.__earthInspector.remove();canvas.__earthInspector=null}
  canvas.removeEventListener('pointerdown',onDown)
  canvas.removeEventListener('pointermove',pointerMove)
  canvas.removeEventListener('pointerup',onUp)
  canvas.removeEventListener('pointerleave',onLeave)
  canvas.removeEventListener('click',onClick)
  for(const buffer of [sphereBuffer,lineBuffers.grid,lineBuffers.coast,entityBuffer])gl.deleteBuffer(buffer)
  for(const item of [sphereProgram,lineProgram,pointProgram]){
   for(const itemShader of item.earthShaders||[])gl.deleteShader(itemShader)
   gl.deleteProgram(item)
  }
 }
 return true
}
