// Architectural detail inferred from a registered footprint, not a survey
// of individual roof surfaces. Every section stays within the original walls
// and the reported maximum height remains the collision ceiling.
const fract=x=>x-Math.floor(x)
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})
const span=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)

// A radial step can only be built where the centre is in the visibility
// kernel of the polygon. No offsetting across a notch or courtyard. A roof
// cut into strips additionally needs four strictly convex corners.
function plan47(ring,x,z,sign,area,high,style,region,budget,share){
  const n=ring.length
  if(!sign||n<4||n>18||high<3.5||area<36||area>42000)return
  const seed=fract(style),roll=fract(seed*613.87),bias=fract(seed*137.11)
  const tower=high>=21,industrial=Math.floor(style)===2
  const bay=region==='SFO'||region==='SEA'
  const tropical=region==='HYD'||region==='BLR'||region==='MAA'||region==='DEL'
  if(style>=4&&roll<.66)return
  // Concentrate the expensive tiered shapes on substantial or nearby
  // architecture, without spending an entire tile's budget on its first row.
  const eligible=budget>=6&&fract(seed*289.71)<Math.min(.99,share*(tower?3.1:industrial?1.55:1))
  const shed=!tower&&roll<(industrial?.48:tropical?.159:.16)
  if(!eligible&&!shed)return
  let edge=0,long=0,inside=Infinity,convex=true,angle=1
  for(let i=0;i<n;i++){
    const a=ring[i],b=ring[(i+1)%n],c=ring[(i+2)%n]
    const dx=b.x-a.x,dz=b.y-a.y,d=Math.hypot(dx,dz)
    if(d<.45)return
    if(d>long){edge=i;long=d}
    const cross=((z-a.y)*dx-(x-a.x)*dz)*sign
    if(cross<=1.65*d)return
    inside=Math.min(inside,cross/d)
    const turn=(dx*(c.y-b.y)-dz*(c.x-b.x))*sign
    if(turn<=.01)convex=false
    if(n===4)angle=Math.min(angle,turn/(d*span(b,c)))
  }
  const strip=n===4&&convex&&angle>.72
  const radial=4*n+(convex?0:2)
  let kind,cost
  if(eligible){
    // A clerestory saw, stepped residential wing and offset penthouse all use
    // the same surveyed envelope. Debit the exact extra triangles up front.
    const profile=fract(seed*811.379)
    if(strip&&industrial&&high>=5.2&&long>18&&inside>4&&profile<.38&&budget>=16){
      kind='saw';cost=16
    }else if(strip&&!industrial&&high>6.4&&inside>4&&long>14&&profile<(tower?.19:.26)&&budget>=24){
      kind='wing';cost=24
    }else if(tower&&high>=30&&inside>4&&profile>.79&&budget>=radial+2*n){
      kind='lantern';cost=radial+2*n
    }else if((tower||high>10&&bay)&&roll>.72&&inside>3.5&&budget>=radial-2*n){
      kind='crown';cost=radial-2*n
    }else if(tower&&high>=44&&inside>5.2&&bias>.47&&budget>=radial+4*n){
      kind='tiers';cost=radial+4*n
    }else if(strip&&(!tower||roll<.35)){
      if(industrial&&inside>4&&bias<.48&&budget>=16){
        kind='monitor';cost=16
      }else if(industrial||style>=4||(bay&&high<12&&roll<.46)){
        kind='ridge';cost=6
      }else if(high>=10&&long>14&&bias>.69&&budget>=16){
        kind='steps';cost=16
      }else if(roll<.69&&budget>=8){
        kind='terrace';cost=8
      }
    }
    if(!kind&&budget>=radial){
      kind=!tower&&roll>.78?'parapet':'setback';cost=radial
    }
  }
  if(!kind){
    if(!shed||!convex||!strip)return
    kind='mono';cost=0
  }
  return {kind,cost,edge,inside,bias,seed,convex}
}

// The streamer's inclusion order favours tall buildings. Spend relief on
// the houses in the pilot's view first, even on a small unsorted district.
// Stable bands avoid a sort and leave the source and tile IDs untouched.
export function frontage47(rows,focus){
  if(!focus||!focus.every(Number.isFinite))return
  const [x,z,dx,dz]=focus
  const first=[],near=[],corridor=[],rest=[]
  for(const row of rows){
    const p=row[2]
    const u=p[0]-x,v=p[1]-z
    const ahead=u*dx+v*dz,across=Math.abs(v*dx-u*dz)
    if(ahead>=-90&&ahead<630&&across<Math.max(140,50+.75*ahead))first.push(row)
    else if(ahead>=-170&&ahead<=800&&across<710)near.push(row)
    else if(ahead>=0&&ahead<1700&&across<400)corridor.push(row)
    else rest.push(row)
  }
  return {rows:first.concat(near,corridor,rest),focus:first.length,near:first.length+near.length}
}

