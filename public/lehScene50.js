// IXL valley infill, persistent from the first approach frame. World coordinates
// in this file are (right, up, forward). Three.js reverses forward at upload.
// The turn landmark is an illustrative game cue, not a surveyed navigation aid.
import * as T from './three.js'
import {homes50,orchard50,stands54} from './lehLots50.js'
import {shadowSlopes37} from './daylight37.js'
import {random} from './flight.js'

const wall=1,roof=2,leaf=3,glass=5,timber=6,trim=7,stone=8,metal=9
const plaster54=10,terrace54=11
const lime=[0xf2e9cd,0xece0bf,0xd0bc97,0xdcc6a7,0xfaedd5,0xbb9c79,0xe8dccf]
const clay=[0x9b7b5a,0xb29775,0xc1a485,0xb9a888,0xbfa080,0x9a8368]
const poplar=[0x8c9f43,0x677836,0x6c813a,0x788a3f,0x718745,0x9eab55,0x536c39]
const rad=Math.PI/180
export const cue50=Object.freeze({x:-315,z:-4560,angle:-33*rad,ridge:15.8})

// Face-local vertices preserve the hard arrises of plaster, coping and joinery.
// Batches are spatially bounded for native frustum culling. No distance switch.
function batch(){
  const positions=[],colors=[],indices=[],surfaces=[],palette=new Map(),detail=[]
  function face(kind,color,shade,a,b,c,d){
    let v=palette.get(color)
    if(!v){v=new T.Color(color);palette.set(color,v)}
    const i=surfaces.length
    const r=v.r*shade,g=v.g*shade,blue=v.b*shade
    for(const p of d?[a,b,c,d]:[a,b,c]){
      positions.push(p[0],p[1],-p[2])
      colors.push(r,g,blue)
      surfaces.push(kind)
      // 4 bytes per vertex. The wall pattern belongs to the lot, even on
      // rotated houses. Crown vertices carry a continuous lighting normal.
      if(p.length>3)detail.push(p[3],p[4],p[5],p[6])
      else detail.push(0,0,0,0)
    }
    indices.push(i,i+1,i+2)
    if(d)indices.push(i,i+2,i+3)
  }
  function finish(scene,name,material,castShadow){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.setAttribute('surfaceType50',new T.Float32BufferAttribute(surfaces,1))
    geo.setAttribute('detail54',new T.BufferAttribute(new Uint8Array(detail),4))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const n=geo.attributes.normal.array
    for(let i=0;i<surfaces.length;i++)if(surfaces[i]===leaf){
      const dx=detail[i*4]-127,dy=detail[i*4+1]-127,dz=127-detail[i*4+2]
      const k=1/Math.hypot(dx,dy,dz)
      n[i*3]=dx*k;n[i*3+1]=dy*k;n[i*3+2]=dz*k
    }
    geo.computeBoundingSphere()
    const mesh=new T.Mesh(geo,material)
    mesh.name='Leh · '+name
    mesh.receiveShadow=true
    mesh.castShadow=castShadow
    scene.add(mesh)
    return indices.length/3
  }
  return {face,finish}
}
function axes(x,y,z,a){
  const u=Math.cos(a),v=Math.sin(a)
  return (i,j,k)=>[x+i*u-k*v,y+j,z+i*v+k*u]
}
function box(face,p,kind,color,x,y,z,w,h,d,cap=true){
  const i=x-w/2,k=z-d/2,u=x+w/2,v=z+d/2,top=y+h
  const a=p(i,top,k),b=p(u,top,k),c=p(u,top,v),e=p(i,top,v)
  if(cap)face(kind,color,1,a,b,c,e)
  face(kind,color,.95,p(i,y,k),p(u,y,k),b,a)
  face(kind,color,.9,p(u,y,k),p(u,y,v),c,b)
  face(kind,color,.98,p(u,y,v),p(i,y,v),e,c)
  face(kind,color,.96,p(i,y,v),p(i,y,k),a,e)
}
function house(face,x,z,y,w,d,h,a,pick,roll,night,structures){
  const p=axes(x,y,z,a)
  const color=pick(lime),coping=pick(clay)
  const pitch=roll()*1.8+2.95,top=Math.round(h*10)
  const inset=Math.min(w,d,h)*(.025+.048*roll())
  // Battered earthen walls. Local panel coordinates generate recessed
  // window bays, timber sills and cornices across all four elevations.
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
  const shell=(i,high)=>p(corners[i][0]*(w*.5-(high?inset:0)),high?h:-3.5,
    corners[i][1]*(d*.5-(high?inset:0)))
  for(let i=0;i<4;i++){
    const j=(i+1)%4,bays=Math.max(2,Math.round((i%2?d:w)/pitch))
    const uv=(id,rise,u)=>[...shell(id,rise),u,rise?top+35:0,bays,top]
    face(plaster54,color,i%2?.91:1,uv(i,0,0),uv(j,0,255),uv(j,1,255),uv(i,1,0))
  }
  const lid=(i,u,v)=>[...shell(i,true),u,v,w,d]
  face(terrace54,coping,1,lid(0,0,0),lid(1,255,0),lid(2,255,255),lid(3,0,255))
  // Roof furniture sits within the actual footprint. Add exactly the
  // protrusions visible to the pilot to the collision layer as well.
  const close=Math.abs(x)<760||z< -5200
  if(close){
    box(face,p,trim,pick([0x663929,0x774435,0x583a2d]),0,h-.37,0,w+.16,.20,d+.16)
  }
  const choice=roll()
  if(choice<.78){
    const room=choice<.42,u=(roll()-.5)*w*.42,v=d*.15
    const width=room?w*.34:1.05,rise=room?1.85:.87,depth=room?d*.35:1.05
    box(face,p,room?wall:stone,room?color:coping,u,h,v,width,rise,depth)
    if(room&&close){
      const k=v-depth*.5-.025
      face(glass,night?0xb58957:0x343e46,.86,p(u-.74,h+.3,k),p(u+.74,h+.3,k),
        p(u+.74,h+1.42,k),p(u-.74,h+1.42,k))
    }
    const [X,,Z]=p(u,h,v)
    structures.add(X,Z,width,depth,y+h+rise,a,null,y+h)
  }
  if(close&&roll()<.51){
    const u=-.2*w,v=-.24*d
    // A sloped pair of glazed collector panels with aluminium perimeter.
    for(const t of [-1,1]){
      const i=u+t*.81
      face(metal,0x889192,1,p(i-.8,h,-1+v),p(i+.8,h,-1+v),p(i+.8,h+.87,v+1),p(i-.8,h+.87,v+1))
      face(glass,0x263f57,.84,p(i-.73,h+.06,v-.93),p(i+.73,h+.06,v-.93),
        p(i+.73,h+.88,v+.94),p(i-.73,h+.88,v+.94))
    }
    const [X,,Z]=p(u,h,v)
    structures.add(X,Z,3.22,2,y+h+.88,a,null,y+h)
  }
}
// A hipped roof faces the inbound leg. Raised ridge, folded edge and standing
// seams distinguish it from a red quad, including when flying past from behind.
function copperRoof(face,p,w,d,y,rise){
  const u=w/2,v=d/2,r=u-v*.72
  box(face,p,timber,0x552118,0,y-.5,0,w-.3,.44,d-.3,false)
  box(face,p,metal,0xbc3020,0,y-.12,0,w,.13,d,false)
  const left=p(-r,y+rise,0),right=p(r,y+rise,0)
  for(const j of [-1,1]){
    face(roof,0xf12917,1,p(-u,y,v*j),p(u,y,v*j),right,left)
    face(roof,0xd71b12,1,p(u*j,y,-v),p(u*j,y,v),j===1?right:left)
    for(const side of [-1,1]){
      face(metal,0xb92613,1,p(u*side,y+.047,v*j),p((u-.19)*side,y+.047,v*j),
        p((r-.19)*side,y+rise+.047,0),p(r*side,y+rise+.047,0))
    }
    for(let i=-r+.63;i<r-.2;i+=1.28)
      face(metal,0xff6c46,.92,p(i,y+.034,v*j),p(i+.07,y+.034,v*j),p(i+.07,y+rise+.034,0),p(i,y+rise+.034,0))
  }
  box(face,p,metal,0xff6540,0,y+rise-.08,0,r*2+.54,.16,.48)
}
function front(face,p,w,d,h,night,roll){
  const k=-d/2-.09,n=Math.round(w/3.4),f=Math.max(1,Math.round(h/3.5))
  for(let j=0;j<f;j++){
    const y=h-1.26-j*h/f
    box(face,p,timber,0x70301a,0,y+.1,k,w+.3,.32,.7)
    for(let i=0;i<n;i++){
      const u=w*((i+.5)/n-.5),s=w*.34/n,b=y-1.77
      face(timber,0x592b16,1,p(u-s,b,k),p(u+s,b,k),p(u+s,y,k),p(u-s,y,k))
      for(const side of [-1,1]){
        const l=u+.13*side,r=u+(s-.19)*side
        const tint=roll()<.36&&night?0xffbc5c:0x304349
        face(glass,tint,1,p(l,b+.16,k-.025),p(r,b+.16,k-.025),p(r,y-.13,k-.025),p(l,y-.13,k-.025))
      }
      box(face,p,trim,0xb54c23,u,b-.11,k,2*s+.32,.19,.45)
    }
  }
}
function manor(face,geo,structures,shade,night,roll){
  const {x,z,angle:a,ridge}=cue50
  const y=geo.altitude(x,z),origin=axes(x,y,z,a)
  const solid=(i,k,w,d,top,bottom=-4)=>{
    const [u,v,t]=origin(i,top,k)
    structures.add(u,t,w,d,v,a,null,y+bottom)
    shade(u,t,w,d,v-geo.altitude(u,t),a)
  }
  function hall(i,k,w,d,h,rise){
    const [X,,Z]=origin(i,0,k),p=axes(X,y,Z,a)
    box(face,p,stone,0x95826b,0,-5,0,w+.75,5.6,d+.75)
    box(face,p,wall,0xfff2d8,0,.58,0,w,h-.8,d,false)
    box(face,p,timber,0x721b0c,0,h-1,0,w+.32,.52,d+.32)
    for(let j=0;j<2;j++){
      front(face,axes(X,y,Z,a+Math.PI*j),w,d,h,night,roll)
      front(face,axes(X,y,Z,a+Math.PI*(j+.5)),d,w,h,night,roll)
    }
    copperRoof(face,p,w+2.4,d+2.4,h,rise)
    // Separate roof levels prevent invisible collisions at the eaves.
    solid(i,k,w+2.4,d+2.4,h)
    structures.add(X,Z,w,d*.64,y+h+rise*.6,a,null,y+h)
    structures.add(X,Z,w-d*.5,d*.28,y+h+rise,a,null,y+h)
  }
  hall(0,0,28.6,17.4,11.8,ridge-11.8)
  hall(-23,2,14,12,7.5,2.34)
  hall(22,5,11,14,8.3,2.42)
  // Entry portico, timber colonnade and a gilded wind vane.
  box(face,origin,trim,0x963d1f,0,4,-10.6,11,.44,4.4)
  solid(0,-10.6,11,4.4,4.44,4)
  for(const i of [-4.8,-1.6,1.6,4.8]){
    box(face,origin,timber,0x673421,i,.42,-12.3,.43,3.6,.43)
    box(face,origin,trim,0x8c3921,i,3.59,-12.3,1.19,.39,.63)
    solid(i,-12.3,.43,.43,4,.4)
  }
  box(face,origin,stone,0xb19c80,0,-3,-11.4,12,3.55,5)
  solid(0,-11.4,12,5,.55)
  for(let step=0;step<10;step++){
    const k=-14.13-step*.45,top=.41-step*.178
    box(face,origin,stone,step%2?0xbca687:0xc9b59a,0,-3.1,k,8,3.1+top,.46)
    solid(0,k,8,.46,top)
  }
  box(face,origin,timber,0x452c20,0,-.4,-8.91,3,3.3,.55)
  box(face,origin,metal,0xb68f41,-7.5,ridge,0,.18,2.6,.18)
  solid(-7.5,0,.18,.18,ridge+2.6,ridge)
  face(metal,0xe4b35c,1,origin(-7.5,ridge+2.5,0),origin(-10.5,ridge+2.1,.14),origin(-7.5,ridge+1.57,0))
  // Retaining walls follow the hillside rather than extruding a level platform.
  for(const s of [-1,1]){
    for(const [i,k,w,d] of [[s*38,0,.95,53],[s*21,-26,34,.95],[s*19,26,38,.95]]){
      const n=Math.ceil(Math.max(w,d)/9),W=w>d?w/n:w,D=w>d?d:d/n
      for(let j=0;j<n;j++){
        const f=(j+.5)/n-.5
        const [X,,Z]=origin(i+(w>d?f*w:0),0,k+(w>d?0:f*d))
        const Y=geo.altitude(X,Z),q=axes(X,Y,Z,a)
        box(face,q,stone,j%2?0x93806a:0xa29176,0,-2,0,W,3.7,D)
        box(face,q,stone,0xdac59e,0,1.7,0,W+.12,.19,D+.12)
        structures.add(X,Z,W+.12,D+.12,Y+1.89,a,null,Y-2)
        shade(X,Z,W,D,1.89,a)
      }
    }
  }
  // The gateway follows the grade of the access road, not the higher
  // floor of the house. Keep its passage open to the collision solver.
  const [X,,Z]=origin(0,0,-26),Y=geo.altitude(X,Z)
  const gate=axes(X,Y,Z,a)
  for(const i of [-3.7,3.7]){
    box(face,gate,stone,0x8c745c,i,-2,0,1.2,2.87,1.3)
    box(face,gate,wall,0xe9d7ba,i,.87,0,.99,2.77,1.11)
    const [u,,v]=gate(i,0,0)
    structures.add(u,v,1.2,1.3,Y+3.64,a,null,Y-2)
  }
  box(face,gate,timber,0x6e3120,0,3.6,0,9.3,.76,1.45)
  copperRoof(face,gate,10.6,3.4,4.57,.78)
  structures.add(X,Z,10.6,3.4,Y+5.35,a,null,Y+3.6)
  shade(X,Z,10.6,3.4,5.35,a)
  return origin
}

