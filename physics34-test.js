import test from 'node:test'
import assert from 'node:assert/strict'
import {start,step,daily,runwayGuide,manualRollout,grade,measure,wrapHeading} from './public/flight.js'
import {plan,initRoute,routeStep} from './public/route.js'
import {routeSurface} from './public/earth.js'
import {fuelState,burnFuel} from './public/fuel34.js'
import {advisory} from './public/realistic.js'
import {reserveFlight} from './public/reserve33.js'
import {missions,dispatch} from './public/missions.js'
import {loadSite} from './public/geography.js'
import {fringeGrid,followTerrain,trackTower} from './public/diversion34.js'
import * as T from './public/three.js'
import ports from './public/ports.js'

const base={...daily('2026-12-26'),a:ports[0],offset:0,cross:0,head:0,gust:0,wet:false,aircraft:0}
const dt=1/60
const pilot={x:0,y:0,throttle:48}
function fly(c,input,seconds=125) {
  const f=start(c)
  for(let i=0;!f.done && i<seconds*60;i++)step(f,c,input(f),dt)
  return f
}
const naval=dispatch(missions.find(m=>m.options.operation==='carrier'),3,false)

test('Ordinary approaches start clean. Gear only travels on command and must lock before contact',()=>{
  for(const aircraft of [0,1,2]) {
    const c={...base,aircraft}
    assert.equal(start(c).gear,0)
    assert.equal(start({...c,real:true,manual:true,load:100,temp:15,qnh:1013}).gear,0)
    const up=fly(c,()=>pilot)
    assert.equal(up.crash,'Gear up')
    assert.equal(grade(c,measure(up)).score,0)
    const down=fly(c,f=>({...pilot,gear:f.h<=150?1:0,throttle:f.ground?0:48,brake:f.ground}))
    assert.ok(down.done && down.gear===1 && down.contact && !down.crash && down.v===0)
    assert.ok(grade(c,measure(down)).score>0)
  }
  const short=start(base)
  Object.assign(short,{z:100,h:2})
  step(short,base,{...pilot,gear:1},1)
  assert.ok(short.gear<.25 && short.crash==='Gear up')
})

test('Realistic extension shows landing trim without moving the lever or overriding warnings',()=>{
  const c={...base,manual:true,real:true,load:100,temp:15,qnh:1013}, f=start(c)
  const before=f.power
  f.gear=1
  f.armed=true
  assert.equal(advisory(f,c,'ALIGN'),'THRUST · '+Math.round(f.gearPower)+'%')
  assert.equal(f.power,before)
  for(const cue of ['500 FT','SINK RATE','TERRAIN · PULL UP','WIND SHEAR','STALL · NOSE DOWN'])
    assert.equal(advisory(f,c,cue),cue)
  f.fuelOut=true
  assert.equal(advisory(f,c,'GLIDE'),'GLIDE')
})

test('A diversion over lower terrain can fly below runway elevation, but cannot enter through a cliff',()=>{
  const c={...base,geo:{ground:()=>7,altitude:()=>-80},a:{...base.a,elev:300}}
  const f=start(c)
  Object.assign(f,{gear:1,z:-50,h:-20})
  step(f,c,pilot,dt)
  assert.ok(!f.done && f.h<0)
  f.z=-.1
  step(f,c,pilot,dt)
  assert.equal(f.crash,'Terrain strike')
})

test('Takeoff, flare lesson and preset rescue scenarios retain their configured wheels',()=>{
  for(const c of [{...base,takeoff:true},{...base,flareDrill:true},reserveFlight()])
    assert.equal(start(c).gear,1)
  assert.ok(!manualRollout(reserveFlight()))
  assert.ok(manualRollout(base) && manualRollout({...base,real:true}) && manualRollout(naval))
})

