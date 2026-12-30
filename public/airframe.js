import * as T from './three.js'
import {coat51,stabilizer51,fold51,nacelle51,aero51,actuators51} from './aircraft51.js'
import {finish49} from './surface49.js'
import {
  fleetPaint42, tailSkin42, finMesh42, finPoint42, pearl42, riverSkin42, riverWing42, riverCowl42,
  riverMount42, riverTail42, riverApu42, riverGlass42, riverFan42,
  serviceCoat44, servicePaint44, serviceCoordinates44,
} from './hudsonJet42.js'
import { mergeGeometries } from './three.js'

// The unfurled skin stores the livery at a constant station scale. The two
// halves share panel locations, but the lettering always reads left to right.
// Keep the last player atlas for instant retries. Only CPU canvas pixels
// are retained. Each flight owns and disposes its own GPU upload.
let cachedSheet
const enamel = (value) => '#' + value.toString(16).padStart(6, '0')
function livery(profile, kit) {
  if (typeof document === 'undefined') return null
  const width = kit ? kit.width : 768
  const key = [profile.name, profile.color, profile.tail, width, kit?.kind].join('/')
  if (kit && cachedSheet?.key === key) return uploadLivery(cachedSheet.sheet)
  const sheet = document.createElement('canvas')
  sheet.width = width
  sheet.height = kit ? kit.height : sheet.width / 3
  const ink = sheet.getContext('2d')
  if (kit) {
    riverSkin42(ink, width, kit.bodyHeight, kit)
    tailSkin42(ink, kit)
    cachedSheet = { sheet, key }
    return uploadLivery(sheet)
  }
  const navy = enamel(profile.tail),
    red = enamel(profile.color)
  const unit = sheet.width / 38.3
  const cargo = profile.role === 'Cargo'
  for (const side of [-1, 1]) {
    ink.save()
    ink.translate(unit * 20, sheet.height * (side < 0 ? 0.25 : 0.75))
    ink.scale(unit, sheet.height / (4 * Math.PI))
    // z along the cabin, y measured as the arc from the widest part.
    const base = ink.createLinearGradient(0, -Math.PI, 0, Math.PI)
    base.addColorStop(0, '#f8f8f6')
    base.addColorStop(0.45, '#e9f1f6')
    base.addColorStop(0.61, '#d4dfe6')
    base.addColorStop(0.85, '#8c9ca8')
    base.addColorStop(1, '#808f9e')
    ink.fillStyle = base
    ink.fillRect(-20, -Math.PI, 38.31, Math.PI * 2)
    // A painted belly sweeps up to meet the tail cone, with a thin pinstripe.
    for (const [color, dy] of [
      [red, -0.17],
      [navy, 0],
    ]) {
      ink.save()
      ink.translate(0, dy)
      ink.beginPath()
      ink.moveTo(-19.4, 1.86)
      ink.bezierCurveTo(-15, 0.94, -9, 0.95, -2, 0.94)
      ink.bezierCurveTo(6.1, 0.93, 10.7, 1.17, 15.76, -3.32)
      ink.lineTo(18.4, -3.34)
      ink.lineTo(18.4, 3.45)
      ink.lineTo(-19.4, 3.45)
      ink.closePath()
      ink.fillStyle = color
      ink.fill()
      ink.restore()
    }
    const text = (title, font, color, z, y) => {
      ink.save()
      ink.fillStyle = color
      ink.scale(-side, 1)
      ink.font = font
      ink.textAlign = 'center'
      // Work at a larger virtual font size for consistent canvas shaping.
      ink.scale(0.01, 0.01)
      ink.fillText(title, -side * z * 100, y * 100)
      ink.restore()
    }
    text('FINAL ARC', 'italic 900 89px Arial', navy, -9.09, -0.77)
    text(profile.name.toUpperCase(), 'bold 28px Arial', navy, 5.58, -0.79)
    text(
      'FA–' + profile.name.split(' ').pop(),
      'bold 23px Arial',
      navy,
      8.93,
      0.19,
    )
    ink.save()
    ink.translate(-9.09, -0.8)
    ink.scale(-side, 1)
    ink.fillStyle = red
    ink.beginPath()
    ink.moveTo(-3.94, -0.21)
    ink.lineTo(-2.73, -0.75)
    ink.lineTo(-3.23, 0.07)
    ink.lineTo(-3.36, -0.23)
    ink.closePath()
    ink.fill()
    ink.restore()
    if (cargo) text('C A R G O', 'bold 38px Arial', navy, -9, -0.17)
    for (const z of cargo ? [-14.28] : [-14.28, -4.15, -2.86, 7.13]) {
      const emergency = z > -5 && z < 0
      const w = emergency ? 0.62 : 0.91,
        h = emergency ? 1.09 : 1.89
      ink.fillStyle = '#e3ebf0'
      ink.strokeStyle = '#566576'
      ink.lineWidth = 0.034
      ink.beginPath()
      ink.roundRect(z - w * 0.5, -1.11, w, h, 0.125)
      ink.fill()
      ink.stroke()
      ink.fillStyle = navy
      ink.beginPath()
      ink.roundRect(z - 0.1, -0.458, 0.2, 0.28, 0.08)
      ink.fill()
      ink.fillStyle = red
      ink.fillRect(z - 0.145, -0.955, 0.29, 0.084)
      ink.fillStyle = '#586973'
      ink.fillRect(z - 0.094, -0.073, 0.21, 0.043)
      if (!emergency) {
        ink.fillRect(z - 0.34, 0.54, 0.68, 0.044)
        ink.fillRect(z + 0.36, -0.75, 0.13, 0.12)
        ink.fillRect(z + 0.36, 0.27, 0.13, 0.12)
      }
    }
    ink.restore()
  }
  return uploadLivery(sheet)
}
function uploadLivery(sheet) {
  const map = new T.CanvasTexture(sheet)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = sheet.width === 4096 ? 8 : 4
  return map
}

