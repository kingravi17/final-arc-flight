// World data, independent of the camera. Use small cells for the decoration
// pass. All positions are in runway metres, with positive Z along the runway.
import {bounds44,contains44} from './twin44.js'
import {frame45,tile45} from './tiles45.js'
import {coverage45} from './coverage45.js'

export function cell46(x,z){return Math.floor(x/224)*100000+Math.floor(z/224)}
export function cells46(layers){
  const result=new Map()
  for(const key of Object.keys(layers)){
    if(key==='roadLight'||key==='crossSlope')continue
    const a=layers[key]
    for(let i=0;i<a.length;i+=9){
      const id=cell46(a[i],a[i+1])
      let cell=result.get(id)
      if(!cell)result.set(id,cell={x:224*Math.floor(a[i]/224)+112,z:224*Math.floor(a[i+1]/224)+112,trees:[],roads:[],plots:[]})
      cell[key].push(i)
    }
  }
  return {cells:result,arrays:layers}
}

// Move exactly the same cells and footprint rings to the render thread as
// transferable arrays. Preserve the source order and double precision of
// each wall and courtyard. Thousands of individually cloned arrays used to
// pause steering before the message handler could even start.
export function pack52(result){
  const rows=result.obstacles
  let length=rows.length*9
  for(const row of rows){
    length+=row[6].length
    if(row[8])for(const hole of row[8])length+=1+hole.length
  }
  const walls=new Float64Array(length)
  let k=0
  for(const row of rows){
    for(let j=0;j<6;j++)walls[k++]=row[j]
    walls[k++]=row[7]
    walls[k++]=row[6].length
    walls[k++]=row[8]?.length||0
    walls.set(row[6],k);k+=row[6].length
    if(row[8])for(const hole of row[8]){
      walls[k++]=hole.length;walls.set(hole,k);k+=hole.length
    }
  }
  const {cells}=cells46(result.blocks)
  const {trees,roads,plots}=result.blocks
  const table=new Int32Array(cells.size*5+(trees.length+roads.length+plots.length)/9)
  k=0
  for(const c of cells.values()){
    table[k++]=c.x;table[k++]=c.z
    for(const offsets of [c.trees,c.roads,c.plots]){
      table[k++]=offsets.length
      table.set(offsets,k);k+=offsets.length
    }
  }
  result.obstacles=null
  result.count52=rows.length
  result.pack52={walls,table}
  // Normalize signed shorts in WebGL. Each normal component retains
  // 15 bits of precision. Geometry coordinates and roof heights stay intact.
  const g=result.geometry
  if(g){
    const src=g.normals,packed=new Int16Array(src.length)
    for(let i=0;i<src.length;i++)packed[i]=Math.round(Math.min(1,Math.max(-1,src[i]))*32767)
    g.normals=packed
    if(g.vertices.length<=65535*3&&g.indices instanceof Uint32Array)
      g.indices=new Uint16Array(g.indices)
  }
  // Three.js otherwise scans all of the vertices twice on the first
  // visible frame. Match its bounding sphere to retain the same culling.
  for(const data of [result.street,result.district48])if(data?.vertices.length){
    const p=data.vertices
    let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity
    for(let j=0;j<p.length;j+=3){
      x=Math.min(x,p[j]);X=Math.max(X,p[j])
      y=Math.min(y,p[j+1]);Y=Math.max(Y,p[j+1])
      z=Math.min(z,p[j+2]);Z=Math.max(Z,p[j+2])
    }
    x=(x+X)/2;y=(y+Y)/2;z=(z+Z)/2
    let d=0
    for(let i=0;i<p.length;i+=3){
      const a=p[i]-x,b=p[i+1]-y,c=p[i+2]-z
      d=Math.max(d,a*a+b*b+c*c)
    }
    data.sphere52=Float64Array.of(x,y,z,Math.sqrt(d))
  }
}

