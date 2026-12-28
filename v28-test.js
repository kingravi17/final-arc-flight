import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {serviceLanes28,populate28,region28,registerInfill28,districtLimits28} from './public/district28.js'
import {carrierStart,carrierStep,carrierCue,carrierGrade} from './public/carrier.js'
import {flightMarker28} from './public/carrierView.js'
import {dispatch,missions} from './public/missions.js'
import {handling28} from './graphics/Handling28.mjs'
const day=dispatch(missions.find(m=>m.options.operation==='carrier'),3,false)
const direct={...day,directBank:true}
const dt=1/60

test('District artwork matches the verified GPU sources, including the smaller touch image',()=>{
  const data=JSON.parse(readFileSync('graphics/render28.json'))
  for(const [i,file] of ['district28.webp','district28-1.webp'].entries()){
    const bytes=readFileSync('public/'+file)
    assert.equal(createHash('sha256').update(bytes).digest('hex'),data.files[file].sha256)
    assert.ok(bytes.length<[1000000,330000][i])
  }
  for(const [id,time,row] of [['BOM','Day',0],['DXB','Day',1],['INN','Dusk',2],['DEL','Night',3]]){
    assert.equal(region28({a:{id},time}),row)
  }
})
test('Service roads use the same projected layout on each visit. Curved connectors and turning pockets vary with location',()=>{
  const cols=Array.from({length:8},(_,i)=>({x:i*128,dx:128,
    streets:Array.from({length:8},(_,j)=>({y:j*128,dy:128,a:i%3===0?10:5}))}))
  const paths=serviceLanes28(cols,22)
  assert.deepEqual(paths,serviceLanes28(cols,22))
  assert.notDeepEqual(paths,serviceLanes28(cols,13))
  assert.equal(new Set(paths.map(p=>p.at(-1))).size,4)
  for(const [x,y,a,b,u,v,X,Y,width,kind] of paths){
    assert.ok(width>2&&width<10)
    assert.ok(kind<2?a!==u:b!==v)
    if(kind===3)assert.ok(Math.abs(X-x)<105)
    assert.ok([x,y,a,b,u,v,X,Y].every(Number.isFinite))
  }
})
test('The distant lots never use water, reserved land or an occupied location. They each get a collision volume',()=>{
  const c={a:{id:'BOM',len:3445},geo:{ground:x=>x>0?7:4,altitude:()=>6,cover:true}}
  const data=[],batches=[]
  const count=populate28(c,data,{safe:(x,z)=>z<0,occupied:(x,z)=>z< -6200,
    dryFoundation:(x,z)=>x> -6000,colors:[0x787777]})
  assert.ok(count>450 && count<=districtLimits28(c.a.id)[0])
  registerInfill28({add:(...a)=>batches.push(a)},[['original'],...data],1)
  assert.equal(batches.length,count)
  for(let j=0;j<count;j++){
    const [x,z,y,w,h,d,,turn]=data[j]
    assert.ok(x< -1480&&z<0&&z>=-6200&&x> -6000)
    assert.deepEqual(batches[j],[x,z,w,d,y+h,turn])
  }
})
test('A held partial roll keeps turning without a pause, then releases on course or reverses',()=>{
  for(const mode of [false,true])for(const dir of [-1,1]){
    for(const strength of [.25,.38,.5,.75]){
      const held=handling28('carrier',dir*strength,12,73,60,12,12,mode)
      assert.equal(held.stationary,0)
      assert.ok(dir*held.heading>strength*49)
      const levels=handling28('carrier',dir*strength,14,73,60,6,14,mode)
      assert.ok(Math.abs(levels.trace.at(-1)[2])<.5)
      assert.ok(Math.abs(levels.trace.at(-1)[1]-levels.trace[7][1])<1)
    }
    const reverse=handling28('carrier',dir*.5,22,73,60,22,10,mode)
    assert.ok(reverse.peakReverse>28)
  }
})
test('High bank turns can continue past the ship and the compass wrap, without the marker pegging to the glass',()=>{
  for(const dir of [-1,1]){
    const held=handling28('carrier',dir,55,90,60,55,55,true)
    assert.ok(dir*held.heading>410)
    assert.ok(!held.ended)
    for(const deg of [90,135,179.9,180,180.1,220,270,360,494]){
      const angle=deg*dir*Math.PI/180
      const marker=flightMarker28({vx:70*Math.sin(angle),vz:70*Math.cos(angle),vs:0,attitude:8.6,roll:dir*48},angle-2*dir*Math.PI)
      assert.ok(Math.hypot(marker.x,marker.y)<1e-6)
    }
  }
  const f=carrierStart(direct)
  Object.assign(f,{bankCommand:true,x:3650,vx:70,vz:5,z:-1500})
  carrierStep(f,direct,{throttle:85},dt)
  assert.ok(f.circuit28&&!f.done)
})
test('An extra tenth of a second across the old assisted handoff does not produce a heading jump',()=>{
  for(const dir of [-1,1]){
    const trajectory=[3.0,3.1,3.2,3.3,3.4].map(release=>handling28('carrier',dir,10,73,60,release).heading)
    for(let i=1;i<trajectory.length;i++)assert.ok(Math.abs(trajectory[i]-trajectory[i-1])<3.7,JSON.stringify(trajectory))
  }
})
test('Direct bank responds consistently across frame rates. A light correction can arrest on a wire.',()=>{
  const rows=[30,60,120].map(hz=>handling28('carrier',.5,12,73,hz,6,12,true))
  assert.deepEqual(rows[0].trace,rows[2].trace)
  assert.deepEqual(rows[1].trace,rows[2].trace)
  const f=carrierStart(direct)
  for(let i=0;i<4400&&!f.done;i++)carrierStep(f,direct,{x:i>=60&&i<66?1:0,gear:1,throttle:f.wire?0:57},dt)
  assert.ok(f.wire && carrierGrade(f).score>800)
})
test('Direct guidance allows time to release. Delayed cue followers can finish the daylight landing.',()=>{
  for(const travel of [.2,.5,1])for(const lag of [0,15,21]){
    const f=carrierStart(direct),q=[]
    let changes=0,last=''
    for(let j=0;j<4800&&!f.done;j++){
      const cue=carrierCue(f)
      if(cue!==last){changes++;last=cue}
      q.push(cue==='NUDGE RIGHT'?travel:cue==='NUDGE LEFT'?-travel:0)
      carrierStep(f,direct,{x:q.length>lag?q.shift():0,gear:1,throttle:f.wire?0:57},dt)
    }
    assert.ok(f.wire && changes<26,JSON.stringify({travel,lag,changes,wire:f.wire}))
  }
})


