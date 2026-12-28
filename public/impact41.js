// Building impacts are a presentation-only extension of alerts.impactFrame.
// Positions in the simulation are x, h, +z. Only the rendering boundary flips Z.
import * as T from './three.js'
import {damageRig} from './impact.js'

const sat=x=>Math.max(0,Math.min(1,x))
const ease=x=>sat(x)**2*(3-2*sat(x))
const pi=Math.PI
function random(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}

// Cancel the generic ground skid through a wall. Normal velocity dissipates
// at contact, while the component parallel to the surface decays over time.
export function buildingPose41(f,c,reduced=false){
  const b=f.buildingHit
  if(!(f.impact>0)||!b||![b.x,b.z,b.h].every(Number.isFinite))return f
  const t=reduced?.84:f.impact, track=f.impactTrack||0
  const ux=Math.sin(track),uz=Math.cos(track)
  const roof=b.ny>.55,len=Math.hypot(b.nx,b.nz)
  const nx=len>.01&&!roof?b.nx/len:-ux,nz=len>.01&&!roof?b.nz/len:-uz
  const x0=f.x-ux*(f.slide||0),z0=f.z-uz*(f.slide||0)
  const h0=(f.impactFloor??f.h)+(f.clearance||0)
  const energy=sat(f.impactEnergy??.68),speed=f.impactSpeed||0
  const dot=roof?0:ux*nx+uz*nz, coast=speed*.115*(1-Math.exp(-4*t))
  const rebound=roof?0:energy*(1-Math.exp(-5*t))*(3.1-6.2*Math.exp(-3.2*t))
  const x=x0+(ux-dot*nx)*coast+nx*rebound
  const z=z0+(uz-dot*nz)*coast+nz*rebound
  const terrain=c.geo?.altitude?.(x,z)??0
  const floor=roof?Math.max(terrain,b.h):terrain
  const h=Math.max(floor,h0+Math.min(0,f.vs||0)*t-4.905*t*t)
  const side=Math.sign((b.x-x0)*uz-(b.z-z0)*ux)||f.impactSide||1
  const wrap=1-Math.exp(-3.8*t)
  // Cruise terrain moves past a stationary aircraft along Z. Update route
  // distance on the visual clone, then shift the camera and effects together.
  const route=c.sector===1?{s:z+5000,d:f.d==null?undefined:f.d+z0-z}:null
  return {...f,...route,x,z,h,clearance:h-floor,impactFloor:floor,slide:0,impactSide:side,
    hullDrop:Math.min(f.hullDrop||0,1.7)*sat(1-(h-floor)/4),
    roll:reduced?side*8:f.roll+side*energy*13*wrap,
    attitude:reduced?-2:f.attitude-12*sat((h-floor)/8)*wrap,
    hit41:{nx,nz,x0,z0,roof,side,energy,age:reduced?.84+.06*f.impact:t,reduced}}
}

// Ballistic travel from any height with a single damped bounce, then rest.
export function fragments41(up,t,height){
  const first=(up+Math.sqrt(up*up+19.62*height))/9.81
  const bounce=(9.81*first-up)*.23
  const a=Math.min(Math.max(t,0),first)
  const b=Math.min(Math.max(0,t-first),2*bounce/9.81)
  const rise=t<first?height+a*(up-4.905*a):b*(bounce-4.905*b)
  return {height:Math.max(0,rise),travel:a+.41*b,spin:a+b,vy:t<first?up-9.81*a:bounce-9.81*b}
}

// A small noise field gives individual puffs irregular, lit rims. The shared
// texture is prepared lazily, with no remote assets or per-frame canvas uploads.
let atlas
function maps(){
  if(atlas)return atlas
  const randomValue=random(401),size=96
  const field=new Float32Array(size*size)
  for(const step of [24,12,6,3]){
    const n=size/step+1,grid=Float32Array.from({length:n*n},()=>randomValue()-.5)
    for(let j=0;j<field.length;j++){
      const x=(j%size)/step,y=Math.floor(j/size)/step
      const a=Math.floor(x),b=Math.floor(y),i=a+b*n,u=ease(x-a),v=ease(y-b)
      field[j]+=((1-u)*((1-v)*grid[i]+v*grid[i+n])+u*((1-v)*grid[i+1]+v*grid[i+n+1]))*Math.sqrt(step/24)
    }
  }
  atlas=[false,true].map(fire=>{
    const data=new Uint8Array(field.length*4)
    for(let i=0;i<field.length;i++){
      const x=2*(i%size+.5)/size-1,y=2*(Math.floor(i/size)+.5)/size-1
      const noise=field[i],u=x+(fire?.2*Math.sin(y*6+noise*2):0)
      const r=u*u*(fire?1.48+y:1)+y*y
      const edge=sat(5*(1-Math.max(Math.abs(x),Math.abs(y))))
      const heat=sat(1-r*1.52+noise*.76-y*.25)
      const light=sat(.48+noise*.54+y*.23+.9*(field[Math.min(i+size*3,field.length-1)]-noise))
      const j=i*4
      data[j]=fire?255*sat(.7+heat):255*light
      data[j+1]=fire?255*(.03+.75*heat**3):255*light
      data[j+2]=fire?255*.27*heat**6:255*light
      data[j+3]=255*edge*(fire?sat(1.35-1.77*r+noise-y*.17):sat(1.31-1.8*r+.91*noise))
    }
    const map=new T.DataTexture(data,size,size)
    map.magFilter=map.minFilter=T.LinearFilter
    map.needsUpdate=true
    return map
  })
  return atlas
}

