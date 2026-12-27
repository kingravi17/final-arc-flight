import { replayMarker, replayMarkers } from './coach.js'
import { speeds } from './fleet.js'
import { departureSpeed } from './enroute.js'
import { speedTarget } from './displays.js'
const ft = 3.28084
const dimensions = [
  ['Height', 'ft', (s) => s.h * ft],
  ['Airspeed', 'kt', (s) => s.v],
  ['Vertical', 'ft/min', (s) => s.vs * 60 * ft],
  ['Centre', 'm', (s) => s.x],
  ['Pitch', '°', (s) => s.attitude ?? s.pitch],
  ['Bank', '°', (s) => s.roll],
  ['Power', '%', (s) => s.power],
  ['Brakes', '%', (s) => (s.brakePressure ?? 0) * 100],
]
function value(d, s) {
  const x = dimensions[d][2](s)
  return Number.isFinite(x) ? x : 0
}
export function readout(d, s) {
  const n = value(d, s),
    dir = d === 3 || d === 5
  const precision = d >= 3 && d <= 5 ? 1 : 0
  const amount = Number(n.toFixed(precision))
  return (
    (dir ? Math.abs(amount) : amount) +
    (d === 4 || d === 5 ? '' : ' ') +
    dimensions[d][1] +
    (dir && amount ? (amount < 0 ? ' L' : ' R') : '')
  )
}
export function reference(d, c, s) {
  if (d === 3 || d === 5 || d === 2)
    return [
      0,
      d === 3 ? 'Centreline' : d === 2 ? 'Level flight' : 'Wings level',
    ]
  if (d === 1) {
    if (c.abort) return [90, 'Abort speed']
    if (c.takeoff && s.liftoff) return [departureSpeed(speeds(c, s)), 'Climb']
    if (c.takeoff) return [speeds(c, s).vr, 'Rotate']
    if (c.carrier && !s.contact) return [speeds(c, s).ref, 'Deck approach']
    const target = !s.contact && speedTarget(s, c)
    if (target) return [target.knots, 'Approach']
  }
  if (!d && !c.takeoff && !c.gates && !c.abort && !s.contact) {
    if (c.carrier) return [Math.max(0,70-s.z)*Math.tan(3.5*Math.PI/180)*ft, '3.5° deck path']
    return [
      Math.max(0, 300 - s.z) * Math.tan(Math.PI / 60) * ft,
      '3° glide path',
    ]
  }
  return [null, '']
}
const time = (s) => Math.max(0,s.t-(s.joined||0)).toFixed(1) + ' s'
export function openTrace(c, tape, review) {
  const box = document.createElement('dialog')
  box.className = 'trace'
  box.setAttribute('aria-label', 'Flight data')
  const top = replayMarker(c, tape)
  const events = replayMarkers(c, tape)
  // The simulator applies the wheel impulse before recording the frame.
  // Show the measured contact sink at this one event, not post-impact zero.
  const touchdown = tape.findIndex((s) => s.contact)
  if (touchdown >= 0 && Number.isFinite(tape[touchdown].contact.sink)) {
    tape = tape.slice()
    tape[touchdown] = {
      ...tape[touchdown],
      vs: -tape[touchdown].contact.sink / (60 * ft),
    }
  }
  const end = tape.length - 1
  // Open the measurement responsible for the daily debrief tip.
  const landingAxis = {'Line up':3, 'Drift':3, 'Fast':1, 'Stall':1, 'Brake cue':7, 'Braking':7, 'Touchdown':2}
  let d = c.gates ? 5 : c.takeoff || c.abort || c.sortie?.id === 'flaps' ? 1
    : c.sortie?.id === 'reserve' ? 7 : top?.landing ? landingAxis[top.label] ?? 0 : 0,
    i = top?.index ?? end
  box.innerHTML = `<header><div><small>${c.a.id} · ${c.route ? 'FINAL APPROACH' : 'FLIGHT DATA'}</small><strong></strong></div><button type="button" aria-label="Close flight data">✕</button></header>
 <div class="traceLabel"><b></b><span></span></div>
 <div class="plot"><canvas></canvas><i></i><input aria-label="Flight time" min="0" max="${end}" step="1" type="range" value="${i}"></div>
 <div class="traceScale"><span>${time(tape[0])}</span><span>Drag to inspect</span><span>${time(tape[end])}</span></div>
 <div class="measurements">${dimensions.map(([label]) => `<button><small>${label}</small><b></b></button>`).join('')}</div>
 <div class="highlights">${events.map((m) => `<button data-i="${m.index}">${m.label}</button>`).join('')}</div>
 <button class="primary watch">View in replay</button>`
  document.body.append(box)
  const get = (s) => box.querySelector(s),
    all = (s) => Array.from(box.querySelectorAll(s))
  const canvas = get('canvas'),
    slider = get('input'),
    bars = all('.measurements button'),
    cues = all('[data-i]')
  let ypos = () => 50
  const inspect = () => {
    const s = tape[i]
    slider.value = i
    slider.setAttribute(
      'aria-valuetext',
      time(s) + ', ' + dimensions[d][0] + ' ' + readout(d, s),
    )
    const pin = get('.plot i')
    pin.style.left = (100 * i) / end + '%'
    pin.style.setProperty('--dot', ypos(value(d, s)) + '%')
    get('strong').textContent = time(s) + ' · ' + readout(d, s)
    get('.traceLabel b').textContent = dimensions[d][0]
    const [goal, label] = reference(d, c, s)
    get('.traceLabel span').textContent = label
      ? label + (goal ? ' · ' + Math.round(goal) + ' ' + dimensions[d][1] : '')
      : reference(d, c, tape[0])[1]
    bars.forEach((btn, dim) => {
      btn.setAttribute('aria-pressed', String(dim === d))
      btn.querySelector('b').textContent = readout(dim, s)
    })
    cues.forEach((el) =>
      el.setAttribute('aria-pressed', String(i === Number(el.dataset.i))),
    )
    get('.watch').textContent = 'View ' + time(s) + ' in replay'
  }
  const chart = () => {
    if (!box.open) return
    const g = canvas.getContext('2d'),
      w = canvas.clientWidth,
      h = canvas.clientHeight,
      k = Math.min(2, devicePixelRatio || 1)
    canvas.width = w * k
    canvas.height = h * k
    g.scale(k, k)
    const points = [],
      targets = []
    let lo = 0,
      hi = 1
    for (const s of tape) {
      const a = value(d, s),
        [b] = reference(d, c, s)
      points.push(a)
      targets.push(b)
      hi = Math.max(hi, a, b ?? 0)
      lo = Math.min(lo, a, b ?? 0)
    }
    if (d >= 6) hi = 100
    const x = (i) => (i * w) / end
    ypos = (n) => 94 - (88 * (n - lo)) / (hi - lo)
    const y = (n) => (h * ypos(n)) / 100
    g.fillStyle = '#0a1c2b'
    g.fillRect(0, 0, w, h)
    g.lineWidth = 1
    g.strokeStyle = '#243b4d'
    g.beginPath()
    for (let n = 1; n < 6; n++) {
      g.moveTo((w * n) / 6, 0)
      g.lineTo((w * n) / 6, h)
    }
    for (let n = 0; n <= 4; n++) {
      const y = h * (0.06 + (0.88 * n) / 4)
      g.moveTo(0, y)
      g.lineTo(w, y)
    }
    g.stroke()
    for (const m of events) {
      g.fillStyle = '#ffbd7355'
      g.fillRect(x(m.index) - 0.5, 0, 1, h)
    }
    function trace(series) {
      g.beginPath()
      let lift = true
      series.forEach((n, j) => {
        if (n == null) {
          lift = true
          return
        }
        if (lift) g.moveTo(x(j), y(n))
        else g.lineTo(x(j), y(n))
        lift = false
      })
    }
    trace(points)
    const shade = g.createLinearGradient(0, 0, 0, h)
    shade.addColorStop(0, '#5ce0cd66')
    shade.addColorStop(1, '#5ce0cd05')
    g.lineTo(w, h)
    g.lineTo(0, h)
    g.closePath()
    g.fillStyle = shade
    g.fill()
    trace(targets)
    g.setLineDash([5, 4])
    g.strokeStyle = '#ffc37f'
    g.lineWidth = 1.6
    g.stroke()
    trace(points)
    g.setLineDash([])
    g.strokeStyle = '#6ef3da'
    g.lineWidth = 2.3
    g.stroke()
    inspect()
  }
  const resizer =
    typeof ResizeObserver === 'function' ? new ResizeObserver(chart) : null
  const close = () => {
    resizer?.disconnect()
    box.remove()
  }
  box.onclose = close
  get('header button').onclick = () => box.close()
  get('.watch').onclick = () => {
    box.close()
    review(i)
  }
  slider.oninput = () => {
    i = +slider.value
    inspect()
  }
  bars.forEach(
    (el, n) =>
      (el.onclick = () => {
        d = n
        chart()
      }),
  )
  cues.forEach(
    (el) =>
      (el.onclick = () => {
        i = +el.dataset.i
        inspect()
      }),
  )
  box.showModal()
  resizer?.observe(canvas)
  chart()
}
