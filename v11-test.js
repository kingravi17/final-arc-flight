import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { captainReport } from './public/pilots.js'
import ports from './public/ports.js'
const route = { from: ports[0], to: ports[1] }
test('Crew messages follow the actual gear position during climb and descent', () => {
  const f = { phase: 'CLIMB', h: 25, gear: 0.7, sector: 0 }
  assert.match(captainReport(f, route), /Gear coming up/)
  assert.doesNotMatch(captainReport({ ...f, gear: 0 }, route), /gear/i)
  assert.doesNotMatch(
    captainReport({ ...f, h: 8500, sector: 1 }, route),
    /gear/i,
  )
  assert.doesNotMatch(
    captainReport({ ...f, h: 88, gear: 1, phase: 'FINAL' }, route),
    /lower/i,
  )
  assert.match(captainReport({ ...f, phase: 'FINAL' }, route), /Lowering/)
})
test('Offline shell includes V11 modules and every server path exists', () => {
  const sw = readFileSync('public/sw.js', 'utf8')
  for (const item of [
    'review.css',
    'coach.css',
    'coach.js',
    'hud11.css',
    'controls.js',
    'render.js',
  ])
    assert.ok(sw.includes('/' + item))
  for (const [, file] of sw
    .split('self.addEventListener')[0]
    .matchAll(/'\/([a-z0-9-]+\.[a-z0-9]+)'/g))
    assert.ok(readFileSync('public/' + file).length > 0, file)
  assert.match(sw, /final-arc-v33\.17\.0/)
})
test('There is a lightweight in-game preview for every airport in each light condition', () => {
  for (const { id } of ports)
    for (const time of ['Day', 'Dusk', 'Night']) {
      const img = readFileSync('public/cover-' + id + '-' + time + '.webp')
      assert.equal(img.slice(8, 12).toString(), 'WEBP')
      assert.ok(img.length < 145000 && img.length > 3000, id + time)
    }
})
test('The first visit does not parse the 3D engine before a flight or tour', () => {
  const seen = new Set()
  const inspect = (file) => {
    if (seen.has(file)) return
    seen.add(file)
    const source = readFileSync('public/' + file, 'utf8')
    for (const [, name] of source.matchAll(/from '\.\/([a-z0-9-]+\.js)'/g))
      inspect(name)
  }
  inspect('app.js')
  for (const file of [
    'controls.js',
    'render.js',
    'three.js',
    'environment.js',
    'interior.js',
  ])
    assert.ok(!seen.has(file), file)
})
