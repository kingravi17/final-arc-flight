import test from 'node:test'
import assert from 'node:assert/strict'
import { missions, dispatch, progress } from './public/missions.js'
import { start, step } from './public/flight.js'
import { flightTip, replayMarker } from './public/coach.js'
const practice = (n) => dispatch(missions[n], 0, false)
test('Missed rotation reports seconds from VR to timeout and marks VR in replay', () => {
  const c = practice(0),
    f = start(c),
    tape = []
  for (let i = 0; i < 4200 && !f.done; i++) {
    f.stickY = 0
    step(f, c, { throttle: 100, x: 0, y: 0 }, 1 / 60)
    progress(c, f)
    if (i % 2 === 0 || f.done) tape.push({ ...f })
  }
  assert.equal(f.crash, 'Rotation missed')
  const marker = replayMarker(c, tape)
  assert.equal(marker.label, 'Rotate')
  assert.ok(tape[marker.index - 1].v < 136 && tape[marker.index].v >= 136)
  const tip = flightTip(c, f, tape)
  assert.match(tip, /No pull detected/)
  assert.ok(
    tip.includes((f.t - tape[marker.index].t).toFixed(1) + ' s after ROTATE'),
  )
  assert.ok(tip.includes('↓'))
  tape[marker.index + 60].stickY = 1
  assert.match(flightTip(c, f, tape), /pulled 2.0 s after ROTATE/)
})
test('Gate debrief distinguishes radial miss from horizontal and vertical direction', () => {
  const c = practice(5),
    g = c.gates[0]
  const f = { ...start(c), x: g.x - 40, z: g.z, h: g.h }
  progress(c, f)
  assert.equal(f.failed, 'Missed gate 1')
  assert.match(flightTip(c, f), /10.0 m.*40.0 m left.*Bank right/)
  assert.deepEqual(replayMarker(c, [f]), { index: 0, label: 'Gate 1' })
  assert.match(
    flightTip(c, { ...f, x: g.x, h: g.h + 35 }),
    /5.0 m.*115 ft high.*descend/,
  )
  assert.match(flightTip(c, { ...f, x: g.x + 39 }), /right.*Bank left/)
})
test('Landing tips distinguish stopping early from overshooting. Replay targets the first cue', () => {
  const c = practice(1),
    f = {
      ground: true,
      v: 0,
      done: true,
      z: c.target - 80,
      contact: { sink: 390, td: 250 },
    }
  assert.match(flightTip(c, f), /short.*release the brake/i)
  assert.match(
    flightTip(c, { ...f, z: c.target + 80 }),
    /beyond the stop line.*hold the brake/i,
  )
  assert.deepEqual(
    replayMarker(c, [{}, { ...f, brakeCue: true }, { ...f, brakeCue: true }]),
    { index: 1, label: 'Brake cue' },
  )
  assert.equal(replayMarker(c, []), null)
})
test('Takeoff coaching distinguishes gear, lateral drift and a stall', () => {
  const c = practice(6),
    f = { h: 155, gear: 1, drift: 4 }
  assert.match(flightTip(c, f), /GEAR/)
  assert.match(flightTip(c, { ...f, drift: 8 }), /2.0 m beyond/)
  assert.match(
    flightTip(c, { ...f, stalled: true }, [{ stall: true, v: 119, h: 82 }]),
    /119 kt and 269 ft/,
  )
})
import { replayMarkers, flightReview } from './public/coach.js'
test('Each gate records signed offsets, its own replay and automatic widest-pass focus', () => {
  const c = practice(2)
  const f = start(c)
  const tape = []
  for (const [i, g] of c.gates.entries()) {
    f.z = g.z - 1
    tape.push({ ...f })
    f.z = g.z
    f.x = g.x + [2, -20, 9][i]
    f.h = g.h + [0, 10, 1][i]
    progress(c, f)
    tape.push({ ...f })
  }
  assert.equal(f.passed, 3)
  assert.equal(tape[1].ringPasses.length, 1)
  assert.equal(f.ringPasses[1].dx, -20)
  assert.equal(f.ringPasses[1].dy, 10)
  assert.match(flightTip(c, f, tape), /gate 2.*Bank right/)
  assert.deepEqual(replayMarker(c, tape), { index: 3, label: 'Gate 2' })
  assert.deepEqual(replayMarker({ ...c, replayGate: 0 }, tape), {
    index: 1,
    label: 'Gate 1',
  })
  assert.deepEqual(
    replayMarkers(c, tape).map((x) => x.index),
    [1, 3, 5],
  )
})
test('Raised pitch, late rotation, gear movement and stall are diagnosed from tape', () => {
  const c = { ...practice(0), real: true }
  const tape = [
    { t: 25, rolling: true, v: 133, pitch: 0, gear: 1, perf: { vr: 133 } },
    { t: 26, rolling: true, v: 141, pitch: 3, gear: 1 },
    { t: 28, liftoff: 900, v: 146, pitch: 10, gear: 1 },
    { t: 31, liftoff: 900, v: 150, pitch: 16.1, gear: 1 },
    { t: 34, liftoff: 900, v: 149, pitch: 11, gear: 0.98 },
    {
      t: 35,
      liftoff: 900,
      v: 148,
      pitch: 10,
      gear: 0.77,
      offTime: 28,
      perf: { vr: 133 },
    },
  ]
  const review = flightReview(c, tape.at(-1), tape)
  assert.match(review, /16.1°/)
  assert.match(review, /12°/)
  assert.match(review, /\+6.0 s/)
  assert.match(review, /8 kt late/)
  assert.match(review, /4.1° high/)
  assert.match(review, /Gear still moving/)
  assert.deepEqual(
    replayMarkers(c, tape).map((x) => x.label),
    ['Rotate', 'Liftoff', 'Pitch', 'Gear'],
  )
  tape[4].stall = true
  assert.match(flightReview(c, tape.at(-1), tape), /Stall at 149 kt/)
})
test('Landing review identifies late pressure compared with the first brake cue', () => {
  const c = practice(1),
    contact = { offset: 1, td: 290, sink: 350, bank: 2, speed: 141 }
  const tape = [
    { t: 0, v: 141, z: -350, h: 14 },
    { t: 2, v: 141, h: 0, contact, ground: true },
    { t: 4, ground: true, brakeCue: true },
    { t: 5, ground: true, brakePressure: 0.2 },
    { t: 20, ground: true, v: 0, z: c.target + 68, contact },
  ]
  const review = flightReview(c, tape.at(-1), tape)
  assert.match(review, /Braking began 1.0 s after the cue/)
  assert.doesNotMatch(review, /NaN|undefined/)
  assert.deepEqual(
    replayMarkers(c, tape).map((x) => x.index),
    [1, 2, 3],
  )
})