// One mesh per layer, sorted within the smoke layer. Each particle has
// its own trajectory, depth and size in world metres. Depth testing keeps
// particles behind the aircraft and neighboring buildings occluded.
function plume(parent,map,count,order){
  const g=new T.BufferGeometry(), indices=[]
  const xyz=new T.BufferAttribute(new Float32Array(count*12),3)
  const rgba=new T.BufferAttribute(new Float32Array(count*16),4)
  const uv=new T.BufferAttribute(new Float32Array(count*8),2)
  for(let i=0;i<count;i++){
    const n=i*4
    indices.push(n,n+1,n+2,n,n+2,n+3)
    uv.setXY(n,0,0);uv.setXY(n+1,1,0);uv.setXY(n+2,1,1);uv.setXY(n+3,0,1)
  }
  g.setAttribute('position',xyz);g.setAttribute('color',rgba)
  g.setAttribute('uv',uv);g.setIndex(indices)
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({
    map,transparent:true,vertexColors:true,depthWrite:false,toneMapped:false,
  }))
  mesh.renderOrder=order
  mesh.frustumCulled=false
  parent.add(mesh)
  const list=Array.from({length:count},()=>({}))
  let n=0
  return {
    add(x,y,z,w,h,turn,r,green,b,a){
      if(a<.01||n>=count)return
      const q=list[n++]
      q.x=x;q.y=y;q.z=z;q.w=w;q.h=h;q.turn=turn;q.r=r;q.g=green;q.b=b;q.a=a
    },
    flush(camera){
      const m=camera.matrixWorld.elements
      for(let i=0;i<count;i++){
        const p=list[i]
        p.depth=i<n?m[8]*p.x+m[9]*p.y+m[10]*p.z:Infinity
      }
      list.sort((a,b)=>a.depth-b.depth)
      for(let i=0;i<n;i++){
        const p=list[i],c=Math.cos(p.turn),s=Math.sin(p.turn)
        for(let j=0;j<4;j++){
          const k=i*4+j,u=(j===0||j===3?-.5:.5)*p.w,v=(j<2?-.5:.5)*p.h
          const x=c*u-s*v,y=s*u+c*v
          xyz.setXYZ(k,p.x+x*m[0]+y*m[4],p.y+x*m[1]+y*m[5],p.z+x*m[2]+y*m[6])
          rgba.setXYZW(k,p.r,p.g,p.b,p.a)
        }
      }
      xyz.needsUpdate=rgba.needsUpdate=true
      mesh.visible=n>0
      g.setDrawRange(0,n*6)
      n=0
    }
  }
}

function framing(camera,f,c,aspect,side){
  const {nx,nz,age:t,reduced,roof}=f.hit41,b=f.buildingHit
  const move=reduced?0:ease(t/2.9), shake=reduced?0:.26*t*Math.exp(-4.1*t)
  const arc=side*(.68+.30*move)
  const dx=nx*Math.cos(arc)-nz*Math.sin(arc),dz=nz*Math.cos(arc)+nx*Math.sin(arc)
  const r=Math.max(59,54/Math.max(.4,aspect))+move*15
  const x=b.x+dx*r,z=b.z+dz*r
  const y=Math.max(b.h+10+r*(roof?.29:.12)+move*8,(c.geo?.altitude?.(x,z)??0)+5)
  const origin=c.sector===1?f.z:0
  camera.position.set(x,y,origin-z)
  camera.fov=aspect<1?60:42
  camera.zoom=1
  camera.near=1
  const aim=aspect<1?.71:.46
  camera.lookAt(b.x+(f.x-b.x)*aim,b.h*.55+f.h*.45+1+3*move,origin-b.z-(f.z-b.z)*aim)
  camera.rotation.z+=shake*Math.sin(t*12)
  camera.updateMatrixWorld()
}

