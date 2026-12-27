import test from 'node:test'
import assert from 'node:assert/strict'
import { start, step } from './public/flight.js'
import { loadSite } from './public/geography.js'
import { sortieFlight, sortieReport, failureFacts } from './public/sorties26.js'
import { selectSystem } from './public/reserve33.js'
import { replayMarker } from './public/coach.js'

const geo = await loadSite(sortieFlight('reserve').a)
assert.ok(geo)

function fly(cockpit = false, omit = '', delay = .25) {
  const c = sortieFlight('reserve', cockpit)
  c.geo = geo
  const f = start(c), tape = []
  if (omit !== 'spoiler') selectSystem(f, 'spoiler')
  let flare
  for (let tick = 0; tick < 90*60 && !f.done; tick++) {
    if (f.h*3.28084 <= 25) flare ??= f.t
    const y = flare != null && f.t-flare < .38 && !f.contact ? 1 : 0
    if (f.ground && f.t-f.touch >= delay && f.engage33 == null && omit !== 'reverse')
      selectSystem(f, 'reverse')
    if (f.revOn && f.v <= 60 && omit !== 'stow') selectSystem(f, 'reverse')
    f.lever = f.ground ? 0 : 48
    f.stickY = y
    step(f, c, { x:0, y, gear:1, flaps:1, throttle:f.lever, brake:f.ground && omit !== 'brake' }, 1/60)
    if (tick % 6 === 0 || f.done) tape.push({...f})
  }
  assert.ok(f.done)
  return { c, f, tape, report:sortieReport(c,f) }
}

function readout(c, f, keys, alert = '') {
  const ui = {}
  c.sortie.hud(c, f, (name, value) => { ui[name] = value }, alert, keys)
  return ui
}

test('Hydraulic loss stops inside 1,600 m in both seats and preserves the rollout on replay', () => {
  const chase = fly()
  const cockpit = fly(true)
  assert.equal(chase.c.pilotView, false)
  assert.equal(cockpit.c.pilotView, true)
  assert.deepEqual(cockpit.report, chase.report)
  assert.deepEqual(cockpit.tape, chase.tape)
  const { c, f, tape, report } = chase
  assert.equal(c.a.id, 'FNC')
  assert.equal(c.target, 1600)
  assert.ok(f.armedAt33 && f.ground && f.v === 0 && f.z < c.target)
  assert.ok(f.engage33 >= .25 && f.engage33 < .27)
  assert.ok(f.stow33 > 59 && f.stow33 <= 60 && !f.cutout33)
  assert.ok(report.ok && report.score > 900 && report.score <= 1000)
  assert.deepEqual(report.rows.map(r => [r.label, r.max]), [
    ['Spoilers', 200], ['Reverse', 300], ['Stow', 250], ['Stop', 250],
  ])
  assert.equal(report.score, report.rows.reduce((total, r) => total+r.score, 0))
  assert.equal(report.rows[3].detail, Math.round(c.target-f.z)+' m spare')
  const contact = tape.findIndex(s => s.ground)
  assert.deepEqual(replayMarker(c, tape), {index:contact, label:'Wheel contact'})
  assert.ok(tape.slice(0, contact).every(s => s.armed && !s.spoiler && !s.reverse))
  assert.ok(tape.some(s => s.spoiler > 0 && s.spoiler < 1 && s.revOn && s.reverse < .9))
  assert.ok(tape.some(s => s.spoiler === 1 && s.revOn && s.reverse > .99))
  assert.ok(tape.some(s => s.stow33 && !s.revOn && s.reverse > .5))
  assert.deepEqual(start(c), start(sortieFlight('reserve')))
})

