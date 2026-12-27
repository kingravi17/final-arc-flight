import { missingCorrection, qualificationReport } from './carrier.js'
import ports from './ports.js'
import { daily } from './flight.js'
import { plan } from './route.js'
// A vessel is not part of the UTC airport rotation or free-flight airport picker.
export const ship = {
  id: 'CV7', name: 'Resolute', city: 'Arabian Sea', country: 'IN',
  elev: 59, type: 'island', rwy: 'Deck', hdg: 275, len: 300,
}
const airport = (id) => id === ship.id ? ship : ports.find((p) => p.id === id)
const gates = (xs, radius) =>
  xs.map((x, i) => {
    const z = [-3450, -2210, -970][i]
    return { x, z, h: (300 - z) * 0.0524, radius }
  })
export const missions = [
  [
    'First light',
    'BOM',
    'Takeoff',
    'Easy',
    'Climb to 500 ft without a stall.',
    'Slide the throttle up or hold W for full power. At ROTATE (136 kt), pull the stick down or hold ↓ until liftoff. Release to climb.',
    { time: 'Dawn' },
  ],
  [
    'Lagoon arrival',
    'MLE',
    'Landing',
    'Easy',
    'Land safely and stop on the runway.',
    'Start 18 m left. Nudge right with the stick or → and release early. Hold 140 kt. At 25 ft, pull gently or tap ↓. After the threshold the distance counts down to the magenta stop line. Coast until BRAKE NOW, then hold the brake button or Space.',
    { head: 3, offset: -18, cross: 2 },
  ],
  [
    'Follow the coast',
    'SXM',
    'Navigation',
    'Easy',
    'Fly through all three rings.',
    'Start with a short right bank. Use the stick or ← → to aim the centre of the jet through each ring. Release early to level out.',
    { gates: gates([52, -12, 0], 45) },
  ],
  [
    'Reject at ninety',
    'DXB',
    'Takeoff',
    'Medium',
    'Reach 90 kt, then stop before 1,050 m.',
    'Set full power with the slider or W. At 90 kt, bring power to idle with the slider or S while holding the brake button or Space. Keep the nose down.',
    { abort: true, time: 'Dusk' },
  ],
  [
    'Monsoon stop',
    'COK',
    'Landing',
    'Medium',
    'Stop within 120 m of the magenta line.',
    'Rain reduces grip. After touchdown, coast until BRAKE NOW, then hold the brake button or Space. Let go if prompted to release.',
    {
      time: 'Dusk',
      vis: 'Rain',
      wet: true,
      target: 1750,
      cross: 6,
      offset: 35,
    },
  ],
  [
    'Valley turns',
    'INN',
    'Navigation',
    'Medium',
    'Clear three gates through the valley.',
    'Bank right early using the stick or →. Release before crossing the first gate. Steer left towards the second, then right to the last.',
    { time: 'Dusk', gates: gates([46, -42, 12], 30), cross: -5 },
  ],
  [
    'Island gusts',
    'FNC',
    'Takeoff',
    'Hard',
    'Reach 500 ft with gear up. Stay within 6 m on the runway.',
    'Use short taps to counter gusts. At 136 kt, pull down or hold ↓ until liftoff. Retract the gear with G or GEAR as soon as you climb.',
    { time: 'Night', manual: true, cross: 21, gust: 4 },
  ],
  [
    'Midnight precision',
    'HKG',
    'Landing',
    'Hard',
    'Touch down within 6 m of centre at under 650 ft/min. Stop safely.',
    'Counter the crosswind early. At 25 ft, pull gently or tap ↓ to soften touchdown. After the threshold the distance counts down to the magenta stop line. Coast until BRAKE NOW, then hold the brake button or Space.',
    { time: 'Night', vis: 'Haze', cross: 18, offset: -78, gust: 2 },
  ],
  [
    'Western Ghats',
    'BOM',
    'Navigation',
    'Hard',
    'Fly Mumbai to Pune and land by hand.',
    'Select 300× to skip ahead. Autopilot disconnects 5 km out at 1×. Fly at 140 kt, flare at 25 ft, then hold Space or the brake button at BRAKE NOW.',
    { to: 'PNQ', time: 'Dawn', cross: 8, head: 4 },
  ],

  [
    'Island marksman', 'SXM', 'Landing', 'Hard',
    'Touch down 260–400 m in. Stay within 6 m of centre.',
    'Aim for the gold stripe at 330 m between the cyan rails. Hold 140 kt, ease into the flare near 20 ft and stop on the magenta line.',
    { head: 6, offset: -48, cross: 10, gust: 2, target: 1530,
      zone: { aim: 330, radius: 70, width: 6, sink: 610, stop: 140 } },
  ],
  [
    'Alpine pressure', 'INN', 'Landing', 'Expert',
    'Hit the 100 m box at dusk. Stop within 90 m of the line.',
    'Fly the valley at 140 kt. The gold mark is 390 m beyond the threshold. The gusts vary near the ground. Flare to soften the sink without floating beyond the cyan rails.',
    { time: 'Dusk', vis: 'Haze', head: 5, offset: 62, cross: -15, gust: 4, target: 1570,
      zone: { aim: 390, radius: 50, width: 5, sink: 550, stop: 90 } },
  ],
  [
    'Storm window', 'HND', 'Landing', 'Expert',
    'Night rain. Land in a 70 × 8 m box and stop within 65 m.',
    'Hold the centreline against gusts. Time the flare to cross the gold stripe at 355 m. Wet pavement extends braking. Coast until the brake cue, then hold the brake.',
    { time: 'Night', vis: 'Rain', head: 8, offset: -76, cross: 19, gust: 4, wet: true, target: 1840,
      zone: { aim: 355, radius: 35, width: 4, sink: 475, stop: 65 } },
  ],
  [
    'Catch the wire', 'CV7', 'Landing', 'Medium',
    'Land a Kestrel F7 on the moving carrier and catch a wire.',
    'The hook starts down. In Direct bank, tap right briefly, then tap left if you drift past centre. In Approach assist, hold right for one second. Hold 145 kt at 57% thrust. Follow the 3.5° path all the way to the deck without a flare. The wire stops you. If you miss all four, go to full thrust and pull up to escape.',
    { carrier: true, operation: 'carrier', head: 4, cross: 5, gust: 0.35, offset: -18, target: 70,
      time: 'Day', manual: false, real: false },
  ],
  [
    'Crosswind watch', 'CV7', 'Landing', 'Hard',
    'Catch a wire in a 13 kt crosswind at dusk.',
    'You start 34 m right. Bank left briefly and release to let the jet settle. Check drift again halfway. Use brief rudder inputs to centre. Below 1 km, ease back if LOW and release as the path settles. Descend through contact, hook down.',
    { carrier: true, operation: 'crosswind', time: 'Dusk', vis: 'Haze',
      offset: 34, head: 7, cross: -13, gust: 2, wet: false, target: 70, manual: false, real: false },
  ],
  [
    'Black squall', 'CV7', 'Landing', 'Expert',
    'Trap the jet on a pitching deck in a night storm.',
    'You start 52 m left. Aim right with short inputs. Recheck drift halfway. Gusts can push you low in the last 1 km. Pull gently on LOW, then release on RELAX PITCH. Aim 70 m past the stern without flaring. If you miss, add full thrust and climb away.',
    { carrier: true, operation: 'storm', time: 'Night', vis: 'Storm',
      offset: -52, head: 11, cross: 19, gust: 3.8, wet: true, target: 70, manual: false, real: false },
  ],
].map(([name, id, type, level, goal, tip, options], index) => ({
  name,
  id,
  type,
  level,
  goal,
  tip,
  options,
  index,
  a: airport(id),
}))
export function dispatch(m, aircraft, pilotView) {
  const a = m.a,
    o = m.options
  return {
    ...daily('2026-12-24'),
    mission: m,
    practice: true,
    aircraft: o.carrier ? 3 : aircraft,
    pilotView,
    a,
    hard: false,
    side: 1,
    offset: 0,
    objective: 0,
    takeoff: m.type === 'Takeoff' || !!o.to,
    route: o.to ? plan(a, airport(o.to)) : null,
    autopilot: !!o.to,
    time: 'Day',
    vis: 'Clear',
    wet: false,
    cross: 0,
    head: 0,
    gust: 0.18,
    target: Math.min(1550, a.len - 180),
    ...o,
  }
}
// A bounce cannot erase a poor first contact. Score only a completed stop.
export function zoneReport(c,f) {
  const z = c.zone, hit = f.contact
  if (!z || !hit) return null
  const errors = [
    [hit.td - z.aim, z.radius, 'Touchdown', 'm', 'early', 'long'],
    [hit.offset, z.width, 'Centreline', 'm', 'left', 'right'],
    [hit.sink, z.sink, 'Sink rate', 'ft/min', '', ''],
    [f.z - c.target, z.stop, 'Stop', 'm', 'short', 'long'],
  ]
  const checks = errors.map(([delta,limit,label,unit,low,high],i) => ({
    label, limit, unit, delta,
    value: Math.abs(delta).toFixed(i === 2 ? 0 : 1) + ' ' + unit +
      (i === 2 || delta === 0 ? '' : ' ' + (delta > 0 ? high : low)),
    pass: Number.isFinite(delta) && Math.abs(delta) <= limit && (i !== 2 || delta >= 0),
  }))
  return { checks, passed: checks.every(x => x.pass) }
}
// Use the same unrounded lateral displacement as the landing judge.
export function alignmentCue(c, x) {
  const offset = Math.abs(x)
  if (c.zone) {
    if (offset <= 0.5) return 'CENTRED'
    const outside = offset > c.zone.width
    const metres = offset < 10 ? (Math.ceil(offset * 10) / 10).toFixed(1) : Math.round(offset)
    return (x > 0 ? '← ' : '→ ') + metres + ' m ' + (outside ? 'TO CENTRE' : 'INSIDE')
  }
  if (Math.abs(Math.round(x)) <= 5) return 'CENTRED'
  return (x > 0 ? '← ' : '→ ') + Math.abs(Math.round(x)) + ' m TO CENTRE'
}
export function zoneCue(c,f) {
  const z=c.zone
  if (!z || f.crash || f.done) return ''
  if (f.contact) {
    const d = f.contact.td-z.aim
    if (Math.abs(d)>z.radius) return 'BOX · ' + Math.ceil(Math.abs(d)-z.radius) + (d<0?' M EARLY':' M LONG')
    if (Math.abs(f.contact.offset)>z.width) return 'OUTSIDE RAILS'
    return f.contact.sink<=z.sink?'BOX HIT':'HARD CONTACT'
  }
  if (f.z < -520) return ''
  const d = z.aim - f.z
  if (d < -z.radius) return 'BOX PASSED'
  if (d <= z.radius && Math.abs(f.x) > z.width) return 'OUTSIDE RAILS'
  if (d <= z.radius) return 'IN BOX · ' + Math.ceil(z.radius+d) + ' M LEFT'
  return 'AIM · ' + Math.round(d) + ' M'
}
// Use a distinct configuration and attempt counter. Retrying a drill
// cannot convert that checkpoint into a mission start or grant medals.
export function deckPractice(m, pilotView, stage = 'final') {
  if (!m?.options.carrier || !['line','final','hook','foul','bolter','direct'].includes(stage) ||
      (stage==='direct' && m.options.operation!=='carrier'))
    throw new Error('Select a carrier lesson')
  const c={ ...dispatch(m,3,pilotView), deckDrill: {stage,attempts:0} }
  if(stage==='direct'){
    c.directBank=true
    c.deckDrill.realTime=true
  }
  if(['hook','foul','bolter'].includes(stage)){
    c.deckDrill.qualification=true
    c.deckDrill.realTime=true
  }
  return c
}

