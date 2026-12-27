import test from 'node:test'
import assert from 'node:assert/strict'
import { hangarBays } from './public/landscape.js'
import * as T from './public/three.js'
import mle from './public/site-MLE.js'
import innsbruck from './public/site-INN.js'
import site from './public/site-BOM.js'

test('Mumbai runway 09 maintenance row has varied roofs inside the mapped heights', () => {
  const row = hangarBays(false)
  const profiles = new Set()
  for (const index of [104, 114, 115, 116]) {
    const [, , pts] = site.osm.buildings[index]
    const xs = pts.filter((_, i) => i % 2 === 0)
    const zs = pts.filter((_, i) => i % 2)
    const mean = (values) => values.reduce((a, b) => a + b) / values.length
    const args = [pts, 1, 6, mean(xs), mean(zs)]
    const bay = hangarBays(false)
    assert.ok(row.add(...args))
    assert.ok(bay.add(...args))
    const g = bay.mesh().geometry
    const { position, color, normal } = g.attributes
    const roof = new Set()
    assert.equal(color.count, position.count)
    assert.ok(normal.array.every(Number.isFinite))
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        z = -position.getZ(i),
        y = position.getY(i)
      assert.ok(x >= Math.min(...xs) && x <= Math.max(...xs))
      assert.ok(z >= Math.min(...zs) && z <= Math.max(...zs))
      assert.ok(y >= -3 && y <= 7)
      if (y > 5) roof.add(y.toFixed(2))
    }
    assert.ok(roof.has('7.00'))
    profiles.add([...roof].join(','))
  }
  assert.ok(profiles.size >= 3)
  const batch = row.mesh()
  assert.equal(batch.geometry.groups.length, 0)
  assert.ok(batch.geometry.index.count < 4 * 350 * 3)
})

test('Irregular buildings keep traced geometry, hangar complexity is bounded', () => {
  const bays = hangarBays(true)
  assert.equal(bays.add([0, 0, 0, 20, 40, 20, 30, 3, 0, 0], 0, 7, 18, 9), false)
  assert.equal(bays.add(site.osm.buildings[1][2], 0, 14, -400, 510), false)
  assert.equal(bays.mesh(), null)
  const square = [0, 0, 0, 44, 40, 44, 40, 0, 0, 0]
  for (let i = 0; i < 34; i++)
    assert.equal(bays.add(square, 1, 9, i, 23), i < 32)
  assert.ok(bays.mesh().geometry.index.count < 32 * 350 * 3)
  const canopy = hangarBays(false)
  canopy.concourse(
    (x, z) => x,
    (x, z) => z,
    93,
    21,
    21,
    0.43,
  )
  const { position } = canopy.mesh().geometry.attributes
  for (let i = 0; i < position.count; i++) {
    assert.ok(position.getZ(i) < 2.43 && position.getZ(i) >= 0)
    assert.ok(position.getY(i) <= 21 && position.getY(i) >= 0)
  }
})

test('The four adjacent Mumbai hangars have different roof plates and complete UVs', () => {
  const roofs = new Set()
  for (const index of [104, 114, 115, 116]) {
    const pts = site.osm.buildings[index][2]
    const sum = (side) =>
      pts.filter((_, k) => k % 2 === side).reduce((a, b) => a + b, 0) / 5
    const bays = hangarBays(false)
    assert.ok(bays.add(pts, 0, 6, sum(0), sum(1)))
    const batch = bays.mesh()
    const { position, uv, normal } = batch.geometry.attributes
    assert.equal(uv.count, position.count)
    assert.ok(uv.array.every(Number.isFinite))
    assert.ok(normal.array.every(Number.isFinite))
    const tiles = new Set()
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i)
      if (u < 0) continue
      assert.ok(u > 0 && u < 1 && v > 0 && v < 1)
      const tile = (3 - Math.floor(v * 4)) * 4 + Math.floor(u * 4)
      tiles.add(tile)
      if (i === 0) roofs.add(tile)
    }
    assert.ok([...tiles].some((id) => id >= 8 && id <= 11))
    assert.ok([...tiles].some((id) => id >= 12))
    assert.ok(batch.geometry.groups.length === 0)
  }
  assert.equal(roofs.size, 4)
})

