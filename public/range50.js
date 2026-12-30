// High ranges beyond the airport and city grids. The same sampled heights
// drive the rolling diversion grid, relief lighting and obstacle clearance.
// This is approximate scenery for a game and is unsuitable for navigation.
import {pass54} from './peaks54.js'
import {airportLight37} from './daylight37.js'
export const ranges50='IXL INN PBH KTM ZRH SEA PNQ CPT'.split(' ')
const pitch=192,n=321,edge=160*pitch
const smooth=t=>{const v=Math.max(0,Math.min(1,t));return v*v*(3-2*v)}

export async function readRange50(id){
  if(typeof document==='undefined'||!ranges50.includes(id))return null
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4900)
  try{
    const r=await fetch(new URL('./range50-'+id+'.bin',import.meta.url),{signal:controller.signal})
    if(!r.ok)return null
    const raw=await r.arrayBuffer()
    if(raw.byteLength!==n*n*2)return null
    const samples=new Uint16Array(raw)
    if(samples.some(x=>x>9000))return null
    return samples
  }catch{return null}finally{clearTimeout(timer)}
}

export function highlands50(grid,city){
  if(!grid||grid.length!==n*n)return city
  return (x,z,base,sea)=>{
    const d=Math.max(Math.abs(x),Math.abs(z))
    if(d<edge){
      const u=x/pitch+160,v=z/pitch+160
      const i=Math.min(319,Math.floor(u)),j=Math.min(319,Math.floor(v))
      const a=u-i,b=v-j,k=i+n*j
      const h=(grid[k]*(1-a)+grid[k+1]*a)*(1-b)+(grid[k+n]*(1-a)+grid[k+n+1]*a)*b
      base+=(h+sea-base)*smooth((edge-d)/3840)
    }
    return city?city(x,z,base,sea):base
  }
}

// Coarse outer terrain starts just behind the 192 m rolling mesh. Sink it
// below overlapping triangles at close range, fade the far rim into haze.
// Keep a single static buffer per airport, including on diversions.
export function horizonMesh50(T,scene,c,coat,small){
  if(!c.geo?.range50||c.route||c.sector===1||c.carrier||!coat)return
  if(c.vis==='Fog'||c.vis==='Storm'||c.time==='Night')return
  if(c.geo.peaks54&&c.geo.practice07)return pass54(T,scene,c,coat,small)
  const step=small?576:384
  const half=Math.floor(28700/step), side=half*2+1,count=side*side
  const xyz=new Float32Array(count*3),rgb=new Float32Array(count*3)
  const indices=[]
  const {east,forward}=airportLight37(c)
  const m=c.geo, dry=c.a.id==='IXL'
  for(let i=0;i<count;i++){
    const x=((i%side)-half)*step,z=(Math.floor(i/side)-half)*step
    const d=Math.max(Math.abs(x),Math.abs(z))
    if(d<7680-step)continue
    const alt=m.altitude(x,z)
    const k=3*i
    const lip=1450*smooth((d-23600)/4100)
    xyz[k]=x;xyz[k+1]=alt-96-lip;xyz[k+2]=-z
    const shade=m.altitude(x-830*east,z-830*forward)
    const occlusion=1-.53*smooth((shade-alt-590)/590)
    const cliff=smooth((alt-180)/800)
    const wet=alt+c.a.elev*.3048<=.2
    rgb[k]=occlusion*(wet?.022:dry?.223:.101+.125*cliff)
    rgb[k+1]=occlusion*(wet?.097:dry?.153:.153+.024*cliff)
    rgb[k+2]=occlusion*(wet?.148:dry?.098:.101+.06*cliff)
    if(i%side===side-1||i>=count-side||Math.max(Math.abs(x+.5*step),Math.abs(z+.5*step))<7680)continue
    indices.push(i,i+1,i+side,i+side,i+1,i+side+1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.BufferAttribute(rgb,3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  coat(mat,c)
  const mesh=new T.Mesh(geometry,mat)
  mesh.name='Terrarium • distant ranges'
  scene.add(mesh)
  return mesh
}
