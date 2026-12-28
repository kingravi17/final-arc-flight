import * as T from './three.js'
import {actualHeight38} from './survey38.js'

// Construct a single indexed building mesh from surveyed rings. UVs carry
// absolute roof elevation and a stable material variant for the facade shader.
export function city38(m,safe,structures,occupied){
 if(!m.detail38)return null
 const records=[],vertices=[],normals=[],uv=[],indices=[]
 const cover=new Set()
 const key=(x,z)=>Math.floor(x/250)+1000*Math.floor(z/250)
 for(const [area,h,points,kind,already] of m.detail38.buildings){
   if(already||area<12||points.length<6)continue
   const ring=[]
   let x=0,z=0,loX=Infinity,hiX=-Infinity,loZ=Infinity,hiZ=-Infinity
   for(let i=0;i<points.length;i+=2){
     const X=points[i],Z=points[i+1]
     if(i>0&&X===points[i-2]&&Z===points[i-1])continue
     if(i&&X===points[0]&&Z===points[1])break
     ring.push(new T.Vector2(X,Z));x+=X;z+=Z
     loX=Math.min(loX,X);loZ=Math.min(loZ,Z);hiX=Math.max(hiX,X);hiZ=Math.max(hiZ,Z)
   }
   const n=ring.length
   if(n<3)continue
   x/=n;z/=n
   if(!safe(x,z,60)||!ring.every(v=>safe(v.x,v.y,31)))continue
   const y=m.altitude(x,z),cap=Math.abs(x)<180&&z<0?Math.max(0,-z*.036-y-6):180
   const high=Math.min(actualHeight38(area,h,kind),cap)
   if(high<2)continue
   const roof=y+high,low=y-Math.min(10,3+(hiZ-loZ+hiX-loX)*.05)
   const style=Math.abs(Math.sin(x*.17+z*.419))
   const faces=new T.ShapeGeometry(new T.Shape(ring))
   const pos=faces.attributes.position
   if(!faces.index?.count){faces.dispose();continue}
   const root=vertices.length/3
   for(let i=0;i<pos.count;i++){
     vertices.push(pos.getX(i),roof,-pos.getY(i));normals.push(0,1,0);uv.push(roof,style)
   }
   for(const k of faces.index.array)indices.push(root+k)
   faces.dispose()
   let sign=0
   for(let i=0;i<n;i++){const a=ring[i],b=ring[(i+1)%n];sign+=a.x*b.y-b.x*a.y}
   for(let i=0;i<n;i++){
     const a=ring[i],b=ring[(i+1)%n],dx=b.x-a.x,dz=b.y-a.y
     const r=(sign>0?1:-1)/Math.hypot(dx,dz),j=vertices.length/3
     vertices.push(a.x,low,-a.y,b.x,low,-b.y,b.x,roof,-b.y,a.x,roof,-a.y)
     for(let k=0;k<4;k++){normals.push(dz*r,0,dx*r);uv.push(roof,style)}
     if(sign>0)indices.push(j,j+1,j+2,j,j+2,j+3)
     else indices.push(j,j+2,j+1,j,j+3,j+2)
   }
   const u=(loX+hiX)/2,v=(loZ+hiZ)/2
   structures.add(u,v,hiX-loX+1,hiZ-loZ+1,roof,0,points)
   occupied(u,v,hiX-loX+1,hiZ-loZ+1,0,true)
   records.push([area,high,points,true])
   cover.add(key(x,z))
 }
 if(!records.length)return null
 const mesh=new T.BufferGeometry()
 mesh.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 mesh.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 mesh.setIndex(indices)
 return {mesh,records,covered:(x,z)=>cover.has(key(x,z))}
}
