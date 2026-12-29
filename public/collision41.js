// Physics uses runway coordinates in metres (+z forward, h up). The render
// index is built from the *final* footprints, including separate annexes and
// concave mapped terminals. It doubles as the predictive warning height map.
const cell = 80, rad = Math.PI / 180
const key = (x,z) => x + 1048576*z
const clamp01 = x => Math.max(0,Math.min(1,x))
const pitch = f => f.attitude ?? (f.pitch ?? 0) + 2.4
const turn = (a,b) => ((b-a+180)%360+360)%360-180

function inside(p,x,z) {
  let inRing=false
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2)
    if ((p[i+1]>z)!==(p[j+1]>z) &&
        x < (p[j]-p[i])*(z-p[i+1])/(p[j+1]-p[i+1])+p[i])
      inRing=!inRing
  return inRing
}
function corners(o) {
  const {x,z,cos:c,sin:s,w,d}=o
  const a=c*w/2,b=s*w/2,u=-s*d/2,v=c*d/2
  return [x-a-u,z-b-v, x+a-u,z+b-v, x+a+u,z+b+v, x-a+u,z-b+v]
}

// A compact cover of the actual transport mesh (airframe.js). Different
// horizontal and vertical radii keep a wing thin without gaps along its span.
// Keep these and their transform buffers out of the per-frame allocation path.
const hulls = new WeakMap()
function hull(profile) {
  if(hulls.has(profile))return hulls.get(profile)
  const {span,length}=profile, probes=[]
  function add(x,y,z,r,v=r,gear=false) {
    probes.push(x*span,y,z*length,r*span,v,gear?1:0)
  }
  for(let z=-8;z<=16;z++)add(0,4,z,2.04)
  for(const [z,h,r] of [[17,4,1.94],[18,3.9,1.64],[19,3.6,1.15],
      [-9,4,2],[-10,4.1,1.93],[-11,4.16,1.85],[-12,4.26,1.7],
      [-13,4.4,1.5],[-14,4.55,1.28],[-15,4.7,1],[-16,4.9,.8],
      [-17,5.07,.52],[-17.7,5.18,.35],[-18.1,5.24,.2]]) add(0,h,z,r)
  for(const side of [-1,1]) {
    // Sweepback, dihedral and flap trailing edge.
    for(let i=0;i<=19;i++) {
      const x=1.85+i*.8, chord=7.85-.373*x
      const n=Math.ceil((chord-1)/.82)
      for(let j=0;j<=n;j++) {
        const t=.5+(chord-1)*j/n
        add(side*x,2.82+.095*x-.4*(t/chord)**4,5.7-.565*x-t,.64,.25)
      }
    }
    for(let j=0;j<6;j++)add(side*(17.4+.14*j),4.55+.45*j,-4.9-.2*j,.39,.35)
    for(let i=1;i<=8;i++) {
      const x=i*.8
      for(let j=0;j<4;j++)
        add(side*x,5+.14*x,-11-.72*x-j*(3.38-.37*x)/3,.56,.17)
    }
    for(let i=0;i<5;i++)add(side*5.78,1.96,1.5+i*.85,1.23)
    add(side*2.86,.63,0,.63,.63,true)
  }
  // Vertical stabilizer. Its upper edge is well above the cabin when a
  // climbing jet passes beneath an overhang or clips a high structure.
  for(let i=1;i<=8;i++) {
    const t=i/8,start=8.25+6.62*t,end=14.13+2.25*t
    for(let j=0,n=Math.ceil((end-start)/.64);j<=n;j++)
      add(0,5.24+6.45*t,-start-(end-start)*j/n,.35,.44)
  }
  add(0,.41,14.4,.43,.41,true)
  const data={probes, from:new Float64Array(probes.length/2), to:new Float64Array(probes.length/2)}
  hulls.set(profile,data)
  return data
}
function transform(probes,points,from,to,t) {
  const heading=((from.heading||0)+turn(from.heading||0,to.heading||0)*t)*rad
  const bank=((from.roll||0)+turn(from.roll||0,to.roll||0)*t)*rad
  const attitude=(pitch(from)+(pitch(to)-pitch(from))*t)*rad
  const ch=Math.cos(heading),sh=Math.sin(heading), cb=Math.cos(bank),sb=Math.sin(bank),
    cp=Math.cos(attitude),sp=Math.sin(attitude)
  const X=from.x+(to.x-from.x)*t, Z=from.z+(to.z-from.z)*t,
    H=from.h+.33+(to.h-from.h)*t, gear=(from.gear||0)*(1-t)+(to.gear||0)*t
  for(let i=0,j=0;i<probes.length;i+=6,j+=3) {
    const x=probes[i],y=probes[i+5]?2.68+(probes[i+1]-2.68)*gear:probes[i+1],z=probes[i+2]
    const rollX=cb*x+sb*y,rollY=cb*y-sb*x,forward=cp*z-sp*rollY
    points[j]=X+ch*rollX+sh*forward
    points[j+1]=H+cp*rollY+sp*z
    points[j+2]=Z-sh*rollX+ch*forward
  }
}

