import test from 'node:test'
import assert from 'node:assert/strict'
import { meter } from './public/performance15.js'

test('An isolated resize leaves a capped 30 Hz screen at full quality', () => {
  const m = meter('auto')
  let t = 0
  for (let i = 0; i < 25; i++) m.sample((t += 1000 / 30))
  m.sample((t += 280))
  for (let i = 0; i < 24; i++) m.sample((t += 1000 / 30))
  assert.equal(m.quality, 1)
  assert.ok(m.fps < 30)
})

test('Auto responds to repeated long frames, reports actual timing and recovers', () => {
  const m = meter('auto')
  let t = 0
  for (let i = 0; i < 60; i++) m.sample((t += 200))
  assert.equal(m.fps, 5)
  assert.equal(m.quality, 0.64)
  for (let i = 0; i < 780; i++) m.sample((t += 1000 / 60))
  assert.equal(m.fps, 60)
  assert.equal(m.quality, 1)
})
