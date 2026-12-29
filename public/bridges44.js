import * as T from './three.js'
import {bounds44,contains44} from './twin44.js'

// Metered jet bridges are placed on the mapped polylines. Truss spacing,
// telescoping sections, cladding and elevations are architectural estimates.
export function bridges44(m,scene,structures,skyMap,night){
  const metal=[],glazing=[],trim=[]
  function put(list,x,y,z,angle,w,h,d){list.push([x,y,z,angle,w,h,d])}
  for(const [p,w] of m.survey44.bridges){
    const width=Math.min(5,Math.max(2.6,w||3.1))
    for(let i=2;i<p.length;i+=2){
      const x=p[i-2],z=p[i-1],a=p[i],b=p[i+1]
      const dx=a-x,dz=b-z,len=Math.hypot(dx,dz)
      if(len<.25||len>150)continue
      const u=(x+a)*.5,v=(z+b)*.5,y=m.altitude(u,v),ang=Math.atan2(dz,dx)
      const part=(arr,t,up,W,H,D)=>put(arr,x+dx*t,y+up,z+dz*t,ang,W,H,D)
      part(glazing,.5,6.1,len,2.68,width)
      part(metal,.5,7.5,len+.14,.28,width+.21)
      part(metal,.5,4.64,len+.14,.32,width+.08)
      const n=Math.ceil(len/2.8)
      for(let k=0;k<n;k++)part(trim,k/n,6.09,.13,2.72,width+.06)
      part(trim,1,6.09,.28,2.72,width+.16)
      part(trim,1,2.3,1.28,4.65,1.46)
      structures.add(u,v,len,width+.21,y+7.64,ang,null,y+4.48)
      structures.add(a,b,1.28,1.46,y+4.65,ang,null,y)
    }
  }
  // The long pier at HYD runs east/west. Fit repeating folded sections
  // and north-facing rooflights inside its actual OSM outline.
  const terminal=m.id==='HYD'&&m.osm.buildings.find(row=>row[3]?.id==='r13609059')
  if(terminal){
    const [,h,p]=terminal
    const [l,b,r,t]=bounds44(p)
    const y=m.altitude((l+r)/2,(t+b)/2)+h
    for(let z=b+4;z<t-9;z+=9){
      const edges=[]
      for(let j=0,k=p.length-2;j<p.length;k=j,j+=2){
        if((p[j+1]>z)!==(p[k+1]>z))edges.push(p[j]+(z-p[j+1])*(p[k]-p[j])/(p[k+1]-p[j+1]))
      }
      edges.sort((a,b)=>a-b)
      for(let i=1;i<edges.length;i+=2){
        const a=edges[i-1]+2,d=edges[i]-2
        if(d-a<9||![a,d].every(x=>contains44(p,x,z-4)&&contains44(p,x,z+4)))continue
        const x=(a+d)/2
        put(metal,x,y+.39,z,0,d-a,.72,8.85)
        put(trim,x,y+.79,z,0,d-a,.18,.27)
        put(glazing,a+1.2,y+.85,z,0,2.25,.47,8.62)
        if(d-a>55)put(glazing,x-6,y+.85,z,0,3.3,.47,8.62)
        structures.add(x,z,d-a,8.85,y+1.09,0,null,y-.1)
      }
    }
  }
  const transform=new T.Object3D()
  function batch(list,name,props){
    if(!list.length)return
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(props),list.length)
    mesh.name=name
    list.forEach(([x,y,z,a,w,h,d],i)=>{
      transform.position.set(x,y,-z)
      transform.rotation.y=a
      transform.scale.set(w,h,d)
      transform.updateMatrix()
      mesh.setMatrixAt(i,transform.matrix)
    })
    mesh.castShadow=true
    mesh.receiveShadow=true
    scene.add(mesh)
  }
  batch(metal,'Pier cladding',{color:0xd2d5d0,roughness:.43,metalness:.24})
  batch(trim,'Pier framing',{color:0x6d777c,roughness:.4,metalness:.53})
  batch(glazing,'Gate glazing',{color:0x446878,roughness:.16,metalness:.34,
    envMapIntensity:1.2,emissive:night?0x9a724c:0x071117})
}

// Choose a straight mapped taxiway aligned with the runway. Never lay a
// fictional service loop over the apron or drive traffic through terminals.
export function taxi44(m){
  let best=null
  for(const p of m.osm.taxi){
    for(let j=0;j<p.length-2;j+=2){
      const x=p[j],z=p[j+1]
      if(Math.abs(x)<70||Math.abs(x)>900)continue
      for(let k=j+2;k<p.length;k+=2){
        const dx=p[k]-x,dz=p[k+1]-z,len=Math.hypot(dx,dz)
        if(Math.abs(dx)>8)break
        if(len<92||best?.len>=len)continue
        const dir=dz>0?-1:1
        best={x:dir>0?x:p[k],z:dir>0?z:p[k+1],dx:dx*dir,dz:dz*dir,len}
      }
    }
  }
  if(!best)return null
  const {x,z,dx,dz,len}=best
  return seconds=>{
    const f=Math.max(.03,Math.min(.97,(seconds-24)/150))
    const X=x+f*dx,Z=z+f*dz
    return {x:X,z:Z,y:m.altitude(X,Z),angle:Math.atan2(dx,dz),pitch:0,gear:1,phase:'Taxi'}
  }
}

