import { clamp } from './flight.js'
import { speeds } from './fleet.js'
// General instruments run before mission-specific guidance. Commit only
// the last value for each field, once the flight's priority rules have run.
// This also prevents repeated construction of an unseen PAPI strip beneath
// a valley, city, go-around or emergency cue.
export function hudFields53(elements) {
  const fields = Object.create(null)
  const updates = []
  for (const element of elements) fields[element.id] = {element}
  function set(id, text, lights = false) {
    const row = fields[id]
    if (!row.pending) {
      row.pending = true
      updates.push(row)
    }
    row.text = text
    row.lights = lights
  }
  set.flush = () => {
    for (let i = 0; i < updates.length; i++) {
      const row = updates[i]
      row.pending = false
      if (row.text === row.previous && row.lights === row.wasLights) continue
      const el = row.element
      if (row.lights) el.innerHTML = row.text
      else if (row.wasLights === false && el.firstChild?.nodeType === 3)
        el.firstChild.data = row.text
      else el.textContent = row.text
      row.previous = row.text
      row.wasLights = row.lights
    }
    updates.length = 0
  }
  return set
}

const ft = 1 / 0.3048
const round = Math.round
const number = (n) => round(n).toLocaleString('en-US')
const bearing = (a) => String((round(a) + 360) % 360).padStart(3, '0') + '°'
export function planPoint(route, fraction) {
  const s = clamp(fraction) * route.length,
    d = route.length - s
  const climb =
    route.from.elev * 0.3048 +
    Math.max(0, Math.min((s - 720) * 0.115, 500 + (s - 5000) * 0.078))
  const final = route.to.elev * 0.3048 + Math.max(0, (d + 300) * 0.0524)
  const level = Math.min(route.cruise, climb, final)
  return {
    s,
    d,
    feet: Math.max(0, d < 1 ? route.to.elev : level * ft),
    phase:
      s < 720
        ? 'Roll'
        : d < 6250
          ? 'Final'
          : level === final
            ? 'Descent'
            : level === climb
              ? 'Climb'
              : 'Cruise',
  }
}
export async function routeStrip(host, r, current = null) {
  if (!host || !r) return
  const node = document.createElement('div')
  node.className = 'arcProfile'
  host.replaceChildren(node)
  const points = Array.from({ length: 161 }, (_, i) => planPoint(r, i / 160))
  const top = Math.max(...points.map((x) => x.feet)),
    limit = Math.max(3000, Math.ceil(top / 5000) * 5000)
  const y = (feet) => 91 - 80 * clamp(feet / limit),
    x = (i) => 4 + (352 * i) / 160
  let start = points.findIndex((p) => p.phase === 'Descent')
  if (start < 0) start = points.findIndex((p) => p.phase === 'Final')
  const descent = points[start]
  const idx = current == null ? start : round(clamp(current / r.length) * 160)
  const line = points
    .map(
      (p, i) => (i ? 'L' : 'M') + x(i).toFixed(2) + ' ' + y(p.feet).toFixed(2),
    )
    .join('')
  const pins = [0, 160]
    .map(
      (i) =>
        `<circle cx="${x(i)}" cy="${y(points[i].feet)}" r="3.3" fill="#fff"/>`,
    )
    .join('')
  const id = 'curve' + r.from.id + r.to.id + (current == null ? 'p' : 'f')
  node.innerHTML = `<div><strong>${r.from.id} <small>${bearing(r.course)}</small></strong><span>${number(r.km)} km · ${number(r.km / 1.852)} NM</span><strong>${r.to.id} <small>RWY ${r.to.rwy}</small></strong></div>
    <div class="profilePlot"><svg aria-hidden="true" viewBox="0 0 360 99" preserveAspectRatio="none">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#53f7cf" stop-opacity=".19"/><stop offset="1" stop-color="#199bbb" stop-opacity=".02"/></linearGradient></defs>
    <path d="M4 11H356 M4 31H356 M4 51H356 M4 71H356 M4 91H356" stroke="#6b8998" opacity=".31" stroke-dasharray="2 3"/>
    <path d="${line}L356 98H4Z" fill="url(#${id})"/>
    <path class="ridge" fill="#527b88" stroke="#739cb2" stroke-width=".7"/>
    <path d="${line}" stroke="#6affe0" stroke-width="2.3" fill="none"/>${pins}
    <path d="M${x(start)} 8V93" stroke="#cfe3ee" stroke-dasharray="3 4" opacity=".65"/>
    <g class="probe"><path d="M0 4V96" stroke="#ff9859" stroke-width="1.4"/><circle r="4.6" stroke="#0d1f35" fill="#ff9859" stroke-width="1.8"/></g>
    </svg><input type="range" min="0" max="160" value="${idx}" aria-label="Explore the flight altitude profile"></div>
    <div class="profileReading"><span></span><span></span></div>
    <p>Peak ${number(top)} ft · Descent ${number(descent.d / 1000)} km out · Drag to inspect</p>`
  const range = node.querySelector('input'),
    probe = node.querySelector('g')
  let heights
  function read() {
    const i = +range.value,
      p = points[i]
    probe.setAttribute('transform', 'translate(' + x(i) + ' 0)')
    probe.querySelector('circle').setAttribute('cy', y(p.feet))
    const status = node.querySelector('.profileReading')
    status.children[0].textContent =
      p.phase + ' · ' + number(p.d / 1000) + ' km left'
    status.children[1].textContent =
      number(p.feet) +
      ' ft plan' +
      (heights ? ' · ' + number(heights[i]) + ' ft land' : '')
    range.setAttribute('aria-valuetext', status.innerText.replaceAll('\n', ' '))
  }
  range.oninput = read
  read()
  try {
    const data = (await import('./profiles.js')).default[r.from.id + r.to.id]
    if (!node.isConnected || !data) return
    heights = Array.from(atob(data), (b) => b.charCodeAt(0) * 32 * ft)
    node
      .querySelector('.ridge')
      .setAttribute(
        'd',
        'M4 98' +
          heights
            .map((h, i) => 'L' + x(i).toFixed(2) + ' ' + y(h).toFixed(2))
            .join('') +
          'L356 98Z',
      )
    read()
  } catch {}
}

