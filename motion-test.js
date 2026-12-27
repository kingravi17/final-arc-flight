import assert from 'node:assert/strict'
import test from 'node:test'
import { daily, start } from './public/flight.js'
import ports from './public/ports.js'
import { plan, routeStep, initRoute } from './public/route.js'
import { routeSurface } from './public/earth.js'
function setup(cross = 0) {
  const route = plan(
    ports[0],
    ports.find((p) => p.id === 'JFK'),
  )
  const c = {
    ...daily('2026-12-24'),
    route,
    head: 0,
    cross,
    gust: 0,
    practice: true,
  }
  initRoute(c)
  c.sector = 1
  c.geo = routeSurface(route)
  const tas = 265 * 0.514444 * Math.exp(route.cruise / 19400)
  const f = {
    ...start(c),
    rolling: false,
    sector: 1,
    z: route.length / 2 - 5000,
    h: route.cruise,
    vs: 0,
    x: 0,
    vx: 0,
    vz: tas,
    v: 265,
    t: 7 * 3600,
    power: 46,
    gear: 0,
    flaps: 0,
    heading: 0,
    attitude: 3.4,
    wind: 0,
  }
  const u = { x: 0, y: 0, gear: 0, flaps: 0, throttle: 46 }
  function tick(seconds = 1, dt = 1 / 60) {
    for (let i = 0; i < Math.round(seconds / dt) && !f.done; i++)
      routeStep(f, c, u, dt)
  }
  return { f, c, u, tick }
}

test('Long hand-flight responds to both axes, then holds the new lane in a crosswind', () => {
  for (const cross of [0, 27, -93]) {
    const { f, c, u, tick } = setup(cross)
    tick(90)
    const lane = f.x,
      height = f.h
    let attitude = f.attitude
    u.x = 1
    u.y = 1
    for (let i = 0; i < 60; i++) {
      tick(1 / 60)
      assert.ok(Math.abs(f.attitude - attitude) <= 8 / 60 + 1e-8)
      attitude = f.attitude
    }
    assert.ok(f.h > height && f.vs > 4 && f.x > lane && f.roll > 12)
    u.x = u.y = 0
    tick(90)
    assert.ok(Math.abs(f.roll) < 0.01 && Math.abs(f.vx) < 0.01)
    const right = f.x,
      raised = f.h
    u.x = u.y = -1
    tick(1)
    assert.ok(f.h < raised && f.vs < -4 && f.x < right && f.roll < -12)
    u.x = u.y = 0
    tick(3600)
    assert.ok(!f.done && f.t > 28800)
    assert.ok(Math.abs(f.x - lane) < 0.5 && Math.abs(f.h - height) < 0.5)
    assert.ok(Math.abs(f.vx) < 0.01 && Math.abs(f.vs) < 0.01)
    assert.ok(Math.abs(f.yaw) < 5)
    f.ap = true
    tick(300, 0.5)
    assert.ok(Math.abs(f.x) < 0.1 && Math.abs(f.h - c.route.cruise) < 0.1)
  }
})

test('Pitch, bank and fan animation remain continuous through AP handoff and stick reversal', () => {
  const { f, u, tick } = setup(18)
  f.ap = true
  tick(60, 0.5)
  f.ap = false
  const initialFan = f.fan
  for (const side of [1, -1, 1, -1, 0]) {
    u.x = u.y = side
    for (let i = 0; i < 100; i++) {
      const pitch = f.attitude,
        roll = f.roll,
        vs = f.vs
      tick(1 / 60)
      assert.ok(Math.abs(f.attitude - pitch) <= 8 / 60 + 1e-8)
      assert.ok(Math.abs(f.roll - roll) < 1.5)
      assert.ok(Math.abs(f.vs - vs) <= 6.5 / 60 + 1e-8)
    }
  }
  assert.ok(Number.isFinite(f.fan) && f.fan !== initialFan && !f.done)
})

test('Holding back without adding power slows into stall, lowering the nose with power restores lift', () => {
  const { f, u, tick } = setup()
  u.y = 1
  tick(60)
  assert.ok(f.stall && f.vs < 0)
  u.y = -0.6
  u.throttle = 100
  tick(20)
  assert.ok(!f.stall && f.v > 130)
})

test('Decelerating to final translates cruise attitude to trim and completes the approach', () => {
  const { f, c, u } = setup(19)
  f.ap = true
  f.z = c.route.length - 25000
  f.h = c.route.to.elev * 0.3048 + 0.0524 * 20300
  f.v = 164
  f.vz = 89
  let transitioned = false
  for (let i = 0; i < 40000 && !f.done; i++) {
    const pitch = f.attitude,
      sector = c.sector
    routeStep(f, c, u, sector === 1 && f.d > 6600 ? 0.5 : 1 / 60)
    if (sector !== c.sector) {
      assert.ok(Math.abs(f.attitude - pitch) < 0.2)
      transitioned = true
    }
  }
  assert.ok(transitioned && f.done && f.ground && !f.crash && f.v === 0)
})
