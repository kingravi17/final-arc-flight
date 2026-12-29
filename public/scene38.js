import * as T from './three.js'
import {cityHeight} from './collision41.js'
import {plot41} from './facades41.js'
import {frontage47,massing47} from './massing47.js'

// Reserve the upper bound for the whole batch once. Writable typed buffers
// avoid both growing JS number arrays and a second full copy on GPU upload.
function stream(Type,capacity){
 const data=new Type(capacity)
 return {
   length:0,
   push(...values){
     let k=this.length
     for(let i=0;i<values.length;i++)data[k++]=values[i]
     this.length=k
   },
   finish(){
     if(this.length>data.length)throw new RangeError('City mesh allocation exceeded')
     // Release the spare capacity when most footprints were filtered out.
     return this.length<data.length*.65?data.slice(0,this.length):data.subarray(0,this.length)
   }
 }
}
function reserve(buildings,allowance){
 let sides=0,rows=0,holes=0,tagged=0
 for(const row of buildings){
   if(row[4]||row[0]<12||row[2].length<6)continue
   rows++
   if(row[6]?.use)tagged++
   sides+=row[2].length>>1
   for(const hole of row[6]?.holes||[]){sides+=hole.length>>1;holes++}
 }
 // Each side has four wall vertices and one roof point. A simple roof
 // needs n-2 triangles, plus two for each hole. Hips replace flat quads
 // (+8 vertices, +2 triangles). Equipment adds two vertices per triangle.
 // Split ridges use separate normals for both sides, at most three
 // extra vertices for each triangle debited from the detail allowance.
 const hips=Math.min(400,rows),detail=Math.min(allowance,10*rows+(tagged?8:2)*sides)
 const size=5*sides+8*hips+(tagged?3:2)*detail
 const elements=9*sides+6*(holes-rows)+6*hips+3*detail
 return {
   vertices:stream(Float32Array,size*3),normals:stream(Float32Array,size*3),
   uv:stream(Float32Array,size*2),metrics:stream(Int16Array,size*3),
   indices:stream(size<65535?Uint16Array:Uint32Array,elements),
   ranges:stream(Float32Array,rows*8),tagged
 }
}

// Preserve Three's clockwise vertex order and the same ear-cut diagonal.
// Concave, collinear and courtyard roofs still go through ShapeGeometry.
const triangle=[1,0,2],quad=[1,0,3,3,2,1]
function simpleRoof(ring,sign){
 if(ring.length===3&&sign)return triangle
 if(ring.length!==4||!sign)return null
 for(let i=0;i<4;i++){
   const a=ring[i],b=ring[(i+1)%4],c=ring[(i+2)%4]
   if(((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x))*sign<=0)return null
 }
 return quad
}

