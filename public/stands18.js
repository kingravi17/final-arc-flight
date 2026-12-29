import { shadowSlopes37 } from './daylight37.js'
import * as T from './three.js'
import { random } from './flight.js'

// Match the local axes, row pitch and nose stops used by paintStands.
// The front wheel sits 14 m ahead of the aircraft origin.
function candidates(p, slots, rnd) {
  let angle = 0,
    longest = 0
  for (let i = 2; i < p.length; i += 2) {
    const dx = p[i] - p[i - 2],
      dz = p[i + 1] - p[i - 1]
    const sq = dx * dx + dz * dz
    if (sq > longest) {
      longest = sq
      angle = Math.atan2(dz, dx)
    }
  }
  const cs = Math.cos(angle),
    sn = Math.sin(angle)
  let lo = Infinity,
    hi = -Infinity,
    first = Infinity,
    last = -Infinity
  for (let i = 0; i < p.length; i += 2) {
    const u = p[i] * cs + p[i + 1] * sn
    const v = p[i + 1] * cs - p[i] * sn
    lo = Math.min(lo, u)
    hi = Math.max(hi, u)
    first = Math.min(first, v)
    last = Math.max(last, v)
  }
  if (hi - lo < 44 || last - first < 45) return
  const rows = Math.max(1, Math.floor((last - first) / 84))
  const pitch = (last - first) / rows
  const span = Math.min(27, pitch * 0.37)
  for (let row = 0; row < rows; row++)
    for (let u = lo + 23; u < hi - 16; u += 47) {
      const scale = 0.84 + rnd() * 0.19
      const v = first + pitch * (row + 0.5) - span + 6 + 14 * scale
      const x = cs * u - sn * v,
        z = sn * u + cs * v
      if (Math.abs(x) < 180 || Math.abs(x) > 1460 || z < -680 || z > 3040)
        continue
      const rank = Math.abs(x) * 1.25 + Math.abs(z - 650) * 0.51 + rnd() * 760
      slots.push({ x, z, rank, p, scale, angle, cs, sn })
    }
}

// A parking_position way is a lead-in, not the airframe's centre. Follow
// the final straight section to the nose-wheel stop. Reverse a way only
// when the last endpoint, rather than the first, connects to a taxi lane.
function mappedCandidates(m, slots, clear, rnd) {
  const lines = m.twin44?.lines
  if (!lines) return
  const aprons = m.osm.apron.map(p => {
    let l=Infinity, r=-Infinity, b=Infinity, t=-Infinity
    for (let i=0;i<p.length;i+=2) {
      l=Math.min(l,p[i]); r=Math.max(r,p[i])
      b=Math.min(b,p[i+1]); t=Math.max(t,p[i+1])
    }
    return {p,l,r,b,t}
  })
  for (const [type, way, , id] of lines) {
    if (type !== 'parking_position' || way.length < 4) continue
    const end = way.length - 2
    const reversed = !clear(way[end],way[end+1],8) && clear(way[0],way[1],8)
    const k = reversed ? 0 : end, step = reversed ? 2 : -2
    const X = way[k], Z = way[k+1]
    let j = k + step
    // Ignore tiny final kinks and unusably short marked positions.
    while (j >= 0 && j <= end && Math.hypot(X-way[j],Z-way[j+1]) < 14) j += step
    if (j < 0 || j > end) continue
    const angle = Math.atan2(X-way[j], way[j+1]-Z)
    const cs = Math.cos(angle), sn = Math.sin(angle)
    const scale = 0.84 + rnd()*0.19
    const x = X-14*scale*sn, z = Z+14*scale*cs
    if (Math.abs(x)<180 || Math.abs(x)>1460 || z < -680 || z > 3040) continue
    const apron = aprons.find(q => x>=q.l && x<=q.r && z>=q.b && z<=q.t && inside(q.p,x,z))
    if (!apron) continue
    const rank = Math.abs(x)*1.25 + Math.abs(z-650)*0.51 + rnd()*760
    slots.push({x,z,angle,cs,sn,scale,rank,p:apron.p,standId:id})
  }
}

