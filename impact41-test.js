import assert from 'node:assert/strict'
import * as T from './public/three.js'
import {impactFrame} from './public/alerts.js'
import {buildingPose41,fragments41,impact41} from './public/impact41.js'
import {obstacles,buildingImpact,collisionPose} from './public/collision41.js'

const index=obstacles()
index.add(0,15,60,30,25,0,null,0)
const c={geo:{altitude:()=>0,roof:index.roof},cross:15,head:7}
const start={x:0,z:-35,h:7,clearance:7,v:145,groundSpeed:140,vx:0,vz:70,vs:-2,t:44,
  heading:0,roll:0,attitude:0,gear:1,power:44}
const impact={...start,z:6}
assert.ok(buildingImpact(impact,collisionPose(start,c),{span:1,length:1}))
assert.equal(impact.crash,'Obstacle impact')
assert.equal(impact.buildingHit.z,0)
const saved=JSON.stringify(impact)
assert.equal(buildingPose41(start,c),start)
const frame=(t,reduced=false,event=impact)=>buildingPose41(impactFrame(event,t),c,reduced)
for(const t of [.01,.18,.54,.85,1.2,2.84]){
  const pose=frame(t)
  assert.ok(Math.abs(pose.z-impact.z)<4,'forward skid should stop at the wall')
  assert.ok(pose.h>=0&&pose.h<=7)
  assert.equal(pose.slide,0)
}
assert.equal(frame(2.64).h,0)
const roof={...impact,h:25,clearance:25,buildingHit:{x:0,z:12,h:25,nx:0,nz:0,ny:1}}
assert.equal(frame(1.6,false,roof).h,25)
const side={...impact,vx:40,vz:58}
assert.ok(frame(1.7,false,side).x>side.x+2)
assert.ok(frame(1.7,false,side).z<=side.z)
assert.equal(fragments41(3,0,5).height,5)
assert.ok(fragments41(3,.25,5).height>5)
assert.equal(fragments41(3,2,5).height,0)
assert.equal(fragments41(3,2,5).travel,fragments41(3,3,5).travel)

for(const mobile of [true,false]){
  const scene=new T.Scene(),jet=new T.Group(),camera=new T.PerspectiveCamera(),aspect=mobile?.46:1.78
  const fx=impact41(scene,jet,new T.DataTexture(),mobile)
  const meshes=fx.root.children.slice()
  assert.ok(meshes.length<=8,'bounded draw calls')
  assert.equal(fx.root.visible,false)
  let smoke=0
  for(const t of [.05,.31,.72,1.6,2.86]){
    fx.update(frame(t),c,camera,aspect)
    assert.equal(fx.root.visible,true)
    assert.ok(camera.matrixWorld.elements.every(Number.isFinite))
    assert.ok(camera.position.z>0)
    assert.equal(fx.root.position.z,0-impact.buildingHit.z)
    assert.equal(fx.root.position.y,impact.buildingHit.h)
    let shards=0
    for(const m of meshes){
      assert.ok(m.geometry.attributes.position.array.every(Number.isFinite))
      if(m.isInstancedMesh){
        assert.ok(m.instanceMatrix.array.every(Number.isFinite))
        shards+=m.count
      }
      if(m.renderOrder===2)smoke=Math.max(smoke,m.geometry.drawRange.count/6)
    }
    assert.ok(shards<=(mobile?66:138))
    if(t===.31)assert.ok(shards>40)
  }
  assert.ok(smoke>=15&&smoke<=(mobile?26:44))
  fx.reset()
  assert.equal(fx.root.visible,false)
  const taxi={...impact,v:6,groundSpeed:6,vs:0}
  fx.update(frame(.31,false,taxi),c,camera,aspect)
  assert.equal(meshes.find(m=>m.renderOrder===3).visible,false,'no fuel fire in a slow scrape')
  fx.reset()
  fx.update(frame(.1,true),c,camera,aspect)
  const still=camera.matrixWorld.clone()
  fx.update(frame(2.7,true),c,camera,aspect)
  assert.ok(camera.matrixWorld.equals(still),'reduced motion removes crane and camera shake')
  assert.equal(meshes.filter(m=>m.isInstancedMesh).reduce((a,m)=>a+m.count,0),8)
  assert.ok(fx.root.children.every((m,i)=>m===meshes[i]),'reuse on restart')
  fx.reset()
  assert.equal(fx.root.visible,false)
}
// Floating origin in the enroute renderer must move the camera, impact,
// aircraft and terrain by the same amount, even 300 km into the flight.
const flightZ=300000,elev=462
const cruise={...side,s:flightZ+5000+side.z,d:84000,z:side.z+flightZ,h:side.h+elev,
  buildingHit:{...side.buildingHit,z:flightZ,h:side.buildingHit.h+elev}}
const route={...c,sector:1,geo:{altitude:()=>elev}}
const rig=impact41(new T.Scene(),new T.Group(),new T.DataTexture(),false)
const cam=new T.PerspectiveCamera(),reference=new T.PerspectiveCamera()
for(const age of [.16,1.7,2.7]){
  const here=buildingPose41(impactFrame(cruise,age),route)
  const there=frame(age,false,side)
  rig.update(there,c,reference,1.78)
  rig.update(here,route,cam,1.78)
  assert.equal(here.s,here.z+5000)
  assert.ok(Math.abs(here.d+here.s-cruise.d-cruise.s)<1e-6)
  assert.ok(Math.abs(rig.root.position.z-there.z)<1e-6)
  assert.ok(Math.abs(rig.root.position.y-elev-side.buildingHit.h)<1e-6)
  assert.ok(Math.abs(cam.position.z-reference.position.z-there.z)<1e-6)
  assert.ok(Math.abs(cam.position.y-reference.position.y-elev)<1e-6)
  assert.ok(cam.quaternion.angleTo(reference.quaternion)<1e-6)
}
assert.equal(JSON.stringify(impact),saved,'no changes to collision outcome or score state')
console.log('Building impacts passed • swept wall, roof, glancing strike, gravity, dust-only, fire, mobile limits, enroute origin, reduced motion and reset')