const stations = [
  [-20, 0.033, -0.51],
  [-19.95, 0.34, -0.51],
  [-19.75, 0.735, -0.48],
  [-19.45, 1, -0.41],
  [-19.1, 1.2, -0.37],
  [-18.7, 1.36, -0.31],
  [-18.25, 1.54, -0.2],
  [-17.9, 1.69, -0.1],
  [-17.34, 1.858, -0.036],
  [-16.65, 1.99, 0],
  [-15, 2.04, 0],
  [8, 2.04, 0],
  [9.6, 1.977, 0.065],
  [11, 1.85, 0.16],
  [12.5, 1.61, 0.32],
  [14, 1.28, 0.55],
  [15.5, 0.91, 0.8],
  [17, 0.52, 1.07],
  [18.3, 0.16, 1.25],
]
// Position canopy and window insets on the same airframe cross sections.
function hullPoint(side, z, a, lift = 0) {
  let j = 1
  while (stations[j][0] < z) j++
  const [az, ar, ah] = stations[j - 1],
    [bz, br, bh] = stations[j]
  const t = (z - az) / (bz - az)
  const r = ar + t * (br - ar) + lift
  return [side * r * Math.cos(a), 4 + ah + t * (bh - ah) + r * Math.sin(a), z]
}
function hull(profile, full, kit, finish) {
  const pos = [],
    norm = [],
    uv = [],
    index = []
  const N = kit && kit.width >= 4096 ? 60 : full ? 36 : 18
  for (const side of [-1, 1]) {
    const start = pos.length / 3
    for (let j = 0; j < stations.length; j++) {
      const [z, r, y] = stations[j]
      const [za, ra, ya] = stations[Math.max(0, j - 1)]
      const [zb, rb, yb] = stations[Math.min(stations.length - 1, j + 1)]
      for (let i = 0; i <= N; i++) {
        const a = Math.PI * (i / N - 0.5)
        const x = side * Math.cos(a),
          s = Math.sin(a)
        pos.push(x * r, 4 + y + s * r, z)
        const k = (ra - rb + s * (ya - yb)) / (zb - za),
          l = Math.hypot(1, k)
        norm.push(x / l, s / l, k / l)
        uv.push((z + 20) / 38.3, (side < 0 ? 0.5 : 0) + 0.002 + (i / N) * 0.496)
        if (i < N && j < stations.length - 1) {
          const aa = start + j * (N + 1) + i,
            bb = aa + 1,
            cc = aa + N + 1,
            dd = cc + 1
          if (side === 1) index.push(aa, bb, cc, cc, bb, dd)
          else index.push(aa, cc, bb, bb, cc, dd)
        }
      }
    }
  }
  if (kit) {
    // Correct the section ratio before the simulator applies each family's
    // span and length. The aft-cone join and fin retain their common datum.
    const wide=kit.kind==='cargo'?1.095:kit.kind==='regional'?.82:1
    if(wide!==1)for(let i=0;i<pos.length;i+=3){
      const k=1+(wide-1)*Math.max(0,Math.min(1,(12.5-pos[i+2])/4.5))
      pos[i+1]=4+(pos[i+1]-4)*k
      norm[i+1]/=k
      const mag=Math.hypot(norm[i],norm[i+1],norm[i+2])
      norm[i]/=mag;norm[i+1]/=mag;norm[i+2]/=mag
    }
    // The pressure shell occupies the upper 43/64 of the shared sheet.
    for (let i = 1; i < uv.length; i += 2) uv[i] = 1 - (1 - uv[i]) * 43 / 64
    finMesh42(pos, norm, uv, index)
  }
  const g = new T.BufferGeometry()
  for (const [name, values, size] of [
    ['position', pos, 3],
    ['normal', norm, 3],
    ['uv', uv, 2],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(values, size))
  g.setIndex(index)
  const Paint = kit && kit.width >= 2048 ? T.MeshPhysicalMaterial : T.MeshStandardMaterial
  const coat = new Paint({
    map: livery(profile, kit),
    color: kit ? 0xf6faff : full ? 0xe6eaec : 0xf4f8fa,
    roughness: 0.265,
    metalness: 0.09,
    envMapIntensity: kit ? 0.94 : 0.58,
  })
  return new T.Mesh(g, kit ? pearl42(coat, true, kit.width, kit.kind, finish) : coat)
}

// Keep glass, alloy, lacquer, rubber and interior glow in one draw. The surface
// attributes modify Three's standard BRDF inputs before the lighting stage.
function metalwork(kit) {
  const Coating = kit && kit.width >= 2048 ? T.MeshPhysicalMaterial : T.MeshStandardMaterial
  const mat = new Coating({
    vertexColors: true,
    side: T.DoubleSide,
    envMapIntensity: 0.58,
  })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec3 finish; varying vec3 arcFinish;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\narcFinish = finish;',
      )
    shader.fragmentShader =
      'varying vec3 arcFinish;\n' +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\n roughnessFactor = arcFinish.x;',
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\n metalnessFactor = arcFinish.y;',
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * arcFinish.z;',
        )
  }
  return mat
}