function inside(p, x, z) {
  let ok = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if (
      p[i + 1] > z !== p[j + 1] > z &&
      x < p[i] + ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1])
    )
      ok = !ok
  return ok
}

function clearLanes(taxi) {
  const grid = new Map()
  for (const p of taxi)
    for (let i = 2; i < p.length; i += 2) {
      const x = p[i - 2],
        z = p[i - 1],
        dx = p[i] - x,
        dz = p[i + 1] - z
      if (Math.min(x, p[i]) > 1510 || Math.max(x, p[i]) < -1510) continue
      const segment = { x, z, dx, dz, sq: dx * dx + dz * dz || 1 }
      for (
        let a = Math.floor((Math.min(x, p[i]) - 40) / 90);
        a <= Math.floor((Math.max(x, p[i]) + 40) / 90);
        a++
      )
        for (
          let b = Math.floor((Math.min(z, p[i + 1]) - 40) / 90);
          b <= Math.floor((Math.max(z, p[i + 1]) + 40) / 90);
          b++
        ) {
          const key = a + b * 512
          if (!grid.has(key)) grid.set(key, [])
          grid.get(key).push(segment)
        }
    }
  return (x, z, radius) => {
    const group = grid.get(Math.floor(x / 90) + Math.floor(z / 90) * 512)
    if (!group) return true
    for (const p of group) {
      const a = x - p.x,
        b = z - p.z,
        t = Math.min(1, Math.max(0, (a * p.dx + b * p.dz) / p.sq))
      if ((a - t * p.dx) ** 2 + (b - t * p.dz) ** 2 < radius ** 2) return false
    }
    return true
  }
}

