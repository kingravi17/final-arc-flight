import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { director, planPoint } from './public/assist.js'
import { plan } from './public/route.js'
import ports from './public/ports.js'
import profiles from './public/profiles.js'
const arrival = { x: 0, h: 120, z: -2000, v: 140, gear: 1, vs: -3.5 }
test('Every ordered pair of different airports has a 161 point terrain profile, including runway elevations', () => {
  let count = 0
  for (const from of ports)
    for (const to of ports) {
      if (from === to) continue
      const r = plan(from, to)
      const profile = Buffer.from(profiles[from.id + to.id], 'base64')
      assert.equal(profile.length, 161)
      for (const [index, airport] of [
        [0, from],
        [160, to],
      ]) {
        const p = planPoint(r, index / 160)
        assert.ok(Math.abs(p.feet - airport.elev) < 1, airport.id)
        assert.ok(Math.abs(profile[index] * 32 - airport.elev * 0.3048) <= 16)
      }
      assert.equal(planPoint(r, -0.5).phase, 'Roll')
      assert.equal(planPoint(r, 1.5).phase, 'Final')
      for (let j = 0; j <= 160; j++) {
        const p = planPoint(r, j / 160)
        assert.ok(p.feet >= 0 && p.feet <= 35001)
        assert.ok(Math.abs(p.s + p.d - r.length) < 0.01)
      }
      count++
    }
  assert.equal(count, Object.keys(profiles).length)
})
test('Long route goes through climb, level cruise and descent before final', () => {
  const r = plan(
    ports.find((a) => a.id === 'BOM'),
    ports.find((a) => a.id === 'DEL'),
  )
  assert.deepEqual(
    [0.01, 0.5, 0.95, 1].map((fr) => planPoint(r, fr).phase),
    ['Climb', 'Cruise', 'Descent', 'Final'],
  )
})
test('Coach identifies the rotation speed and differentiates setting power, releasing PARK and reducing pitch', () => {
  const c = { takeoff: true, manual: true, real: true }
  const f = {
    rolling: true,
    parking: true,
    power: 50,
    perf: { vr: 131 },
    flaps: 0.5,
  }
  assert.equal(director(c, f)[0], 'Parking brake')
  f.power = 85
  assert.equal(director(c, f)[0], 'Release the brake')
  f.parking = false
  assert.match(director(c, f)[1], /131 kt/)
  assert.equal(director(c, { attitude: 16 })[0], 'Reduce pitch')
  assert.equal(director(c, { attitude: 13, gear: 1 })[0], 'Positive climb')
})
test('Gate advice accounts for bank drift and vertical velocity before crossing', () => {
  const c = { gates: [{ z: -1720, h: 100, x: 15, radius: 25 }] }
  assert.match(director(c, { ...arrival, vz: 70 })[1], /right/)
  assert.match(
    director(c, { ...arrival, vx: 6, vz: 70, vs: -10 })[1],
    /left.*nose up/,
  )
  assert.match(
    director(c, { ...arrival, vx: 4, vz: 70, vs: 0 })[1],
    /Level.*nose down/,
  )
})
test('Safety cues take priority in the air, coast and brake cues on the ground', () => {
  const hint = (options, config = {}) =>
    director(config, { ...arrival, ...options })[0]
  assert.equal(hint({}), 'Stable approach')
  assert.equal(hint({ x: 17 }), 'Line up')
  assert.equal(hint({ h: 80 }), 'Glide path')
  assert.equal(hint({ v: 155 }), 'Airspeed')
  assert.equal(hint({ nearStall: true, h: 3 }), 'Low speed')
  assert.equal(hint({ h: 2 }), 'Flare')
  assert.equal(hint({ gear: 0 }, { manual: true }), 'Gear check')
  assert.equal(hint({ ground: true, nearStall: true }), 'Coast')
  assert.equal(hint({ ground: true, brakeCue: true }), 'Brake now')
  assert.equal(hint({ ground: true, ap: true }), 'Autobrake')
})
test('Offline shell includes all flight deck and coaching modules', () => {
  const manifest = readFileSync('public/sw.js', 'utf8')
  for (const file of [
    'assist.js',
    'assist.css',
    'dock.js',
    'deck12.css',
    'profiles.js',
    'coach.js',
    'displays.js',
    'skyline.js',
  ])
    assert.ok(manifest.includes('/' + file), file)
})