// Coordinates in metres from the main gear. Nose points down the negative Z axis.
export function airliner(profile, c, preset) {
  const full = !!c,
    night = c?.time === 'Night',
    twilight = ['Dawn', 'Dusk'].includes(c?.time)
  const cabin = night ? 1 : twilight ? 0.35 : 0
  const kit = full ? fleetPaint42(profile, c, preset) : null
  const wide51=kit?.kind==='cargo'?1.095:kit?.kind==='regional'?.82:1
  const radial51=kit?.kind==='cargo'?1.12:kit?.kind==='regional'?.855:1
  const rim51=kit?radial51/(profile.span||1):1
  const paintBody = metalwork(kit)
  if (kit) {
    paintBody.envMapIntensity = 0.94
    pearl42(paintBody, false, kit.width, kit.kind,finish49(c))
  }
  const grey = 0xb2c0cf,
    alloy = 0xc7d0db,
    windowGlass = 0x112739,
    lightGlass = 0xffd590
  const panelCoat = new T.MeshStandardMaterial({
    color: 0xc3cdd8,
    roughness: kit ? 0.315 : 0.36,
    metalness: kit ? 0.062 : 0.17,
    envMapIntensity: kit ? 0.82 : 0.58,
    side: T.DoubleSide,
  })
  const fanCoat = new T.MeshStandardMaterial({
    color: 0x7b8b9b,
    roughness: kit ? 0.37 : 0.28,
    metalness: kit ? 0.76 : 0.53,
    envMapIntensity: kit ? 0.68 : 0.58,
    side: T.DoubleSide,
  })
  if (kit) riverFan42(fanCoat,kit)
  // Two red anti-collision beacons on the crown and keel. They share a
  // single draw and pulse independently of the steady navigation lights.
  let beacon
  if (full) {
    const a = new T.SphereGeometry(0.126, 12, 6)
      .scale(1, 0.84, 1.08)
      .translate(0, 4+2.047*wide51, -2.85)
    const b = new T.SphereGeometry(0.105, 10, 6).translate(0, 4-2.037*wide51, -1.17)
    beacon = new T.Mesh(
      mergeGeometries([a, b]),
      new T.MeshBasicMaterial({ color: 0xc52611, toneMapped: false }),
    )

    a.dispose()
    b.dispose()
  }
  const fans = [],
    elevators = []
  const jet = new T.Group(),
    parts = [],
    spoilers = [],
    lamps = [],
    wheels = [],
    tabs = []
  if (kit) {
    jet.userData.livery42 = kit.kind
    jet.userData.skinWidth44 = kit.width
  }
  if (beacon) jet.add(beacon)
  jet.userData.radial51=[rim51,radial51]
  let output = parts
  // Mark by construction group, never by a distance test. A cowl, its
  // stencil and its hardware must be transformed together without bending
  // a nearby slat or stretching an unrelated part of the landing gear.
  function resize51(first,x,y,sx,sy){
    if(sx===1&&sy===1)return
    for(let k=first;k<parts.length;k++)parts[k].translate(-x,-y,0).scale(sx,sy,1).translate(x,y,0)
  }
  const white = kit ? kit.pearl : 0xe6edf2,
    navy = kit ? kit.navy : profile.tail,
    red = kit ? kit.aqua : profile.color,
    steel = 0x8598aa,
    black = 0x172131
  const rudder = []
  function mark51(id,draw) {
    const k=parts.length
    draw()
    for(let j=k;j<parts.length;j++)parts[j].userData.motion51=id
  }
  function paint(g, col, x = 0, y = 0, z = 0) {
    if (g.index) {
      const indexed = g
      g = indexed.toNonIndexed()
      indexed.dispose()
    }
    g.translate(x, y, z)
    g.deleteAttribute('uv')
    if (!g.attributes.normal) g.computeVertexNormals()
    const c = new T.Color(col),
      arr = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < arr.length; i += 3) c.toArray(arr, i)
    g.setAttribute('color', new T.BufferAttribute(arr, 3))
    const finish =
      col === steel || col === alloy
        ? [0.26, 0.68, 0]
        : col === windowGlass
          ? [0.085, 0.36, 0]
          : col === lightGlass
            ? [0.22, 0.1, 1.9 * cabin]
            : col === 0x11151a
              ? [0.92, 0.01, 0]
              : col === 0xfffbdb
                ? [0.12, 0.06, 1.7]
                : col === black
                  ? [0.47, 0.32, 0]
                  : col === grey
                    ? [0.47, 0.27, 0]
                    : kit && (col === navy || col === red)
                      ? [0.207, 0.19, 0]
                      : [0.3, 0.09, 0]
    const attributes = new Float32Array(arr.length)
    for (let i = 0; i < arr.length; i += 3) attributes.set(finish, i)
    g.setAttribute('finish', new T.BufferAttribute(attributes, 3))
    output.push(g)
  }
  function box(x, y, z, a, b, d, c, angle = 0) {
    paint(new T.BoxGeometry(a, b, d).rotateY(angle), c, x, y, z)
  }
  function skin(c, ...pts) {
    const points = []
    for (let j = 1; j < pts.length - 1; j++)
      points.push(...pts[0], ...pts[j], ...pts[j + 1])
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    if (kit && c === windowGlass && points[2] < -16.32) riverGlass42(g)
    paint(g, c)
  }
  function shell(x, y, rings, c) {
    const segments = kit?.width === 4096 ? 36 : full ? 28 : 20
    for (let j = 1; j < rings.length; j++) {
      const [z1, a, h1 = 0] = rings[j - 1],
        [z2, b, h2 = 0] = rings[j]
      const g = new T.CylinderGeometry(
        b,
        a,
        z2 - z1,
        segments,
        1,
        true,
      ).rotateX(Math.PI / 2)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++)
        p.setY(i, p.getY(i) + (p.getZ(i) > 0 ? h2 : h1))
      g.computeVertexNormals()
      // Merge coincident normals on the nacelle seam.
      const n = g.attributes.normal
      for (const i of [0, segments + 1]) {
        const q = new T.Vector3().fromBufferAttribute(n, i)
        q.add(new T.Vector3().fromBufferAttribute(n, i + segments)).normalize()
        n.setXYZ(i, q.x, q.y, q.z)
        n.setXYZ(i + segments, q.x, q.y, q.z)
      }
      paint(g, Array.isArray(c) ? c[j - 1] : c, x, y, (z1 + z2) / 2)
    }
  }
  const shell51=hull(profile,full,kit,full?finish49(c):0)
  jet.add(shell51)
  // Antennae, dorsal fairing and auxiliary exhaust.
  paint(
    new T.SphereGeometry(1, 16, 8).scale(0.44, 0.21, 1.31),
    white,
    0,
    4+2.015*wide51,
    2,
  )
  paint(
    new T.CylinderGeometry(0.137, 0.135, 0.15, 16).rotateX(Math.PI / 2),
    black,
    0,
    5.25,
    18.31,
  )
  if (kit) riverApu42(shell, skin)
  for (const s of [-1, 1]) {
    const glass51=parts.length
    skin(
      steel,
      [0.04 * s, 5.99, -9],
      [0.04 * s, 6.42, -8.79],
      [0.04 * s, 6, -8.54],
    )
    skin(
      steel,
      [0.04 * s, 5.99, 5.4],
      [0.04 * s, 6.35, 5.6],
      [0.04 * s, 6, 5.85],
    )
    // Each passenger window follows the pressure shell. A rounded reveal
    // takes the reflection of the sky, with alternating blinds after dark.
    if (profile.role !== 'Cargo') {
      for (let i = 0; i < 34; i++) {
        const z = -13.36 + i * 0.59
        if (Math.abs(z + 4.15) < 0.53 || Math.abs(z + 2.86) < 0.53) continue
        for (const frame of [true, false]) {
          const pts = []
          const count = full ? 12 : 6
          for (let j = 0; j < count; j++) {
            const t = (j * 2 * Math.PI) / count
            const dz = Math.cos(t) * (frame ? 0.157 : 0.126)
            const da = Math.sin(t) * (frame ? 0.104 : 0.089)
            pts.push(hullPoint(s, z + dz, 0.164 + da, frame ? 0.008 : 0.016))
          }
          const lit = cabin && (i * 7 + 3 * s + 13) % 11 > 2
          skin(frame ? 0x8998a6 : lit ? lightGlass : windowGlass, ...pts)
        }
      }
    }
    // Three swept windscreens wrap around the nose. Project both the
    // titanium frames and glass onto the loft rather than flat side panes.
    for (const [k, lower, upper] of [
      [0, -19.09, -18.16],
      [1, -18.37, -17.65],
      [2, -17.47, -16.93],
    ]) {
      const edge = [
        [-18.46, -17.68],
        [-17.52, -16.96],
        [-16.64, -16.53],
      ][k]
      function sample(u, v, offset) {
        const az = lower + (upper - lower) * v,
          bz = edge[0] + (edge[1] - edge[0]) * v
        // A larger angular span across the crown, descending to shoulder height.
        const high = [1.558, 0.968, 0.729, 0.602],
          low = [1.558, 0.446, 0.334, 0.277]
        const lo = low[k] + (low[k + 1] - low[k]) * u
        const hi = high[k] + (high[k + 1] - high[k]) * u
        return hullPoint(s, az + (bz - az) * u, lo + (hi - lo) * v, offset)
      }
      const segments = k === 0 ? 6 : 3
      for (let j = 0; j < segments; j++) {
        const a = j / segments,
          b = (j + 1) / segments
        for (let i = 0; i < 3; i++) {
          const lo = i / 3,
            hi = (i + 1) / 3
          const u = j === 0 ? a + 0.036 : a,
            w = j === segments - 1 ? b - 0.036 : b
          const l = lo + (i === 0 ? 0.046 : 0),
            h = hi - (i === 2 ? 0.046 : 0)
          skin(
            grey,
            sample(a, lo, 0.039),
            sample(b, lo, 0.039),
            sample(b, hi, 0.039),
            sample(a, hi, 0.039),
          )
          skin(
            windowGlass,
            sample(u, l, 0.056),
            sample(w, l, 0.056),
            sample(w, h, 0.056),
            sample(u, h, 0.056),
          )
        }
      }
    }
    resize51(glass51,0,4,1,wide51)
    // The wing-body fairing blends the wing box into the lower fuselage.
    paint(
      new T.SphereGeometry(1, 16, 7).scale(1.01, 0.564, 5.98),
      0x8797a5,
      s * 1.63,
      2.76,
      -0.42,
    )
    // Swept wings, deployed flaps and raised winglets
    const at = (x, t, y = 0) => [
      s * x,
      2.86 + x * 0.095 + y,
      -5.7 + x * 0.565 + t * (7.85 - x * 0.373),
    ]
    for (const [l, r] of [
      [1.3, 6],
      [6, 11.5],
      [11.5, 17.45],
    ]) {
      for (const [a, b, col, ya, yb] of [
        [0, 0.065, steel, -0.13, 0.02],
        [0.065, 0.62, white, 0.02, 0],
        [0.62, 0.72, 0x909fab, 0, -0.12],
        [0.72, 1, 0xc5d0d9, -0.16, -0.54],
      ]) {
        if (a === 0.72) {
          if (kit) {
            const {g,setTravel}=flap44(at,l,r)
            const flap=new T.Mesh(g,panelCoat)
            jet.add(flap)
            tabs.push([flap,null,l>10?s:0,setTravel])
            continue
          }
          const root = at(l, a, ya),
            edge = at(r, a, ya)
          const panel = new T.BufferGeometry()
          const points = [
            root,
            edge,
            at(r, b, yb),
            root,
            at(r, b, yb),
            at(l, b, yb),
          ]
          panel.setAttribute(
            'position',
            new T.Float32BufferAttribute(points.flat(), 3),
          )
          panel.computeVertexNormals()
          const flap = new T.Mesh(panel, panelCoat)
          jet.add(flap)
          tabs.push([flap, points, l > 10 ? s : 0])
        } else if (kit && a === 0) {
          const nose=[[0,-.13],[.006,-.082],[.017,-.039],[.038,-.004],[.065,.02]]
          for(let i=1;i<nose.length;i++){
            const [t,y]=nose[i-1],[u,h]=nose[i]
            skin(i<3?alloy:col,at(l,t,y),at(r,t,y),at(r,u,h),at(l,u,h))
          }
        } else skin(col, at(l, a, ya), at(r, a, ya), at(r, b, yb), at(l, b, yb))
      }
      skin(
        0x71869a,
        at(l, 0, -0.13),
        at(r, 0, -0.13),
        at(r, 0.72, -0.18),
        at(l, 0.72, -0.18),
      )
      if(!kit)skin(
        steel,
        at(l, 0.72, -0.16),
        at(l + 0.065, 0.72, -0.16),
        at(l + 0.065, 1, -0.52),
        at(l, 1, -0.52),
      )
    }
    // Leading edge slats and five spoiler panels share one hinge per wing.
    const pivot = new T.Vector3(...at(2.52, 0.445, 0.042))
    const hinge = new T.Vector3(...at(11.72, 0.445, 0.042))
      .sub(pivot)
      .normalize()
    const spoilerFaces = []
    for (let j = 0; j < 5; j++) {
      const x = 3.45 + j * 1.82
      const a = x - 0.875,
        b = x + 0.875
      const q = [
        at(a, 0.445, 0.042),
        at(b, 0.445, 0.042),
        at(b, 0.627, 0.023),
        at(a, 0.627, 0.023),
      ]
      for (const i of [0, 1, 2, 2, 3, 0])
        spoilerFaces.push(...new T.Vector3(...q[i]).sub(pivot).toArray())
      skin(
        steel,
        at(a, 0.443, 0.024),
        at(a + 0.033, 0.443, 0.024),
        at(a + 0.033, 0.626, 0.013),
        at(a, 0.626, 0.013),
      )
      if (kit) {
        // The rail hangs under the fixed wing. Its aft canoe is attached
        // to the moving flap, so it cannot protrude through the wing skin.
        const p = at(x, .666, -.293)
        paint(new T.SphereGeometry(1, 10, 5).scale(.162, .145, .56),grey,...p)
      } else if (j < 4) {
        const p = at(x, 0.77, -0.38)
        paint(
          new T.SphereGeometry(1, 12, 6).scale(0.166, 0.224, 1.52),
          grey,
          ...p,
        )
        paint(
          new T.SphereGeometry(1, 10, 5).scale(0.115, 0.11, 0.63),
          steel,
          p[0],
          p[1] - 0.07,
          p[2] + 0.93,
        )
      }
    }
    const spoilerGeometry = new T.BufferGeometry()
    spoilerGeometry.setAttribute(
      'position',
      new T.Float32BufferAttribute(spoilerFaces, 3),
    )
    spoilerGeometry.computeVertexNormals()
    const panel = new T.Mesh(spoilerGeometry, panelCoat)
    panel.position.copy(pivot)
    spoilers.push([panel, hinge, s])
    jet.add(panel)
    if (!kit) skin(
      alloy,
      at(1.85, 0, -0.13),
      at(17.45, 0, -0.13),
      at(17.45, 0.026, -0.005),
      at(1.85, 0.026, -0.005),
    )
    skin(
      0x667c8d,
      at(1.85, 0, -0.13),
      at(17.45, 0, -0.13),
      at(17.45, 0.067, -0.19),
      at(1.85, 0.067, -0.19),
    )
    // The lower edge of the wing is a closed section. Anticorrosion
    // primer in the recessed flap hinge gives the trailing edge weight.
    for (const x of [1.94, 17.45]) {
      skin(
        steel,
        at(x, 0.02, -0.066),
        at(x, 0.065, 0.02),
        at(x, 0.62, 0),
        at(x, 0.72, -0.12),
        at(x, 0.72, -0.18),
        at(x, 0, -0.13),
      )
    }
    skin(
      0x43576a,
      at(2, 0.72, -0.12),
      at(17.45, 0.72, -0.12),
      at(17.45, 0.72, -0.18),
      at(2, 0.72, -0.18),
    )
    // Reinforced root walkway and access markings.
    skin(
      0x9aabba,
      at(2, 0.18, 0.035),
      at(2.73, 0.18, 0.035),
      at(2.73, 0.59, 0.029),
      at(2, 0.59, 0.029),
    )
    for (const t of [0.216, 0.265, 0.314, 0.363, 0.412, 0.461, 0.51]) {
      skin(
        0x617384,
        at(2.08, t, 0.038),
        at(2.64, t, 0.038),
        at(2.64, t + 0.005, 0.038),
        at(2.08, t + 0.005, 0.038),
      )
    }
    skin(
      0x25394c,
      at(2.74, 0.235, 0.036),
      at(12, 0.235, 0.036),
      at(12, 0.243, 0.036),
      at(2.74, 0.243, 0.036),
    )
    for (const x of [4, 7.35, 10.7, 14.05]) {
      const pt = at(x, 0.316, 0.033)
      paint(new T.CylinderGeometry(0.102, 0.102, 0.012, 10), grey, ...pt)
    }
    if (kit) {riverWing42(s, at, skin, steel, kit);aero51(kit,s,at,skin,mark51)}
    else {
      skin(
        navy,
        at(17.4, 0),
        [18.27 * s, 7.2, 5.7],
        [18.27 * s, 7.19, 6.28],
        at(17.4, 1, -0.52),
      )
      skin(
        red,
        [18.05 * s, 6.5, 5.31],
        [18.27 * s, 7.21, 5.67],
        [18.27 * s, 7.2, 6.3],
        [18.06 * s, 6.5, 6.12],
      )
    }
    stabilizer51(kit,s,T,skin,steel,white,panelCoat,jet,elevators)
    // Slat joints and access seams are baked into the single airframe mesh.
    for (const station of [3.15, 5.1, 7.4, 9.45, 11.45, 13.5, 15.6]) {
      skin(
        0x93a6b4,
        at(station, 0.065, 0.028),
        at(station + 0.034, 0.065, 0.028),
        at(station + 0.034, 0.6, 0.009),
        at(station, 0.6, 0.009),
      )
    }
    for (const line of [0.15, 0.435]) {
      skin(
        0xa0b0be,
        at(2, line, 0.031),
        at(17.43, line, 0.031),
        at(17.43, line + 0.009, 0.032),
        at(2, line + 0.009, 0.032),
      )
    }
    // Solid vertical stabiliser and hinged rudder. Both sides taper from
    // the dorsal fairing and share a continuous colour stripe at the hinge.
    const fin = (a,q,offset) => finPoint42(s,a,q,offset)
    if (!kit) skin(navy, fin(0, 0), fin(0, 1), fin(1, 1), fin(1, 0))
    skin(navy, fin(0, 0), [0, 5.24, 8.25], [0, 12.06, 14.87], fin(0, 1))
    skin(navy, fin(1, 0), fin(1, 1), [0, 12.06, 16.38], [0, 5.24, 14.13])
    skin(navy, fin(0, 1), [0, 12.06, 14.87], [0, 12.06, 16.38], fin(1, 1))
    const stripe = (col, t0, t1, u0, u1) => {
      // Subdivide once to follow the fin's changing sweep and camber.
      for (const i of [0, 0.5]) {
        const a = (x) => t0 + (t1 - t0) * x,
          b = (x) => u0 + (u1 - u0) * x
        skin(
          col,
          fin(i, a(i), 0.014),
          fin(i, b(i), 0.014),
          fin(i + 0.5, b(i + 0.5), 0.014),
          fin(i + 0.5, a(i + 0.5), 0.014),
        )
      }
    }
    if (kit) riverTail42(s, skin, fin, kit)
    else {
      stripe(red, 0.736, 0.548, 1, 1)
      stripe(white, 0.636, 0.461, 0.71, 0.516)
    }
    skin(
      0x607483,
      fin(0, 0.3, 0.009),
      fin(0, 1, 0.009),
      fin(0.041, 1, 0.009),
      fin(0.009, 0.3, 0.009),
    )
    skin(
      0x06101a,
      fin(0.975, 0, 0.015),
      fin(0.975, 1, 0.015),
      fin(1, 1, 0.015),
      fin(1, 0, 0.015),
    )
    output = rudder
    const move = (a, q, offset = 0) => [
      s * ((0.127 - 0.1 * q) * (1 - 0.88 * a) + offset),
      q * 6.82,
      q * 2.25 + 0.019 + a * (2.34 - 1.55 * q),
    ]
    skin(navy, move(0, 0), move(0, 1), move(1, 1), move(1, 0))
    skin(navy, move(1, 0), move(1, 1), [0, 6.82, 3.059], [0, 0, 2.359])
    skin(navy, move(0, 0), [0, 0, 0], [0, 6.82, 2.25], move(0, 1))
    skin(
      red,
      move(0, 0.548, 0.012),
      move(0, 1, 0.012),
      move(1, 1, 0.012),
      move(1, 0.475, 0.012),
    )
    skin(
      white,
      move(0, 0.461, 0.013),
      move(0, 0.516, 0.013),
      move(1, 0.443, 0.013),
      move(1, 0.39, 0.013),
    )
    output = parts
    // Rim on the tail cone and raised fairings hide the stabiliser root.
    paint(
      new T.SphereGeometry(1, 12, 8).scale(0.23, 0.19, 1.06),
      steel,
      0.9 * s,
      5.1,
      15.05,
    )
    if (s === 1)
      paint(
        new T.CylinderGeometry(0.149, 0.187, 0.18, 18, true).rotateX(
          Math.PI / 2,
        ),
        steel,
        0,
        5.25,
        18.28,
      )
    // Recessed swept fan, rolled intake lip and core exhaust.
    const ex = s * 5.78
    if (kit) riverMount42(ex, skin,radial51)
    else box(ex, 2.96, -2.41, 0.48, 1.34, 3.55, steel)
    const start51=parts.length
    const cowl = [
      [-5.26, 0.008],
      [-5.26, 1.16],
      [-5.76, 1.184],
      [-5.93, 1.215],
      [-5.987, 1.27],
      [-5.966, 1.327],
      [-5.858, 1.383],
      [-5.64, 1.433],
      [-5.55, 1.442],
      [-4.28, 1.424],
      [-4.255, 1.424],
      [-3.1, 1.381],
      [-3.065, 1.381],
      [-2.33, 1.233],
      [-2.185, 1.192],
      [-2.097, 1.12],
      [-2.08, 0.01],
    ]
    shell(ex, 1.96, cowl, [
      0x080f1a,
      black,
      steel,
      alloy,
      alloy,
      alloy,
      steel,
      white,
      kit ? navy : red,
      kit ? black : 0x873414,
      kit ? navy : red,
      steel,
      kit ? navy : red,
      black,
      steel,
      0x090e19,
    ])
    shell(
      ex,
      1.96,
      [
        [-2.12, 0.818],
        [-1.37, 0.74],
        [-1.331, 0.741],
        [-1.17, 0.676],
        [-1.17, 0.338],
        [-0.799, 0.27],
        [-0.61, 0.01],
      ],
      [0x566875, alloy, steel, black, steel, 0x5b6671],
    )
    if (kit) {
      riverCowl42(ex, skin, shell, kit)
      nacelle51(ex,kit,skin,mark51)
    }
    if (full) {
      for (const side of [-1, 1]) {
        const x = ex + side * 1.441
        skin(
          white,
          [x, 2.04, -5.32],
          [x, 2.29, -4.58],
          [x, 1.71, -4.96],
          [x, 1.99, -5.015],
        )
        skin(
          steel,
          [x, 1.935, -4.208],
          [x, 1.935, -3.252],
          [x, 1.985, -3.252],
          [x, 1.985, -4.208],
        )
      }
      resize51(start51,ex,1.96,rim51,radial51)
      // White sealed beam landing and taxi lamps at the wing roots.
      const lamp = at(3.72, 0, -0.12)
      paint(
        new T.SphereGeometry(1, 12, 6).scale(0.211, 0.151, 0.122),
        0xfffbdb,
        ...lamp,
      )
    }
    const blades = []
    const q = (radius, a, d) => [Math.cos(a) * radius, Math.sin(a) * radius, d]
    const bladeCount=kit?.kind==='regional'?20:kit?.kind==='cargo'?26:24
    const sector = (2 * Math.PI) / bladeCount
    for (let i = 0; i < bladeCount; i++) {
      const a = i * sector
      const root = q(0.204, a, 0),
        root2 = q(0.224, a + 0.135, 0.074)
      const mid = q(0.72, a + 0.201, -0.061),
        mid2 = q(0.74, a + 0.378, 0.025)
      const tip = q(1.151, a + 0.232, -0.1),
        tip2 = q(1.151, a + 0.412, 0.01)
      blades.push(
        ...root,
        ...mid,
        ...mid2,
        ...root,
        ...mid2,
        ...root2,
        ...mid,
        ...tip,
        ...tip2,
        ...mid,
        ...tip2,
        ...mid2,
      )
    }
    const rotor = new T.BufferGeometry()
    rotor.setAttribute('position', new T.Float32BufferAttribute(blades, 3))
    rotor.computeVertexNormals()
    let fanGeometry = rotor
    if (kit) {
      const spinner = new T.SphereGeometry(1, 18, 7)
        .scale(0.32, 0.32, 0.36)
        .translate(0, 0, -0.009)
      const cap = spinner.toNonIndexed()
      cap.deleteAttribute('uv')
      fanGeometry = mergeGeometries([rotor, cap])
      spinner.dispose()
      cap.dispose()
      rotor.dispose()
    }
    const fan = new T.Mesh(fanGeometry, fanCoat)
    fan.position.set(ex, 1.96, -5.443)
    if(radial51!==1){
      // Left-multiply the blade rotation by the ring scale. Reversing
      // the order would make a round fan pulse as it spins.
      const transform=new T.Matrix4().makeScale(rim51,radial51,1)
      fan.matrixAutoUpdate=false
      fan.userData.align51=()=>{
        fan.matrix.makeRotationZ(fan.rotation.z).premultiply(transform).setPosition(fan.position)
        fan.matrixWorldNeedsUpdate=true
      }
      fan.userData.align51()
    }
    fans.push(fan)
    jet.add(fan)
    if (!kit) paint(
      new T.SphereGeometry(1, 18, 8).scale(0.32, 0.32, 0.36),
      0x293541,
      ex,
      1.96,
      -5.452,
    )
    output = wheels
    // Main and nose gear
    paint(
      new T.CylinderGeometry(0.095, 0.088, 2.22, 12),
      alloy,
      2.86 * s,
      1.59,
      0,
    )
    paint(
      new T.CylinderGeometry(0.065, 0.068, 1.75, 12).rotateZ(s * 0.59),
      steel,
      2.395 * s,
      1.972,
      0,
    )
    paint(
      new T.CylinderGeometry(0.12, 0.12, 0.93, 12).rotateZ(Math.PI / 2),
      steel,
      2.86 * s,
      0.63,
      0,
    )
    paint(
      new T.CylinderGeometry(0.061, 0.067, 1.8, 10).rotateX(0.43),
      steel,
      0.025 * s,
      1.66,
      -14.04,
    )
    box(s * 0.105, 1.964, -14.55, 0.124, 0.192, 0.13, 0xfffbdb)
    if(kit){
      // Hydraulic barrel, chrome oleo, scissor links and wheel well door.
      paint(new T.CylinderGeometry(.165,.15,1.19,12),grey,2.86*s,2.16,0)
      paint(new T.CylinderGeometry(.181,.181,.084,12),steel,2.86*s,1.58,0)
      for(const end of [-1,1])
        paint(new T.CylinderGeometry(.032,.032,.415,6).rotateX(-end*.84),alloy,
          2.86*s,1.26+end*.137,.26)
      for(const d of [-1,1]){
        const p=(y,z)=>[(3.06+(2.72-y)*.087+d*.016)*s,y,z]
        skin(d===s?white:grey,p(2.73,-.44),p(2.73,.42),p(1.58,.37),p(1.42,-.22),p(1.51,-.34))
      }
    }else box(2.86 * s, 1.88, 0, 0.37, 0.82, 0.39, black)
    const freight=kit?.kind==='cargo'
    if(freight){
      // Twin-axle bogie beneath the taller airframe.
      box(2.86*s,.63,0,.18,.19,1.59,steel)
      for(const z of [-.735,.735])
        paint(new T.CylinderGeometry(.114,.114,1.01,8).rotateZ(Math.PI/2),steel,2.86*s,.63,z)
    }
    for (const x of [2.56 * s, 3.16 * s, .23 * s]) {
      const main=Math.abs(x)>1,r=main?.63:.405,w=main?.43:.29
      const resolution=kit&&kit.width>=2048&&main?16:12
      for(const z of main?(freight?[-.735,.735]:[0]):[-14.4]){
        paint(tyre44(r,w,resolution),0x11151a,x,r,z)
        // Machined rim, shadowed brake disk and central axle cap.
        for(const [ratio,width,paintCode] of [[.58,1.019,grey],[.435,1.037,black],[.196,1.085,alloy]]){
          const n=ratio>.45?12:8
          paint(new T.CylinderGeometry(r*ratio,r*ratio,w*width,n).rotateZ(Math.PI/2),paintCode,x,r,z)
        }
        for(let j=0;j<6&&full;j++){
          const a=j*Math.PI/3,point=(a,k)=>[x+Math.sign(x)*w*.527,r+r*k*Math.sin(a),z+r*k*Math.cos(a)]
          skin(steel,point(a,.19),point(a+.23,.437),point(a+.47,.437),point(a+.19,.19))
        }
      }
    }
    output = parts
    const light = new T.Mesh(
      new T.SphereGeometry(0.135, 8, 6),
      new T.MeshBasicMaterial({ color: s > 0 ? 0x35ffad : 0xff1c20 }),
    )
    light.position.set(...at(17.38, 0.08))
    lamps.push(light)
    jet.add(light)
  }
  output = wheels
  box(0, 1.44, -14.4, 0.18, 2.25, 0.18, steel)
  const gear = new T.Mesh(mergeGeometries(wheels), paintBody)
  if (c?.hudson) gear.visible = false
  jet.add(gear)
  wheels.forEach((p) => p.dispose())
  const geom = mergeGeometries(parts)
  const move51=actuators51(geom,parts),fold=fold51(gear)
  // Cool ambient shading under the fuselage and nacelles, baked once.
  const positions = geom.attributes.position,
    tints = geom.attributes.color
  for (let i = 0; i < positions.count; i++) {
    const x = Math.abs(positions.getX(i)),
      y = positions.getY(i)
    const shade = Math.min(
      1,
      Math.max(0, (x < 2.24 ? 3.78 - y : 2.05 - y) * 0.72),
    )
    if (shade > 0)
      tints.setXYZ(
        i,
        tints.getX(i) * (1 - shade * 0.68),
        tints.getY(i) * (1 - shade * 0.54),
        tints.getZ(i) * (1 - shade * 0.38),
      )
  }
  const structure=new T.Mesh(geom,paintBody)
  jet.add(structure)
  const yawPanel = new T.Mesh(mergeGeometries(rudder), paintBody)
  const yawAxis = new T.Vector3(0, 6.82, 2.25).normalize()
  rudder.forEach((g) => g.dispose())
  yawPanel.position.set(0, 5.24, 14.13)
  jet.add(yawPanel)
  if (kit) fitService44(kit,paintBody,panelCoat,[
    [structure,'static'],[yawPanel,'rudder'],[gear,'gear'],
    ...tabs.map(([m])=>[m,'flap']),
    ...spoilers.map(([m])=>[m,'spoiler']),
    ...elevators.map(([m])=>[m,'elevator'])
  ])
  if(kit)coat51(c,preset,[[shell51.material,'hull'],[paintBody,'structure'],[panelCoat,'panel']])
  jet.traverse((mesh) => {
    if (!mesh.isMesh || mesh.material.isMeshBasicMaterial) return
    mesh.castShadow = full
    mesh.receiveShadow = full
  })
  parts.forEach((p) => p.dispose())
  jet.userData.update = (f) => {
    if (beacon) {
      const t = f.t % 1.31
      const flash = t < 0.083 || (t > 0.159 && t < 0.21)
      beacon.material.color.setRGB(
        flash ? 3.1 : 0.47,
        flash ? 0.071 : 0.008,
        0.002,
      )
      // Keep both lamps fixed to the skin even during a double flash.
      beacon.scale.x = flash ? 1.46 : 1
    }
    const elevatorAngle = -Math.min(
      0.38,
      Math.max(-0.38, (f.stickY || 0) * 0.26 + (f.pitchRate || 0) * 0.017),
    )
    for (const [mesh, axis] of elevators)
      mesh.quaternion.setFromAxisAngle(axis, elevatorAngle)
    yawPanel.quaternion.setFromAxisAngle(
      yawAxis,
      -Math.max(-0.42, Math.min(0.42, (f.slip || 0) * 0.045)),
    )
    fold(f.gear)
    move51(f)
    for (const fan of fans) {
      const failed = !!f.engineAt32 && !!f.rightOut32 === (fan.position.x > 0)
      if (failed || f.fuelOut || (c?.sortie?.powerOut && !c?.hudson)) {
        // The dead engine coasts down toward a speed set by the airflow.
        // Do not alter the flight model or slow the opposite live fan.
        const data = fan.userData
        if (data.time42 == null || f.t < data.time42) {
          data.time42 = f.t
          data.omega42 = failed ? 2 + (f.power || 0) * .52 : 0
          fan.rotation.z = f.fan || 0
        }
        const dt = f.t - data.time42
        const windmill = Math.min(4, Math.max(0, f.v || 0) * .013)
        const residual = data.omega42 - windmill
        const decay = Math.exp(-dt * 1.3)
        fan.rotation.z = (fan.rotation.z + dt * windmill + residual * (1 - decay) / 1.3) % (Math.PI * 2)
        data.omega42 = windmill + residual * decay
        data.time42 = f.t
      } else {
        fan.userData.time42 = null
        fan.rotation.z = f.sector === 1 ? f.t * 16 : f.fan || 0
      }
      fan.userData.align51?.()
    }
    for (const [mesh, points, side, setTravel] of tabs) {
      const deflection = side ? 0.16 - side * (f.stickX || 0) * 0.64 : (f.flaps || 0)
      if (mesh.userData.deflection === deflection) continue
      mesh.userData.deflection = deflection
      if(setTravel){
        setTravel(deflection,side!==0)
        continue
      }
      const attr = mesh.geometry.attributes.position
      for (const i of [2, 4, 5]) {
        attr.setY(i, points[i][1] + 0.39 - 0.62 * deflection)
        attr.setZ(i, points[i][2] - 0.29 + 0.48 * deflection)
      }
      attr.needsUpdate = true
      mesh.geometry.computeVertexNormals()
    }
    const liftDump = f.ground
      ? f.perf
        ? 1.08 * (f.spoiler || 0)
        : Math.min(1.08, Math.max(0, (f.t - (f.touch ?? f.t)) * 2.55))
      : 0
    for (const [p, axis, side] of spoilers)
      p.quaternion.setFromAxisAngle(axis, -side * liftDump)
    for (const l of lamps) {
      const t=(f.t||0)%1.13,flash=t<.052||(t>.141&&t<.193)
      l.scale.setScalar(flash?1.91:1)
      l.material.color.setHex(flash?0xf9fdff:l.position.x>0?0x35ffad:0xff1c20)
    }
  }
  return jet
}