// Build a common airframe and a separately tinted tail and engine set.
// Local +v runs from the nose to the empennage.
function model() {
  const shell = [],
    paint = []
  const white = 0xf1f1ea,
    silver = 0xb8c3cc,
    ink = 0x233441,
    rubber = 0x1e2427
  function face(a, b, c, d, col) {
    const out = col === null ? paint : shell
    for (const q of [a, b, c, a, c, d]) out.push([q, col])
  }
  function box(x, y, v, w, h, l, col) {
    const q = (i, j, k) => [x + (i * w) / 2, y + (j * h) / 2, v + (k * l) / 2]
    for (const s of [-1, 1]) {
      face(q(s, 1, 1), q(s, -1, 1), q(s, -1, -1), q(s, 1, -1), col)
      face(q(1, s, 1), q(-1, s, 1), q(-1, s, -1), q(1, s, -1), col)
      face(q(1, 1, s), q(-1, 1, s), q(-1, -1, s), q(1, -1, s), col)
    }
  }
  function tube(x, y, rings, n) {
    const at = ([v, r, dy], a) => [
      x + r * Math.sin((a * 2 * Math.PI) / n),
      y + dy + r * Math.cos((a * 2 * Math.PI) / n),
      v,
    ]
    for (let i = 1; i < rings.length; i++)
      for (let k = 0; k < n; k++) {
        const a = rings[i - 1],
          b = rings[i]
        face(at(a, k), at(a, k + 1), at(b, k + 1), at(b, k), b[3])
      }
  }
  tube(
    0,
    4.25,
    [
      [-18.8, 0, -0.45],
      [-18, 0.98, -0.38, white],
      [-16.3, 1.7, -0.16, white],
      [-13.9, 2.05, 0, white],
      [10, 2.05, 0, white],
      [14, 1.6, 0.25, white],
      [18, 0.65, 0.86, silver],
      [19, 0, 0.95, ink],
    ],
    12,
  )
  face([0, 5.6, 9], [0, 11.7, 15.8], [0, 11.7, 18.6], [0, 5, 17.6], null)

  for (const s of [-1, 1]) {
    face(
      [s * 1.6, 3.4, -4.3],
      [s * 17.7, 4.35, 4.2],
      [s * 17.7, 4.35, 5.7],
      [s * 1.6, 3.45, 4.1],
      silver,
    )
    face(
      [s * 17.7, 4.35, 4.2],
      [s * 18.25, 5.9, 5],
      [s * 18.25, 5.9, 5.8],
      [s * 17.7, 4.35, 5.7],
      null,
    )
    face(
      [s * 0.6, 5, 12],
      [s * 6.7, 5.75, 16.7],
      [s * 6.7, 5.75, 18],
      [s * 0.6, 5, 16.1],
      silver,
    )
    face(
      [s * 0.035, 5.45, 9],
      [s * 0.035, 5.45, 16.6],
      [s * 1.76, 3.75, 13],
      [s * 2.08, 3.75, 7],
      null,
    )
    face(
      [s * 0.04, 10.45, 14.5],
      [s * 0.04, 11.2, 15.42],
      [s * 0.04, 11.2, 18.46],
      [s * 0.04, 10.45, 18.36],
      white,
    )
    face(
      [0, 4.75, -18],
      [s * 1.52, 4.84, -16.1],
      [s * 1.46, 5.42, -15.65],
      [0, 5.4, -17.37],
      ink,
    )
    for (let i = 0; i < 25; i++) {
      const v = -12 + i * 0.91
      face(
        [s * 2.03, 4.64, v],
        [s * 2.03, 4.64, v + 0.43],
        [s * 1.94, 5.12, v + 0.43],
        [s * 1.94, 5.12, v],
        ink,
      )
    }
    box(s * 5.6, 3.33, -1.5, 0.54, 1.2, 3, silver)
    tube(
      s * 5.6,
      2.26,
      [
        [-4.2, 0, 0],
        [-4.2, 1, 0, ink],
        [-4.18, 1.2, 0, silver],
        [-3.86, 1.25, 0, silver],
        [-0.62, 1.04, 0, null],
        [0.2, 0.72, 0, ink],
        [0.2, 0, 0, rubber],
      ],
      8,
    )
    box(s * 3.65, 1.78, 2, 0.24, 2.7, 0.26, silver)
    box(s * 3.65, 0.54, 2, 0.97, 1.07, 1.11, rubber)
  }
  box(0, 1.6, -14, 0.22, 2.2, 0.25, silver)
  box(0, 0.4, -14, 0.6, 0.8, 0.85, rubber)
  function geometry(data) {
    const geo = new T.BufferGeometry()
    const points = [],
      colors = [],
      tint = new T.Color()
    for (const [[x, y, v], col] of data) {
      points.push(x, y, -v)
      if (col !== null) colors.push(...tint.setHex(col).toArray())
    }
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    if (colors.length)
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    return geo
  }
  return [geometry(shell), geometry(paint)]
}

