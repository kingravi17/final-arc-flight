// The worker rasterises the union of projected walls and roofs once.
// Both the road shader's samples and the ground bitmap use the same bytes.
// No draw calls, GPU shadow textures or per-frame readbacks are required.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const safeSlope=v=>Number.isFinite(v)?clamp(v,-7,7):0
const empty=()=>0
const cache=new WeakMap()

function tileFrame(corners,options){
  if(!corners||corners.length<8)return null
  const [x,z,u,v,,,s,t]=corners
  const n=clamp(Math.round(Number(options.size)||(options.phone?512:1024)),128,2048)
  const det=(u-x)*(t-z)-(v-z)*(s-x)
  if(!Number.isFinite(det)||Math.abs(det)<1)return null
  const a=(t-z)*n/det,b=-(v-z)*n/det
  const c=(x-s)*n/det,d=(u-x)*n/det
  const dx=safeSlope(options.shadowX),dz=safeSlope(options.shadowZ)
  return {x,z,n,a,b,c,d,sx:dx*a+dz*c,sy:dx*b+dz*d,ppm:n/Math.sqrt(Math.abs(det))}
}

// A roof projection alone leaves a sunlit gap beside tall facades. Trace
// each silhouette using the roof on the far side and the wall foot on the
// near side. Nonzero scanlines handle concave blocks and interior courts.
function raster(frame,buildings,trees,night){
  const {x,z,n,a,b,c,d,sx,sy,ppm}=frame
  const shadow=new Uint8Array(n*n)
  const rows=new Int32Array(n)
  let next=new Int32Array(4096),xs=new Float32Array(4096),turn=new Int8Array(4096)
  let count=0,first=n,last=0
  const cast=night?0:208
  function grow(){
    if(xs.length>=131072)return false
    const size=xs.length*2
    const u=new Float32Array(size),v=new Int32Array(size),w=new Int8Array(size)
    u.set(xs);v.set(next);w.set(turn)
    xs=u;next=v;turn=w
    return true
  }
  function edge(x0,y0,x1,y1,sign){
    if(y1===y0)return
    if(y1<y0){
      let t=y1;y1=y0;y0=t;t=x1;x1=x0;x0=t
      sign=-sign
    }
    const from=Math.max(0,Math.ceil(y0-.5)),to=Math.min(n,Math.ceil(y1-.5))
    if(to<=from)return
    first=Math.min(from,first);last=Math.max(to,last)
    const slope=(x1-x0)/(y1-y0)
    let q=x0+(from+.5-y0)*slope
    for(let j=from;j<to;j++,q+=slope){
      if(count+1===xs.length&&!grow())return
      const k=++count
      let prev=0,p=rows[j]
      while(p&&xs[p]<q){prev=p;p=next[p]}
      xs[k]=q;turn[k]=sign;next[k]=p
      if(prev)next[prev]=k
      else rows[j]=k
    }
  }
  function fill(){
    for(let j=first;j<last;j++){
      let wind=0,left=0
      for(let k=rows[j];k;k=next[k]){
        if(!wind)left=Math.max(0,Math.ceil(xs[k]-.5))
        wind+=turn[k]
        if(wind===0){
          const right=Math.min(n,Math.ceil(xs[k]-.5))
          for(let i=left+j*n;i<right+j*n;i++)if(shadow[i]<cast)shadow[i]=cast
        }
      }
      rows[j]=0
    }
    first=n;last=count=0
  }

  // A compact, two-level contact fringe holds up under mip filtering.
  // Only touch pixels beside real walls, never a courtyard's full area.
  function touch(i,j,inner,outer){
    if(i<1||j<1||i>=n-1||j>=n-1)return
    const k=i+n*j
    if(shadow[k]<inner)shadow[k]=inner
    if(shadow[k-1]<outer)shadow[k-1]=outer
    if(shadow[k+1]<outer)shadow[k+1]=outer
    if(shadow[k-n]<outer)shadow[k-n]=outer
    if(shadow[k+n]<outer)shadow[k+n]=outer
  }
  function wall(ax,ay,bx,by){
    const dx=bx-ax,dy=by-ay
    const steps=Math.min(n*2,Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy)))))
    for(let k=0;k<steps;k++){
      const t=k/steps
      touch(Math.floor(ax+dx*t),Math.floor(ay+dy*t),249,76)
    }
  }
  function ring(p,inner,lo,h){
    if(!p||p.length<6)return
    let area=0
    for(let i=0,j=p.length-2;i<p.length;j=i,i+=2)
      area+=p[j]*p[i+1]-p[j+1]*p[i]
    // World X/Z has the opposite winding from the north-up image.
    const sign=(area>0?-1:1)*(inner?-1:1)
    const end=p.length-2
    let ax=(p[end]-x)*a+(p[end+1]-z)*c,ay=(p[end]-x)*b+(p[end+1]-z)*d
    let previous,initial
    for(let i=0;i<p.length;i+=2){
      const bx=(p[i]-x)*a+(p[i+1]-z)*c,by=(p[i]-x)*b+(p[i+1]-z)*d
      if(lo<=1.5)wall(ax,ay,bx,by)
      if(cast){
        const offset=sign*((bx-ax)*sy-(by-ay)*sx)>0?lo:h
        if(!i)initial=offset
        else if(offset!==previous)edge(ax+sx*previous,ay+sy*previous,ax+sx*offset,ay+sy*offset,sign)
        edge(ax+sx*offset,ay+sy*offset,bx+sx*offset,by+sy*offset,sign)
        previous=offset
      }
      ax=bx;ay=by
    }
    if(cast&&previous!==initial)edge(ax+sx*previous,ay+sy*previous,ax+sx*initial,ay+sy*initial,sign)
  }
  for(const row of buildings){
    const p=row[2],meta=row[6],h=row[1]||clamp(Math.sqrt(row[0])*.29,3.8,20)
    const lo=meta?.base>0&&meta.base<h-1?meta.base:0
    ring(p,false,lo,h)
    for(const hole of meta?.holes||[])ring(hole,true,lo,h)
    if(count)fill()
  }

  // Project each crown as an oriented ellipse. Its centre is below the
  // treetop, with a narrow trunk shadow anchored at the planting position.
  for(let i=0;i<(trees?.length||0);i+=9){
    const u=trees[i]-x,v=trees[i+1]-z
    const ax=a*u+c*v,ay=b*u+d*v
    const r=Math.max(.75,trees[i+5]*ppm*.56),h=trees[i+6]
    if(!(h>0)||!Number.isFinite(ax+ay+r+h))continue
    touch(Math.floor(ax),Math.floor(ay),181,75)
    if(!cast)continue
    const dx=sx*h,dy=sy*h
    const cx=ax+dx*.73,cy=ay+dy*.73
    const vx=dx*.26,vy=dy*.26
    const yy=r*r+vy*vy,slope=vx*vy/yy
    const rw=r*r*(1+vx*vx/yy),ry=Math.sqrt(yy)
    const from=Math.max(0,Math.ceil(cy-ry-.5)),to=Math.min(n,Math.ceil(cy+ry-.5))
    for(let j=from;j<to;j++){
      const delta=j+.5-cy,centre=cx+delta*slope
      const width=Math.sqrt(Math.max(0,rw*(1-delta*delta/yy)))
      const left=Math.max(0,Math.ceil(centre-width-.5)),right=Math.min(n,Math.ceil(centre+width-.5))
      for(let k=left+j*n;k<right+j*n;k++)if(shadow[k]<147)shadow[k]=147
    }
    const steps=Math.min(88,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))*.62))
    for(let j=1;j<steps;j++){
      const u=Math.floor(ax+dx*.62*j/steps),v=Math.floor(ay+dy*.62*j/steps)
      if(u>=0&&u<n&&v>=0&&v<n&&shadow[u+v*n]<88)shadow[u+v*n]=88
    }
  }
  return shadow
}

