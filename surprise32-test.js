import test from 'node:test'
import assert from 'node:assert/strict'
import { start,step } from './public/flight.js'
import { checkLeg,checkOutcome,surprise as draw,stages } from './public/emergencyExam32.js'
import { loadSite } from './public/geography.js'
import { warning } from './public/alerts.js'
import { failureFacts } from './public/sorties26.js'

test('Sydney failures show pre-call aborts, rolling stop-line speed and sub-tenth drift',()=>{
  const c={sortie:{id:'engine'},target:1320}
  const f={rolling:true,ground:false,v:120.69,z:1320.3,rejectAt32:12,rejectSpeed32:109}
  const late=failureFacts(c,f)
  assert.match(late,/Abort call at 109 kt/)
  assert.match(late,/Crossed 1320 m at 121 kt/)
  assert.match(failureFacts(c,{rolling:true,v:73.2,failed:'Early abort'}),/Aborted at 73 kt · No abort call/)
  for(const [metres,text] of [[24,'24.00 m'],[24.001,'over 24 m'],[24.005,'over 24 m'],[24.005001,'24.01 m'],[24.012,'24.01 m'],[24.019,'24.02 m']]){
    assert.ok(failureFacts(c,{engineAt32:8,drift32:metres,roll:5}).includes(text))
  }
})

// Exercise all six original orders separately from the expanded mixed checks.
const surprise=seed=>draw(seed,stages)
const sites = {}
async function fly(plan,previous=[],delay=.35,keys=false,ignore=false){
  const c=checkLeg(previous,false,plan)
  c.geo=sites[c.a.id]??=await loadSite(c.a)
  const f=start(c)
  let x=0,y=0,gear=f.gear,brake=false,throttle=f.power
  const observed=[]
  for(let i=0;i<6000&&!f.done;i++){
    const ui={}, alert=warning(c,f)
    c.sortie.hud(c,f,(id,s)=>ui[id]=s,alert,keys)
    if(ui.airPhase!==observed.at(-1)) observed.push(ui.airPhase)
    // Instrument-driven test pilot. No preview of the next incident.
    if(c.takeoff){
      if(ui.airPrompt.includes('ABORT') && !ignore){
        if(f.t-f.rejectAt32>=delay){
          throttle=Math.max(0,throttle-(keys ? .5 : 4))
          brake=true
        }
      }else{
        y=f.rolling && f.v>=136 ? 1 : 0
        if(!f.rolling && f.h>8)gear=0
        x=f.correct32||0
      }
    }else{
      if(c.sortie.id==='gear'){
        gear=f.gearJam32?0:1
        x=f.bearing26==='right'?1:f.bearing26==='left'?-1:0
      }
      y=f.h*3.28084<25 && !f.contact && !(f.pull32>=.36)?1:0
      if(f.ground){
        throttle=0
        brake=!f.release32
      }
    }
    f.stickX=x
    f.stickY=y
    step(f,c,{x,y,brake,gear,flaps:f.flaps,throttle},1/60)
  }
  return {f,c,observed,...checkOutcome(c,f)}
}
test('Shuffled checks preserve their plan, with all orders, both engines and an abort',async()=>{
  const failures=new Set(),orders=new Set()
  for (let index=0;index<18;index++){
    const seed=index*2356713
    const plan=surprise(seed)
    assert.deepEqual(plan,surprise(seed))
    orders.add(plan.order.join())
    let previous=[]
    for (let i=0;i<3;i++){
      const r=await fly(plan,previous)
      const {f,c}=r
      assert.equal(c.sortie.id,plan.order[i])
      assert.ok(r.report.ok, JSON.stringify([seed,c.sortie.id,f.failed,f.crash,f.contact,f.x,f.h]))
      if(c.takeoff) failures.add(f.rejectAt32?'reject':f.rightOut32?'right':'left')
      if(f.rejectAt32) assert.ok(r.observed.includes('RUNWAY BLOCKED')&&f.z<1320)
      if(f.engineAt32) assert.ok(r.observed.includes(f.rightOut32?'RIGHT ENG OUT':'LEFT ENG OUT'))
      assert.equal(r.clean,i===2)
      assert.ok(r.points>0 && r.points<=3000)
      previous=r.legs
    }
  }
  assert.equal(failures.size,3)
  assert.equal(orders.size,6)
})
test('High-speed rejected departures allow keyboard travel, reject premature and missed stops',async()=>{
  for (const rejectSpeed32 of [96,114]){
    const plan={...surprise(19),order:['engine','gear','brakes'],rejectSpeed32}
    const k=await fly(plan,[],.6,true)
    const t=await fly(plan,[],.6,false)
    assert.ok(k.report.ok && t.report.ok && Math.abs(k.points-t.points)<25)
    const missed=checkLeg([],false,plan),jet=start(missed)
    while(!jet.done && jet.t<45)
      step(jet,missed,{x:0,y:0,throttle:100,brake:false,gear:1,flaps:.5},1/60)
    assert.match(jet.crash||jet.failed,/Abort missed|Abort line crossed/)
    const wrong=await fly(plan,[],0,false,true)
    assert.ok(!wrong.report.ok && wrong.points===0)
    const c=checkLeg([],false,plan),f=start(c)
    step(f,c,{x:0,y:0,throttle:0,brake:true,gear:1,flaps:.5},1/60)
    assert.equal(f.failed,'Early abort')
  }
})

test('Every surprise engine-cut height needs a correction on a standard climb',()=>{
  const plans=Array.from({length:8192},(_,i)=>surprise(i))
  const heights=new Set(plans.filter(p=>!p.rejectSpeed32).map(p=>p.failureFt32))
  assert.ok(heights.size>=40)
  for(const failureFt32 of heights) for(const failRight32 of [true,false]){
    const plan={...plans[0],order:['engine','gear','brakes'],failureFt32,failRight32,rejectSpeed32:0}
    const c=checkLeg([],false,plan)
    const f=start(c)
    while(!f.done && f.t<45) step(f,c,{x:0,y:f.rolling && f.v>=136 ? 1:0,
      gear:f.h<8?1:0,flaps:.5,brake:false,throttle:100},1/60)
    assert.equal(f.failed,'Outside 24 m corridor')
    assert.ok(failRight32 ? f.x>24 : f.x< -24)
  }
})
