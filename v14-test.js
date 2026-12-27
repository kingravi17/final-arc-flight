import { test } from 'node:test'
import assert from 'node:assert/strict'
import { airfieldLights } from './public/field14.js'
import { readout, reference } from './public/trace14.js'
import { airliner } from './public/airframe.js'
import { readFileSync } from 'node:fs'
import { skyReady } from './public/sky14.js'
test('Replay readouts preserve signed sink, pitch and lateral direction', () => {
  const s = {
    h: 152.4,
    v: 138.6,
    vs: -3.2,
    x: -4.68,
    pitch: -1,
    attitude: 2.65,
    roll: 7,
    power: 53.6,
    brakePressure: 0.56,
  }
  assert.deepEqual(
    Array.from({ length: 8 }, (_, i) => readout(i, s)),
    [
      '500 ft',
      '139 kt',
      '-630 ft/min',
      '4.7 m L',
      '2.6°',
      '7° R',
      '54 %',
      '56 %',
    ],
  )
  assert.equal(readout(3, { x: -0.003 }), '0 m')
})
test('Replay uses aircraft-specific approach and rotation speeds and suppresses targets after touchdown', () => {
  const s = { perf: { ref: 142, vr: 132 }, z: 0 }
  assert.equal(reference(1, {}, s)[0], 142)
  assert.equal(reference(1, { takeoff: true }, s)[0], 132)
  assert.equal(reference(1, { abort: true, takeoff: true }, s)[0], 90)
  assert.equal(Math.round(reference(0, {}, s)[0]), 52)
  assert.equal(reference(0, { gates: [] }, s)[0], null)
  assert.equal(reference(0, {}, { ...s, contact: { td: 331 } })[0], null)
  assert.equal(reference(1, {}, { ...s, contact: { td: 331 } })[0], null)
})
test('Approach mounts stay off runway and recessed rollout lighting changes colour', () => {
  const lamps = [],
    marks = [],
    mounts = airfieldLights(2500, lamps, marks)
  assert.ok(mounts.every(([x, z]) => z < 0 || Math.abs(x) >= 25))
  const lights = lamps.filter(([x, z]) => z > 0 && x === 0.55)
  assert.equal(lights[0][3], 0xfff5df)
  assert.ok(lights.filter(([, z]) => z > 2200).every((l) => l[3] === 0xff3223))
  assert.equal(
    new Set(lights.filter(([, z]) => z > 1600 && z < 2200).map((l) => l[3]))
      .size,
    2,
  )
})
test('Both elevators move with the pitch control and return to neutral', () => {
  const jet = airliner({ color: 0xff4411, tail: 0x121233, name: 'Test' })
  const frame = { gear: 1, flaps: 0.5, t: 10, stickY: 0 }
  jet.userData.update(frame)
  const initial = jet.children.map((m) => m.quaternion.clone())
  jet.userData.update({ ...frame, stickY: 1 })
  const delta = () =>
    jet.children.filter((m, i) => m.quaternion.angleTo(initial[i]) > 0.2).length
  assert.equal(delta(), 2)
  jet.userData.update(frame)
  assert.equal(delta(), 0)
})
test('New scenery textures are offline-ready and combine to under 700 KiB', async () => {
  assert.equal(await skyReady, false)
  const sw = readFileSync('public/sw.js', 'utf8')
  let total = 0
  for (const name of ['tower', 'flats', 'sky', 'rock']) {
    const file = '/' + name + '14.webp'
    const data = readFileSync('public' + file)
    assert.equal(data.subarray(8, 12).toString(), 'WEBP')
    assert.ok(sw.includes(file))
    total += data.length
  }
  assert.ok(total < 700 * 1024)
})

