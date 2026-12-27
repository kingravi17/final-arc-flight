import ports from './ports.js'
import { airframe } from './fleet.js'
import { clamp } from './flight.js'

const ft = 3.28084
const gate = -1000
const target = 150
const { abs, max, min, round } = Math

// The simulated actuator can travel from UP to the first detent. Beyond that
// the drive stalls. Moving the lever back to 50% relieves the load but never
// restores the missing travel. Actual deflection drives the normal wing model.
function moveFlaps(f, u, dt) {
  if (f.contact || f.ground) return
  f.flapLever33 = u.flaps ?? f.flapLever33
  const stop = clamp(f.flapLever33, 0, .5)
  const travel = dt / 8
  f.flaps = abs(stop - f.flaps) <= travel + 1e-8
    ? stop
    : f.flaps + Math.sign(stop - f.flaps) * travel
  f.flapJam33 = f.flapLever33 > .5 && f.flaps === .5
  if (f.flapJam33) f.jamAt33 ??= f.t
}

function fail(f, reason) {
  f.failed = reason
  f.done = true
}

function progress(c, f, u, dt) {
  if (f.crash || f.failed || f.cleared26) return
  if (f.stall) return fail(f, 'Stalled on approach')
  if (!f.contact) {
    if (f.v <= target) f.restore33 = true
    if (f.h * ft <= 25 && u.y > 0) f.pull33 = (f.pull33 || 0) + u.y * dt
  }
  // Judge the first crossing once. The gate is relative to the runway, so
  // water elevation under the approach cannot change the accepted path.
  if (!f.gate33 && f.z >= gate) {
    f.gateAt33 = f.t
    f.gateSpeed33 = f.v
    f.gateError33 = (f.h - (300 - f.z) * .0524) * ft
    if (f.flapJam33) return fail(f, 'Flap drive jammed')
    if (f.flaps !== .5 || f.flapLever33 !== .5) return fail(f, 'Flaps outside 50%')
    if (f.gear < 1 - 1e-8) return fail(f, 'Gear not locked')
    if (abs(f.v - target) > 4) return fail(f, f.v < target ? 'Too slow at gate' : 'Too fast at gate')
    if (abs(f.gateError33) > 30) return fail(f, f.gateError33 > 0 ? 'High at gate' : 'Low at gate')
    f.gate33 = true
  }
  if (f.gate33 && (f.flapLever33 !== .5 || f.flaps !== .5))
    return fail(f, 'Flaps changed on final')
  if (!f.ground) return
  f.brakeCue = true
  if (f.z >= c.target) return fail(f, 'Stop line crossed')
  if (f.done && f.gate33 && f.contact && f.v === 0) f.cleared26 = true
}

export function flapsCue(c, f, keys = true) {
  if (f.ground)
    return ['STOP · ' + max(0, round(c.target - f.z)) + ' M', keys ? 'HOLD SPACE' : 'HOLD BRAKE']
  if (f.bounce) return ['BOUNCE', 'RELEASE STICK']
  if (f.gear < 1 - 1e-8)
    return ['GEAR UNLOCKED', f.selectedGear === 1 ? 'WAIT FOR LOCK' : keys ? 'GEAR DOWN · G' : 'TAP GEAR ↓']
  if (f.flapLever33 !== .5) {
    const phase = f.flapJam33 ? 'FLAP JAM' : 'FLAP LIMIT'
    return [phase, keys ? 'FLAPS 50% · 5' : f.flapLever33 ? 'HOLD + SLIDE 50%' : 'TAP FLAPS · 50%']
  }
  if (f.h * ft <= 25 || f.pull33)
    return ['FLARE · ' + round(f.h * ft) + ' FT', f.pull33 >= .36 ? 'RELEASE STICK' : 'PULL DOWN ↓']
  const phase = !f.gate33 ? 'GATE · ' + round(gate - f.z) + ' M'
    : f.t - f.gateAt33 < 2 ? 'GATE PASSED' : 'FINAL · 150 KT'
  const power = f.restore33 ? 45 : 30
  const error = (f.lever ?? f.power) - power
  if (abs(error) > 2) {
    const direction = keys ? (error > 0 ? ' · S' : ' · W') : (error > 0 ? ' ↓' : ' ↑')
    return [phase, 'SET ' + power + '%' + direction]
  }
  if (!f.restore33) return ['SLOW TO 150 KT', 'STEADY · 30%']
  return [phase, f.gate33 ? 'PULL AT 25 FT' : 'STEADY · 45%']
}

function hud(c, f, set, alert, keys = !globalThis.matchMedia?.('(pointer: coarse)').matches) {
  const [phase, action] = flapsCue(c, f, keys)
  set('airPhase', phase)
  set('airCourse', c.a.id + ' · ' + c.a.rwy + ' · ' + round(abs(f.z)) + ' M')
  if (!f.ground) set('airGs', 'APP ' + target)
  const error = round((f.h - (300 - f.z) * .0524) * ft)
  const path = abs(error) <= 5 ? 'ON PATH' : abs(error) + ' FT ' + (error > 0 ? 'HIGH' : 'LOW')
  set('airWind', f.ground ? 'WHEEL BRAKES' : f.gate33 ? 'FLAPS 50%' :
    f.flapJam33 ? 'LIMIT 50%' : f.restore33 ? path : '146–154 KT')
  if (!alert || alert === 'GEAR NOT DOWN') set('airPrompt', action)
}