test('Power-on assisted turns roll out gently instead of commanding a full counterbank after release',()=>{
  for(const sign of [1,-1])for(const fps of [30,60,120]){
    const f=carrierStart(day)
    for(let i=0;i<8*fps;i++){
      const t=i/fps
      carrierStep(f,day,{x:t<3.2?sign:0,throttle:73},1/fps)
      if(t>=3.2)assert.ok(sign*f.roll>-9,'involuntary counterbank '+f.roll)
    }
    assert.ok(Math.abs(f.roll)<2 && f.yaw*sign>10)
  }
})
test('Carrier circuits and recaptured finals can continue past the former timer while fuel lasts',()=>{
  for (const mode of [direct,day]){
    const f=carrierStart(mode),end=mode.directBank?210:120
    Object.assign(f,{t:end-1,circuit28:true,z:-7550})
    carrierStep(f,mode,{throttle:57},dt)
    assert.ok(!f.done && f.circuit28)
    f.z=-4200
    carrierStep(f,mode,{throttle:57},dt)
    assert.ok(!f.done && !f.circuit28)
    for(let i=0;i<64;i++)carrierStep(f,mode,{throttle:57},dt)
    assert.ok(!f.done && !f.failed && f.fuelKg < f.startFuelKg && f.t > end)
  }
})

test('An extended turn in storm does not command a hard correction on release, even at approach thrust',()=>{
  const storm=dispatch(missions.find(m=>m.options.operation==='storm'),3,true)
  for (const directBank of [false,true])for(const sign of [1,-1]){
    const c={...storm,directBank},f=carrierStart(c)
    for(let i=0;i<8*60;i++){
      carrierStep(f,c,{x:i<192?sign:0,throttle:57},1/60)
      if(i>=192)assert.ok(f.roll*sign>-14,'involuntary storm correction '+f.roll)
    }
  }
})
test('On top of the wire the rapidly changing bearing does not call for an extra bank',()=>{
  const f=carrierStart(direct)
  Object.assign(f,{z:69,gear:1,deckBearing:-82,lineCue:0,x:3,t:59})
  assert.equal(carrierCue(f),'HOLD · NO FLARE')
})
