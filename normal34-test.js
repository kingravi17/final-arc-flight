import test from 'node:test'
import assert from 'node:assert/strict'
import {day,daily,start,step,clamp} from './public/flight.js'
import {dispatch,missions,progress} from './public/missions.js'
import {initial} from './public/realistic.js'
import {airframe} from './public/fleet.js'
import {describe,makeRun} from './public/runs34.js'
import {validRun} from './functions/runs34.js'
import ports from './public/ports.js'

const receipt='a'.repeat(32)
function check(c,f,stamp=Date.now()){
  const row=makeRun(describe(c,stamp),c,f)
  const body=JSON.parse(JSON.stringify({...row,receipt,scope:'stats'}))
  assert.equal(body.outcome,'success',JSON.stringify(body))
  assert.ok(validRun(body),JSON.stringify(body))
  assert.equal(validRun({...body,scope:'anonymous'}),!c.practice||!!c.mission,body.id)
  assert.ok(!validRun({...body,score:body.score===1000?999:body.score+1}),body.id)
  assert.ok(!('name' in body || 'device' in body || 'country' in body))
  return body
}

test('One daily cycle of successful flights is individually accepted and rescored without a name',()=>{
  const airports=new Set()
  for(let i=1;i<=ports.length;i++){
    const c=daily(day(-i)),f=start(c)
    const stamp=Date.parse(c.date)+3600000
    for(let frame=0;!f.done && frame<120*60;frame++){
      const x=f.ground?0:clamp(-f.x*.035-(f.yaw+c.cross*.075)*.19,-1,1)
      const y=f.h>12?clamp(((300-f.z)*.0524-f.h)*.025,-.18,.18):0
      step(f,c,{x,y,gear:f.t>=10?1:0,throttle:f.ground?0:48,brake:f.ground},1/60)
    }
    const body=check(c,f,stamp)
    assert.equal(body.id,'daily-'+c.a.id)
    assert.ok(!validRun({...body,m:{...body.m,gear:0}}))
    airports.add(c.a.id)
  }
  assert.equal(airports.size,ports.length)
})

test('All standard naval missions can submit a valid wire arrest in each weather profile',()=>{
  for(const mission of missions.filter(m=>m.options.carrier)){
    const c=dispatch(mission,3,true),f=start(c)
    const storm=c.operation==='storm',dusk=c.operation==='crosswind',sign=dusk?-1:1
    const first=storm?2.9:dusk?2:1,second=storm?1.6:dusk?.6:0,pitch=storm?1.45:dusk?.8:0
    for(let frame=0;!f.done && frame<100*60;frame++){
      const t=frame/60
      step(f,c,{gear:t>=10?1:0,throttle:f.wire?0:57,
        x:t<first?sign:t>=28&&t<28+second?-sign:0,y:t>=44&&t<44+pitch?1:0},1/60)
      progress(c,f)
    }
    const body=check(c,f)
    assert.ok(!validRun({...body,m:{...body.m,wire:0}}))
  }
})

test('Practice and realistic arrivals and departures with every airliner pass server score checks',()=>{
  for(const aircraft of [0,1,2])for(const real of [true,false])for(const takeoff of [true,false]){
    const c={...daily(),a:ports[0],practice:true,manual:real,real,takeoff,aircraft,
      load:100,temp:15,qnh:1013,offset:0,cross:0,head:0,gust:0,wet:false}
    const f=start(c),vr=airframe(c).vr
    const power=takeoff?100:real?initial(c,1).power:48
    f.armed=true
    let flare
    for(let frame=0;!f.done && frame<150*60;frame++){
      if(f.rolling && f.t>=6)f.parking=false
      if(f.h<8 && !takeoff)flare??=f.t
      if(f.ground)f.revOn=true
      step(f,c,{x:0,y:takeoff?+(f.rolling && f.v>=(f.perf?.vr??vr)):+(f.t-flare<.35),
        gear:+(!takeoff||f.rolling),flaps:takeoff?.5:1,brake:f.ground,throttle:flare?0:power},1/60)
    }
    check(c,f)
  }
})
