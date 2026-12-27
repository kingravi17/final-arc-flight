import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, step } from './public/flight.js'
import { warning } from './public/alerts.js'
import { replayMarker, replayMarkers } from './public/coach.js'
import { loadSite } from './public/geography.js'
import { flightOps, sortieFlight, sortieReport } from './public/sorties26.js'

const ids = ['gear', 'engine', 'brakes']
const sites = {}
for (const id of ids) {
  sites[id] = await loadSite(sortieFlight(id).a)
  assert.ok(sites[id])
}

// Observe the actual HUD, including alert priority. Queue changes at 60 Hz
// for keys or 10 Hz for a touch player. Never set the flight path directly.
function fly(id, delay = 18, keys = true, mode = 'fly') {
  const c = sortieFlight(id, !keys)
  c.geo = sites[id]
  const f = start(c)
  const tape = [], orders = [], cues = [], alarms = []
  let gear = f.gear, x = 0, y = 0, brake = false
  for (let tick = 0; tick < 135*60 && !f.done; tick++) {
    const alert = warning(c, f)
    if (alert && alert !== 'GEAR NOT DOWN' && alarms.at(-1) !== alert) alarms.push(alert)
    if (keys || tick%6 === 0) {
      const ui = { airPrompt:alert }
      c.sortie.hud(c, f, (name, value) => ui[name] = value, alert, keys)
      const act = ui.airPrompt
      if (act !== cues.at(-1)) {
        cues.push(act)
        orders.push({tick:tick + delay, act})
      }
    }
    if (orders[0]?.tick === tick) {
      const {act} = orders.shift()
      if (/GEAR DOWN|TAP GEAR ↓/.test(act)) gear = 1
      if (/GEAR UP|TAP GEAR ↑/.test(act)) gear = 0
      x = act.includes('RIGHT') ? 1 : act.includes('LEFT') ? -1 : 0
      y = act === 'PULL DOWN ↓' ? 1 : 0
      brake = /HOLD BRAKE|HOLD SPACE/.test(act)
    }
    // Standard departure assist retracts the gear. The test pilot has to
    // do the entire landing cycle by hand on the approach flight.
    if (c.takeoff && !f.rolling && f.h > 8) gear = 0
    if (mode === 'partial') gear = f.t > 3 && f.t < 4 ? 0 : 1
    if (mode === 'straight') x = 0
    if (mode === 'none') {
      x = y = 0
      brake = false
      if (id === 'gear') gear = 0
    }
    f.stickX = x
    f.stickY = y
    f.lever = f.ground ? 0 : f.power
    const braking = mode === 'locked' || (mode === 'recover' && f.skid32 < .3) ||
      (mode !== 'coast' && brake)
    step(f, c, {x, y, brake:braking, gear, flaps:f.flaps, throttle:f.lever}, 1/60)
    if (tick%6 === 0 || f.done) tape.push({...f})
  }
  assert.ok(f.done, id+' did not finish')
  return {c, f, tape, cues, alarms, report:sortieReport(c,f)}
}

test('All three emergency flights clear from HUD cues with keyboard and touch reaction delays', () => {
  for (const id of ids) for (const keys of [true,false]) {
    for (const delay of [0,12,18,30,42]) {
      const {c, f, report, cues, alarms} = fly(id, delay, keys)
      const label = [id, keys, delay, f.failed || f.crash, cues].join(' ')
      assert.ok(report.ok, label)
      assert.deepEqual(alarms, [], label)
      assert.equal(report.rows.length, 3)
      assert.equal(report.rows.reduce((sum,r) => sum+r.max, 0), 1000)
      assert.ok(report.score > 500 && report.score <= 1000, label)
      assert.equal(c.mission, undefined)
      assert.equal(c.date, undefined)
      assert.equal(f.ap, undefined)
      assert.equal(sortieReport(c,{...f,crash:'Obstacle impact'}).score, 0)
      if (id === 'gear') assert.equal(cues[0], keys ? 'GEAR DOWN · G' : 'TAP GEAR ↓')
      if (id === 'brakes') assert.ok(cues.includes(keys ? 'RELEASE SPACE' : 'RELEASE BRAKE'))
      if (id === 'engine') assert.ok(cues.includes('BANK RIGHT →'))
      assert.deepEqual(start(c), start(sortieFlight(id,!keys)))
    }
  }
})

test('The gear jams halfway, requires full retraction and locks while there is height to align', () => {
  const {c,f,tape} = fly('gear')
  const jam = tape.find(s => s.gearJam32)
  assert.equal(jam.gear,.5)
  assert.ok(tape.some(s => s.reset32 && s.gear === 0))
  assert.ok(f.lock32 >= 200 && f.gear === 1)
  assert.ok(Math.abs(f.contact.offset) <= 16 && f.z < c.target && f.v === 0)
  assert.match(c.sortie.pause(c,jam,true), /GEAR UP · G/)
  assert.match(c.sortie.pause(c,jam,false), /TAP GEAR ↑/)
  assert.doesNotMatch(c.sortie.pause(c,jam,false), /press G|Space/)
  const partial = fly('gear',18,true,'partial')
  assert.equal(partial.f.gear,.5)
  assert.equal(partial.f.failed,'Gear unlocked at 200 ft')
  assert.equal(Math.round(partial.f.clearance * 3.28084), 200)
  const lock=tape.find(s=>s.lock32)
  assert.ok(Math.abs(lock.clearance * 3.28084 - f.lock32)<2)
  assert.ok(Math.abs(lock.h * 3.28084 - f.lock32)>10, 'Over water the runway datum differs from AGL')
  assert.match(partial.report.tip,/full retraction/)
  assert.equal(fly('gear',18,true,'straight').f.failed,'Outside landing corridor')
})

