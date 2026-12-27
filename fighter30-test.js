import { test } from 'node:test'
import assert from 'node:assert/strict'
import { carrierStart, carrierStep } from './public/carrier.js'
import { dispatch, missions } from './public/missions.js'

const storm = dispatch(missions.find(m => m.options.operation === 'storm'), 3, true)

test('Holding bank into a mid-approach gust never reverses the fighter during assist handover', () => {
  // Let the wind field develop under neutral controls. The gust at 25 s
  // previously rolled a full left command nearly four degrees to the right.
  for (const start of [0, 25, 32, 36.5]) {
    const initial = carrierStart(storm)
    carrierStep(initial, storm, { throttle: 57 }, start)
    for (const hz of [30, 60, 120]) {
      for (const x of [-1, -.95, .95, 1]) {
        const f = { ...initial }
        const u = { x, throttle: 57 }
        for (let i = 0; i < 4 * hz; i++) {
          carrierStep(f, storm, u, 1 / hz)
          // Allow one second to arrest any pre-existing bank.
          if (i >= hz && f.roll * Math.sign(x) <= 0)
            assert.fail(JSON.stringify({ start, hz, x, time: f.t, roll: f.roll }))
        }
        assert.ok(!f.done && f.roll * Math.sign(x) > 40)
      }
    }
  }
})
