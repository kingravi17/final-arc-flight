import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { meter, renderScale } from './public/performance15.js'
import { groundReady, farmland, grassSurface } from './public/surface15.js'
test('Frame counter ignores paused time, waits for useful samples, and uses actual frame timestamps', () => {
  const m = meter()
  for (let i = 0; i < 12; i++) m.sample((i * 1000) / 60)
  assert.equal(m.fps, null)
  for (let i = 12; i < 181; i++) m.sample((i * 1000) / 60)
  assert.equal(m.fps, 60)
  m.reset()
  assert.equal(m.fps, null)
  for (let i = 0; i < 32; i++) m.sample(48000 + (i * 1000) / 30)
  assert.equal(m.fps, 30)
  m.sample(99999)
  assert.equal(m.fps, null)
})
test('Auto scales down under load and up with sustained recovery. Fixed presets remain stable', () => {
  const m = meter('old')
  assert.equal(m.mode, 'auto')
  let t = 0
  for (let i = 0; i < 120; i++) m.sample((t += 50))
  assert.ok(Math.abs(m.quality - 0.64) < 1e-6)
  for (let i = 0; i < 780; i++) m.sample((t += 16.67))
  assert.equal(m.quality, 1)
  for (const mode of ['eco', 'high']) {
    m.select(mode)
    assert.equal(m.fps, null)
    const q = m.quality
    for (let i = 0; i < 160; i++) m.sample((t += 200))
    assert.equal(m.quality, q)
    assert.equal(m.fps, 5)
  }
})
test('GPU buffer budgets cap large displays without upsampling low DPI phones', () => {
  for (const [w, h, dpr] of [
    [320, 568, 3],
    [568, 320, 2],
    [390, 844, 3],
    [1024, 1366, 2],
    [1366, 768, 1],
    [3840, 2160, 2],
  ]) {
    const scale = ['eco', 'auto', 'high'].map((mode) =>
      renderScale(w, h, dpr, meter(mode).quality),
    )
    assert.ok(scale[0] < scale[1] && scale[1] <= scale[2] && scale[2] <= dpr)
    assert.ok(w * h * scale[2] ** 2 <= 2550001)
    assert.ok(w * h * scale[1] ** 2 <= 1750001)
  }
})
test('Optional surface images leave existing textures in use when image decoding is unavailable', async () => {
  assert.deepEqual(await groundReady, [null, null])
  const dummy = { addEventListener() {}, image: {} }
  assert.equal(farmland(dummy), dummy)
  const values = grassSurface(dummy, dummy, {
    a: { type: 'desert', id: 'DXB' },
  })
  await Promise.resolve()
  assert.equal(values.sod.value, dummy)
  assert.equal(values.gain.value, 0)
  assert.equal(values.arid.value, 1)
})
test('Flight textures have a separate download budget and cache only on demand', () => {
  let total = 0
  const sw = readFileSync('public/sw.js', 'utf8')
  const shell = sw.split("self.addEventListener('install'")[0]
  for (const img of ['masonry', 'trees', 'fields', 'meadow']) {
    const name = img + '15.webp'
    assert.ok(!shell.includes(name))
    const binary = readFileSync('public/' + name)
    assert.equal(binary.subarray(8, 12).toString(), 'WEBP')
    total += statSync('public/' + name).size
    assert.ok(sw.split('const site =')[1].includes(img))
  }
  for (const file of ['surface15.js', 'performance15.js'])
    assert.ok(shell.includes(file))
  assert.ok(total < 1700 * 1024)
})

import { dispatch, missions, progress } from './public/missions.js'
import { getScore, missionBreakdown } from './public/records.js'
import { precision } from './public/medals.js'
test('Climb score and optional gold use the same displayed airspeed and peak pitch boundaries', () => {
  const c = dispatch(missions[0], 0, false)
  const f = {
    done: true,
    h: 153,
    x: 0,
    liftoff: 755,
    v: 166.3,
    stalled: false,
    drift: 0,
    attitude: 14.04,
  }
  progress(c, f)
  const grade = (m) =>
    getScore({ mode: 'mission', mission: 0, craft: 0, outcome: 'success', m })
  assert.equal(grade(f), 1000)
  assert.equal(precision(c, f, []).ok, true)
  f.v = 175
  f.attitude = 18.1
  progress(c, f)
  f.attitude = 9
  progress(c, f)
  assert.equal(f.peakPitch, 18.1)
  assert.equal(precision(c, f, []).ok, false)
  assert.ok(grade(f) < 890)
  const parts = missionBreakdown(c, f)
  assert.equal(
    parts.reduce((a, r) => a + r.earned, 0),
    grade(f),
  )
  assert.equal(
    parts.reduce((a, r) => a + r.max, 0),
    1000,
  )
  assert.ok(grade({ ...f, peakPitch: undefined }) < grade(f))
})
test('Failed departures and rejected takeoffs use their own outcomes', () => {
  const failed = {
    mode: 'mission',
    mission: 0,
    craft: 1,
    outcome: 'failure',
    m: {},
  }
  assert.equal(getScore(failed), 0)
  const rejected = {
    ...failed,
    mission: 3,
    outcome: 'success',
    m: { groundSpeed: 0, drift: 0, z: 555, abortNow: true },
  }
  assert.equal(getScore(rejected), 1000)
})