test('A last-second gear lock still grants a full correction cue on the harbour approach', () => {
  const c=sortieFlight('gear')
  c.geo=sites.gear
  for(const delay of [601,627,642,644,645]){
    const f=start(c)
    let reset, jammed=false, frames=0
    for(let i=0;i<90*60 && !f.done;i++){
      if(f.gearJam32) jammed=true
      if(f.reset32) reset??=i
      const gear=!jammed || (reset!=null && i>=reset+delay) ? 1:0
      const ui={}
      c.sortie.hud(c,f,(id,value)=>ui[id]=value,warning(c,f),false)
      const cue=ui.airPrompt || ''
      const x=cue.includes('BANK RIGHT')?1:cue.includes('BANK LEFT')?-1:0
      if(x) frames++
      step(f,c,{x,y:cue.includes('PULL DOWN')?1:0,throttle:f.ground?0:48,
        gear,flaps:1,brake:f.ground},1/60)
    }
    if(delay===645) assert.equal(f.failed,'Gear unlocked at 200 ft')
    else assert.ok(frames>=30 && sortieReport(c,f).ok,JSON.stringify([delay,frames,f.lock32,f.failed]))
  }
})

test('Left engine failure halves thrust and uncorrected drift leaves the corridor', () => {
  const {f,tape} = fly('engine')
  const first = tape.find(s => s.engineAt32)
  assert.ok(first.h*3.28084 >= 100 && first.h*3.28084 < 105)
  assert.ok(tape.every(s => !s.engineAt32 || (s.thrustScale32 === .5 && s.sideForce32 < 0)))
  assert.ok(f.h >= 152.4 && f.drift32 <= 24 && Math.abs(f.roll) < 12)
  const missed = fly('engine',18,true,'straight')
  assert.equal(missed.f.failed,'Outside 24 m corridor')
  assert.ok(missed.f.x < -24)
  assert.match(missed.report.tip,/Bank right/)
  assert.doesNotMatch(missed.report.tip,/on cue/)
})

test('Brake pressure builds skid risk, locked wheels lose grip and releasing can save the tyres', () => {
  const clean = fly('brakes',18,false)
  const recover = fly('brakes',18,false,'recover')
  const locked = fly('brakes',18,false,'locked')
  assert.ok(clean.c.wet && clean.f.skid32 === 0)
  assert.ok(clean.cues.filter(c => c === 'RELEASE BRAKE').length >= 3)
  assert.ok(clean.tape.some(s => s.release32 && !s.brakeCue))
  assert.ok(recover.tape.some(s => s.grip32 < 1 && s.brakePressure > .9))
  assert.ok(recover.f.grip32 === 1 && recover.f.skid32 > 0 && recover.report.ok)
  assert.ok(recover.report.score < clean.report.score)
  assert.equal(locked.f.failed,'Tyres damaged')
  assert.ok(locked.f.skid32 >= 3)
  for (const id of ['gear','brakes']) {
    const coast = fly(id,18,false,'coast')
    assert.equal(coast.f.failed,'Stop line crossed')
    assert.ok(coast.f.v > 0)
  }
})

test('Failure scores zero, replay seeks to each fault and rewinding preserves the first frame', () => {
  const labels = ['Gear jam','Engine out','Release']
  for (const [i,id] of ids.entries()) {
    const failed = fly(id,18,true,'none')
    assert.equal(failed.report.ok,false)
    assert.equal(failed.report.score,0)
    const {c,tape} = fly(id)
    const before = JSON.stringify(tape[0])
    const marker = replayMarker(c,tape)
    assert.equal(marker.label,labels[i])
    assert.ok(marker.index > 0 && marker.index < tape.length-1)
    assert.ok(replayMarkers(c,tape).some(m => m.label === marker.label))
    for (const index of [marker.index,0,tape.length-1,marker.index]) {
      c.sortie.hud(c,Object.freeze(tape[index]),()=>{},'',false)
    }
    assert.equal(JSON.stringify(tape[0]),before)
  }
})

test('Emergency board, camera choice, brief, retry, replay, local bests and exam stay separate', () => {
  const prior = globalThis.document
  const saved = new Map(), dom = {}
  globalThis.document = {querySelector:id => dom[id] ??= {}}
  try {
    let html,launched,played,examBound = false
    const menu = flightOps(s => html = s,c => launched = c,k => saved.get(k),
      (k,v) => saved.set(k,v),(c,t) => played = t,undefined,
      {tile:() => '<button id="check32">Emergency check</button>',bind:() => examBound = true})
    assert.ok(menu.open('emergency'))
    assert.match(html,/Practice 0\/3/)
    assert.match(html,/Emergency check/)
    assert.ok(examBound)
    for (const id of ids) {
      dom['#op26-'+id].onclick()
      assert.match(html,new RegExp('op32-'+id+'\\.webp'))
      dom['#op26View'].selectedIndex = 1
      dom['#launch26'].onclick()
      assert.equal(launched.sortie.id,id)
      assert.ok(launched.pilotView)
      const good = fly(id), bad = fly(id,18,true,'none')
      menu.result(good.c,good.f,good.tape)
      assert.match(html,/Operation cleared/)
      dom['#review'].onclick()
      assert.equal(played,good.tape)
      dom['#again'].onclick()
      assert.equal(launched,good.c)
      menu.result(bad.c,bad.f,bad.tape)
      assert.equal(saved.get('express26-'+id),good.report.score)
      dom['#cases32'].onclick()
    }
    assert.equal(menu.emergencyCount(),3)
    assert.match(html,/Practice 3\/3/)
    assert.match(menu.home(),/0 \/ 5 cleared/)
    assert.equal(saved.size,3)
  } finally {
    globalThis.document = prior
  }
})
