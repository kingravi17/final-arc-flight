import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  carrierStart, carrierStep, carrierGrade, carrierCue,
  deckHeight, overDeck, wires, shipKnots,
} from './public/carrier.js'

const approach = { head: 4, cross: 5, gust: 0.35, offset: -18 }
function fly(update = () => {}, hz = 60, c = approach) {
  const f = carrierStart(c)
  for (let frame = 0; frame < 125 * hz && !f.done; frame++) {
    const input = { x: frame < hz ? 1 : 0, y: 0, throttle: 57 }
    update(f, input, frame / hz)
    carrierStep(f, c, input, 1 / hz)
  }
  assert.ok(f.done)
  for (const key of ['t', 'x', 'z', 'h', 'v', 'vs', 'heading', 'power', 'roll'])
    assert.ok(Number.isFinite(f[key]), 'finite ' + key)
  return f
}

test('Carrier trim accounts for ship speed, headwind and crosswind', () => {
  const c = { ...approach, gust: 0 }
  const f = carrierStart(c)
  assert.equal(f.v, 145)
  assert.equal(f.headwind, shipKnots + c.head)
  assert.ok(f.groundSpeed < 117 && f.groundSpeed > 116)
  assert.ok(f.heading < 0)
  assert.ok(Math.abs(Math.atan2(-f.vs, f.vz) * 180 / Math.PI - 3.5) < 1e-7)
  carrierStep(f, c, { throttle: 57, x: 0, y: 0 }, 20)
  assert.ok(Math.abs(f.x - c.offset) < 1e-6)
  assert.ok(Math.abs(f.glideError) < 1e-5)
  assert.ok(Math.abs(f.v - 145) < 1e-5)
  assert.notEqual(deckHeight(f.t, 0), deckHeight(f.t, 300))
  assert.notEqual(deckHeight(f.t, 70), deckHeight(f.t + 1, 70))
})

test('One second of right stick then release captures a cable without a flare or brakes', () => {
  let firstSpeed, lastSpeed
  const f = fly((s, u) => {
    if (!s.wire) return
    firstSpeed ??= s.v
    if (lastSpeed != null) assert.ok(s.v <= lastSpeed)
    lastSpeed = s.v
  })
  assert.equal(f.wire, 2)
  assert.equal(f.ground, true)
  assert.equal(f.v, 0)
  assert.ok(firstSpeed > 100 && lastSpeed < 1.5)
  assert.ok(f.t - f.caughtAt > 2 && f.t - f.caughtAt < 4)
  assert.ok(f.payout > 60 && f.payout < 100)
  assert.equal(f.h, deckHeight(f.t, f.z))
  assert.ok(overDeck(f.x, f.z))
  assert.ok(Math.abs(f.contact.offset) < 1)
  assert.ok(carrierGrade(f).score > 850)
  assert.match(carrierCue(f), /WIRE 2/)
  const after = { ...f }
  carrierStep(f, approach, { throttle: 100 }, 0.3)
  assert.deepEqual(f, after)
})

test('Touch-sized bank inputs and the release cue guide a stable approach', () => {
  for (const input of [0.3, 0.5, 1]) {
    const cues = []
    const f = fly((s, u) => {
      const cue = carrierCue(s)
      if (cue !== cues.at(-1)) cues.push(cue)
      u.x = cue === 'NUDGE RIGHT' ? input : 0
    })
    assert.deepEqual(cues.slice(0, 4),
      ['NUDGE RIGHT', 'RELEASE · LEVEL', 'ON GLIDE · 145 KT', 'HOLD · NO FLARE'])
    assert.ok(f.wire && !f.crash)
    assert.ok(Math.abs(f.contact.offset) <= 3)
  }
})