import { gateTrend, predictedGate, missions } from './public/missions.js'
import { liftoffTarget, missionTargets } from './public/records.js'
import { streaks } from './public/rain14.js'
test('Gate warning follows projected crossing rather than glide slope or current offset', () => {
  const c = { gates: [{ x: 108, z: 106, h: 100, radius: 45 }] }
  const f = { x: 0, z: 0, vx: 0, vz: 53, h: 110, vs: -5 }
  assert.match(gateTrend(c, f), /BANK RIGHT/)
  assert.equal(predictedGate(c, f).dy, 0)
  assert.match(gateTrend(c, { ...f, vx: 54 }), /CENTRED/)
  assert.match(gateTrend(c, { ...f, x: 108, vx: 25 }), /LEFT/)
  assert.match(gateTrend(c, { ...f, x: 108, vs: -30 }), /UP/)
  assert.equal(gateTrend(c, { ...f, passed: 1 }), '')
})
test('Briefing and debrief use one aircraft-specific takeoff reference', () => {
  for (const index of [0, 6])
    for (const aircraft of [0, 1, 2]) {
      const mission = missions[index]
      const target = liftoffTarget({ mission, aircraft })
      assert.ok(missionTargets(mission, aircraft).includes(target + ' m'))
    }
  assert.equal(liftoffTarget({ mission: missions[0], aircraft: 0 }), 770)
})
test('Storm has varied streaks, repeats on replay and changes with wind', () => {
  const frame = (wind) => {
    const out = []
    streaks(
      { v: 145, t: 3.45, wind },
      { vis: 'Storm' },
      1280,
      800,
      (i, x, y, u, v, w, a) => out.push([x, y, u - x, v - y, w, a]),
    )
    return out
  }
  const a = frame(5)
  assert.deepEqual(a, frame(5))
  assert.notDeepEqual(a, frame(-15))
  assert.ok(new Set(a.map((row) => Math.round(row[3]))).size > 10)
  assert.ok(a.every((row) => row.every(Number.isFinite)))
})

import { precision, goldGoal } from './public/medals.js'
import { dispatch, progress, evaluate } from './public/missions.js'
import { step, start } from './public/flight.js'
test('All nine missions have device-only precision goals with individual pass thresholds', () => {
  for (const m of missions) assert.ok(goldGoal(m).length > 20)
  const ring = dispatch(missions[2], 0, true)
  assert.ok(precision(ring, { ringOffsets: [0, 2, 7] }, []).ok)
  assert.ok(!precision(ring, { ringOffsets: [0, 3, 9] }, []).ok)
  const landing = dispatch(missions[1], 0, false)
  const f = { contact: { sink: 290, offset: 1.8 }, z: landing.target + 20 }
  assert.ok(precision(landing, f, []).ok)
  assert.ok(!precision(landing, { ...f, z: landing.target + 26 }, []).ok)
})
test('Gold adds a power-management challenge to First light without changing a standard pass', () => {
  const c = dispatch(missions[0], 0, false)
  for (const limit of [true, false]) {
    const f = start(c),
      tape = []
    let power = 0
    for (let i = 0; i < 3000 && !f.done; i++) {
      power = Math.max(
        0,
        Math.min(100, power + (limit && f.v > 162 ? -0.5 : 0.5)),
      )
      step(
        f,
        c,
        {
          x: 0,
          y: f.v >= 136 && !f.liftoff ? 1 : 0,
          throttle: power,
          brake: false,
          gear: f.liftoff ? 0 : 1,
        },
        1 / 60,
      )
      progress(c, f)
      if (!(i % 2)) tape.push({ attitude: f.attitude, pitch: f.pitch })
    }
    assert.ok(evaluate(c, f))
    assert.equal(precision(c, f, tape).ok, limit)
  }
})
test('Each aircraft can earn gold in an immediately rejected takeoff', () => {
  for (const k of [0, 1, 2]) {
    const c = dispatch(missions[3], k, false),
      f = start(c)
    let throttle = 0
    for (let i = 0; i < 2800 && !f.done; i++) {
      throttle = Math.max(
        0,
        Math.min(100, throttle + (f.abortNow ? -0.5 : 0.5)),
      )
      step(f, c, { x: 0, y: 0, throttle, brake: !!f.abortNow, gear: 1 }, 1 / 60)
      progress(c, f)
    }
    assert.ok(evaluate(c, f))
    assert.ok(precision(c, f, []).ok)
  }
})
