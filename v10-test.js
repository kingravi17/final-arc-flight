import test from 'node:test'
import assert from 'node:assert/strict'
import { radio, alertId } from './public/radio.js'
import { warning, impactFrame } from './public/alerts.js'
import { daily, start } from './public/flight.js'
import { plan, initRoute, routeStep } from './public/route.js'
import { loadSite } from './public/geography.js'
import ports from './public/ports.js'
import { readFileSync } from 'node:fs'
test('Distinct voice priorities for terrain, descent rate, and stall', () => {
  const c = daily()
  const f = { ...start(c), h: 85, gear: 1, z: 150, vs: -7, vz: 71 }
  assert.equal(alertId(warning(c, f)), 0)
  assert.equal(alertId(warning(c, { ...f, h: 39, vs: -11 })), 1)
  assert.equal(alertId(warning(c, { ...f, stall: true })), 2)
  assert.equal(alertId(warning(c, { ...f, gear: 0 })), 5)
  assert.equal(alertId('TERRAIN · PULL UP'), 1)
  assert.equal(alertId('OBSTACLE · PULL UP'), 1)
  assert.equal(
    warning({ ...c, sector: 1 }, { ...f, clearance: 25 }),
    'TERRAIN · PULL UP',
  )
  radio()(null, c, f, 'SINK RATE')
})
test('Captain preset routes reach a full stop in both handoff roles', async () => {
  const lookup = (id) => ports.find((a) => a.id === id)
  for (const [departure, arrival] of [
    ['ZRH', 'INN'],
    ['DEL', 'IXL'],
    ['BOM', 'PNQ'],
  ]) {
    for (let i = 0; i < 3; i++) {
      const route = plan(lookup(departure), lookup(arrival))
      route.originGeo = await loadSite(route.from)
      route.destGeo = await loadSite(route.to)
      const c = {
        ...daily(),
        route,
        aircraft: i,
        captain: i % 2,
        cross: 3,
        head: 5,
        gust: 0.3,
        wet: false,
        vis: 'Clear',
      }
      initRoute(c)
      const f = { ...start(c), ap: true },
        u = { gear: 1, flaps: 0.5 }
      let hand = 0
      for (let k = 0; k < 80000 && !f.done; k++) {
        if (c.sector === 1 && f.s > route.length * 0.4 && hand < 10) {
          f.ap = false
          u.x = 0.08
          u.y = 0.04
          hand++
        } else f.ap = true
        routeStep(f, c, u, c.sector === 1 && f.d > 6600 ? 0.5 : 1 / 60)
      }
      assert.ok(
        hand > 0 && f.done && f.ground && !f.crash && f.v === 0,
        departure + ' ' + arrival + ' ' + i + ' ' + f.crash,
      )
    }
  }
})
test('Impact scene preserves telemetry and settles at terrain height', () => {
  const initial = {
    ...start(daily()),
    crash: 'Terrain strike',
    h: 1720,
    clearance: 2,
  }
  const late = impactFrame(initial, 2.5)
  assert.equal(late.h, 1718)
  assert.ok(late.slide > impactFrame(initial, 0.4).slide)
  assert.equal(initial.h, 1720)
})
test('New code, captain portraits and voice asset are available in the offline shell', () => {
  const sw = readFileSync('public/sw.js', 'utf8')
  for (const file of [
    'interior.js',
    'radio.js',
    'impact.js',
    'alerts.mp3',
    'captains.webp',
    'pilots.js',
    'pilot.css',
    'relief.js',
  ]) {
    assert.ok(sw.includes('/' + file))
    assert.ok(readFileSync('public/' + file).length > 400)
  }
})
