import {airportLight37} from './daylight37.js'
import { waterLayout } from './traction33.js'
import { airframe } from './fleet.js'
import { clamp, papi, random } from './flight.js'
// Frame the actual ground track in a crosswind. A camera spring tied to
// runway heading compressed every turn near final and accelerated as the
// pilot flew away. This signed drift is independent of the runway axis.
export function chaseBearing(f, c) {
  const heading = (f.heading || 0) * Math.PI / 180
  if (f.impact || f.vx == null || f.vz == null) return heading
  const { vx, vz } = f
  const lateral = vx * Math.cos(heading) - vz * Math.sin(heading)
  const drift = lateral / Math.max(25, Math.hypot(vx, vz))
  return heading + (c.route ? 0.28 : 0.68) * clamp(drift, -0.3, 0.3)
}
export function draw(
  canvas,
  c,
  f,
  view = 0,
  orbit = 0,
  lift = 0,
  hero = false,
  quality = 1,
) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  const d =
    Math.min(devicePixelRatio, 1.6, Math.sqrt(1700000 / (w * h))) * quality
  if (
    canvas.width !== Math.round(w * d) ||
    canvas.height !== Math.round(h * d)
  ) {
    canvas.width = Math.round(w * d)
    canvas.height = Math.round(h * d)
  }
  const g = canvas.getContext('2d', { alpha: false })
  g.setTransform(d, 0, 0, d, 0, 0)
  const { a, time, vis } = c,
    night = time === 'Night',
    dusk = time === 'Dusk',
    sea = ['coast', 'island'].includes(a.type),
    mount = a.type === 'mountains',
    desert = a.type === 'desert'
  const rand = random(c.seed + a.len),
    pi = Math.PI,
    sin = Math.sin,
    cos = Math.cos
  function poly(color, pts) {
    g.fillStyle = color
    g.beginPath()
    for (const [x, y] of pts) g.lineTo(x, y)
    g.closePath()
    g.fill()
  }
  function box(col, x, y, b, l) {
    g.fillStyle = col
    g.fillRect(x, y, b, l)
  }
  function dot(col, x, y, r, b = r) {
    g.beginPath()
    g.ellipse(x, y, r, b, 0, 0, 2 * pi)
    g.fillStyle = col
    g.fill()
  }
  function fade(y, z, ...colors) {
    const gr = g.createLinearGradient(0, y, 0, z)
    colors.forEach((v, i) => gr.addColorStop(i / (colors.length - 1), v))
    return gr
  }
  const tower = view === 2,
    pit = view === 1,
    towerRange = Math.hypot(f.x-130,f.z-600),
    trackDistance = towerRange > 4800 ? 4800 + 1300*Math.tanh((towerRange-4800)/1300) : towerRange,
    F = tower
      ? Math.max(24,trackDistance) * Math.min(w, h) * 0.011
      : Math.max(w * 0.83, Math.min(h * 1.2, w * 1.55))
  const distance = hero
    ? (F * 36) / Math.min(w * 0.52, h * 1.25)
    : pit
      ? 7
      : tower
        ? Math.max(24,trackDistance)
        : (F * 36) / Math.min(w * 0.53, h * 0.68)
  // Follow full circles without snapping across the ±180° heading wrap.
  const attitudeYaw = ((f.heading || 0) * pi) / 180
  const yaw = hero
    ? -0.34
    : tower
      ? Math.atan2(f.x-130, f.z - 600) + orbit
      : pit ? attitudeYaw + orbit : chaseBearing(f, c) - orbit
  const Y = pit
    ? f.h + 5
    : tower
      ? 44 + (f.h+160)*clamp((towerRange-4800)/4200)
      : Math.max(4+(c.geo?.altitude(f.x,f.z) ?? 0), f.h + distance * (hero ? 0.19 : 0.184 + lift))
  const X = f.x - sin(yaw) * distance,
    Z = f.z - cos(yaw) * distance
  const H = hero
    ? h * 0.31
    : tower
      ? h * 0.49 - ((Y - f.h) * F) / distance
      : pit
        ? h * 0.44 +
          ((f.attitude ?? f.pitch + 2.4) - 2.4) * 0.009 * h -
          lift * h
        : h * 0.39
  const margin = pit ? Math.hypot(w, h) / 2 : 0
  if (pit) {
    // Roll only the outside world. Expand the sky and ground fills to cover
    // the corners, including in tall portrait viewports.
    g.translate(w / 2, h / 2)
    g.rotate(-f.roll / 57.296)
    g.translate(-w / 2, -h / 2)
  }
  function local(x, y, z) {
    return [
      (x - X) * cos(yaw) - (z - Z) * sin(yaw),
      Y - y,
      (x - X) * sin(yaw) + (z - Z) * cos(yaw),
    ]
  }
  function project([x, y, z]) {
    return [w / 2 + (x * F) / z, H + (y * F) / z]
  }
  function surface(col, points) {
    let list = [],
      p = local(...points.at(-1))
    for (const point of points) {
      const q = local(...point)
      if (p[2] > 1 !== q[2] > 1) {
        const k = (1 - p[2]) / (q[2] - p[2])
        list.push(
          project([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, 1]),
        )
      }
      if (q[2] > 1) list.push(project(q))
      p = q
    }
    if (list.length > 2) poly(col, list)
  }
  function rect(col, x, z, b, l) {
    surface(col, [
      [x, 0, z],
      [x + b, 0, z],
      [x + b, 0, z + l],
      [x, 0, z + l],
    ])
  }
  const haze = night ? '#586183' : dusk ? '#ffb17a' : '#ffebc5'
  box(
    fade(
      Math.min(0, H - h * 0.4),
      Math.max(H, 1),
      ...(night
        ? ['#070f2c', '#22375e', haze]
        : dusk
          ? ['#3e5485', '#d88083', haze]
          : ['#3385bc', '#88cedf', haze]),
    ),
    -margin,
    -margin,
    w + margin * 2,
    h + margin * 2,
  )
  // Keep the celestial and sea references moving through a full turn,
  // even when the runway has gone out of view over open water.
  const [sunX, sunY, sunZ] = airportLight37(c).direction
  const azimuth = Math.atan2(sunX,-sunZ) - yaw
  const sun = w * (0.5 + Math.atan2(sin(azimuth), cos(azimuth)) * 0.53),
    sy = H - h * Math.asin(sunY)*.75
  const glow = g.createRadialGradient(sun, sy, 0, sun, sy, h * 0.38)
  glow.addColorStop(0, night ? '#ffffff55' : '#fff6b9e0')
  glow.addColorStop(1, '#fff5ab00')
  box(glow, 0, 0, w, h)
  dot('#fff9df', sun, sy, h * (night ? 0.025 : 0.048))
  const skyX = () => {
    const u = rand() - (yaw * 3) / (2 * pi)
    return (u - Math.floor(u)) * w
  }
  for (let i = 0; i < 48; i++) {
    const x = skyX(),
      y = H - rand() * h * 0.44
    if (night) dot('#fff9', x, y, rand() * 1.25)
    else {
      const b = rand() * w * 0.13
      poly('#fff8ee42', [
        [x - b, y],
        [x - b * 0.33, y - h * 0.008],
        [x, y - h * 0.019],
        [x + b * 0.2, y - h * 0.011],
        [x + b, y],
      ])
    }
  }
  for (let j = 0; j < 3; j++) {
    const ridge = [[0, H + 2]]
    for (let i = 0; i <= 90; i++)
      ridge.push([
        (w * i) / 90,
        H -
          (0.42 + sin(i * 0.18 + j * 2) * 0.25 + rand() * 0.26) *
            h *
            (mount ? 0.24 : desert ? 0.065 : 0.096) *
            (1 - j * 0.25),
      ])
    ridge.push([w, H + 2])
    poly(
      (night
        ? ['#394568', '#2b3958', '#192c45']
        : dusk
          ? ['#cb8981', '#95697a', '#5b576e']
          : ['#aac3bf', '#88acb0', '#608c98'])[j],
      ridge,
    )
  }
  const land = night
    ? '#142639'
    : desert
      ? '#c4986b'
      : dusk
        ? '#73565e'
        : '#658572'
  box(
    fade(
      H,
      H + h * 0.56,
      sea ? (night ? '#29405f' : '#64b1b9') : land,
      sea
        ? night
          ? '#081b35'
          : '#14678a'
        : night
          ? '#091625'
          : desert
            ? '#b28358'
            : '#294f4c',
    ),
    -margin,
    H,
    w + margin * 2,
    Math.max(h * 3, h - H) + margin,
  )
  for (let i = 0; i < 175; i++) {
    const x = skyX(),
      y = H + rand() ** 2 * h * 0.8
    box(
      sea ? '#ffeeb34a' : night ? '#ffc17599' : '#eed5ac27',
      x,
      y,
      rand() * w * 0.046,
      rand() * 2 + 0.4,
    )
  }
  if (sea)
    rect(
      desert ? '#ddac78' : land,
      -(a.type === 'island' ? 220 : 1400),
      -70,
      a.type === 'island' ? 440 : 2800,
      a.len + 240,
    )
  // A bounded patch of the same terrain follows the plane on low-end
  // devices. Draw the far cells first so nearby slopes occlude the horizon.
  if (Math.max(Math.abs(f.x),Math.abs(f.z)) > 5100 && c.sector!==1) {
    const step=384, ox=Math.round(X/step), oz=Math.round(Z/step)
    const rows=[]
    for(let j=oz-7;j<=oz+7;j++)for(let i=ox-7;i<=ox+7;i++){
      const x=i*step,z=j*step
      if (Math.max(Math.abs(x),Math.abs(z)) < 5300) continue
      const p=local(x+step/2,0,z+step/2)
      if(p[2]<-300 || Math.abs(p[0])>p[2]*w/F+600)continue
      rows.push([x,z,p[2]])
    }
    rows.sort((a,b)=>b[2]-a[2])
    const point=(x,z)=>[x,c.geo?.altitude(x,z) ?? 0,z]
    for(const [x,z] of rows) {
      const water=c.geo ? c.geo.ground(x,z)===7 : sea
      const light=sin(x*.0022+z*.001)+cos(z*.002-x*.0004)>0
      const colour=night ? water?'#0c2032':light?'#18283a':'#122232' :
        water ? light?'#26728c':'#236c84' : dusk ? light?'#805e60':'#73565e' :
        desert ? light?'#cdac7e':'#ba976b' : light?'#587460':'#506e60'
      surface(colour,[point(x,z),point(x+step,z),point(x+step,z+step),point(x,z+step)])
    }
  }
  // Approach roads, service lanes and blocks give optical flow near the ground.
  if (!sea) {
    const span = mount ? 340 : 1700
    for (let i = 0; i < 18; i++) {
      const z = -210 - i * 305
      if (i % 3 === 0 || !desert)
        rect(night ? '#0d1928' : '#374d50', -span, z, span * 2, 13)
      if (i % 3 === 0)
        rect(night ? '#fac674' : '#eee1b7', -span, z + 6, span * 2, 1)
      for (let j = -3; j < 3; j++) {
        const x = j * 285
        if (mount && Math.abs(x + 142) > 340) continue
        rect((i + j) % 3 ? '#d9bd821f' : '#152c3528', x + 10, z - 273, 258, 254)
        rect('#19293773', x, z - 286, 11, 286)
      }
    }
  }
  if (mount) {
    for (const side of [-1, 1]) {
      let edge = [side * 360, 0, 5000],
        ridge = [side * 1120, 510, 5000]
      for (let z = 4400; z > -6400; z -= 600) {
        const high = [side * (1020 + rand() * 440), 220 + rand() * 520, z]
        const low = [side * (345 + rand() * 90), 0, z]
        surface(night ? '#20304a' : dusk ? '#815967' : '#487575', [
          edge,
          low,
          ridge,
        ])
        surface(night ? '#19263a' : dusk ? '#634964' : '#315c63', [
          low,
          high,
          ridge,
        ])
        ridge = high
        edge = low
      }
    }
  }
  if (a.id === 'SXM' || a.id === 'DPS') {
    rect('#f4dc9e', -215, -110, 430, 53)
    rect('#42424a', -215, -72, 430, 10)
    for (let j = -18; j <= 18; j++)
      if (Math.abs(j) > 3)
        rect(j % 2 ? '#ff7049' : '#39bcc5', j * 10, -96, 5, 6)
  }
  if (a.id === 'FNC')
    for (let j = 0; j < 24; j++) {
      rect('#929899', -248, j * 28, 28, 13)
      rect('#374559', -251, j * 28, 6, 13)
    }
  if (['SFO', 'HND', 'HKG'].includes(a.id)) {
    rect('#475767', -3500, -1620, 7000, 21)
    for (let j = -18; j <= 18; j++) rect('#f2b866', j * 135, -1620, 16, 6)
  }
  rect(night ? '#243246' : '#6b7172', 76, 0, 25, a.len)
  rect('#e7b662', 88, 0, 1, a.len)
  for (let z = 180; z < a.len; z += 490) rect('#555d68', 32, z, 47, 21)
  for (let i = 0; i < 90; i++) {
    const side = i % 2 ? 1 : -1,
      z = 4200 - i * 101,
      x = side * (170 + rand() * 1300),
      b = 45 + rand() * 170,
      l = 65 + rand() * 170
    if (
      (sea && z < 0) ||
      (mount && Math.abs(x) > 335) ||
      (a.type === 'island' && Math.abs(x) > 215)
    )
      continue
    rect(i % 3 ? '#18294726' : '#f2d0a421', x, z, b * side, l)
    if (a.type === 'island' && i % 4) continue
    const tall =
        (0.22 + rand()) * (a.id === 'SAN' ? 150 : a.type === 'city' ? 105 : 45),
      q = local(x, tall, z)
    if (q[2] < 60) continue
    const [sx, sy] = project(q),
      B = (F * b * 0.31) / q[2],
      T = (tall * F) / q[2]
    if (sx < -B || sx > w + B) continue
    box(night ? '#122038' : dusk ? '#795168' : '#486473', sx, sy, B, T)
    box(night ? '#263953' : dusk ? '#c28476' : '#a0b6b2', sx, sy, B * 0.28, T)
    box('#fff7d578', sx, sy, B, 2)
    for (let k = 1; k < 6; k++)
      box(
        night ? '#ffd687' : '#192f4959',
        sx + B * 0.4,
        sy + (T * k) / 6,
        B * 0.5,
        night ? 1.4 : T * 0.05,
      )
  }
  rect('#273544', -32, 0, 64, a.len)
  rect(c.wet ? '#4e6070' : '#555c64', -26, 0, 52, a.len)
  // The low-power renderer uses the same runway stations as the 3D pools.
  if(c.sortie?.initial?.surfaceSeed33!=null){
    const pools=f.pools33??waterLayout(c.sortie.initial.surfaceSeed33)
    for (const {at,end,depth} of pools){
      if (end < f.z-160 || at>f.z+650)continue
      rect(night?'#204872':'#5387a8',-23,at,46,end-at)
      const noise=random(at)
      for(let i=0;i<32;i++){
        const x=noise()*38-22, z=at+noise()*(end-at-1.6)
        rect(i%4?'#bbf4ff5c':'#e7faffbe',x,z,2+noise()*4,.36+depth)
      }
      for(const x of [-22,.55,22]){
        for (let z=at+4;z<end;z+=16)rect('#ffefb97a',x-.29,z-3,.58,3)
      }
    }
  }
  const white = '#fff8e5'
  for (const sign of [-1, 1]) {
    rect(white, sign * 24 - 0.36, 0, 0.72, a.len)
    for (let i = 0; i < 6; i++) rect(white, sign * (3 + i * 3.4) - 1, 5, 2, 32)
    for (let i = 1; i < 7; i++) rect(white, sign * 12 - 1.5, i * 150, 3, 24)
    rect(white, sign * 12 - 4, 295, 8, 44)
  }
  for (let i = 110; i < a.len; i += 58) rect(white, -0.65, i, 1.3, 32)
  for (const [i, ch] of [...a.rwy.slice(0, 2)].entries()) {
    const segments = [
      'abcdef',
      'bc',
      'abdeg',
      'abcdg',
      'bcfg',
      'acdfg',
      'acdefg',
      'abc',
      'abcdefg',
      'abcdfg',
    ][+ch]
    if (!segments) continue
    for (const s of segments) {
      const [x, z, b, l] = {
        a: [0, 26, 9, 3],
        b: [7, 13, 2, 14],
        c: [7, 0, 2, 14],
        d: [0, 0, 9, 3],
        e: [0, 0, 2, 14],
        f: [0, 13, 2, 14],
        g: [0, 13, 9, 3],
      }[s]
      rect(white, i * 12 - 10 + x, 55 + z, b, l)
    }
  }
  if (c.zone) {
    const { aim, radius, width } = c.zone
    for (const s of [-1,1]) {
      rect('#29f6ec', s*width-.4, aim-radius,.8,2*radius)
      rect('#29f6ec', -width, aim+s*radius,2*width,2)
    }
    rect('#ffb535',-width,aim-1.5,2*width,3)
  }
  rect('#ff30b6', -34, c.target - 3, 68, 6)
  function light(x, z, col, r = 1.2) {
    const q = local(x, 0.5, z)
    if (q[2] < 3) return
    const [u, v] = project(q)
    if (u < 0 || u > w || v > h || v < 0) return
    r = Math.max(r * clamp(1800 / q[2], 0.34, 1), Math.min(4, 80 / q[2]))
    if (r < 0.95) return box(col, u - r, v - r, 2 * r, 2 * r)
    g.globalAlpha = 0.26
    dot(col, u, v, r * 2)
    g.globalAlpha = 1
    dot(col, u, v, r)
  }
  for (let z = -870; z < 0; z += 30) {
    light(0, z, '#ffebb1')
    if (z % 150 === 0) for (let x = -15; x <= 15; x += 5) light(x, z, white)
  }
  for (let z = 0; z < a.len; z += 55)
    for (const x of [-26, 26]) light(x, z, z > a.len - 500 ? '#ffab45' : white)
  for (let x = -24; x <= 24; x += 4) light(x, 0, '#4fffb8', 2)
  if (vis !== 'Clear')
    box(
      fade(
        H,
        H + h * 0.55,
        vis === 'Fog' ? '#c6d6dfc9' : '#dbc6b557',
        '#dee3e900',
      ),
      0,
      0,
      w,
      h,
    )
  for (let i = 0; i < 4; i++)
    light(-61 + i * 7, 300, i < papi(f) ? '#fff' : '#ff3023', 2.6)
  for (const [i, gate] of (c.gates || []).entries()) {
    const p = local(gate.x, gate.h + 3.5, gate.z)
    if (p[2] < 5 || i < (f.passed || 0)) continue
    const [cx, cy] = project(p)
    g.beginPath()
    g.arc(cx, cy, (F * gate.radius) / p[2], 0, Math.PI * 2)
    g.strokeStyle = i === (f.passed || 0) ? '#62ffe5' : '#62ffe560'
    g.lineWidth = 3
    g.stroke()
  }
  if (pit) return
  const profile = airframe(c)
  // Mesh axes in metres relative to the main gear.
  const bank = f.roll / 57.296,
    heading = attitudeYaw,
    pitch = (f.attitude ?? f.pitch + 2.4) / 57.296
  const model = ([x, y, z]) => {
    x *= profile.span
    z *= profile.length
    const u = x * cos(bank) + y * sin(bank),
      v = y * cos(bank) - x * sin(bank)
    return [
      f.x + u * cos(heading) + z * sin(heading),
      f.h + v * cos(pitch) + z * sin(pitch),
      f.z + z * cos(heading) - u * sin(heading),
    ]
  }
  if (f.h < 50) {
    g.globalAlpha = 0.26 * (1 - f.h / 50)
    rect('#000', f.x - 15, f.z - 4, 30, 6)
    rect('#000', f.x - 2, f.z - 17, 4, 36)
    g.globalAlpha = 1
  }
  const faces = []
  function face(color, ...pts) {
    const p = pts.map(model)
    faces.push([p.reduce((s, t) => s + local(...t)[2], 0) / p.length, color, p])
  }
  function tube(x, y, r, rings, colors) {
    const pt = ([z, k, v = 0], i) => [
      x + r * k * cos((i * pi) / 6),
      y + v + r * k * sin((i * pi) / 6),
      z,
    ]
    for (let j = 1; j < rings.length; j++)
      for (let i = 0; i < 12; i++)
        face(
          colors[Math.floor(i / 2)],
          pt(rings[j - 1], i),
          pt(rings[j], i),
          pt(rings[j], i + 1),
          pt(rings[j - 1], i + 1),
        )
  }
  const body = [
      '#ffefcf',
      '#fff9e8',
      '#d7e5e7',
      '#7291a3',
      '#384d63',
      '#657d90',
    ],
    navy = '#' + (profile.tail ?? 0x304253).toString(16).padStart(6, '0'),
    orange = '#' + (profile.color ?? 0x94a2a9).toString(16).padStart(6, '0')
  tube(
    0,
    4,
    2.2,
    [
      [-18, 0.09, 1.5],
      [-12, 0.8, 0.5],
      [-7, 1],
      [13, 1],
      [16, 0.82],
      [18, 0.36, -0.35],
      [18.6, 0, -0.48],
    ],
    body,
  )
  for (const t of [-1, 1]) {
    face(
      '#bacdd7',
      [t, 4, 5],
      [17 * t, 4.6, -5],
      [17 * t, 4.6, -7],
      [t, 3.6, -3],
    )
    face(
      '#688699',
      [t, 3.6, -3],
      [17 * t, 4.6, -7],
      [13 * t, 4.6 - (f.flaps ?? 1) * 0.4, -7],
      [t, 3.6 - (f.flaps ?? 1) * 0.2, -5],
    )
    face(orange, [17 * t, 4.6, -7], [18 * t, 7, -7], [17 * t, 4.6, -4.9])
    face(
      '#e7eef1',
      [0, 5, -11],
      [7 * t, 5.8, -16],
      [7 * t, 5.8, -17.3],
      [0, 5, -15],
    )
    tube(
      6 * t,
      2.45,
      1.37,
      [
        [-1, 0],
        [-1, 0.78],
        [1, 1],
        [4, 1],
        [4.2, 0.81],
      ],
      ['#ffa24b', orange, orange, '#933c33', '#532d37', '#c04e27'],
    )
    tube(
      6 * t,
      2.45,
      1,
      [
        [-1.1, 0],
        [-1.1, 1],
        [-0.75, 1],
      ],
      Array(6).fill('#182334'),
    )
    const gear = f.gear ?? 1
    if (gear > 0.01) {
      const hub = 3 - 2.06 * gear
      tube(
        (1 + 1.65 * gear) * t,
        hub,
        0.45,
        [
          [-1, 0],
          [-1, 1],
          [1, 1],
        ],
        Array(6).fill('#152435'),
      )
      face(
        '#30415b',
        [(0.85 + 1.65 * gear) * t, hub, -0.5],
        [(1.25 + 1.65 * gear) * t, hub, -0.5],
        [2.9 * t, 3, 0],
        [2.5 * t, 3, 0],
      )
    }
    for (let j = 0; j < 17; j++) {
      const z = -7 + j * 1.19
      face(
        navy,
        [2.23 * t, 4.28, z],
        [2.23 * t, 4.85, z],
        [2.23 * t, 4.85, z + 0.55],
        [2.23 * t, 4.28, z + 0.55],
      )
    }
    face(
      navy,
      [1.97 * t, 4.4, 13],
      [1.91 * t, 5.16, 13],
      [1.37 * t, 5.15, 17],
      [1.58 * t, 4.53, 17],
    )
    face(navy, [0, 5, -17], [0, 12, -17], [0, 12, -15], [0, 5, -8])
    face(
      orange,
      [0.07 * t, 7, -17],
      [0.07 * t, 11, -17],
      [0.07 * t, 11, -14.3],
      [0.07 * t, 9, -12.3],
    )
    face(
      '#ff763c',
      [0, 5, -17],
      [0.42 * t, 5, -17],
      [0.14 * t, 12, -17],
      [0, 12, -17],
    )
  }
  faces.sort((a, b) => b[0] - a[0])
  for (const [, col, p] of faces) surface(col, p)
  if (f.touch && f.t - f.touch < 1.6) {
    for (let i = 0; i < 16; i++) {
      const k = f.t - f.touch,
        [x, y] = project(
          local(
            f.x + (i % 2 ? 3 : -3) + rand() * 2,
            1 + k * rand() * 4,
            f.z - k * 22,
          ),
        )
      dot('#fff3', x, y, rand() * k * 15)
    }
  }
}
