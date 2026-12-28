import ports from './ports.js'
import { missions, ship } from './missions.js'

// All lengths are in metres in the runway reference frame. Only the projected
// scene uses compressed axes. The readouts always interpolate the saved values.
const airfields = new Map([...ports,ship].map((p) => [p.id, p]))
const states = {
  success: ['#4ef0c6', 'Success', '✓'],
  crash: ['#ff624e', 'Crash', '×'],
  failure: ['#ff795f', 'Failed', '×'],
  aborted: ['#ffc970', 'Ended early', '–'],
  active: ['#8eb8ff', 'Active', '•'],
}
// Only short personal replays use flight identities. Public radar and
// large overlays keep the same outcome colours regardless of filtering.
const identities = [
  ['#50eed0', []],
  ['#ffbf61', [9, 6]],
  ['#c0a1ff', [2, 5]],
  ['#62c8ff', [12, 5, 2, 5]],
  ['#ff95be', [5, 6]],
  ['#d4ee89', [14, 6]],
]
export function comparisonKeys(tracks) {
  if (tracks.length < 2 || tracks.length > identities.length) return null
  return new Map(
    tracks.map((track, i) => {
      const [color, dash] = identities[i]
      return [track, { color, dash, number: i + 1 }]
    }),
  )
}
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
const fold = (n, knee, scale) =>
  Math.sign(n) *
  (Math.abs(n) <= knee
    ? Math.abs(n)
    : knee + Math.log1p((Math.abs(n) - knee) / scale) * scale)
function vector([t, x, z, h]) {
  return [fold(x, 160, 65) * 6, fold(z, 5000, 480), fold(h, 320, 75) * 5]
}
const createPlane = () =>
  new Path2D(
    'M0 -13 Q1.8 -12 1.8 -8 L2 -4 L12 2 L12 4 L1.7 1 L1 8 L4.3 10 L4.3 11.5 L0 10.6 L-4.3 11.5 L-4.3 10 L-1 8 L-1.7 1 L-12 4 L-12 2 L-2 -4 L-1.8 -8 Q-1.8 -12 0 -13Z',
  )
