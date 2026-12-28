import test from 'node:test'
import assert from 'node:assert/strict'
import { flareDrill, flareCue, flareReport } from './public/flare17.js'
import { missions, dispatch } from './public/missions.js'
import { hangar } from './public/dispatch.js'
import { daily, start, step, papi } from './public/flight.js'
import { loadSite } from './public/geography.js'
import { fleet } from './public/fleet.js'

const airport = missions[1].a
const geo = await loadSite(airport)
const config = (aircraft = 0) => ({
  ...flareDrill(airport, aircraft, false),
  geo,
})
function run(c, height = 25, duration = 0, strength = 1) {
  const f = start(c)
  let since
  for (let i = 0; i < 1900 && !f.done; i++) {
    if (f.h / 0.3048 <= height) since ??= f.t
    const y = f.t - since < duration ? strength : 0
    step(f, c, { x: 0, y, throttle: 48 }, 1 / 60)
  }
  assert.ok(f.done)
  return f
}

test('Flare drill starts aligned and trimmed and ends at first contact', () => {
  const c = config()
  assert.ok(c.practice && c.guided && !c.mission && !c.date)
  const f = start(c)
  assert.deepEqual(
    [f.x, f.z, f.h, f.v, f.power, papi(f)],
    [0, -900, 1200 * 0.0524, 140, 48, 2],
  )
  const result = run(c)
  assert.ok(result.t > 17 && result.t < 18 && result.ground && result.v > 130)
  assert.equal(result.t, result.touch)
  assert.equal(result.z, result.contact.td)
  assert.match(flareReport(result).tip, /No flare/)
  assert.deepEqual(run(c), result)
  for (const aircraft of fleet.keys()) {
    const pulled = run(config(aircraft), 25, 0.55)
    assert.ok(flareReport(pulled).soft)
    assert.ok(pulled.contact.sink < result.contact.sink)
    assert.equal(pulled.flareFeet, 25)
    assert.ok(Math.abs(pulled.flareSeconds - 0.55) < 0.02)
  }
})

test('Keyboard and stick prompts guide pull, release and recovery from an early pull', () => {
  const c = config()
  const f = { ...start(c), h: 24 * 0.3048 }
  assert.match(flareCue(f, true), /↓/)
  assert.match(flareCue(f, false), /PULL DOWN/)
  for (let i = 0; i < 33; i++)
    step(f, c, { x: 0, y: 0.7, throttle: 48 }, 1 / 60)
  assert.match(flareCue(f, false), /RELEASE STICK/)
  step(f, c, { x: 0, y: 0, throttle: 48 }, 1 / 60)
  assert.match(flareCue(f, true), /SETTLE/)
  assert.match(flareCue({ ...f, flareFeet: 55 }, true), /FLARE/)
  assert.match(flareReport(run(c, 45, 0.6)).tip, /early/)
  assert.match(flareReport(run(c, 25, 2)).tip, /sooner/)
})

test('First bounce and hard impact end the drill without credit', () => {
  const c = config()
  const bounce = run(c, 15, 2, -1)
  assert.equal(bounce.t, bounce.bounce)
  assert.equal(flareReport(bounce).safe, false)
  const crash = run(c, 25, 2, -1)
  assert.equal(crash.crash, 'Hard impact')
  assert.equal(flareReport(crash).safe, false)
})

test('Normal practice, missions and daily flights still need rollout', () => {
  const mission = dispatch(missions[1], 0, false)
  const { mission: _, ...practice } = mission
  for (const c of [practice, mission, daily('2026-12-24')]) {
    const f = start(c)
    assert.equal(f.z, -4550)
    Object.assign(f, { z: 320, x: 0, h: 0.01, gear: 1 })
    step(f, c, { y: 0, x: 0, gear: 1, throttle: 48 }, 1 / 60)
    assert.ok(f.contact && !f.done)
  }
})

test('Briefing starts an unranked drill with a session-only best and instant retry', () => {
  let page,
    c,
    retried = false
  const elements = {}
  globalThis.document = {
    querySelector: (s) =>
      (elements[s] ??= { addEventListener() {}, focus() {} }),
  }
  globalThis.matchMedia = () => ({ matches: false })
  try {
    const ops = hangar(
      (html) => (page = html),
      (flight) => (c = flight),
      () => 0,
      () => assert.fail('Unexpected write'),
    )
    ops.lesson()
    assert.match(page, /id="startMission"/)
    assert.match(page, /type="button" id="flareDrill"/)
    document.querySelector('#seat').selectedIndex = 1
    elements['#craft'].selectedIndex = 2
    elements['#flareDrill'].onclick()
    assert.ok(c.pilotView && c.aircraft === 2 && !c.mission && !c.date)
    ops.flareResult(c, run(c), () => (retried = true))
    assert.doesNotMatch(page, /Session best/)
    assert.equal(c.flareDrill.best, null)
    elements['#again'].onclick()
    assert.ok(retried)
    ops.flareResult(c, run(c, 25, 0.55), () => {})
    assert.match(page, /Session best/)
    const best = c.flareDrill.best
    ops.flareResult(c, { ...run(c), contact: { sink: 110 } }, () => {})
    assert.equal(c.flareDrill.best, best)
    ops.flareResult(c, { ...run(c, 25, 0.55), contact: { sink: 224 } }, () => {})
    assert.match(page, /New best/)
    elements['#fullLanding'].onclick()
    assert.match(page, /id="startMission"/)
    assert.equal(elements['#craft'].selectedIndex, 2)
    assert.equal(elements['#seat'].selectedIndex, 1)
    elements['#flareDrill'].onclick()
    assert.equal(c.flareDrill.best, null)
  } finally {
    delete globalThis.document
    delete globalThis.matchMedia
  }
})
