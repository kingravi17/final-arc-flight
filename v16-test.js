import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import * as T from './public/three.js'
import { solarVector } from './public/sky14.js'
import { atmosphereDensity } from './public/lens16.js'
import { surfaceOptics } from './public/optics16.js'
import { airliner } from './public/airframe.js'
import { fleet } from './public/fleet.js'
import { meter, renderScale } from './public/performance15.js'

test('Dawn and dusk sun vectors are normalised and light opposite sides', () => {
  const sun = (time) => new T.Vector3(...solarVector({ time }))
  for (const time of ['Day', 'Dawn', 'Night', 'Dusk'])
    assert.ok(Math.abs(sun(time).length() - 1) < 1e-8)
  assert.ok(sun('Dawn').x * sun('Dusk').x < 0)
  assert.ok(sun('Day').y > sun('Dusk').y)
})
test('Volume density responds to weather and eases above the airport', () => {
  const fog = atmosphereDensity('Fog', 'Day', 0)
  assert.ok(fog > atmosphereDensity('Storm', 'Day', 0))
  assert.ok(
    atmosphereDensity('Haze', 'Day', 0) > atmosphereDensity('Clear', 'Day', 0),
  )
  assert.ok(fog > atmosphereDensity('Fog', 'Day', 1))
})
test('Reflection rays follow aircraft position, bank and scale, and shut down on impact or Eco', () => {
  const jet = new T.Group()
  jet.rotation.set(0.24, -0.61, -0.45, 'YXZ')
  jet.scale.set(0.82, 1, 0.78)
  jet.position.set(34, 47, -1970)
  const ocean = new T.Mesh(new T.PlaneGeometry(), new T.MeshPhongMaterial())
  const update = surfaceOptics(
    { ocean },
    jet,
    { time: 'Day', sector: 0 },
    fleet[0],
  )
  const shader = {
    vertexShader: '#include <project_vertex>',
    fragmentShader: '#include <opaque_fragment>',
    uniforms: {},
  }
  ocean.material.onBeforeCompile(shader, {})
  const u = shader.uniforms
  update({ gear: 0.3 }, true)
  const p = new T.Vector3(4, 5, -6)
  assert.ok(
    p
      .clone()
      .applyMatrix4(jet.matrixWorld)
      .applyMatrix4(u.arcToAircraft.value)
      .distanceTo(p) < 1e-8,
  )
  assert.equal(u.arcGear.value, 0.3)
  assert.equal(u.arcTrace.value, 1)
  update({ impact: 0.44 }, true)
  assert.equal(u.arcTrace.value, 0)
  update({}, false)
  assert.equal(u.arcTrace.value, 0)
})
test('All airframes have separate paint and metal response', () => {
  for (const type of fleet) {
    const object = airliner(type, { time: 'Dusk' })
    const materials = new Set()
    object.traverse((m) => {
      if (m.material?.isMeshStandardMaterial) materials.add(m.material)
    })
    assert.ok(materials.size >= 3)
    assert.ok([...materials].some((m) => m.metalness > 0.5))
    assert.ok([...materials].some((m) => m.metalness < 0.4))
  }
})
test('Camera quality modes keep render buffers bounded', () => {
  for (const mode of ['auto', 'high', 'cinema', 'eco']) {
    const m = meter(mode)
    assert.equal(m.mode, mode)
    assert.ok(
      renderScale(3840, 2160, 3, m.quality) ** 2 * 3840 * 2160 <= 2550001,
    )
  }
  const m = meter('auto')
  for (let i = 0; i < 300; i++) m.sample(i * 24)
  assert.ok(m.quality <= 0.72)
})
test('Pavement detail is cached on demand with a low-memory alternative', () => {
  const sw = readFileSync('public/sw.js', 'utf8')
  for (const size of [1024, 2048]) {
    const f = 'public/asphalt' + size + '.webp'
    assert.equal(readFileSync(f).subarray(8, 12).toString(), 'WEBP')
    assert.ok(statSync(f).size < (size === 1024 ? 150000 : 400000))
  }
  assert.match(sw, /asphalt/)
})

test('Auto resists a sustained 30 Hz refresh cap, then responds to real GPU pressure', () => {
  const m = meter('auto')
  let t = 0
  for (let i = 0; i < 190; i++) m.sample((t += 1000 / 30))
  assert.equal(m.fps, 30)
  assert.equal(m.quality, 1)
  for (let i = 0; i < 200; i++) m.sample((t += 46))
  assert.equal(m.quality, 0.64)
})
test('An isolated resize stall stays in the FPS report without shrinking a stable buffer', () => {
  const m = meter('auto')
  let t = 0
  for (let i = 0; i < 120; i++) m.sample((t += 1000 / 60))
  m.sample((t += 455))
  for (let i = 0; i < 40; i++) m.sample((t += 1000 / 60))
  assert.ok(m.fps < 57)
  assert.equal(m.quality, 1)
})
test('Camera and graphics code are in the updated offline app shell', () => {
  const sw = readFileSync('public/sw.js', 'utf8')
  for (const path of [
    'lens16.js',
    'controls.js',
    'assist.css',
    'skyline.js',
    'cockpit.js',
    'traffic.js',
    'review.css',
    'render.js',
  ])
    assert.ok(sw.includes('/' + path), path)
  assert.ok(
    readFileSync('public/refresh.html', 'utf8').includes(
      sw.match(/final-arc-v[0-9.]+/)[0],
    ),
  )
})

test('Navigation reports aircraft position independently of steering instructions', async () => {
  const { guidance } = await import('./public/displays.js')
  const c = { a: { rwy: '18' } }
  assert.equal(guidance({ x: -17, vx: 6 }, c).action, '17 m left of CL')
  assert.equal(guidance({ x: 31, vx: -5 }, c).action, '31 m right of CL')
  assert.equal(guidance({ x: 0 }, c).action, 'On track')
  assert.equal(
    guidance({ x: 11 }, { ...c, gates: [{ x: 20, z: 340 }] }).action,
    '9 m left of gate',
  )
})