export function* index52(result,index){
  let ceiling=-Infinity
  if(!result.pack52){
    let i=0
    for(const p of result.obstacles){
      index.add(...p)
      ceiling=Math.max(ceiling,p[4])
      if(!(++i&63))yield
    }
    return ceiling
  }
  const a=result.pack52.walls
  for(let j=0,i=0;j<a.length;){
    const p=j,n=a[p+7],count=a[p+8]
    const ring=a.subarray(p+9,p+9+n)
    j=p+9+n
    let holes
    if(count){
      holes=[]
      for(let k=0;k<count;k++){
        const m=a[j++]
        holes.push(a.subarray(j,j+m));j+=m
      }
    }
    index.add(a[p],a[p+1],a[p+2],a[p+3],a[p+4],a[p+5],ring,a[p+6],holes)
    ceiling=Math.max(ceiling,a[p+4])
    if(!(++i&63))yield
  }
  return ceiling
}
export function blocks52(result){
  if(!result.pack52)return result.blocks?cells46(result.blocks):null
  const a=result.pack52.table,cells=new Map()
  let k=0
  function offsets(){
    const start=k+1
    k=start+a[k]
    return a.subarray(start,k)
  }
  while(k<a.length){
    const x=a[k++],z=a[k++]
    cells.set(cell46(x,z),{x,z,trees:offsets(),roads:offsets(),plots:offsets()})
  }
  return {cells,arrays:result.blocks}
}

function hash(x,z){
  let n=Math.imul(Math.round(x*31),374761393)^Math.imul(Math.round(z*37),668265263)
  n=Math.imul(n^(n>>>13),1274126177)
  return ((n^(n>>>16))>>>0)/4294967296
}
function nearSegment46(x,z,a,b,u,v,r){
  const dx=u-a,dz=v-b
  const t=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)))
  const q=x-a-t*dx,s=z-b-t*dz
  return q*q+s*s<=r*r
}
function nearRing46(x,z,p,r){
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2)
    if(nearSegment46(x,z,p[j],p[j+1],p[i],p[i+1],r))return true
  return false
}
function touchesRoof46(x,z,p,holes,r){
  if(!contains44(p,x,z))return nearRing46(x,z,p,r)
  if(holes)for(const q of holes)if(contains44(q,x,z))return nearRing46(x,z,q,r)
  return true
}

// Bucket canopy samples once, in the tile worker. A crown can overlap a
// roof or curb even if its trunk lies outside. Keep trees in real courtyards
// and avoid clearing a whole diagonal road's bounding box.
function clearCrowns46(trees,buildings,roads){
  if(!trees.length)return new Float32Array(0)
  const stride=100000,size=32,count=trees.length/9
  const cells=new Map(),next=new Uint32Array(count),removed=new Uint8Array(count)
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity,reach=0,kept=count
  for(let k=0;k<count;k++){
    const i=9*k,x=Math.floor(trees[i]/size),z=Math.floor(trees[i+1]/size)
    const key=x*stride+z
    next[k]=cells.get(key)||0
    cells.set(key,k+1)
    left=Math.min(left,x);right=Math.max(right,x)
    bottom=Math.min(bottom,z);top=Math.max(top,z)
    reach=Math.max(reach,trees[i+5]*.60)
  }
  function clear(l,b,r,t,pad,ring,holes,ax,az,bx,bz){
    const expand=reach+pad
    const x0=Math.max(left,Math.floor((l-expand)/size)),x1=Math.min(right,Math.floor((r+expand)/size))
    const z0=Math.max(bottom,Math.floor((b-expand)/size)),z1=Math.min(top,Math.floor((t+expand)/size))
    for(let u=x0;u<=x1;u++)for(let v=z0;v<=z1;v++){
      for(let n=cells.get(u*stride+v);n;n=next[n-1]){
        if(removed[n-1])continue
        const i=(n-1)*9,x=trees[i],z=trees[i+1],radius=trees[i+5]*.60+pad
        if(x<l-radius||x>r+radius||z<b-radius||z>t+radius)continue
        if(ring?touchesRoof46(x,z,ring,holes,radius):nearSegment46(x,z,ax,az,bx,bz,radius)){
          removed[n-1]=1
          kept--
        }
      }
    }
  }
  for(const [,,p,,meta] of buildings){
    if(!kept)break
    const [l,b,r,t]=bounds44(p)
    clear(l,b,r,t,.45,p,meta?.holes)
  }
  for(const [width,p] of roads){
    if(!kept)break
    for(let i=2;i<p.length;i+=2){
      const a=p[i-2],b=p[i-1],u=p[i],v=p[i+1]
      clear(Math.min(a,u),Math.min(b,v),Math.max(a,u),Math.max(b,v),width*.5+.35,null,null,a,b,u,v)
    }
  }
  const result=new Float32Array(kept*9)
  let j=0
  for(let k=0;k<count;k++)if(!removed[k])for(let q=0;q<9;q++)result[j++]=trees[k*9+q]
  return result
}

