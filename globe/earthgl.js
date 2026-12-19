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

function cartesianLatLon(lat,lon){
 const cosLat=Math.cos(lat)
 return [cosLat*Math.sin(lon),Math.sin(lat),cosLat*Math.cos(lon)]
}

export function solarPosition(date=new Date()){
 const start=Date.UTC(date.getUTCFullYear(),0,0)
 const dayOfYear=Math.floor((date.getTime()-start)/86400000)
 const utcMinutes=date.getUTCHours()*60+date.getUTCMinutes()+date.getUTCSeconds()/60
 const gamma=2*Math.PI/365*(dayOfYear-1+utcMinutes/1440)
 const equationMinutes=229.18*(0.000075+0.001868*Math.cos(gamma)-0.032077*Math.sin(gamma)-0.014615*Math.cos(2*gamma)-0.040849*Math.sin(2*gamma))
 const declination=0.006918-0.399912*Math.cos(gamma)+0.070257*Math.sin(gamma)-0.006758*Math.cos(2*gamma)+0.000907*Math.sin(2*gamma)-0.002697*Math.cos(3*gamma)+0.00148*Math.sin(3*gamma)
 const subsolarLon=(720-utcMinutes-equationMinutes)/4
 const wrappedLon=((subsolarLon+540)%360)-180
 return {declination,subsolarLonDeg:wrappedLon,vector:cartesianLatLon(declination,wrappedLon*Math.PI/180)}
}

export function geoShapeCode(kind,pluginId=''){
 const text=`${kind||''} ${pluginId||''}`.toLowerCase()
 if(/maritime|ship|vessel|ais|tanker|port|hormuz|shipping/.test(text))return 1
 if(/conflict|war|attack|strike|military|security|terror|explosion|missile/.test(text))return 2
 if(/weather|storm|cyclone|hurricane|typhoon|flood|rain|wind/.test(text))return 3
 if(/earthquake|seismic|tsunami/.test(text))return 4
 if(/energy|power|refinery|pipeline|infrastructure|utility|grid|oil|gas/.test(text))return 5
 if(/aviation|flight|aircraft|airport/.test(text))return 6
 return 0
}

export function entityAttributeData(rows){
 const data=new Float32Array(rows.length*8)
 rows.forEach((row,index)=>{
  const base=index*8,[r,g,b]=hexColor(row.color),position=cartesianLatLon(row.lat,row.lon)
  data[base]=position[0]
  data[base+1]=position[1]
  data[base+2]=position[2]
  const densityCount=Math.max(1,Number(row.densityCount)||1)
  const densityScale=row.densityOnly?Math.min(.78,.34+Math.log2(densityCount)*.055):1
  data[base+3]=r*densityScale
  data[base+4]=g*densityScale
  data[base+5]=b*densityScale
  data[base+6]=row.densityOnly?Math.min(1.15,.42+Math.log2(densityCount+1)*.11):row.entity?.severity>=.8?1.45:1
  data[base+7]=row.densityOnly?0:geoShapeCode(row.entity?.kind,row.entity?.pluginId)
 })
 return data
}

function destinationLatLon(latDeg,lonDeg,courseDeg,distanceNm){
 const distance=Number(distanceNm)/(180*60)*Math.PI
 const bearing=Number(courseDeg)*Math.PI/180
 const lat=Number(latDeg)*Math.PI/180,lon=Number(lonDeg)*Math.PI/180
 const nextLat=Math.asin(Math.sin(lat)*Math.cos(distance)+Math.cos(lat)*Math.sin(distance)*Math.cos(bearing))
 const nextLon=lon+Math.atan2(Math.sin(bearing)*Math.sin(distance)*Math.cos(lat),Math.cos(distance)-Math.sin(lat)*Math.sin(nextLat))
 return [nextLat*180/Math.PI,nextLon*180/Math.PI]
}
function courseVectorCoordinates(rows,hours=3){
 const target=[]
 for(const row of rows||[]){
  const facts=row.entity?.facts||{}
  const course=Number(facts.course??facts.hdg)
  const speed=Number(facts.speed)
  if(!Number.isFinite(course)||!Number.isFinite(speed)||speed<2)continue
  const lat=row.lat*180/Math.PI,lon=row.lon*180/Math.PI
  const end=destinationLatLon(lat,lon,course,speed*hours)
  appendCoordinateSegment(target,[lat,lon],end)
 }
 return new Float32Array(target)
}