// Sweep a short cylinder through an extruded ring. Clip to the wall's actual
// elevation first, then intersect each segment's finite-width strip and its
// two end caps. This handles narrow walls between ticks, corners and courtyards.
function contact(o,p,x,h,z,dx,dh,dz,r,v,limit) {
  if(!o.holes?.length)return contactRing(o,p,x,h,z,dx,dh,dz,r,v,limit)
  let hit=contactRing(o,p,x,h,z,dx,dh,dz,r,v,limit)
  for(const q of o.holes){
    const inner=contactRing(o,q,x,h,z,dx,dh,dz,r,v,hit?.t??limit,true)
    if(inner&&(!hit||inner.t<hit.t))hit=inner
  }
  return hit
}
function contactRing(o,p,x,h,z,dx,dh,dz,r,v,limit,edgeOnly=false) {
  const bottom=o.bottom-v,top=o.top+v
  let enter=0,exit=limit
  if(dh) {
    const a=(bottom-h)/dh,b=(top-h)/dh
    enter=Math.max(0,Math.min(a,b))
    exit=Math.min(exit,Math.max(a,b))
  } else if(h<bottom||h>top)return
  if(enter>exit)return
  const X=x+dx*enter,Z=z+dz*enter
  if(!edgeOnly&&inside(p,X,Z)&&!o.holes?.some(q=>inside(q,X,Z))) {
    const ny=dh>0&&enter>0?-1:1
    return {t:enter,x:X,z:Z,h:ny>0?o.top:o.bottom,nx:0,ny,nz:0}
  }
  const speed2=dx*dx+dz*dz
  let best=exit,hit=false,cx,cz
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2) {
    const u=p[j],w=p[j+1],a=p[i]-u,b=p[i+1]-w,ll=a*a+b*b
    if(ll<1e-12)continue
    const ax=X-u,az=Z-w,q=clamp01((a*ax+b*az)/ll)
    if((ax-a*q)**2+(az-b*q)**2<=r*r) {
      best=enter;cx=u+a*q;cz=w+b*q;hit=true
      break
    }
    if(!speed2)continue
    const cross=a*az-b*ax, rate=a*dz-b*dx
    if(cross*rate<0) {
      const t=(Math.sign(cross)*r*Math.sqrt(ll)-cross)/rate
      if(t>=0&&enter+t<=best) {
        const s=(a*(ax+dx*t)+b*(az+dz*t))/ll
        if(s>=0&&s<=1){best=enter+t;cx=u+a*s;cz=w+b*s;hit=true}
      }
    }
    const dot=ax*dx+az*dz
    if(dot>=0)continue
    const disc=dot*dot-speed2*(ax*ax+az*az-r*r)
    if(disc<0)continue
    const t=enter+(-dot-Math.sqrt(disc))/speed2
    if(t>=enter&&t<=best){best=t;cx=u;cz=w;hit=true}
  }
  if(!hit)return
  const vx=x+dx*best-cx,vz=z+dz*best-cz,len=Math.hypot(vx,vz)||1
  const ny=best===enter&&enter>0?-Math.sign(dh):0
  return {t:best,x:cx,z:cz,h:Math.min(o.top,Math.max(o.bottom,h+dh*best)),
    nx:ny?0:vx/len,ny,nz:ny?0:vz/len}
}

