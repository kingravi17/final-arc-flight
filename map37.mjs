// Import cached OpenFreeMap landcover tiles and sanitized Overpass rows into
// the existing runway-relative ODbL dataset. No network calls at runtime.
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
import ports from './public/ports.js'

const root=path.dirname(fileURLToPath(import.meta.url))
const rad=Math.PI/180, abs=Math.abs
const along=(s,e,n)=>[Math.round(e*Math.cos(s.ang)-n*Math.sin(s.ang)),
  Math.round(e*Math.sin(s.ang)+n*Math.cos(s.ang))]
const normal=d=>Math.atan2(Math.sin(d),Math.cos(d))

export function mapBoards(s,raw){
  if(s.id!==raw.id||!Array.isArray(raw.rows))throw Error('Incorrect board cache for '+s.id)
  const rows=[]
  for(const [lat,lon,heading,width,kind] of raw.rows){
    if(![lat,lon].every(Number.isFinite)||!['billboard','information'].includes(kind))continue
    const [x,z]=along(s,(lon-s.lon)*111320*Math.cos(s.lat*rad),(lat-s.lat)*111320)
    if(abs(x)>3200||abs(z)>5200||abs(x)<90)continue
    const angle=Number.isFinite(heading)?+normal(heading*rad-s.ang).toFixed(3):null
    rows.push([x,z,angle,width,kind])
  }
  // Preserve billboard locations first when the OSM information-board
  // density exceeds the mobile budget. Co-located objects are shown once.
  rows.sort((a,b)=>(a[4]!==b[4]?(a[4]==='billboard'?-1:1):
    (a[0]**2+a[1]**2)-(b[0]**2+b[1]**2))||a[0]-b[0]||a[1]-b[1])
  const out=[]
  for(const r of rows){
    if(!out.some(p=>Math.hypot(p[0]-r[0],p[1]-r[1])<4))out.push(r)
    if(out.length>=64)break
  }
  return out
}

function area(p){
  let a=0, prev=p.at(-1)
  for(const v of p){a+=prev[0]*v[1]-v[0]*prev[1];prev=v}
  return Math.abs(a/2)
}
function clip(poly,axis,min,max){
  for(const edge of [min,max]){
    const out=[]
    let p=poly.at(-1)
    if(!p)return out
    for(const q of poly){
      const a=edge===min?p[axis]>=edge:p[axis]<=edge
      const b=edge===min?q[axis]>=edge:q[axis]<=edge
      if(a!==b){
        const t=(edge-p[axis])/(q[axis]-p[axis])
        out.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])])
      }
      if(b)out.push(q)
      p=q
    }
    poly=out
  }
  return poly
}
function simplify(poly){
  const out=[]
  for(const p of poly){
    const prev=out.at(-1)
    if(!prev||Math.hypot(prev[0]-p[0],prev[1]-p[1])>3)out.push(p)
  }
  if(out.length>1&&Math.hypot(out.at(-1)[0]-out[0][0],out.at(-1)[1]-out[0][1])<=3)out.pop()
  for(let i=out.length-1;i>=0&&out.length>3;i--){
    const a=out[(i+out.length-1)%out.length],p=out[i],b=out[(i+1)%out.length]
    const delta=Math.abs((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))
    if(delta<2*Math.hypot(b[0]-a[0],b[1]-a[1]))out.splice(i,1)
  }
  return out
}
function simple(p){
  // Simplifying and rounding to metres can create a crossing where the source
  // had a very narrow neck. Skip it rather than rendering a flipped face.
  const side=(a,b,c)=>(c[1]-a[1])*(b[0]-a[0])-(c[0]-a[0])*(b[1]-a[1])
  for(let i=0;i<p.length;i++){
    const a=p.at(i-1),b=p[i]
    for(let j=i+2;j<p.length-(i===0?1:0);j++){
      const c=p[j-1],d=p[j]
      if(side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)return false
    }
  }
  return true
}
function fieldKind(layer,p){
  if(layer==='water')return ['lake','river','pond','dock'].includes(p.class)?'water':null
  if(p.class==='farmland')return 'farm'
  if(p.class==='wood')return 'wood'
  if(p.class==='sand')return 'sand'
  if(p.class==='grass')return ['park','garden','recreation_ground','village_green','golf_course'].includes(p.subclass)?'park':'grass'
  return null
}

