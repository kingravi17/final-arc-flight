import assert from 'node:assert/strict'
import test from 'node:test'
import { daily, start } from './public/flight.js'
import { fleet } from './public/fleet.js'
import { loadSite } from './public/geography.js'
import ports from './public/ports.js'
import { initRoute, plan, routeStep } from './public/route.js'

const airport = id => ports.find(port => port.id === id)
async function flight(aircraft, from, to, { fast = true, cross = 3, head = 5 } = {}) {
  const route = plan(airport(from), airport(to))
  route.originGeo = await loadSite(route.from)
  route.destGeo = await loadSite(route.to)
  const c = {
    ...daily('2026-12-26'), aircraft, route, practice: true,
    cross, head, gust: .3, wet: true,
  }
  initRoute(c)
  const f = { ...start(c), ap: true, selected: [15, 25, 35][aircraft] }
  const u = { gear: 1, flaps: .5 }
  const phases = new Set()
  const samples = {}
  const distances = [40000, 18000, 13000, 10000, 7000, 5000, 0]
  for (let i = 0; i < 200000 && !f.done; ++i) {
    const { sector, attitude, rolling, v } = f
    // Controls use half-second substeps at high rates and return to the
    // normal integrator before the terminal model takes over.
    const accelerated = fast && c.sector === 1 && f.d > 8200
    routeStep(f, c, u, accelerated ? .5 : 1 / 60)
    phases.add(f.phase)
    if (rolling && u.y > 0) samples.rotation ??= { v, bug: f.speedBug }
    if (f.s >= 4900) samples.departure ??= { ...f }
    if (f.s > route.length / 2) samples.midpoint ??= { ...f }
    if (f.d <= distances[0]) samples[distances.shift()] = { ...f }
    if (sector !== undefined && sector !== f.sector)
      assert.ok(Math.abs(f.attitude - attitude) < .2, 'pitch discontinuity')
    assert.ok(!f.stall && !f.nearStall, fleet[aircraft].name + ' ' + f.phase)
  }
  assert.ok(f.done && f.ground && !f.crash && !f.bounce && f.v === 0, f.crash)
  assert.ok(f.z < route.to.len && Math.abs(f.contact.offset) < 3)
  assert.ok(f.contact.td > 150 && f.contact.td < 500 && f.contact.sink < 550)
  return { f, phases: [...phases], samples }
}

test('Captain rotates, climbs, selects cruise speed and configures for high-field VREF', async () => {
  const distances = []
  for (const aircraft of [0, 1, 2]) {
    const { vr, ref, stall } = fleet[aircraft]
    const { f, phases, samples: p } = await flight(aircraft, 'DEL', 'IXL', { cross: -19 })
    distances.push(f.liftoff)
    assert.deepEqual(phases, ['ROLL', 'CLIMB', 'CRUISE', 'DESCENT', 'FINAL', 'FLARE', 'BRAKE'])
    assert.equal(p.rotation.bug, vr)
    assert.ok(p.rotation.v >= vr && p.rotation.v < vr + .2)
    assert.equal(p.departure.speedBug, ref + 25)
    assert.ok(Math.abs(p.departure.v - p.departure.speedBug) < 2)
    assert.equal(p.departure.gear + p.departure.flaps, 0)
    assert.equal(p.midpoint.speedBug, [255, 265, 275][aircraft])
    assert.ok(Math.abs(p.midpoint.v - p.midpoint.speedBug) < .2)
    const arrival = [40000, 18000, 13000, 10000, 7000].map(d => p[d])
    assert.deepEqual(arrival.map(s => [s.gear, s.flaps]),
      [[0, 0], [0, .5], [1, .5], [1, 1], [1, 1]])
    for (let i = 1; i < arrival.length; i++) {
      assert.ok(arrival[i].speedBug < arrival[i - 1].speedBug)
      assert.ok(arrival[i].v < arrival[i - 1].v)
    }
    for (const d of [7000, 5000, 0]) {
      assert.equal(p[d].speedBug, ref)
      assert.ok(Math.abs(p[d].v - ref) < 1)
      assert.ok(Math.abs(p[d].stallSpeed - stall) < .5)
    }
    assert.ok(f.contact.speed < ref && f.contact.speed > ref - 10)
  }
  assert.ok(distances[1] < distances[0] && distances[0] < distances[2])
})

test('High-rate and 60 Hz short flights converge on the same approach and stop', async () => {
  for (const aircraft of [0, 1, 2]) {
    const normal = await flight(aircraft, 'BOM', 'PNQ', { fast: false })
    const fast = await flight(aircraft, 'BOM', 'PNQ')
    assert.deepEqual(fast.phases, normal.phases)
    assert.ok(Math.abs(fast.samples[5000].v - normal.samples[5000].v) < 1)
    assert.ok(Math.abs(fast.f.contact.sink - normal.f.contact.sink) < 15)
    assert.ok(Math.abs(fast.f.z - normal.f.z) < 8)
  }
})

test('High-field departures retain stall margin through rotation and cleanup', async () => {
  for (const aircraft of [0, 1, 2])
    await flight(aircraft, 'IXL', 'DEL', { cross: 23, head: -10 })
})
