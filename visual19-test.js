import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from './public/three.js'
import airports from './public/ports.js'
import { loadSite } from './public/geography.js'
import { blockProfile, skyline, controlTower } from './public/skyline.js'
import {
  erosionMap,
  localLandCells,
  patchGrid,
  refinePatch,
} from './public/relief.js'
import { forGPU, moraine19 } from './public/surface15.js'

const airport = (code) => airports.find((a) => a.id === code)
const shapeSamples = () =>
  Array.from({ length: 750 }, (_, i) => [
    ((i * 2017) % 3300) - 1650,
    ((i * 701) % 5400) - 4100,
    0,
    22 + (i % 13),
    [72, 13, 17, 21, 9][i % 5],
    23,
    0x67809f,
    0.11,
  ])

test('Eight additional profiles vary by district without changing civic landmarks', () => {
  const profile = (city) => {
    const c = { a: airport(city) }
    return shapeSamples().map((site) => blockProfile(c, site, 0))
  }
  const metro = profile('BOM')
  assert.deepEqual(metro, profile('BOM'))
  assert.notDeepEqual(metro, profile('HND'))
  const styles = new Set([...metro, ...profile('ZRH'), ...profile('DEL')])
  for (let i = 23; i <= 30; i++) assert.ok(styles.has(i), 'Missing style ' + i)
  for (const k of ['annex', 'crown', 'civic']) {
    const tower = shapeSamples()[0]
    tower[k] = 1
    assert.equal(blockProfile({ a: airport('DXB') }, tower, 13), 13)
  }
})

test('New tower and village silhouettes fit the reserved parcel and share a single facade material', () => {
  const seen = new Set()
  for (const code of ['BOM', 'ZRH', 'DEL']) {
    const c = { a: airport(code), time: 'Day' }
    const sites = shapeSamples().filter((s) => blockProfile(c, s, 0) >= 23)
    const materials = new Set()
    skyline(c, sites, (items, mesh, mat) => {
      assert.ok(items.length > 0)
      for (const row of items) assert.ok(row.every(Number.isFinite))
      if (
        mesh.isBoxGeometry ||
        mesh.isCylinderGeometry ||
        mesh.type === 'BoxGeometry' ||
        mesh.type === 'CylinderGeometry'
      )
        return
      materials.add(mat)
      mesh.computeBoundingBox()
      const { min, max } = mesh.boundingBox
      for (const axis of ['x', 'y', 'z']) {
        assert.ok(min[axis] >= -0.50001 && max[axis] <= 0.50001, code + axis)
      }
      assert.ok(mesh.attributes.normal.array.every(Number.isFinite))
      for (let i = 0; i < mesh.attributes.normal.count; i++) {
        const normal = new T.Vector3().fromBufferAttribute(
          mesh.attributes.normal,
          i,
        )
        assert.ok(normal.lengthSq() > 0.99, 'degenerate face')
      }
      for (const item of items) seen.add(blockProfile(c, item, 0))
    })
    assert.equal(materials.size, 1)
  }
  assert.equal(seen.size, 8)
})

test('The offshore filter keeps every surveyed land cell and all runway centrelines at all airports', async () => {
  for (const a of airports) {
    const geo = await loadSite(a)
    const mask = localLandCells({ a, geo })
    assert.equal(mask.length, 64)
    if (a.id === 'MLE') assert.ok(mask.filter(Boolean).length < 40)
    for (let y = 0; y < 384; y++) {
      for (let x = 0; x < 384; x++) {
        if (
          geo.cover[x + y * 384] !== 7 &&
          !mask[Math.floor(x / 48) * 8 + 7 - Math.floor(y / 48)]
        )
          assert.fail(a.id + ' omitted a land cell')
      }
    }
    for (const [, x, z, u, v] of [[a.rwy, 0, 0, 0, a.len], ...geo.others]) {
      for (let i = 0; i <= 64; i++) {
        const ix = Math.floor(4 + (x + ((u - x) * i) / 64) / 1920)
        const iz = Math.floor(4 - (z + ((v - z) * i) / 64) / 1920)
        if (ix >= 0 && ix < 8 && iz >= 0 && iz < 8)
          assert.equal(mask[ix * 8 + iz], 1)
      }
    }
  }
})

test('Terrain materials share the erosion map and release it after the last owner', async () => {
  assert.equal(await moraine19(), null)
  let fetched = 0
  globalThis.Image = class {
    width = 1024
    async decode() {
      assert.equal(this.src, '/moraine19.webp')
      fetched++
    }
  }
  try {
    const fallback = new T.CanvasTexture({})
    const a = new T.MeshLambertMaterial()
    const b = new T.MeshLambertMaterial()
    const local = erosionMap(a, fallback)
    const route = erosionMap(b, fallback)
    assert.equal(local.map.value, fallback)
    await moraine19()
    assert.equal(fetched, 1)
    assert.equal(local.gain.value, 1)
    assert.equal(local.map.value, route.map.value)
    let disposed = 0
    route.map.value.addEventListener('dispose', () => disposed++)
    a.dispose()
    a.dispose()
    assert.equal(disposed, 0)
    b.dispose()
    assert.equal(disposed, 1)
    assert.equal(local.gain.value, 0)
    assert.equal(route.map.value, fallback)
  } finally {
    delete globalThis.Image
  }
})