// The flight director forecasts near-term errors. It never writes controls or
// changes the scoring model. Use a short horizon near a gate or threshold.
export function director(c, f) {
  const speed = f.v || 0,
    vs = f.vs || 0,
    roll = f.roll || 0,
    pitch = f.attitude || 0
  const { vr: rotate, ref } = speeds(c, f)
  const current = c.gates?.[f.passed || 0]
  const drift = f.vx || 0
  const altitude = round(f.h * ft)
  if (!f.ground && !f.rolling && (f.stall || f.nearStall))
    return [
      'Low speed',
      'Ease the stick forward, level the wings and increase thrust. Recover speed before pulling back.',
    ]
  if (c.flareDrill)
    return [
      'Flare drill · Unranked',
      'Keep power at 48%. At 25 ft, pull back for half a second and release. Aim for 350 ft/min or less. The drill ends at touchdown.',
    ]
  if (f.ground) {
    if (f.ap)
      return [
        'Autobrake',
        'The captain is braking. Leave autopilot on through the full stop.',
      ]
    if (c.real && f.v <= 52)
      return [
        'Brake to a stop',
        'Keep the thrust at idle and hold the brakes. Reverse thrust cuts out at low speed.',
      ]
    if (c.real)
      return [
        'Rollout',
        'Close the throttle, deploy spoilers, then use reverse above 52 kt. Hold the wheel brakes to stop.',
      ]
    if (f.brakeCue)
      return [
        'Brake now',
        'Keep the brake held until stopped. The magenta line is your target.',
      ]
    return [
      'Coast',
      'The throttle idles automatically. Release the brake and wait for BRAKE NOW.',
    ]
  }
  if (f.rolling) {
    if (c.abort)
      return [
        'Rejected takeoff',
        !f.abortNow && f.v < 90
          ? 'Accelerate to 90 kt. Keep the nose down.'
          : 'Cut power and hold the brake. Stay on the centreline.',
      ]
    if (f.ap)
      return [
        'Takeoff roll',
        `The captain will rotate at ${round(rotate)} kt. Watch the pitch after rotation.`,
      ]
    if (c.real && f.flaps !== 0.5)
      return [
        'Set takeoff flaps',
        'Select 50% flaps. Wait for the indicator to settle, then set full power.',
      ]
    if (f.parking && f.power >= 85)
      return [
        'Release the brake',
        'The engines are ready. Release PARK, hold full power and keep the nose down until ' +
          round(rotate) +
          ' kt.',
      ]
    if (f.parking)
      return [
        'Parking brake',
        'Set full power and wait for 85% engine power before releasing the parking brake.',
      ]
    return [
      'Takeoff roll',
      'At ' +
        round(rotate) +
        (c.manual
          ? ' kt pull gently toward 12°. Ease the stick as you lift off, then raise the gear.'
          : ' kt hold the stick back until liftoff, then release. The gear retracts automatically.'),
    ]
  }
  if (current) {
    const seconds = Math.max(0, (current.z - f.z) / Math.max(20, f.vz || 72))
    const error = current.x - f.x - clamp(seconds, 0, 4) * drift
    const high = f.h + seconds * vs - current.h
    const horizontal =
      Math.abs(error) < current.radius * 0.24
        ? 'Level the wings'
        : 'Bank ' + (error > 0 ? 'right' : 'left') + ' briefly, then level out'
    return [
      'Gate ' +
        ((f.passed || 0) + 1) +
        ' in ' +
        Math.max(1, round(seconds)) +
        ' s',
      horizontal +
        '. ' +
        (Math.abs(high) > current.radius * 0.5
          ? high > 0
            ? 'Ease the nose down.'
            : 'Bring the nose up slightly.'
          : 'Keep this descent rate.'),
    ]
  }
  if (c.takeoff && !c.route) {
    if (pitch > 14)
      return [
        'Reduce pitch',
        'Ease forward toward 12°. Let airspeed build and keep the wings level.',
      ]
    if (f.gear > 0.01 && c.manual)
      return [
        'Positive climb',
        'Raise the landing gear and confirm it is fully up. Hold a steady climb to 500 ft.',
      ]
    return [
      'Climb',
      'Aim for a steady climb to 500 ft. Keep the wings level and the speed above rotation speed.',
    ]
  }
  if (c.route && c.sector === 2 && f.ap)
    return [
      'Final approach',
      `The captain is flying the approach at ${round(ref)} kt. Autobrake will engage on touchdown.`,
    ]
  if (c.route && c.sector !== 2) {
    const remain = round((f.d ?? c.route.length) / 1000)
    return [
      'En route · ' + remain + ' km',
      f.ap
        ? 'The captain is tracking the route. Move the stick to take over at 1× or use NAV to follow your position.'
        : 'Follow the selected altitude and airspeed. Use NAV to check your track and AP to recapture the route.',
    ]
  }
  if (f.gear < 1 - 1e-8 && !c.sortie?.gearUp)
    return [
      'Gear check',
      'Lower the landing gear before the runway and check the green lights.',
    ]
  if (altitude <= 26)
    return [
      'Flare',
      'Raise the nose gently and hold the wings level. Avoid pulling into a climb.',
    ]
  if (c.real && !f.armed)
    return [
      'Arm spoilers',
      'Select SPLR now to arm the lift dumpers for touchdown. Keep the power steady until the flare.',
    ]
  if (Math.abs(roll) > 15)
    return [
      'Level out',
      'Bring the wings level before making another correction.',
    ]
  if (Math.abs(speed - ref) > 7)
    return [
      'Airspeed',
      speed > ref
        ? 'Reduce thrust toward ' +
          round(ref) +
          ' kt to avoid floating past the landing zone.'
        : 'Add thrust and ease the nose down. Recover ' +
          round(ref) +
          ' kt before the flare.',
    ]
  const diff = f.h - Math.max(0, (300 - f.z) * 0.0524)
  if (Math.abs(diff) > 12)
    return [
      'Glide path',
      diff > 0
        ? 'A little high. Nudge the stick forward until you see two white and two red lights.'
        : 'Below the path. Add a little power and ease the nose up to recover the glide path.',
    ]
  const prediction = f.x + drift * clamp(-f.z / Math.max(40, f.vz || 70), 0, 4)
  if (c.guided && Math.abs(prediction) > 5) {
    const where =
      Math.abs(f.x) < 1
        ? 'You are crossing the centreline.'
        : 'You are ' +
          round(Math.abs(f.x)) +
          ' m ' +
          (f.x < 0 ? 'left' : 'right') +
          ' of centre.'
    return [
      'Line up',
      where +
        ' Nudge ' +
        (prediction > 0 ? 'left' : 'right') +
        ' for half a second, then release and let the wings level.',
    ]
  }
  if (Math.abs(prediction) > 5)
    return [
      'Line up',
      'A short ' +
        (prediction > 0 ? 'left' : 'right') +
        ' correction will bring you toward centre. Release before reaching the line.',
    ]
  return [
    'Stable approach',
    `Hold ${round(ref)} kt on this path. At 25 ft, pull back gently to soften touchdown.`,
  ]
}

