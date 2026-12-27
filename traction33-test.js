import test from 'node:test'
import assert from 'node:assert/strict'
import { checkLeg, checkOutcome, surprise } from './public/emergencyExam32.js'
import { start, step } from './public/flight.js'
import { loadSite } from './public/geography.js'
import { sortieFlight } from './public/sorties26.js'
import { waterLayout, waterScene, tractionReadout } from './public/traction33.js'
import * as T from './public/three.js'

const london = seed => checkLeg([], false, {...surprise(seed), order:['brakes','gear','engine']})
const geo = await loadSite(london(0).a)
assert.ok(geo)
const seeds = Array.from({length:16}, (_,i) => i*2356713)

// Start on final for every run. Use the visible risk, surface and speed
// indications. These inputs never read the upcoming patch locations.
function fly(seed, policy='water', delay=0) {
  const c = london(seed)
  c.geo = geo
  const f = start(c)
  const u = {x:0, y:0, gear:1, flaps:1, throttle:48, brake:false}
  const releases = [], queue = [], readings = new Set()
  const speeds = [135,115,97,80]
  let flare, touchdown, next, until = 0, hold = false
  for (let tick=0; tick<6000 && !f.done; tick++) {
    if (f.h*3.28084 <= 25) flare ??= tick+delay
    u.y = tick>=flare && tick<flare+29+delay && !f.contact ? 1 : 0
    if (f.ground) {
      u.throttle = 0
      touchdown ??= tick
      const elapsed = tick-touchdown
      next ??= 0
      if (elapsed>=next) {
        next += .24*60
        const ui = {}
        c.sortie.hud(c,f,(k,v)=>ui[k]=v,'',false)
        const risk = Number(ui.airPhase.match(/(\d+)%/)?.[1])
        const water = /WATER IN|STANDING WATER/.test(ui.airWind)
        readings.add(ui.airWind.replace(/\d+/,'#'))
        if (policy==='speeds') {
          if (Math.round(f.v) <= speeds[0]) {
            until = elapsed+1.44*60
            speeds.shift()
          }
          hold = elapsed>=until
        } else if (policy==='fixed') {
          // The old 3.36 s hold / 1.44 s release, four times, then hold.
          hold = elapsed>=4*288 || elapsed%288 < 202
        } else if (policy==='lock') hold = true
        else if (ui.airPhase==='WHEELS LOCKED' || risk>=73 || (water && f.v>=65)) hold = false
        else if (risk<=11) hold = true
        queue.push({brake:hold,at:tick+delay})
      }
      if (queue[0]?.at === tick) {
        const {brake} = queue.shift()
        if (!brake && u.brake) releases.push(f.v)
        u.brake = brake
      }
    }
    step(f,c,u,1/60)
  }
  assert.ok(f.done)
  return {c,f,releases,readings,report:checkOutcome(c,f).report}
}

test('Water-aware London stops differ by seed, fixed brake timings and speeds can ruin the tyres', () => {
  const cycles = new Set()
  let timedFailures = 0, speedFailures = 0
  for (const seed of seeds) {
    const {f,report,readings,releases} = fly(seed)
    assert.ok(report.ok && f.z < 2350 && f.v===0, String(seed))
    assert.equal(f.skid32,0)
    for (const label of ['WATER IN # M','STANDING WATER','WATER CLEAR'])
      assert.ok(readings.has(label), seed+' '+label)
    cycles.add(releases.length)
    const fixed = fly(seed,'fixed'), speeds = fly(seed,'speeds')
    if (fixed.f.failed==='Tyres damaged') timedFailures++
    if (speeds.f.failed==='Tyres damaged') speedFailures++
  }
  assert.ok(cycles.size>=2)
  for (const count of [timedFailures,speedFailures])
    assert.ok(count>0 && count<seeds.length)
})

test('Sampling the HUD every 240 ms allows delayed touch responses and different first releases', () => {
  const at = []
  for (const seed of seeds) for (const delay of [21,42]) {
    const {report,f,releases} = fly(seed,'water',delay)
    assert.ok(report.ok && !f.skid32, JSON.stringify([seed,delay,f.failed,f.z]))
    if (delay===42) at.push(releases[0])
  }
  assert.ok(Math.max(...at)-Math.min(...at)>10)
})