function mask47(buildings,trees,options,corners){
  const frame=tileFrame(corners,options)
  if(!frame)return null
  const entry=cache.get(buildings)
  if(entry&&entry.trees===trees&&entry.corners===corners&&entry.frame.n===frame.n&&
     entry.frame.sx===frame.sx&&entry.frame.sy===frame.sy&&entry.night===!!options.night)return entry
  const pixels=raster(frame,buildings,trees,options.night)
  const value={frame,trees,corners,pixels,night:!!options.night}
  cache.set(buildings,value)
  return value
}

export function shadowSampler47(buildings,trees,options={},corners){
  if(!buildings||options.night)return empty
  const value=mask47(buildings,trees,options,corners)
  if(!value)return empty
  const {x,z,n,a,b,c,d}=value.frame,data=value.pixels
  return (east,forward)=>{
    const dx=east-x,dz=forward-z
    const i=Math.floor(dx*a+dz*c),j=Math.floor(dx*b+dz*d)
    if(!(i>=0&&j>=0&&i<n&&j<n))return 0
    return Math.min(1,data[j*n+i]/208)
  }
}

export function groundShadow47(ctx,buildings,trees,options,corners){
  if(!buildings.length&&!trees?.length)return
  const value=mask47(buildings,trees,options,corners)
  if(!value)return
  const {n}=value.frame
  const mask=value.pixels,night=!!options.night,dusk=!!options.dusk
  const alpha=night?.45:dusk?.61:options.ortho46?.53:.67
  const red=night?3:dusk?30:15,green=night?6:dusk?27:26,blue=night?14:dusk?49:42
  // Work on a CPU-backed worker canvas. Blend exactly once even when
  // adjacent buildings cast onto the same patch of road or open space.
  const image=ctx.getImageData(0,0,n,n),rgba=image.data
  for(let i=0,j=0;i<mask.length;i++,j+=4){
    const strength=mask[i]
    if(!strength)continue
    // Soften the inner edge by a fraction of a texel without a blur pass.
    const shade=i>n&&i<mask.length-n&&i%n>0&&i%n<n-1?
      .76*strength+.06*(mask[i-1]+mask[i+1]+mask[i-n]+mask[i+n]):strength
    const add=shade*alpha,old=rgba[j+3]*(1-add/255),final=add+old
    const f=add/final
    rgba[j]+=(red-rgba[j])*f
    rgba[j+1]+=(green-rgba[j+1])*f
    rgba[j+2]+=(blue-rgba[j+2])*f
    rgba[j+3]=final
  }
  ctx.putImageData(image,0,0)
}
