import test from 'node:test'
import assert from 'node:assert/strict'
import {start,step} from './public/flight.js'
import {hudsonFlight,hudsonReport,waterEntry42,riverHazard42,validHudson} from './public/hudson42.js'
import {validRun} from './functions/runs34.js'
import {describe,makeRun,rankable,scenarios,label} from './public/runs34.js'
import {missionEvent} from './public/radio34.js'
import {warning,gearWarning} from './public/alerts.js'
import {hudsonBoats42} from './public/hudsonBoats42.js'

const c=hudsonFlight()
function simulate({pull=1,at=10.67,duration=.75,gear=0,turn=0}={}){
  const f=start(c)
  let flare
  for(let i=0;!f.done&&i<10000;i++){
    if(f.h<=at && !flare)flare=f.t
    step(f,c,{x:f.t<Math.abs(turn)?Math.sign(turn):0,y:flare&&f.t-flare<duration?pull:0,
      gear,flaps:.5,throttle:100},1/60)
    if(!Number.isFinite(f.h+f.v+f.x+f.z))throw Error('Nonfinite motion')
  }
  assert.ok(f.done)
  return f
}
const envelope=f=>({...makeRun(describe(c),c,f),receipt:'ab'.repeat(16),scope:'stats'})
test('River mission is distinct, retrievable, gear up and unpowered',()=>{
  assert.ok(scenarios.includes('hudson'))
  assert.equal(label('hudson'),'Hudson Magic')
  const f=start(c)
  assert.deepEqual([f.power,f.gear,f.flaps],[0,0,.5])
  assert.equal(gearWarning(c,{...f,h:9}),false)
  assert.equal(warning(c,{...f,h:9,gear:1}),'RETRACT GEAR')
  assert.deepEqual([1,7,12].map(t=>missionEvent(c,{...f,t})[1][2]),['distress','ack','priority'])
  assert.equal(missionEvent(c,{...f,t:1,h:30}),undefined)
  assert.equal(describe(c).id,'hudson')
})
test('Keyboard and touch glide into a scored water landing without braking',()=>{
  for(const pull of [1,.73,.38,.31]){
    const f=simulate({pull}),b=envelope(f)
    assert.ok(f.ground&&validHudson(f)&&!f.crash)
    assert.equal(f.v,0)
    assert.ok(f.t>65&&f.t<92)
    assert.ok(b.score>620&&b.score<=1000)
    assert.ok(validRun(b)&&validRun({...b,scope:'anonymous'}))
    assert.equal(b.outcome,'success')
    assert.ok(rankable(b))
    assert.equal(validRun({...b,score:1001}),false)
    for(const m of [{entry42:-2},{course42:17},{gear:1},{touch:3},{ground:false},
      {contact:{...b.m.contact,sink:900}}])
      assert.equal(validRun({...b,m:{...b.m,...m}}),false)
  }
})
test('No input and gear-down cannot be mistaken for a ranked landing',()=>{
  for(const f of [simulate({pull:0}),simulate({gear:1})]){
    const b=envelope(f)
    assert.equal(f.crash,'Water impact')
    assert.equal(hudsonReport(f).score,0)
    assert.equal(b.outcome,'crash')
    assert.ok(validRun(b)&&!rankable(b))
    assert.equal(validRun({...b,scope:'anonymous'}),false)
  }
})
test('Water entry checks bank, pitch, energy and vessel clearance',()=>{
  const f={v:140,gear:0,roll:2,vs:-1.5,attitude:5,heading:0}
  assert.equal(waterEntry42(f),'')
  for(const delta of [{heading:-16},{roll:9},{v:170},{stall:true},{attitude:1},{vs:-4.4}]){
    assert.ok(waterEntry42({...f,...delta}))
  }
  for(const b of hudsonBoats42){
    assert.equal(riverHazard42(b.x,1,-b.z,0),'Vessel strike')
    assert.equal(riverHazard42(b.x,70,-b.z,0),'')
  }
  assert.equal(riverHazard42(660,235,0,0),'')
  assert.equal(riverHazard42(656,2,0,0),'Shoreline strike')
})
test('Near-water instructions take priority over noncritical course correction',()=>{
  for(const x of [-239,227]){
    const hud={}
    c.sortie.hud(c,{...start(c),h:10,x},(k,v)=>hud[k]=v,'',true)
    assert.match(hud.airPrompt,/PULL/)
  }
})
test('The simulated water entry can be replayed deterministically',()=>{
  const f=simulate()
  assert.deepEqual(simulate().contact,f.contact)
  assert.ok(f.touch>40&&f.t-f.touch>7&&f.hullDrop>2)
  assert.ok(f.z>f.contact.td)
})
