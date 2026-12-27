import test from 'node:test'
import assert from 'node:assert/strict'
import { alertLevel } from './public/dock.js'
import { stripFit } from './public/cockpit.js'
import { warning, impactFrame, impactDistance } from './public/alerts.js'
import { damageRig, fragmentFlight } from './public/impact.js'
import * as T from './public/three.js'

const hit = Object.freeze({
  x: 3,
  z: 308,
  h: 25,
  t: 70,
  clearance: 0,
  heading: 170,
  vx: 36,
  vz: -48,
  vs: -12,
  groundSpeed: 60 / 0.514444,
  v: 130,
  gear: 1,
  roll: 8,
  attitude: -2,
  done: true,
  crash: 'Hard impact',
})

test('Cockpit lights and chase edges use the same warning priority and clear on the ground', () => {
  const c = { a: { len: 2300 }, geo: { altitude: () => 0 } }
  const f = { ...hit, done: false, nearStall: true, stall: true }
  assert.equal(alertLevel(warning(c, f)), 'warning')
  f.stall = false
  assert.equal(alertLevel(warning(c, f)), 'caution')
  f.ground = true
  assert.equal(alertLevel(warning(c, f)), '')
  assert.equal(alertLevel('BANK ANGLE'), 'caution')
  assert.equal(alertLevel('SINK RATE'), 'caution')
  assert.equal(alertLevel('WIND SHEAR'), 'warning')
  assert.equal(alertLevel('GEAR NOT DOWN'), 'warning')
})
test('A returning aircraft receives obstacle warnings behind the runway origin', () => {
  const c = {
    a: { len: 2600 },
    geo: { altitude: () => 0, roof: (x, z) => (z < 0 ? 250 : -Infinity) },
  }
  const f = {
    ...hit,
    done: false,
    gear: 1,
    h: 110,
    z: 200,
    x: 0,
    vs: 0,
    vx: 0,
    vz: -70,
  }
  assert.equal(warning(c, f), 'OBSTACLE · PULL UP')
  assert.equal(warning(c, { ...f, vz: 70 }), '')
})
test('The projected speed selector clears the stick for both seat heights in split landscape', () => {
  for (const [w, h] of [
    [339, 320],
    [395, 360],
    [452, 360],
    [577, 390],
    [568, 320],
    [844, 390],
  ]) {
    for (const high of [false, true]) {
      const lens = Math.tan(
        ((high ? (w / h > 2 ? 61 : 66) : 62) * Math.PI) / 360,
      )
      const angle = high
        ? Math.atan2(0.65, 0.859) - Math.atan((1 - 1 / h) * lens)
        : Math.atan2(0.6655, 1.176) - Math.atan(0.95 * lens)
      const sat = (x) => Math.min(1, Math.max(0, x))
      const eyeX =
        0.155 * sat((1.33 - w / h) / 0.43) - 0.14 * sat((450 - w) / 100)
      const { x, scale } = stripFit(w, h, angle, lens, eyeX, high)
      const px =
        h /
        (2 *
          lens *
          ((high ? 0.832 : 1.112) * Math.cos(angle) +
            (high ? 0.584 : 0.294) * Math.sin(angle)))
      assert.ok(w / 2 + px * (x - eyeX - 0.55 * scale) >= 98)
      assert.ok(w / 2 + px * (x - eyeX + 0.63 * scale) <= w - 5)
    }
  }
})
test('Skid follows signed world velocity with no gain of horizontal energy or telemetry mutation', () => {
  let prev = impactFrame(hit, 0)
  for (let frame = 1; frame < 170; frame++) {
    const f = impactFrame(hit, frame / 60)
    assert.ok(f.slide > prev.slide && f.groundSpeed < prev.groundSpeed)
    assert.ok(f.z < prev.z && f.x > prev.x)
    assert.ok(Math.abs(Math.hypot(f.x - hit.x, f.z - hit.z) - f.slide) < 1e-7)
    assert.equal(f.slide, impactDistance(f.impactSpeed, f.impactDrag, f.impact))
    assert.ok(f.h >= hit.h)
    prev = f
  }
  assert.equal(hit.gear, 1)
  assert.equal(hit.done, true)
  assert.ok(prev.gear < 0.01)
})
test('Water absorbs momentum and a slow runway excursion leaves the gear intact', () => {
  const dry = impactFrame(hit, 1.8)
  const wet = impactFrame({ ...hit, crash: 'Water impact' }, 1.8)
  const soft = impactFrame(
    { ...hit, ground: true, crash: 'Runway excursion', groundSpeed: 15, vs: 0 },
    1.8,
  )
  assert.ok(wet.slide < dry.slide && wet.hullDrop > dry.hullDrop)
  assert.equal(soft.gear, 1)
  assert.ok(soft.hullDrop < 0.25 && soft.impactEnergy < 0.1)
})
test('Ejected debris bounces with reduced energy and then stays put', () => {
  const first = fragmentFlight(9.81, 1),
    hop = fragmentFlight(9.81, 2.31)
  assert.ok(first.height > 4.9 && hop.height > 0 && hop.height < 0.5)
  assert.deepEqual(fragmentFlight(9.81, 4), fragmentFlight(9.81, 7))
  assert.equal(fragmentFlight(9.81, 7).height, 0)
})
test('Wing damage is asymmetric and fully reversible on retry including lights and vertex paint', () => {
  const jet = new T.Group(),
    geo = new T.BufferGeometry()
  const positions = [-17, 4, 0, 0, 0, 0, 17, 4, 0]
  const colors = new Array(9).fill(1)
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const tip = new T.Object3D()
  tip.position.set(-17, 4, 0)
  jet.add(new T.Mesh(geo), tip)
  const change = damageRig(jet)
  change(-1, 0.93)
  assert.ok(geo.attributes.position.getY(0) > 4)
  assert.equal(geo.attributes.position.getY(2), 4)
  assert.ok(tip.position.y > 4)
  change(0, 0)
  assert.deepEqual(Array.from(geo.attributes.position.array), positions)
  assert.deepEqual(Array.from(geo.attributes.color.array), colors)
  assert.deepEqual(tip.position.toArray(), [-17, 4, 0])
})
