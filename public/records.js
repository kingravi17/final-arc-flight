import { airframe } from './fleet.js'
import { clamp, daily, day, grade } from './flight.js'
import { carrierGrade, centreError } from './carrier.js'
import { dispatch, evaluate, missions, ship } from './missions.js'
import ports from './ports.js'
export const byCode = Object.fromEntries([...ports, ship].map((a) => [a.id, a]))
export const modes = {
  daily: 'Daily challenge',
  mission: 'Missions',
  practice: 'Practice',
  realistic: 'Realistic',
  takeoff: 'Takeoff',
  route: 'Full flight',
}
export const outcomes = {
  success: 'Success',
  failure: 'Failed',
  aborted: 'Abandoned',
  active: 'In flight',
}
export const periods = {
  day: 'Day',
  week: 'Week',
  month: 'Month',
  all: 'All time',
}
export function iso(t) {
  return new Date(t).toISOString().slice(0, 10)
}
export function validDay(d) {
  return (
    typeof d === 'string' &&
    /^20\d\d-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) &&
    iso(d) === d &&
    d <= day()
  )
}
export function bounds(period, d) {
  const t = Date.parse(d),
    cal = new Date(t),
    k = 86400000
  if (period === 'all') return ['2000-01-01', day()]
  if (period === 'week') {
    const a = t - ((cal.getUTCDay() + 6) % 7) * k
    return [iso(a), iso(a + 6 * k)]
  }
  if (period === 'month')
    return [
      d.slice(0, 8) + '01',
      iso(Date.UTC(cal.getUTCFullYear(), cal.getUTCMonth() + 1, 0)),
    ]
  return [d, d]
}
// All mission scores use the same 1,000 point scale. Passing the objective is mandatory.
// Score fractional components first. Allocate rounding points by remainder
// so every displayed breakdown matches the single rounded total on the server.
export function liftoffTarget(c) {
  // Keyboard throttle ramp at 30%/s, rotate at each airframe’s VR. Allow
  // roughly 0.45 s reaction time from the simulated reference liftoff.
  return (c.mission.index === 6 ? [800, 580, 1020] : [770, 590, 1025])[
    c.aircraft ?? 0
  ]
}
export function missionTargets(m, craft) {
  if (m.options.carrier) return 'Catch a wire and come to a full stop. Aim for wire 3 (300 points), the centreline (250), 70 m along the deck (200), 720 ft/min relative to the deck (150) and 145 kt at contact (100).'
  if (m.options.zone) return 'The gold stripe earns up to 400 points. Centreline, sink rate and stop accuracy each earn up to 200. Aim for a sink rate of 110 ft/min or less. All four limits are mandatory.'
  if (m.options.gates)
    return 'Each gate is worth one third of the score. Fly through the centre. In 3D, the small flight path symbol shows where your current track crosses the ring. It turns amber near or beyond the edge. Use the top direction cue to correct a predicted miss. The lower readout shows where the ring is now.'
  if (m.options.abort)
    return 'Stop by 600 m from the threshold for all 750 braking points. Stay centred for 250 tracking points.'
  if (m.type === 'Takeoff')
    return (
      'Runway tracking earns 300 points. Lift off by ' +
      liftoffTarget({ mission: m, aircraft: craft }) +
      ' m from the threshold for 280 points. Climb on the centreline for 180 points. Rotate at ' + airframe({aircraft:craft}).vr + ' kt. Hold peak pitch at or below 14° for 120 points. Reach 500 ft at ' + airframe({aircraft:craft}).goldBand + ' kt for the last 120.'
    )
  return 'Aim for 110 ft/min or softer for 350 points. Centreline accuracy earns 300, stopping on the line earns 250 and touching down 300 m from the threshold earns 100.'
}
export function missionBreakdown(c, f) {
  if (!evaluate(c, f)) return []
  if (c.carrier) {
    const { parts } = carrierGrade(f), td = f.contact
    return [
      ['Wire selection',300,'Wire ' + f.wire + ' · Aim for 3'],
      ['Centreline',250,centreError(td.offset) + ' off centre'],
      ['Touchdown zone',200,td.td.toFixed(1) + ' m · Aim for 70 m'],
      ['Sink control',150,Math.round(td.sink) + ' ft/min relative to deck'],
      ['Airspeed',100,td.speed.toFixed(1) + ' kt · Target 145 kt'],
    ].map(([name,max,detail],i)=>({name,max,detail,earned:parts[i]}))
  }
  const m = (n) => Math.abs(n).toFixed(1) + ' m'
  const reference = liftoffTarget(c)
  const speed = Math.round(f.v),
    peak = f.peakPitch == null ? null : Number(f.peakPitch.toFixed(1))
  let items
  if (c.gates)
    items = f.ringOffsets.map((error, i) => [
      'Gate ' + (i + 1),
      1000 / 3,
      1 - error / c.gates[i].radius,
      m(error) + ' off centre',
    ])
  else if (c.abort)
    items = [
      [
        'Stopping distance',
        750,
        1 - clamp((f.z - 600) / 450),
        m(f.z) + ' from threshold',
      ],
      ['Runway tracking', 250, 1 - clamp(f.drift / 25), m(f.drift) + ' drift'],
    ]
  else if (c.zone) {
    const z=c.zone, {sink,td,offset}=f.contact
    items=[
      ['Gold stripe',400,1-Math.abs(td-z.aim)/z.radius,m(td)+' from threshold'],
      ['Centreline',200,1-Math.abs(offset)/z.width,m(offset)+' off centre'],
      ['Smoothness',200,clamp(1-(sink-110)/(z.sink-110)),Math.round(sink)+' ft/min'],
      ['Stop accuracy',200,1-Math.abs(f.z-c.target)/z.stop,m(f.z-c.target)+' from line']
    ]
    // Give every successful run a floor, including contact on the boundary.
    for (const item of items) item[2] = 0.2 + 0.8 * item[2]
  }
  else if (c.mission.type === 'Takeoff')
    items = [
      ['Runway tracking', 300, 1 - clamp(f.drift / 25), m(f.drift) + ' drift'],
      [
        'Liftoff point',
        280,
        1 - clamp((f.liftoff - reference) / 1100),
        m(f.liftoff) +
          ' from threshold · Full points at ' +
          reference +
          ' m or less',
      ],
      [
        'Climb alignment',
        180,
        1 - clamp(Math.abs(f.x) / 80),
        m(f.x) + ' off centre',
      ],
      [
        'Speed at 500 ft',
        120,
        1 - clamp(Math.max(0, Math.abs(speed - airframe(c).climb) - 3) / 18),
        speed + ' kt · Aim for ' + airframe(c).goldBand + ' kt',
      ],
      [
        'Peak pitch',
        120,
        peak === null ? 0 : 1 - clamp((peak - 14) / 8),
        peak === null ? 'No pitch sample' : peak.toFixed(1) + '° · Limit 14°',
      ],
    ]
  else {
    const { sink, offset, td } = f.contact
    items = [
      [
        'Touchdown',
        350,
        clamp(1 - (sink - 110) / 940),
        Math.round(sink) + ' ft/min',
      ],
      [
        'Centreline',
        300,
        clamp(1 - Math.abs(offset) / 25),
        m(offset) + ' off centre',
      ],
      [
        'Stop accuracy',
        250,
        clamp(1 - Math.abs(f.z - c.target) / 450),
        m(f.z - c.target) + ' from line',
      ],
      [
        'Landing zone',
        100,
        clamp(1 - Math.abs(td - 300) / 550),
        m(td) + ' from threshold',
      ],
    ]
  }
  const rows = items.map(([name, max, ratio, detail]) => ({
    name,
    max,
    raw: max * ratio,
    earned: Math.floor(max * ratio),
    detail,
  }))
  const total = Math.max(1, Math.round(rows.reduce((a, x) => a + x.raw, 0)))
  const order = rows
    .slice()
    .sort((a, b) => b.raw - b.earned - (a.raw - a.earned))
  const count = total - rows.reduce((a, x) => a + x.earned, 0)
  for (let i = 0; i < count; i++) order[i].earned++
  if (c.gates) {
    for (const r of rows) r.max = 333
    const best = order.find((r) => r.earned > 333) || order[0]
    best.max = 334
  }
  return rows
}
export function missionScore(c, f) {
  return missionBreakdown(c, f).reduce((sum, x) => sum + x.earned, 0)
}
export function getScore(record) {
  if (record.outcome === 'failure') return 0
  if (record.outcome !== 'success') return null
  const { mode, mission, airport, date, m } = record
  if (mode === 'mission') {
    const c = dispatch(missions[mission], record.craft ?? 0, false)
    if (c.route) c.target = Math.min(1600, c.route.to.len - 180)
    return missionScore(c, { ...m, done: true })
  }
  if (mode === 'daily')
    return grade(daily(date), { ...m.contact, stop: m.z }).score
  if (m.contact)
    return grade(
      {
        objective: 0,
        target: Math.min(1600, byCode[record.dest || airport].len - 180),
      },
      { ...m.contact, stop: m.z },
    ).score
  if (mode === 'takeoff' || mode === 'realistic') {
    const lift = clamp(((m.liftoff ?? m.z) - 620) / 1100)
    return Math.round(
      1000 *
        (1 -
          0.4 * lift -
          0.4 * clamp(Math.abs(m.x) / 80) -
          0.2 * clamp(Math.abs(m.v - (airframe({aircraft:record.craft}).ref + 25)) / 75)),
    )
  }
  return null
}
export function formatFlight(r) {
  return r.mode === 'mission'
    ? missions[r.mission].name
    : r.dest
      ? r.airport + ' → ' + r.dest
      : modes[r.mode] + ' · ' + r.airport
}
export function sessionOutcome(r) {
  return r.outcome === 'active' && Date.now() - r.stamp > 300000
    ? 'aborted'
    : r.outcome
}
export function summarize(rows) {
  let s = {
    attempts: rows.length,
    success: 0,
    failure: 0,
    aborted: 0,
    active: 0,
    points: 0,
    seconds: 0,
    best: null,
    days: new Set(),
  }
  for (const r of rows) {
    s[sessionOutcome(r)]++
    s.days.add(r.date)
    s.seconds += r.seconds
    if (r.score != null) {
      s.points += r.score
      s.best = Math.max(s.best || 0, r.score)
    }
  }
  s.days = s.days.size
  return s
}