test('Reverse scoring follows the indicated speed and coaching reflects actual brake use', () => {
  const {c,f}=fly()
  for (const [speed,full] of [[59.49,false],[59.5,true],[59.94,true],[60.49,true],[60.51,false]]){
    const stow=sortieReport(c,{...f,stow33:speed}).rows[2]
    assert.equal(stow.score===250,full)
    assert.equal(stow.detail,Math.round(speed)+' kt')
  }
  assert.match(sortieReport(c,{...f,z:1490}).tip,/Touchdown at/)
  assert.match(sortieReport(c,{...f,z:1490,brakeGap33:1}).tip,/continuously/)
  assert.match(failureFacts({sortie:{id:'brakes'}},{skid32:3,firstLock33:115.8}),/116 kt.*3.0 s/)
  assert.match(failureFacts({sortie:{id:'flaps'}},{gateSpeed33:157.42,gateError33:33}),/157.4 kt.*146–154.*33.0 ft/)
})

test('Rollout commands respect wheel contact, speed and the end of the flight', () => {
  const c = sortieFlight('reserve')
  const f = start(c)
  assert.ok(!f.armed && !f.revOn && f.flaps === 1 && f.gear === 1)
  assert.match(readout(c,f,true).airPrompt, /ARM SPLR .* B/)
  assert.equal(readout(c,f,false).airPrompt, 'TAP SPLR')
  selectSystem(f, 'reverse')
  assert.ok(!f.revOn && f.engage33 == null)
  selectSystem(f, 'spoiler')
  assert.ok(f.armed && !f.spoiler)
  selectSystem(f, 'spoiler')
  assert.ok(!f.armed)
  const { tape } = fly()
  const onGround = tape.find(s => s.ground)
  assert.equal(readout(c,onGround,false).airPrompt, 'TAP REV')
  assert.match(readout(c,onGround,true).airPrompt, /REVERSE .* V/)
  assert.equal(readout(c,onGround,true,'STALL').airPrompt, 'STALL')
  selectSystem(onGround, 'spoiler')
  assert.ok(onGround.armed)
  const stow = tape.find(s => s.revOn && s.v <= 61)
  assert.match(readout(c,stow,true).airPrompt, /STOW REV .* V/)
  assert.match(readout(c,stow,false).airPrompt, /STOW .* TAP REV/)
  const slow = tape.find(s => s.ground && s.v <= 45)
  selectSystem(slow, 'reverse')
  assert.ok(!slow.revOn)
  assert.equal(readout(c,slow,true).airPrompt, 'HOLD SPACE')
  assert.equal(readout(c,slow,false).airPrompt, 'HOLD BRAKE')
  const ended = {...onGround, done:true, armed:false}
  selectSystem(ended, 'spoiler')
  selectSystem(ended, 'reverse')
  assert.ok(!ended.armed && !ended.revOn)
})

test('Each missing braking input crosses the stop line with a specific diagnosis', () => {
  for (const [omit, tip] of [['spoiler', /SPLR/], ['reverse', /REV/], ['brake', /wheel brakes/]]) {
    const { c, f, report } = fly(false, omit)
    assert.equal(f.failed, 'Stop line crossed', omit)
    assert.ok(f.v > 0 && f.z > c.target && !report.ok, omit)
    assert.equal(report.score, 0)
    assert.match(report.tip, tip)
  }
})

test('Late reverse costs distance and points, and the 45 kt cutoff forfeits stow credit', () => {
  const timely = fly()
  const late = fly(false, '', 2)
  assert.ok(late.report.ok && late.f.z > timely.f.z)
  assert.ok(late.report.rows[1].score < timely.report.rows[1].score)
  const { c, f, tape, report } = fly(false, 'stow')
  const cutoff = tape.find(s => s.cutout33)
  assert.ok(cutoff.v <= 45 && cutoff.v > 44 && !cutoff.revOn)
  assert.equal(readout(c,cutoff,true).airPhase, 'REV CUTOUT')
  assert.ok(f.stow33 == null && report.ok && report.score <= 750)
  assert.equal(report.rows[2].score, 0)
  assert.equal(report.rows[2].detail, 'Auto cut')
  assert.match(report.tip, /60 kt/)
})
