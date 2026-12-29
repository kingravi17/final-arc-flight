import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from './public/three.js'
import {daily,start,step,clamp} from './public/flight.js'
import {loadSite} from './public/geography.js'
import {sceneKey} from './public/render.js'
import {advice50,arrival50,entry50,house50,path50,valleyGates50} from './public/leh50.js'
import ports from './public/ports.js'

const a=ports.find(a=>a.id==='IXL')
const {fetch,document}=globalThis
let geo
try {
  globalThis.document={}
  globalThis.fetch=async url=>new Response(readFileSync(url))
  geo=await loadSite(a)
} finally {
  globalThis.fetch=fetch
  if(document===undefined)delete globalThis.document
  else globalThis.document=document
}
const base={...daily('2026-12-29'),practice:true,a,geo,leh50:'guided',hard:false,
  time:'Day',vis:'Clear',cross:0,head:0,gust:0,wet:false,target:1600}
const realistic={real:true,manual:true,temp:15,qnh:1013,load:100}
const degrees=180/Math.PI

test('Leh valley entry is optional and cannot move a ranked start or a different mission',()=>{
  assert.equal(arrival50(base),true)
  for(const opts of [{practice:false},{a:ports[0]},{takeoff:true},{route:{}},{city45:true},
    {mission:'test'},{sortie:{}},{carrier:true},{gates:[]},{guided:true},{flareDrill:true},
    {leh50:'straight'},{leh50:undefined}])assert.ok(!arrival50({...base,...opts}))
  for(const opts of [{practice:false},{sortie:{}},{takeoff:true},{leh50:'straight'}]){
    const c={...base,...opts}
    assert.deepEqual(start(c),start({...c,leh50:undefined}))
  }
  assert.equal(start({...base,leh50:'straight'}).z,-4550)
  assert.deepEqual(start({...base,leh50:'visual'}),start(base))
})

test('Leh gate centres and sight line clear the shipped valley elevation grid',()=>{
  assert.ok(geo?.twin44)
  assert.ok(entry50.remaining>7800&&entry50.remaining<7900)
  assert.ok(entry50.x<-1900)
  assert.equal(path50(-3880).x,0)
  let prev=entry50
  for(let z=entry50.z+5;z<=-2900;z+=5){
    const p=path50(z)
    assert.ok(p.x>=prev.x&&p.angle<=prev.angle)
    assert.ok(Math.abs(prev.remaining-p.remaining-Math.hypot(p.x-prev.x,5))<.002)
    assert.ok(p.h-geo.altitude(p.x,z)>150)
    prev=p
  }
  const look=path50(-5560), h=geo.altitude(house50.x,house50.z)+15
  for(let s=0;s<1;s+=.01){
    const x=look.x+s*(house50.x-look.x),z=look.z+s*(house50.z-look.z)
    assert.ok(geo.altitude(x,z)<look.h+s*(h-look.h))
  }
})

test('Leh ground track compensates wind while the indicated entry speed stays trimmed',()=>{
  for(const mode of [{},{manual:true},realistic])for(const cross of [-20,0,20]){
    const c={...base,...mode,cross,head:10},f=start(c)
    assert.ok(Math.abs(Math.atan2(f.vx,f.vz)*degrees-33)<1e-6)
    assert.equal(f.gear,0)
    assert.ok(Math.abs(Math.atan2(-f.vs,Math.hypot(f.vx,f.vz))*degrees-3)<1e-6)
    const ref=f.v
    step(f,c,{x:0,y:0,gear:0,flaps:1,throttle:f.power},1/60)
    assert.ok(Math.abs(f.v-ref)<.1)
  }
})