export function pauseFlight(c, f, keyTips) {
  const [title, help] = director(c, f)
  const panel = document.getElementById('pauseCoach')
  const target = c.gates
    ? 'Gates · ' + (f.passed || 0) + ' / 3'
    : c.route
      ? c.route.from.id + ' → ' + c.route.to.id
      : c.a.id + ' · RWY ' + c.a.rwy
  const note = keyTips
    ? 'C camera · N map · H controls · Esc resume' +
      (c.route ? ' · P autopilot' : '')
    : 'Tap a cockpit display to enlarge it.'
  panel.innerHTML = `<div class="pauseMeta">${target} &nbsp; · &nbsp; ${round(f.v)} kt &nbsp; · &nbsp; ${round((f.clearance ?? f.h) * ft)} ft AGL</div><h3>${title}</h3><p>${help}</p><div id="pauseProfile"></div><small>${note}</small>`
  if (c.route)
    routeStrip(panel.querySelector('#pauseProfile'), c.route, f.s || 0)
}

// Suppress signs below the resolution of the readout.
export function windLabel(x = 0, h = 0) {
  const cross = round(Math.abs(x)),
    head = round(Math.abs(h))
  if (!cross && !head) return 'WIND CALM'
  return (
    'WIND ' +
    [
      cross ? (x < 0 ? '← ' : '→ ') + cross : null,
      head ? (h < 0 ? 'TAIL ' : 'HEAD ') + head : null,
    ]
      .filter(Boolean)
      .join(' · ') +
    ' KT'
  )
}