// Each row holds a pivot, surface height, two unit axes and dimensions.
// No scene objects or camera state are retained in a district.
export function blockData46(buildings,roads,height,exclude,trees=[],local,furnish50=false){
  const plots=[],ways=[],cross=[]
  const frame=local?.survey44?frame45(local):null
  for(const [area,h,p,,meta,roofOccupied,roof,wallH=h,deck50] of buildings){
    if(area<48||h<3||meta?.base>0)continue
    let x=0,z=0,d=0,cos=1,sin=0,k=0
    for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
      x+=p[i];z+=p[i+1]
      const u=p[i]-p[j],v=p[i+1]-p[j+1],len=u*u+v*v
      if(len>d){d=len;cos=u;sin=v;k=j}
    }
    if(d<30)continue
    d=Math.sqrt(d);cos/=d;sin/=d
    x*=2/p.length;z*=2/p.length
    if(exclude?.(x,z))continue
    const s=hash(x,z)
    // Use the actual wall and winding to attach ledges and sun shades.
    let u=p[k]+cos*d/2,v=p[k+1]+sin*d/2
    if(contains44(p,u-sin*.4,v+cos*.4)){cos=-cos;sin=-sin}
    const y=roof??height(x,z)+h
    if(!Number.isFinite(y))continue
    plots.push(u,v,y-h+wallH,cos,sin,d,wallH,s,1)
    if(meta?.holes?.length)continue
    // A massed building may still have one free flat terrace. The worker
    // passes only the actual inset section, never the whole occupied roof.
    if(furnish50&&deck50){
      const [u,v,deck,r]=deck50
      plots.push(u,v,deck,cos,sin,r,h,s,0)
      continue
    }
    if(roofOccupied||area<(furnish50?56:115)||!contains44(p,x,z))continue
    // Keep roof furniture in the footprint, including concave floorplans.
    let radius=8
    for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
      const a=p[j],b=p[j+1],dx=p[i]-a,dz=p[i+1]-b
      const t=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)))
      radius=Math.min(radius,Math.hypot(a+dx*t-x,b+dz*t-z))
    }
    if(radius>(furnish50?2.05:2.7))plots.push(x,z,y,cos,sin,radius,h,s,0)
  }
  for(const [w,p,bridge] of roads){
    if(w<4||p.length<4)continue
    for(let i=2;i<p.length;i+=2){
      const x=p[i-2],z=p[i-1],dx=p[i]-x,dz=p[i+1]-z
      const len=Math.hypot(dx,dz)
      if(len<5)continue
      const count=Math.ceil(len/52)
      for(let j=0;j<count;j++){
        const u=x+dx*(j+.5)/count,v=z+dz*(j+.5)/count
        if(exclude?.(u,v))continue
        // The local road list includes legacy stretches beyond the airport
        // survey. In packaged districts the tile worker owns those stretches.
        if(frame&&!local.survey44.inScope(u,v)){
          const tile=tile45(frame,u,v)
          if(coverage45.has(tile.x+'-'+tile.y))continue
        }
        const a=height(x+dx*j/count,z+dz*j/count)
        const b=height(x+dx*(j+1)/count,z+dz*(j+1)/count)
        const grade=(b-a)*count/len
        if(!Number.isFinite(a+b)||Math.abs(grade)>.26)continue
        roadBed47(ways,cross,height,u,v,dx/len,dz/len,len/count,w,a,b,bridge===true,!!local)
      }
    }
  }
  return {trees:clearCrowns46(trees,buildings,roads),roads:Float32Array.from(ways),crossSlope:Float32Array.from(cross),plots:Float32Array.from(plots)}
}

