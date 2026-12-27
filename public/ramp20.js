import * as T from './three.js'

// A clockwise access circuit strictly inside the 89 × 55 m apron. Equal
// distances in simulation time, including on both U-turns. Three vehicles
// share a dispatch clock, so a boarding stop cannot cause a rear-end collision.
const R = 7,
  L = 32,
  arc = Math.PI * R
export const circuit = 2 * (L + arc)
export function lane(distance) {
  let s = ((distance % circuit) + circuit) % circuit
  if (s < L) return { x: -29 + s, z: 13, yaw: 0 }
  if (s < L + arc) {
    const a = (s - L) / R
    return { x: 3 + R * Math.sin(a), z: 20 - R * Math.cos(a), yaw: -a }
  }
  if (s < 2 * L + arc) return { x: 3 - (s - L - arc), z: 27, yaw: -Math.PI }
  const a = (s - 2 * L - arc) / R
  return {
    x: -29 - R * Math.sin(a),
    z: 20 + R * Math.cos(a),
    yaw: -Math.PI - a,
  }
}
export function dispatchTime(t) {
  // Every 42 seconds the shuttle brakes, stops, and pulls away from the stand.
  const u = t % 42
  const d =
    u < 4
      ? 0
      : u < 7
        ? (u - 4) ** 2 / 6
        : u < 39
          ? u - 5.5
          : 35 - (42 - u) ** 2 / 6
  return 24 + (circuit * d) / 35
}
export function positionVehicle(vehicle, d) {
  const p = lane(d)
  vehicle.position.set(p.x, 0, p.z)
  vehicle.rotation.y = p.yaw
}
export function cartTrain(parts, t) {
  const d = dispatchTime(t) + (2 * circuit) / 3
  for (let i = 0; i < parts.length; i++) {
    const p = lane(d - i * 3),
      q = lane(d - i * 3 - 1.4),
      r = lane(d - i * 3 + 1.4)
    parts[i].position.set(p.x, 0, p.z)
    parts[i].rotation.y = -Math.atan2(r.z - q.z, r.x - q.x)
  }
}

