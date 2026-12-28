import test from 'node:test'
import assert from 'node:assert/strict'
import { daily, start, step } from './public/flight.js'
import { plan, initRoute, routeStep } from './public/route.js'
import { fuelState } from './public/fuel34.js'
import { routeSurface } from './public/earth.js'
import ports from './public/ports.js'

function rig({ real = false, cruise = false, aircraft = 0, practice = true } = {}) {
  const c = {
    ...daily('2026-12-26'),
    a: ports[0],
    offset: 0,
    aircraft,
    practice,
    manual: real,
    real,
    load: 100,
    qnh: 1013,
    temp: 15,
    cross: 0,
    head: 0,
    gust: 0,
  }
  const f = start(c)
  if (cruise) {
    const r = (c.route = plan(c.a, ports.find((p) => p.id === 'JFK')))
    initRoute(c)
    c.sector = 1
    c.geo = routeSurface(r)
    Object.assign(f, {
      ...fuelState(c),
      sector: 1,
      z: r.length / 2 - 5000,
      h: r.cruise,
      v: 265,
      vz: 265 * 0.514444 * Math.exp(r.cruise / 19400),
      vx: 0,
      vs: 0,
      gear: 0,
      flaps: 0,
      power: 46,
      attitude: 3.4,
    })
  }
  const u = {
    throttle: f.power,
    gear: f.gear,
    flaps: f.flaps,
    x: 0,
    y: 0,
  }
  const tick = (seconds, dt = 1 / 60) => {
    for (let i = 0; i < Math.round(seconds / dt) && !f.done; i++)
      (cruise ? routeStep : step)(f, c, u, dt)
  }
  return { f, c, u, tick }
}

// Sum principal-angle differences independently of the game's wrap logic.
function sweep({ f, tick }, direction, seconds) {
  let travelled = 0,
    outbound = false
  for (let s = 0; s < seconds; s++) {
    const before = f.heading
    tick(1)
    assert.ok(!f.done && Math.abs(f.heading) <= 180)
    const degrees = ((f.heading - before + 540) % 360) - 180
    if (s > 2) assert.ok(degrees * direction > 0.2, 'turn stopped at ' + f.heading)
    assert.ok(Math.abs(degrees) < 10)
    travelled += degrees * direction
    if (f.vz < -50) outbound = true
  }
  assert.ok(outbound, 'a reciprocal course must travel away from the runway')
  return travelled
}

test('Holding either direction through north produces two continuous cruise orbits', () => {
  for (const direction of [-1, 1]) {
    const state = rig({ cruise: true })
    state.u.x = direction
    const angle = sweep(state, direction, 540)
    assert.ok(angle > 720 && angle < 750)
    state.u.x = 0
    state.tick(6)
    const heading = state.f.heading
    state.tick(8)
    assert.ok(Math.abs(state.f.roll) < 0.01)
    assert.ok(Math.abs(state.f.heading - heading) < 0.01)
    state.u.x = -direction
    state.tick(4)
    assert.ok(state.f.roll * direction < -29)
  }
})

test('Cruise NAV can return from a near-reciprocal course in a crosswind', () => {
  for (const direction of [-1, 1]) {
    const { f, c, u, tick } = rig({ cruise: true })
    c.cross = 21 * direction
    u.x = direction
    tick(127)
    assert.ok(f.heading * direction > 169 && f.vz < -200)
    assert.ok(Math.abs(f.x) > 18000)
    f.ap = true
    tick(800, 0.5)
    assert.ok(!f.done && Math.abs(f.x) < 0.1 && f.vz > 200)
    assert.ok(Math.abs(f.vx) < 0.05 && Math.abs(f.roll) < 0.01)
  }
})

test('A partial stick command keeps turning. A short nudge still aligns the runway', () => {
  const { f, u, tick } = rig({ cruise: true })
  u.x = -0.35
  tick(40)
  const previous = f.heading
  tick(35)
  assert.ok(previous < -10 && f.heading < previous - 10)
  const approach = rig()
  approach.u.x = 1
  approach.tick(0.6)
  approach.u.x = 0
  approach.tick(20)
  assert.ok(approach.f.x > 3 && Math.abs(approach.f.heading) < 0.1)
})

test('Airborne local turns can pass 90°, 180° and 360° without a false missed runway', () => {
  for (const real of [false, true]) {
    for (const direction of [-1, 1]) {
      const state = rig({ real })
      state.f.h = 1600 // start high enough to complete a descending turn
      state.u.x = direction
      assert.ok(sweep(state, direction, 95) > 360)
    }
  }
})

function overpull(opts) {
  const state = rig(opts)
  const { f, u, tick } = state
  u.y = 1
  let warned = false
  for (let i = 0; i < 60 * 15 && !f.stall && !f.done; i++) {
    tick(1 / 60)
    if (f.nearStall && !f.stall) warned = true
  }
  assert.ok(warned && f.stall)
  tick(1)
  assert.ok(f.separation > 0.9)
  return state
}

test('An established stall keeps sinking after release, including on the daily approach', () => {
  for (const opts of [{}, { practice: false }, { real: true }]) {
    const { f, u, tick } = overpull(opts)
    u.y = 0
    const entry = f.h
    tick(5)
    assert.ok(f.stall && f.vs < -10 && f.h < entry - 20)
    tick(20)
    assert.ok(f.done && f.crash && f.h === 0)
    assert.ok(f.vs < -25)
  }
})

test('Active unloading reattaches the wing after an altitude cost on all three aircraft', () => {
  for (const real of [true, false]) {
    for (const aircraft of [0, 1, 2]) {
      const { f, u, tick } = overpull({ aircraft, real })
      const entry = f.h
      u.y = -1
      u.throttle = 95
      tick(1)
      assert.ok(f.stall)
      for (let i = 0; i < 240 && f.stall; i++) {
        if (f.alpha < 7) u.y = 0
        tick(1 / 60)
      }
      assert.ok(!f.stall && f.separation < 0.12)
      u.y = 0
      tick(4)
      // Require a safe margin over this wing's current stall speed, including bank.
      assert.ok(!f.done && !f.stall && !f.nearStall && f.v > f.stallSpeed * 1.15 && f.h < entry - 15)
    }
  }
})

test('Cruise stall recovery carries vertical momentum and consumes height', () => {
  const { f, u, tick } = rig({ cruise: true })
  u.y = 1
  tick(60)
  assert.ok(f.stall && f.vs < -20)
  const entry = f.h
  u.y = 0
  tick(5)
  assert.ok(f.stall && f.h < entry - 80)
  u.y = -0.6
  u.throttle = 100
  tick(18)
  assert.ok(!f.stall && f.v > 140 && f.h < entry - 280)
})