import { lessonCue, windLabel } from './public/assist.js'
import { flightReview } from './public/coach.js'
test('Landing lesson calls for a short correction, then release, and yields to the flare', () => {
  assert.match(lessonCue({ ...arrival, x: -18 }, false), /NUDGE RIGHT/)
  assert.match(lessonCue({ ...arrival, x: 18 }, true), /TAP LEFT/)
  assert.match(lessonCue({ ...arrival, x: -8, vx: 2.5 }, false), /RELEASE/)
  assert.equal(lessonCue({ ...arrival, h: 4 }, true), '')
})
test('Calm winds do not switch sides at fractional speeds', () => {
  assert.equal(windLabel(0.1, -0.3), 'WIND CALM')
  assert.equal(windLabel(-0.01, 0.04), 'WIND CALM')
  assert.equal(windLabel(-1, 0), 'WIND ← 1 KT')
  assert.equal(windLabel(0.1, 4.8), 'WIND HEAD 5 KT')
})
test('A missed rotation is reported without implying that gear up is required on the ground', () => {
  const html = flightReview(
    { real: true, takeoff: true },
    { crash: 'Rotation missed', gear: 1, v: 188, perf: { vr: 133 } },
    [{ rolling: true, gear: 1, v: 133, t: 29, pitch: 0 }],
  )
  assert.match(html, /Liftoff.*Missed/s)
  assert.doesNotMatch(html, /Gear.*Down/)
})

test('Rejected takeoff never tells the pilot to accelerate again during braking', () => {
  const [, advice] = director(
    { abort: true },
    { rolling: true, v: 60, abortNow: true },
  )
  assert.match(advice, /hold the brake/)
})
test('Public installation, offline cache and refresh route all use the same version', () => {
  const version = readFileSync('public/sw.js', 'utf8').match(
    /final-arc-v[0-9.]+/,
  )[0]
  for (const file of ['app.js', 'refresh.html'])
    assert.ok(readFileSync('public/' + file, 'utf8').includes(version), file)
})
test('Takeoff coaching matches automatic and manual landing gear', () => {
  const f = { rolling: true, v: 82, flaps: 0.5 }
  assert.match(director({ takeoff: true }, f)[1], /gear retracts automatically/)
  assert.match(
    director({ takeoff: true, manual: true }, f)[1],
    /raise the gear/,
  )
})

import { approachInputs } from './public/assist.js'
test('Guided approach leaves room to observe a nudge, and always responds to a new correction', () => {
  const track = approachInputs()
  const flight = {v:140,h:225,z:-4000,vz:70,roll:2,vx:.5,x:-17}
  const cue=(t,x=0,extra={})=>{
    const state=track(t,x)
    return lessonCue({...flight,...extra},false,state.held,state.sinceRelease)
  }
  assert.match(cue(0),/NUDGE RIGHT/)
  cue(1,.7)
  assert.match(cue(1.51,.7),/RELEASE/)
  assert.equal(cue(1.6),'LET WINGS LEVEL')
  assert.equal(cue(3.0),'CLOSING ON CENTRE')
  assert.equal(cue(4.66),'CLOSING ON CENTRE')
  assert.match(cue(4.71),/NUDGE RIGHT/)
  cue(6,.8)
  cue(6.4)
  assert.match(cue(6.6,0,{v:125}),/THRUST UP/)
  assert.match(cue(6.7,0,{x:-45}),/NUDGE RIGHT/)
  assert.match(cue(6.8,0,{vx:-3}),/NUDGE RIGHT/)
  assert.match(cue(6.9,0,{z:-430,h:38}),/NUDGE RIGHT/)
  assert.equal(cue(7,0,{h:7}),'')
  assert.match(cue(7.1,.4),/NUDGE RIGHT/)
  assert.match(cue(7.7,.4),/RELEASE/)
})
