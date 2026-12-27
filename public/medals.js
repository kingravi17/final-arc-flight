import { airframe } from './fleet.js'
import { centreError } from './carrier.js'
// Optional, per-device goals. No multiplier and no changes to shared scores.
const abortLimit = (aircraft) => [695, 640, 775][aircraft ?? 0]
export function goldGoal(m, aircraft = 0) {
  if (m.options.operation==='storm') return 'Catch wire 3 within 1.5 m of centre at 140–150 kt.'
  if (m.options.operation==='crosswind') return 'Catch wire 3 within 2 m of centre at no more than 5° of bank.'
  if (m.options.carrier) return 'Catch wire 3 and land within 2 m of the deck centreline.'
  if (m.options.zone) return 'Within 10 m of the gold stripe and 2 m of centre, at 300 ft/min or less. Stop within 25 m.'
  if (m.options.gates) return 'Cross every gate within 7 m of centre.'
  if (m.options.abort)
    return (
      'Stop within ' +
      abortLimit(aircraft) +
      ' m. Keep runway drift within 2 m.'
    )
  if (m.type === 'Takeoff')
    return 'Reach 500 ft at ' + airframe({aircraft}).goldBand + ' kt with peak pitch at or below 14°. After liftoff, release the stick and ease power with S or the slider.'
  return 'Touch down within 2 m of centre at 300 ft/min or softer. Stop within 25 m of the line.'
}
// Once the optional gold goal has been missed, keep both the live attitude
// and the recorded peak visible. Use the same precision as the debrief.
export function climbReadout(f, wind) {
  const pitch = 'PITCH ' + (f.attitude ?? f.pitch ?? 0).toFixed(1) + '°'
  const lost = pitchOverLimit(f.peakPitch)
  return {
    lost,
    phase: lost ? 'PEAK ' + f.peakPitch.toFixed(1) + '° > 14°' : pitch + ' / 14°',
    secondary: lost
      ? pitch + (wind === 'WIND CALM' ? '' : ' · ' + wind.replace(/^WIND /, '').replace('HEAD ', '↓').replace('TAIL ', '↑').replace(/ KT$/, ''))
      : wind,
  }
}
export function pitchOverLimit(peak) {
  return Number((peak ?? 0).toFixed(1)) > 14
}
export function precision(c, f, tape) {
  const m = c.mission
  if (!m) return null
  if (c.carrier) {
    const off = Math.abs(f.contact.offset)
    const storm = c.operation==='storm', dusk = c.operation==='crosswind'
    const target = storm ? off <= 1.5 && Math.abs(f.contact.speed - 145) <= 5 : off <= 2 && (!dusk || f.contact.bank <= 5)
    const extra = storm ? ' · '+f.contact.speed.toFixed(1)+' kt' : dusk ? ' · '+f.contact.bank.toFixed(1)+'° bank' : ''
    // Explain marginal misses even when the displayed gauge rounds to the limit.
    const miss = off > (storm ? 1.5 : 2) ? 'Outside centre tolerance' :
      storm && f.contact.speed < 140 ? 'Below 140 kt' :
      storm && f.contact.speed > 150 ? 'Above 150 kt' :
      dusk && f.contact.bank > 5 ? 'Over 5° bank' : ''
    return {ok: f.wire === 3 && target, detail: 'Wire ' + f.wire + ' · ' + centreError(off) + ' off centre'+extra+(miss?' · '+miss:'')}
  }
  if (c.gates) {
    const worst = Math.max(...(f.ringOffsets || []))
    return {
      ok: f.ringOffsets?.length === 3 && worst <= 7,
      detail: 'Widest gate error ' + worst.toFixed(1) + ' m',
    }
  }
  if (c.abort) {
    return {
      ok: f.z <= abortLimit(c.aircraft) && f.drift <= 2,
      detail:
        'Stop ' + Math.round(f.z) + ' m · Drift ' + f.drift.toFixed(1) + ' m',
    }
  }
  if (m.type === 'Takeoff') {
    const peak =
      f.peakPitch ??
      tape.reduce((max, s) => Math.max(max, s.attitude ?? s.pitch ?? 0), 0)
    // Use the same resolution the pilot sees.
    return {
      ok:
        Math.abs(Math.round(f.v) - airframe(c).climb) <= 3 &&
        !pitchOverLimit(peak),
      detail:
        Math.round(f.v) + ' kt at 500 ft · Peak pitch ' + peak.toFixed(1) + '°',
    }
  }
  const { sink, offset } = f.contact
  const stop = Math.abs(f.z - c.target)
  return {
    ok: Math.abs(offset) <= 2 && sink <= 300 && stop <= 25 && (!c.zone || Math.abs(f.contact.td - c.zone.aim) <= 10),
    detail:
      (c.zone ? Math.abs(f.contact.td - c.zone.aim).toFixed(1) + ' m from stripe · ' : '') +
      Math.abs(offset).toFixed(1) +
      ' m from centre · ' +
      Math.round(sink) +
      ' ft/min · ' +
      Math.round(stop) +
      ' m from line',
  }
}