function trackCoordinates(rows){
 const target=[]
 for(const row of rows||[]){
  const points=(row.entity?.track?.points||[]).map(point=>[Number(point.lat),Number(point.lon),Date.parse(point.timestamp||'')]).filter(point=>Number.isFinite(point[0])&&Number.isFinite(point[1])).sort((a,b)=>a[2]-b[2]).map(point=>[point[0],point[1]])
  appendCoordinatePolyline(target,points)
 }
 return new Float32Array(target)
}
function appendCoordinateSegment(target,first,second){
 const lonDelta=Math.abs(first[1]-second[1])
 if(lonDelta>30)return
 const a=cartesianLatLon(first[0]*Math.PI/180,first[1]*Math.PI/180),b=cartesianLatLon(second[0]*Math.PI/180,second[1]*Math.PI/180)
 target.push(...a,...b,...b,...a)
}

function appendCoordinatePolyline(target,points){
 for(let index=1;index<points.length;index++)appendCoordinateSegment(target,points[index-1],points[index])
}

function appendCoordinateRing(target,ring,detail='high'){
 const stride=detail==='low'?ring.length>900?96:ring.length>240?48:32:ring.length>900?12:ring.length>240?6:4
 const sampled=[]
 for(let index=0;index<ring.length;index+=stride)sampled.push([ring[index][1],ring[index][0]])
 if(ring.length&&sampled[sampled.length-1]!==ring[ring.length-1])sampled.push([ring[ring.length-1][1],ring[ring.length-1][0]])
 appendCoordinatePolyline(target,sampled)
}

function appendRingPath(context,ring,width,height){
 if(!ring?.length)return
 let previous=ring[0][0]
 ring.forEach(([rawLon,lat],index)=>{
  let lon=rawLon
  if(index){
   while(lon-previous>180)lon-=360
   while(lon-previous<-180)lon+=360
  }
  previous=lon
  const x=(lon+180)/360*width
  const y=(90-lat)/180*height
  if(index)context.lineTo(x,y)
  else context.moveTo(x,y)
 })
 context.closePath()
}

function buildLandTexture(gl,borders){
 const width=1024,height=512
 const source=document.createElement('canvas')
 source.width=width;source.height=height
 const context=source.getContext('2d')
 context.fillStyle='#000'
 context.fillRect(0,0,width,height)
 context.fillStyle='#fff'
 for(const feature of borders||[]){
  const geometry=feature?.geometry||{}
  const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.type==='MultiPolygon'?geometry.coordinates:[]
  for(const polygon of polygons){
   for(const shift of [-width,0,width]){
    context.save()
    context.translate(shift,0)
    context.beginPath()
    for(const ring of polygon||[])appendRingPath(context,ring,width,height)
    context.fill('evenodd')
    context.restore()
   }
  }
 }
 const texture=gl.createTexture()
 gl.bindTexture(gl.TEXTURE_2D,texture)
 gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,gl.LUMINANCE,gl.UNSIGNED_BYTE,source)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
 return texture
}

