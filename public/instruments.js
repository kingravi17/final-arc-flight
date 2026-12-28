import { streaks } from './rain14.js'
import { replayMarker, replayMarkers } from './coach.js'
import { clamp } from './flight.js'
import { fanSpeed, speedTarget, systemFault, reserveStatus, spoilerState } from './displays.js'
const round = Math.round
export function panel(f, c, cockpit) {
  const el = document.querySelector('#instruments')
  const W = el.clientWidth,
    H = el.clientHeight,
    r = Math.min(devicePixelRatio, 1.6)
  if (el.width !== round(r * W) || el.height !== round(r * H)) {
    el.width = round(W * r)
    el.height = round(H * r)
  }
  const g = el.getContext('2d')
  g.setTransform(r, 0, 0, r, 0, 0)
  g.clearRect(0, 0, W, H)
  if (
    ['Rain', 'Storm'].includes(c.vis) &&
    (!cockpit || document.body.classList.contains('basic'))
  ) {
    g.strokeStyle = '#dbecfa'
    streaks(f, c, W, H, (_i, x, y, x1, y1, width, alpha) => {
      if (cockpit && y > H * 0.48) return
      g.lineWidth = width
      g.globalAlpha = alpha
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x1, y1)
      g.stroke()
    })
    g.globalAlpha = 1
    if (c.vis === 'Storm' && f.t % 12.3 < 0.107) {
      g.fillStyle = '#ddf2ff57'
      g.fillRect(0, 0, W, H)
    }
  }
  if (cockpit && !document.body.classList.contains('basic')) return
  const white = '#edf9ff',
    mint = '#68fbe4',
    gold = '#ffce72',
    ink = '#091521'
  g.lineWidth = 1.5
  function polygon(color, ...points) {
    g.beginPath()
    g.fillStyle = color
    points.forEach(([x, y]) => g.lineTo(x, y))
    g.closePath()
    g.fill()
  }
  function line(color, ...p) {
    g.beginPath()
    g.strokeStyle = color
    p.forEach(([x, y]) => g.lineTo(x, y))
    g.stroke()
  }
  function label(text, x, y, size = 12, color = white) {
    g.font = 'bold ' + size + 'px Consolas,monospace'
    g.fillStyle = color
    g.textAlign = 'center'
    g.fillText(text, x, y)
  }
  if (cockpit) {
    const top = H * (H < 480 ? 0.694 : 0.698)
    const shade = g.createLinearGradient(0, top, 0, H)
    shade.addColorStop(0, '#4e5b66')
    shade.addColorStop(0.09, '#182430')
    shade.addColorStop(0.5, '#101924')
    shade.addColorStop(1, '#253241')
    for (const side of [-1, 1]) {
      g.save()
      g.translate(side < 0 ? 0 : W, 0)
      g.scale(-side, 1)
      polygon(
        '#141c26',
        [0, 0],
        [W * 0.125, 0],
        [W * 0.015, top * 0.68],
        [W * 0.041, top * 1.14],
        [0, H],
      )
      line(
        '#748291',
        [W * 0.125, 0],
        [W * 0.015, top * 0.68],
        [W * 0.041, top * 1.14],
      )
      g.restore()
    }
    polygon(
      shade,
      [0, H],
      [0, top + 28],
      [W * 0.24, top],
      [W * 0.76, top],
      [W, top + 28],
      [W, H],
    )
    line(
      '#8a959d',
      [0, top + 28],
      [W * 0.24, top],
      [W * 0.76, top],
      [W, top + 28],
    )
    const sz = Math.min((H - top) * 0.85, W * 0.305, 180),
      center = top + sz * 0.56 + 6
    const shift = W < 600 ? 13 : 0
    g.save()
    g.translate(W / 2 + shift, center)
    g.scale(sz / 152, sz / 152)
    g.fillStyle = '#0b0e13'
    g.fillRect(-76, -76, 152, 152)
    g.save()
    g.beginPath()
    g.rect(-64, -64, 128, 128)
    g.clip()
    g.rotate(-f.roll / 57.296)
    g.translate(0, (f.attitude ?? (f.pitch ?? 0) + 2.4) * 2.7)
    g.fillStyle = '#317ed1'
    g.fillRect(-120, -150, 240, 150)
    g.fillStyle = '#946142'
    g.fillRect(-120, 0, 240, 150)
    for (let i = -3; i <= 3; i++) {
      const n = i === 0 ? 110 : i % 2 ? 11 : 24
      line(white, [-n, i * 14], [n, i * 14])
      if (Math.abs(i) === 2) label('10', 35, i * 14 + 4, 10)
    }
    g.restore()
    g.lineWidth = 3
    line(gold, [-53, 0], [-23, 0], [-23, 7])
    line(gold, [53, 0], [23, 0], [23, 7])
    line(gold, [-3, 0], [3, 0])
    if (!f.ground && !c.takeoff && c.sector !== 1) {
      const glide = clamp((f.h - (300 - f.z) * 0.0524) * 2.7, -43, 43)
      const loc = clamp(-f.x * 0.55, -42, 42)
      g.fillStyle = '#fa65e1'
      g.fillRect(51, glide - 3, 10, 6)
      g.fillRect(loc - 3, 51, 6, 10)
    }
    g.restore()
    const target = speedTarget(f, c)
    const fault = systemFault(f, c)
    const reserve = c.sortie?.id === 'reserve'
    if (W > 600)
      for (const side of [-1, 1]) {
        const cx = W / 2 + side * (sz * 0.99),
          b = sz * 0.79
        g.fillStyle = ink
        g.fillRect(cx - b * 0.5, center - b * 0.5, b, b)
        const rows =
          side < 0
            ? [
                target ? [target.label, round(target.knots) + ' KT'] : ['GS', round(f.groundSpeed) + ' KT'],
                ['V/S', round(f.vs * 196.85)],
                ['AGL', round((f.clearance ?? f.h) * 3.28) + ' FT'],
              ]
            : reserve
              ? [
                  [f.ground ? reserveStatus(f) : 'HYD LOW', ''],
                  ['SPLR', spoilerState(f, c)],
                  f.ground ? ['REV', round(f.reverse * 100) + '%'] : ['N1', round(fanSpeed(f)) + '%'],
                ]
              : [
                  fault ? [fault, ''] : ['N1', round(fanSpeed(f)) + '%'],
                  ['FLP', round(f.flaps * 100) + '%'],
                  f.flapJam33 && Number.isFinite(f.flapLever33)
                    ? ['LEVER', round(f.flapLever33 * 100) + '%']
                    : ['GEAR', f.gearJam32 ? 'JAM' : f.gear === 1 ? 'DOWN' : f.gear === 0 ? 'UP' : 'MOV'],
                ]
        rows.forEach(([k, v], i) => {
          label(
            k + ' ' + v,
            cx,
            center + (i - 1) * b * 0.26 + 4,
            clamp(b * 0.12, 9, 15),
            i ? mint : side > 0 && (fault || f.cutout33) ? gold : white,
          )
        })
      }
  }
  // Centreline and glide-path deviation. Fly toward the moving diamond.
  if (!f.ground) {
    const yy = H * (cockpit ? 0.615 : 0.782),
      cx = W / 2
    if (H < 500 && cockpit) return
    g.save()
    g.translate(cx, yy)
    const span = Math.min(90, W * (c.manual && W < 600 ? 0.118 : 0.16))
    g.fillStyle = '#06152294'
    g.beginPath()
    g.roundRect(-span - 8, -12, 2 * span + 16, 24, 9)
    g.fill()
    for (let j = -4; j <= 4; j++)
      line(
        j ? '#cde4edab' : white,
        [(span * j) / 4, -(j ? 2 : 8)],
        [(span * j) / 4, j ? 2 : 8],
      )
    const dx = clamp((f.err ?? -f.x) / 100, -1, 1) * span
    // The amber tick shows the projected offset four seconds ahead.
    const predicted =
      clamp(-((f.err == null ? f.x : -f.err) + 4 * (f.vx || 0)) / 100, -1, 1) *
      span
    line(gold, [predicted, -9], [predicted, 9])
    polygon(mint, [dx - 6, 0], [dx, -6], [dx + 6, 0], [dx, 6])
    g.restore()
  }
}
// Retain the original stern, contact and wire bookmarks. The two extra
// drill pins point at the release signals, so each one can be compared
// with the subsequent stick movement even on a failed practice attempt.
export function practiceEvents(tape) {
  const events = []
  for (const key of ['bank','pull']) {
    const index = tape.findIndex(s => s[key+'ReleaseCue'] != null)
    if (index < 0) continue
    events.push({
      label: key === 'bank' ? 'Bank' : 'Pull',
      key, index, startIndex: Math.max(0,index - 60),
      signal: tape[index][key+'ReleaseCue'],
      latency: tape.at(-1)[key+'ReleaseMs'],
    })
  }
  return events
}