test('Touch-first WebGL uploads resize asynchronously and preserve the texture orientation', async () => {
  globalThis.matchMedia = () => ({ matches: true })
  let bitmap
  globalThis.createImageBitmap = async (image, options) =>
    (bitmap = { image, options })
  try {
    const source = { width: 2048, height: 2048 }
    const result = await forGPU(source)
    assert.equal(result, bitmap)
    assert.equal(result.options.resizeWidth, 1024)
    assert.equal(result.options.resizeHeight, 1024)
    assert.equal(result.options.imageOrientation, 'flipY')
    assert.equal(await forGPU(null), null)
    const small = { width: 512, height: 512 }
    assert.equal(await forGPU(small), small)
  } finally {
    delete globalThis.matchMedia
    delete globalThis.createImageBitmap
  }
})

test('Typed terrain grids keep vertex order, shared elevation, lighting and texture seams at mixed detail', () => {
  const height = (x, z) =>
    0.13 * x - 0.29 * z + Math.cos(x * 0.017) * Math.sin(z * 0.037) * 68
  for (const local of [true, false]) {
    const coarse = patchGrid(-960, 0, 1920, 20, false, height, local)
    const fine = patchGrid(960, 0, 1920, 20, true, height, local)
    assert.equal(coarse.index.count, 20 * 20 * 6)
    assert.equal(fine.index.count, 60 * 60 * 6)
    const pa = coarse.attributes,
      pb = fine.attributes
    for (let i = 0; i <= 20; i++) {
      const row = 20 + 21 * i,
        next = 61 * i * 3
      for (const name of ['position', 'normal']) {
        const a = new T.Vector3().fromBufferAttribute(pa[name], row)
        const b = new T.Vector3().fromBufferAttribute(pb[name], next)
        assert.ok(a.distanceTo(b) < 1e-5)
        if (name === 'normal') assert.ok(a.y > 0)
      }
      if (local) assert.equal(pa.uv.getX(row), pb.uv.getX(next))
      else {
        assert.equal(pa.uv.getX(row), 1)
        assert.equal(pb.uv.getX(next), 0)
      }
    }
    const first = patchGrid(960, 0, 1920, 20, false, height, local)
    for (const g of [first, fine]) {
      const values = Float32Array.from(
        { length: g.attributes.position.count * 3 },
        (_, i) => (i % 127) / 127,
      )
      g.setAttribute('color', new T.BufferAttribute(values, 3))
    }
    const before = pb.position.array.slice()
    const blend = refinePatch(fine, first)
    blend()
    for (let i = 0; i < pb.position.count; i++) {
      assert.equal(pb.position.getX(i), before[3 * i])
      assert.equal(pb.position.getZ(i), before[3 * i + 2])
    }
    assert.ok(pb.color.array.every(Number.isFinite))
    assert.ok(pb.normal.array.every(Number.isFinite))
    assert.ok(pb.position.array.every(Number.isFinite))
  }
})

test('Preflight tolerates decode failures, retries once online, shares surface sources and skips unlit facades at night', async () => {
  const calls = []
  let offline = true
  globalThis.Image = class {
    width = 1024
    naturalWidth = 2048
    naturalHeight = 2048
    decode() {
      calls.push(this.src)
      if (offline && this.src === '/moraine19.webp')
        throw Error('WebView is offline')
      return offline ? Promise.reject(Error('Offline')) : Promise.resolve()
    }
  }
  try {
    const { prepareTerrain, terrainSource } =
      await import('./public/surface15.js?preflight')
    await prepareTerrain({ time: 'Night' })
    assert.ok(!calls.includes('/fronts18.webp'))
    assert.ok(calls.includes('/fields15.webp'))
    offline = false
    await Promise.all([
      prepareTerrain({ time: 'Day' }),
      prepareTerrain({ time: 'Dusk' }),
    ])
    assert.equal(calls.filter((n) => n === '/moraine19.webp').length, 2)
    assert.equal(calls.filter((n) => n === '/fronts18.webp').length, 1)
    assert.equal(
      await terrainSource('fronts18'),
      await terrainSource('fronts18'),
    )
  } finally {
    delete globalThis.Image
  }
})

test('Distinct control towers have one draw each and remain inside their registered obstacle volumes', () => {
  const profiles = new Set()
  for (const airport of airports) {
    const h = airport.len > 3000 ? 47 : 26
    const tower = controlTower(0, 0, 0, h, false, airport.id)
    assert.ok(tower.isMesh && !Array.isArray(tower.material))
    const p = tower.geometry.attributes.position
    profiles.add(p.count)
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) - h
      const r = Math.hypot(p.getX(i), p.getZ(i))
      const limit =
        y > 11.001
          ? 0.4
          : y >= 8.999
            ? 11.5
            : y > 3.001
              ? 9.5
              : y >= -0.001
                ? 10.5
                : 5.5
      assert.ok(
        r < limit + 0.001 && y <= 20.001,
        airport.id + ' radius ' + r + ' at ' + y,
      )
    }
    tower.geometry.dispose()
    tower.material.dispose()
  }
  assert.ok(profiles.size >= 4)
})
