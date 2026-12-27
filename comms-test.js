import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { clearance, windCheck } from './public/comms.js'
import { dispatch, missions } from './public/missions.js'
import { start } from './public/flight.js'
const cues = JSON.parse(
  readFileSync('public/comms.json', 'utf8').replace(/^\uFEFF/, ''),
)
test('All 21 transmissions have playable non-overlapping cue ranges', () => {
  const prev = {}
  assert.equal(Object.keys(cues).length, 21)
  for (const [key, [file, start, end, text]] of Object.entries(cues)) {
    assert.ok(start > (prev[file] || 0) && end > start && text.length > 10)
    assert.equal(file, key[0] === 'p' ? 'pilot19' : 'tower19')
    assert.ok(statSync('public/' + file + '.mp3').size > 60000)
    prev[file] = end
  }
})
test('Controlled departure, abort and enroute flight levels', () => {
  const c = dispatch(missions[0], 0, false),
    f = start(c)
  assert.deepEqual(clearance(c, f), ['takeoff', 'pReady', 'tGo', 'pGo'])
  assert.equal(clearance({ ...c, real: true }, f)[1], 'tLine')
  assert.deepEqual(clearance({ ...c, abort: true }, { ...f, abortNow: true }), [
    'abort',
    'pAbort',
    'tAbort',
  ])
  f.rolling = false
  c.route = { length: 140000, cruise: 10668 }
  c.sector = 1
  assert.equal(clearance(c, f)[1], 'tHandoff')
  c.route.length = 800000
  assert.equal(clearance(c, f)[1], 'tClimb')
  f.phase = 'DESCENT'
  assert.equal(clearance(c, f)[1], 'tDescend')
})
test('Landing clearance waits for alignment. Radio goes quiet on short final', () => {
  const c = dispatch(missions[1], 0, false),
    f = start(c)
  assert.equal(clearance(c, f)[1], 'tFinal')
  Object.assign(f, { z: -2000, h: 118, x: 165, heading: 0 })
  assert.ok(!clearance(c, f).includes('tLand'))
  f.x = 35
  assert.deepEqual(clearance(c, f), ['land', 'tLand', 'pLand'])
  f.h = 55
  assert.equal(clearance(c, f).length, 1)
  f.ground = true
  assert.equal(clearance(c, f)[1], 'tGround')
  f.done = true
  assert.equal(clearance(c, f).length, 1)
})
test('Wind check reports direction from which wind blows', () => {
  assert.equal(
    windCheck({ a: { hdg: 90 } }, { wind: 12, headwind: 0 }),
    '360° / 12 KT',
  )
  assert.equal(
    windCheck({ a: { hdg: 90 } }, { wind: -9, headwind: 0 }),
    '180° / 9 KT',
  )
  assert.equal(windCheck({ a: { hdg: 90 } }, { wind: 0, headwind: 0 }), 'CALM')
})
