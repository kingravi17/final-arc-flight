import test from 'node:test'
import assert from 'node:assert/strict'
import { engineEnvelope, carrierSight } from './public/carrierView.js'
import { carrierStart, deckHeight, deckRoll } from './public/carrier.js'
import { Group, Vector3 } from './public/three.js'

const storm = {
  time: 'Night',
  vis: 'Storm',
  carrier: true,
  offset: -52,
  head: 11,
  cross: 19,
  gust: 3.8,
  wet: true,
}
const rad = Math.PI / 180

test('Exhaust tracks engine spool and reaches reheat above 88 percent', () => {
  for (const t of [0, 0.12, 3.22, 8.3, 84, 288]) {
    let last = 0
    for (let p = 0; p <= 100; p++) {
      const plume = engineEnvelope(p, t)
      assert.ok(plume.length > last)
      assert.ok(plume.reheat >= 0 && plume.reheat <= 1)
      if (p <= 88) assert.equal(plume.reheat, 0)
      last = plume.length
    }
    assert.equal(engineEnvelope(100, t).reheat, 1)
    assert.ok(engineEnvelope(100, t).length > 3 * engineEnvelope(57, t).length)
    assert.ok(engineEnvelope(14, t).length < 1)
  }
})

test('Fixed-time exhaust replay is deterministic and bounded', () => {
  assert.deepEqual(engineEnvelope(-50), engineEnvelope(0))
  assert.deepEqual(engineEnvelope(120), engineEnvelope(100))
  const frame = engineEnvelope(93, 21.17)
  engineEnvelope(72, 100)
  assert.deepEqual(engineEnvelope(93, 21.17), frame)
  assert.ok(frame.reheat > 0 && frame.reheat < 1)
})

test('Small screens retain the storm deck while crabbing without limiting turns', () => {
  const f = carrierStart(storm)
  const target = Math.atan2(f.x, 70 - f.z)
  const small = carrierSight(f, true, true)
  const wide = carrierSight(f, false, false)
  assert.ok(Math.abs(small - target) < 1.6 * rad)
  assert.ok(Math.abs(small - target) < Math.abs(wide - target))
  for (const heading of [-170, -132, -40, 40, 80, 174]) {
    assert.equal(carrierSight({ ...f, heading }, true, true), -heading * rad)
  }
  assert.equal(carrierSight({ ...f, z: 78 }, true, true), -f.heading * rad)
})

test('Visual deck and moving tyre contact heights agree to two centimetres', () => {
  for (const c of [
    storm,
    { ...storm, vis: 'Clear', time: 'Day' },
    { ...storm, time: 'Dusk', vis: 'Haze' },
  ]) {
    for (let t = 0; t < 60; t += 0.34) {
      const y = deckHeight(t, 0, c)
      const pose = new Group().rotation.set(
        Math.atan((deckHeight(t, 300, c) - y) / 300),
        0,
        -deckRoll(t, c) * rad,
        'XYZ',
      )
      for (const z of [0, 52, 78, 137, 300])
        for (const x of [-12, 0, 13, 29]) {
          const deck = new Vector3(x, 0, -z).applyEuler(pose)
          assert.ok(Math.abs(y + deck.y - deckHeight(t, z, c, x)) < 0.02)
        }
    }
  }
})