function tree(face,x,z,y,h,r,broad,color,rng,detailed,landmark){
  const angle=rng()*Math.PI
  const bend=(rng()-.5)*r*.42
  // Build around the sampled peak. Normals interpolate across adjacent
  // wedges so that a poplar or willow can catch a moving glint on its rim.
  const tip=[x+1.25*bend,y+h,z,127,245,127,255]
  const root=[x,y+h*.18,z,127,22,127,0]
  const sides=detailed?5:4
  function ring(i,upper){
    const theta=angle+Math.PI*2*(i+(upper?.42:0))/sides
    const a=Math.cos(theta),b=Math.sin(theta)
    const shape=detailed?(broad?(upper?.88:1):(upper?.66:.94)):1
    const reach=r*shape*(.86+.14*rng())
    const level=(detailed?(upper?.67:.37):.50)+rng()*.12
    return [x+a*reach+bend*level,y+h*level,z+b*reach,
      127+108*a,upper?183:112,127+108*b,Math.round(level*255)]
  }
  const low=[],high=[]
  for(let i=0;i<sides;i++){
    low.push(ring(i,false))
    if(detailed)high.push(ring(i,true))
  }
  for(let i=0;i<sides;i++){
    const j=(i+1)%sides,a=low[i],b=low[j]
    face(leaf,color,.71+.12*rng(),root,b,a)
    if(detailed){
      const c=high[i],d=high[j]
      face(leaf,color,.85+.27*rng(),a,b,c)
      face(leaf,color,.91+.21*rng(),c,b,d)
      face(leaf,color,1.05+.22*rng(),c,d,tip)
    }else face(leaf,color,.95+.32*rng(),a,b,tip)
  }
  const u=broad?.28:.21
  face(timber,0x755f49,.83,[x-u,y-.7,z],[x+u,y-.7,z],[x+bend*.43,y+h*.44,z])
  face(timber,0x887863,.9,[x,y-.7,z-u],[x,y-.7,z+u],[x+bend*.43,y+h*.44,z])
  if(landmark){
    // Side tufts break the silhouette of foreground tree rows.
    for(let i=0;i<sides;i+=2){
      const [ax,ay,az,dx,dy,dz,t]=low[i],k=high[i]
      const edge=[ax+(dx-127)*r*.002,ay+h*.13,az+(dz-127)*r*.002,dx,157,dz,t+32]
      face(leaf,color,.82,low[(i+sides-1)%sides],low[i],edge)
      face(leaf,color,1.16,low[(i+sides-1)%sides],edge,k)
      face(leaf,color,.98,edge,low[i],k)
    }
  }
}

