// Long-range visual mesh for the distant ridges beyond the approach.
// Coordinates are sampled in the original Leh map frame, before alignment.
// The existing highlands50 grid remains responsible for local flight physics.
const width=252, rows=286, pitch=200
export async function readPeaks54(a) {
  if(a.id!=='IXL'||!a.leh54||typeof document==='undefined')return null
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),4800)
  try{
    const r=await fetch(new URL('./peaks54-IXL.bin',import.meta.url),{signal:abort.signal})
    if(!r.ok)return null
    const b=await r.arrayBuffer()
    if(b.byteLength!==width*rows*2)return null
    const field=new Uint16Array(b)
    return field.some(x=>x<1800||x>8500)?null:field
  }catch{return null}finally{clearTimeout(timer)}
}

const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
export function pass54(T,scene,c,coat,phone){
  const m=c.geo,grid=m?.peaks54,reg=m?.survey44?.registration
  if(!grid||!reg||!m.practice07||!grid.length)return
  const base=c.a.elev*.3048, stride=phone?3:2
  const nx=Math.ceil(width/stride),nz=Math.ceil(rows/stride)
  const xyz=new Float32Array(3*nx*nz),rgb=new Float32Array(xyz.length)
  const index=[]
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const u=i*stride,v=j*stride,k=j*nx+i
    const dx=u*pitch-14600-reg.x,dz=v*pitch-14000-reg.z
    const x=dx*reg.cos-dz*reg.sin,z=dx*reg.sin+dz*reg.cos
    const d=Math.max(Math.abs(x),Math.abs(z))
    const raw=grid[u+v*width]-base
    // Blend to the local survey at the edge of the 15.36 km square. Keep
    // overlap below the rolling diversion tiles and drop the far rim.
    const fade=smooth((d-7600)/2900)
    const h=fade<1?m.altitude(x,z)*(1-fade)+raw*fade:raw
    const rim=Math.min(u,width-1-u,v,rows-1-v)*pitch
    xyz[k*3]=x
    xyz[k*3+1]=h-86+58*fade-1600*smooth(1-rim/2400)
    xyz[k*3+2]=-z
    // Local sky exposure keeps gullies darker than adjacent sunlit crests.
    const shade=Math.min(.49,Math.max(0,(grid[Math.min(width-1,u+3)+v*width]+
      grid[Math.max(0,u-3)+v*width]+grid[u+width*Math.min(rows-1,v+3)]+
      grid[u+width*Math.max(0,v-3)]-4*(raw+base))*.00062))
    const snow=smooth((raw-1590)/665)
    rgb[k*3]=(.256+.27*snow)*(1-shade)
    rgb[k*3+1]=(.195+.34*snow)*(1-shade)
    rgb[k*3+2]=(.166+.42*snow)*(1-shade*.87)
    if(i<nx-1&&j<nz-1&&d>7450)index.push(k,k+1,k+nx,k+nx,k+1,k+nx+1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.BufferAttribute(rgb,3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const mat=new T.MeshLambertMaterial({vertexColors:true})
  coat(mat,c)
  const mesh=new T.Mesh(geometry,mat)
  mesh.name='Leh · Copernicus outer ridges'
  scene.add(mesh)
  return mesh
}
