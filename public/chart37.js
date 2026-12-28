import * as T from './three.js'
import {composite38} from './survey38.js'
import {city38} from './scene38.js'
import {airportLight37} from './daylight37.js'
import {loadSite} from './geography.js'
import {goals,day} from './flight.js'
import {landscape37} from './daily37.js'

const span=15360
const palette=['#1d4941','#4a5e4e','#617550','#697859','#425666','#856d50','#cedeeb','#16415a','#295865','#19453f','#73664a']
const fields={farm:'#8b8959',wood:'#184338',water:'#0c425e',grass:'#567657',park:'#447159',sand:'#ac8b61'}
// The map uses the same metre grid as collision detection. Forward is up on
// this texture, not geographical north. The camera bearing is displayed below.
function surface(m,c){
 const canvas=document.createElement('canvas')
 const n=canvas.width=canvas.height=2048, g=canvas.getContext('2d')
 const thumb=document.createElement('canvas')
 thumb.width=thumb.height=384
 const h=thumb.getContext('2d')
 const pixels=h.createImageData(384,384)
 const colours=palette.map(s=>parseInt(s.slice(1),16))
 for(let i=0;i<m.cover.length;i++){
   const rgb=colours[m.cover[i]],j=4*((383-Math.floor(i/384))*384+i%384)
   pixels.data[j]=rgb>>16;pixels.data[j+1]=(rgb>>8)&255;pixels.data[j+2]=rgb&255;pixels.data[j+3]=255
 }
 h.putImageData(pixels,0,0)
 g.drawImage(thumb,0,0,n,n)
 composite38(g,n,m)
 g.translate(n/2,n/2);g.scale(n/span,-n/span)
 function path(pts,ink,width){
   g.beginPath()
   for(let i=0;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1])
   if(width){g.lineWidth=width;g.strokeStyle=ink;g.stroke()}
   else{g.fillStyle=ink;g.fill()}
 }
 if(!m.photo38)for(const [kind,p] of m.osm.fields37||[])path(p,fields[kind]||'#5b7651')
 for(const [w,p] of m.osm.roads)path(p,w>14?'#beaf89':'#83908b',Math.max(7,w))
 for(const p of m.osm.apron)path(p,'#8e9eaa')
 for(const p of m.osm.taxi){path(p,'#213844',31);path(p,'#ccaa60',7)}
 for(const [,,p] of m.osm.buildings)path(p,'#c2d3da')
 for(const [,x,y,u,v,w] of m.others)path([x,y,u,v],'#b4c0bf',Math.max(w,45))
 // Widen the strip and markers at chart scale, never change touchdown physics.
 const len=c.a.len
 path([0,0,0,len],'#edfbff',113)
 path([0,0,0,len],'#142132',83)
 g.setLineDash([50,42]);path([0,0,0,len],'#f9f9fa',12);g.setLineDash([])
 for(const z of [0,len])path([-92,z,92,z],'#ffffff',37)
 for(const z of [300,380])path([-49,z,49,z],'#ffbb62',40)
 path([-230,c.target,230,c.target],'#ff53d0',54)
 const sx=c.side*(c.hard?135:85)
 path([sx,-4550,0,-2750,0,0],'#123835',53)
 g.setLineDash([84,48]);path([sx,-4550,0,-2750,0,0],'#62fff0',39);g.setLineDash([])
 path([sx,-4340,sx-120,-4640,sx,-4580,sx+120,-4640],'#acfff3')
 for(const [x,z,,,kind] of m.osm.boards37||[]){
   if(kind==='billboard'){g.fillStyle='#f1bf68';g.fillRect(x-12,z-12,24,24)}
 }
 return canvas
}