// Draw the aircraft-specific service chart on demand. Retry keeps one
// source canvas. Both GPU users refer to one texture and releaseScene
// collects it through userData.grain exactly once per scene.
let cachedPlate44
function fitService44(kit,body,controls,parts){
  if(kit.width<2048)return
  const width=kit.width,key=kit.kind+':'+width
  for(const [mesh,part] of parts){
    const offset=part==='rudder'?[0,0,0]:mesh.position.toArray()
    const uv=serviceCoordinates44(mesh.geometry,part,offset,kit.kind)
    mesh.geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
    mesh.userData.surface44=part
  }
  if(typeof document==='undefined')return
  if(cachedPlate44?.key!==key){
    const sheet=document.createElement('canvas')
    sheet.width=width
    sheet.height=width/4
    servicePaint44(sheet.getContext('2d'),width,kit)
    cachedPlate44={key,sheet}
  }
  const map=new T.CanvasTexture(cachedPlate44.sheet)
  map.colorSpace=T.NoColorSpace
  map.name=kit.name+' • airfoil and powerplant PBR'
  map.anisotropy=width===4096?8:4
  serviceCoat44(body,map)
  serviceCoat44(controls,map)
}

// Closed cross sections have a rounded nose, a spar and a thin trailing
// edge. Rotate each station about its own hinge instead of stretching the
// tips by a fixed vertical offset regardless of local wing chord.
function flap44(at,l,r){
  const points=[],hinges=[]
  const stations=[l+.008,r-.008]
  const section=[[.721,-.153],[.737,-.118],[.797,-.122],[.936,-.147],[1,-.167],[1,-.184],[.79,-.223],[.734,-.198]]
  function push(side,edge){
    const x=stations[side],[t,y]=section[edge]
    points.push(...at(x,t,y))
    hinges.push(...at(x,.721,-.153))
  }
  for(let j=0;j<section.length;j++){
    const k=(j+1)%section.length
    push(0,j);push(1,j);push(1,k)
    push(1,k);push(0,k);push(0,j)
    if(j>0&&j<section.length-1){
      push(0,0);push(0,j);push(0,k)
      push(1,0);push(1,k);push(1,j)
    }
  }
  for(let j=0;j<5;j++){
    const x=3.45+j*1.82
    if(x<=l||x>=r)continue
    const rings=[[.715,-.278,.115],[.775,-.30,.137],[.939,-.28,.103],[1.015,-.24,.068],[1.079,-.222,.012]]
    const point=(station,k)=>{
      const [t,y,r]=rings[station],angle=k*Math.PI/4
      // Fairing rings are perpendicular to aircraft travel, not wing sweep.
      const a=at(x,t,y+Math.cos(angle)*r)
      a[0]+=Math.sin(angle)*r
      points.push(...a)
      hinges.push(...at(x,.721,-.153))
    }
    for(let n=1;n<rings.length;n++)for(let k=0;k<8;k++){
      point(n-1,k);point(n,k);point(n,k+1)
      point(n-1,k);point(n,k+1);point(n-1,k+1)
    }
  }
  const g=new T.BufferGeometry()
  const attr=new T.Float32BufferAttribute(points,3)
  g.setAttribute('position',attr)
  g.computeVertexNormals()
  function setTravel(amount,outer){
    const pitch=outer?amount*.52:Math.max(0,amount)*.58
    const c=Math.cos(pitch),s=Math.sin(pitch)
    const run=outer?0:.21*amount,drop=outer?0:.052*amount
    for(let i=0;i<points.length;i+=3){
      const y=points[i+1]-hinges[i+1],z=points[i+2]-hinges[i+2]
      attr.setY(i/3,hinges[i+1]+y*c-z*s-drop)
      attr.setZ(i/3,hinges[i+2]+y*s+z*c+run)
    }
    attr.needsUpdate=true
    g.computeVertexNormals()
    g.boundingSphere=null
  }
  return {g,setTravel}
}

// Continuous rounded sidewalls and two recessed tread channels. Reuse the
// original axle and rim meshes so touchdown still meets y=0 exactly.
function tyre44(radius,width,segments){
  const position=[],index=[]
  const profile=[
    [.54,-1],[.89,-.97],[1,-.67],[1,-.32],[.955,-.225],[1,-.156],
    [1,.156],[.955,.225],[1,.32],[1,.67],[.89,.97],[.54,1]
  ]
  for(let j=0;j<profile.length;j++){
    const [r,x]=profile[j]
    for(let i=0;i<segments;i++){
      const a=i*(2*Math.PI)/segments
      position.push(x*width*.5,Math.sin(a)*r*radius,Math.cos(a)*r*radius)
      if(j){
        const n=j*segments+i,k=j*segments+(i+1)%segments
        index.push(n-segments,n,k-segments,k-segments,n,k)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