export function buildGlobeLineCoordinates({borders=[],detail='high'}={}){
 const grid=[]
 for(let lat=-60;lat<=60;lat+=30)appendCoordinatePolyline(grid,Array.from({length:73},(_,i)=>[lat,i*5]))
 for(let lon=-180;lon<180;lon+=30)appendCoordinatePolyline(grid,Array.from({length:37},(_,i)=>[-90+i*5,lon]))
 const coast=[]
 for(const feature of borders){
  const geometry=feature?.geometry||{}
  const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.type==='MultiPolygon'?geometry.coordinates:[]
  for(const polygon of polygons)for(const ring of polygon||[])appendCoordinateRing(coast,ring,detail)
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
uniform float uRotation;
uniform float uTiltCos;
uniform float uTiltSin;
uniform vec3 uSun;
uniform sampler2D uLand;
void main(){
 vec2 uv=(gl_FragCoord.xy-uCenter)/uRadius;
 float d=length(uv);
 vec3 color=vec3(0.008,0.028,0.050);
 float atmosphere=smoothstep(0.82,1.0,d)*(1.0-smoothstep(1.0,1.34,d));
 color+=vec3(0.05,0.35,0.62)*atmosphere*0.32;
 if(d<=1.0){
  float limb=1.0-smoothstep(0.985,1.0,d);
  float shade=sqrt(max(0.0,1.0-d*d));
  float tiltedY=uv.y*uTiltCos+shade*uTiltSin;
  float tiltedZ=-uv.y*uTiltSin+shade*uTiltCos;
  float lat=asin(clamp(tiltedY,-1.0,1.0));
  float orientedLon=atan(uv.x,tiltedZ);
  float lon=orientedLon-uRotation;
  vec2 mapUv=vec2(fract((lon+3.14159265)/6.2831853),0.5-lat/3.14159265);
  float land=smoothstep(0.18,0.72,texture2D(uLand,mapUv).r);
  vec3 normal=vec3(uv.x,tiltedY,tiltedZ);
  float sunDot=dot(normal,normalize(uSun));
  float daylight=smoothstep(-0.10,0.32,sunDot);
  float lit=0.36+0.64*max(0.0,sunDot);
  vec3 deep=vec3(0.010,0.075,0.125);
  vec3 shallow=vec3(0.055,0.245,0.335);
  vec3 nightOcean=vec3(0.004,0.022,0.058);
  vec3 dayOcean=mix(deep,shallow,lit);
  vec3 ocean=mix(nightOcean,dayOcean,0.22+0.78*daylight)*(0.58+0.42*shade);
  vec3 landLow=vec3(0.025,0.145,0.120);
  vec3 landHigh=vec3(0.185,0.430,0.305);
  vec3 nightTerrain=vec3(0.010,0.050,0.050);
  vec3 dayTerrain=mix(landLow,landHigh,lit);
  vec3 terrain=mix(nightTerrain,dayTerrain,0.20+0.80*daylight)*(0.68+0.32*shade);
  vec3 surface=mix(ocean,terrain,land);
  float rim=smoothstep(0.965,1.0,d);
  surface+=vec3(0.30,0.82,1.0)*rim*0.24;
  color=mix(color,surface,limb);
 }
 gl_FragColor=vec4(color,1.0);
}
`
const copyVertex=`
attribute vec2 aClip;
varying vec2 vUv;
void main(){vUv=aClip*0.5+0.5;gl_Position=vec4(aClip,0.0,1.0);}
`
const copyFragment=`
precision mediump float;
uniform sampler2D uScene;
uniform vec2 uCenter;
uniform float uRadius;
varying vec2 vUv;
void main(){
 vec4 scene=texture2D(uScene,vUv);
 float d=length((gl_FragCoord.xy-uCenter)/uRadius);
 float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-0.5;
 float globeMask=1.0-smoothstep(0.96,1.16,d);
 gl_FragColor=vec4(scene.rgb+grain*0.007*globeMask,scene.a);
}
`
const lineVertex=`
attribute vec3 aPoint;
attribute vec3 aOther;
uniform float uRotCos;
uniform float uRotSin;
uniform float uTiltCos;
uniform float uTiltSin;
uniform vec2 uCenter;
uniform float uRadius;
uniform vec2 uResolution;
vec3 projected(vec3 point){
 float x0=point.x*uRotCos+point.z*uRotSin;
 float z0=point.z*uRotCos-point.x*uRotSin;
 float y=point.y*uTiltCos-z0*uTiltSin;
 float z=point.y*uTiltSin+z0*uTiltCos;
 return vec3(uCenter+vec2(x0,-y)*uRadius,z);
}
void main(){
 vec3 self=projected(aPoint);
 vec3 other=projected(aOther);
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
attribute vec3 aPosition;
attribute vec3 aColor;
attribute float aSize;
attribute float aShape;
uniform float uRotCos;
uniform float uRotSin;
uniform float uTiltCos;
uniform float uTiltSin;
uniform vec2 uCenter;
uniform float uRadius;
uniform vec2 uResolution;
uniform float uDpr;
varying vec3 vColor;
varying float vVisible;
varying float vDepth;
varying float vShape;
void main(){
 float x0=aPosition.x*uRotCos+aPosition.z*uRotSin;
 float z0=aPosition.z*uRotCos-aPosition.x*uRotSin;
 float y=aPosition.y*uTiltCos-z0*uTiltSin;
 float z=aPosition.y*uTiltSin+z0*uTiltCos;
 vec2 screen=uCenter+vec2(x0,-y)*uRadius;
 vec2 clip=vec2(screen.x/uResolution.x*2.0-1.0,1.0-screen.y/uResolution.y*2.0);
 gl_Position=vec4(clip,0.0,1.0);
 vVisible=step(0.0,z);
 vDepth=z;
 vColor=aColor;
 vShape=aShape;
 gl_PointSize=(3.3*aSize+1.8*z)*uDpr*vVisible;
}
`
const pointFragment=`
precision mediump float;
varying vec3 vColor;
varying float vVisible;
varying float vDepth;
varying float vShape;
void main(){
 if(vVisible<0.5)discard;
 vec2 p=gl_PointCoord*2.0-1.0;
 float d=length(p);
 if(d>1.0)discard;
 float circle=step(d,0.86);
 float triangle=step(abs(p.x),(0.88-p.y)*0.72)*step(-0.72,p.y);
 float diamond=step(abs(p.x)+abs(p.y),0.92);
 float ring=step(0.34,d)*step(d,0.88);
 float crossShape=clamp(step(abs(p.x),0.24)+step(abs(p.y),0.24),0.0,1.0);
 float square=step(max(abs(p.x),abs(p.y)),0.72);
 float invertedTriangle=step(abs(p.x),(0.88+p.y)*0.72)*step(p.y,0.72);
 float shape=circle;
 shape=mix(shape,triangle,step(0.5,vShape)*step(vShape,1.5));
 shape=mix(shape,diamond,step(1.5,vShape)*step(vShape,2.5));
 shape=mix(shape,ring,step(2.5,vShape)*step(vShape,3.5));
 shape=mix(shape,crossShape,step(3.5,vShape)*step(vShape,4.5));
 shape=mix(shape,square,step(4.5,vShape)*step(vShape,5.5));
 shape=mix(shape,invertedTriangle,step(5.5,vShape));
 if(shape<0.5)discard;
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

export function paintEarthGl(canvas,{entities=[],borders=[],reduced=false,onOpen=null,focus=null}={}){
 canvas.__earthGlCleanup?.()
 const gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'high-performance'})
 if(!gl)return false
 const probe=document.querySelector('#earthprobe')
 const hud=document.querySelector('#earthhud')
 let hoverEl=null
 let w=0,h=0,dpr=1,cx=0,cy=0,radius=1
 const sphereProgram=program(gl,sphereVertex,sphereFragment)
 const copyProgram=program(gl,copyVertex,copyFragment)
 const lineProgram=program(gl,lineVertex,lineFragment)
 const pointProgram=program(gl,pointVertex,pointFragment)
 for(const item of [sphereProgram,copyProgram]){
  item.locations={}
  for(const name of item===sphereProgram?['uResolution','uCenter','uRadius','uRotation','uTiltCos','uTiltSin','uSun','uLand']:['uScene','uCenter','uRadius'])item.locations[name]=gl.getUniformLocation(item,name)
  item.aClip=gl.getAttribLocation(item,'aClip')
 }
 lineProgram.locations=Object.fromEntries(['uRotCos','uRotSin','uTiltCos','uTiltSin','uCenter','uRadius','uResolution'].map(name=>[name,gl.getUniformLocation(lineProgram,name)]))
 lineProgram.aPoint=gl.getAttribLocation(lineProgram,'aPoint')
 lineProgram.aOther=gl.getAttribLocation(lineProgram,'aOther')
 pointProgram.locations=Object.fromEntries(['uRotCos','uRotSin','uTiltCos','uTiltSin','uCenter','uRadius','uResolution','uDpr'].map(name=>[name,gl.getUniformLocation(pointProgram,name)]))
 pointProgram.aPosition=gl.getAttribLocation(pointProgram,'aPosition')
 pointProgram.aColor=gl.getAttribLocation(pointProgram,'aColor')
 pointProgram.aSize=gl.getAttribLocation(pointProgram,'aSize')
 pointProgram.aShape=gl.getAttribLocation(pointProgram,'aShape')
 const sphereBuffer=gl.createBuffer()
 gl.bindBuffer(gl.ARRAY_BUFFER,sphereBuffer)
 gl.bufferData(gl.ARRAY_BUFFER,FULLSCREEN_TRIANGLE,gl.STATIC_DRAW)
 const lineBuffers={grid:gl.createBuffer(),coast:gl.createBuffer(),coastLow:gl.createBuffer()}
 const highLineCoordinates=buildGlobeLineCoordinates({borders})
 const lowLineCoordinates=buildGlobeLineCoordinates({borders,detail:'low'})
 const lineCoordinates={grid:highLineCoordinates.grid,coast:highLineCoordinates.coast,coastLow:lowLineCoordinates.coast}
 for(const key of ['grid','coast','coastLow']){
  gl.bindBuffer(gl.ARRAY_BUFFER,lineBuffers[key])
  gl.bufferData(gl.ARRAY_BUFFER,lineCoordinates[key],gl.STATIC_DRAW)
 }
 const landTexture=buildLandTexture(gl,borders)
 const sphereTarget={texture:gl.createTexture(),framebuffer:gl.createFramebuffer(),width:0,height:0,complete:true}
 gl.bindTexture(gl.TEXTURE_2D,sphereTarget.texture)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
 const entityBuffer=gl.createBuffer()
 gl.bindBuffer(gl.ARRAY_BUFFER,entityBuffer)
 gl.bufferData(gl.ARRAY_BUFFER,entityAttributeData(entities),gl.STATIC_DRAW)
 const courseVectors=courseVectorCoordinates(entities)
 const courseVectorBuffer=gl.createBuffer()
 gl.bindBuffer(gl.ARRAY_BUFFER,courseVectorBuffer)
 gl.bufferData(gl.ARRAY_BUFFER,courseVectors,gl.STATIC_DRAW)
 const trackVectorCoordinates=trackCoordinates(entities)
 const trackVectorBuffer=gl.createBuffer()
 gl.bindBuffer(gl.ARRAY_BUFFER,trackVectorBuffer)
 gl.bufferData(gl.ARRAY_BUFFER,trackVectorCoordinates,gl.STATIC_DRAW)
 const highlightBuffer=gl.createBuffer()
 const focusLat=Number.isFinite(Number(focus?.lat))?Number(focus.lat)*Math.PI/180:null
 const focusLon=Number.isFinite(Number(focus?.lon))?Number(focus.lon)*Math.PI/180:null
 const initialAmbient=Math.floor((performance.now()/90000)/.0025)*.0025
 const initialTilt=focusLat==null?-.36:Math.max(-.9,Math.min(.9,focusLat))
 const initialZoom=Math.max(.65,Math.min(3,Number(focus?.zoom)||1))
 let rotation=0,ambientRotation=0,userRotation=focusLon==null?0:-focusLon-initialAmbient,tilt=initialTilt,zoom=initialZoom,drag=null,moved=0,hover=null,dead=false,lineKey='',frame=0,ambientTimer=0,ambientPaused=false,renderCount=0,selectedPoint=null
 let rendered=[],hitGrid=new Map(),hitGridRotation=null,hitGridTilt=null
 function viewRadius(){return radius*zoom}
 function resize(){
  const nextW=canvas.clientWidth||1,nextH=canvas.clientHeight||1
  const nextDpr=Math.min(window.devicePixelRatio||1,1.5)
  if(nextW===w&&nextH===h&&nextDpr===dpr)return
  w=nextW;h=nextH;dpr=nextDpr
  canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr))
  gl.viewport(0,0,canvas.width,canvas.height)
  cx=w*.5;cy=h*.52;radius=Math.min(w,h)*(h<500?.42:.49)
  lineKey=''
 }
 function updateHits(){
  rendered=[]
  hitGrid=new Map()
  for(const row of entities){
   const p=projectLatLon(row.lat,row.lon,rotation,tilt,cx,cy,viewRadius())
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
 function ensureSphereTarget(){
  const scale=drag?.20:.42
  const width=Math.max(1,Math.round(canvas.width*scale)),height=Math.max(1,Math.round(canvas.height*scale))
  if(width===sphereTarget.width&&height===sphereTarget.height)return sphereTarget.complete
  sphereTarget.width=width;sphereTarget.height=height
  gl.bindTexture(gl.TEXTURE_2D,sphereTarget.texture)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
  gl.bindFramebuffer(gl.FRAMEBUFFER,sphereTarget.framebuffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,sphereTarget.texture,0)
  sphereTarget.complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  return sphereTarget.complete
 }
 function paintSphereScene(width,height){
  gl.useProgram(sphereProgram)
  const location=sphereProgram.aClip
  gl.bindBuffer(gl.ARRAY_BUFFER,sphereBuffer)
  enableOnlyAttributes(gl,[location])
  gl.vertexAttribPointer(location,2,gl.FLOAT,false,0,0)
  const scale=width/canvas.width
  gl.uniform2f(sphereProgram.locations.uResolution,width,height)
  gl.uniform2f(sphereProgram.locations.uCenter,cx*dpr*scale,(h-cy)*dpr*scale)
  gl.uniform1f(sphereProgram.locations.uRadius,viewRadius()*dpr*scale)
  gl.uniform1f(sphereProgram.locations.uRotation,rotation)
  gl.uniform1f(sphereProgram.locations.uTiltCos,Math.cos(tilt))
  gl.uniform1f(sphereProgram.locations.uTiltSin,Math.sin(tilt))
  const sun=solarPosition().vector
  gl.uniform3f(sphereProgram.locations.uSun,sun[0],sun[1],sun[2])
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D,landTexture)
  gl.uniform1i(sphereProgram.locations.uLand,0)
  gl.disable(gl.BLEND)
  gl.drawArrays(gl.TRIANGLES,0,6)
 }
 function drawSphere(){
  if(!ensureSphereTarget()){
   paintSphereScene(canvas.width,canvas.height)
   return
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,sphereTarget.framebuffer)
  gl.viewport(0,0,sphereTarget.width,sphereTarget.height)
  paintSphereScene(sphereTarget.width,sphereTarget.height)
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  gl.viewport(0,0,canvas.width,canvas.height)
  gl.useProgram(copyProgram)
  const location=copyProgram.aClip
  gl.bindBuffer(gl.ARRAY_BUFFER,sphereBuffer)
  enableOnlyAttributes(gl,[location])
  gl.vertexAttribPointer(location,2,gl.FLOAT,false,0,0)
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D,sphereTarget.texture)
  gl.uniform1i(copyProgram.locations.uScene,0)
  gl.uniform2f(copyProgram.locations.uCenter,cx*dpr,(h-cy)*dpr)
  gl.uniform1f(copyProgram.locations.uRadius,viewRadius()*dpr)
  gl.disable(gl.BLEND)
  gl.drawArrays(gl.TRIANGLES,0,6)
 }
 function drawLines(key,color){
  const count=lineCoordinates[key].length/6
  if(!count)return
  gl.useProgram(lineProgram)
  gl.bindBuffer(gl.ARRAY_BUFFER,lineBuffers[key])
  enableOnlyAttributes(gl,[lineProgram.aPoint,lineProgram.aOther])
  gl.vertexAttribPointer(lineProgram.aPoint,3,gl.FLOAT,false,24,0)
  gl.vertexAttribPointer(lineProgram.aOther,3,gl.FLOAT,false,24,12)
  gl.uniform1f(lineProgram.locations.uRotCos,Math.cos(rotation))
  gl.uniform1f(lineProgram.locations.uRotSin,Math.sin(rotation))
  gl.uniform1f(lineProgram.locations.uTiltCos,Math.cos(tilt))
  gl.uniform1f(lineProgram.locations.uTiltSin,Math.sin(tilt))
  gl.uniform2f(lineProgram.locations.uCenter,cx,cy)
  gl.uniform1f(lineProgram.locations.uRadius,viewRadius())
  gl.uniform2f(lineProgram.locations.uResolution,w,h)
  gl.uniform4f(gl.getUniformLocation(lineProgram,'uColor'),...color)
  gl.drawArrays(gl.LINES,0,count)
 }
 function drawCourseVectors(){
  const count=courseVectors.length/6
  if(!count)return
  gl.useProgram(lineProgram)
  gl.bindBuffer(gl.ARRAY_BUFFER,courseVectorBuffer)
  enableOnlyAttributes(gl,[lineProgram.aPoint,lineProgram.aOther])
  gl.vertexAttribPointer(lineProgram.aPoint,3,gl.FLOAT,false,24,0)
  gl.vertexAttribPointer(lineProgram.aOther,3,gl.FLOAT,false,24,12)
  gl.uniform1f(lineProgram.locations.uRotCos,Math.cos(rotation))
  gl.uniform1f(lineProgram.locations.uRotSin,Math.sin(rotation))
  gl.uniform1f(lineProgram.locations.uTiltCos,Math.cos(tilt))
  gl.uniform1f(lineProgram.locations.uTiltSin,Math.sin(tilt))
  gl.uniform2f(lineProgram.locations.uCenter,cx,cy)
  gl.uniform1f(lineProgram.locations.uRadius,viewRadius())
  gl.uniform2f(lineProgram.locations.uResolution,w,h)
  gl.uniform4f(gl.getUniformLocation(lineProgram,'uColor'),.95,.72,.32,.72)
  gl.drawArrays(gl.LINES,0,count)
 }

 function drawTrackVectors(){
  const count=trackVectorCoordinates.length/6
  if(!count)return
  gl.useProgram(lineProgram)
  gl.bindBuffer(gl.ARRAY_BUFFER,trackVectorBuffer)
  enableOnlyAttributes(gl,[lineProgram.aPoint,lineProgram.aOther])
  gl.vertexAttribPointer(lineProgram.aPoint,3,gl.FLOAT,false,24,0)
  gl.vertexAttribPointer(lineProgram.aOther,3,gl.FLOAT,false,24,12)
  gl.uniform1f(lineProgram.locations.uRotCos,Math.cos(rotation))
  gl.uniform1f(lineProgram.locations.uRotSin,Math.sin(rotation))
  gl.uniform1f(lineProgram.locations.uTiltCos,Math.cos(tilt))
  gl.uniform1f(lineProgram.locations.uTiltSin,Math.sin(tilt))
  gl.uniform2f(lineProgram.locations.uCenter,cx,cy)
  gl.uniform1f(lineProgram.locations.uRadius,viewRadius())
  gl.uniform2f(lineProgram.locations.uResolution,w,h)
  gl.uniform4f(gl.getUniformLocation(lineProgram,'uColor'),.35,.86,1,.52)
  gl.drawArrays(gl.LINES,0,count)
 }
 function drawEntities(){
  if(!entities.length)return
  gl.useProgram(pointProgram)
  const stride=32
  gl.bindBuffer(gl.ARRAY_BUFFER,entityBuffer)
  enableOnlyAttributes(gl,[pointProgram.aPosition,pointProgram.aColor,pointProgram.aSize,pointProgram.aShape])
  gl.vertexAttribPointer(pointProgram.aPosition,3,gl.FLOAT,false,stride,0)
  gl.vertexAttribPointer(pointProgram.aColor,3,gl.FLOAT,false,stride,12)
  gl.vertexAttribPointer(pointProgram.aSize,1,gl.FLOAT,false,stride,24)
  gl.vertexAttribPointer(pointProgram.aShape,1,gl.FLOAT,false,stride,28)
  gl.uniform1f(pointProgram.locations.uRotCos,Math.cos(rotation))
  gl.uniform1f(pointProgram.locations.uRotSin,Math.sin(rotation))
  gl.uniform1f(pointProgram.locations.uTiltCos,Math.cos(tilt))
  gl.uniform1f(pointProgram.locations.uTiltSin,Math.sin(tilt))
  gl.uniform2f(pointProgram.locations.uCenter,cx,cy)
  gl.uniform1f(pointProgram.locations.uRadius,viewRadius())
  gl.uniform2f(pointProgram.locations.uResolution,w,h)
  gl.uniform1f(pointProgram.locations.uDpr,dpr)
  gl.blendFunc(gl.ONE,gl.ONE)
  gl.drawArrays(gl.POINTS,0,entities.length)
  if(selectedPoint){
   gl.bindBuffer(gl.ARRAY_BUFFER,highlightBuffer)
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([...selectedPoint,1,.78,.35,2.4,0]),gl.DYNAMIC_DRAW)
   gl.vertexAttribPointer(pointProgram.aPosition,3,gl.FLOAT,false,stride,0)
   gl.vertexAttribPointer(pointProgram.aColor,3,gl.FLOAT,false,stride,12)
   gl.vertexAttribPointer(pointProgram.aSize,1,gl.FLOAT,false,stride,24)
   gl.vertexAttribPointer(pointProgram.aShape,1,gl.FLOAT,false,stride,28)
   gl.drawArrays(gl.POINTS,0,1)
  }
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
  const key=[Math.round(rotation*10000),Math.round(tilt*10000),Math.round(zoom*10000),entities.length,w,h,drag?1:0].join(':')
  if(key===lineKey)return
  renderCount++
  if(!drag&&(renderCount===1||renderCount%6===0))updateHits()
  lineKey=key
  gl.clearColor(0.008,0.028,0.05,1)
  gl.clear(gl.COLOR_BUFFER_BIT)
  drawSphere()
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
  drawLines('grid',[0.20,0.62,0.90,0.075])
  drawLines(drag?'coastLow':'coast',[0.54,0.92,1.0,0.52])
  drawCourseVectors()
  drawTrackVectors()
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
 const activePointers=new Map()
 let pinch=null
 function updatePinch(e){
  if(!activePointers.has(e.pointerId))return
  activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
  const points=[...activePointers.values()]
  if(points.length>=2){
   const dx=points[1].x-points[0].x,dy=points[1].y-points[0].y
   const distance=Math.max(20,Math.hypot(dx,dy))
   if(!pinch)pinch={distance,startZoom:zoom}
   zoom=Math.max(.65,Math.min(3,pinch.startZoom*(distance/Math.max(20,pinch.distance))))
   drag=null
   lineKey=''
   updateHits()
   requestRender()
   return true
  }
  pinch=null
  return false
 }
 function pointerMove(e){
  if(updatePinch(e))return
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
 const onDown=e=>{
  activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
  if(activePointers.size>=2){pinch=null;drag=null;canvas.setPointerCapture?.(e.pointerId);return}
  drag={x:e.clientX,y:e.clientY,userRotation,tilt};moved=0;setHover(hitTestEvent(e));canvas.setPointerCapture?.(e.pointerId);canvas.style.cursor='grabbing'
 }
 const onUp=e=>{
  activePointers.delete(e.pointerId)
  if(activePointers.size<2)pinch=null
  drag=null;setHover(hitTestEvent(e));requestRender()
 }
 const onPointerCancel=e=>{activePointers.delete(e.pointerId);if(activePointers.size<2)pinch=null;drag=null}
 const onKeyDown=e=>{
  const key=e.key
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','_','0'].includes(key))return
  e.preventDefault()
  if(key==='ArrowLeft')userRotation-=.12
  if(key==='ArrowRight')userRotation+=.12
  if(key==='ArrowUp')tilt=Math.max(-1.2,tilt-.08)
  if(key==='ArrowDown')tilt=Math.min(1.2,tilt+.08)
  if(key==='+'||key==='=')zoom=Math.min(3,zoom*1.12)
  if(key==='-'||key==='_')zoom=Math.max(.65,zoom/1.12)
  if(key==='0'){api.reset();return}
  rotation=ambientRotation+userRotation
  lineKey=''
  updateHits()
  requestRender()
 }
 const onLeave=()=>setHover(null)
 const onWheel=e=>{
  e.preventDefault()
  zoom=Math.max(.65,Math.min(3,zoom*Math.exp(-e.deltaY*.001)))
  lineKey=''
  updateHits()
  requestRender()
 }
 const onDoubleClick=e=>{
  e.preventDefault()
  api.reset()
 }
 const onClick=e=>{const hit=hitTestEvent(e);setHover(hit);if(moved<=5&&hit&&onOpen)onOpen(hit.row.entity)}
 canvas.addEventListener('pointerdown',onDown)
 canvas.addEventListener('pointermove',pointerMove)
 canvas.addEventListener('pointerup',onUp)
 canvas.addEventListener('pointercancel',onPointerCancel)
 canvas.addEventListener('pointerleave',onLeave)
 canvas.addEventListener('keydown',onKeyDown)
 canvas.addEventListener('click',onClick)
 canvas.addEventListener('wheel',onWheel,{passive:false})
 canvas.addEventListener('dblclick',onDoubleClick)
 if(canvas.tabIndex<0)canvas.tabIndex=0
 canvas.style.touchAction='none'
 canvas.style.cursor='grab'
 render()
 function ambientTick(){
  if(dead||!canvas.isConnected){dead=true;return}
  requestRender()
  if(!reduced)ambientTimer=setTimeout(ambientTick,80)
 }
 if(!reduced)ambientTimer=setTimeout(ambientTick,80)
 const api={
  entityCount:entities.length,
  shapedEntityCount:entities.filter(row=>geoShapeCode(row.entity?.kind,row.entity?.pluginId)>0).length,
  touchPinchSupported:true,
  keyboardControlSupported:true,
  clusterCount:entities.filter(row=>row.entity?.members?.length).length,
  courseVectorCount:courseVectors.length/6,
  trackVectorCount:trackVectorCoordinates.length/6,
  trackEntityCount:entities.filter(row=>(row.entity?.track?.points||[]).length>1).length,
  viewState(){return{rotation,tilt,zoom}},
  entityAt(index){return entities[Number(index)]?.entity||null},
  openAt(index){const entity=entities[Number(index)]?.entity;if(entity)onOpen(entity);return Boolean(entity)},
  focus(lat,lon,zoomLevel=1.7){
   const nextLat=Number(lat),nextLon=Number(lon)
   if(!Number.isFinite(nextLat)||!Number.isFinite(nextLon))return false
   const lonRad=nextLon*Math.PI/180
   const latRad=nextLat*Math.PI/180
   const currentAmbient=ambientRotation||initialAmbient
   userRotation=-lonRad-currentAmbient
   rotation=currentAmbient+userRotation
   tilt=Math.max(-.9,Math.min(.9,latRad))
   zoom=Math.max(.65,Math.min(3,Number(zoomLevel)||1.7))
   selectedPoint=cartesianLatLon(latRad,lonRad)
   lineKey=''
   updateHits()
   requestRender()
   return true
  },
  reset(){
   const currentAmbient=ambientRotation||initialAmbient
   userRotation=focusLon==null?initialAmbient-currentAmbient:-focusLon-currentAmbient
   rotation=currentAmbient+userRotation
   tilt=initialTilt
   zoom=initialZoom
   selectedPoint=null
   lineKey=''
   updateHits()
   requestRender()
  }
 }
 canvas.__earthGlApi=api
 canvas.__earthGlCleanup=()=>{
  dead=true
  if(canvas.__earthGlApi===api)canvas.__earthGlApi=null
  clearTimeout(ambientTimer)
  if(frame)cancelAnimationFrame(frame)
  if(hoverEl){hoverEl.remove();hoverEl=null}
  if(canvas.__earthInspector){canvas.__earthInspector.remove();canvas.__earthInspector=null}
  canvas.removeEventListener('pointerdown',onDown)
  canvas.removeEventListener('pointermove',pointerMove)
  canvas.removeEventListener('pointerup',onUp)
  canvas.removeEventListener('pointercancel',onPointerCancel)
  canvas.removeEventListener('pointerleave',onLeave)
  canvas.removeEventListener('keydown',onKeyDown)
  canvas.removeEventListener('click',onClick)
  canvas.removeEventListener('wheel',onWheel)
  canvas.removeEventListener('dblclick',onDoubleClick)
  for(const buffer of [sphereBuffer,lineBuffers.grid,lineBuffers.coast,lineBuffers.coastLow,entityBuffer,courseVectorBuffer,highlightBuffer])gl.deleteBuffer(buffer)
  gl.deleteTexture(landTexture)
  gl.deleteTexture(sphereTarget.texture)
  gl.deleteFramebuffer(sphereTarget.framebuffer)
  for(const item of [sphereProgram,copyProgram,lineProgram,pointProgram]){
   for(const itemShader of item.earthShaders||[])gl.deleteShader(itemShader)
   gl.deleteProgram(item)
  }
 }
 return api
}