export function evaluate(c, f) {
  if (c.deckDrill?.qualification) return qualificationReport(c,f).ok
  if (c.carrier) return !!(f.done && !f.failed && !f.crash && f.wire && f.ground && f.v === 0 && !missingCorrection(c,f))
  if (c.zone)
    return Boolean(f.done && !f.crash && !f.failed && f.ground && f.v === 0 && zoneReport(c,f)?.passed)
  const contact = f.contact
  const tests = [
    () => f.h >= 152.4 && !f.stalled,
    () => f.ground && f.v === 0,
    () => f.passed === 3,
    () => f.abortNow && f.groundSpeed < 0.5 && f.z <= 1050,
    () => f.ground && Math.abs(f.z - c.target) <= 120,
    () => f.passed === 3,
    () => f.h >= 152.4 && !f.stalled && f.gear < 0.01 && f.drift <= 6,
    () =>
      f.ground &&
      contact &&
      Math.abs(contact.offset) <= 6 &&
      contact.sink < 650,
    () => f.handFinal && f.ground && f.v === 0,
  ]
  return !!(f.done && !f.crash && !f.failed && tests[c.mission.index]())
}
export function progress(c, f) {
  if (!c.mission || f.crash) return
  if (f.stall) f.stalled = true
  if (c.takeoff && !c.abort && !c.route)
    f.peakPitch = Math.max(f.peakPitch || 0, f.attitude ?? f.pitch ?? 0)
  if (f.rolling) f.drift = Math.max(f.drift || 0, Math.abs(f.x))
  if (c.abort) {
    if (f.v >= 90) f.abortNow = true
    if (!f.rolling || f.z > 1050) {
      f.done = true
      f.failed = !f.rolling ? 'Aircraft lifted off' : 'Stop limit exceeded'
    }
    if (f.abortNow && f.groundSpeed < 0.5) f.done = true
  }
  if (c.gates) {
    const g = c.gates[f.passed || 0]
    if (g) f.err = g.x - f.x
    if (g && f.z >= g.z) {
      // Immutable snapshots keep previous tape frames independent of later gates.
      const dx = f.x - g.x,
        dy = f.h - g.h,
        distance = Math.hypot(dx, dy)
      f.ringPasses = [
        ...(f.ringPasses || []),
        { dx, dy, distance, t: f.t, missed: distance > g.radius },
      ]
      if (distance > g.radius) {
        f.failed = 'Missed gate ' + ((f.passed || 0) + 1)
        f.done = true
      } else {
        f.ringOffsets = [...(f.ringOffsets || []), distance]
        f.passed = (f.passed || 0) + 1
        if (f.passed === c.gates.length) f.done = true
      }
    }
  }
}
// Project present ground velocity onto the next gate plane. This indicator
// intentionally does not assume the pilot will keep applying the same bank.
export function predictedGate(c, f) {
  const g = c.gates?.[f.passed || 0]
  if (!g) return null
  const seconds =
    Math.max(0, g.z - f.z) /
    Math.max(15, f.vz ?? (f.groundSpeed || 140) * 0.51444)
  const dx = g.x - f.x - (f.vx || 0) * seconds,
    dy = g.h - f.h - (f.vs || 0) * seconds
  return { dx, dy, miss: Math.hypot(dx, dy), g }
}
export function gateTrend(c, f) {
  const prediction = predictedGate(c, f)
  if (!prediction) return ''
  const { dx, dy, miss, g } = prediction
  if (miss < g.radius * 0.25) return 'GATE · CENTRED'
  const dir =
    Math.abs(dx) > Math.abs(dy)
      ? dx > 0
        ? 'RIGHT →'
        : '← LEFT'
      : dy > 0
        ? 'UP ↑'
        : 'DOWN ↓'
  if (miss >= g.radius)
    return (Math.abs(dx) > Math.abs(dy) ? 'BANK ' : 'PITCH ') + dir
  return miss >= g.radius * 0.78 ? 'EDGE · ' + dir : 'INSIDE RING'
}
export function directive(c, f) {
  if (c.abort)
    return f.abortNow
      ? 'IDLE + BRAKE · ' + Math.max(0, Math.round(1050 - f.z)) + ' M LEFT'
      : 'ACCELERATE TO 90 KT'
  if (c.gates) {
    const g = c.gates[f.passed || 0]
    if (g) {
      const dx = Math.round(g.x - f.x),
        dy = Math.round(g.h - f.h)
      return (
        'G' +
        ((f.passed || 0) + 1) +
        '/3 · ' +
        Math.round(g.z - f.z) +
        'm · ' +
        (dx >= 0 ? '→' : '←') +
        Math.abs(dx) +
        'm · ' +
        (dy >= 0 ? '↑' : '↓') +
        Math.abs(dy) +
        'm'
      )
    }
  }
  if (c.mission.index === 6 && f.rolling && f.drift > 6)
    return '6 M LIMIT EXCEEDED'
  if (f.handFinal && !f.ground && f.h > 15)
    return 'HAND FLY · ' + Math.round(f.x) + ' M OFFSET'
}