// The terrain texture spans 15.36 km. Inside the approach contact texture,
// only the packed green channel accumulates shadows. Beyond it bake directly
// into the diffuse map. Both are populated once in scene setup.
function valleyPaint(c,ground,contact){
  const {east,forward}=shadowSlopes37(c)
  const night=c.time==='Night'
  if(ground){
    ground.save()
    const w=ground.canvas.width
    ground.setTransform(w/15360,0,0,-w/15360,w/2,w/2)
    ground.globalCompositeOperation='source-atop'
  }
  if(contact){
    contact.save()
    const {width:w,height:h}=contact.canvas
    contact.setTransform(w/5120,0,0,-h/8192,w*.5,h*.375)
    contact.globalCompositeOperation='lighter'
  }
  function shade(x,z,w,d,h,angle,tree=false){
    const packed=!!contact&&Math.abs(x)<2520&&z> -5070
    const g=packed?contact:ground
    if(!g)return
    g.save()
    g.translate(x,z)
    g.rotate(angle)
    if(!night){
      const u=Math.cos(angle),v=Math.sin(angle)
      const a=h*(east*u+forward*v),b=h*(forward*u-east*v)
      const s=w/2*(a<0?-1:1),t=d/2*(b<0?-1:1)
      g.fillStyle=packed?(c.vis==='Clear'?'#00a900':'#006700'):'rgba(45,28,27,.36)'
      g.beginPath()
      if(tree){
        g.rotate(Math.atan2(b,a))
        const len=Math.hypot(a,b)
        g.ellipse(len*.61,0,len*.4+w*.29,w*.61,0,0,Math.PI*2)
      }else{
        g.moveTo(-s,-t)
        g.lineTo(s,-t)
        g.lineTo(s+a,-t+b)
        g.lineTo(s+a,t+b)
        g.lineTo(-s+a,t+b)
        g.lineTo(-s,t)
        g.closePath()
      }
      g.fill()
    }
    g.fillStyle=packed?'#005800':'rgba(51,33,24,.26)'
    g.fillRect(-w/2-1,-d/2-1,w+2,d+2)
    g.restore()
  }
  function terrace(x,z,w,d,a,color){
    if(!ground)return
    ground.save()
    ground.translate(x,z)
    ground.rotate(a)
    ground.beginPath()
    ground.moveTo(-w*.52,-d*.44)
    ground.lineTo(w*.46,-d*.52)
    ground.lineTo(w*.54,d*.51)
    ground.lineTo(-w*.48,d*.47)
    ground.closePath()
    ground.fillStyle=color
    ground.fill()
    ground.lineWidth=3.2
    ground.strokeStyle='rgba(160,135,94,.8)'
    ground.stroke()
    ground.restore()
  }
  function field(pts,color){
    if(!ground)return
    ground.beginPath()
    for(const [x,z] of pts)ground.lineTo(x,z)
    ground.closePath()
    ground.fillStyle=color
    ground.fill()
    ground.lineWidth=3.9
    ground.strokeStyle='#9f8a62'
    ground.stroke()
  }
  function track(route){
    // Round surveyed-endpoint connectors inside the lane width at junctions,
    // then ease into a wider radius between the fields. Both layers trace
    // exactly the same curve, so the gravel shoulder follows the bends.
    function path(g){
      g.beginPath()
      g.moveTo(...route[0])
      for(let i=1;i<route.length-1;i++){
        const [x,z]=route[i],P=route[i-1],Q=route[i+1]
        const [u,v]=[P[0]-x,P[1]-z],[r,s]=[Q[0]-x,Q[1]-z]
        const d=Math.hypot(u,v),e=Math.hypot(r,s)
        const radius=Math.min(d*.36,e*.36,x===-425||x===-106||x===-315?8:37)
        g.lineTo(x+u*radius/d,z+v*radius/d)
        g.quadraticCurveTo(x,z,x+r*radius/e,z+s*radius/e)
      }
      g.lineTo(...route[route.length-1])
      g.lineJoin='round'
      g.lineCap='round'
    }
    if(ground){
      path(ground)
      for(const [width,color] of [[14,'#8a7358'],[7,'#c8b18e']]){
        ground.lineWidth=width
        ground.strokeStyle=color
        ground.stroke()
      }
    }
    if(contact){
      path(contact)
      for(const [width,color] of [[12,'#160000'],[6.3,'#630000']]){
        contact.strokeStyle=color
        contact.lineWidth=width
        contact.stroke()
      }
    }
  }
  function access(origin){
    if(!ground)return
    const [x,,z]=origin(0,0,-26)
    track([[x,z],[-315,-4597]])
  }
  return {shade,terrace,access,track,field,finish(){ground?.restore();contact?.restore()}}
}