test('The full concave Mumbai passenger terminal has an upward-facing roof matching its surveyed area', () => {
  const [area, height, pts] = site.osm.buildings[0]
  const corners = []
  for (let i = 0; i < pts.length; i += 2)
    corners.push(new T.Vector2(pts[i], pts[i + 1]))
  const extrusion = new T.ExtrudeGeometry(new T.Shape(corners), {
    bevelEnabled: false,
    depth: height + 4,
  })
  extrusion.rotateX(-Math.PI / 2)
  extrusion.translate(0, -4, 0)
  const ramp = hangarBays(false)
  ramp.terminalRoof(extrusion, pts, 0.7, height)
  const mesh = ramp.mesh()
  if (!mesh) return assert.ok(extrusion.groups[0].count > 0)
  const { position, uv, normal } = mesh.geometry.attributes
  const indices = mesh.geometry.index.array
  assert.equal(uv.count, position.count)
  assert.ok(uv.array.every((v) => v > 0 && v < 1))
  let total = 0
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]]
    const x = (k) => position.getX(k),
      z = (k) => position.getZ(k)
    assert.ok(normal.getY(a) > 0.99)
    assert.equal(position.getY(b), height)
    total +=
      Math.abs((x(b) - x(a)) * (z(c) - z(a)) - (x(c) - x(a)) * (z(b) - z(a))) /
      2
  }
  assert.ok(Math.abs(total - area) / area < 0.02, String(total))
})

test('Terminal vaults occupy mapped concourses and keep the existing maximum obstacle height', () => {
  for (const [id, airport, index] of [
    ['BOM', site, 0],
    ['BOM', site, 1],
    ['MLE', mle, 0],
    ['INN', innsbruck, 0],
  ]) {
    const [area, h, pts] = airport.osm.buildings[index]
    const height = h > 5 ? h : Math.sqrt(area) * 0.089
    const floor = 33
    const bays = hangarBays(false)
    const offset = bays.terminalVault(pts, floor, height, area, id, 0.8)
    assert.ok(offset > 2 && offset < height * 0.4, id)
    const mesh = bays.mesh()
    const { position, uv, normal } = mesh.geometry.attributes
    assert.equal(uv.count, position.count)
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(normal.array.every(Number.isFinite))
    const xs = pts.filter((_, k) => k % 2 === 0),
      zs = pts.filter((_, k) => k % 2 === 1)
    let peak = 0
    for (let i = 0; i < position.count; i++) {
      assert.ok(
        position.getX(i) >= Math.min(...xs) - 0.33 &&
          position.getX(i) <= Math.max(...xs) + 0.33,
      )
      assert.ok(
        -position.getZ(i) >= Math.min(...zs) - 0.33 &&
          -position.getZ(i) <= Math.max(...zs) + 0.33,
      )
      const y = position.getY(i) - floor
      peak = Math.max(peak, y)
      assert.ok(y >= height - offset - 0.0001 && y <= height + 0.0001)
    }
    assert.ok(Math.abs(peak - height) < 0.0001)
    const indices = mesh.geometry.index.array
    let projected = 0
    for (let k = 0; k < indices.length; k += 3) {
      const a = indices[k],
        b = indices[k + 1],
        c = indices[k + 2]
      if (
        normal.getY(a) < 0.65 ||
        normal.getY(b) < 0.65 ||
        normal.getY(c) < 0.65
      )
        continue
      const x = (j) => position.getX(j),
        z = (j) => position.getZ(j)
      projected +=
        Math.abs(
          (x(b) - x(a)) * (z(c) - z(a)) - (z(b) - z(a)) * (x(c) - x(a)),
        ) / 2
    }
    assert.ok(
      Math.abs(projected - area) < area * 0.03,
      id + ' projected ' + projected + ' vs ' + area,
    )
    assert.ok(indices.length / 3 < 2800)
    assert.equal(mesh.geometry.groups.length, 0)
  }
})
test('Small sheds and narrow sites never receive a terminal roof', () => {
  const row = hangarBays(false)
  const p = [0, 0, 0, 20, 420, 20, 420, 0, 0, 0]
  assert.equal(row.terminalVault(p, 0, 20, 14000, 'BOM', 0.41), 0)
  assert.equal(
    row.terminalVault(site.osm.buildings[1][2], 0, 6, 59018, 'BOM', 0.42),
    0,
  )
  assert.equal(row.mesh(), null)
})
