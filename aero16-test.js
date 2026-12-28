import test from 'node:test'
import assert from 'node:assert/strict'
import { daily, start, step, windAt } from './public/flight.js'
import { density, rated, resolvedForces, initial } from './public/realistic.js'
import ports from './public/ports.js'

const baseline = {
  ...daily('2026-12-26'),
  a: ports[0],
  real: true,
  manual: true,
  practice: true,
  load: 100,
  temp: 15,
  qnh: 1013,
  cross: 0,
  head: 0,
  gust: 0,
  wet: false,
  aircraft: 0,
}
const close = (value, expected, tolerance) =>
  assert.ok(Math.abs(value - expected) < tolerance, value + ' ≠ ' + expected)
function approach(opts = {}) {
  const c = { ...baseline, ...opts },
    f = start(c)
  const u = {
    x: 0,
    y: 0,
    gear: 1,
    flaps: 1,
    rudder: 0,
    throttle: f.power,
    brake: false,
  }
  return {
    c,
    f,
    u,
    tick: (frames, rate = 60) => {
      for (let i = 0; i < frames; i++) step(f, c, u, 1 / rate)
    },
  }
}
test('Realistic trim balances total airspeed, both wind components and thrust from the first frame', () => {
  for (let aircraft = 0; aircraft < 3; aircraft++)
    for (const cross of [-22, 0, 22]) {
      const { c, f, u, tick } = approach({
        aircraft,
        cross,
        head: 11,
        a: ports.find((p) => p.id === 'IXL'),
      })
      u.gear = f.gear // check the clean trim before commanding extension
      const { vs, vz, heading } = f
      close(Math.atan2(-vs, vz), Math.PI / 60, 1e-8)
      close(
        Math.sin((heading * Math.PI) / 180) *
          Math.hypot(cross * 0.514444, vz + c.head * 0.514444),
        -cross * 0.514444,
        1e-6,
      )
      tick(1)
      close(f.v, f.perf.ref, 1e-6)
      close(f.vx, 0, 1e-5)
      close(f.vz, vz, 1e-5)
      close(f.vs, vs, 1e-5)
    }
})
test('Engine force follows body attitude, with thrust lapse and engine spool time', () => {
  const { c, f, u, tick } = approach()
  const rho = density(c),
    power = f.power
  assert.ok(rated(c, rho, 100) < rated(c, rho, 0))
  const vector = resolvedForces(
    { ...f, pitch: 12, slip: 8 },
    f.perf.mass,
    0,
    0,
    0,
    0,
  )
  assert.ok(vector.normal > 0 && vector.lateral > 0 && vector.forward < 1)
  close(Math.hypot(vector.normal, vector.lateral, vector.forward), 1, 1e-8)
  u.throttle = 100
  tick(1)
  assert.ok(f.power > power && f.power < power + 2)
  tick(180)
  assert.ok(f.power > 90 && f.v > f.perf.ref)
})
test('A sudden crosswind changes slip before it changes body heading and ground velocity', () => {
  const { c, f, tick } = approach()
  tick(90)
  c.cross = 20
  tick(1)
  assert.ok(f.slip > 7 && Math.abs(f.heading) < 0.1 && Math.abs(f.vx) < 0.05)
  tick(120)
  assert.ok(f.heading < -6 && Math.abs(f.slip) < 0.4 && f.x > 0.1)
})
test('Transient turbulence washes out while a manual bank command remains held', () => {
  const { f, u, c, tick } = approach({ gust: 5.2 })
  tick(40)
  assert.ok(Math.abs(f.roll) > 0.1)
  c.gust = 0
  tick(180)
  close(f.roll, 0, 0.01)
  u.x = 1
  tick(24)
  u.x = 0
  tick(180)
  assert.ok(f.roll > 7)
  close(f.roll, f.bankTrim, 0.02)
})
test('Short-final shear includes a headwind gain, downward air and a subsequent loss', () => {
  const c = { ...baseline, shear: true }
  const samples = [-1300, -1136, -970, -804, -640].map((z) =>
    windAt(c, 55, z, 8),
  )
  assert.ok(samples[1].head > 7 && samples[3].head < -7)
  assert.ok(samples[2].up < -3 && samples[2].shear)
  assert.equal(samples[0].shear, false)
  assert.deepEqual(samples[2], windAt(c, 55, -970, 8))
})
test('Stall follows wing incidence and separation, with recovery after unloading', () => {
  const { f, u, tick } = approach()
  f.vz *= 0.7
  tick(1)
  assert.ok(f.v < f.stallSpeed && f.nearStall && !f.stall)
  f.pitch = 21
  tick(12)
  assert.ok(f.stall && f.separation > 0.35)
  f.pitch = 0
  u.throttle = 100
  tick(1)
  assert.ok(f.stall)
  tick(100)
  assert.ok(!f.stall && f.separation < 0.1)
})
function land(opts = {}, armed = true, rudder = 0, hz = 60) {
  const { c, f, u, tick } = approach(opts)
  u.throttle = initial(c,1).power // counter extra drag as gear extends
  f.armed = armed
  let flare, wheelLoad
  for (let i = 0; !f.done && i < hz * 130; i++) {
    if (f.h < 8) {
      flare ??= f.t
      u.throttle = 0
      u.y = +(f.t - flare < 0.35 - 1e-6)
      u.rudder = !f.ground && f.h < 6 ? rudder : 0
    }
    if (f.ground) {
      u.brake = true
      f.revOn = true
      if (f.t - f.touch >= 2) wheelLoad ??= f.wheelLoad
    }
    tick(1, hz)
  }
  assert.ok(f.done)
  return { ...f, wheelLoad }
}
test('Grip and spoilers determine braking distance. Wheel velocities settle to zero at the stop', () => {
  const dry = land(),
    wet = land({ wet: true }),
    stowed = land({}, false)
  assert.ok(!dry.crash && !wet.crash && !stowed.crash)
  assert.ok(
    dry.wheelLoad > stowed.wheelLoad + 0.25 &&
      dry.z + 100 < wet.z &&
      dry.z + 100 < stowed.z,
  )
  assert.equal(Math.hypot(dry.vx, dry.vz), 0)
  const fine = land({}, true, 0, 120)
  close(fine.z, dry.z, 6)
  close(fine.contact.sink, dry.contact.sink, 12)
})
test('A 25 kt crosswind needs rudder near touchdown, mirrored on either side of the runway', () => {
  const uncorrected = land({ cross: 25 })
  assert.equal(uncorrected.crash, 'Excessive crab')
  const left = land({ cross: -25 }, true, -1),
    right = land({ cross: 25 }, true, 1)
  assert.ok(!right.crash && !left.crash)
  close(left.x, -right.x, 0.01)
  close(left.z, right.z, 0.01)
})
test('A lightly turbulent approach can be flown without accumulating a permanent bank', () => {
  const f = land({ gust: undefined })
  assert.ok(f.contact && Math.abs(f.contact.offset) < 5 && !f.crash)
})
test('Wet tyres and simultaneous braking reduce the ability to arrest a lateral skid', () => {
  const slide = (wet, brake) => {
    const { f, u, tick } = approach({ wet })
    Object.assign(f, {
      ground: true,
      h: 0,
      z: 1200,
      power: 0,
      roll: 0,
      vs: 0,
      vz: 65,
      vx: 5,
      pitch: 0,
      spoiler: 1,
      brakePressure: +brake,
      armed: true,
    })
    Object.assign(u, { x: 0.1, throttle: 0, brake })
    tick(18)
    return f
  }
  const dry = slide(false, false),
    wet = slide(true, false),
    braked = slide(true, true)
  assert.ok(dry.vx < wet.vx && wet.vx < braked.vx && braked.vx < 5)
  assert.ok(braked.vz < wet.vz)
})