function solid(canvas,texture,c,m,root){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'})
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,1,45000)
 scene.background=new T.Color(0x091825)
 const sun=new T.DirectionalLight(0xffedd3,1.85)
 sun.position.set(...airportLight37(c).direction)
 scene.add(new T.HemisphereLight(0xe1f5ff,0x697789,1.95),sun)
 const map=new T.CanvasTexture(texture)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
 const land=new T.PlaneGeometry(span,span,144,144)
 land.rotateX(-Math.PI/2)
 const pos=land.attributes.position
 for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),z=-pos.getZ(i)
   const alt=m.altitude(x,z)
   pos.setY(i,Math.max(-c.a.elev*.3048,alt))
 }
 land.computeVertexNormals()
 scene.add(new T.Mesh(land,new T.MeshLambertMaterial({map})))
 // Extrude each real footprint once, then merge the triangles into one draw.
 const vertices=[]
 for(const [area,h,p] of m.osm.buildings){
   if(p.length<6)continue
   const shape=new T.Shape()
   let x=0,z=0
   for(let i=0;i<p.length;i+=2){
     if(!i)shape.moveTo(p[i],p[i+1]);else shape.lineTo(p[i],p[i+1])
     x+=p[i];z+=p[i+1]
   }
   const y=m.altitude(2*x/p.length,2*z/p.length)
   const extrude=new T.ExtrudeGeometry(shape,{depth:Math.min(48,Math.max(6,h>5?h:Math.sqrt(area)*.089)),bevelEnabled:false})
   const q=extrude.attributes.position
   for(let i=0;i<q.count;i++)vertices.push(q.getX(i),y+q.getZ(i)+1,-q.getY(i))
   extrude.dispose()
 }
 const buildings=new T.BufferGeometry()
 buildings.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 buildings.computeVertexNormals()
 scene.add(new T.Mesh(buildings,new T.MeshLambertMaterial({color:0xd9e1df,side:T.DoubleSide})))
 const extra=city38(m,()=>true,{add(){}},()=>{})
 if(extra)scene.add(new T.Mesh(extra.mesh,new T.MeshLambertMaterial({color:0xbbcac8})))
 let angle=.27,tilt=.95,range=9600,focus=-270,drag,frame=0
 const clamp=(v,l,h)=>Math.max(l,Math.min(v,h))
 const readout=root.querySelector('output')
 function draw(){
   frame=0
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!w||!h)return
   const px=Math.min(devicePixelRatio||1,1.65)
   if(canvas.width!==Math.floor(w*px)||canvas.height!==Math.floor(h*px)){
     renderer.setPixelRatio(px);renderer.setSize(w,h,false)
   }
   const s=range/2
   camera.top=s;camera.bottom=-s;camera.left=-s*w/h;camera.right=s*w/h
   camera.position.set(14500*Math.sin(angle)*Math.cos(tilt),14500*Math.sin(tilt),14500*Math.cos(angle)*Math.cos(tilt)-focus)
   camera.lookAt(0,0,-focus);camera.updateProjectionMatrix()
   renderer.render(scene,camera)
   const heading=(360+Math.round(c.a.hdg-angle*180/Math.PI)%360)%360
   readout.textContent=String(heading||360).padStart(3,'0')+'° UP  /  '+(range/1000).toFixed(1)+' km'
 }
 const paint=()=>{if(!frame)frame=requestAnimationFrame(draw)}
 const resize=new ResizeObserver(paint);resize.observe(canvas)
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,angle,tilt]}
 canvas.onpointermove=e=>{
   if(!drag||!canvas.hasPointerCapture(e.pointerId))return
   angle=drag[2]-(e.clientX-drag[0])*.009
   tilt=clamp(drag[3]+(e.clientY-drag[1])*.006,.27,1.568);paint()
 }
 canvas.onlostpointercapture=()=>{drag=null}
 const buttons=root.querySelectorAll('[data-map]')
 for(const btn of buttons)btn.onclick=()=>{
   const k=btn.dataset.map
   if(k==='in'||k==='out')range=clamp(range*(k==='in'?.69:1.45),950,12500)
   else{
     for(const b of buttons)if(b.hasAttribute('aria-pressed'))b.setAttribute('aria-pressed',String(b===btn))
     if(k==='apron'){angle=-.8;tilt=.58;range=2050;focus=c.a.len*.48}
     if(k==='final'){angle=.27;tilt=.95;range=9600;focus=-270}
     if(k==='top'){angle=0;tilt=1.568;range=10300;focus=0}
   }
   paint()
 }
 draw()
 return ()=>{cancelAnimationFrame(frame);resize.disconnect();map.dispose()
   scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
   renderer.dispose();renderer.forceContextLoss?.()}
}

export function briefing37(c){
 const a=c.a,p=landscape37(a)
 return `<section id="brief37">
 <div class="eyebrow37">${c.date} UTC · ${p.name}</div>
 <h2>${a.city} <span>/ ${a.id} ${a.rwy}</span></h2>
 <div class="map37"><canvas aria-label="3D airport approach, drag to orbit"></canvas><output>Loading terrain…</output>
 <div class="zoom37"><button data-map="in" aria-label="Zoom in">+</button><button data-map="out" aria-label="Zoom out">−</button></div>
 <div class="key37"><i></i>Final <i></i>Touchdown <i></i>Stop</div></div>
 <div class="views37"><button data-map="final" aria-pressed="true">Approach</button><button data-map="apron" aria-pressed="false">Airfield</button><button data-map="top" aria-pressed="false">Overhead</button></div>
 <div class="stats37"><span>${c.time} · ${c.vis} · ${c.wet?'Wet':'Dry'}</span><span>${Math.abs(c.cross)} kt ${c.cross<0?'←':'→'} crosswind</span><span>${c.head} kt headwind</span></div>
 <div class="plan37"><div><small>Daily objective · 200 pts</small><strong>${goals[c.objective]}</strong></div><button class="primary" id="launchMap37">Fly challenge →</button></div>
 <p>${p.note} The stop line is ${c.target.toLocaleString('en')} m along a ${a.len.toLocaleString('en')} m runway.</p>
 <small id="source37">Simulated weather · Approximate terrain and heights · Drag to rotate</small>
 <a href="credits.html">Map sources</a></section>`
}

export function mount37(root,c,launch,reset,preview=false){
 let ended=false,dispose
 const button=root.querySelector('#launchMap37')
 const opened=day()
 if(preview)button.textContent='← Flights'
 button.onclick=()=>{cleanup();if(!preview&&day()===c.date)launch(c);else reset()}
 const hint=root.querySelector('#source37')
 loadSite(c.a).then(m=>{
   if(ended||!root.isConnected)return
   if(!m)throw Error('Survey offline')
   const chart=surface(m,c),el=root.querySelector('canvas')
   hint.textContent=(m.osm.buildings.length+(m.detail38?.buildings.filter(row=>!row[4]).length||0))+' building outlines · '+m.osm.taxi.length+' taxiway segments · Simulated weather and approximate heights'
   try{dispose=solid(el,chart,c,m,root)}
   catch{
     el.replaceWith(chart)
     root.querySelector('output').textContent='Runway up · 2D map'
     for(const e of root.querySelectorAll('.zoom37,.views37'))e.hidden=true
     chart.style.objectFit='cover'
   }
 }).catch(()=>{if(!ended)root.querySelector('output').textContent='Map unavailable · Reconnect to load'})
 const check=setInterval(()=>{if(day()!==opened)reset()},15000)
 function cleanup(){if(ended)return;ended=true;clearInterval(check);dispose?.()}
 return cleanup
}