export function requiredTiles(s){
  const n=8192,X=(s.lon+180)/360*n,Y=(1-Math.asinh(Math.tan(s.lat*rad))/Math.PI)*n/2
  const scale=40075017*Math.cos(s.lat*rad)/n, tiles=[]
  for(let i=-4;i<=4;i++)for(let j=-5;j<=5;j++){
    const tx=Math.floor(X)+i,ty=Math.floor(Y)+j
    const [x,z]=along(s,(tx+.5-X)*scale,(Y-ty-.5)*scale)
    if(abs(x)<=2800+.67*scale&&z<=5800+.67*scale&&z>= -4700-.67*scale)
      tiles.push(`13-${tx}-${ty}.pbf`)
  }
  return tiles.sort()
}
async function ensureTile(directory,name,snapshot,deps,fetchMissing){
  const file=path.join(directory,name)
  if(fs.existsSync(file))return file
  if(!fetchMissing)throw Error('Missing tile '+name)
  const url='https://tiles.openfreemap.org/planet/'+snapshot+'/'+name.replaceAll('-','/')
  const response=await fetch(url,{signal:AbortSignal.timeout(30000),headers:{'User-Agent':'FinalArcAirportScenery/1.0'}})
  if(!response.ok)throw Error('Map request failed '+response.status+' '+name)
  const data=Buffer.from(await response.arrayBuffer())
  if(data.length>4e6)throw Error('Invalid tile size '+name)
  new deps.VectorTile(new deps.PbfReader(data))
  fs.mkdirSync(directory,{recursive:true})
  fs.writeFileSync(file,data,{flag:'wx'})
  return file
}
export function mapFields(s,files,deps){
  const n=8192,X=(s.lon+180)/360*n,Y=(1-Math.asinh(Math.tan(s.lat*rad))/Math.PI)*n/2
  const scale=40075017*Math.cos(s.lat*rad)/n
  const fields=[]
  let count=0
  for(const file of files){
    const [tx,ty]=path.basename(file,'.pbf').split('-').slice(1).map(Number)
    const [x,z]=along(s,(tx+.5-X)*scale,(Y-ty-.5)*scale)
    if(abs(x)>2800+.67*scale||z>5800+.67*scale||z< -4700-.67*scale)continue
    const tile=new deps.VectorTile(new deps.PbfReader(fs.readFileSync(file)))
    count++
    for(const name of ['landcover','water']){
      const layer=tile.layers[name]
      if(!layer)continue
      for(let i=0;i<layer.length;i++){
        const feature=layer.feature(i),kind=fieldKind(name,feature.properties)
        if(feature.type!==3||!kind)continue
        const m=layer.extent
        for(const group of deps.classifyRings(feature.loadGeometry())){
          // The rendering format is a single ring. Skip polygons with holes
          // instead of painting over islands, buildings or internal roads.
          if(group.length!==1)continue
          const raw=group[0].map(p=>[p.x,p.y])
          const ring=clip(clip(raw,0,0,m),1,0,m)
          const pts=simplify(ring.map(([u,v])=>along(s,(tx+u/m-X)*scale,(Y-ty-v/m)*scale)))
          if(pts.length<3||pts.length>80||new Set(pts.map(p=>p.join(','))).size!==pts.length)continue
          const size=area(pts)
          if(size<1500||size>1700000||!simple(pts))continue
          const xs=pts.map(v=>v[0]),zs=pts.map(v=>v[1])
          const left=Math.min(...xs),right=Math.max(...xs),front=Math.min(...zs),back=Math.max(...zs)
          if(left<85&&right> -85)continue
          const x=(left+right)/2,z=(front+back)/2
          if(abs(x)>3100||z< -5150||z>4500)continue
          const weight=Math.sqrt(Math.min(size,140000))/(800+abs(x)+.27*abs(z+1200))
          fields.push({weight,kind,poly:pts.flat()})
        }
      }
    }
  }
  if(!count)throw Error('No cached zoom-13 map tiles for '+s.id)
  const selected=fields.sort((a,b)=>b.weight-a.weight).slice(0,80)
  return selected.map(({kind,poly})=>[kind,poly])
}

async function run(){
  const fetchMissing=process.argv.includes('--fetch')
  const [pbf,boards,snapshot,...ids]=process.argv.slice(2).filter(x=>x!=='--fetch')
  if(fetchMissing&&ids.length!==1)throw Error('Use --fetch with one airport and a new snapshot-specific tile directory')
  if(!pbf||!boards||!snapshot||!/^\d{8}_\d{6}_pt$/.test(snapshot))throw Error('Usage: node map37.mjs PBF_DIRECTORY BOARD_DIRECTORY YYYYMMDD_HHMMSS_pt [AIRPORT...]')
  const deps={...await import('@mapbox/vector-tile'),...await import('pbf')}

  if(ids.some(id=>!ports.some(p=>p.id===id)))throw Error('Unrecognized airport')
  const updates=[]
  for(const {id} of ports){
    if(ids.length&&!ids.includes(id))continue
    const file=path.join(root,'public','site-'+id+'.js')
    const s=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF?export default /,'').trim().replace(/;$/,''))
    const raw=JSON.parse(fs.readFileSync(path.join(boards,id+'.json'),'utf8'))
    const files=[]
    for(const name of requiredTiles(s))files.push(await ensureTile(pbf,name,snapshot,deps,fetchMissing))
    const fields37=mapFields(s,files,deps),boards37=mapBoards(s,raw)
    if(!/^\d{4}-\d\d-\d\d$/.test(raw.asOf))throw Error('Missing board timestamp')
    Object.assign(s.osm,{fields37,boards37,source37:{openfreemap:snapshot,overpass:raw.asOf}})
    const ads=boards37.filter(b=>b[4]==='billboard')
    console.log(id,'fields',fields37.length,'farms',fields37.filter(v=>v[0]==='farm').length,'ads',ads.length,'info',boards37.length-ads.length)
    updates.push([file,'export default '+JSON.stringify(s)])
  }
  for(const [file,data] of updates)fs.writeFileSync(file,data)
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)await run()