export function parkedStands(c, scene, safe, boxes, contact) {
  const m = c.geo
  if (c.overflight || !m.osm.apron.length) return
  const rnd = random(2271 + c.a.len)
  const slots = [],
    occupied = []
  const clear = clearLanes(m.osm.taxi)
  mappedCandidates(m, slots, clear, rnd)
  const cutouts = new Map()
  for (const [kind, p, , holes] of m.twin44?.pavement || [])
    if (kind==='apron' && holes?.length) cutouts.set(p, holes)
  const limit = typeof innerWidth === 'number' && innerWidth < 800 ? 14 : 42
  // Run all the same clearance and grade checks on real and fallback
  // stands. Only fill from procedural positions on sparsely mapped sites.
  for (const mapped of [true, false]) {
    if (!mapped) {
      if (occupied.length >= 4) break
      slots.length = 0
      for (const p of m.osm.apron) candidates(p, slots, rnd)
    }
    place: for (const o of slots.sort((a, b) => a.rank - b.rank)) {
      const { x, z, cs, sn, p } = o
      if (
        !safe(x, z, 135) ||
        !clear(x, z, 16 + 20 * o.scale) ||
        occupied.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < 44 ** 2)
      )
        continue
      const y = m.altitude(x, z)
      // Some terminals sit beyond the flattened runway terrain. Match
      // the local apron grade, rejecting banks and uneven sites.
      const dx = (m.altitude(x + 18, z) - m.altitude(x - 18, z)) / 36
      const dz = (m.altitude(x, z + 18) - m.altitude(x, z - 18)) / 36
      if (Math.hypot(dx, dz) > 0.032) continue
      for (const u of [-18, -9, 0, 9, 18])
        for (const v of [-20, -10, 0, 10, 20]) {
          const X = x + cs * u - sn * v,
            Z = z + sn * u + cs * v
          if (
            !inside(p, X, Z) ||
            cutouts.get(p)?.some(hole => inside(hole, X, Z)) ||
            m.ground(X, Z) === 7 ||
            m.roof(X, Z) > y ||
            Math.abs(m.altitude(X, Z) - y - (X - x) * dx - (Z - z) * dz) > 0.19
          )
            continue place
          // Keep the main observation terminal and its active forecourt clear.
          if (
            scene.userData.apron &&
            m.roof(X + scene.userData.apron.side * 32, Z) > y
          )
            continue place
        }
      if (!mapped && occupied.length && rnd() < 0.29) continue
      occupied.push({ ...o, y, dx, dz })
      if (occupied.length >= limit) break
    }
  }
  if (!occupied.length) return
  // Metadata only. The renderer batches moving support vehicles after
  // these aircraft and their fixed baggage trains have all been placed.
  scene.userData.standService=[]
  const [shell, paint] = model()
  const mesh = (geometry, vertexColors) =>
    new T.InstancedMesh(
      geometry,
      new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors }),
      occupied.length,
    )
  const jets = mesh(shell, true),
    livery = mesh(paint, false)
  jets.name = 'Parked jets'
  jets.userData.standIds = occupied.map(o => o.standId || null)
  scene.add(jets, livery)
  if(typeof document!=='undefined')jets.add(standShade(c,occupied))
  const now = new T.Object3D()
  const palette = [
    0x194687, 0xd33134, 0x089086, 0x802546, 0xe9721b, 0x1c375c, 0x3885be,
  ]
  const g = contact
  g.save()
  g.globalCompositeOperation = 'lighter'
  const vertical = new T.Vector3(0, 1, 0)
  const grade = new T.Quaternion()
  occupied.forEach(({ x, z, y, scale, angle, cs, sn, dx, dz }, i) => {
    now.position.set(x, y + 0.06, -z)
    now.rotation.set(0, angle, 0)
    grade.setFromUnitVectors(vertical, new T.Vector3(-dx, 1, dz).normalize())
    now.quaternion.premultiply(grade)
    now.scale.setScalar(scale)
    now.updateMatrix()
    jets.setMatrixAt(i, now.matrix)
    livery.setMatrixAt(i, now.matrix)
    livery.setColorAt(
      i,
      new T.Color(palette[Math.floor(rnd() * palette.length)]),
    )
    g.save()
    g.translate(x, z)
    g.rotate(angle)
    g.scale(scale, scale)
    // Add only green to the packed shadow channel. Existing stop bars
    // and the apron material keep their original blue and red channels.
    g.fillStyle = '#008b00'
    g.beginPath()
    for (const s of [-1, 1]) {
      g.moveTo(0, -5)
      g.lineTo(s * 18, 4)
      g.lineTo(s * 18, 6.6)
      g.lineTo(0, 4)
      g.lineTo(0, 12)
      g.lineTo(s * 7, 16)
      g.lineTo(s * 7, 18)
      g.lineTo(0, 16)
      g.closePath()
    }
    g.fill()
    g.fillStyle = '#00bc00'
    g.fillRect(-2.65, -17, 5.3, 35)
    const add = (u, v, h, w, l, d, col) =>
      boxes.push([
        x + scale * (cs * u - sn * v),
        z + scale * (sn * u + cs * v),
        y + (h + dx * (cs * u - sn * v) + dz * (sn * u + cs * v)) * scale,
        w * scale,
        l * scale,
        d * scale,
        col,
        angle,
      ])
    const cargo=rnd()<.76
    const side = cargo ? (rnd() > 0.5 ? 1 : -1) : i%2 ? 1 : -1
    if (scene.userData.standService.length < (limit===14 ? 7 : 17) && i%4!==3)
      scene.userData.standService.push({x,z,y,scale,angle,cs,sn,dx,dz,serviceSide:-side})
    if(cargo){
      const u = side * 7.7
      for (let k = 0; k < 3; k++) {
        const v = -17 + 3.35 * k
        add(u, v, 0.1, 1.5, 0.48, 2.5, 0x28323a)
        add(u, v, 0.55, 1.78, k ? 1.24 : 0.8, 2.46, k ? 0xb9bfc1 : 0xeeb536)
        if (!k) add(u, v, 1.35, 1.56, 0.78, 1.28, 0x344158)
        g.fillRect(u - 1.2, v - 1.42, 2.4, 3.06)
      }
    }
    g.restore()
  })
  g.restore()
}