// Preserve rounded bodies, hoses and axles while reducing the mesh, tire and
// hub draws to one per vehicle. Source geometry owns its final local pose.
export function bake(
  components,
  material = new T.MeshPhongMaterial({
    vertexColors: true,
    shininess: 25,
    side: T.DoubleSide,
  }),
) {
  const points = [],
    normals = [],
    colors = [],
    col = new T.Color()
  for (const [geo, hex] of components) {
    const a = geo.getAttribute('position'),
      b = geo.getAttribute('normal'),
      idx = geo.index
    col.setHex(hex)
    for (let k = 0; k < (idx ? idx.count : a.count); k++) {
      const j = idx ? idx.getX(k) : k
      points.push(a.getX(j), a.getY(j), a.getZ(j))
      normals.push(b.getX(j), b.getY(j), b.getZ(j))
      colors.push(col.r, col.g, col.b)
    }
    geo.dispose()
  }
  const geo = new T.BufferGeometry()
  for (const [name, v] of [
    ['position', points],
    ['normal', normals],
    ['color', colors],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(v, 3))
  return new T.Mesh(geo, material)
}

// A commuter jet being turned around at Gate 09, with a live passenger
// stair and hold conveyor. Coordinates in local metres, nose toward glass.
export function boarding(root, c, texture) {
  const body = [],
    white = 0xf1f3ee,
    slate = 0x29384a,
    steel = 0xb2bec5,
    ink = 0x101e2d
  const seed = [...c.a.id].reduce((v, q) => v * 31 + q.charCodeAt(0), 0)
  const stripe = [0x197486, 0x24549c, 0xa32942, 0x307761, 0x623992][seed % 5]
  const gold = 0xfab23d
  const shape = (g, x, y, z, col) =>
    body.push([g.translate(26 + x, y, 27 + z), col])
  const block = (x, y, z, w, h, d, col, a = 0) =>
    shape(new T.BoxGeometry(w, h, d).rotateZ(a), x, y, z, col)
  const beam = (x, y, z, u, v, w, r, col) => {
    const delta = new T.Vector3(u - x, v - y, w - z)
    const g = new T.CylinderGeometry(r, r, delta.length(), 7)
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        delta.normalize(),
      ),
    )
    shape(g, (x + u) / 2, (y + v) / 2, (z + w) / 2, col)
  }
  const byColor = new Map()
  function face(a, b, d, e, col) {
    let triangles = byColor.get(col)
    if (!triangles) byColor.set(col, (triangles = []))
    triangles.push(...a, ...b, ...d, ...a, ...d, ...e)
  }
  const y = 2.74
  // Smooth multi-section pressure hull, swept windscreen and dark belly.
  const rings = [
    [-9.05, 0.06, -0.44],
    [-8.92, 0.39, -0.4],
    [-8.55, 0.69, -0.34],
    [-8.1, 0.92, -0.24],
    [-7.55, 1.05, -0.11],
    [-6.85, 1.19, 0],
    [-5.5, 1.21, 0],
    [4.5, 1.21, 0],
    [5.8, 1.06, 0.12],
    [7.5, 0.63, 0.44],
    [8.86, 0.12, 0.69],
  ]
  for (let j = 1; j < rings.length; j++) {
    const [a, r, p] = rings[j - 1],
      [b, u, q] = rings[j]
    // The side colour bands correspond to two actual rows of the hull.
    const row = (z, w, h, i) => [
      w * Math.sin((i * Math.PI) / 12),
      y + h + w * Math.cos((i * Math.PI) / 12),
      z,
    ]
    for (let i = 0; i < 24; i++) {
      const k = Math.min(i, 23 - i)
      const col = k === 6 ? stripe : k === 7 ? gold : k >= 8 ? steel : white
      face(
        row(a, r, p, i),
        row(a, r, p, i + 1),
        row(b, u, q, i + 1),
        row(b, u, q, i),
        col,
      )
    }
  }
  const wheel = (x, r, z) => {
    shape(
      new T.CylinderGeometry(r, r, 0.29, 14).rotateZ(Math.PI / 2),
      x,
      r,
      z,
      0x161c21,
    )
    shape(
      new T.CylinderGeometry(0.49 * r, 0.49 * r, 0.32, 12).rotateZ(Math.PI / 2),
      x,
      r,
      z,
      steel,
    )
  }
  beam(0, 0.3, -6.16, 0, 1.79, -6.16, 0.094, steel)
  for (const s of [-1, 1]) {
    wheel(s * 0.155, 0.31, -6.16)
    face(
      [0.05 * s, 2.98, -8.52],
      [0.77 * s, 2.97, -8.02],
      [0.87 * s, 3.46, -7.37],
      [s * 0.07, 3.47, -7.65],
      ink,
    )
    face(
      [0.81 * s, 2.98, -8.0],
      [1.19 * s, 3.02, -6.73],
      [1.03 * s, 3.49, -6.76],
      [0.9 * s, 3.46, -7.32],
      ink,
    )
    for (let i = 0; i < 12; i++)
      shape(
        new T.SphereGeometry(1, 7, 5).scale(0.065, 0.195, 0.155),
        s * 1.153,
        3.14,
        -4.74 + i * 0.72,
        ink,
      )
    for (const k of [-1, 1]) wheel(2.02 * s + k * 0.16, 0.42, 0.63)
    beam(s * 2.02, 0.42, 0.63, s * 1.84, 1.94, 0.63, 0.12, steel)
    const wing = (a, b, z, l, h, d, col) => {
      const A = [s * a, h, z],
        B = [s * b, d, l],
        C = [s * b, d, l + (a > 7 ? 0.61 : 0.91)],
        D = [s * a, h, z + (a > 7 ? 1 : 3.25)]
      face(A, B, C, D, col)
      const lower = (p) => [p[0], p[1] - 0.112, p[2]]
      for (const [start, end] of [
        [A, B],
        [B, C],
        [C, D],
      ])
        face(start, end, lower(end), lower(start), steel)
      face(lower(A), lower(B), lower(C), lower(D), 0x919da3)
    }
    wing(0.77, 8.91, -1.44, 2.18, 1.94, 2.73, 0xd1dbde)
    wing(8.91, 9.45, 2.18, 2.84, 2.73, 3.89, stripe)
    beam(s * 0.97, 1.97, -1.34, s * 8.91, 2.76, 2.18, 0.073, steel)
    for (let j = 0; j < 3; j++)
      beam(
        s * (3 + 1.67 * j),
        2.03 + 0.17 * j,
        0.26 + j * 0.45,
        s * (3 + 1.67 * j),
        2.03 + 0.17 * j,
        2.5 + 0.28 * j,
        0.078,
        slate,
      )
    // Nacelles and dark recessed bypass inlets at the rear of the body.
    block(1.32 * s, 3.06, 5.24, 1.06, 0.18, 1.3, steel)
    const nacelle = (z, r1, r2, d, col) =>
      shape(
        new T.CylinderGeometry(r1, r2, d, 18).rotateX(Math.PI / 2),
        s * 2.02,
        3.24,
        z,
        col,
      )
    nacelle(5.29, 0.48, 0.705, 2.47, stripe)
    nacelle(4.02, 0.72, 0.67, 0.22, steel)
    nacelle(3.9, 0.594, 0.593, 0.02, ink)
    nacelle(3.86, 0.14, 0.018, 0.18, steel)
    nacelle(6.66, 0.33, 0.47, 0.31, slate)
    const x = 0.079 * s
    face(
      [x, 3.68, 5.56],
      [x, 6.62, 7.59],
      [x, 6.62, 8.75],
      [x, 3.46, 8.49],
      stripe,
    )
    face(
      [x * 1.05, 4.4, 6.11],
      [x * 1.05, 5.65, 7.15],
      [x * 1.05, 6.22, 8.67],
      [x * 1.05, 5.78, 8.66],
      gold,
    )
    face(
      [0, 6.64, 7.24],
      [3.28 * s, 6.66, 8.95],
      [3.28 * s, 6.66, 9.61],
      [0, 6.64, 8.91],
      white,
    )
    beam(0, 6.62, 7.24, 3.28 * s, 6.64, 8.95, 0.046, steel)
  }
  // Open stair, handrails, non-slip treads and luggage belt.
  block(-1.15, 2.72, -5.71, 0.22, 1.84, 1.15, ink)
  block(-1.22, 2.68, -4.47, 0.14, 1.85, 1.08, white)
  block(-1.303, 3.15, -4.52, 0.03, 0.35, 0.27, ink)
  block(-1.59, 1.74, -5.71, 0.89, 0.16, 1.26, steel)
  for (let i = 0; i < 10; i++)
    block(-5.34 + 0.35 * i, 0.1 + 0.18 * i, -5.71, 0.365, 0.17, 1.27, white)
  for (const s of [-1, 1]) {
    const z = -5.71 + s * 0.612
    for (let i = 0; i <= 3; i++)
      beam(
        -5.36 + 1.13 * i,
        0.1 + 0.545 * i,
        z,
        -5.36 + 1.13 * i,
        1.13 + 0.545 * i,
        z,
        0.033,
        steel,
      )
    beam(-5.36, 1.13, z, -1.97, 2.765, z, 0.058, stripe)
    beam(-1.97, 2.765, z, -1.18, 2.765, z, 0.058, stripe)
    beam(-5.36, 0.12, z, -1.97, 1.77, z, 0.089, steel)
    for (const x of [-4.57, -2.17]) wheel(x, 0.23, 4.22 + s * 0.68)
    beam(
      -6.86,
      0.71,
      4.22 + s * 0.515,
      -0.92,
      2.19,
      4.22 + s * 0.515,
      0.065,
      gold,
    )
  }
  block(-1.16, 2.49, 4.22, 0.2, 1.14, 1.26, ink)
  block(-3.8, 1.24, 4.22, 6.23, 0.25, 1.16, slate, 0.245)
  block(-3.34, 0.55, 4.22, 3.74, 0.67, 1.28, gold)
  beam(-4.76, 0.65, 4.22, -2.36, 1.54, 4.22, 0.084, steel)
  for (const q of [-1, 1]) {
    const z = q > 0 ? 4.2 : -5.72
    for (const x of [-8.6, -11.1]) {
      block(x, 0.37, z, 2.25, 0.38, 1.34, slate)
      block(x, 0.95, z, 2.14, 0.93, 1.32, 0xc4cbd1)
      block(x, 1.437, z, 2.22, 0.105, 1.37, q > 0 ? gold : stripe)
      for (const k of [-1, 1]) {
        block(x + 0.787 * k, 0.975, z, 0.045, 0.82, 1.343, slate)
        block(x + 1.082 * k, 0.972, z, 0.055, 0.07, 1.286, steel)
        block(x, 0.72, z + 0.666 * k, 1.54, 0.14, 0.04, 0x667580)
        block(x + 0.786 * k, 1.495, z, 0.06, 0.012, 1.34, slate)
        block(x, 1.14, z + k * 0.67, 0.68, 0.205, 0.04, ink)
        block(x - 0.64, 1.14, z + k * 0.67, 0.12, 0.205, 0.038, gold)
      }
      for (const k of [-1, 1])
        for (const f of [-1, 1])
          shape(
            new T.CylinderGeometry(0.225, 0.225, 0.19, 9).rotateX(Math.PI / 2),
            x + f * 0.74,
            0.23,
            z + k * 0.6,
            ink,
          )
    }
  }
  // Keep the path to the left cabin door clear of loaded carts.
  for (const [x, z] of [
    [-10, 3],
    [-10.8, 5.6],
    [-6.32, -7.54],
    [-5.5, 6.11],
    [2, -9],
    [-2, -9],
    [10.37, 3.15],
  ]) {
    block(x, 0.085, z, 0.55, 0.098, 0.55, slate)
    shape(new T.CylinderGeometry(0.045, 0.22, 0.63, 9), x, 0.45, z, 0xff6521)
    shape(new T.CylinderGeometry(0.103, 0.135, 0.116, 9), x, 0.49, z, white)
  }
  for (const [hex, arr] of byColor) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(arr, 3))
    g.computeVertexNormals()
    shape(g, 0, 0, 0, hex)
  }
  const frame = bake(body)
  if (c.time === 'Night') {
    frame.material.emissive.setHex(0x403728)
    frame.material.emissiveIntensity = 0.23
  }
  frame.name = 'Gate 09 · Commuter turnaround'
  root.add(frame)
  // A station code painted on the fuselage, legible from both observation points.
  const sign = texture(512, 128, (g) => {
    g.fillStyle = '#f9f7ed'
    g.font = 'bold 76px Arial'
    g.fillText(c.a.id + '   •   ARC', 23, 100, 466)
  })
  const title = new T.Mesh(
    new T.PlaneGeometry(3.08, 0.29),
    new T.MeshBasicMaterial({
      map: sign,
      transparent: true,
      depthWrite: false,
    }),
  )
  title.position.set(24.741, 2.586, 24.63)
  title.rotation.y = -Math.PI / 2
  root.add(title)
  const lights = []
  const add = (target, x, y, z, w, h, d, hex, a = 0) =>
    target.push([26 + x, y, 27 + z, w, h, d, hex, a])
  for (const k of [-1, 1]) {
    add(
      lights,
      9.45 * k,
      3.93,
      3.18,
      0.126,
      0.13,
      0.24,
      k < 0 ? 0xf33115 : 0x23c869,
    )
    add(lights, -5.33, 1.13, -5.71 + 0.62 * k, 0.096, 0.089, 0.099, 0xffde9f)
  }
  // Photometric pool under the wing, without adding a shadow pass or
  // switching lights on and off in the renderer when the pilot looks away.
  if (c.time !== 'Day') {
    const map = texture(128, 128, (g, w, h) => {
      const a = g.createRadialGradient(64, 64, 2, 64, 64, 64)
      a.addColorStop(0, '#ffeec1')
      a.addColorStop(0.45, '#f5dea486')
      a.addColorStop(1, '#f8dc9200')
      g.fillStyle = a
      g.fillRect(0, 0, w, h)
    })
    const pool = new T.Mesh(
      new T.PlaneGeometry(23, 22).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        opacity: c.time === 'Night' ? 0.22 : 0.09,
      }),
    )
    pool.position.set(22.5, 0.052, 25)
    pool.renderOrder = -1
    root.add(pool)
  }
  const obj = new T.Object3D(),
    color = new T.Color()
  function batches(geo, mat, n) {
    const m = new T.InstancedMesh(geo, mat, n)
    m.frustumCulled = false
    root.add(m)
    return m
  }
  function place(m, i, x, y, z, w, h, d, hex, a = 0, heading = 0) {
    obj.position.set(x, y, z)
    obj.rotation.set(0, heading, a)
    obj.scale.set(w, h, d)
    obj.updateMatrix()
    m.setMatrixAt(i, obj.matrix)
    if (hex !== undefined) m.setColorAt(i, color.setHex(hex))
  }
  const lamps = batches(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial(),
    lights.length,
  )
  lights.forEach((q, i) => place(lamps, i, ...q))
  const bags = batches(
    new T.RoundedBoxGeometry(1, 1, 1, 1, 0.13),
    new T.MeshLambertMaterial(),
    5,
  )
  const people = batches(
    new T.SphereGeometry(1, 7, 5),
    new T.MeshLambertMaterial(),
    8 * 32,
  )
  const shade = batches(
    new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0x0f1620,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
    14,
  )
  const tones = [0x173a61, 0x893941, 0xe5bb64, 0x5c6551, 0x224c52]
  const dark = [0x704731, 0xc27f51, 0xffd9bb, 0x956141]
  const shadows = [
    [26, 27, 1.74, 9.4],
    [26, 28.5, 8.6, 1.22],
    [22.3, 31.1, 3.4, 0.79],
    [22.5, 21.3, 2.31, 0.73],
    [16.2, 31.2, 2.92, 0.87],
    [16.2, 21.25, 2.92, 0.87],
  ]
  shadows.forEach(([x, z, w, d], i) => place(shade, i, x, 0.054, z, w, 1, d))
  let first = true
  return (near, t) => {
    lamps.visible = bags.visible = people.visible = shade.visible = near
    if (!near) return
    let k = 0,
      h = shadows.length
    let facing = 0
    const part = (x, y, z, w, l, d, col, a) =>
      place(people, k++, x, y, z, w, l, d, first ? col : undefined, a, facing)
    for (let i = 0; i < 5; i++) {
      const u = (t * 0.123 + i * 0.2) % 1
      place(
        bags,
        i,
        19.14 + 5.99 * u,
        0.824 + 1.496 * u,
        31.22,
        0.692,
        0.38,
        0.56,
        first ? tones[i] : undefined,
        0.245,
      )
    }
    for (let i = 0; i < 8; i++) {
      const crew = i > 4
      const u = (t * 0.08 + i * 0.2) % 1
      // Queue exits the marked walkway, turns and climbs the passenger steps.
      const x = crew
        ? [18.36, 21.23, 22.34][i - 5]
        : 20.13 + Math.max(0, u - 0.615) * 13.2
      const z = crew
        ? [30.1, 19.26, 32.61][i - 5]
        : Math.min(21.28, 13.23 + u * 13.09)
      const y = crew
        ? 0.055
        : Math.max(0.05, Math.min(1.82, 0.05 + (x - 20.42) * 0.509))
      const size = crew
        ? 1
        : (0.92 + (i % 3) * 0.037) * Math.min(1, u * 47, (1 - u) * 45)
      const cycle = t * 5.7 + i
      const face = dark[i % 4],
        top = crew ? (i % 2 ? 0xff641b : 0xe7eb42) : tones[i]
      place(shade, h++, x, 0.055, z, 0.34 * size, 1, 0.39 * size)
      facing = crew
        ? [-1.1, -0.86, 1.41][i - 5]
        : Math.max(-Math.PI / 2, Math.min(0, (u - 0.635) * 36))
      const directionX = Math.cos(facing),
        directionZ = -Math.sin(facing)
      const joint = (dy, w, l, d, col, a = 0, dz = 0, dx = 0) =>
        part(
          x + (directionX * dx - directionZ * dz) * size,
          y + dy * size,
          z + (directionZ * dx + directionX * dz) * size,
          w * size,
          l * size,
          d * size,
          col,
          a,
        )
      const width = 0.92 + (i % 3) * 0.06
      const hip = crew ? 0.923 : 0.917 + 0.018 * Math.sin(cycle * 2)
      const jacket = i % 2 ? 0x242d3c : 0x483b35
      const hair = [0x34241e, 0x241e25, 0x75533d, 0x292124, 0x482e22][i % 5]
      const climb = crew
        ? 0
        : Math.min(1, Math.max(0, (x - 20.35) * 4), Math.max(0, (24.4 - x) * 4))
      const lean = climb * 0.055,
        back = i === 0 || i === 3
      joint(hip, 0.136, 0.147, 0.171, jacket)
      joint(hip + 0.28, 0.14, 0.256, 0.204 * width, top, -lean, 0, 0.024 + lean)
      joint(hip + 0.114, 0.136, 0.189, 0.169 * width, top, 0, 0, 0.016 + lean)
      joint(hip + 0.516, 0.069, 0.106, 0.067, face, 0, 0, 0.037 + lean)
      joint(hip + 0.654, 0.111, 0.138, 0.102, face, 0, 0, 0.056 + lean)
      joint(hip + 0.721, 0.107, 0.09, 0.105, hair, 0, 0, 0.043 + lean)
      joint(hip + 0.669, 0.065, 0.103, 0.101, hair, 0, 0, -0.018 + lean)
      if (crew) {
        joint(hip + 0.746, 0.119, 0.076, 0.12, white, 0, 0, 0.051)
        joint(hip + 0.736, 0.085, 0.017, 0.107, white, 0, 0, 0.139)
        joint(hip + 0.174, 0.151, 0.028, 0.198, white, 0, 0, 0.015)
        joint(hip + 0.252, 0.153, 0.024, 0.207, white, 0, 0, 0.023)
      } else if (back) {
        joint(hip + 0.245, 0.111, 0.221, 0.157, ink, 0, 0, -0.155 + lean)
        joint(hip + 0.183, 0.064, 0.105, 0.114, slate, 0, 0, -0.225 + lean)
      } else if (i === 1) {
        joint(hip + 0.579, 0.063, 0.169, 0.083, hair, 0, 0, -0.079 + lean)
        joint(hip + 0.491, 0.123, 0.057, 0.139, 0xd6b98a, 0, 0, 0.062 + lean)
      }
      // Each leg has a planted phase, then sweeps forward with the knee bent.
      // Both endpoints define each segment so wrists follow the crew signals.
      const limb = (y1, x1, y2, x2, side, r, c) =>
        joint(
          (y1 + y2) / 2,
          r,
          Math.hypot(y1 - y2, x2 - x1) * 0.658,
          r,
          c,
          Math.atan2(x2 - x1, y1 - y2),
          side,
          (x1 + x2) / 2,
        )
      for (const s of [-1, 1]) {
        const phase = (cycle / (Math.PI * 2) + (s > 0 ? 0.5 : 0)) % 1
        const stride = crew
          ? s * 0.052
          : (phase < 0.5 ? 1 - 4 * phase : Math.cos(phase * 2 * Math.PI)) *
            0.288
        const lift =
          crew || phase < 0.5
            ? 0
            : -Math.sin(phase * 2 * Math.PI) * (0.115 + 0.085 * climb)
        const ankle = 0.084 + lift + stride * climb * 0.49
        const knee = (hip + ankle) * 0.5,
          kneeX = stride * 0.5 + 0.052 + lift * 0.75
        limb(hip, 0, knee, kneeX, 0.086 * s, 0.09, jacket)
        limb(knee, kneeX, ankle, stride, 0.09 * s, 0.073, jacket)
        joint(
          ankle - 0.023,
          0.131,
          0.061,
          0.068,
          ink,
          0,
          s * 0.092,
          stride + 0.048,
        )
        const sway = crew ? Math.sin(2.6 * t + i + s) * 0.054 : 0
        const elbowX = crew ? 0.132 + sway : -0.44 * stride + lean
        const handX = crew ? 0.344 + sway : -0.76 * stride + 0.061 + lean
        const elbow = hip + (crew ? 0.202 + sway : 0.155)
        const wrist = hip + (crew ? 0.193 + sway * 2 : -0.062)
        const side = s * 0.207 * width
        limb(
          hip + 0.403,
          0.033 + lean,
          elbow,
          elbowX,
          side,
          0.071,
          crew ? slate : top,
        )
        limb(
          elbow,
          elbowX,
          wrist,
          handX,
          side * 1.05,
          0.052,
          crew ? slate : i % 2 ? top : face,
        )
        joint(wrist - 0.019, 0.053, 0.065, 0.041, face, 0, side * 1.06, handX)
        if (crew) {
          joint(hip + 0.645, 0.052, 0.072, 0.04, ink, 0, s * 0.099, 0.053)
        } else if (back)
          joint(
            hip + 0.457,
            0.127,
            0.046,
            0.044,
            ink,
            0,
            s * 0.109,
            0.027 + lean,
          )
      }
    }
    people.count = k
    shade.count = h
    bags.instanceMatrix.needsUpdate =
      shade.instanceMatrix.needsUpdate =
      people.instanceMatrix.needsUpdate =
        true
    first = false
  }
}