test('Leh guide gates fade with distance, yield to normal final guidance and never enter scoring',()=>{
  const scene=new T.Scene(),visual={...base,leh50:'visual'}
  assert.notEqual(sceneKey(visual),sceneKey(base))
  assert.equal(valleyGates50(T,scene,visual),undefined)
  assert.equal(scene.children.length,0)
  const update=valleyGates50(T,scene,base),f=start(base)
  const shown=()=>scene.children.filter(o=>o.visible)
  assert.match(advice50(base,f).course,/^101° .*TURN IN 3\.15 km$/)
  update(f,false)
  assert.equal(shown().length,2)
  assert.ok(shown().every(m=>m.name==='Leh valley guide'&&m.material.depthTest&&!m.material.depthWrite))
  assert.match(advice50(base,{...f,...path50(-5500)}).prompt,/RED ROOF/)
  update(path50(-5400),false)
  assert.ok(shown().some(m=>m.name==='Leh roof pointer'&&m.material.uniforms.weight50.value>.5))
  assert.ok(shown().some(m=>m.material.uniforms.style50.value===1))
  update(f,true)
  assert.equal(shown().length,0)
  update({...f,ground:true},false)
  assert.equal(shown().length,0)
  assert.equal(advice50(visual,f).prompt,undefined)
  assert.equal(advice50(base,{...f,z:-2800,x:0}),null)
  assert.equal(advice50(base,{...f,x:f.x+980}),null)
  assert.equal(base.gates,undefined)
})

// Drive the same controls used in play. Never teleport, steer the velocity
// directly, or suppress collisions. In assisted mode steer from 15 Hz HUD cues
// to final. Realistic mode needs opposing rate inputs and active speed trim.
for(const [name,opts] of [
  ['assisted',{gust:undefined}],['regional',{aircraft:1}],['heavy',{aircraft:2}],
  ['crosswind left',{cross:-7,head:4}],['crosswind right',{cross:7,head:4}],
  ['realistic',realistic],
])test('Leh approach, landing and full stop, '+name,()=>{
  const c={...base,...opts},f=start(c),u={x:0,y:0,gear:1,flaps:1,throttle:48}
  const cues=new Set()
  let cue='',touch=0,peak=0
  for(let i=0;i<60*155&&!f.done;i++){
    const r=path50(f.z)
    if(i%4===0){cue=advice50(c,f)?.prompt??'';cues.add(cue)}
    if(f.z<-2900){
      assert.ok(Math.abs(f.x-r.x)<55)
      assert.ok(f.clearance>140)
      peak=Math.max(peak,-f.roll)
    }
    const target=path50(f.z+Math.max(320,f.vz*5))
    const aim=Math.atan2(target.x-f.x,target.z-f.z)
    const track=Math.atan2(f.vx,f.vz)
    const bank=Math.atan2(2*Math.hypot(f.vx,f.vz)*Math.sin(aim-track),9.80665*5)*degrees
    if(c.real){
      u.x=clamp((bank-(f.bankTrim||0))/6,-1,1)
      const depth=f.h-(f.z>0?(300-f.z)*.05241:r.h)
      const vs=f.h<9?-1.7:-f.groundSpeed*.514444*.05241-clamp(depth*.13,-2,2)
      u.y=clamp((vs-f.vs)*.34-f.pitchRate*.22,-1,1)
      u.throttle=f.h<9||f.contact?0:clamp(f.gearPower+(f.speedBug-f.v)*6,0,100)
    }else{
      u.x=f.z>=-2900?clamp(bank/30,-1,1):cue.includes('←')?-.76:cue.includes('→')?.76:0
      if(f.h<5&&!f.ground){u.y=.30;u.throttle=0}
    }
    if(f.z>340)u.brake=true
    step(f,c,u,1/60)
    if(f.contact&&!touch)touch=f.t
  }
  assert.ok(cues.has('RED ROOF · LEFT AHEAD'))
  assert.ok(peak>20&&peak<37)
  assert.ok(f.done&&f.ground&&!f.crash,f.crash)
  assert.ok(touch>85&&touch<110)
  assert.ok(f.contact.td>0&&f.contact.td<600)
  assert.ok(Math.abs(f.contact.offset)<10)
  assert.ok(f.z<c.a.len)
})