test('Manual rollout retains commanded thrust. Reverse needs idle and takes time to spool',()=>{
  for(const real of [false,true]){
    const c={...base,real,manual:real,load:100,temp:15,qnh:1013}
    const roll=throttle=>{
      const f=start(c)
      Object.assign(f,{gear:1,ground:true,contact:{td:260},touch:0,z:260,h:0,v:120,
        vx:0,vz:61.73328,vs:0,attitude:1,pitch:1,armed:true,revOn:true,spoiler:0,power:48})
      for(let i=0;i<180;i++)step(f,c,{...pilot,throttle,brake:true},dt)
      return f
    }
    const held=roll(78),idle=roll(0)
    assert.ok(held.power>68 && held.reverse===0 && held.z>idle.z && held.v>idle.v)
    assert.ok(idle.power<2 && idle.reverse>.9 && idle.reverse<1)
  }
})

test('Day carrier starts wheels-up. The fighter must deploy gear and still owns its lever across the wire',()=>{
  const approach=gear=>fly(naval,f=>({x:f.t<.995?1:0,y:0,gear:f.h<150?gear:0,throttle:57}))
  assert.equal(start(naval).gear,0)
  assert.equal(approach(0).crash,'Gear up')
  const trap=approach(1)
  assert.ok(trap.wire && !trap.crash && trap.done && trap.throttle===57 && trap.power===57)
})

test('Fuel consumption follows simulated seconds, spool state, afterburner and failed engines',()=>{
  const used=(c,power,dt,frames,extra={})=>{
    const f={...fuelState(c),power,...extra}
    for(let i=0;i<frames;i++)burnFuel(f,c,dt)
    return f.startFuelKg-f.fuelKg
  }
  const full=used(base,100,1,10)
  assert.ok(Math.abs(full-used(base,100,dt,600))<1e-8)
  assert.ok(Math.abs(full/2-used(base,100,1,10,{engineAt32:7}))<1e-8)
  assert.ok(full>used(base,48,1,10) && used(base,48,1,10)>used(base,0,1,10))
  assert.ok(used(naval,100,1,10)>2*full)
  assert.equal(used({...base,sortie:{powerOut:true}},100,1,10),0)
  const c={...base,fuelKg:1},f=start(c)
  const seen=new Set()
  for(let i=0;i<1200;i++){
    step(f,c,{...pilot,throttle:100},dt)
    if(f.fuelWarning)seen.add(f.fuelWarning)
  }
  assert.deepEqual([...seen],['LOW FUEL','FUEL CRITICAL','FUEL EMPTY'])
  assert.ok(f.fuelOut && !f.done && !f.crash && f.vs<0 && f.h<190)
  assert.equal(f.power+f.reverse+f.fuelKg+f.fuelFlow,0)
  assert.equal(fly(c,()=>({...pilot,throttle:100})).crash,'Water impact')
  const landed=start({...c,fuelKg:0})
  Object.assign(landed,{z:320,h:.02,gear:1})
  for(let i=0;!landed.done && i<3000;i++)step(landed,c,{...pilot,gear:1,brake:true},dt)
  assert.ok(landed.done && !landed.crash && landed.ground && landed.v===0)
})

test('Long manual diversions cross former bounds and remain steerable toward an outbound intercept',()=>{
  for(const sign of [-1,1]){
    const f=fly(base,f=>({x:f.t<40?sign:0,y:0,throttle:78}),200)
    assert.ok(!f.done && Math.abs(f.x)>9000 && f.z<-10500 && f.fuelPct>0 && f.fuelPct<30)
    const {distance,turn,bearing}=runwayGuide(base,f)
    assert.ok(distance>10000 && Math.abs(turn)<=180 && bearing>=0 && bearing<360)
    const before=f.heading
    for(let i=0;i<240;i++)step(f,base,{x:Math.sign(turn),y:0,throttle:78},dt)
    assert.ok(Math.sign(turn)*wrapHeading(f.heading-before)>1)
    Object.assign(f,{z:base.a.len+7000,x:0})
    step(f,base,pilot,dt)
    assert.ok(!f.done && !f.crash)
  }
  const c={...naval,fuelKg:.1},f=start(c)
  Object.assign(f,{x:18000,z:-12000,t:220,h:800})
  for(let i=0;i<120;i++)step(f,c,{...pilot,throttle:100},dt)
  assert.ok(f.circuit28 && f.fuelOut && f.power===0 && !f.done)
})