// A fictional hillside access lane links the mapped road at both ends, the
// game cue, and the outlying building cluster near (-1090,-5715). Plot shapes
// follow its irregular bends. They stop before the mapped river and highway.
const tracks=[
  [[-1184,-5090],[-1125,-5253],[-1132,-5410],[-1154,-5632],[-1123,-5729],[-1036,-5751],
   [-922,-5698],[-829,-5634],[-740,-5517],[-716,-5387],[-674,-5298],[-602,-5211],[-525,-5119],
   [-488,-4941],[-425,-4788],[-360,-4701],[-350,-4618],[-315,-4597],[-236,-4610],[-217,-4584],
   [-211,-4501],[-153,-4428],[-115,-4385],[-106,-4302],[-24,-4230],[33,-4094],[141,-3979]],
  [[-425,-4788],[-573,-4702],[-723,-4667],[-810,-4595],[-984,-4570],[-1118,-4508],[-1245,-4472]],
  [[-106,-4302],[-231,-4250],[-293,-4143],[-264,-3990],[-184,-3908],[-157,-3765],[-61,-3679]]
]


// Trace the fall line in the registered height grid. Start at the mouths of
// high ravines visible in the Sentinel-2 crop and let separate fingers splay
// over the flatter fan. These traces are shading references, never water or
// flight obstacles. They require a strictly downhill step even when branching.
const washes=new WeakMap()
export function drainage50(m){
  if(washes.has(m))return washes.get(m)
  const rng=random(505201),out=[],h=m.altitude
  // x, z, width scale. The 2026 crop shows three deltas along the right
  // slope plus secondary chutes draining the spur under the entry leg.
  const mouths=[
    [-1040,-7535,1.25],[-626,-7375,.94],[-95,-7468,1.13],[456,-7045,.93],
    [631,-6595,1.24],[577,-6130,.8],[736,-5742,.75],[520,-5355,1.32],
    [427,-4852,1.28],[782,-4620,.84],[1077,-4218,1.25],[1283,-3828,.75],
    [1511,-3410,1.02],[1758,-3137,.92]
  ]
  function trace(x,z,scale,n,splay,depth){
    if(m.ground(x,z)!==5)return
    let y=h(x,z),u=0,v=0,drift=0
    const points=[[x,z]]
    const first=5+Math.floor(rng()*7),second=first+7+Math.floor(rng()*9)
    for(let k=0;k<n;k++){
      const east=h(x-63,z)-h(x+63,z),north=h(x,z-63)-h(x,z+63)
      const grade=Math.hypot(east,north)
      if(grade<1.55)break
      drift=.63*drift+(rng()-.5)*.49
      const turn=splay+drift
      const w=(east-turn*north)/grade,t=(north+turn*east)/grade
      const f=k ? .56 : 0
      u=u*f+w*(1-f)
      v=v*f+t*(1-f)
      const step=(31+rng()*28)/Math.hypot(u,v)
      const X=x+u*step,Z=z+v*step
      if(X< -2080||X>1970||Z< -7610||Z> -2650||m.ground(X,Z)!==5)break
      const Y=h(X,Z)
      if(Y>=y-.12||Y< -72)break
      points.push([X,Z])
      if(depth<2&&(k===first||k===second&&depth===0)){
        const bend=(rng()<.5?-1:1)*(.37+.32*rng())
        trace(X,Z,scale*.58,Math.min(n-k,17+Math.floor(rng()*19)),bend,depth+1)
      }
      x=X;z=Z;y=Y;splay*=.982
    }
    if(points.length>3)out.push({points,scale,depth})
  }
  for(const [x,z,s] of mouths)trace(x,z,s,47+Math.floor(rng()*13),rng()*.25-.14,0)
  washes.set(m,out)
  return out
}