// Each guided approach has its own input history. Only the coach reads
// this state. The simulation still receives the complete stick position.
export function approachInputs() {
  let active=0, began=0, released=-Infinity
  return function track(now, x) {
    const side = Math.abs(x) > (active ? .05 : .08) ? Math.sign(x) : 0
    if (active !== side) {
      if (side) began=now
      else released=now
      active=side
    }
    return active
      ? { held: now-began, sinceRelease: Infinity }
      : { held: 0, sinceRelease: now-released }
  }
}
export function lessonCue(f, keys, steeringSeconds = 0, sinceRelease = Infinity, c = {}) {
  const alt = round(f.h * ft)
  if (alt < 26) return ''
  const ref = round(f.perf?.ref ?? f.speedBug ?? speeds(c, f).ref)
  if (Math.abs(f.v - ref) > 8)
    return f.v < ref
      ? keys
        ? 'W · ADD THRUST'
        : 'SLIDE THRUST UP'
      : keys
        ? 'S · REDUCE THRUST'
        : 'SLIDE THRUST DOWN'
  // On the long, stable part of final, let the player see a correction
  // take effect. Early steering feedback yields immediately to safety cues,
  // excess speed, renewed input, divergence, or the close-in flare.
  const settle = 3.1*clamp((-f.z-650)/1050)
  if (sinceRelease < settle && alt > 140 && Math.abs(f.roll || 0) < 10 &&
      Math.abs(f.x) < 36 && Math.abs(f.vx || 0) < 3.6 &&
      !(f.x*f.vx > 0 && Math.abs(f.vx) > 1.4) &&
      Math.abs(f.h-(300-f.z)*.0524) < 14) {
    if (sinceRelease < 1 || Math.abs(f.roll || 0) > 4) return 'LET WINGS LEVEL'
    if (Math.abs(f.x) < 4) return `ON TRACK · HOLD ${ref} KT`
    return f.x*f.vx < -.8 ? 'CLOSING ON CENTRE' : 'WATCH CENTRELINE'
  }
  // A short pulse leaves time for the bank to settle. Stop asking for
  // input once the aircraft is already moving briskly toward the line.
  if (
    steeringSeconds >= 0.5 ||
    Math.abs(f.roll) > 9 ||
    (f.x * f.vx < 0 && Math.abs(f.vx) > 1.6)
  )
    return 'RELEASE · LEVEL OUT'
  const future =
    f.x + (f.vx || 0) * clamp(-f.z / Math.max(40, f.vz || 70), 0, 4)
  if (Math.abs(future) > 5) {
    const dir = future > 0 ? 'LEFT' : 'RIGHT'
    const arrow = future > 0 ? '←' : '→'
    return (keys ? 'TAP ' : 'NUDGE ') + dir + ' ' + arrow + ' ½ s'
  }
  if (Math.abs(f.vx || 0) > 1.6) return 'RELEASE · LEVEL OUT'
  const dev = f.h - (300 - f.z) * 0.0524
  if (Math.abs(dev) > 14)
    return dev > 0
      ? keys
        ? 'TAP ↑ · LOWER NOSE'
        : 'NUDGE STICK UP'
      : keys
        ? 'TAP ↓ · RAISE NOSE'
        : 'NUDGE STICK DOWN'
  if (alt <= 90) return keys ? 'AT 25 FT · TAP ↓' : 'AT 25 FT · PULL DOWN'
  if (alt <= 340) return 'FLARE AT 25 FT'
  if (f.t < 22) return 'ON TRACK · RELEASE'
  return `STEADY · HOLD ${ref} KT`
}