export function obstacles() {
  const grid=new Map()
  let frame=0,ceiling=-Infinity
  function add(x,z,w,d,top,angle=0,poly,bottom=-Infinity,holes) {
    if(![x,z,top,w,d,angle].every(Number.isFinite)||top<=bottom)return
    const cos=Math.cos(angle),sin=Math.sin(angle)
    const rx=(Math.abs(w*cos)+Math.abs(d*sin))/2,rz=(Math.abs(w*sin)+Math.abs(d*cos))/2
    let x0=x-rx,x1=x+rx,z0=z-rz,z1=z+rz
    if(poly) {
      x0=z0=Infinity;x1=z1=-Infinity
      for(let i=0;i<poly.length;i+=2) {
        x0=Math.min(x0,poly[i]);x1=Math.max(x1,poly[i])
        z0=Math.min(z0,poly[i+1]);z1=Math.max(z1,poly[i+1])
      }
    }
    if(!(x1>x0&&z1>z0)||x1-x0>32000||z1-z0>32000)return
    ceiling=Math.max(ceiling,top)
    const obj={x,z,w,d,cos,sin,poly,holes,top,bottom,x0,x1,z0,z1,seen:0}
    for(let i=Math.floor(x0/cell);i<=Math.floor(x1/cell);i++)
      for(let j=Math.floor(z0/cell);j<=Math.floor(z1/cell);j++) {
        const k=key(i,j)
        if(!grid.has(k))grid.set(k,[])
        grid.get(k).push(obj)
      }
  }
  function roof(x,z) {
    const list=grid.get(key(Math.floor(x/cell),Math.floor(z/cell)))
    let high=-Infinity
    if(list)for(const o of list) {
      if(o.top<=high||x<o.x0||x>o.x1||z<o.z0||z>o.z1)continue
      const dx=x-o.x,dz=z-o.z
      if(o.poly?inside(o.poly,x,z)&&!o.holes?.some(q=>inside(q,x,z)):
        Math.abs(dx*o.cos+dz*o.sin)<=o.w/2&&Math.abs(-dx*o.sin+dz*o.cos)<=o.d/2)high=o.top
    }
    return high
  }
  function sweep(from,to,profile) {
    // All profiles fit within 26 m of the main gear, including full bank.
    const minH=Math.min(from.h,to.h)-26,maxH=Math.max(from.h,to.h)+26
    if(minH>ceiling)return
    const x0=Math.min(from.x,to.x)-26,x1=Math.max(from.x,to.x)+26,
      z0=Math.min(from.z,to.z)-26,z1=Math.max(from.z,to.z)+26
    if(!Number.isFinite(x0+x1+z0+z1+minH+maxH))return
    let body,best
    frame++
    for(let i=Math.floor(x0/cell);i<=Math.floor(x1/cell);i++)
      for(let j=Math.floor(z0/cell);j<=Math.floor(z1/cell);j++) {
        const list=grid.get(key(i,j))
        if(!list)continue
        for(const o of list) {
          if(o.seen===frame||o.top<minH||o.bottom>maxH||
             o.x0>x1||o.x1<x0||o.z0>z1||o.z1<z0)continue
          o.seen=frame
          // A warning query checks a single conservative swept corridor.
          // It must never stamp a collision on the aircraft or alter scoring.
          if(profile===null){
            const hit=contact(o,o.poly??=corners(o),from.x,from.h,from.z,
              to.x-from.x,to.h-from.h,to.z-from.z,18,6,1)
            if(hit)return hit
            continue
          }
          if(!body) {
            body=hull(profile)
            transform(body.probes,body.from,from,to,0)
            transform(body.probes,body.to,from,to,1)
          }
          const a=body.from,b=body.to,data=body.probes
          for(let k=0;k<a.length;k+=3) {
            const x=a[k],h=a[k+1],z=a[k+2],X=b[k],H=b[k+1],Z=b[k+2],r=data[2*k+3]
            if(Math.max(x,X)+r<o.x0||Math.min(x,X)-r>o.x1||
               Math.max(z,Z)+r<o.z0||Math.min(z,Z)-r>o.z1)continue
            const gear=data[2*k+5]?Math.max(from.gear||0,to.gear||0):1
            const v=data[2*k+4]*gear
            if(!gear||Math.min(h,H)-v>o.top||Math.max(h,H)+v<o.bottom)continue
            const hit=contact(o,o.poly??=corners(o),x,h,z,X-x,H-h,Z-z,r,v,best?.t??1)
            if(hit&&(!best||hit.t<best.t))best=hit
            if(best?.t===0)return best
          }
        }
      }
    return best
  }
  roof.sweep=sweep
  roof.add=add
  return {add,roof,sweep}
}

export function actualHeight38(area,h,kind){
  if(h>0)return Math.max(2,Math.min(h,180))
  // Missing OSM heights stay estimates, never presented as measured.
  return Math.min(20,Math.max(3.8,Math.sqrt(area)*.29))
}