test('Route diversions retain NAV, fuel and pilot configuration across cruise and arrival',()=>{
  const r=plan(base.a,ports.find(p=>p.id==='JFK'))
  const c={...base,route:r,mission:'disconnect'}
  initRoute(c)
  const f=start(c)
  assert.ok(f.fuelKg>fuelState(base).fuelKg*10)
  c.sector=1
  c.geo=routeSurface(r)
  Object.assign(f,{x:71000,z:r.length/2,h:r.cruise,v:265,vx:0,vz:232,vs:0,heading:0,
    gear:0,flaps:0,power:46,attitude:3.4,rolling:false,ap:true})
  const u={...pilot,gear:0}
  routeStep(f,c,u,.25)
  assert.ok(!f.done && f.ap && f.fuelKg<f.startFuelKg && f.roll<0)
  f.fuelKg=.01
  for(let i=0;i<30;i++)routeStep(f,c,{...pilot,gear:0,throttle:100},.25)
  assert.ok(!f.ap && f.fuelOut && !f.done && f.vs<-8 && f.h<r.cruise-65)
  Object.assign(f,{x:0,h:360,z:r.length-11000,gear:0,v:140,vs:-3.55,vz:72})
  routeStep(f,c,u,dt)
  assert.ok(c.sector===2 && !f.done && f.gear===0 && f.power===0 && f.fuelOut)
  f.selectedGear=1
  routeStep(f,c,u,dt)
  assert.ok(f.gear>0)
})

test('Off-field terrain is deterministic, bounded, and collides at the rendered triangle height',async()=>{
  const a=ports.find(p=>p.id==='INN'),geo=await loadSite(a)
  assert.ok(geo?.extended34)
  const c={...base,a,geo},grid=fringeGrid(c)
  const f={x:19125,z:23300}
  const original=grid.positions
  const count=grid.advance(f)
  assert.ok(count>0 && count<=grid.indices.length)
  assert.equal(grid.advance(f),null)
  assert.equal(grid.updates,0)
  const h=geo.altitude(f.x,f.z)
  assert.ok(Number.isFinite(h) && h>1)
  const X=Math.floor(f.x/192)*192, Z=Math.floor(f.z/192)*192
  const sample=(x,z)=>{
    for(let k=0;k<original.length;k+=3)if(original[k]===x && original[k+2]===-z)return original[k+1]
    assert.fail('Missing lattice vertex')
  }
  const u=(f.x-X)/192,v=(f.z-Z)/192
  const meshHeight=(u+v>1 ? (u+v-1)*sample(X+192,Z+192) : (1-u-v)*sample(X,Z))+
    (u+v>1 ? 1-v : u)*sample(X+192,Z) + (u+v>1 ? 1-u : v)*sample(X,Z+192)
  assert.ok(Math.abs(meshHeight-h)<.001)
  grid.advance({...f,x:f.x+192})
  assert.ok(grid.updates<=117)
  for(const x of [211000,-120000,f.x])grid.advance({...f,x})
  assert.equal(grid.positions,original)
  assert.equal(geo.altitude(f.x,f.z),h)
  const aircraft=start(c)
  Object.assign(aircraft,{...f,h:h-25})
  step(aircraft,c,pilot,dt)
  assert.equal(aircraft.crash,'Terrain strike')
})

test('One reusable diversion mesh, no extra cruise draw, tower zoom stays within clipping range',()=>{
  const scene=new T.Scene(),follow=followTerrain(T,scene,base)
  follow({x:0,z:-4550})
  assert.equal(scene.children.length,0)
  for(const x of [59000,200000,-300000,430000])follow({x,z:10500})
  assert.equal(scene.children.length,1)
  follow({x:0,z:-3010})
  assert.equal(scene.children[0].visible,false)
  assert.equal(followTerrain(T,scene,{...base,sector:1}),undefined)
  const position=new T.Vector3(132,45,-490)
  const jet=new T.Vector3(0,240,4550)
  trackTower(position,jet,5400)
  assert.deepEqual(position.toArray(),[132,45,-490])
  jet.set(240000,3000,-29000)
  trackTower(position,jet)
  assert.ok(position.distanceTo(jet)<6300 && position.y>jet.y)
})
