import {loadSite} from './geography.js'
import {bounds44} from './twin44.js'
import {width44} from './runways44.js'
import {daily,start} from './flight.js'
import ports from './ports.js'
import {draw} from './render.js'
import {prepareTerrain} from './surface15.js'
import {skyFor} from './sky14.js'

const el=id=>document.getElementById(id)
const params=new URLSearchParams(location.search)
const a=ports.find(p=>p.id===params.get('airport'))||ports.find(p=>p.id==='HYD')
for(const p of ports.slice().sort((a,b)=>a.city.localeCompare(b.city)))
  el('airport').add(new Option(p.city+' · '+p.id,p.id,false,a.id===p.id))
el('cityFly').href='index.html#city-'+a.id
el('fly').href='index.html#practice-'+a.id
el('atlas').href='city44.html?airport='+a.id
el('airport').onchange=()=>location.assign('survey44.html?airport='+el('airport').value)
if(!matchMedia('(pointer:coarse)').matches&&(navigator.deviceMemory||8)>4&&!navigator.connection?.saveData)
  el('quality').add(new Option('UHD','uhd'))
const c={...daily(),a,aircraft:0,vis:'Clear',time:'Day',wet:false,cross:0,head:2,target:a.len*.5,erosion42:true}
let f,request,zoom=1,point,drag,ticket=0,selected,description
const canvas=el('world')
const clamp=(x,l,r)=>Math.min(r,Math.max(l,x))
const render=()=>{
  request=null
  if(!point)return
  const mode=el('quality').value
  c.camera44={...point,yaw:+el('orbit').value*Math.PI/180,tilt:+el('tilt').value*Math.PI/180,range:clamp(point.range*zoom,55,8500)}
  draw(canvas,c,f,10,0,0,true,1,mode)
  const gl=el('viewport')
  if(!gl||document.body.classList.contains('basic')){
    el('status').textContent='WebGL 2 unavailable'
    el('note').textContent='Enable hardware acceleration to inspect this map.'
    return
  }
  const index=c.geo?.survey44?.drawn
  if(selected&&index){
    const h=index.get(selected[2])
    el('note').textContent=description+(h===undefined?' · Outline filtered from gameplay':h===null?' · Tower model':' · Game model '+Number(h.toFixed(1))+' m')
  }
  el('output').textContent=gl.worldWidth+' × '+gl.worldHeight
  canvas.dataset.ready=a.id
}
function queue(){if(!request)request=requestAnimationFrame(render)}
let selectRow=()=>{}
function focus(row){
  const [area,height,p,k,id,kind]=row
  const [x,z,u,v]=bounds44(p)
  const X=(x+u)/2,Z=(z+v)/2
  point={x:X,z:Z,h:c.geo.altitude(X,Z)+Math.min(65,height||10)*.55,range:Math.max(115,Math.hypot(u-x,v-z)*1.25)}
  el('object').hidden=false
  el('object').href='https://www.openstreetmap.org/'+(id[0]==='r'?'relation/':'way/')+id.slice(1)
  selected=row
  description=el('note').textContent=(kind==='yes'?'Building':kind.replaceAll('_',' '))+' · '+Math.round(area).toLocaleString()+' m² · '+
    (k===1?height+' m mapped height':k===2?height+' m estimated from floors':'Height estimated')+' · '+id
  selectRow(row)
  history.replaceState(null,'','?airport='+a.id+'&outline='+c.geo.twin44.buildings.indexOf(row))
  zoom=1
  queue()
}
function overview(){
  const d=c.geo.twin44
  const p=el('point').value
  selected=null
  history.replaceState(null,'','?airport='+a.id)
  el('building').value=''
  el('object').hidden=true
  zoom=1
  if(p==='terminal'||p==='town'){
    const sorted=d?.buildings.filter(row=>p==='terminal'?row[5]==='terminal':row[2][1]<-350&&row[0]>35)
    const row=sorted?.sort((a,b)=>b[0]-a[0])[0]
    if(row){focus(row);if(p==='town')point.range=Math.max(950,point.range);return}
    el('point').value='airport'
  }
  point=p==='final'?{x:0,z:40,h:5,range:1000}:{x:0,z:a.len*.44,h:12,range:a.len*.84}
  el('tilt').value=p==='final'?8:45
  el('orbit').value=p==='final'?0:-32
  el('note').textContent=a.name+' · '+a.len.toLocaleString()+' × '+width44(a)+' m. '+(d?'Drag to orbit.':'Base map only.')
  queue()
}
async function init(){
  el('label').textContent=a.city+' · '+a.rwy
  const [m]=await Promise.all([loadSite(a),prepareTerrain(c),skyFor(c)])
  if(!m)throw Error('Map not available offline')
  c.geo=m
  f={...start(c),x:0,z:0,h:2,t:22}
  const d=m.twin44
  el('status').textContent=d?d.buildings.length.toLocaleString()+' OSM outlines · '+d.source.date.slice(0,10):'Fallback survey'
  el('source').textContent=d?'Airport and approach area. Geometry from OpenStreetMap. Roofs, materials and missing heights are simulated. Some footprints are filtered for flight clearance.':'The detailed survey could not load. Reopen this page online.'
  el('data').href=d?'twin44-'+a.id+'.json':'site-'+a.id+'.js'
  const picker=el('building')
  picker.add(new Option('Choose an outline',''))
  if(d){
    // Multiple outer rings can share a relation ID. Source index, not ID,
    // identifies a specific footprint. Limit DOM size even for dense cities.
    const rows=d.buildings,search=el('search'),pageSize=100
    const order=rows.map((_,i)=>i).sort((i,j)=>rows[j][0]-rows[i][0])
    let matches=order,page=0
    function list(value=''){
      const first=page*pageSize,end=Math.min(first+pageSize,matches.length)
      const fragment=document.createDocumentFragment()
      fragment.append(new Option('Choose an outline',''))
      for(const i of matches.slice(first,end)){
        const [area,,,,id,type]=rows[i]
        fragment.append(new Option((type==='yes'?'Building':type.replaceAll('_',' '))+' · '+id+' · '+Math.round(area)+' m² · #'+i,String(i)))
      }
      picker.replaceChildren(fragment)
      picker.value=value
      el('prev').disabled=first===0
      el('next').disabled=end===matches.length
      el('count').textContent=end?(first+1)+'–'+end+' of '+matches.length.toLocaleString():'No matches'
    }
    search.oninput=()=>{
      const q=search.value.trim().toLowerCase().replaceAll(' ','_')
      matches=q?order.filter(i=>rows[i][4].includes(q)||rows[i][5].includes(q)||'#'+i===q):order
      page=0
      list()
    }
    el('prev').onclick=()=>{page--;list()}
    el('next').onclick=()=>{page++;list()}
    selectRow=row=>{
      const i=rows.indexOf(row)
      if(picker.value===String(i))return
      if(!matches.includes(i)){search.value='';matches=order}
      page=Math.floor(matches.indexOf(i)/pageSize)
      list(String(i))
    }
    list()
    picker.onchange=()=>{if(picker.value!=='')focus(rows[Number(picker.value)]);else overview()}
  }else{
    el('search').closest('details').hidden=true
  }
  el('point').onchange=overview
  el('time').onchange=async()=>{
    const t=++ticket
    c.time=el('time').value
    await skyFor(c)
    if(ticket===t)queue()
  }
  el('quality').onchange=queue
  for(const key of ['tilt','orbit'])el(key).oninput=queue
  function adjust(v){zoom=clamp(zoom*v,.035,12);queue()}
  el('closer').onclick=()=>adjust(.72)
  el('further').onclick=()=>adjust(1/.72)
  canvas.onwheel=e=>{e.preventDefault();adjust(Math.exp(clamp(e.deltaY*.001,-.35,.35)))}
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,yaw:+el('orbit').value,tilt:+el('tilt').value}
  }
  canvas.onpointermove=e=>{
    if(!drag)return
    el('orbit').value=((drag.yaw+(e.clientX-drag.x)*.3+900)%360)-180
    el('tilt').value=clamp(drag.tilt+(e.clientY-drag.y)*.18,7,89)
    queue()
  }
  canvas.onlostpointercapture=()=>{drag=null}
  window.onresize=queue
  const requested=params.get('outline')
  if(requested!==null&&/^\d+$/.test(requested)&&d?.buildings[+requested])focus(d.buildings[+requested])
  else overview()
  for(const delay of [700,2400,5000])setTimeout(()=>{if(!document.hidden)queue()},delay)
}
init().catch(e=>{el('status').textContent='Unable to load map';el('note').textContent=e.message})