test('Releasing restores grip but a second skid uses the remaining tyre budget', () => {
  const c = london(0)
  const f = {...start(c),ground:true,h:0,v:150,z:420}
  function roll(brake,until) {
    const input = {x:0,y:0,brake,gear:1,flaps:1,throttle:0}
    for (let tick=0;tick<900 && !f.done && !until();tick++) step(f,c,input,1/60)
    assert.ok(until())
  }
  roll(true,()=>f.grip32<1)
  roll(false,()=>f.grip32===1)
  const first = f.skid32
  assert.ok(first>0 && first<3 && !f.done)
  roll(true,()=>f.grip32<1)
  assert.ok(f.skid32>first && f.skid32<first+.02)
  roll(true,()=>f.done)
  assert.equal(f.failed,'Tyres damaged')
  assert.ok(f.skid32>=3 && f.skid32<3.02)
})

test('Locked wheels need pressure relief even under 65 kt', () => {
  const {c,report,f} = fly(0,'lock')
  assert.equal(f.failed,'Tyres damaged')
  assert.equal(report.score,0)
  assert.match(report.tip,/water/i)
  assert.ok(f.skid32>=3 && f.skid32<3.02)
  // Isolate the threshold with two identical low-speed wheel states.
  const wheels = {
    ...start(c), ground:true, h:0, z:1700, v:64, grip32:.13,
    skid32:.9, slipRisk32:1, brakePressure:1, release32:true,
  }
  const locked = {...wheels}, released = {...wheels}
  for (let i=0;i<110;i++) for (const state of [locked,released]) {
    step(state,c,{x:0,y:0,brake:state===locked,gear:1,flaps:1,throttle:0},1/60)
  }
  assert.equal(locked.grip32,.13)
  assert.equal(released.grip32,1)
  assert.equal(released.slipRisk32,0)
  assert.ok(released.skid32>.9 && released.skid32<locked.skid32)
  for (let i=0;i<30;i++) step(locked,c,{x:0,y:0,brake:true,gear:1,flaps:1,throttle:0},1/60)
  assert.equal(locked.failed,'Tyres damaged')
  assert.match(tractionReadout(c,locked),/3.0 S SKID/)
})

test('Grip follows runway station, independently of lock, and normal practice keeps its original grip', () => {
  const c = london(0)
  const pool = waterLayout(0)[0]
  function sample(z,configuration=c) {
    const state = {...start(configuration),ground:true,h:0,v:120,z,brakePressure:1}
    const input = {x:0,y:0,brake:true,gear:1,flaps:1,throttle:0}
    for(let i=0;i<12;i++)step(state,configuration,input,1/60)
    return state
  }
  const wet = sample(pool.at+1), dry = sample(pool.at-200)
  assert.equal(wet.grip32,1)
  assert.ok(wet.water33 && wet.release32 && wet.surfaceGrip33<dry.surfaceGrip33)
  assert.ok(wet.slipRisk32>dry.slipRisk32 && wet.v>dry.v)
  assert.equal(sample(pool.at-85).release32,true)
  assert.equal(sample(pool.end+1).release32,false)
  for (const baseline of [sortieFlight('brakes'),checkLeg([{},{}])]) {
    const calm = sample(pool.at+1,baseline)
    assert.equal(calm.pools33,undefined)
    assert.equal(calm.surfaceGrip33,undefined)
    assert.ok(Math.abs(calm.slipRisk32-.05)<1e-8)
    assert.equal(tractionReadout(baseline,calm),'')
  }
})

test('Water meshes match the tyre model and rewind without accumulating motion', () => {
  const counts = new Set()
  for (const seed of seeds) {
    const c = london(seed), scene = new T.Scene()
    const draw = waterScene(T,scene,c)
    const pools = waterLayout(seed)
    assert.deepEqual(pools,waterLayout(seed))
    counts.add(pools.length)
    assert.equal(scene.children.length,pools.length)
    for (const [i,pool] of pools.entries()) {
      const m = scene.children[i]
      assert.equal(-m.position.z,(pool.at+pool.end)/2)
      assert.equal(m.geometry.parameters.height,pool.end-pool.at)
      assert.ok(m.position.y>.25 && m.position.y<.281)
      assert.equal(m.material.depthWrite,false)
      draw({z:pool.at})
      assert.ok(m.visible && m.material.opacity===1)
      draw({z:-720})
      assert.equal(m.visible,false)
      draw({z:pool.at})
      assert.ok(m.visible && m.material.opacity===1)
      m.geometry.dispose()
      m.material.map.dispose()
      m.material.dispose()
    }
  }
  assert.deepEqual(counts,new Set([1,2]))
})
