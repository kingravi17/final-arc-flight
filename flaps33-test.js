import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, step, clamp } from './public/flight.js'
import { flapsFlight, flapsReport } from './public/flaps33.js'
import { loadSite } from './public/geography.js'
import { warning } from './public/alerts.js'
import { checkLeg, checkOutcome } from './public/emergencyExam32.js'

const geo = await loadSite(flapsFlight().a)
assert.ok(geo)

// Queue only actions shown to the pilot. Keyboard motion follows the 30%/s
// throttle ramp. A touch player looks at the HUD every tenth of a second.
function fly(delay, keys = true, mode = 'normal', error = 0) {
  const c = flapsFlight(!keys)
  c.geo = geo
  const f = start(c)
  const tape = [], queue = [], prompts = [], warnings = []
  let flaps = mode === 'jam' || mode === 'recover' ? 1 : 0
  let lever = f.power, power = lever, y = 0, brake = false
  for (let tick = 0; tick < 130 * 60 && !f.done; tick++) {
    const alert = warning(c, f)
    if (alert && warnings.at(-1) !== alert) warnings.push(alert)
    const waitForJam = mode === 'recover' && !f.jamAt33
    if (!waitForJam && (keys || tick % 6 === 0)) {
      const ui = { airPrompt: alert }
      c.sortie.hud(c, f, (k, v) => { ui[k] = v }, alert, keys)
      const prompt = ui.airPrompt
      if (prompt !== prompts.at(-1)) {
        prompts.push(prompt)
        queue.push({ tick: tick + delay, prompt })
      }
    }
    if (queue[0]?.tick === tick) {
      const { prompt } = queue.shift()
      if (prompt.includes('50%')) flaps = .5
      if (prompt.includes('SET 30%')) power = 30 + error
      if (prompt.includes('SET 45%') && mode !== 'slow') power = 45 + error
      brake = mode !== 'coast' && /HOLD (SPACE|BRAKE)/.test(prompt)
      y = prompt === 'PULL DOWN ↓' ? 1 : 0
    }
    if (mode === 'ignored') flaps = 0
    if (mode === 'jam') flaps = 1
    if (mode === 'unchanged') power = 42
    if (mode === 'late' && f.gate33) flaps = 1
    lever = f.ground ? 0 : keys ? lever + clamp(power - lever, -.5, .5) : power
    f.stickY = y
    f.lever = lever
    step(f, c, { x: 0, y, throttle: lever, brake, flaps, gear: 1 }, 1 / 60)
    if (tick % 6 === 0 || f.done) tape.push({ ...f })
  }
  assert.ok(f.done)
  return { c, f, tape, warnings, prompts, report: flapsReport(c, f) }
}

test('Half flaps clears with delayed keyboard and touch inputs from the visible cues', () => {
  for (const keys of [true, false]) {
    for (const delay of [0, 12, 18, 30, 42]) {
      for (const error of keys ? [0] : [-2, 0, 2]) {
        const { c, f, prompts, report, warnings } = fly(delay, keys, 'normal', error)
        const label = JSON.stringify([keys, delay, error, prompts, f.failed || f.crash])
        assert.ok(report.ok, label)
        assert.deepEqual(warnings, [], label)
        assert.ok(f.gate33 && Math.abs(f.gateSpeed33 - 150) <= 4)
        assert.ok(Math.abs(f.gateError33) <= 30)
        assert.ok(f.contact.speed > 140 && f.contact.sink < 550 && !f.bounce)
        assert.ok(f.z < 2000 && f.ground && f.v === 0 && f.flaps === .5)
        assert.equal(prompts[0], keys ? 'FLAPS 50% · 5' : 'TAP FLAPS · 50%')
        assert.ok(prompts.some(p => p.startsWith('SET 30%')))
        assert.ok(prompts.some(p => p.startsWith('SET 45%')))
        assert.equal(prompts.at(-1), keys ? 'HOLD SPACE' : 'HOLD BRAKE')
        assert.equal(report.rows.reduce((sum, row) => sum + row.max, 0), 1000)
        assert.ok(report.score > 500 && report.score <= 1000, label)
        assert.deepEqual(start(c), start(flapsFlight(!keys)))
      }
    }
  }
})

test('Full selection jams at 50% physical travel and reselecting the first detent recovers', () => {
  const stuck = fly(18, true, 'jam')
  assert.equal(stuck.f.flaps, .5)
  assert.equal(stuck.f.flapLever33, 1)
  assert.ok(stuck.f.flapJam33 && !stuck.report.ok)
  assert.match(stuck.report.tip, /50%/)
  const { c, f, tape, report } = fly(18, false, 'recover')
  const mark = c.sortie.highlight(tape)
  assert.equal(mark.label, 'Flap jam')
  const jam = tape[mark.index]
  assert.ok(jam.t >= 4 && jam.t < 4.2)
  assert.ok(jam.flapJam33 && !f.flapJam33 && report.ok)
  assert.match(c.sortie.pause(c, jam, false), /Hold FLAPS, slide to 50%/)
  assert.doesNotMatch(c.sortie.pause(c, jam, false), /press 5|Space/)
  assert.equal(c.sortie.highlight(fly(12).tape).label, 'Speed gate')
  c.sortie.hud(c, Object.freeze(jam), () => {}, '', true)
})

test('Ignoring the fault, power, gate or stopping limit cannot clear the approach', () => {
  for (const [mode, failure] of [
    ['ignored', 'Flaps outside 50%'], ['unchanged', 'High at gate'],
    ['slow', 'Too slow at gate'], ['late', 'Flaps changed on final'],
    ['coast', 'Stop line crossed'],
  ]) {
    const { f, report } = fly(18, true, mode)
    assert.equal(f.failed, failure)
    assert.ok(!report.ok && report.tip)
    assert.equal(report.score, 0)
  }
})

test('Surprise check keeps the same approach and gate without revealing the coached sequence', () => {
  const c = checkLeg([], true, { order: ['flaps', 'gear', 'engine'] })
  c.geo = geo
  const f = start(c)
  assert.deepEqual(f, start(flapsFlight(true)))
  assert.doesNotMatch(c.sortie.pause(c, f, true), /30% power|press 5/)
  let power = 30, flareAt
  for (let i = 0; i < 90 * 60 && !f.done; i++) {
    const ui = {}
    c.sortie.hud(c, f, (name, value) => { ui[name] = value }, warning(c, f), true)
    assert.doesNotMatch(ui.airPrompt, /TAP|SET |HOLD|STEADY|PULL|RELEASE/)
    if (f.v <= 150) power = 45
    if (f.h * 3.28084 <= 25) flareAt ??= f.t
    const y = flareAt != null && f.t - flareAt < .5 ? 1 : 0
    step(f, c, { x: 0, y, gear: 1, flaps: .5, throttle: f.ground ? 0 : power, brake: f.ground }, 1 / 60)
  }
  const result = checkOutcome(c, f)
  assert.ok(result.report.ok && result.legs[0].clean)
  assert.deepEqual(result.report, flapsReport(c, f))
})
