import * as T from './three.js'

// Split the city index into spatial draw ranges in the worker. Each range
// reuses the vertex buffers. The renderer culls it independently against the
// eye and shadow frusta. Physics retains the full, uninterrupted footprint set.
export function quarters46(geometry,ranges,corners,precise53=false){
  // Dense native city tiles have both a depth and a colour pass. A
  // tighter section also lets the independent sun camera reject the
  // offscreen blocks that cannot possibly reach the 182 m shadow map.
  const n=precise53&&ranges.length>8*2400?5:precise53&&ranges.length>8*920?4:
    ranges.length>8*920?3:ranges.length>8*155?2:1
  partition46(geometry,ranges,corners,n)
}
function partition46(geometry,ranges,corners,n,offsets){
  const index=geometry.indices, list=[]
  const x0=Math.min(corners[0],corners[2],corners[4],corners[6])
  const z0=Math.min(corners[1],corners[3],corners[5],corners[7])
  const sx=n/(Math.max(corners[0],corners[2],corners[4],corners[6])-x0)
  const sz=n/(Math.max(corners[1],corners[3],corners[5],corners[7])-z0)
  const bin=v=>Math.max(0,Math.min(n-1,Math.floor(v)))
  const groups=Array.from({length:n*n},()=>[])
  for(let i=0;i<ranges.length;i+=8){
    const x=(ranges[i]+ranges[i+1])*.5,z=-(ranges[i+2]+ranges[i+3])*.5
    groups[bin((x-x0)*sx)+n*bin((z-z0)*sz)].push(i)
  }
  const sorted=new index.constructor(index.length)
  let cursor=0
  for(const group of groups){
    if(!group.length)continue
    const start=cursor
    let x0=Infinity,z0=Infinity,h0=Infinity,x1=-Infinity,z1=-Infinity,h1=-Infinity
    for(const i of group){
      x0=Math.min(x0,ranges[i]);x1=Math.max(x1,ranges[i+1])
      z0=Math.min(z0,ranges[i+2]);z1=Math.max(z1,ranges[i+3])
      h0=Math.min(h0,ranges[i+4]);h1=Math.max(h1,ranges[i+5])
      const j=ranges[i+6],count=ranges[i+7]
      if(offsets)offsets[i/8]=cursor
      sorted.set(index.subarray(j,j+count),cursor)
      cursor+=count
    }
    list.push(start,cursor-start,(x1+x0)*.5,(h1+h0)*.5,(z1+z0)*.5,Math.hypot(x1-x0,h1-h0,z1-z0)*.5+3)
  }
  if(cursor!==index.length)throw Error('Incomplete building ranges')
  geometry.indices=sorted
  geometry.sections=new Float32Array(list)
}

// Permanent survey meshes use the runway's local WebGL coordinates. Keep
// the original record order for shadowIndices42, including its slot priority.
// Reorder only the index array and remap each footprint's element offset.
export function airportSections52(mesh,material){
  const ranges=mesh.userData.ranges42
  const one=()=>[new T.Mesh(mesh,material)]
  if(!ranges||ranges.length<8000||ranges.length%8||!mesh.index)return one()
  const count=ranges.length/8
  const n=count>=10000?8:count>=3600?6:4
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity,total=0
  for(let i=0;i<ranges.length;i+=8){
    x0=Math.min(x0,ranges[i]);x1=Math.max(x1,ranges[i+1])
    z0=Math.min(z0,-ranges[i+3]);z1=Math.max(z1,-ranges[i+2])
    const from=ranges[i+6],size=ranges[i+7]
    if(from<0||size<0||size%3||from+size>mesh.index.count)return one()
    total+=size
  }
  if(total!==mesh.index.count||!(x1>x0&&z1>z0))return one()
  const packed={indices:mesh.index.array},offsets=new Uint32Array(count)
  partition46(packed,ranges,[x0,z0,x1,z0,x1,z1,x0,z1],n,offsets)
  const parts=[],v=packed.sections
  if(v.length<=6)return one()
  mesh.index.array=packed.indices
  mesh.index.needsUpdate=true
  for(let j=0;j<count;j++)ranges[8*j+6]=offsets[j]
  // The slim Three build exposes Sphere through the geometry API.
  const template=new T.BoxGeometry()
  template.computeBoundingSphere()
  const sphere=template.boundingSphere
  template.dispose()
  for(let i=0;i<v.length;i+=6){
    const g=i===0?mesh:new T.BufferGeometry()
    if(i){
      g.setIndex(mesh.index)
      for(const [key,attr] of Object.entries(mesh.attributes))g.setAttribute(key,attr)
    }
    g.setDrawRange(v[i],v[i+1])
    g.boundingSphere=sphere.clone()
    g.boundingSphere.center.set(v[i+2],v[i+3],v[i+4])
    g.boundingSphere.radius=v[i+5]
    parts.push(new T.Mesh(g,material))
  }
  return parts
}