// Rendering and headless dispatch use the same runway exclusions and height
// caps. A rendered index always takes priority over this survey-only fallback.
export function runwayClearance(runways) {
  return (x,z,margin)=>runways.every(([,u,v,X,Z])=>{
    const dx=X-u,dz=Z-v,t=clamp01(((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz))
    return Math.hypot(x-u-dx*t,z-v-dz*t)>margin
  })
}
export const terminalHeight=(area,h)=>Math.max(6,Math.min(48,h>5?h:Math.sqrt(area)*.089))
export function cityHeight(area,h,kind,x,z,y) {
  const cap=Math.abs(x)<180&&z<0?Math.max(0,-z*.036-y-6):180
  return Math.min(actualHeight38(area,h,kind),cap)
}
function surveyIndex(m,a) {
  const index=obstacles()
  const safe=runwayClearance([[a.rwy,0,0,0,a.len,50],...(m.others||[])])
  function insert([area,h,p,kind,already,,meta],city) {
    if(p.length<6||city&&(already||area<12))return
    let x=0,z=0,n=0,minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity
    for(let i=0;i<p.length;i+=2) {
      const X=p[i],Z=p[i+1]
      if(city) {
        if(i&&X===p[i-2]&&Z===p[i-1])continue
        if(i&&X===p[0]&&Z===p[1])break
        if(!safe(X,Z,31))return
      }
      minX=Math.min(minX,X);minZ=Math.min(minZ,Z)
      maxX=Math.max(maxX,X);maxZ=Math.max(maxZ,Z)
      x+=X;z+=Z;n++
    }
    if(n<3||!safe(x/=n,z/=n,city?60:75))return
    const w=maxX-minX,d=maxZ-minZ,floor=m.altitude(x,z)
    const height=city?cityHeight(area,h,kind,x,z,floor):terminalHeight(area,h)
    if(height>=2)index.add(x,z,w,d,floor+height,0,p,floor-(city?Math.min(10,3+(w+d)*.05):4),(city?meta:kind)?.holes)
  }
  for(const entry of m.osm?.buildings||[])insert(entry,false)
  for(const entry of m.detail38?.buildings||[])insert(entry,true)
  return index.roof
}

// Generic scenery can still appear if a site was unavailable offline.
const generic=new WeakMap(),survey=new WeakMap()
export function registerGeneric(a,towers,boxes) {
  const index=obstacles()
  for(const list of [towers,boxes])for(const [x,z,y,w,h,d,,angle] of list)
    if(h>1)index.add(x,z,w,d,y+h,angle,null,y)
  generic.set(a,index.roof)
}
export function registerDetails(c,items,minHeight=.6,offset=0) {
  const add=(c.geo?c.geo.roof:generic.get(c.a))?.add
  if(!add)return
  for(const [x,z,y,w,h,d,,angle] of items)
    if(h>=minHeight&&Math.abs(x)>=offset)add(x,z,w,d,y+h,angle,null,y)
}
function lookup(c) {
  if(c.carrier)return
  if(c.sector===1)return c.geo?.roof
  const m=c.geo
  if(!m)return generic.get(c.a)
  if(m.roof)return m.roof
  if(!c.a||!(m.osm?.buildings||m.detail38?.buildings)||!m.altitude)return
  let roof=survey.get(m)
  if(!roof){roof=surveyIndex(m,c.a);survey.set(m,roof)}
  return roof
}
export function collisionPose(f,c) {
  const base=lookup(c)?.sweep,district=c.sector===1?null:c.geo?.stream45
  const sweep=district?((from,to,profile)=>{
    const fixed=base?.(from,to,profile),moving=district.sweep(from,to,profile)
    return !fixed||moving?.t<fixed.t?moving:fixed
  }):base
  if(sweep)return {x:f.x,z:f.z,h:f.h,heading:f.heading,attitude:pitch(f),roll:f.roll,gear:f.gear,sweep}
}
export function buildingImpact(f,from,profile) {
  if(!from)return false
  const hit=from.sweep(from,f,profile)
  if(!hit)return false
  // Freeze at first contact. Effects use the actual contact, not the centre
  // of the aircraft, so a wing clip originates on the struck side.
  const {t,x,h,z,nx,ny,nz}=hit
  f.x=from.x+(f.x-from.x)*t
  f.z=from.z+(f.z-from.z)*t
  f.h=from.h+(f.h-from.h)*t
  f.heading=(from.heading||0)+turn(from.heading||0,f.heading||0)*t
  f.roll=(from.roll||0)+turn(from.roll||0,f.roll||0)*t
  f.attitude=from.attitude+(pitch(f)-from.attitude)*t
  f.buildingHit={x,z,h,nx,ny,nz}
  f.done=true
  f.crash='Obstacle impact'
  return true
}