// Construct a single indexed building mesh from surveyed rings. UVs carry
// actual local height and a stable material variant. The signed metre grid
// costs six bytes per vertex and is independent of site elevation.
export function city38(m,safe,structures,occupied){
 if(!m.detail38)return null
 const allowance=Math.max(0,Math.min(10800,Math.floor(m.detailBudget45??4000)))
 const records=[],{vertices,normals,uv,indices,metrics,ranges,tagged}=reserve(m.detail38.buildings,allowance)
 const fixed=n=>Math.max(-32767,Math.min(32767,Math.round(16*n)))
 const metric=(a,b,d)=>metrics.push(fixed(a),fixed(b),fixed(d))
 const streams={vertices,normals,uv,indices,metric},forms={}
 // Reallocate the existing per-tile equipment allowance. No extra draw,
 // attribute, texture, or index budget for architectural silhouettes.
 let massBudget=tagged?Math.floor(allowance*.83):0
 const share=Math.min(.98,1.85*massBudget/(14*Math.max(1,tagged)))
 let budget=allowance,hips=0
 const cover=new Set()
 const key=(x,z)=>Math.floor(x/250)+1000*Math.floor(z/250)
 const order=frontage47(m.detail38.buildings,m.focus47)
 let rank=0
 for(const [area,h,points,kind,already,,meta] of order?.rows||m.detail38.buildings){
   rank++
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
   // The airport approach retains its existing clearances. Allow tall
   // downtown towers and elevated podiums beyond that corridor.
   const metro=meta?.stream45&&(Math.abs(x)>500||z< -5800||z>6000)
   const high=metro&&h>180?Math.min(900,h):cityHeight(area,h,kind,x,z,y)
   if(high<2)continue
   const base=metro&&meta.base>.2&&meta.base<high-1?meta.base:0
   const roof=y+high,low=base?y+base:y-Math.min(10,3+(hiZ-loZ+hiX-loX)*.05)
   let sign=0
   for(let i=0;i<n;i++){const a=ring[i],b=ring[(i+1)%n];sign+=a.x*b.y-b.x*a.y}
   const holes=(meta?.holes||[]).map(p=>{
     const q=[]
     for(let i=0;i<p.length;i+=2)q.push(new T.Vector2(p[i],p[i+1]))
     if(q.length&&q[0].equals(q.at(-1)))q.pop()
     return q
   }).filter(q=>q.length>=3)
   let roofIndex=holes.length?null:simpleRoof(ring,sign),faces,pos
   if(!roofIndex){
     const shape=new T.Shape(ring)
     for(const q of holes)shape.holes.push(new T.Shape(q))
     faces=new T.ShapeGeometry(shape)
     pos=faces.attributes.position
     if(!faces.index?.count){faces.dispose();continue}
     roofIndex=faces.index.array
   }
   const startIndex=indices.length
   const plot=plot41(m.id||'SFO',x,z,area,high,ring,budget-massBudget,metro)
   const {cs,sn}=plot
   const type=({industrial:2,warehouse:2,hangar:2,commercial:1,office:1,hotel:1,greenhouse:1,school:3})[meta?.use]
   const style=type===undefined?plot.style:type+plot.style%1
   const chance=!order ? share : rank<=order.focus ? .98 : rank<=order.near ? Math.max(share,.66) : share
   const form=meta?.use&&!base&&!holes.length&&allowance?
     massing47(streams,ring,sign,x,z,y,low,area,high,style,plot,m.id,massBudget,chance):null
   if(form){
     forms[form.kind]=(forms[form.kind]||0)+1
     massBudget-=form.cost
     budget-=form.cost
   }
   const plant=holes.length||form?0:plot.plant
   // Up to 400 compact houses get four sloping planes. Only fan out when
   // the centre clears every side. The apex retains the original height.
   const pitched=!form&&!holes.length&&style>=4&&n===4&&roofIndex.length===6&&hips<400&&(metro||Math.abs(x)<1500)&&
     ring.every((a,i)=>{
       const b=ring[(i+1)%n],dx=b.x-a.x,dz=b.y-a.y
       return ((z-a.y)*dx-(x-a.x)*dz)*Math.sign(sign)>1.6*Math.hypot(dx,dz)
     })
   const rise=pitched?Math.min(high*.22,1.65,Math.sqrt(area)*.11):0
   const eave=roof-rise,wall=high-rise,deck=plant?roof-.62:roof
   if(pitched)hips++
   else if(!form){
     const root=vertices.length/3
     const count=pos?pos.count:n
     for(let i=0;i<count;i++){
       const point=ring[sign>0?n-1-i:i]
       const X=pos?pos.getX(i):Math.fround(point.x),Z=pos?pos.getY(i):Math.fround(point.y)
       const u=X-x,v=Z-z
       vertices.push(X,deck,-Z);normals.push(0,1,0);uv.push(high,style)
       metric(u*cs+v*sn,v*cs-u*sn,plant)
     }
     for(const k of roofIndex)indices.push(root+k)
   }
   faces?.dispose()
   for(let i=0;!form&&i<n;i++){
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
   // Courtyard walls face into the opening. Roof indices already exclude the hole.
   for(const q of holes){
     let winding=0
     for(let i=0;i<q.length;i++){const a=q[i],b=q[(i+1)%q.length];winding+=a.x*b.y-a.y*b.x}
     if(winding>0)q.reverse()
     for(let i=0;i<q.length;i++){
       const a=q[i],b=q[(i+1)%q.length],dx=b.x-a.x,dz=b.y-a.y
       const w=Math.hypot(dx,dz),j=vertices.length/3
       if(w<.001)continue
       vertices.push(a.x,low,-a.y,b.x,low,-b.y,b.x,roof,-b.y,a.x,roof,-a.y)
       for(let k=0;k<4;k++){normals.push(dz/w,0,dx/w);uv.push(high,style)}
       metric(0,low-y,w);metric(w,low-y,w);metric(w,high,w);metric(0,high,w)
       indices.push(j,j+1,j+2,j,j+2,j+3)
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
   structures.add(u,v,hiX-loX+1,hiZ-loZ+1,roof,0,points,low,meta?.holes)
   occupied(u,v,hiX-loX+1,hiZ-loZ+1,0,true)
   // Local WebGL coordinates. Offset and count refer to index elements,
   // including walls, roofs and any equipment inside this same footprint.
   ranges.push(loX,hiX,-hiZ,-loZ,low,roof,startIndex,indices.length-startIndex)
   // Detail instances may add plant only to an empty, horizontal deck.
   // Retain the exact elevation sampled above, even on a sloping site.
   // Attached balconies and facade fins must end below an inset storey.
   records.push([area,high,points,true,meta,!!(plant||pitched||form),roof,form?.wall??high,form?.deck50])
   cover.add(key(x,z))
 }
 if(!records.length)return null
 const mesh=new T.BufferGeometry()
 mesh.setAttribute('position',new T.BufferAttribute(vertices.finish(),3))
 mesh.setAttribute('normal',new T.BufferAttribute(normals.finish(),3))
 mesh.setAttribute('uv',new T.BufferAttribute(uv.finish(),2))
 mesh.setAttribute('metric41',new T.BufferAttribute(metrics.finish(),3))
 mesh.userData.hippedRoofs=hips
 mesh.userData.massing47=forms
 mesh.userData.detailTriangles=allowance-budget+2*hips
 mesh.userData.ranges42=ranges.finish()
 mesh.setIndex(new T.BufferAttribute(indices.finish(),1))
 return {mesh,records,covered:(x,z)=>cover.has(key(x,z))}
}
