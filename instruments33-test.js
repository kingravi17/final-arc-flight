import assert from 'node:assert/strict'
import test from 'node:test'
import { start, step } from './public/flight.js'
import { glass, reserveStatus, speedTarget, systemFault } from './public/displays.js'
import { reserveFlight, selectSystem } from './public/reserve33.js'
import { flapsFlight } from './public/flaps33.js'
import { reference } from './public/trace14.js'

// Read only the text painted by the same canvas code as the physical and tap panels.
function labels(c, f, mode, layout = 'full') {
  const text = []
  const g = new Proxy({
    canvas: { width: 400, height: 400 },
    fillText: value => text.push(String(value)),
    createLinearGradient: () => ({ addColorStop() {} }),
  }, { get: (obj, key) => obj[key] ?? (() => {}) })
  glass(g, f, c, mode, 2, false, layout === 'micro', layout === 'tray')
  return text
}

test('Half flaps uses the recorded higher approach bug, including in the airspeed trace', () => {
  const c = flapsFlight()
  const f = { ...start(c), perf: { ref: 140 } }
  assert.deepEqual(speedTarget(f, c), { label: 'VAPP', knots: 150 })
  assert.ok(labels(c, f, 0).includes('150'))
  assert.deepEqual(reference(1, c, f), [150, 'Approach'])
  assert.equal(reference(1, c, { ...f, speedBug: 151 })[0], 151)
  assert.equal(reference(1, c, { ...f, contact: {} })[0], null)
  assert.equal(speedTarget({ ...f, ground: true }, c), null)
  assert.equal(speedTarget(f, { ...c, sortie: undefined }).knots, 140)
})

test('A jammed flap stays at half travel while the lever still reads full', () => {
  const c = flapsFlight(), f = start(c)
  const tick = flaps => step(f, c, { x: 0, y: 0, gear: 1, flaps, throttle: 30 }, 1 / 60)
  for (let i = 0; i < 245; i++) tick(1)
  assert.equal(systemFault(f, c), 'FLAP JAM')
  for (const layout of ['full', 'tray', 'micro']) {
    const text = labels(c, f, 2, layout)
    for (const label of ['FLAPS', 'LEVER', '50%', '100%'])
      assert.ok(text.includes(label), layout + ' missing ' + label)
  }
  tick(0.5)
  assert.equal(systemFault(f, c), '')
  assert.ok(!labels(c, f, 2).includes('100%'))
})

test('Backup spoilers show actual travel and reverse selection precedes spool and stow', () => {
  const c = reserveFlight(), f = start(c)
  assert.ok(labels(c, f, 2).includes('OFF'))
  selectSystem(f, 'spoiler')
  assert.ok(labels(c, f, 2).includes('ARMED'))
  Object.assign(f, { ground: true, contact: {}, h: 0, touch: 0, z: 320, v: 108 })
  const tick = () => step(f, c, { x: 0, y: 0, brake: true, throttle: 0 }, 1 / 60)
  selectSystem(f, 'reverse')
  assert.ok(labels(c, f, 2, 'micro').includes('REV'))
  for (let i = 0; i < 30; i++) tick()
  assert.ok(f.spoiler > 0 && f.spoiler < 1 && f.reverse > 0 && f.reverse < 1)
  for (const layout of ['full', 'tray', 'micro']) {
    const text = labels(c, f, 2, layout)
    assert.ok(text.includes(Math.round(f.spoiler * 100) + '%'))
    assert.ok(text.includes(Math.round(f.reverse * 100) + '%'))
  }
  selectSystem(f, 'reverse')
  assert.ok(labels(c, f, 2, 'micro').includes('STOW'))
  assert.equal(reserveStatus(f), 'REV STOW')
  for (let i = 0; i < 120; i++) tick()
  assert.equal(reserveStatus(f), 'REV OFF')
  assert.equal(reserveStatus({ ...f, cutout33: true }), 'REV CUTOUT')
})
