import test from 'node:test'
import assert from 'node:assert/strict'
import { start, step, wrapHeading } from './public/flight.js'
import { sortieFlight, sortieCue } from './public/sorties26.js'
import { dispatch, missions } from './public/missions.js'

const carrier = dispatch(missions.find(m => m.options.operation === 'carrier'))
const flights = [0, 1, 2].map(aircraft => ({
  ...sortieFlight('wave'), aircraft, gates: undefined, sortie: undefined, offset: 0
})).concat(carrier)

for (const [index, c] of flights.entries()) {
  for (const dir of [-1, 1]) {
    test('Second steering input preserves new course, fleet ' + index + ', direction ' + dir, () => {
      for (const pulse of [.05, 1]) {
        const f = start(c)
        const u = { x: 0, y: 0, gear: f.gear, flaps: f.flaps, throttle: f.power }
        let heading
        for (let i = 0; i < 25 * 60; i++) {
          if (i === 900) {
            heading = f.heading
            assert.ok(heading * dir > 3, 'First turn establishes a course')
          }
          u.x = i < (c.carrier ? 192 : 120) ? dir : i >= 900 && i < 906 ? dir * pulse : 0
          step(f, c, u, 1 / 60)
          assert.ok(!f.done)
          if (i >= 900) {
            assert.ok(dir * f.roll > -3, 'Unexpected counter-bank ' + f.roll)
            assert.ok(dir * wrapHeading(f.heading - heading) > -.5, 'Unexpected reversal ' + f.heading)
          }
        }
      }
    })
  }
}

test('Silent final uses existing HUD fields with touch-specific braking guidance', () => {
  const c = sortieFlight('glide'), f = start(c), fields = {}
  c.sortie.hud(c, f, (id, value) => { fields[id] = value }, '', false)
  assert.ok(Object.keys(fields).every(k => ['airPhase','airCourse','airWind','airPrompt'].includes(k)))
  assert.match(fields.airPhase, /NO POWER/)
  assert.equal(sortieCue(c, { ...f, ground: true }, false)[1], 'HOLD BRAKE')
  assert.match(sortieCue(c, { ...f, ground: true }, true)[1], /SPACE/)
  const turn = sortieFlight('turn')
  assert.equal(sortieCue(turn, start(turn), false)[1], 'SLIDE THRUST UP')
})