export function replay(c, tape, draw, frame) {
  const game = document.querySelector('#game'),
    canvas = document.querySelector('#world'),
    bar = document.querySelector('#playback')
  game.hidden = false
  const main = document.querySelector('#main')
  const wasHidden = main.hidden
  main.hidden = true
  game.classList.add('review')
  bar.classList.toggle('carrierReview24', !!c.carrier)
  // Keep the sea and gust clock intact. Replay labels start at the join.
  const seconds = sample => Math.max(0,sample.t-(sample.joined||0)).toFixed(1)
  const end = tape.length - 1,
    at = tape.findIndex((s) => (c.takeoff ? s.liftoff : s.contact))
  const marker = replayMarker(c, tape)
  const markers = replayMarkers(c, tape)
  bar.classList.toggle('landingReplay27',!!marker?.landing)
  const exercises = c.deckDrill ? practiceEvents(tape) : []
  if (exercises.length) {
    markers.push(...exercises)
    markers.sort((a,b) => a.index - b.index)
  }
  const markerTime = event => seconds(event.signal == null ? tape[event.index] :
    {t:event.signal,joined:tape[event.index].joined})
  const label = event => event.label + (event.key ? ' release cue' : '')
  const startAt = (event) =>
    markers.find((m) => m.label === event.label)?.startIndex ??
    Math.max(0, event.index - 90)
  const navigation = document.createElement('div')
  navigation.className = exercises.length ? 'bookmarks timing26' : 'bookmarks'
  navigation.setAttribute('role', 'group')
  navigation.setAttribute('aria-label', 'Jump to a flight event')
  const pins = []
  const gates = Boolean(c.gates)
  let focusGate =
    frame == null ? marker : markers.find((event) => event.index === frame)
  const selectEvent = (event) => {
    focusGate = event
    Array.from(navigation.children).forEach((button, k) => {
      const selected = markers[k]?.label === event?.label
      button.setAttribute('aria-pressed', String(selected))
      pins[k].classList.toggle('selected', selected)
      button.title =
        label(markers[k]) +
        ' at ' +
        markerTime(markers[k]) +
        ' seconds' +
        (selected ? ', flight review focus' : '')
      button.setAttribute('aria-label', 'Replay ' + button.title)
      button.querySelector('strong').textContent =
        (selected ? '★ ' : '') + markers[k].label
    })
  }
  // A strip of independently selectable events, with the debrief focus starred.
  if (markers.length > 1) {
    const track = bar.querySelector('.timeline')
    for (const event of markers) {
      const pin = document.createElement('i')
      pin.style.left = (100 * event.index) / Math.max(1, end) + '%'
      const button = document.createElement('button')
      const focus = focusGate?.label === event.label
      button.innerHTML = `<strong>${focus ? '★ ' : ''}${event.label}</strong><small>${markerTime(event)} s</small>`
      const description = `${label(event)} at ${markerTime(event)} seconds${focus ? ', flight review focus' : ''}`
      button.setAttribute('aria-label', 'Replay ' + description)
      button.title = description
      button.setAttribute('aria-pressed', String(focus))
      pin.classList.toggle('selected', focus)
      button.onclick = () => {
        index = startAt(event)
        selectEvent(event)
        speed = 1
        last = performance.now()
        pause.textContent = 'Pause'
      }
      track.append(pin)
      pins.push(pin)
      navigation.append(button)
    }
    game.append(navigation)
  }
  // On narrow phones the active debrief pin can sit beyond the visible
  // events. Keep it reachable without scrolling the underlying page.
  if (marker?.landing && navigation.children.length) {
    const focus = navigation.querySelector('[aria-pressed="true"]')
    if (focus) navigation.scrollLeft = Math.max(0,focus.offsetLeft - 8)
  }
  const jump = bar.querySelector('#cueJump'),
    pin = bar.querySelector('.timeline i')
  pin.hidden = jump.hidden = !marker || markers.length > 1
  let index = marker ? startAt(marker) : Math.max(0, (at < 0 ? end : at) - 300),
    last = performance.now(),
    speed = 1,
    view = gates || c.hudson || c.carrier || c.sortie?.drop || marker?.landing ? 0 : 2,
    raf
  const seek = bar.querySelector('input')
  seek.max = end
  if (frame != null) {
    index = Math.min(end, Math.max(0, frame))
    speed = 0
  }
  const pause = bar.querySelector('#hold')
  pause.textContent = speed ? 'Pause' : 'Play'
  if (marker && markers.length <= 1) {
    const percent = (100 * marker.index) / Math.max(1, end)
    pin.style.left = percent + '%'
    jump.textContent =
      '↪ ' + marker.label + ' · ' + seconds(tape[marker.index]) + ' s'
    jump.title = 'Watch the approach to ' + marker.label.toLowerCase()
    jump.onclick = () => {
      index = startAt(marker)
      speed = 1
      pause.textContent = 'Pause'
    }
  } else jump.onclick = null
  let rendered = -1,
    lastWidth = 0,
    lastHeight = 0,
    lastView = -1
  bar.querySelector('#angle').textContent = view ? 'Tower' : 'Chase'
  const tick = (t) => {
    if (!document.hidden)
      index = Math.min(
        end,
        index + Math.max(0, Math.min(100, t - last)) * 0.03 * speed,
      )
    last = t
    seek.value = index
    if (index === end) {
      speed = 0
      pause.textContent = 'Replay'
    }
    if (
      rendered === Math.floor(index) &&
      lastView === view &&
      lastWidth === innerWidth &&
      lastHeight === innerHeight
    ) {
      raf = requestAnimationFrame(tick)
      return
    }
    rendered = Math.floor(index)
    lastView = view
    lastWidth = innerWidth
    lastHeight = innerHeight
    const f = tape[rendered]
    draw(canvas, c, { ...f, done: false }, view, 0, 0, false, 0.89)
    const detail =
      c.takeoff && !c.abort
        ? (f.attitude ?? f.pitch ?? 0).toFixed(1) + '° pitch'
        : round(
            f.contact && !tape[rendered - 1]?.contact
              ? -f.contact.sink
              : f.vs * 196.85,
          ) + ' fpm'
    const leg = gates && markers.find((m) => m.index >= rendered)
    const next =
      leg &&
      focusGate &&
      focusGate.index >= rendered &&
      rendered >= (focusGate.startIndex ?? startAt(focusGate))
        ? focusGate
        : leg
    bar.querySelector('output').textContent = next
      ? `${seconds(f)} s · Approach to ${next.label} · ${round(f.v)} kt · ${Math.abs(round(f.roll))}° ${f.roll < -0.5 ? 'L' : f.roll > 0.5 ? 'R' : 'bank'}`
      : `${seconds(f)} s · ${round(f.v)} kt · ${round(f.h * 3.28)} ft · ${detail}`
    if (c.sortie?.id === 'flaps' && !f.ground && Number.isFinite(f.speedBug))
      bar.querySelector('output').textContent =
        `${seconds(f)} s · ${round(f.v)} kt · VAPP ${round(f.speedBug)} · FLP ${round(f.flaps * 100)}%`
    if (c.sortie?.id === 'reserve' && f.ground)
      bar.querySelector('output').textContent =
        `${seconds(f)} s · ${round(f.v)} kt · SPLR ${spoilerState(f, c)} · ${reserveStatus(f)}`
    if (focusGate?.landing && rendered >= focusGate.startIndex &&
        rendered <= focusGate.index + 75) {
      const correction = rendered < focusGate.index ? focusGate.label : focusGate.action
      const data = focusGate.label === 'Line up'
        ? round(Math.abs(f.x))+' m '+(f.x < 0 ? 'L' : 'R')
        : round(f.v)+' kt'
      bar.querySelector('output').textContent =
        seconds(f)+' s · '+(rendered < focusGate.index ? data+' · ' : '')+correction
    }
    if(c.carrier) {
      const pull = round((f.stickY || 0) * 100)
      const bank = round(f.roll || 0)
      const action = pull ? (pull > 0 ? 'Pull ' : 'Push ')+Math.abs(pull)+'%' : 'Neutral'
      const roll = bank ? Math.abs(bank)+'° '+(bank < 0 ? 'L' : 'R') : '0°'
      const exercise = exercises.find(e => rendered >= e.startIndex && rendered <= e.index + 75)
      const output = bar.querySelector('output')
      if (exercise) {
        const stick = exercise.key === 'bank' ? f.stickX : f.stickY
        const released = f[exercise.key+'ReleaseMs'] != null
        const hint = rendered < exercise.index ? 'Watch for release' :
          released ? 'Released +'+exercise.latency+' ms' : 'RELEASE STICK'
        output.textContent = seconds(f)+' s · '+exercise.label+' · '+hint+
          '\nCue '+markerTime(exercise)+' s · Stick '+round(100*Math.abs(stick||0))+'% · '+round(f.airspeed)+' kt'
      } else {
        output.textContent += '\nPitch '+(f.attitude??f.pitch??0).toFixed(1)+'° · '+action+' · Bank '+roll
      }
    }
    raf = requestAnimationFrame(tick)
  }
  seek.oninput = () => {
    index = +seek.value
    selectEvent(markers.find((event) => event.index === index))
    speed = 0
    pause.textContent = 'Play'
  }
  pause.onclick = () => {
    if (index === end) index = 0
    speed = speed ? 0 : 1
    pause.textContent = speed ? 'Pause' : 'Play'
  }
  bar.querySelector('#angle').onclick = (e) => {
    view = view === 2 ? 0 : 2
    e.target.textContent = view ? 'Tower' : 'Chase'
  }
  bar.querySelector('#closeReview').onclick = () => {
    cancelAnimationFrame(raf)
    jump.onclick = null
    navigation.remove()
    for (const pin of pins) pin.remove()
    game.hidden = true
    main.hidden = wasHidden
    game.classList.remove('review')
  }
  raf = requestAnimationFrame(tick)
}