test('Gate replay catches the first bank and debrief separates overshoot from undershoot', () => {
  const c = practice(2)
  for (const i of [0, 1]) {
    const g = c.gates[i]
    const startX = i ? c.gates[i - 1].x : 0
    const sign = Math.sign(g.x - startX)
    const bank = sign < 0 ? 'left' : 'right'
    for (const error of [4, -4]) {
      const dx = sign * error
      const tape = Array.from({ length: 451 }, (_, k) => ({
        z: g.z - (450 - k) * 2,
        x: startX + ((g.x + dx - startX) * Math.max(0, k - 60)) / 390,
        passed: i,
        roll: k >= 67 && k < 190 ? sign * 10 : k >= 438 ? -sign * 2 : 0,
        stickX: k >= 60 && k < 180 ? sign : 0,
      }))
      const f = {
        ...tape[450],
        passed: 3,
        ringPasses: c.gates.map((_, n) =>
          n === i ? { dx, dy: 0, distance: 4 } : { dx: 0, dy: 0, distance: 0 },
        ),
        ringOffsets: c.gates.map((_, n) => (n === i ? 4 : 0)),
      }
      tape[450] = f
      const focus = replayMarkers(c, tape).find(
        (m) => m.label === 'Gate ' + (i + 1),
      )
      assert.equal(focus.index, 450)
      assert.equal(focus.startIndex, 30)
      const tip = flightTip(c, f, tape)
      assert.ok(
        tip.includes(
          error > 0
            ? `Release your ${bank} bank sooner`
            : `Hold your ${bank} bank a little longer`,
        ),
        tip,
      )
    }
  }
})
test('Crossing the gate centre then countersteering still counts as an overshoot', () => {
  const c = practice(2)
  const g = c.gates[1]
  const f = {
    passed: 3,
    ringOffsets: [1, 14.6, 2],
    ringPasses: [
      { distance: 1 },
      { dx: -14.6, dy: 0, distance: 14.6 },
      { distance: 2 },
    ],
  }
  const tape = [
    { passed: 1, x: g.x + 56, roll: -2, z: g.z - 1230 },
    { passed: 1, x: g.x - 1, roll: 9, z: g.z - 20 },
    { passed: 2, x: g.x - 14.6, roll: 7, z: g.z + 1 },
  ]
  assert.match(flightTip(c, f, tape), /Release your left bank sooner/)
})