function dryBanks(c,g){
  const lines=drainage50(c.geo)
  if(!g)return lines.length
  const {east,forward}=shadowSlopes37(c)
  const sun=3.4/Math.max(1,Math.hypot(east,forward))
  g.save()
  g.lineCap=g.lineJoin='round'
  // Use the same prelit terrain channel as the local image. Loose gravel
  // on the sunny lip contrasts with the occluded bank. Opaque roads, yards
  // and orchard plots are drawn afterwards and retain their own colours.
  function path(p){
    g.beginPath()
    g.moveTo(...p[0])
    for(let i=1;i<p.length-1;i++){
      const [x,z]=p[i],[u,v]=p[i+1]
      g.quadraticCurveTo(x,z,(x+u)/2,(z+v)/2)
    }
    g.lineTo(...p[p.length-1])
  }
  for(const {points:p,scale:s,depth} of lines){
    path(p)
    // Diffuse sediment, narrow cut, then a worn upper edge. Avoid a uniform
    // dark outline and make tributaries narrower than the parent wash.
    const paint=(w,color)=>{
      g.lineWidth=w*s
      g.strokeStyle=color
      g.stroke()
    }
    if(!depth)paint(43,'rgba(180,151,118,.073)')
    paint(17,'rgba(98,77,62,.096)')
    paint(7.6,'rgba(64,49,42,.122)')
  }
  // Both banks share the incoming sun vector used on all compound roofs.
  // Offset the centre of the bright strand towards the sunlit side.
  g.translate(-east*sun,-forward*sun)
  for(const {points:p,scale:s} of lines){
    path(p)
    g.strokeStyle='rgba(240,205,160,.109)'
    g.lineWidth=6.2*s
    g.stroke()
  }
  g.restore()
  return lines.length
}

