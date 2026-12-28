import test from 'node:test'
import assert from 'node:assert/strict'
import {fleet,obstacles} from './public/fleet.js'
import {daily,start,step,measure,grade} from './public/flight.js'
import {collisionPose,registerGeneric,runwayClearance} from './public/collision41.js'
import {city38} from './public/scene38.js'
import {loadSite} from './public/geography.js'
import ports from './public/ports.js'

const pose=(x,z,h=10)=>({x,h,z,gear:0,attitude:0,roll:0,heading:0})
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-5,actual+' vs '+expected)
const controls={x:0,y:0,throttle:48,gear:0,flaps:1}

test('Daily and practice physics stop at the first facade before the ground logic',()=>{
  for(const practice of [false,true])for(const real of [false,true]){
    const index=obstacles()
    index.add(250,0,9,.1,20,0,null,0)
    const c={...daily('2026-12-29'),practice,real,cross:0,head:0,qnh:1013,temp:17,load:100,
      geo:{altitude:()=>0,roof:index.roof}}
    const f=Object.assign(start(c),pose(250,-20.4,6),{vx:0,vz:72,vs:0})
    step(f,c,controls,1/60)
    assert.equal(f.crash,'Obstacle impact')
    assert.ok(f.done&&!f.contact)
    assert.ok(f.z>-20.4&&f.z< -19.6)
    near(f.buildingHit.z,-.05)
    near(f.buildingHit.nz,-1)
    near(f.buildingHit.ny,0)
    assert.equal(grade(c,measure(f)).score,0)
    const stopped=f.z
    step(f,c,controls,1/60)
    assert.equal(f.z,stopped)
  }
})

test('Continuous sweep cannot tunnel through narrow walls, even outside the old index',()=>{
  for(const side of [-1,1]){
    const x=side*4700,z=6290,index=obstacles()
    index.add(x,z+40,27,1,18)
    index.add(x,z,32,.07,20)
    const hit=index.sweep(pose(x,z-160),pose(x,z+160),fleet[0])
    near(hit.z,z-.035)
    near(hit.nz,-1)
    assert.ok(hit.t>.43&&hit.t<.45)
    assert.equal(index.roof(x,z),20)
    assert.equal(index.sweep(pose(x,z-160,20),pose(x,z+160,20),fleet[0]),undefined)
  }
})

test('Scale, bank, sweepback and yaw determine wingtip strikes',()=>{
  const index=obstacles()
  index.add(17.25,0,1.2,1,20)
  const fly=(profile,roll=0)=>index.sweep({...pose(0,-60,20),roll},{...pose(0,60,20),roll},profile)
  assert.equal(fly(fleet[0]),undefined)
  assert.equal(fly(fleet[1],30),undefined)
  assert.equal(fly(fleet[0],-30),undefined)
  const hit=fly(fleet[0],30)
  assert.ok(hit.t>.5&&hit.t<.57&&hit.x>15&&hit.h<20)
  const side=obstacles()
  side.add(0,-16,1,1,20)
  assert.ok(side.sweep({...pose(-60,0),heading:90},{...pose(60,0),heading:90},fleet[0]))
})

test('Roof and underside contacts honor local elevation and deployed wheels',()=>{
  const index=obstacles()
  index.add(0,0,80,80,112,0,null,100)
  const above=pose(0,0,130),below=pose(0,0,108)
  const up=index.sweep(above,below,fleet[0])
  const down=index.sweep({...above,gear:1},{...below,gear:1},fleet[0])
  assert.ok(up.t>down.t)
  near(down.h,112)
  near(down.ny,1)
  near(down.t,(130+.33-112)/22)
  assert.equal(index.sweep(pose(0,-80,85),pose(0,80,85),fleet[0]),undefined)
  const underside=index.sweep(pose(0,0,80),pose(0,0,104),fleet[0])
  near(underside.h,100)
  near(underside.ny,-1)
})

test('Concave courtyards and gaps between procedural buildings remain clear',()=>{
  const index=obstacles()
  const p=[-80,-80,80,-80,80,80,40,80,40,-40,-40,-40,-40,80,-80,80]
  index.add(0,0,160,160,28,0,p,0)
  assert.equal(index.sweep(pose(0,140),pose(0,0),fleet[2]),undefined)
  near(index.sweep(pose(0,140),pose(0,-90),fleet[2]).z,-40)
  const c={a:{id:'offline'}}
  registerGeneric(c.a,[[39,0,0,20,20,30,0,Math.PI/4]],[[-40,0,0,20,20,30]])
  const f=pose(0,-110),g=pose(0,110)
  assert.equal(collisionPose(f,c).sweep(f,g,fleet[0]),undefined)
  const hit=collisionPose(f,c).sweep(pose(39,-110),pose(39,110),fleet[1])
  near(Math.abs(hit.nx),Math.SQRT1_2)
  near(hit.nz,-Math.SQRT1_2)
  assert.equal(collisionPose(f,{...c,sector:1}),undefined)
  assert.equal(collisionPose(f,{...c,carrier:true}),undefined)
})

test('Mapped 3D mesh and headless survey agree on footprint, floor and height',()=>{
  const c=daily('2026-12-29'),p=[4100,6100,4150,6100,4150,6140,4100,6140]
  const geo={altitude:()=>34,detail38:{buildings:[[2000,22,p,'industrial',false]]}}
  c.geo=geo
  const a=pose(4125,6020,45),b=pose(4125,6300,45)
  const surveyHit=collisionPose(a,c).sweep(a,b,fleet[0])
  const index=obstacles()
  const mesh=city38(geo,runwayClearance([[0,0,0,0,c.a.len]]),index,()=>{})
  assert.equal(mesh.records.length,1)
  geo.roof=index.roof
  const liveHit=collisionPose(a,c).sweep(a,b,fleet[0])
  near(liveHit.z,6100)
  near(geo.roof(4125,6120),56)
  assert.deepEqual(liveHit,surveyHit)
  mesh.mesh.dispose()
})

test('Every supplied airport keeps its primary runway clear for the widest jet',async()=>{
  for(const a of ports){
    const geo=await loadSite(a)
    assert.ok(geo?.osm?.buildings?.length,a.id)
    const f={...pose(0,-30,0),gear:1}
    const to={...f,z:a.len+30}
    assert.equal(collisionPose(f,{a,geo}).sweep(f,to,fleet[2]),undefined,a.id)
  }
})
