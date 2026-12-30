// A survey is local, versioned game data. X right, Z forward, in metres.
// Keep this merge free of browser APIs so the audit can replay the exact decisions.
import {registration54,transferLots54} from './lehRunway54.js'
import {runways44} from './runways44.js'

const idKey=s=>s.replace(/^0(?=\d)/,'')
const endName=s=>String(s||'').toUpperCase().split(/[-/ ]+/).map(idKey)
const cell=(x,z)=>x*65536+z
export function bounds44(p){
  let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity
  for(let i=0;i<p.length;i+=2){
    l=Math.min(l,p[i]);r=Math.max(r,p[i]);b=Math.min(b,p[i+1]);t=Math.max(t,p[i+1])
  }
  return [l,b,r,t]
}
export function contains44(p,x,z){
  let inside=false
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2)
    if((p[i+1]>z)!==(p[j+1]>z) && x<(p[j]-p[i])*(z-p[i+1])/(p[j+1]-p[i+1])+p[i])inside=!inside
  return inside
}
function known44(rows){
  const bins=new Map()
  for(const [,,p,,,,,holes] of rows){
    const [l,b,r,t]=bounds44(p)
    const record={p,holes}
    for(let i=Math.floor(l/80);i<=Math.floor(r/80);i++)
      for(let j=Math.floor(b/80);j<=Math.floor(t/80);j++){
        const key=cell(i,j)
        if(!bins.has(key))bins.set(key,[])
        bins.get(key).push(record)
      }
  }
  function covered(x,z){
    const list=bins.get(cell(Math.floor(x/80),Math.floor(z/80)))
    return list?.some(({p,holes})=>contains44(p,x,z)&&!holes?.some(q=>contains44(q,x,z)))
  }
  return p=>{
    const [l,b,r,t]=bounds44(p)
    if(covered((l+r)/2,(b+t)/2))return true
    for(let i=0;i<p.length;i+=2)if(covered(p[i],p[i+1]))return true
    return false
  }
}
export function aligned44(m,d){
  const r=runways44[m.id]
  if(!r||!d||d.id!==m.id||!Array.isArray(d.buildings)||!d.source?.date||
      !Array.isArray(d.lines)||!Array.isArray(d.pavement)||!Array.isArray(d.land)||
      !Array.isArray(d.source.extent)||d.source.extent.length!==4)return false
  const src=d.source
  if(src.runway!==r.ref||src.lengthM!==r.length||!Array.isArray(src.origin)||src.origin.length!==3||
     !src.origin.every((v,i)=>Number.isFinite(v)&&Math.abs(v-[m.lat,m.lon,m.ang][i])<1e-7))return false
  return d.buildings.every(([a,h,p,k,id])=>a>0&&Number.isFinite(h)&&Array.isArray(p)&&
    p.length>=6&&!(p.length%2)&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<40000)&&
    [0,1,2].includes(k)&&id)
}
// Align the OSM runway centreline with the simulation frame. Never stretch
// a runway to hide differences in length. Displacements and ambiguous ends
// stay visible in the source audit. OSM records on disk remain untouched.
export function registration44(source){
  const a=source.alignment
  if(!a?.matched||!Number.isFinite(a.offsetRad)||Math.abs(a.offsetRad)>.05||
    Math.abs(a.lengthM/source.lengthM-1)>.12)return null
  const [x,z]=a.start, [u,v]=a.end
  if(Math.max(Math.abs(x),Math.abs(u))>220)return null
  const full=!a.uncertain&&Math.abs(a.lengthM-source.lengthM)<source.lengthM*.03&&
    Math.abs(z)<210&&Math.abs(v-source.lengthM)<210
  if(Math.max(Math.abs(x),Math.abs(u))<10&&(!full||Math.abs(z)<40))return null
  const theta=a.offsetRad,cos=Math.cos(theta),sin=Math.sin(theta)
  // For partial strips project the legacy origin onto the measured axis.
  const along=full?0:x*sin+z*cos
  return {x:x-along*sin,z:z-along*cos,cos,sin,theta,full}
}
function register(m,d,reg){
  if(!reg)return d
  const {x,z,sin,cos,theta}=reg
  const project=p=>{
    const q=new Array(p.length)
    for(let i=0;i<p.length;i+=2){
      const u=p[i]-x,v=p[i+1]-z
      q[i]=u*cos-v*sin
      q[i+1]=u*sin+v*cos
    }
    return q
  }
  const rows=(list,i,hole)=>list?.map(r=>{
    const q=r.slice()
    q[i]=project(q[i])
    if(hole&&q[hole]?.length)q[hole]=q[hole].map(project)
    return q
  })
  const o=m.osm
  m.osm={...o,roads:rows(o.roads,1),taxi:o.taxi.map(project),apron:o.apron.map(project),
    buildings:rows(o.buildings,2),fields37:rows(o.fields37,1),
    boards37:o.boards37?.map(([u,v,ang,...rest])=>[...project([u,v]),ang-theta,...rest])}
  m.others=m.others.map(([id,u,v,U,V,w])=>[id,...project([u,v,U,V]),w])
  if(m.detail38)m.detail38={...m.detail38,buildings:rows(m.detail38.buildings,2)}
  const {ground,altitude}=m
  m.ground=(u,v)=>ground(x+u*cos+v*sin,z-u*sin+v*cos)
  m.altitude=(u,v)=>{
    const h=altitude(x+u*cos+v*sin,z-u*sin+v*cos)
    const side=Math.abs(u),edge=Math.max(side-220,-v-80,v-d.source.lengthM-80)
    // In mountainous terrain the registered runway used to stamp a second
    // flat channel through the already graded ground and the far mountains.
    if(m.mountain49 && v>d.source.lengthM+520){
      return Math.min(h,Math.max(0,side-215)*.95+(v-d.source.lengthM-520)*.032+
        Math.max(0,v-7488)*.66)
    }
    return Math.min(h*Math.max(0,Math.min(1,edge/300)),Math.max(0,-v*.033-9)+Math.max(0,side-215)*.95)
  }
  m.cover=Uint8Array.from(m.cover,(_,i)=>m.ground((i%384-191.5)*40,(Math.floor(i/384)-191.5)*40))
  return {...d,buildings:rows(d.buildings,2,7),lines:rows(d.lines,1),
    airport:rows(d.airport,1,3),pavement:rows(d.pavement,1,3),land:rows(d.land,1,3)}
}
export function merge44(m,d,audit,leh54=false){
  if(m.twin44||!aligned44(m,d))return m
  const baseFrame=registration44(d.source)
  const practice=leh54&&m.id==='IXL'&&baseFrame&&registration54(d.source,d.lines)
  const registration=practice||baseFrame
  if(practice){
    m.lehLots54=transferLots54(baseFrame,practice)
    m.practice07=true
  }
  d=register(m,d,registration)
  const r=runways44[m.id],base=m.osm
  const [x0,z0,x1,z1]=d.source.extent
  const inScope=(x,z)=>{
    if(registration){
      const r=registration
      ;[x,z]=[r.x+x*r.cos+z*r.sin,r.z-x*r.sin+z*r.cos]
    }
    return x>=x0&&x<x1&&z>=z0&&z<z1
  }
  const airfield=[],urban=[],taxi=[],roads=[],bridges=[],others=m.others.map(v=>v.slice())
  const runways=[],aprons=[],matched=new Set()
  const coverage=known44(d.buildings)
  const airport=(d.airport||[]).filter(q=>q[1].length>5)
  const inAirport=(x,z)=>airport.some(([,p,,holes])=>contains44(p,x,z)&&!holes?.some(h=>contains44(h,x,z)))
  for(const [type,p,w,id,ref] of d.lines){
    if(p.length<4)continue
    if(type==='runway'){
      const labels=endName(ref)
      const line=[ref,p[0],p[1],p.at(-2),p.at(-1),w]
      runways.push(line)
      if(labels.includes(idKey(r.ref)))continue
      // Split runway ways cannot replace a full secondary strip.
      const i=others.findIndex(o=>labels.includes(idKey(o[0])))
      if(i<0||matched.has(i))continue
      const [,x,z,X,Z,b]=others[i]
      const len=Math.hypot(X-x,Z-z),span=Math.hypot(line[3]-line[1],line[4]-line[2])
      if(span<.67*len||span>1.25*len)continue
      if(Math.hypot(line[1]-X,line[2]-Z)<Math.hypot(line[1]-x,line[2]-z))
        line.splice(1,4,line[3],line[4],line[1],line[2])
      if(Math.hypot(line[1]-x,line[2]-z)>850||Math.hypot(line[3]-X,line[4]-Z)>850)continue
      others[i]=[others[i][0],...line.slice(1,5),w>=18&&w<=90?w:b]
      matched.add(i)
    }else if(type==='taxiway')taxi.push(p)
    else if(type==='jet_bridge')bridges.push([p,w,id])
    else if(/^(motorway|trunk|primary|secondary|tertiary|residential|service|unclassified|living_street)(?:_link)?$/.test(type))
      roads.push([Math.max(3,Math.min(32,w||6)),p])
  }
  for(const [type,p] of d.pavement)if(type==='apron'&&p.length>=6)aprons.push(p)
  // Keep portions of older roads and taxiways beyond the query, without
  // overprinting the new centre lines. Clip crossing segments at all four edges.
  function outside(p,append){
    let path=[]
    const flush=()=>{if(path.length>2)append(path);path=[]}
    for(let j=2;j<p.length;j+=2){
      const x=p[j-2],z=p[j-1],dx=p[j]-x,dz=p[j+1]-z
      const cuts=[0,1]
      for(const u of [(x0-x)/dx,(x1-x)/dx,(z0-z)/dz,(z1-z)/dz])if(u>0&&u<1)cuts.push(u)
      cuts.sort((a,b)=>a-b)
      for(let k=1;k<cuts.length;k++){
        const l=cuts[k-1],r=cuts[k],u=(l+r)*.5
        if(inScope(x+dx*u,z+dz*u)){flush();continue}
        if(!path.length)path.push(x+dx*l,z+dz*l)
        path.push(x+dx*r,z+dz*r)
      }
    }
    flush()
  }
  if(roads.length)for(const [w,p] of base.roads)outside(p,q=>roads.push([w,q]))
  if(taxi.length)for(const p of base.taxi)outside(p,q=>taxi.push(q))
  if(aprons.length)for(const p of base.apron)if(!p.some((x,i)=>!(i%2)&&inScope(x,p[i+1])))aprons.push(p)
  let tower=null
  for(const row of d.buildings){
    const [area,h,p,k,id,use,levels,holes]=row
    const [l,b,right,t]=bounds44(p),x=(l+right)/2,z=(b+t)/2
    const meta={id,use,levels,k,holes:holes||[]}
    if(use==='tower'&&!tower&&inAirport(x,z)){
      tower={x,z,h:h||67,id,p}
      audit?.(row,'tower');continue
    }
    if(use==='terminal'||use==='hangar'||(area>=900&&inAirport(x,z)&&Math.abs(x)<1800)){
      const height=h||(use==='terminal'?Math.max(13,Math.min(29,Math.sqrt(area)*.085)):use==='hangar'?14:0)
      airfield.push([area,height,p,meta])
      audit?.(row,'airfield')
    }else{
      urban.push([area,h,p,k,0,0,meta])
      audit?.(row,'city')
    }
  }
  // Old outlines are useful only where the new extract has no replacement.
  for(const row of base.buildings){
    const [l,b,right,t]=bounds44(row[2])
    if(inScope((l+right)/2,(b+t)/2)&&coverage(row[2]))continue
    airfield.push(row)
  }
  for(const row of m.detail38?.buildings||[]){
    if(row[4]||coverage(row[2]))continue
    urban.push(row)
  }
  m.twin44=d
  m.survey44={registration,tower,bridges,runways,inScope,inAirport,matched:matched.size}
  m.others=others
  m.osm={...base,buildings:airfield,roads:roads.length?roads:base.roads,
    apron:aprons.length?aprons:base.apron,taxi:taxi.length?taxi:base.taxi}
  m.detail38={...m.detail38,id:m.id,buildings:urban}
  return m
}

export async function fetchTwin44(id){
  if(typeof document==='undefined'||!runways44[id])return null
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),9000)
  try{
    const r=await fetch(new URL('./twin44-'+id+'.json',import.meta.url),{credentials:'omit',signal:controller.signal})
    if(r.ok)return await r.json()
  }catch{}finally{clearTimeout(timer)}
  return null
}