// Restore local ground colour on the valley fan and planted terraces.
// Reuse existing map colour, contact shade, water and rock detail. This adds
// no new textures or per-frame work in the other airport scenes.
function exposePlots(surface){
  if(!surface)return
  const old=surface.onBeforeCompile
  surface.defines={...surface.defines,FA_IXL_TERRACES50:1}
  surface.onBeforeCompile=function(shader,renderer){
    old.call(this,shader,renderer)
    shader.fragmentShader=shader.fragmentShader.replace('surface*=cloud50(arcSurface.xyz);',`
      #ifdef ARC_AIRFIELD
        vec2 terrace50=abs((gridCity-vec2(-550.,4780.))/vec2(800.,1180.));
        float valley50=(1.-smoothstep(.91,1.12,max(terrace50.x,terrace50.y)))*(1.-max(waterBand,river));
        float green50=smoothstep(-.003,.041,fieldAlbedo37.g-.95*fieldAlbedo37.r)*
                      smoothstep(.025,.086,fieldAlbedo37.g-fieldAlbedo37.b);
        // Draw the broad fan directly from the registered land colour.
        // The generic alpine finish hides the real striations and produces
        // broad repetitive mottling here. Reuse its small-scale detail only.
        vec2 belt50=abs((gridCity-vec2(-124.,5260.))/vec2(2430.,2750.));
        float base50=1.-smoothstep(.78,1.,max(belt50.x,belt50.y));
        float dry50=base50*(1.-max(max(waterBand,bankBand),river))*
             (1.-max(max(roadside,taxi),green50))*(1.-smoothstep(.22,.49,slope));
        #ifdef FA_PHOTO38
          vec3 tone50=mix(fieldAlbedo37,rawBrightness44*vec3(1.203,.941,.704),.24);
          vec3 fan50=max(vec3(.018),tone50*1.113-vec3(.038,.031,.024));
          fan50*=1.-.26*smoothstep(.34,.75,rawBrightness44);
          float finishFan50=.72;
        #else
          vec3 fan50=fieldAlbedo37*vec3(.58,.67,.79);
          float finishFan50=.57;
        #endif
        // Fade the low-resolution photo towards the existing Cycles gravel
        // and chipped stone normal cues when the player can resolve them.
        float closeFan50=1.-smoothstep(.68,5.9,subpixel);
        float speckle50=.79*soil49*finish49+.29*relief49+.24*(grain.b-.5);
        float fine50=.48*detail44+.41*tussock44+.16*erosion+.14*(stone.r-.5);
        fan50*=1.+clamp(fine50+speckle50*closeFan50,-.37,.36);
        finishFan50*=1.-.22*closeFan50;
        surface=mix(surface,fan50*contactShade,finishFan50*dry50);
        float lane50=smoothstep(.078,.419,streetInfo.r);
        vec3 planted50=fieldAlbedo37*(.86+.53*detail44+.56*tussock44+.25*(stone.r-.5));
        vec3 access50=vec3(.155,.123,.094)*(.83+.41*stone.g+.45*tussock44);
        surface=mix(surface,mix(planted50,access50,lane50)*contactShade,
                    valley50*max(.83*green50,.79*lane50));
      #endif
      surface*=cloud50(arcSurface.xyz);`)
  }
}
function hamlets(m,paint,part,plant,lodge){
  const r=random(50456)
  const wheat=['#85904b','#7b9147','#9b9f58','#a1a859','#648044','#a4996d','#7b8745','#9c9657']
  function between(A,B,t){
    return [A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t]
  }
  // Low masonry field boundaries stand proud of the sloped ground. Sink
  // the toe below the coarse DEM, then sample both ends of each segment.
  function bank(A,B){
    const dx=B[0]-A[0],dz=B[1]-A[1],len=Math.hypot(dx,dz)
    const segments=Math.ceil(len/23),u=-dz*.68/len,v=dx*.68/len
    function step(point){
      const [x,z]=point,y=m.altitude(x,z)
      return [[x-u,y+1.35,z-v],[x+u,y+1.35,z+v],[x-u,y-1.4,z-v],[x+u,y-1.4,z+v]]
    }
    let p=step(A)
    const face=part(...A)
    for(let i=1;i<=segments;i++){
      const q=step(between(A,B,i/segments))
      face(stone,0xcfb997,1,p[0],q[0],q[1],p[1])
      face(stone,0x8c765e,.87,p[2],q[2],q[0],p[0])
      face(stone,0x77634c,.79,p[3],q[3],q[1],p[1])
      p=q
    }
  }
  for(const [route,first,last] of [[0,5,23],[1,0,5],[2,0,5]]){
    const p=tracks[route]
    for(let i=first;i<last;i++){
      if(route===0&&i>=15&&i<=20)continue
      const A=p[i],B=p[i+1],dx=B[0]-A[0],dz=B[1]-A[1],a=Math.atan2(dz,dx)
      const ox=-Math.sin(a),oz=Math.cos(a)
      for(const s of [-1,1]){
        if(r()<.23||route===1&&i===0&&s===-1)continue
        const first=.05+r()*.12,last=.83+r()*.1,width=49+66*r()
        const at=(t,d)=>{
          const [x,z]=between(A,B,t)
          return [x+ox*s*d,z+oz*s*d]
        }
        const P=at(first,11),Q=at(last,10),R=at(last-.04,width),S=at(first+.01,width*.9)
        const lots=width>74?3:2
        for(let k=0;k<lots;k++){
          const L=between(P,S,k/lots),M=between(Q,R,k/lots)
          const N=between(Q,R,(k+1)/lots),O=between(P,S,(k+1)/lots)
          paint.field([L,M,N,O],wheat[Math.floor(r()*wheat.length)])
        }
        if(r()<.67)bank(P,S)
        if(r()<.39)bank(S,R)
        if(r()<.7){
          const amount=4+Math.floor(6*r())
          for(let j=0;j<amount;j++){
            const [x,z]=between(S,R,j/amount)
            plant(x+r()*2,z+r()*3,r()<.34)
          }
        }
        if(r()<.45){
          lodge(...at(.57,26),a,12+r()*11,8+r()*7,4+r()*6)
          if(r()<.3)lodge(...at(.27,32),a+.19,12,9,5.1)
        }
      }
    }
  }
  for(const route of tracks)paint.track(route)
}