test('Arresting wire depends on main-wheel contact, hook offset and cable crossing', () => {
  const cases = [
    fly((f, u, t) => { u.x = t < 1.4 ? 1 : 0 }),
    fly(),
    fly((f, u, t) => { u.x = t < 2.6 ? 0.5 : 0 }),
    fly((f, u, t) => { u.y = t > 40 && t < 40.26 ? 1 : 0 }),
  ]
  for (const [i, f] of cases.entries()) {
    assert.equal(f.wire, i + 1)
    assert.ok(f.contact.td <= wires[i] + 4)
    assert.ok(i === 0 || f.contact.td > wires[i - 1] + 4)
    assert.ok(f.z > wires[i] + 4)
    const { score, parts } = carrierGrade(f)
    assert.equal(score, parts.reduce((a, b) => a + b))
    assert.ok(score > 0 && score <= 1000)
  }
  assert.ok(carrierGrade(cases[2]).score > 970)
  assert.equal(carrierGrade({ ...cases[2], done: false }).score, 0)
  assert.equal(carrierGrade({ ...cases[2], crash: 'Deck strike' }).score, 0)
})

test('Carrier flight and cable capture remain consistent at 30, 60 and 120 Hz', () => {
  const reference = fly()
  for (const hz of [30, 120]) {
    const f = fly(undefined, hz)
    assert.deepEqual(f, reference)
  }
})

test('A bolter needs power and a climb. A safe escape still scores zero.', () => {
  const miss = fly(f => { f.hook = false })
  assert.ok(miss.contact && miss.bolter)
  assert.equal(miss.crash, 'Water impact')
  assert.equal(miss.h, -18)
  const escape = fly((f, u) => {
    f.hook = false
    if (f.bolter) { u.throttle = 100; u.y = 1 }
  })
  assert.match(escape.failed, /Bolter/)
  assert.ok(!escape.crash && escape.h > 4)
  const long = fly((f, u, t) => { u.y = t > 52 && t < 52.6 ? 1 : 0 })
  assert.ok(long.contact.td > wires[3] + 4)
  for (const f of [miss, escape, long]) {
    assert.equal(f.wire, 0)
    assert.equal(carrierGrade(f).score, 0)
  }
})

test('Deck, island, ramp and open sea yield different outcomes', () => {
  assert.equal(overDeck(0, 70), true)
  assert.equal(overDeck(0, 280), false)
  assert.equal(overDeck(-30, 80), false)
  assert.equal(fly((f, u) => { u.x = 0 }).crash, 'Outside landing lane')
  assert.equal(fly((f, u, t) => { u.y = t > 36 && t < 36.7 ? -1 : 0 }).crash, 'Ramp strike')
  assert.equal(fly((f, u) => { u.throttle = 0 }).crash, 'Water impact')
  function impact(fields) {
    const f = Object.assign(carrierStart(approach), { z: 66, x: 0, h: deckHeight(0, 66) + .01 }, fields)
    carrierStep(f, approach, {}, 1 / 60)
    return f.crash
  }
  assert.equal(impact({ z: 105, x: 18, h: 25 }), 'Island strike')
  assert.equal(impact({ vs: -9 }), 'Hard impact')
  assert.equal(impact({ gear: 0 }), 'Gear up')
})

test('Throttle spools over time, sustained pull stalls and unloading needs altitude', () => {
  const f = carrierStart(approach)
  carrierStep(f, approach, { throttle: 100 }, 0.1)
  assert.ok(f.power > 57 && f.power < 80)
  carrierStep(f, approach, { throttle: 100 }, 1)
  assert.ok(f.v > 145 && f.power > 90)
  let entry = 0, recovered = 0
  const escape = fly((s, u) => {
    if (!entry && s.stall) entry = s.t
    if (entry && !s.stall && !recovered) recovered = s.t
    u.x = 0
    u.y = !entry ? 1 : recovered ? 0 : -1
    if (entry && !recovered) u.throttle = 100
  })
  assert.ok(entry > 1 && recovered - entry > 1)
  assert.ok(escape.stalled && !escape.crash)
  assert.match(escape.failed, /Wave-off/)
  const stalled = fly((s, u) => { u.y = s.stalled ? 0 : 1 })
  assert.ok(stalled.stalled)
  assert.equal(stalled.crash, 'Water impact')
})