// The coarse airport texture still anchors distant stands. This single
// transparent batch adds local tyre contact and projected airframe shade
// at sub-metre resolution. Nothing is rendered into a shadow map per frame.
function standShade(c,slots){
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=256
  const g=canvas.getContext('2d')
  g.scale(256/48,256/48)
  g.translate(24,24)
  const spot=(x,z,w,d,opacity)=>{
    g.save()
    g.translate(x,z)
    g.scale(w,d)
    const gradient=g.createRadialGradient(0,0,0,0,0,1)
    for(const [r,a] of [[0,1],[.26,.87],[.64,.31],[1,0]])
      gradient.addColorStop(r,'rgba(7,12,20,'+opacity*a+')')
    g.fillStyle=gradient
    g.fillRect(-1,-1,2,2)
    g.restore()
  }
  // Local axes and contact points match the model above.
  spot(0,0,5.8,21,.53)
  spot(0,2,19,5.6,.29)
  spot(0,-14,1.65,1.35,.86)
  for(const s of [-1,1]){
    spot(s*3.65,2,2.1,1.8,.88)
    spot(s*5.6,-2,2.85,4.25,.6)
  }
  g.translate(48,0)
  const cast=c.time==='Night'?.14:c.vis==='Fog'?.19:c.vis==='Haze'?.36:.48
  g.globalAlpha=cast
  g.filter='blur(2.5px)'
  g.fillStyle='#0b1624'
  g.beginPath()
  g.moveTo(0,-18.8)
  const half=[[1.9,-15],[2,-4.3],[4.3,-3],[4.3,-4.2],[6.9,-4.2],
    [6.9,-1.5],[17.8,4.2],[17.8,5.7],[2,4.1],[1.7,12],[6.7,16.7],
    [6.7,18],[1,16.1],[0,19]]
  for(const [u,v] of half)g.lineTo(u,v)
  for(const [u,v] of half.reverse())g.lineTo(-u,v)
  g.closePath()
  g.fill()
  const slope=shadowSlopes37(c)
  const xyz=[],uv=[],indices=[]
  for(const o of slots)for(const layer of [0,1]){
    const base=xyz.length/3
    // Interpolate a short grid over the site's actual apron grade.
    for(let iz=0;iz<=4;iz++)for(let ix=0;ix<=4;ix++){
      const u=(ix-2)*12*o.scale,v=(iz-2)*12*o.scale
      const h=layer*3.65*o.scale
      const x=o.x+o.cs*u-o.sn*v+h*slope.east
      const z=o.z+o.sn*u+o.cs*v+h*slope.forward
      xyz.push(x,c.geo.altitude(x,z)+.17,-z)
      uv.push((ix/4+layer)/2,1-iz/4)
      if(ix<4&&iz<4){
        const k=base+ix+5*iz
        indices.push(k,k+1,k+5,k+1,k+6,k+5)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const shade=new T.Mesh(geometry,new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,polygonOffset:true,
    polygonOffsetFactor:-1,polygonOffsetUnits:-2
  }))
  shade.name='Stand contact and projected shadows'
  return shade
}