// Keep the equipment on the side opposite the baggage queue. The entire
// swept path, including the bumper corners, is inside the grade-checked
// rectangle of each stand. One matrix for the body, one for the beacon.
export function servicePath(t, i, side) {
  const speed = 0.39 + 0.036 * (i % 4)
  const phase = 2.399 * i + t * speed
  const cs = Math.cos(phase),
    sn = Math.sin(phase)
  return {
    u: (11.5 + cs * 3.55) * side,
    v: -11.95 + sn * 4.22,
    angle: Math.atan2(4.22 * cs, -3.55 * sn * side),
  }
}
export function standOps(scene, c) {
  const sites = scene.userData.standService
  if (!sites?.length) return
  const array = []
  const box = (x, y, z, w, h, d, col) =>
    array.push([new T.BoxGeometry(w, h, d).translate(x, y, z), col])
  box(0, 0.56, 0, 3.54, 0.4, 1.74, 0x18262c)
  box(0.72, 1.04, 0, 1.79, 0.77, 1.75, 0xf2f4ed)
  box(0.71, 1.71, 0, 1.68, 0.71, 1.73, 0x184963)
  box(0.73, 2.12, 0, 1.91, 0.15, 1.82, 0xfaf7e3)
  box(-0.88, 1.12, 0, 1.72, 0.96, 1.69, 0xeeb835)
  for (const k of [-1, 1]) {
    box(1.623, 0.9, k * 0.58, 0.06, 0.24, 0.33, 0xfff4a2)
    box(0.72, 1.05, k * 0.878, 1.74, 0.27, 0.06, 0xff8404)
    box(-1.74, 1.1, k * 0.66, 0.07, 0.22, 0.21, 0xb42f23)
    for (const j of [-1, 1]) {
      box(0.71 + j * 0.82, 1.73, 0.84 * k, 0.08, 0.72, 0.09, 0xf4f4e4)
      array.push([
        new T.CylinderGeometry(0.39, 0.39, 0.26, 8)
          .rotateX(Math.PI / 2)
          .translate(1.05 * j, 0.39, 0.82 * k),
        0x161c25,
      ])
    }
  }
  const base = bake(array)
  const vehicles = new T.InstancedMesh(
    base.geometry,
    base.material,
    sites.length,
  )
  const lamps = new T.InstancedMesh(
    new T.BoxGeometry(0.4, 0.18, 0.25).translate(0.78, 2.29, 0),
    new T.MeshBasicMaterial(),
    sites.length,
  )
  const shade = new T.InstancedMesh(
    new T.PlaneGeometry(3.97, 2.15)
      .rotateX(-Math.PI / 2)
      .translate(0, -0.007, 0),
    new T.MeshBasicMaterial({
      transparent: true,
      color: 0x0d1116,
      opacity: 0.53,
      depthWrite: false,
    }),
    sites.length,
  )
  const group = new T.Group()
  group.name = 'Service vehicles'
  vehicles.name = 'Ground support'
  for (const m of [vehicles, lamps, shade]) m.frustumCulled = false
  group.add(vehicles, lamps, shade)
  scene.add(group)
  const obj = new T.Object3D(),
    col = new T.Color()
  let last = -Infinity
  return (f, mode) => {
    const tour = mode >= 3 && mode <= 7
    group.visible = tour || (f.h < 230 && f.z > -1250 && f.z < c.a.len + 1200)
    if (!group.visible) return
    // Remote equipment is typically 200–1000 m from the viewer.
    if (Math.abs(f.t - last) < 0.08) return
    last = f.t
    let count = 0
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i]
      if (!tour && (s.x - f.x) ** 2 + (s.z - f.z) ** 2 > 1650 ** 2) continue
      const p = servicePath(f.t, i, s.serviceSide)
      const X = s.scale * (s.cs * p.u - s.sn * p.v),
        Z = s.scale * (s.sn * p.u + s.cs * p.v)
      obj.position.set(s.x + X, s.y + 0.116 + s.dx * X + s.dz * Z, -s.z - Z)
      obj.scale.setScalar(s.scale)
      obj.rotation.set(0, s.angle + p.angle, 0)
      obj.updateMatrix()
      for (const m of [vehicles, lamps, shade]) m.setMatrixAt(count, obj.matrix)
      lamps.setColorAt(
        count,
        col.setHex((f.t * 1.1 + i * 0.38) % 1 < 0.37 ? 0xffda44 : 0x8f4009),
      )
      count++
    }
    for (const m of [vehicles, lamps, shade]) {
      m.count = count
      m.instanceMatrix.needsUpdate = true
    }
    if (count) lamps.instanceColor.needsUpdate = true
  }
}