// Only the first building strike allocates meshes. No point lights are added
// at runtime, avoiding recompilation of the entire airport's lighting shaders.
export function impact41(scene,jet,glow,compact=false){
  const root=new T.Group()
  root.name='Building impact'
  root.visible=false
  scene.add(root)
  const [cloud,fire]=maps(), damage=damageRig(jet)
  const smoke=plume(root,cloud,compact?26:44,2)
  const flames=plume(root,fire,compact?21:36,3)
  const rng=random(490)
  const seeds=Array.from({length:compact?66:138},()=>({
    x:rng()*2-1,y:rng(),z:rng(),a:rng()*2*pi,b:rng(),r:rng(),d:rng()
  }))
  const dummy=new T.Object3D(), normal=new T.Vector3(),forward=new T.Vector3(0,0,1)
  const solids=compact?23:44
  const pieces=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),solids)
  const embers=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),seeds.length-solids)
  const color=new T.Color()
  for(const mesh of [pieces,embers]){
    mesh.frustumCulled=false
    root.add(mesh)
    for(let i=0;i<mesh.count;i++){
      mesh.setColorAt(i,color.setHex((mesh===pieces?
        [0x536272,0x9ba3a0,0x373738,0x989084,0xe9e2ce,0x698d98]:
        [0xffef9e,0xff6929,0xffb72b])[i%(mesh===pieces?6:3)]))
    }
  }
  function spill(){
    const mesh=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
      color:0xff7224,map:glow,blending:T.AdditiveBlending,transparent:true,
      depthWrite:false,toneMapped:false
    }))
    mesh.renderOrder=1
    root.add(mesh)
    return mesh
  }
  const wall=spill(), pool=spill(), halo=spill()
  pool.rotation.x=-pi/2
  halo.renderOrder=4
  let side
  function reset(){
    if(!root.visible)return
    root.visible=false
    damage(0,0)
  }
  function update(f,c,camera,aspect){
    const {nx,nz,roof,energy,age:t,reduced}=f.hit41,b=f.buildingHit
    if(!root.visible){
      // Prefer the broadside angle unless an adjacent facade obscures it.
      side=Math.sign(nz*(f.x-b.x)-nx*(f.z-b.z))||f.hit41.side
      const roofAt=c.geo?.roof
      if(roofAt){
        const obstruction=s=>{
          let blocked=0
          for(let i=1;i<=13;i++){
            const r=i*5,dx=.705*nx-.709*nz*s,dz=.705*nz+.709*nx*s
            blocked+=Math.max(0,roofAt(b.x+dx*r,b.z+dz*r)-b.h-.31*r)
          }
          return blocked
        }
        if(obstruction(side)>obstruction(-side))side=-side
      }
    }
    root.visible=true
    root.position.set(b.x,b.h,(c.sector===1?f.z:0)-b.z)
    framing(camera,f,c,aspect,side)
    const height=Math.max(0,b.h-f.impactFloor),force=.34+.71*Math.sqrt(energy)
    const hot=energy>.33&&(f.impactSpeed>14||f.vs<-10)
    const heat=hot?ease(t/.15)*force*(.44+.6*Math.exp(-1.6*t)):0
    const driftX=(c.cross||0)*.5144,driftZ=-(c.head||0)*.5144
    const drift=nx*driftX+nz*driftZ,curl=nx*driftZ-nz*driftX
    damage(f.hit41.side,ease((t-.04)/.55)*energy)
    const reach=force*(26+12*ease(t/.39))
    wall.visible=hot&&!roof
    wall.quaternion.setFromUnitVectors(forward,normal.set(nx,0,-nz))
    wall.position.set(nx*.22,0,-nz*.22)
    wall.scale.setScalar(reach)
    wall.material.opacity=heat
    pool.visible=hot&&height<14
    pool.position.set(nx*3,.21-height,-nz*3)
    pool.scale.setScalar(reach*1.42)
    pool.material.opacity=heat*.84*sat(1-height/14)
    halo.visible=hot
    halo.position.set(nx*5,3,-nz*5)
    halo.quaternion.copy(camera.quaternion)
    halo.scale.setScalar(reach)
    halo.material.opacity=heat*.48

    // A short, dense burst of dust, followed by a rising column of soot.
    const n=compact?23:39
    for(let i=0;i<n;i++){
      const q=seeds[i],dust=i%3===0||!hot
      const dt=t-q.y*(dust?.14:1.9)
      if(dt<=0)continue
      const expansion=1-Math.exp(-dt*(dust?2.1:1.32))
      const radius=force*expansion
      const lateral=q.x*radius*(dust?21:9)+curl*dt*.42
      const radial=Math.max(.5,q.r*radius*(dust?12:7)+drift*dt*.37)
      const rise=dust?q.b*radius*7-3.7*dt*dt:radius*(3+q.b*6)+dt*(3+q.d*4)
      const y=Math.max(1.8-height,rise),size=force*(3+expansion*10+q.z*6+dt*2.4)
      const ash=dust?.43+q.b*.36:.051+q.b*.15
      const warm=hot?Math.exp(-dt*3)*.68:0
      const alpha=ease(dt/.22)*(dust?.68*Math.exp(-dt*1.04):.94)
      smoke.add(nx*radial-nz*lateral,y,-nz*radial-nx*lateral,
        size,size*(.83+.43*q.r),q.x*1.7+dt*q.x*.42,
        ash+warm,.94*ash+.17*warm,.86*ash+.04*warm,alpha)
    }
    if(hot){
      const burn=force*(.46+.69*Math.exp(-1.26*t))*ease(t/.19)
      for(let i=0;i<(compact?15:26);i++){
        const q=seeds[i],phase=(q.y+t*(.61+q.z*.67))%1
        const spread=(.67+.45*ease(t/.45))*force
        const radial=spread*(1+q.r*5),lateral=q.x*spread*6.3+phase*curl*.28
        const y=Math.max(1-height,(phase-.23)*burn*(10+9*q.d)+1.3)
        const width=burn*(7+8*q.b)*(1-.48*phase)
        const a=Math.sin(phase*pi)**.64*ease(t/.14)
        flames.add(nx*radial-nz*lateral,y,-nz*radial-nx*lateral,
          width,width*(1+q.b*.68),.38*q.x+phase*.33*Math.cos(q.a),
          1.16,.77+.57*q.r,.95,a)
      }
    }
    // The wall burns at the point of contact. A smaller secondary fire
    // follows the damaged airframe as it falls away from the building.
    if(hot&&t>.34){
      const turn=(f.heading||0)*pi/180-f.impactTrack
      const x=(b.x-f.hit41.x0)*.74,z=(b.z-f.hit41.z0)*.74
      const rx=f.x-b.x+x*Math.cos(turn)+z*Math.sin(turn)
      const rz=b.z-f.z+x*Math.sin(turn)-z*Math.cos(turn)
      const ry=f.h-b.h+3.7-f.hullDrop
      const light=ease((t-.34)/.59)
      for(let i=0;i<(compact?6:10);i++){
        const q=seeds[i],p=(q.r+t*(.8+.61*q.y))%1
        const w=(4+3*q.b)*force
        flames.add(rx+q.x*2,ry+4*p,rz+q.z*2-1,w,w*1.45,q.x*.41,
          1.08,.68+.61*q.y,.86,Math.sin(pi*p)*light)
      }
      for(let i=0;i<(compact?3:5);i++){
        const q=seeds[i],age=t-.58-q.d*.75
        if(age<0)continue
        const size=6+age*3
        smoke.add(rx+age*driftX*.44,ry+3+4*age,rz-age*driftZ*.44,
          size,size*1.3,q.x*1.31,.21,.15,.135,ease(age/.53)*.86)
      }
    }
    smoke.flush(camera)
    flames.flush(camera)
    pieces.count=embers.count=0
    for(let i=0;i<seeds.length;i++){
      const q=seeds[i],spark=i>=solids,dt=t-q.d*.13
      if(dt<0||reduced&&i>=8||spark&&dt>.19+q.b*1.36)continue
      const kick=force*(spark?1.42:1),up=(q.y*22-3)*kick
      const path=fragments41(up,dt,height)
      const out=(1.3+q.r*21)*kick,along=q.x*25*kick
      const vx=nx*out-nz*along,vz=-nz*out-nx*along
      const y=path.height-height+.08
      dummy.position.set(vx*path.travel,y,vz*path.travel)
      if(spark){
        normal.set(vx,path.vy,vz).normalize()
        dummy.quaternion.setFromUnitVectors(forward,normal)
        dummy.scale.set(.049,.049,.2+q.z*.99)
      }else{
        const a=q.a+path.spin*(3+q.z*9),scale=(.13+q.b**3*1.31)*force
        dummy.rotation.set(a*q.x,a,a*q.d)
        dummy.scale.set(scale,.11+scale*.2,scale*(.28+q.r*.68))
      }
      dummy.updateMatrix()
      const mesh=spark?embers:pieces
      mesh.setMatrixAt(mesh.count++,dummy.matrix)
    }
    pieces.instanceMatrix.needsUpdate=embers.instanceMatrix.needsUpdate=true
  }
  return {root,update,reset}
}