export function lehScene50(c,scene,{safe,occupied,structures,ground,contact,surface}){
  const m=c.geo
  if(c.a.id!=='IXL'||!m||c.carrier||c.hudson)return
  const survey=c.leh50==='survey'
  const groups=new Map()
  let rng=random(501418)
  const roll=()=>rng(),pick=list=>list[Math.floor(rng()*list.length)]
  const stats={lodges:0,homes:0,trees:0,canopy:0,triangles:0,batches:0,landmark:false}
  const night=c.time==='Night'
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  material.userData.leh50=true
  function part(x,z,cue=false){
    const key=cue?'Red roof':(x< -1200?'River':'Valley')+(z< -4250?' west':z< -2400?' middle':' east')
    if(!groups.has(key))groups.set(key,batch())
    return groups.get(key).face
  }
  const paint=valleyPaint(c,ground,contact)
  stats.washes=dryBanks(c,ground)
  function valid(x,z,w,d,a){
    // The tile coverage guard blocks generic procedural infill on every live
    // tile, even empty ones. These lots have been screened against its actual
    // vectors offline. Still respect reserved footprints, roads and clearance.
    if(!safe(x,z,140+Math.max(w,d))||m.ground(x,z)===7||occupied(x,z,w,d,a,false,true))return false
    const y=m.altitude(x,z),ca=Math.cos(a),sa=Math.sin(a)
    if(!Number.isFinite(y))return false
    for(let i=0;i<4;i++){
      const u=(i&1?.5:-.5)*w,v=(i&2?.5:-.5)*d
      const U=x+ca*u-sa*v,V=z+sa*u+ca*v
      if(m.ground(U,V)===7||!(Math.abs(m.altitude(U,V)-y)<Math.min(3.45,Math.max(1.4,w*.23))))return false
    }
    return true
  }
  function plant(x,z,broad,cue=false,measured=0){
    if(!cue)rng=random(501419+Math.imul(x,15071)+z)
    const r=measured?Math.min(broad?3.72:2.42,measured*(broad?.37:.135))*(.82+.18*roll()):
      broad?2.45+1.38*roll():1.2+1.04*roll(),w=r*2
    if(!valid(x,z,w,w,0))return
    const y=m.altitude(x,z)
    const h=measured||(broad?5.5+roll()*5.8:8.1+roll()*9.1)
    occupied(x,z,w,w,0,true)
    const detail=cue||h>11.2||Math.abs(x)<545||z< -5550
    tree(part(x,z,cue),x,z,y,h,r,broad,pick(poplar),roll,detail,cue)
    structures.add(x,z,w*.82,w*.82,y+h,0,null,y)
    paint.shade(x,z,w,w,h,0,true)
    stats.trees++
    if(measured)stats.canopy++
  }
  const {x,z,angle:a}=cue50
  if(!survey&&safe(x,z,160)&&m.ground(x,z)!==7){
    occupied(x,z,78,55,a,true)
    paint.terrace(x,z,83,65,a,'#c1ab86')
    const origin=manor(part(x,z,true),m,structures,paint.shade,night,roll)
    paint.access(origin)
    stats.landmark=true
    for(const [i,k,w,d] of [[-70,-8,49,58],[-78,44,55,36],[72,36,49,52],[74,-32,44,55],[-22,69,56,54],[30,74,42,51]]){
      const [u,,v]=origin(i,0,k)
      paint.terrace(u,v,w,d,a,pick(['#89954d','#b5a558','#697e4a','#797d3d']))
      for(let j=-w/2;j<=w/2;j+=8.4){
        const [X,,Z]=origin(i+j,0,k-d*.48+roll()*2.4)
        plant(X,Z,roll()<.25,true)
      }
    }
    for(const s of [-1,1])for(let j=0;j<13;j++){
      const [u,,v]=origin(s*44+roll()*2.3,0,j*8.5-52)
      plant(u,v,false,true)
    }
  }
  for(const [x,z,width,depth,dm,deg] of m.lehLots54?.(homes50)??homes50){
    const a=deg*rad
    let w=width,d=depth
    // Raster-connected roofs can describe adjacent houses on different
    // terraces. Fit a single smaller pad if its corners would otherwise
    // float above the 32 m elevation grid. Never move the measured centre.
    if(!valid(x,z,w,d,a)){
      w*=.70;d*=.70
      if(w<9||d<7||!valid(x,z,w,d,a))continue
    }
    rng=random(501420+Math.imul(x,15071)+z)
    const h=Math.max(3.4,dm*.1),y=m.altitude(x,z)
    occupied(x,z,w,d,a,true)
    house(part(x,z),x,z,y,w,d,h,a,pick,roll,night,structures)
    structures.add(x,z,w+.5,d+.5,y+h,a,null,y-3.5)
    paint.shade(x,z,w,d,h,a)
    stats.homes++
  }
  // Prefer 4 m canopy peaks. A sparse selection of the older illustrative
  // field rows fills gaps, keeping the terrain clear above the village.
  for(const [x,z,dm,broad] of m.lehLots54?.(stands54)??stands54)plant(x,z,broad,false,dm*.1)
  const orchards=survey?[]:(m.lehLots54?.(orchard50)??orchard50)
  for(let i=0;i<orchards.length;i++){
    if(stands54.length&&Math.floor(i/6)%3)continue
    const [x,z,broad]=orchards[i]
    plant(x,z,broad)
  }
  exposePlots(surface)
  function lodge(x,z,a,w,d,h){
    if(!valid(x,z,w,d,a))return
    const y=m.altitude(x,z)
    rng=random(505155+Math.imul(x,15071)+z)
    occupied(x,z,w,d,a,true)
    house(part(x,z),x,z,y,w,d,h,a,pick,roll,night,structures)
    structures.add(x,z,w+.5,d+.5,y+h,a,null,y-3.5)
    paint.shade(x,z,w,d,h,a)
    stats.lodges++
  }
  if(!survey)hamlets(m,paint,part,plant,lodge)
  paint.finish()
  for(const [name,b] of groups)stats.triangles+=b.finish(scene,name,material,name==='Red roof')
  stats.batches=groups.size
  scene.userData.leh50=stats
  return stats
}