const svg = (d) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/></svg>`
const icon = {
  pause: svg('M8 5v14M16 5v14'),
  play: svg('M7 4l12 8-12 8z'),
  previous: svg('M15 5l-7 7 7 7'),
  next: svg('M9 5l7 7-7 7'),
  plus: svg('M5 12h14M12 5v14'),
  minus: svg('M5 12h14'),
  reset: svg('M4 7v5h5M4 12a8 8 0 1 1 2.5 6'),
}
const button = (id, label) =>
  `<button type="button" data-scope="${id}" title="${label}" aria-label="${label}">${icon[id]}</button>`
const stamp = (sec) => {
  const t = Math.floor(Math.max(0, sec))
  return (
    (t >= 3600 ? Math.floor(t / 3600) + ':' : '') +
    String(Math.floor(t / 60) % 60).padStart(2, '0') +
    ':' +
    String(t % 60).padStart(2, '0')
  )
}
function prepare(track, i) {
  const points = track.points?.filter(
    (p) => Array.isArray(p) && p.length === 4 && p.every(Number.isFinite),
  )
  if (!points?.length) return null
  const status = states[track.outcome] || states.active
  const code = track.dest || track.airport
  const site = airfields.get(code)
  const leg = track.dest ? track.airport + ' → ' + track.dest : track.airport
  const mode =
    track.mode === 'mission'
      ? missions[track.mission]?.name || 'Mission'
      : {
          practice: 'Practice',
          realistic: 'Realistic',
          takeoff: 'Takeoff',
          daily: 'Daily',
          route: 'Full flight',
        }[track.mode] || 'Flight'
  return {
    points,
    site,
    status,
    code,
    leg,
    mode,
    score: track.score,
    label: `${i + 1} · ${status[1]}${track.score == null ? '' : ' ' + track.score + ' pts'} · ${leg} · ${mode}`,
    world: points.map(vector),
    screen: new Float32Array(points.length * 2),
    xy: [0, 0], // marker centre
  }
}

export function mountScope(host, tracks, { keys, onFocus } = {}) {
  const plane = createPlane()
  const rows = tracks
    .map((track, i) => {
      const row = prepare(track, i)
      if (row) {
        row.key = keys?.get(track)
        row.hue = row.key?.color || row.status[0]
      }
      return row
    })
    .filter(Boolean)
  const count = rows.length
  const airfieldsShown = new Set(rows.map((r) => r.code))
  const single = airfieldsShown.size === 1 && rows[0]?.site
  const length = single ? single.len : 3000
  const root = document.createElement('section')
  root.className = 'arcScope'
  root.setAttribute('aria-label', 'Flight path replay')
  const legend = keys
    ? rows
        .map(
          ({ key, score, status }, i) =>
            `<button type="button" data-flight="${i}" aria-pressed="false" style="--ink:${key.color}">
     <b>${key.number}</b>
     <svg viewBox="0 0 32 6" aria-hidden="true"><path d="M1 3h30" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="${key.dash.join(' ') || 'none'}"/></svg>
     <span>${status[1]}${Number.isFinite(score) ? ' · ' + score + ' pts' : ''}</span></button>`,
        )
        .join('')
    : Object.values(states)
        .map(([color, name, glyph]) => {
          const n = rows.filter((t) => t.status[1] === name).length
          return n
            ? `<span><i style="color:${color}">${glyph}</i>${name} <b>${n}</b></span>`
            : ''
        })
        .join('')
  root.innerHTML = `
  <div class="scTop"><strong>3D <span>flight </span>paths</strong>
   <div role="group" aria-label="Camera view"><button type="button" data-view="orbit">Orbit</button><button type="button" data-view="top">Top</button><button type="button" data-view="side">Side</button></div>
  </div>
  <div class="scViewport">
   <canvas tabindex="0" aria-label="Runway-relative 3D flight paths. Drag or use arrow keys to rotate, plus and minus to zoom. Pick a flight from the list below."></canvas>
   <div class="scRead"><div></div><span></span></div>
   <div class="scZoom">${button('plus', 'Zoom in')}${button('minus', 'Zoom out')}${button('reset', 'Reset camera')}</div>
   <div class="scHint">Drag to rotate${count ? ' · Tap a path to focus' : ''}</div>
   ${count ? '' : '<div class="scEmpty">No recorded paths in this view</div>'}
  </div>
  ${
    count
      ? `<div class="scLegend${keys ? ' scCompare' : ''}">${legend}</div>
  <div class="scTransport">
   ${button('play', 'Play replay')}
   <input type="range" min="0" max="1000" value="0" step="1" aria-label="Flight progress">
   <output>0%</output>
   <button type="button" data-scope="speed" aria-label="Change replay speed">1×</button>
  </div>
  <div class="scPick">${button('previous', 'Previous flight')}<select aria-label="Focus on a flight"></select>${button('next', 'Next flight')}</div>
  <div class="scDetails" hidden><b></b><b></b><b></b><b></b></div>`
      : ''
  }
  <p class="scNote">Paths share a runway threshold. Height and lateral offset are magnified. Long routes are compressed. ${count ? 'Replay aligns flights by progress.' : ''}</p>`
  host.replaceChildren(root)
  const q = (s) => root.querySelector(s)
  const control = (k) => q('[data-scope="' + k + '"]')
  const cv = q('canvas')
  const ctx = cv.getContext('2d', { alpha: false })
  const layer = document.createElement('canvas')
  const bg = layer.getContext('2d', { alpha: false })
  const seek = q('.scTransport input'),
    pick = q('select'),
    details = q('.scDetails')
  const controller = new AbortController()
  function on(el, what, fn, opts = {}) {
    el.addEventListener(what, fn, { ...opts, signal: controller.signal })
  }
  let selected = null,
    view = 'orbit',
    yaw = 0,
    elevation = 0,
    zoom = 1
  let width = 0,
    height = 0,
    ratio = 1,
    dirty = true,
    last = 0,
    frame = 0,
    visible = true,
    dead = false
  let progress = 0.08,
    playing =
      !!count && !matchMedia('(prefers-reduced-motion: reduce)').matches,
    speed = 1
  const half = Math.PI / 2
  if (pick) {
    const opts = document.createDocumentFragment()
    opts.append(new Option('All paths · ' + count, -1))
    rows.forEach((t, i) => opts.append(new Option(t.label, i)))
    pick.append(opts)
  }
  let project
  function label() {
    q('.scRead div').textContent = selected
      ? (keys ? 'Flight ' + selected.key.number + ' · ' : '') + selected.leg
      : single
        ? single.id + ' · RWY ' + single.rwy
        : count
          ? 'Runway overlay'
          : 'Runway view'
    q('.scRead span').textContent = selected
      ? selected.status[1] +
        (Number.isFinite(selected.score) ? ' · ' + selected.score + ' pts' : '')
      : count
        ? (single ? single.city : airfieldsShown.size + ' airports') +
          ' · ' +
          count +
          (count === 1 ? ' path' : ' paths')
        : ''
    q('.scRead span').style.color = selected ? selected.status[0] : ''
    q('.scRead div').style.color = selected && keys ? selected.hue : ''
  }
  function setView(v) {
    view = v
    const slim = width < 480
    yaw = v === 'orbit' ? (slim ? 0.76 : 1.07) : half
    elevation = v === 'top' ? half : v === 'side' ? 0 : slim ? 0.59 : 0.56
    zoom = 1
    root
      .querySelectorAll('[data-view]')
      .forEach((b) =>
        b.setAttribute('aria-pressed', String(b.dataset.view === view)),
      )
    invalidate()
  }
  function focus(i) {
    selected = rows[i] || null
    pick.value = String(selected ? i : -1)
    details.hidden = !selected
    if (keys) {
      for (const btn of root.querySelectorAll('[data-flight]'))
        btn.setAttribute('aria-pressed', String(+btn.dataset.flight === i))
      onFocus?.(selected?.key)
    }
    label()
    invalidate()
  }
  function makeProjection() {
    const ca = Math.cos(yaw),
      sa = Math.sin(yaw),
      sp = Math.sin(elevation),
      cp = Math.cos(elevation)
    let minU = Infinity,
      maxU = -Infinity,
      minV = Infinity,
      maxV = -Infinity
    const raw = ([x, z, h = 0]) => {
      const d = -x * sa + z * ca
      const s =
        view === 'orbit'
          ? 1 / (1 - clamp((d * cp + h * sp) / 26000, -0.72, 0.72))
          : 1
      return [(x * ca + z * sa) * s, (d * sp - h * cp) * s]
    }
    function bound(p) {
      const [u, v] = raw(p)
      minU = Math.min(minU, u)
      maxU = Math.max(maxU, u)
      minV = Math.min(minV, v)
      maxV = Math.max(maxV, v)
    }
    for (const x of [-330, 330]) {
      for (const z of [0, length]) bound([x, z])
    }
    if (!count) bound([0, -2000])
    for (const row of rows) for (const p of row.world) bound(p)
    const margin = width < 480 ? 12 : 20
    const top = width < 480 ? 57 : 65,
      base = 40
    const w = width - margin * 2 - 48,
      h = height - top - base
    const scale =
      zoom *
      Math.min(w / Math.max(1150, maxU - minU), h / Math.max(1050, maxV - minV))
    const dx = margin + w / 2 - (scale * (minU + maxU)) / 2,
      dy = top + h / 2 - (scale * (minV + maxV)) / 2
    project = (p) => {
      const [u, v] = raw(p)
      return [dx + u * scale, dy + v * scale]
    }
    for (const row of rows) {
      const path = new Path2D()
      for (let j = 0; j < row.world.length; j++) {
        const [x, y] = project(row.world[j])
        row.screen[j * 2] = x
        row.screen[j * 2 + 1] = y
        if (!j) path.moveTo(x, y)
        else path.lineTo(x, y)
      }
      row.path = path
    }
  }

  // The grid, runway and sampled paths change only when the view changes. Rasterise
  // them once, even for very large overlays, and update just the aircraft each tick.
  function redraw() {
    makeProjection()
    const glow = bg.createRadialGradient(
      width * 0.48,
      height * 0.48,
      2,
      width * 0.48,
      height * 0.48,
      width * 0.78,
    )
    glow.addColorStop(0, '#0d3349')
    glow.addColorStop(0.54, '#082035')
    glow.addColorStop(1, '#040e1b')
    bg.fillStyle = glow
    bg.fillRect(0, 0, width, height)
    bg.lineJoin = 'round'
    bg.lineCap = 'round'
    function line(pts, color, weight = 1) {
      bg.beginPath()
      pts.forEach((p, i) => bg[i ? 'lineTo' : 'moveTo'](...project(p)))
      bg.lineWidth = weight
      bg.strokeStyle = color
      bg.stroke()
    }
    function rect(l, a, r, b, h, color) {
      bg.fillStyle = color
      bg.beginPath()
      bg.moveTo(...project([l, a, h]))
      bg.lineTo(...project([r, a, h]))
      bg.lineTo(...project([r, b, h]))
      bg.lineTo(...project([l, b, h]))
      bg.closePath()
      bg.fill()
    }
    function ring(r, color, weight = 1) {
      const pts = []
      for (let i = 0; i <= 128; i++) {
        const a = (i * Math.PI) / 64
        pts.push([r * Math.cos(a), r * Math.sin(a)])
      }
      line(pts, color, weight)
    }
    const horizon = view === 'side'
    if (horizon) {
      for (let y = -5000; y <= 10000; y += 500)
        line(
          [
            [0, -12000, y],
            [0, 12000, y],
          ],
          y ? '#1e465d' : '#64a8c1',
          y ? 0.68 : 1.1,
        )
      for (let z = -11000; z <= 11000; z += 500)
        line(
          [
            [0, z, -6000],
            [0, z, 11000],
          ],
          '#1e465d',
          0.7,
        )
      line(
        [
          [0, 0, 0],
          [0, 0, 7000],
        ],
        '#54869c',
        1,
      )
    } else {
      for (let d = -16000; d <= 16000; d += 500) {
        const ink = d % 2000 === 0 ? '#29556a' : '#16415a'
        line(
          [
            [d, -16000],
            [d, 16000],
          ],
          ink,
          0.64,
        )
        line(
          [
            [-16000, d],
            [16000, d],
          ],
          ink,
          0.64,
        )
      }
      ;[1000, 2000, 3000, 4000, 5000, 7000].forEach((r) =>
        ring(r, '#3986a85e', 0.9),
      )
      ring(900, '#61d9ff55')
      for (let i = 0; i < 72; i++) {
        const a = (i * Math.PI) / 36,
          x = Math.sin(a),
          z = Math.cos(a),
          r = i % 6 ? 957 : 900
        line(
          [
            [x * r, z * r],
            [x * 1000, z * 1000],
          ],
          '#70ceee70',
          i % 6 ? 0.7 : 1.4,
        )
      }
      // Soft falloff at the edges of the plot.
      const mask = bg.createRadialGradient(
        width / 2,
        height / 2,
        0,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.62,
      )
      mask.addColorStop(0, '#05152400')
      mask.addColorStop(0.6, '#03132344')
      mask.addColorStop(1, '#000a18fa')
      bg.fillStyle = mask
      bg.fillRect(0, 0, width, height)
    }
    bg.setLineDash([5, 7])
    line(
      [
        [0, -10500, 0],
        [0, 0, 0],
      ],
      '#a4cde69a',
      1.1,
    )
    bg.setLineDash([])
    if (!horizon) {
      // 50 m runway and 6x lateral exaggeration.
      rect(-223, -50, 223, length + 50, 0, '#366985')
      rect(-209, -30, 209, length + 30, 0, '#103858')
      rect(-150, 0, 150, length, 0, '#062139')
      for (const side of [-1, 1]) {
        line(
          [
            [side * 150, 0],
            [side * 150, length],
          ],
          '#8bebff',
          1.2,
        )
        for (let z = 0; z < length; z += 140) {
          const [x, y] = project([side * 202, z])
          bg.fillStyle = '#d7fbff'
          bg.fillRect(x - 1, y - 1, 1.8, 1.8)
        }
        for (let i = 1; i < 5; i++) {
          const x = side * (i * 30)
          rect(x - 8, 52, x + 8, 200, 0, '#d6f7ff')
          rect(x - 8, length - 200, x + 8, length - 52, 0, '#d6f7ff')
        }
        rect(side * 63, 280, side * 115, 430, 0, '#bdeaff')
      }
      for (let z = 300; z < length - 155; z += 245)
        rect(-11, z, 11, z + 113, 0, '#c3f8ff')
      for (let i = 1; i <= 8; i++) {
        const d = i === 5 ? 145 : 55
        line(
          [
            [-d, -i * 108],
            [d, -i * 108],
          ],
          '#b8eefe',
          1.1,
        )
      }
      line(
        [
          [-160, length],
          [160, length],
        ],
        '#c3eeff',
        1.6,
      )
      line(
        [
          [-210, 0],
          [210, 0],
        ],
        '#6effdb',
        1.8,
      )
    } else {
      line(
        [
          [0, 0],
          [0, length],
        ],
        '#8cefff',
        3,
      )
      line(
        [
          [0, 0],
          [0, 135],
        ],
        '#68f0c6',
        4,
      )
    }
    const [tx, ty] = project([0, 0])
    if (ty < height - 44 && tx >= 34 && tx < width - 62) {
      const right = tx < width * 0.42
      const sign = right ? 1 : -1
      bg.beginPath()
      bg.moveTo(tx, ty)
      bg.lineTo(tx + sign * 18, ty + 14)
      bg.lineTo(tx + sign * 30, ty + 14)
      bg.strokeStyle = '#79e4ffb8'
      bg.lineWidth = 1
      bg.stroke()
      bg.textAlign = right ? 'left' : 'right'
      bg.fillStyle = '#c4ebfb'
      bg.font = 'bold 11px Barlow, sans-serif'
      bg.fillText('THR', tx + sign * 33, ty + 18)
    }
    // Distance ticks along the extended runway centreline give the eye a scale.
    if (width > 475 && count && rows.some((t) => t.points[0][2] < -2100)) {
      for (const km of [1, 3]) {
        const [x, y] = project([0, -km * 1000])
        if (x < 32 || x > width - 80 || y > height - 66 || y < 65) continue
        bg.beginPath()
        bg.moveTo(x, y)
        bg.lineTo(x - 10, y + 17)
        bg.strokeStyle = '#80adca9c'
        bg.lineWidth = 1
        bg.stroke()
        bg.textAlign = 'right'
        bg.fillStyle = '#92bdd3'
        bg.font = 'bold 11px Barlow,sans-serif'
        bg.fillText(km + ' km', x - 11, y + 25)
      }
    }

    const main = selected || (count === 1 ? rows[0] : null)
    if (main && view !== 'top') {
      const shade = new Path2D(main.path)
      for (let i = main.world.length - 1; i >= 0; i--) {
        const [x, z] = main.world[i]
        shade.lineTo(...project([x, z]))
      }
      shade.closePath()
      const g = bg.createLinearGradient(0, 55, 0, height - 26)
      g.addColorStop(0, main.hue + '49')
      g.addColorStop(1, main.hue + '00')
      bg.fillStyle = g
      bg.fill(shade)
      for (
        let i = 0;
        i < main.world.length;
        i += Math.max(1, Math.floor(main.world.length / 9))
      ) {
        const [x, z, h] = main.world[i]
        if (h > 50)
          line(
            [
              [x, z, h],
              [x, z],
            ],
            main.hue + '36',
            1,
          )
      }
    }
    const alpha = clamp(2.8 / Math.sqrt(count), 0.1, 0.72)
    function trail(row, focus) {
      const hue = row.hue
      bg.strokeStyle = hue
      if (focus || (!main && count < 140)) {
        bg.globalAlpha = focus ? 0.17 : alpha * 0.17
        bg.lineWidth = focus ? 10 : 6
        bg.stroke(row.path)
      }
      if (keys) bg.setLineDash(row.key.dash)
      bg.globalAlpha = focus ? 1 : main ? alpha * 0.49 : keys ? 0.98 : alpha
      bg.lineWidth = focus ? 2.9 : keys ? 2.4 : count > 75 ? 1.05 : 1.8
      bg.stroke(row.path)
      if (focus) {
        bg.globalAlpha = 0.72
        bg.strokeStyle = '#f6fffa'
        bg.lineWidth = 0.78
        bg.stroke(row.path)
      }
      if (keys) bg.setLineDash([])
    }
    for (const t of rows) if (t !== main) trail(t, false)
    if (main) trail(main, true)
    bg.globalAlpha = 1
    // Draw small, persistent outcome glyphs at recorded endpoints.
    const ends = new Set()
    function finish(t, focus) {
      const color = t.hue,
        symbol = t.status[2]
      const x = t.screen[t.screen.length - 2],
        y = t.screen[t.screen.length - 1]
      const cell = (round(x / 9) << 16) + round(y / 9)
      if (!focus && ends.has(cell)) return
      ends.add(cell)
      const r = focus ? 8 : count > 45 ? 2.2 : 4.3
      bg.globalAlpha = focus ? 1 : main ? 0.44 : 0.95
      bg.fillStyle = '#061a28'
      bg.strokeStyle = color
      bg.lineWidth = 1.7
      bg.beginPath()
      bg.arc(x, y, r, 0, Math.PI * 2)
      bg.fill()
      bg.stroke()
      if (focus) {
        bg.textAlign = 'center'
        bg.font = 'bold 12px system-ui'
        bg.fillStyle = color
        bg.fillText(symbol, x, y + 4)
      }
    }
    for (const t of rows) if (t !== main) finish(t, false)
    if (main) finish(main, true)
    if (keys) drawKeys(main)
    bg.globalAlpha = 1
    dirty = false
  }

  // Label the airborne end of each approach or departure. The callouts
  // fan out when two flights end on the same point in a projection.
  function drawKeys(main) {
    const placed = []
    for (const row of rows) {
      const p = row.screen
      const index = row.points[0][3] >= row.points.at(-1)[3] ? 0 : p.length - 2
      const x = p[index],
        y = p[index + 1]
      row.tag = null
      if (x < 0 || x > width - 48 || y < 0 || y > height) continue
      const side = x < width / 2 ? 1 : -1
      for (const [dx, dy] of [
        [0, -29],
        [29, -22],
        [-29, -22],
        [33, 8],
        [-33, 8],
        [0, 31],
        [31, 35],
        [-31, 35],
      ]) {
        const a = clamp(x + dx * side, 16, width - 65)
        const b = clamp(y + dy, a < 158 ? 60 : 17, height - 41)
        if (
          Math.hypot(a - x, b - y) < 21 ||
          placed.some(([u, v]) => Math.hypot(a - u, b - v) < 28)
        )
          continue
        row.tag = [a, b]
        placed.push(row.tag)
        bg.globalAlpha = main && main !== row ? 0.64 : 1
        bg.strokeStyle = row.hue
        bg.lineWidth = 1.3
        bg.beginPath()
        bg.moveTo(x, y)
        bg.lineTo(a, b)
        bg.stroke()
        bg.beginPath()
        bg.arc(a, b, 11, 0, 2 * Math.PI)
        bg.fillStyle = row.hue
        bg.fill()
        bg.fillStyle = '#041827'
        bg.textAlign = 'center'
        bg.font = 'bold 13px system-ui'
        bg.fillText(row.key.number, a, b + 4.5)
        break
      }
    }
  }
  function pointAt(t) {
    const ps = t.points,
      n = ps.length - 1
    const time = ps[0][0] + (ps[n][0] - ps[0][0]) * progress
    let i = 0,
      end = n
    while (i + 1 < end) {
      const k = (i + end) >> 1
      if (ps[k][0] <= time) i = k
      else end = k
    }
    const a = ps[i],
      b = ps[end]
    const q =
      progress === 1 ? 1 : clamp((time - a[0]) / (b[0] - a[0] || 1), 0, 1)
    const j = i * 2,
      k = end * 2,
      p = t.screen
    t.xy[0] = p[j] + (p[k] - p[j]) * q
    t.xy[1] = p[j + 1] + (p[k + 1] - p[j + 1]) * q
    t.angle = Math.atan2(p[k + 1] - p[j + 1], p[k] - p[j]) + half
    if (t === selected || count === 1) {
      t.time = time
      t.lateral = a[1] + (b[1] - a[1]) * q
      t.range = a[2] + (b[2] - a[2]) * q
      t.alt = a[3] + (b[3] - a[3]) * q
      const u = t.world[i],
        v = t.world[end]
      t.base = project([u[0] + (v[0] - u[0]) * q, u[1] + (v[1] - u[1]) * q])
    }
  }
  const round = Math.round
  function draw() {
    if (dirty) redraw()
    ctx.drawImage(layer, 0, 0, width, height)
    const main = selected || (count === 1 ? rows[0] : null)
    const seen = new Set()
    function aircraft(t, focus) {
      const [x, y] = t.xy
      if (x < -20 || y < -20 || x > width + 20 || y > height + 20) return
      if (count > 12 && !focus) {
        const cell = (round(x / 10) << 16) + round(y / 10)
        if (seen.has(cell)) return
        seen.add(cell)
      }
      const hue = t.hue
      if (focus && view !== 'top') {
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(...t.base)
        ctx.strokeStyle = hue + 'aa'
        ctx.lineWidth = 1.15
        ctx.stroke()
        ctx.fillStyle = hue + '44'
        ctx.beginPath()
        ctx.ellipse(...t.base, 6, 2.8, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      const r = focus
        ? 1.12
        : count > 65
          ? 0.48
          : count > 12 || width < 440
            ? 0.65
            : 0.86
      ctx.save()
      ctx.translate(x, y)
      ctx.globalAlpha = focus ? 1 : main ? 0.48 : 0.96
      ctx.scale(r, r)
      if (focus || count <= 12) {
        ctx.beginPath()
        ctx.arc(0, 0, 16, 0, Math.PI * 2)
        ctx.fillStyle = hue + '25'
        ctx.fill()
        ctx.lineWidth = 1
        ctx.strokeStyle = hue + '6c'
        ctx.stroke()
      }
      ctx.rotate(t.angle)
      ctx.lineWidth = 3
      ctx.lineJoin = 'round'
      ctx.strokeStyle = '#031322'
      ctx.stroke(plane)
      ctx.fillStyle = focus ? '#f2fffc' : hue
      ctx.fill(plane)
      if (focus) {
        ctx.strokeStyle = hue
        ctx.lineWidth = 0.9
        ctx.stroke(plane)
      }
      ctx.restore()
    }
    for (const t of rows) {
      pointAt(t)
      if (t !== main) aircraft(t, false)
    }
    if (main) aircraft(main, true)
    if (!count) return
    const v = String(round(progress * 1000))
    if (seek.value !== v) seek.value = v
    const value = round(progress * 100) + '%'
    if (output.textContent !== value) {
      output.textContent = value
      seek.setAttribute('aria-valuetext', value)
    }
    if (selected) {
      const values = [
        stamp(selected.time),
        round(selected.alt / 0.3048) + ' ft',
        (selected.range / 1000).toFixed(2) + ' km',
        round(Math.abs(selected.lateral)) +
          ' m' +
          (Math.abs(selected.lateral) > 0.5
            ? selected.lateral < 0
              ? ' L'
              : ' R'
            : ''),
      ]
      values.forEach((val, i) => {
        if (details.children[i].textContent !== val)
          details.children[i].textContent = val
      })
    }
  }
  const output = q('.scTransport output')

  function requestFrame() {
    if (!dead && !frame && visible && !document.hidden && width)
      frame = requestAnimationFrame(tick)
  }
  function invalidate() {
    dirty = true
    requestFrame()
  }
  function tick(now) {
    frame = 0
    if (dead || !visible || document.hidden) return
    if (!root.isConnected) return teardown()
    const dt = last ? now - last : 0
    if (playing && last && dt < (count > 240 ? 50 : 31) && !dirty)
      return requestFrame()
    if (playing) {
      progress += (Math.min(120, dt) * speed) / 17000
      if (progress > 1) progress = 0
    }
    draw()
    last = now
    if (playing) requestFrame()
  }
  function size() {
    const w = Math.floor(cv.clientWidth),
      h = Math.floor(cv.clientHeight)
    if (!w || !h || (w === width && h === height)) return
    const flip = !width || width < 480 !== w < 480
    width = w
    height = h
    ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1100000 / (w * h)))
    for (const c of [cv, layer]) {
      c.width = round(w * ratio)
      c.height = round(h * ratio)
    }
    for (const g of [ctx, bg])
      g.setTransform(cv.width / w, 0, 0, cv.height / h, 0, 0)
    if (flip && view === 'orbit') setView(view)
    invalidate()
  }
  function setPlay(b) {
    playing = b
    last = 0
    if (b && progress === 1) progress = 0
    const p = control('play')
    p.innerHTML = b ? icon.pause : icon.play
    p.title = b ? 'Pause replay' : 'Play replay'
    p.setAttribute('aria-label', p.title)
    requestFrame()
  }
  function hit(x, y) {
    if (keys) {
      const tag = rows.findIndex(
        (t) => t.tag && Math.hypot(x - t.tag[0], y - t.tag[1]) < 14,
      )
      if (tag >= 0) return focus(rows[tag] === selected ? -1 : tag)
    }
    let best = 23 * 23,
      found = -1
    rows.forEach((t, i) => {
      let prior = (x - t.xy[0]) ** 2 + (y - t.xy[1]) ** 2
      if (prior <= best) {
        found = i
        best = prior
      }
    })
    if (found !== -1) return focus(found)
    best = 14 * 14
    rows.forEach((t, i) => {
      const p = t.screen
      for (let j = 2; j < p.length; j += 2) {
        const x0 = p[j - 2],
          y0 = p[j - 1],
          dx = p[j] - x0,
          dy = p[j + 1] - y0
        const u = clamp(
          ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1),
          0,
          1,
        )
        const ds = (x - x0 - u * dx) ** 2 + (y - y0 - u * dy) ** 2
        if (ds < best) {
          found = i
          best = ds
        }
      }
    })
    focus(found)
  }
  function rotate(x, y) {
    if (view !== 'orbit') {
      view = 'orbit'
      root
        .querySelectorAll('[data-view]')
        .forEach((b) =>
          b.setAttribute('aria-pressed', String(b.dataset.view === view)),
        )
    }
    yaw += x
    elevation = clamp(elevation + y, 0.06, half - 0.02)
    invalidate()
  }
  function magnify(k) {
    zoom = clamp(zoom * k, 0.6, 4)
    invalidate()
  }
  on(control('plus'), 'click', () => magnify(1.24))
  on(control('minus'), 'click', () => magnify(1 / 1.24))
  on(control('reset'), 'click', () => setView('orbit'))
  root
    .querySelectorAll('[data-view]')
    .forEach((b) => on(b, 'click', () => setView(b.dataset.view)))
  on(
    cv,
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey || document.activeElement === cv) {
        e.preventDefault()
        magnify(Math.exp(clamp(-e.deltaY * 0.002, -0.25, 0.25)))
      }
    },
    { passive: false },
  )
  on(cv, 'keydown', (e) => {
    const keys = {
      ArrowLeft: () => rotate(-0.14, 0),
      ArrowRight: () => rotate(0.14, 0),
      ArrowUp: () => rotate(0, 0.1),
      ArrowDown: () => rotate(0, -0.1),
      '+': () => magnify(1.15),
      '=': () => magnify(1.15),
      '-': () => magnify(1 / 1.15),
      Home: () => setView('orbit'),
      Escape: () => count && focus(-1),
      ' ': () => count && setPlay(!playing),
    }
    if (Object.hasOwn(keys, e.key)) {
      e.preventDefault()
      keys[e.key]()
    }
  })
  const pointers = new Map()
  let moved = false
  on(cv, 'pointerdown', (e) => {
    if (e.button !== 0) return
    cv.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY, e.clientX, e.clientY])
    moved = pointers.size > 1
    cv.classList.add('dragging')
  })
  on(cv, 'pointermove', (e) => {
    const p = pointers.get(e.pointerId)
    if (!p) return
    const [x, y, x0, y0] = p
    if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 4) return
    moved = true
    if (pointers.size > 1) {
      const other = [...pointers.values()].find((a) => a !== p)
      const old = Math.hypot(x - other[0], y - other[1])
      if (old > 8)
        magnify(Math.hypot(e.clientX - other[0], e.clientY - other[1]) / old)
    } else
      rotate(((e.clientX - x) * 3.5) / width, ((y - e.clientY) * 2) / height)
    p[0] = e.clientX
    p[1] = e.clientY
  })
  function release(e) {
    if (!pointers.delete(e.pointerId)) return
    if (!pointers.size) cv.classList.remove('dragging')
    if (count && !moved && e.type === 'pointerup') {
      const { left, top } = cv.getBoundingClientRect()
      hit(e.clientX - left, e.clientY - top)
    }
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    on(cv, type, release)
  if (count) {
    root.querySelectorAll('[data-flight]').forEach((btn) => {
      const i = +btn.dataset.flight
      btn.setAttribute('aria-label', 'Focus flight ' + rows[i].label)
      on(btn, 'click', () => focus(rows[i] === selected ? -1 : i))
    })
    on(pick, 'change', () => focus(+pick.value))
    on(control('previous'), 'click', () =>
      focus(+pick.value <= 0 ? count - 1 : +pick.value - 1),
    )
    on(control('next'), 'click', () => focus((+pick.value + 1) % count))
    on(seek, 'input', () => {
      progress = Number(seek.value) / 1000
      setPlay(false)
    })
    on(control('play'), 'click', () => setPlay(!playing))
    on(control('speed'), 'click', () => {
      speed = speed === 1 ? 2 : speed === 2 ? 0.5 : 1
      control('speed').textContent = speed + '×'
    })
    setPlay(playing)
  }
  label()
  const ro = new ResizeObserver(size)
  ro.observe(cv)
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    last = 0
    requestFrame()
  })
  io.observe(root)
  on(document, 'visibilitychange', () => {
    last = 0
    requestFrame()
  })
  size()
  setView('orbit')
  function teardown() {
    if (dead) return
    dead = true
    cancelAnimationFrame(frame)
    ro.disconnect()
    io.disconnect()
    controller.abort()
    cv.width = cv.height = layer.width = layer.height = 1
    root.remove()
  }
  return teardown
}
