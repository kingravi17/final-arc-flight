import test from 'node:test'
import assert from 'node:assert/strict'
import { start, step, wrapHeading, daily } from './public/flight.js'
import { sortieFlight } from './public/sorties26.js'
import { gearWarning, warning } from './public/alerts.js'
import { alertId } from './public/radio.js'
import { enroute } from './public/enroute.js'
import ports from './public/ports.js'

const changi = ports.find(a=>a.id==='SIN')
const airport = (aircraft, options={}) => ({
  ...daily('2026-12-26'), a:changi, aircraft, cross:0, head:0, gust:0, offset:0, ...options,
})
function rig(c) {
  const f=start(c)
  const fly=(seconds,x=0,y=0,opts={})=>{
    for(let i=0;i<Math.round(seconds*60)&&!f.done;i++)
      step(f,c,{x,y,throttle:48,gear:1,flaps:1,...opts},1/60)
  }
  return {f,fly}
}

test('Singapore release on either side of the old 8 degree boundary is continuous',()=>{
  for(const aircraft of [0,1,2]) {
    const cross = frames=>{
      const {f,fly}=rig({...sortieFlight('wave'),aircraft})
      fly(frames/60,1)
      while(f.z < -1050 && !f.done && f.t < 22)fly(1/60)
      assert.ok(f.z >= -1050)
      return f.x
    }
    assert.ok(Math.abs(cross(168)-cross(170))<6)
  }
})

test('Symmetric bank, rollout, fine control and reversal on all transports',()=>{
  for(const aircraft of [0,1,2])for(const magnitude of [.04,.18,.38,.7,1]){
    const sides=[-1,1].map(sign=>{
      const {f,fly}=rig(airport(aircraft))
      fly(4,sign*magnitude)
      const first=f.heading
      fly(4,sign*magnitude)
      assert.ok(sign*(f.heading-first)>magnitude*12)
      if(magnitude===1)assert.ok(sign*f.roll>40)
      const angle=f.heading
      fly(3)
      assert.ok(Math.abs(f.roll)<.3)
      assert.ok(sign*(f.heading-angle)>-.1)
      fly(3,-sign*magnitude)
      assert.ok(sign*f.roll < -magnitude*24)
      return f
    })
    assert.ok(Math.abs(sides[0].x+sides[1].x)<1e-6)
    assert.ok(Math.abs(sides[0].h-sides[1].h)<1e-6)
  }
})

test('A second same-side input never commands a sustained turn the other way',()=>{
  for(const aircraft of [0,1,2])for(const sign of [-1,1]){
    for(const value of [.05,.18,.38]){
      const {f,fly}=rig(airport(aircraft))
      fly(2.42,sign)
      fly(.23)
      fly(1,sign*value)
      const h=f.heading
      fly(1.5,sign*value)
      assert.ok(sign*wrapHeading(f.heading-h)>0 && sign*f.roll>0)
    }
  }
})

test('Small changes around 80% back stick do not trigger a full stall input',()=>{
  for(const ac of [0,1,2]){
    const trials=[.8,.801].map(pressure=>{
      const {f,fly}=rig(airport(ac))
      fly(10,0,pressure)
      assert.ok(!f.done && !f.stall)
      return f
    })
    assert.ok(Math.abs(trials[0].h-trials[1].h)<1)
    assert.ok(Math.abs(trials[0].vs-trials[1].vs)<.15)
  }
})

test('Gear alert uses terrain or deck clearance and requires full extension',()=>{
  const c=airport(0)
  const f={...start(c),gear:0,h:151,vs:-3,vz:70}
  assert.equal(alertId(warning(c,f)),5)
  assert.equal(gearWarning(c,{...f,h:155}),false)
  assert.ok(gearWarning(c,{...f,h:415,clearance:148}))
  assert.ok(gearWarning({...c,carrier:true},{...f,h:155,deck:5}))
  assert.equal(gearWarning(c,{...f,ground:true}),false)
  assert.equal(gearWarning({...c,takeoff:true},{...f,vs:5}),false)
  assert.equal(gearWarning(sortieFlight('scan'),f),false)
  assert.match(warning(c,{...f,stall:true}),/STALL/)
  for(let i=0;i<300;i++){
    assert.ok(gearWarning(c,f))
    step(f,c,{x:0,y:0,throttle:48,gear:1,flaps:1},1/60)
  }
  assert.equal(gearWarning(c,f),false)
  Object.assign(f,{h:.001,z:180,x:0,vs:-1.4,gear:.993})
  step(f,c,{x:0,y:0,throttle:48,gear:1,flaps:1},1/60)
  assert.equal(f.crash,'Gear up')
})

test('Flap motion affects both the takeoff roll and the flight envelope',()=>{
  for(const takeoff of [false,true]){
    const [clean,dirty]=[0,1].map(flaps=>{
      const {f,fly}=rig(airport(1,{takeoff}))
      fly(9,0,0,{flaps,throttle:takeoff?100:48})
      assert.equal(f.flaps,flaps)
      return f
    })
    if(takeoff)assert.ok(clean.groundSpeed > dirty.groundSpeed)
    else assert.ok(clean.stallSpeed>dirty.stallSpeed && clean.h<dirty.h)
  }
})

test('Manual cruise selections persist across the automatic gear/flap schedule',()=>{
  const c=airport(2,{sector:1,route:{from:changi,to:changi,cruise:2000},geo:{altitude:()=>0}})
  const f={...start(c),selectedGear:1,selectedFlaps:.5,gear:0,flaps:0,
    h:2000,s:45000,d:45000,v:210,vz:119,vx:0,vs:0}
  const u={x:0,y:0,throttle:46}
  for(let i=0;i<360;i++)enroute(f,c,u,1/60)
  assert.equal(f.gear,1)
  assert.equal(f.flaps,.5)
  assert.ok(f.v<210)
  f.selectedGear=f.selectedFlaps=undefined
  for(let i=0;i<360;i++)enroute(f,c,u,1/60)
  assert.equal(f.gear,0)
  assert.equal(f.flaps,0)
})
