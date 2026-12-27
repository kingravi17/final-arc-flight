import test from 'node:test'
import assert from 'node:assert/strict'
import ports from './public/ports.js'
import coords from './public/coords.js'
import { skyline, facade, cityProfile } from './public/skyline.js'
import {
  cityKit,
  regionalSlot,
  routeModel,
  nearestKit,
  parcelKey,
} from './public/district23.js'

test('36 airports have six local designs each and distinct material recipes', () => {
  const signatures = new Set(),
    families = new Set(),
    models = new Set()
  for (const a of ports) {
    const kit = cityKit(a.id)
    assert.equal(kit, nearestKit(coords, ...coords[a.id]))
    assert.equal(new Set(kit.designs).size, 6, a.id)
    signatures.add(JSON.stringify([kit.region, kit.walls, kit.designs]))
    families.add(kit.region)
    for (const d of kit.designs) models.add(d)
    for (const tone of [...kit.walls, ...kit.glass, ...kit.roofs])
      assert.ok(Number.isInteger(tone) && tone >= 0 && tone <= 0xffffff)
    const material = facade({ a, time: 'Day' })
    const s = {
      vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <color_fragment>',
      uniforms: {},
    }
    material.onBeforeCompile(s)
    assert.equal(s.uniforms.faRoof.value.length, 4)
    assert.ok(s.uniforms.faBays.value.x > 20)
    material.dispose()
  }
  assert.equal(signatures.size, ports.length)
  assert.equal(families.size, 11)
  assert.equal(models.size, 18)
})

const lots = Array.from({ length: 234 }, (_, i) => [
  3500 + i * 8.2,
  -2800 + (i % 7) * 27,
  0,
  9,
  [8, 18, 63][i % 3],
  8,
  0xaaaabb,
  0.2,
])
test('Regional profiles vary across adjacent plots, skip landmarks and remain stable after culling', () => {
  const districts = new Set()
  for (const a of ports) {
    const kit = cityKit(a.id)
    const ordered = lots.map((item) => regionalSlot(kit, item, 0))
    assert.equal(new Set(ordered).size, 7, a.id)
    for (let i = 5; i < lots.length; i += 5)
      assert.equal(ordered[i], regionalSlot(kit, lots[i], 0))
    for (const key of ['civic', 'annex', 'podium', 'crown']) {
      for (const item of lots.slice(0, 10))
        assert.equal(
          regionalSlot(kit, Object.assign([...item], { [key]: true }), 0),
          -1,
        )
    }
    districts.add(ordered.join(','))
  }
  assert.equal(districts.size, ports.length)
})

test('All six local silhouettes can be instanced per site in the existing material and obstacle volume', () => {
  for (const a of ports) {
    const found = new Set(),
      materials = new Set()
    let buildings = 0
    skyline({ a, time: 'Day' }, lots, (rows, geometry, material) => {
      if (geometry.type !== 'BufferGeometry') return
      materials.add(material)
      buildings += rows.length
      if (!geometry.name.startsWith(a.id + '-local-')) return
      found.add(geometry.name)
      const { position, normal } = geometry.attributes
      geometry.computeBoundingBox()
      for (const n of position.array)
        assert.ok(
          Math.abs(n) <= 0.500001,
          geometry.name + ' outside obstacle ' + n,
        )
      assert.ok(
        Math.abs(geometry.boundingBox.max.y - 0.5) < 1e-6,
        geometry.name + ' top',
      )
      assert.ok(
        Math.abs(geometry.boundingBox.min.y + 0.5) < 1e-6,
        geometry.name + ' base',
      )
      for (let i = 0; i < normal.count; i++)
        assert.ok(
          Math.abs(
            Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1,
          ) < 1e-5,
          geometry.name + ' degenerate',
        )
      geometry.dispose()
    })
    assert.equal(buildings, lots.length)
    assert.equal(found.size, 6, a.id)
    assert.equal(materials.size, 1)
    for (const m of materials) m.dispose()
  }
})

test('One cruise mesh supports eight stable layouts with a 30 triangle limit per lot', () => {
  const geometry = cityProfile()
  assert.equal(geometry.attributes.position.count / 3, 10)
  const layouts = new Set()
  for (const a of ports) {
    const kit = cityKit(a.id)
    for (let i = 0; i < 100; i++) {
      const key = parcelKey(i, 49000, kit.seed)
      const segments = routeModel(kit, key, i + 10)
      layouts.add(segments)
      assert.equal(segments, routeModel(kit, key, i + 10))
      assert.ok(segments.length <= 3)
      assert.equal(Math.max(...segments.map((s) => s[4])), 1)
      for (const [x, z, w, d, h] of segments) {
        assert.ok(
          Math.abs(x) + w * 0.5 <= 0.500001 &&
            Math.abs(z) + d * 0.5 <= 0.500001,
        )
        assert.ok(w > 0 && d > 0 && h > 0)
      }
    }
  }
  assert.equal(layouts.size, 8)
  geometry.dispose()
})
