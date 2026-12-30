import {lightRoads47} from './streetLook47.js'
import {shadowSampler47} from './shadow47.js'
import {quarters46} from './quarters46.js'
import {blockData46,treeSites46} from './blocks46.js'
import {applyHeights46} from './heights46.js'
import {decode45} from './tiles45.js'
import {contains44,bounds44} from './twin44.js'
import {runwayClearance} from './collision41.js'
import {city38} from './scene38.js'
import {relief48} from './relief48.js'
import {paint45} from './tilePaint45.js'

export function floor45(grid,x,z){
 const {step,i,j,w,d,y,outer}=grid
 const u=Math.max(0,Math.min(w-1.00001,x/step-i))
 const v=Math.max(0,Math.min(d-1.00001,z/step-j))
 const a=Math.floor(u),b=Math.floor(v),p=a+w*b
 const l=u-a,r=v-b
 return outer?(l+r<1?y[p]*(1-l-r)+y[p+1]*l+y[p+w]*r:
     y[p+1+w]*(l+r-1)+y[p+1]*(1-r)+y[p+w]*(1-l)):
   (l<r?y[p]*(1-r)+y[p+w]*(r-l)+y[p+1+w]*l:
     y[p]*(1-l)+y[p+1]*(l-r)+y[p+1+w]*r)
}
// Street paint follows the airport lattice, which is aligned to the
// runway. The texture itself covers a smaller, north-up district. Cull
// only faces fully on one side of a texture edge. Triangles crossing an
// edge keep their original order, UVs, heights and shader clipping, even
// when none of their vertices falls inside the district.
export function compactStreet53(vertices,uv,indices){
 const remap=new Uint16Array(vertices.length/3)
 const lo=-1/1024,hi=1-lo
 let n=0
 for(let i=0;i<indices.length;i+=3){
   const a=indices[i],b=indices[i+1],c=indices[i+2]
   const u=a*2,v=b*2,w=c*2
   if(uv[u]<lo&&uv[v]<lo&&uv[w]<lo||
      uv[u]>hi&&uv[v]>hi&&uv[w]>hi||
      uv[u+1]<lo&&uv[v+1]<lo&&uv[w+1]<lo||
      uv[u+1]>hi&&uv[v+1]>hi&&uv[w+1]>hi)continue
   indices[n++]=a;indices[n++]=b;indices[n++]=c
   remap[a]=remap[b]=remap[c]=1
 }
 if(n===indices.length)return {vertices,uv,indices}
 let k=0
 for(let i=0;i<remap.length;i++)if(remap[i]){
   remap[i]=k
   vertices[k*3]=vertices[i*3]
   vertices[k*3+1]=vertices[i*3+1]
   vertices[k*3+2]=vertices[i*3+2]
   uv[k*2]=uv[i*2];uv[k*2+1]=uv[i*2+1]
   k++
 }
 for(let i=0;i<n;i++)indices[i]=remap[indices[i]]
 // Slice before transfer so the receiving thread releases unused padding.
 return {vertices:vertices.slice(0,k*3),uv:uv.slice(0,k*2),indices:indices.slice(0,n)}
}
export function streets(grid,corners){
 const {step,i,j,w,d,y,outer}=grid
 const vertices=new Float32Array(w*d*3),uv=new Float32Array(w*d*2)
 const indices=new Uint16Array(6*(w-1)*(d-1))
 const [x,z,u,v,,,s,t]=corners
 const det=(u-x)*(t-z)-(v-z)*(s-x)
 let n=0
 for(let b=0;b<d;b++)for(let a=0;a<w;a++){
   const X=(i+a)*step,Z=(j+b)*step,k=a+w*b
   vertices[3*k]=X;vertices[3*k+1]=y[k]+.09;vertices[3*k+2]=-Z
   uv[k*2]=((X-x)*(t-z)-(Z-z)*(s-x))/det
   uv[k*2+1]=((Z-z)*(u-x)-(X-x)*(v-z))/det
   if(b===d-1||a===w-1)continue
   if(outer){
     indices[n++]=k;indices[n++]=k+1;indices[n++]=k+w
     indices[n++]=k+w;indices[n++]=k+1;indices[n++]=k+1+w
   }else{
     indices[n++]=k;indices[n++]=k+1;indices[n++]=k+1+w
     indices[n++]=k;indices[n++]=k+1+w;indices[n++]=k+w
   }
 }
 return compactStreet53(vertices,uv,indices)
}
export function selectBuildings45(data,request,backdrop){
 const {clip,phone,near,existing,strip}=request
 const filtered=[]
 // Include exact source rings once. The local airport crop takes precedence.
 for(const row of data.buildings){
   const [area,h,p]=row
   const [x,z,u,v]=bounds44(p),X=(x+u)/2,Z=(z+v)/2
   if(clip&&contains44(clip,X,Z)||contains44(strip,X,Z))continue
   if(existing?.some(o=>X>=o[0]&&X<o[2]&&Z>=o[1]&&Z<o[3]))continue
   if(Math.abs(X)<200&&Z>-5800&&Z<0&&h>Math.max(0,-Z*.032-7))continue
   // Keep modest plots along the flight path. Ranking entirely by height
   // erased streets of small homes and favoured large rectangular blocks.
   const offsetX=X-request.fx,offsetZ=Z-request.fz
   const distance=Math.hypot(offsetX,offsetZ)
   const span=Math.sqrt(area)
   let priority=(span+Math.max(0,h)*1.9)/(1+distance/680)
   if(near&&request.city47){
     // The far end of a 2.4 km district can lie beyond the original
     // 1.55 km focus interval. Keep a corridor through the whole tile.
     // Once committed, never swap an obstacle out under the player.
     const dx=request.dirX??0,dz=request.dirZ??1
     const ahead=Math.max(0,offsetX*dx+offsetZ*dz)
     const lateral=Math.hypot(offsetX-ahead*dx,offsetZ-ahead*dz)
     const focus=Math.min(lateral+ahead*.018,distance)
     const rhythm=(Math.imul(Math.floor(X*11),7319)^Math.imul(Math.floor(Z*13),51881))&255
     const diversity=p.length>8?1.13:.96
     const weight=19+Math.min(32,span)*.56+Math.min(22,h)*.66+Math.max(0,h-22)*1.52
     priority=weight*diversity*(.91+rhythm/1500)/(1+focus/400)
     // Reserve some coverage on both sides for orbits and banking, including
     // recognizable tall structures beyond the current trajectory.
     if((rhythm&7)===0||h>=37)
       priority=Math.max(priority,weight*diversity*(.78+rhythm/2600)/(1+distance/6500))
   }
   filtered.push([priority,row])
 }
 const limit=phone?(near?1550:520):(near?3700:1500)
 if(filtered.length>limit)filtered.sort((a,b)=>b[0]-a[0])
 let left=phone?(near?11200:4500):(near?31500:11500)
 const kept=[]
 let i=0
 for(;i<filtered.length&&kept.length<limit;i++){
   const row=filtered[i][1]
   const count=(row[2].length+row[6].holes.reduce((sum,p)=>sum+p.length,0))/2
   if(count>left){backdrop?.push(row);continue}
   left-=count
   kept.push(row)
 }
 if(backdrop)for(;i<filtered.length;i++)backdrop.push(filtered[i][1])
 return kept
}
export function bake45(input,buffer){
 const {tx,ty,frame,grid,corners,clip,strip,runways,options}=input
 const data=decode45(buffer,frame,tx,ty)
 const updates=applyHeights46(data,input.heights46,input.key)
 const backdrop=input.relief48?[]:null
 const rows=selectBuildings45(data,input,backdrop)
 const obstacles=[]
 const site={id:input.id,focus47:input.city47&&input.near?[input.fx,input.fz,input.dirX,input.dirZ]:null,
   detailBudget45:input.near?(input.phone?5400:10800):650,detail38:{buildings:rows},altitude:(x,z)=>floor45(grid,x,z)}
 const city=city38(site,runwayClearance(runways),{add(...args){obstacles.push(args)}},()=>{})
 const shape=city?.mesh
 const geometry=shape?{
   vertices:shape.attributes.position.array,indices:shape.index.array,
   uv:shape.attributes.uv.array,normals:shape.attributes.normal.array,
   metrics:shape.attributes.metric41.array
 }:null
 if(geometry)quarters46(geometry,shape.userData.ranges42,corners,input.precise53)
 const drawn=new Map(city?.records.map(r=>[r[2],r[1]]))
 data.buildings=rows.filter(row=>drawn.has(row[2]))
 for(const row of data.buildings)row[1]=drawn.get(row[2])
 data.exclusion45=clip
 data.strip45=strip
 const exclude=(x,z)=>clip&&contains44(clip,x,z)||contains44(strip,x,z)
 const height=site.altitude
 const extra=backdrop&&relief48(input,backdrop,height,runwayClearance(runways),exclude)
 if(extra)data.buildings.push(...extra.rows)
 const crowns=treeSites46(input,input.canopy46,height,exclude)
 const basis=city?.records||[]
 // Flat infill has no pre-existing plant. A sloping profile is occupied.
 if(extra&&input.near)for(const row of extra.records)if(row[7]===row[1])row[5]=false
 const blocks=blockData46(extra?basis.concat(extra.records):basis,data.roads,height,exclude,crowns,null,input.near)
 const district48=extra?.finish(blocks.trees)
 data.crowns46=blocks.trees
 if(input.near){
   const sampler=options.night?null:shadowSampler47(data.buildings,blocks.trees,options,corners)
   blocks.roadLight=lightRoads47(blocks.roads,sampler)
 }
 let bitmap=null
 // Some embedded browsers expose OffscreenCanvas but cannot transfer a
 // 2D bitmap. Retain every visible building and its collision in that case.
 try{bitmap=paint45(data,corners,options)}catch{}
 const street=bitmap?streets(grid,corners):null
 const water=data.land.filter(row=>row[0]==='water').map(row=>[row[1],row[3]])
 return {geometry,street,bitmap,obstacles,water,blocks,updates,roads:data.roads.length,district48}
}
