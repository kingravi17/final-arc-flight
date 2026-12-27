import assert from 'node:assert/strict'
import test from 'node:test'
import {daily, start, step} from './public/flight.js'
import {fleet, navalJet} from './public/fleet.js'
import {data} from './public/realistic.js'
import {checkLeg, checkOutcome} from './public/emergencyExam32.js'

const base={...daily('2026-09-09'),head:0,cross:0,gust:0,offset:0,qnh:1013,temp:15}
function fly(aircraft,n,inputs={},wet=false){
  const c={...base,aircraft,wet}
  const f=start(c)
  for(let i=0;i<n&&!f.done;i++)
    step(f,c,{x:0,y:0,gear:1,flaps:1,brake:f.ground,throttle:f.ground?0:48,...inputs},1/60)
  return f
}
test('Each transport holds its own design glide at approach power',()=>{
  assert.deepEqual(fleet.map(j=>[j.ref,j.vr]),[[140,136],[128,124],[152,148]])
  assert.equal(navalJet.ref,145)
  const jets=fleet.map((j,i)=>{
    const f=fly(i,600)
    assert.ok(Math.abs(f.v-j.ref)<1)
    assert.ok(Math.abs(f.stallSpeed-j.stall)<1)
    assert.ok(Math.abs(f.vs/f.vz+.0524)<.003)
    return f
  })
  assert.ok(jets[1].h > jets[0].h && jets[0].h > jets[2].h)
})
test('Wing area is fixed with load and IAS follows square root of mass',()=>{
  for (const [aircraft,j] of fleet.entries()) {
    const at=load=>data({...base,aircraft,load})
    const lo=at(85), hi=at(115)
    assert.equal(lo.area,j.area)
    assert.equal(hi.area,j.area)
    for(const key of ['vr','ref']) assert.ok(Math.abs(hi[key]/lo[key]-Math.sqrt(115/85))<1e-6)
    assert.ok(Math.abs(at(100).ref-j.ref)<5)
  }
})
test('Spool, pitch, acceleration and wet rollout differ with identical input',()=>{
  const [arc,kite,atlas]=fleet.map((j,i)=>fly(i,45,{x:.5,y:.5,throttle:100}))
  for (const key of ['pitch','power']) assert.ok(kite[key]>arc[key] && arc[key]>atlas[key])
  assert.ok(kite.v-128>arc.v-140 && arc.v-140>atlas.v-152)
  const rolls=fleet.map((j,i)=>{
    const dist=wet=>{
      const f=fly(i,8000,{},wet)
      assert.ok(f.done && f.ground && !f.crash && f.v===0)
      return f.z-f.contact.td
    }
    const dry=dist(false)
    assert.ok(dist(true)>dry*1.15)
    return dry
  })
  assert.ok(rolls[1]<rolls[0] && rolls[0]<rolls[2])
})
test('Three-leg check requires clean clears for a record, never mutates earlier results',()=>{
  for(const retry of [true,false]){
    let prior=[]
    for (let i=0;i<3;i++){
      const c=checkLeg(prior,true)
      assert.equal(c.aircraft,[1,0,2][i])
      c.check32.restarted=retry && i===1
      const f={...start(c),done:true,cleared26:true,contact:{offset:0,sink:250},lock32:290,
        drift32:0,roll:0,heading:0,skid32:0,z:1900}
      const pass=checkOutcome(c,f)
      assert.equal(pass.points,(i+1)*1000)
      assert.equal(pass.clean,!retry && i===2)
      assert.equal(pass.full,i===2)
      assert.equal(prior.length,i)
      const fail=checkOutcome(c,{...f,crash:'Impact'})
      assert.ok(!fail.report.ok && !fail.clean && !fail.full)
      assert.equal(fail.points,i*1000)
      assert.equal(fail.legs.at(-1).failed,true)
      assert.ok(pass.legs.every(leg=>!leg.failed))
      prior=pass.legs
    }
    assert.throws(()=>checkLeg(prior),/already complete/)
  }
})
