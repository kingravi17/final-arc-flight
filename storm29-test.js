import {test} from 'node:test'
import assert from 'node:assert/strict'
import {carrierStart,carrierStep,carrierGrade} from './public/carrier.js'
import {dispatch,missions} from './public/missions.js'

const c=dispatch(missions.find(m=>m.options.operation==='storm'),3,true)
function release(direction,seconds,hz,power,amplitude=1,manual=false) {
  const cfg={...c,directBank:manual},f=carrierStart(cfg),n=Math.round(seconds*hz)
  let opposite=0
  for(let i=0;i<n+5*hz;i++){
    carrierStep(f,cfg,{x:i<n?amplitude*direction:0,throttle:power},1/hz)
    if(i>=n) opposite=Math.max(opposite,-direction*f.roll)
  }
  return {opposite,bank:f.roll,yaw:f.yaw,failed:f.failed}
}
test('Storm neutral stick limits automatic bank without an intercept-time cliff',()=>{
  for(const dir of [-1,1])for(const power of [57,64,73]){
    for(const hz of [30,60,120]){
      for(const hold of [2.7,2.85,2.9,2.95,3,3.1,3.2,3.3,3.6,4.2]){
        const r=release(dir,hold,hz,power)
        assert.ok(!r.failed && r.opposite<14,JSON.stringify({dir,hz,power,hold,r}))
      }
    }
  }
})
test('Soft, half and maximum joystick travel have the same storm correction limit',()=>{
  for(const dir of [-1,1])for(const x of [.12,.33,.5,.75,.86,1]){
    for(const hold of [.15,.5,1.3,1.6,2.9,3.2,4.5]){
      const r=release(dir,hold,60,57,x)
      assert.ok(r.opposite<14,JSON.stringify({dir,x,hold,r}))
    }
  }
})
test('Intentional sustained reversal retains roll authority in both storm modes',()=>{
  for(const directBank of [true,false])for(const dir of [1,-1]){
    const cfg={...c,directBank},f=carrierStart(cfg)
    carrierStep(f,cfg,{x:dir,throttle:88},6)
    assert.ok(dir*f.roll>43)
    carrierStep(f,cfg,{x:-dir,throttle:88},3)
    assert.ok(dir*f.roll< -42)
    carrierStep(f,cfg,{x:0,throttle:88},2.5)
    assert.ok(Math.abs(f.roll)<2 && !f.done)
  }
})
test('An assisted 2.9-second night correction can still end with wire three at approach power',()=>{
  const f=carrierStart(c)
  for(let i=0;i<4500&&!f.done;i++){
    const t=i/60
    carrierStep(f,c,{x:t<2.9?1:t>=28&&t<29.6?-1:0,y:t>=44&&t<45.45?1:0,gear:1,throttle:f.wire?0:57},1/60)
  }
  assert.ok(f.done&&!f.crash && f.wire===3 && carrierGrade(f).score>930)
})


test('A held full stick at break power keeps turning through assisted handover',()=>{
  for(const sign of [1,-1])for(const throttle of [71,73,85,90]){
    const f=carrierStart(c)
    for(let i=0;i<260;i++){
      carrierStep(f,c,{x:sign,throttle},1/60)
      if(i>=120)assert.ok(f.roll*sign>7,'roll dropped to '+f.roll)
    }
  }
})

test('A short second input leaves the retained storm approach course intact in a gust',()=>{
  function heading(tap){
    const f=carrierStart(c)
    for(let i=0;i<21*60;i++){
      const x=i<162 ? -1 : i>=720 && i<726 ? -tap : 0
      carrierStep(f,c,{x,y:0,gear:1,flaps:1,throttle:57},1/60)
    }
    assert.ok(!f.done)
    return f.heading
  }
  for(const amount of [.05,.5,1])
    assert.ok(heading(amount)-heading(0)<.3)
})