// Append directly to the indexed mesh shared by the whole district. Local
// +Z points along the runway, Three's +Z points in the opposite direction.
export function massing47(streams,ring,sign,x,z,ground,low,area,high,style,plot,region,budget,share){
  sign=Math.sign(sign)
  const plan=plan47(ring,x,z,sign,area,high,style,region,budget,share)
  if(!plan)return
  const {vertices,normals,uv,indices,metric}=streams
  const {kind,cost,edge,inside,bias,seed,convex}=plan
  const {cs,sn}=plot,n=ring.length
  const choice=fract(seed*53.76)
  // Pick another local roof finish for the open terrace so that the
  // footprint of its upper floor remains visible from straight above.
  const terrace=fract(seed*34.72+.22)
  // Preserve a single vertical storey grid and bay origin on split walls.
  // U increases along up × normal, independent of ring winding.
  function quad(first,s=sign){
    if(s>0)indices.push(first,first+1,first+2,first,first+2,first+3)
    else indices.push(first,first+2,first+1,first,first+3,first+2)
  }
  function wall(a,b,lower,ha,hb,offset=0,width=0,s=sign,finish=style){
    const i=vertices.length/3,dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz)
    const r=s/len
    vertices.push(a.x,ground+lower,-a.y,b.x,ground+lower,-b.y,b.x,ground+hb,-b.y,a.x,ground+ha,-a.y)
    for(let j=0;j<4;j++){normals.push(dz*r,0,dx*r);uv.push(high,finish)}
    width=width||len
    const l=s>0?offset:width-offset,u=l+s*len
    metric(l,lower,width);metric(u,lower,width);metric(u,hb,width);metric(l,ha,width)
    quad(i,s)
  }
  function deckVertex(a,h,nx=0,ny=1,nz=0,finish=style){
    const u=a.x-x,v=a.y-z
    vertices.push(a.x,ground+h,-a.y)
    normals.push(nx,ny,nz);uv.push(high,finish)
    metric(u*cs+v*sn,v*cs-u*sn,0)
  }
  function cap(p,h){
    const i=vertices.length/3
    for(const a of p)deckVertex(a,h)
    if(!convex){
      deckVertex({x,y:z},h)
      for(let k=0;k<n;k++){
        if(sign>0)indices.push(i+n,i+k,i+(k+1)%n)
        else indices.push(i+n,i+(k+1)%n,i+k)
      }
    }else for(let k=1;k+1<n;k++){
      if(sign>0)indices.push(i,i+k,i+k+1)
      else indices.push(i,i+k+1,i+k)
    }
  }
  function pitch(a,b,c,h1,h2,h3,finish=style){
    const i=vertices.length/3
    const u=b.x-a.x,v=b.y-a.y,r=c.x-a.x,s=c.y-a.y
    const p=h2-h1,q=h3-h1
    const nx=v*q-p*s,ny=u*s-v*r,nz=u*q-p*r
    const k=sign/Math.hypot(nx,ny,nz)
    deckVertex(a,h1,nx*k,ny*k,nz*k,finish)
    deckVertex(b,h2,nx*k,ny*k,nz*k,finish)
    deckVertex(c,h3,nx*k,ny*k,nz*k,finish)
    if(sign>0)indices.push(i,i+1,i+2)
    else indices.push(i,i+2,i+1)
  }
  const bottom=low-ground
  let full=high,deck50
  // Keep a verified clear circle on a flat roof section. Never assume the
  // centre of a roof is the centre of the building after a setback. Reject
  // non-kernel centroids and narrow ledges instead of bridging a roof break.
  function stand(p,h){
    let u=0,v=0
    for(const a of p){u+=a.x;v+=a.y}
    u/=p.length;v/=p.length
    let radius=9
    for(let j=0;j<p.length;j++){
      const a=p[j],b=p[(j+1)%p.length],dx=b.x-a.x,dz=b.y-a.y
      const gap=sign*((v-a.y)*dx-(u-a.x)*dz)/Math.hypot(dx,dz)
      if(!(gap>1.9))return
      radius=Math.min(radius,gap)
    }
    if(!deck50||radius>deck50[3])deck50=[u,v,ground+h,radius]
  }
  if(kind==='wing'){
    // Cut a corner out of the upper floors. The top section consists of
    // two adjoining quads and the lower deck gets the complementary notch.
    // Both winding orders share the same edges and have no overlapping roofs.
    full=high-Math.min(high*.47,high<12?3.05:high*(.19+.27*bias))
    const start=(edge+Math.floor(choice*4))%4
    const inner=ring.map(a=>lerp(a,{x,y:z},.09+.12*choice))
    const [a,b,c,d]=[0,1,2,3].map(i=>inner[(start+i)%4])
    const t=.35+.29*bias,u=.31+.29*choice
    const e=lerp(b,c,t),f=lerp(a,d,t),g=lerp(f,e,u),j=lerp(d,c,u)
    const top=[a,b,e,g,j,d]
    function slab(p,y,finish){
      const i=vertices.length/3
      for(const pt of p)deckVertex(pt,y,0,1,0,finish)
      quad(i)
    }
    for(let i=0;i<4;i++){
      const k=(i+1)%4
      wall(ring[i],ring[k],bottom,full,full)
      slab([ring[i],ring[k],inner[k],inner[i]],full,terrace)
    }
    for(let i=0;i<6;i++){
      const face=i===2||i===3?1+seed:style
      wall(top[i],top[(i+1)%6],full,high,high,0,0,sign,face)
    }
    slab([a,b,e,f],high,style)
    slab([f,g,j,d],high,style)
    slab([g,e,c,j],full,terrace)
    stand([a,b,e,f],high)
    stand([f,g,j,d],high)
  }else if(kind==='saw'){
    // Three asymmetric northlight bays. Vertical glazing faces the low end
    // of the next roof pitch. The structural height remains the ridge line.
    const start=(edge+(choice>.5?3:1))%4
    const [a,b,c,d]=[0,1,2,3].map(i=>ring[(start+i)%4])
    const run=span(a,b),rear=span(c,d)
    full=high-Math.min(high*.21,inside*.36,2.57)
    wall(d,a,bottom,full,full)
    wall(b,c,bottom,high,high)
    for(let k=0;k<3;k++){
      const l=k/3,r=(k+1)/3
      const p=lerp(a,b,l),q=lerp(a,b,r),s=lerp(d,c,r),t=lerp(d,c,l)
      wall(p,q,bottom,full,high,l*run,run)
      wall(s,t,bottom,high,full,(1-r)*rear,rear)
      pitch(p,q,s,full,high,high)
      pitch(p,s,t,full,high,full)
      if(k<2)wall(q,s,full,high,high,0,0,sign,1+seed)
    }
  }else if(kind==='lantern'){
    // Inset glass floor with a second, weathered metal sloping cap.
    const center=convex?lerp({x,y:z},ring[edge],.24):{x,y:z}
    const neck=ring.map(p=>lerp(center,p,.66+.21*choice))
    const crown=ring.map(p=>lerp(center,p,.36+.17*bias))
    const line=high-Math.min(inside*.34,high*.067,4.2)
    full=line-Math.min(high*.13,5.7)
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      wall(ring[i],ring[j],bottom,full,full)
      const k=vertices.length/3
      for(const p of [ring[i],ring[j],neck[j],neck[i]])deckVertex(p,full,0,1,0,terrace)
      quad(k)
      wall(neck[i],neck[j],full,line,line,0,0,sign,1+seed)
      pitch(neck[i],neck[j],crown[j],line,line,high,2+seed)
      pitch(neck[i],crown[j],crown[i],line,high,high,2+seed)
    }
    cap(crown,high)
    stand(crown,high)
  }else if(kind==='mono'){
    // A single planar fall, even on a skewed lot. No added triangles.
    const dir=bias>.5?1:-1
    const rise=Math.min(.25*high,1.9,inside*.55)
    const v=ring.map(p=>dir*((p.y-z)*cs-(p.x-x)*sn))
    const max=Math.max(...v),k=rise/(max-Math.min(...v))
    const top=v.map(t=>high+(t-max)*k)
    full=high-rise
    const i=vertices.length/3,k1=1/Math.sqrt(1+k*k)
    for(let j=0;j<n;j++)deckVertex(ring[j],top[j],sn*dir*k*k1,k1,cs*dir*k*k1)
    quad(i)
    for(let j=0;j<n;j++)wall(ring[j],ring[(j+1)%n],bottom,top[j],top[(j+1)%n])
  }else if(kind==='crown'){
    // A pitched glass or standing-seam mechanical crown. Each face is
    // planar because its upper and lower edges are parallel.
    const core=ring.map(a=>lerp({x,y:z},a,.48+.21*bias))
    full=high-Math.min(.24*inside,.14*high,5.4)
    const finish=choice>.38?6.2:2+seed
    for(let j=0;j<n;j++){
      const a=ring[j],b=ring[(j+1)%n],c=core[(j+1)%n],d=core[j]
      wall(a,b,bottom,full,full)
      pitch(a,b,c,full,full,high,finish)
      pitch(a,c,d,full,high,high,finish)
    }
    cap(core,high)
    stand(core,high)
  }else if(kind==='ridge'||kind==='terrace'||kind==='steps'||kind==='monitor'){
    // Cross-cut a real quadrilateral. Ridge orientation follows the long
    // axis, while a stepped house opens onto its long or its short side.
    const ridge=kind==='ridge',steps=kind==='steps',monitor=kind==='monitor'
    const start=(edge+(ridge||monitor?1:0)+(choice>.5?2:0))%4
    const a=ring[start],b=ring[(start+1)%4],c=ring[(start+2)%4],d=ring[(start+3)%4]
    const run=span(a,b),rear=span(c,d)
    const levels=Math.max(1,Math.round(high/(high>21?3.85:3.12)))
    const floor=high/levels
    const rise=monitor?Math.min(2.6,.23*high):ridge?Math.min(high*.24,inside*.51,run*.19,rear*.19,3.25):
      Math.min(high-2.65,high*.43,floor*(steps?2:high>28?Math.max(2,Math.round(levels*.24)):1))
    full=high-rise
    const split=ridge?.4+.2*bias:.31+.37*bias
    const cuts=monitor?[0,.34+.08*bias,.58+.09*choice,1]:steps?[0,.22+.14*bias,.61+.17*choice,1]:[0,split,1]
    const heights=monitor?[full,high,full]:steps?[full,full+rise*.5,high]:[full,high]
    wall(d,a,bottom,full,full)
    const last=ridge||monitor?full:high
    wall(b,c,bottom,last,last)
    for(let j=0;j<cuts.length-1;j++){
      const l=cuts[j],r=cuts[j+1],lo=heights[j],hi=ridge?heights[1-j]:lo
      const p=lerp(a,b,l),q=lerp(a,b,r),s=lerp(d,c,r),t=lerp(d,c,l)
      wall(p,q,bottom,lo,hi,l*run,run)
      wall(s,t,bottom,hi,lo,(1-r)*rear,rear)
      if(ridge){
        pitch(p,q,s,lo,hi,hi);pitch(p,s,t,lo,hi,lo)
      }else{
        const i=vertices.length/3
        const finish=monitor?(j===1?6.2:style):lo===high?style:terrace
        for(const pt of [p,q,s,t])deckVertex(pt,lo,0,1,0,finish)
        quad(i)
        if(!monitor&&(!steps||j===0))stand([p,q,s,t],lo)
        if(j){
          const h=heights[j-1]
          if(lo>h)wall(t,p,h,lo,lo)
          else wall(p,t,lo,h,h)
        }
      }
    }
  }else{
    // Scaling towards a kernel point creates nested ledges while preserving
    // the original footprint. Offset the lift core only on convex sites.
    const parapet=kind==='parapet',double=kind==='tiers'
    const levels=Math.max(2,Math.round(high/(high>21?3.85:3.12)))
    const step=high/levels
    const anchor=convex?lerp({x,y:z},ring[Math.floor(choice*n)],.13+.33*bias):{x,y:z}
    function tier(outer,base,h,scale){
      const inner=outer.map(p=>lerp(anchor,p,scale))
      for(let j=0;j<n;j++){
        const a=outer[j],b=outer[(j+1)%n],c=inner[(j+1)%n],d=inner[j]
        wall(a,b,base,h,h)
        const i=vertices.length/3
        for(const pt of [a,b,c,d])deckVertex(pt,h,0,1,0,terrace)
        quad(i)
      }
      return inner
    }
    const h=parapet?high:Math.max(2.65,
      high<10?high-Math.min(high*.37,2.9):step*Math.max(1,Math.floor(levels*(double?.22+.18*bias:.47+.34*bias))))
    full=h
    let core=tier(ring,bottom,h,parapet?1-Math.min(.18,.42/inside):
      high<10?.34+.28*choice:double?.70+.19*choice:.58+.28*choice)
    let base=h
    if(double){
      base=high-step*Math.max(1,Math.round(levels*(.07+.13*choice)))
      core=tier(core,h,base,.56+.29*bias)
    }
    const top=parapet?high-Math.min(.88,.19*high):high
    for(let j=0;j<n;j++){
      const a=core[j],b=core[(j+1)%n]
      if(parapet)wall(a,b,top,high,high,0,0,-sign,5.1)
      else wall(a,b,base,high,high)
    }
    cap(core,top)
    stand(core,top)
  }
  return {kind,cost,wall:full,deck50}
}

