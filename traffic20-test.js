import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from './public/three.js'
import {
  lane,
  dispatchTime,
  circuit,
  cartTrain,
  servicePath,
  standOps,
  boarding,
} from './public/ramp20.js'
import { parkedStands } from './public/stands18.js'
import { loadSite } from './public/geography.js'
import airports from './public/ports.js'

test('Road fleet stops smoothly at the terminal and never crosses the ramp queue or people', () => {
  const point = (p, d, q) => [
    p.x + d * Math.cos(p.yaw) + q * Math.sin(p.yaw),
    p.z - d * Math.sin(p.yaw) + q * Math.cos(p.yaw),
  ]
  const train = Array.from({ length: 4 }, () => new T.Object3D())
  let last = 0
  for (let k = 0; k < 85 * 60; k++) {
    const time = k / 60,
      d = dispatchTime(time),
      speed = k ? ((d - last + circuit) % circuit) * 60 : 0
    assert.ok(speed <= 3.11, 'speed ' + speed)
    if (time % 42 < 4 && time % 42 > 0.1) assert.ok(speed < 0.001)
    last = d
    const front = lane(d),
      rear = lane(d + circuit / 3)
    cartTrain(train, time)
    const convoy = [
      front,
      rear,
      ...train.map((o) => ({
        x: o.position.x,
        z: o.position.z,
        yaw: o.rotation.y,
      })),
    ]
    for (let i = 0; i < convoy.length; i++) {
      const a = convoy[i]
      const length = i < 2 ? 4.63 : i === 2 ? 1.63 : 1.2
      const width = i < 2 ? 1.64 : 1
      for (const u of [-length, length])
        for (const w of [-width, width]) {
          const [x, z] = point(a, u, w)
          assert.ok(x > -44 && x < 13.5 && z > 9 && z < 37)
        }
      if (i >= 3) {
        const b = convoy[i - 1],
          span = Math.hypot(a.x - b.x, a.z - b.z)
        assert.ok(span > 2.96 && span < 3.01)
      }
      if (i === 0 || i === 1)
        for (let j = i + 1; j < convoy.length; j++) {
          const b = convoy[j]
          assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 13)
        }
    }
  }
})

test('Service pickup footprints stay inside the paved nose bay opposite the luggage train', () => {
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 1200; j++) {
        const { u, v, angle } = servicePath(j * 0.05, i, side)
        for (const dx of [-1.82, 1.82])
          for (const dz of [-1, 1]) {
            const a = side * (u + dx * Math.cos(angle) - dz * Math.sin(angle))
            const b = v + dx * Math.sin(angle) + dz * Math.cos(angle)
            assert.ok(a > 5.8 && a < 18 && b < -5.7 && b > -20)
          }
      }
    }
})

test('Remote ground service moves on real Haneda stands in three batches with a mobile cap', async () => {
  const a = airports.find((k) => k.id === 'HND'),
    geo = { ...(await loadSite(a)), roof: () => -Infinity }
  const scene = new T.Scene()
  const brush = new Proxy({}, { get: () => () => {} })
  const prev = globalThis.innerWidth
  try {
    globalThis.innerWidth = 360
    parkedStands({ a, geo }, scene, (x, z, b) => Math.abs(x) > b, [], brush)
    const tick = standOps(scene, { a, geo })
    assert.equal(typeof tick, 'function')
    const g = scene.getObjectByName('Service vehicles')
    assert.equal(g.children.length, 3)
    const main = g.children[0]
    tick({ x: 0, z: 0, h: 0, t: 0 }, 7)
    assert.ok(main.count > 0 && main.count <= 7)
    const old = main.instanceMatrix.array.slice()
    tick({ x: 0, z: 0, h: 0, t: 2 }, 7)
    const points = main.instanceMatrix.array
    assert.notDeepEqual(points, old)
    assert.ok(points.every(Number.isFinite))
    for (let k = 0; k < main.count; k++) {
      const x = points[k * 16 + 12],
        z = -points[k * 16 + 14]
      assert.ok(Math.abs(x) > 135)
      assert.notEqual(geo.ground(x, z), 7)
    }
    tick({ x: 0, z: -1700, h: 360, t: 5 }, 0)
    assert.equal(g.visible, false)
  } finally {
    if (prev === undefined) delete globalThis.innerWidth
    else globalThis.innerWidth = prev
  }
})

test('Gate 09 has one aircraft batch, a moving boarding queue and five moving bags', () => {
  for (const time of ['Day', 'Night']) {
    const root = new T.Group()
    const tex = () => null
    const update = boarding(root, { time, a: { id: 'BOM' } }, tex)
    assert.ok(root.getObjectByName('Gate 09 · Commuter turnaround'))
    root.children[0].geometry.computeBoundingBox()
    const bounds = root.children[0].geometry.boundingBox
    assert.ok(bounds.min.x > 13.5 && bounds.max.x < 43 && bounds.max.z < 37.5)
    update(true, 0)
    const people = root.children.find((m) => m.isInstancedMesh && m.count > 40)
    const bags = root.children.find((m) => m.isInstancedMesh && m.count === 5)
    const p = people.instanceMatrix.array.slice(),
      q = bags.instanceMatrix.array.slice()
    update(true, 1)
    assert.notDeepEqual(people.instanceMatrix.array, p)
    assert.notDeepEqual(bags.instanceMatrix.array, q)
    assert.ok(people.instanceMatrix.array.every(Number.isFinite))
    update(false, 5)
    assert.ok(!bags.visible && !people.visible)
  }
})
