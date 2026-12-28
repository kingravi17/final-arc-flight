import * as T from './three.js'
import {cityHeight} from './collision41.js'
import {plot41} from './facades41.js'

// Construct a single indexed building mesh from surveyed rings. UVs carry
// actual local height and a stable material variant. The signed metre grid
// costs six bytes per vertex and is independent of site elevation.
export function city38(m,safe,structures,occupied){
 if(!m.detail38)return null
 const records=[],vertices=[],normals=[],uv=[],indices=[],metrics=[],ranges=[]
 const fixed=n=>Math.max(-32767,Math.min(32767,Math.round(16*n)))
 const metric=(a,b,d)=>metrics.push(fixed(a),fixed(b),fixed(d))
 let budget=4000,hips=0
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
   const y=m.altitude(x,z)
   const high=cityHeight(area,h,kind,x,z,y)
   if(high<2)continue
   const roof=y+high,low=y-Math.min(10,3+(hiZ-loZ+hiX-loX)*.05)
   const faces=new T.ShapeGeometry(new T.Shape(ring))
   const pos=faces.attributes.position
   if(!faces.index?.count){faces.dispose();continue}
   const startIndex=indices.length
   const {style,cs,sn,plant}=plot41(m.id||'SFO',x,z,area,high,ring,budget)
   let sign=0
   for(let i=0;i<n;i++){const a=ring[i],b=ring[(i+1)%n];sign+=a.x*b.y-b.x*a.y}
   // Up to 400 compact houses get four sloping planes. Only fan out when
   // the centre clears every side. The apex retains the original height.
   const pitched=style>=4&&n===4&&faces.index.count===6&&hips<400&&Math.abs(x)<1500&&
     ring.every((a,i)=>{
       const b=ring[(i+1)%n],dx=b.x-a.x,dz=b.y-a.y
       return ((z-a.y)*dx-(x-a.x)*dz)*Math.sign(sign)>1.6*Math.hypot(dx,dz)
     })
   const rise=pitched?Math.min(high*.22,1.65,Math.sqrt(area)*.11):0
   const eave=roof-rise,wall=high-rise,deck=plant?roof-.62:roof
   if(pitched)hips++
   else{
     const root=vertices.length/3
     for(let i=0;i<pos.count;i++){
       const u=pos.getX(i)-x,v=pos.getY(i)-z
       vertices.push(pos.getX(i),deck,-pos.getY(i));normals.push(0,1,0);uv.push(high,style)
       metric(u*cs+v*sn,v*cs-u*sn,plant)
     }
     for(const k of faces.index.array)indices.push(root+k)
   }
   faces.dispose()
   for(let i=0;i<n;i++){
     const a=ring[i],b=ring[(i+1)%n],dx=b.x-a.x,dz=b.y-a.y
     const width=Math.hypot(dx,dz),r=(sign>0?1:-1)/width,j=vertices.length/3
     vertices.push(a.x,low,-a.y,b.x,low,-b.y,b.x,eave,-b.y,a.x,eave,-a.y)
     for(let k=0;k<4;k++){normals.push(dz*r,0,dx*r);uv.push(wall,style)}
     // Increase U along cross(up, outwardNormal) regardless of survey
     // winding, so recessed glass moves consistently as the camera passes.
     const left=sign>0?0:width,right=width-left
     metric(left,low-y,width);metric(right,low-y,width);metric(right,wall,width);metric(left,wall,width)
     if(sign>0)indices.push(j,j+1,j+2,j,j+2,j+3)
     else indices.push(j,j+2,j+1,j,j+3,j+2)
     if(pitched){
       const run=((z-a.y)*dx-(x-a.x)*dz)*r,len=Math.hypot(run,rise)
       vertices.push(a.x,eave,-a.y,b.x,eave,-b.y,x,roof,-z)
       for(let k=0;k<3;k++){normals.push(dz*r*rise/len,run/len,dx*r*rise/len);uv.push(high,style)}
       metric(-width/2,0,0);metric(width/2,0,0);metric(0,len,0)
       if(sign>0)indices.push(j+4,j+5,j+6)
       else indices.push(j+4,j+6,j+5)
     }
     if(plant){
       // Inner face of the parapet, facing back into the lowered deck.
       const p=j+4
       vertices.push(a.x,deck,-a.y,b.x,deck,-b.y,b.x,roof,-b.y,a.x,roof,-a.y)
       for(let k=0;k<4;k++){normals.push(-dz*r,0,-dx*r);uv.push(high,5.1);metric(0,0,0)}
       if(sign>0)indices.push(p,p+2,p+1,p,p+3,p+2)
       else indices.push(p,p+1,p+2,p,p+2,p+3)
     }
   }
   if(plant){
     budget-=10+n*2
     const u=plant===2?3:1.45,v=plant===2?1.35:.8
     const solar=style%1>.62
     const profile=[[-u,-v],[u,-v],[u,v],[-u,v]]
     function corner(i,top,nx,ny,nz){
       const [a,b]=profile[i]
       const rise=top?(solar?.33+.16*b/v:.62):0
       vertices.push(x+cs*a-sn*b,deck+rise,-z-sn*a-cs*b)
       normals.push(nx,ny,nz);uv.push(high,solar?6.2:5.2)
       metric(a,ny?b:rise,plant)
     }
     const base=vertices.length/3
     for(let i=0;i<4;i++)corner(i,true,0,1,0)
     indices.push(base,base+1,base+2,base,base+2,base+3)
     for(let i=0;i<4;i++){
       const j=(i+1)%4,p=vertices.length/3
       const nx=[sn,cs,-sn,-cs][i],nz=[cs,-sn,-cs,sn][i]
       corner(i,false,nx,0,nz);corner(j,false,nx,0,nz)
       corner(j,true,nx,0,nz);corner(i,true,nx,0,nz)
       indices.push(p,p+1,p+2,p,p+2,p+3)
     }
   }
   const u=(loX+hiX)/2,v=(loZ+hiZ)/2
   structures.add(u,v,hiX-loX+1,hiZ-loZ+1,roof,0,points,low)
   occupied(u,v,hiX-loX+1,hiZ-loZ+1,0,true)
   // Local WebGL coordinates. Offset and count refer to index elements,
   // including walls, roofs and any equipment inside this same footprint.
   ranges.push(loX,hiX,-hiZ,-loZ,low,roof,startIndex,indices.length-startIndex)
   records.push([area,high,points,true])
   cover.add(key(x,z))
 }
 if(!records.length)return null
 const mesh=new T.BufferGeometry()
 mesh.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 mesh.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 mesh.setAttribute('metric41',new T.BufferAttribute(new Int16Array(metrics),3))
 mesh.userData.hippedRoofs=hips
 mesh.userData.detailTriangles=4000-budget+2*hips
 mesh.userData.ranges42=new Float32Array(ranges)
 mesh.setIndex(indices)
 return {mesh,records,covered:(x,z)=>cover.has(key(x,z))}
}