function pause(c, f, keys = !globalThis.matchMedia?.('(pointer: coarse)').matches) {
  const m = c.sortie
  const instruction = f.flapLever33 > .5
    ? (keys ? 'Press 5 to return to 50% flaps.' : 'Hold FLAPS, slide to 50% and release.')
    : m.plan[0]
  const text = [instruction, ...m.plan.slice(1)].join(' ')
  const instructions = keys ? text : text.replace(' or press 5', '').replace('BRAKE or Space', 'BRAKE')
  return '<div class="pauseMeta">' + m.name + ' · ' + airframe(c).name + '</div><h3>' +
    flapsCue(c, f, keys)[1] + '</h3><p>' + m.objective + '</p><small>' +
    instructions + '</small>'
}

function highlight(tape) {
  const index = tape.findIndex(s => s.flapJam33 || s.gateAt33 != null)
  return index === -1 ? null : { index, label: tape[index].flapJam33 ? 'Flap jam' : 'Speed gate' }
}

export const flapsMission = {
  id: 'flaps', name: 'Half flaps', airport: 'SFO', type: 'Flap fault',
  level: 'Hard', duration: 69, emergency: true, art: 'op33-flaps.webp',
  objective: 'At 1 km, hold 50% flaps, 146–154 kt and the glide path within 30 ft. Stop before 2,000 m.',
  plan: [
    'Full extension jams. Tap FLAPS once or press 5 for 50%. Keep the gear down.',
    'Set 30% power straight away. At 150 kt raise power to 45%. Keep the stick centred.',
    'Leave flaps at 50%. Pull briefly at 25 ft, then hold BRAKE or Space after landing.',
  ],
  opts: { aircraft: 0, time: 'Dusk', target: 2000 },
  // Clean-wing balance is 160 kt at 42% power with gear down. Start just
  // below the slope to allow for the lift gained as flaps extend over 4 s.
  initial: {
    z: -2800, h: 3100 * .0524 - 8, v: 160, groundSpeed: 160,
    vs: -160 * .514444 * .0524, power: 42, speedBug: target,
    flaps: 0, flapLever33: 0, flapJam33: false,
  },
  moveFlaps, progress, hud, pause, highlight,
}

export function flapsFlight(cockpit = false) {
  const m = flapsMission
  return {
    a: ports.find(p => p.id === m.airport), practice: true, seed: 3302,
    offset: 0, side: 1, cross: 0, head: 0, gust: 0, wet: false, vis: 'Clear',
    objective: 0, pilotView: cockpit, ...m.opts, sortie: { ...m, initial: { ...m.initial } },
  }
}

function tip(f) {
  if (f.failed === 'Flaps changed on final') return 'Keep the flaps at 50% through touchdown. The drive cannot extend farther.'
  if (f.flapJam33) return 'The drive stops at 50%. Hold FLAPS, slide to 50% and release to unload the drive.'
  if (f.flapLever33 !== .5 || f.flaps !== .5) return 'Tap FLAPS once at the start. Allow four seconds to reach 50%.'
  if (f.gear < 1 - 1e-8) return 'Leave the landing gear down. Both wheels must lock before the gate.'
  if (f.stall) return 'Raise power to 45% as the speed falls through 150 kt. Avoid pulling early.'
  if (f.gateSpeed33 < 146 || f.gateSpeed33 > 154)
    return 'Gate speed was ' + f.gateSpeed33.toFixed(1) + ' kt. ' + (f.gateSpeed33 < target
      ? 'Restore 45% power sooner as you reach 150 kt.'
      : 'Set 30% power earlier to slow down. Wait for 150 kt before adding power.')
  if (f.gateError33 > 30)
    return 'You crossed ' + round(f.gateError33) + ' ft high. Reduce power to 30% as soon as you select 50% flaps.'
  if (f.gateError33 < -30 || f.z < 0) return 'Raise thrust to 45% at 150 kt. Centre the stick to avoid diving below the glide path.'
  if (f.failed === 'Stop line crossed') return 'Release the flare earlier and hold the brake as soon as the wheels settle.'
  if (abs(f.x) > 20) return 'Start with the wings level. The approach has no crosswind.'
  return 'Keep 45% power and make a short pull at 25 ft to soften touchdown.'
}

export function flapsReport(c, f) {
  const ok = Boolean(f.done && f.cleared26 && f.gate33 && f.contact && !f.failed && !f.crash)
  if (!ok) return { ok, score: 0, rows: [], tip: tip(f) }
  const rows = []
  const add = (label, max, loss, detail, tip) =>
    rows.push({ label, max, score: round(max * (1 - min(1, loss))), detail, tip })
  add('Speed gate', 400, max(0, abs(f.gateSpeed33 - target) - 1) / 6 + max(0, abs(f.gateError33) - 2) / 80,
    f.gateSpeed33.toFixed(1) + ' kt · ' + round(abs(f.gateError33)) + ' ft off path',
    'Set 30% while flaps extend. Restore 45% as you reach 150 kt.')
  add('Touchdown', 300, max(0, f.contact.sink - 280) / 600,
    round(f.contact.sink) + ' ft/min', 'Pull briefly at 25 ft and centre the stick on release.')
  add('Braking', 300, max(0, f.z - 1350) / (c.target - 1350),
    round(c.target - f.z) + ' m spare', 'Keep the flare short. Start braking as soon as the wheels settle.')
  const score = rows.reduce((sum, row) => sum + row.score, 0)
  const worst = rows.reduce((a, b) => a.max - a.score > b.max - b.score ? a : b)
  return { ok, score, rows, tip: score === 1000 ? 'Perfect gate, landing and stop.' : worst.tip }
}