function roadBed47(ways,cross,height,u,v,cs,sn,span,w,a,b,bridge,local,depth=0){
  const grade=(b-a)/span,raise=bridge?1.85:0
  const halfX=sn*w/2,halfZ=-cs*w/2
  const left=height(u-halfX,v-halfZ),right=height(u+halfX,v+halfZ)
  // Sample both edges in the local cross-street axis. This keeps
  // the kerb on the hillside as the plane passes over the road.
  const slope=Number.isFinite(left+right)?Math.max(-.21,Math.min(.21,(right-left)/w)):0
  let center=(a+b)*.5,pitch=grade
  if(raise||local){
    // Fixed airport meshes use the main-thread terrain callback.
    if(Number.isFinite(left+right))center+=Math.min(.75,Math.max(0,(left+right)*.5-center))
  }else{
    // The centre line may cross a ridge between two terrain faces.
    // Fit both sides to the same mesh as the ground, then let the
    // street and traffic share that plane. Limit embankment height.
    const halfRise=slope*w*.5
    let before=0,after=0,crest=0
    for(let k=0;k<=4;k++){
      const t=k*.25-.5,X=u+t*cs*span,Z=v+t*sn*span
      const l=k===2?left:height(X-halfX,Z-halfZ)
      const r=k===2?right:height(X+halfX,Z+halfZ)
      const mid=k===0?a:k===4?b:height(X,Z)
      const offset=Math.max(l+halfRise,r-halfRise,mid)-(center+(b-a)*t)
      if(!(offset>.035)||!Number.isFinite(offset))continue
      if(k===0)before=offset
      else if(k===4)after=offset
      else crest=Math.max(crest,offset)
    }
    // Split unusually steep crests instead of lifting an entire
    // 50 m segment above both junctions. The recursion is bounded.
    if(crest>1&&span>14&&depth<2){
      const mid=height(u,v)
      if(Number.isFinite(mid)){
        const du=cs*span*.25,dv=sn*span*.25
        roadBed47(ways,cross,height,u-du,v-dv,cs,sn,span*.5,w,a,mid,false,false,depth+1)
        roadBed47(ways,cross,height,u+du,v+dv,cs,sn,span*.5,w,mid,b,false,false,depth+1)
        return
      }
    }
    const limit=depth ? .42 : .26
    pitch=Math.max(-limit,Math.min(limit,grade+(after-before)/span))
    const tilt=(pitch-grade)*span
    center+=Math.min(4.5,Math.max(before+tilt*.5,after-tilt*.5,crest+Math.abs(tilt)*.25))
  }
  ways.push(u,v,center+raise,cs,sn,span,w,pitch,raise)
  cross.push(slope)
}

export function treeSites46(job,field,height,exclude){
  if(!field)return []
  const {origin:[x,z],north,east}=job.map46
  const {corners}=job,W=field.width,H=field.height,pixels=field.data
  const out=[]
  // The satellite-derived crown map is sampled on a stable staggered grid.
  // Neighbouring tiles use the same grid and only keep their own points.
  const [a,b,c,d,,,e,f]=corners
  // Keep the outer grid intact on promotion. Re-scaling the entire grid
  // used to move every trunk, even on an otherwise identical tile. Fill
  // gaps with a deterministic subset of the half-pitch grid close up.
  const spacing=job.phone?16:12,step=job.near?1:2
  const cols=2*Math.ceil(Math.hypot(c-a,d-b)/spacing)
  const rows=2*Math.ceil(Math.hypot(e-a,f-b)/spacing)
  for(let j=0;j<rows;j+=step)for(let i=0;i<cols;i+=step){
    const extra=(i|j)&1
    if(extra&&hash(i+c+51,j+d-17)>(job.phone?.52:.417))continue
    const rand=hash(i+a,j+b),s=(i+.12+.76*rand)/cols,t=(j+.12+.76*hash(j+d,i+c))/rows
    let X=a+(c-a)*s+(e-a)*t,Z=b+(d-b)*s+(f-b)*t
    let ix=Math.floor((.5+((X-x)*east[0]+(Z-z)*east[1])*2.5)*W)
    let iy=Math.floor((.5-((X-x)*north[0]+(Z-z)*north[1])*2.5)*H)
    if(ix<0||iy<0||ix>=W||iy>=H)continue
    let h=Math.min(37,pixels[(ix+iy*W)*4]/6)
    // A small crown beside a lane can fall between the coarse samples.
    // Retry the opposite half of that same cell only when the first
    // measurement is empty. Keep one slot and the original permanent roots.
    if(extra&&job.city47&&h<2.55){
      const du=(2*i+1)/cols-s,dv=(2*j+1)/rows-t
      X=a+(c-a)*du+(e-a)*dv;Z=b+(d-b)*du+(f-b)*dv
      ix=Math.floor((.5+((X-x)*east[0]+(Z-z)*east[1])*2.5)*W)
      iy=Math.floor((.5-((X-x)*north[0]+(Z-z)*north[1])*2.5)*H)
      if(ix<0||iy<0||ix>=W||iy>=H)continue
      h=Math.min(37,pixels[(ix+iy*W)*4]/6)
    }
    if(h<(job.near?2.55:3.3)||exclude?.(X,Z))continue
    const angle=rand*6.283185,y=height(X,Z)
    if(!Number.isFinite(y))continue
    // 0 = permanent mapped grid, 1 = local approach, 2 = nearby infill.
    out.push(X,Z,y,Math.cos(angle),Math.sin(angle),h*(.47+.44*rand),h,rand,extra||h<3.3?2:0)
  }
  return out
}
