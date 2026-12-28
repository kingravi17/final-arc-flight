import { boarding, cartTrain, bake, lane, circuit } from './ramp20.js'
import { terminal, vehicles } from './terminal.js'
import { crowd } from './people.js'
import * as T from './three.js'
// Local apron coordinates. Positive local Z faces the runway.
export function apron(c, scene, safe, structures, texture) {
  const m = c.geo,
    night = c.time === 'Night'
  let site
  outer: for (const distance of [123, 162, 205, 260, 325]) {
    for (let z = 170; z < c.a.len - 70; z += 110)
      for (const side of [1, -1]) {
        const x = distance * side,
          base = m.altitude(x, z)
        if (!safe(x, z, 108) || base > 4) continue
        let clear = true
        for (let u = -42; u <= 42; u += 7)
          for (let v = -14; v <= 35; v += 7) {
            const X = x - side * v,
              Z = z + u
            if (
              m.ground(X, Z) === 7 ||
              Math.abs(m.altitude(X, Z) - base) > 1 ||
              structures.roof(X, Z) > base
            )
              clear = false
          }
        if (clear) {
          site = { x, z, base, side }
          break outer
        }
      }
  }
  if (!site) return
  const { x, z, base, side } = site
  // Mapped fields already have their actual airport buildings. Keep this
  // demonstration gate for its two dedicated tours without adding a hidden
  // obstacle or disabling the independent runway traffic that uses side.
  const tourOnly = Boolean(m.detail38)
  const root = new T.Group()
  root.visible = !tourOnly
  root.position.set(x, base + 0.26, -z)
  root.rotation.y = (-side * Math.PI) / 2
  scene.add(root)
  if (!tourOnly) structures.add(x + side * 6, z, 16, 84, base + 13)
  const steel = 0x84929a,
    white = 0xe5edf3,
    ink = 0x202a37
  const fixed = [],
    glass = [],
    lit = []
  function box(X, Y, Z, w, h, d, col, target = fixed) {
    target.push([X, Y, Z, w, h, d, col])
  }
  box(0, -0.7, 10, 89, 1.4, 55, 0x777d83)
  box(0, 6, -14, 84, 12, 1, ink)
  box(0, 6, -6, 84, 12, 0.3, 0x38444e)
  for (const s of [-1, 1]) box(s * 42, 6, -7, 0.4, 12, 14, steel)
  for (let i = 0; i <= 3; i++) {
    box(0, i * 4, -5, 85, 0.24, 14, white)
    box(0, i * 4, 0, 85, 0.46, 0.5, steel)
    box(0, i * 4 - 0.18, 1.5, 84, 0.07, 0.07, 0xffe0a1, lit)
  }
  for (let i = -14; i <= 14; i++) {
    box(i * 3, 6, 0, 0.13, 12, 0.25, white)
    if (i === 14) continue
    for (let j = 0; j < 3; j++) {
      const X = i * 3 + 1.5,
        Y = j * 4 + 2
      box(
        X,
        Y,
        0,
        2.93,
        3.86,
        0.06,
        (i + j) % 4 === 0 ? 0x6599ab : 0x7caec4,
        glass,
      )
      box(
        X,
        Y + 1.5,
        -3,
        2.45,
        0.08,
        0.32,
        (i + j) % 3 ? 0xffedc8 : 0xb8e8ff,
        lit,
      )
      box(X, Y - 0.82, -3, 2, 0.8, 0.5, (i + j) % 3 ? 0x3f586a : 0x905e44)
    }
  }
  for (let i = -4; i <= 4; i++) {
    box(i * 9, 5.92, 2, 0.26, 11.84, 0.26, steel)
    box(i * 9, 12.37, -3, 0.23, 0.7, 17, white)
    if (i % 2 === 0) box(i * 9, 12.85, -6, 6, 1.5, 4, steel)
  }
  for (let i = -42; i <= 42; i += 6)
    box(i, 0.01, 18, 0.026, 0.015, 38, 0x515762)
  for (let j = 0; j < 37; j += 6) box(0, 0.011, j, 88, 0.014, 0.027, 0x515762)
  // Repaired concrete bays and recessed parking guides share the
  // terminal's existing fixture batch, below the painted clearance lines.
  for (let i = 0; i < 14; i++)
    for (let j = 0; j < 6; j++) {
      const tone = (i * 7 + j * 5 + i * j * 3) % 11
      if (tone < 4)
        box(
          i * 6 - 39,
          0.003,
          j * 6 + 3,
          5.94,
          0.004,
          5.94,
          [0x898884, 0x686f75, 0x808387, 0x707479][tone],
        )
    }
  for (const x of [26]) {
    box(x, 0.039, 27, 0.28, 0.014, 19, 0xf9b934)
    box(x, 0.039, 19, 6.5, 0.014, 0.28, 0xf9b934)
    for (const s of [-1, 1]) {
      box(x + s * 11, 0.039, 24, 0.21, 0.014, 11, 0xe95133)
      box(x + s * 8, 0.039, 18.5, 6, 0.014, 0.21, 0xe95133)
      box(x + s * 3.1, 0.017, 23.5, 0.72, 0.009, 8, 0x545961)
      const post = x + s * 10.6
      box(post, 0.085, 18.9, 0.44, 0.09, 0.44, 0x272830)
      box(post, 0.335, 18.9, 0.23, 0.5, 0.23, 0xff6021)
      box(post, 0.431, 18.9, 0.24, 0.11, 0.24, white)
    }
  }
  // Continuous service road with bollards kept clear of the crossing.
  for (let i = 0; i < 96; i++) {
    const a = lane(((i + 0.5) * circuit) / 96)
    for (const k of [-1, 1]) {
      const wide = 2.46 * k
      fixed.push([
        a.x + wide * Math.sin(a.yaw),
        0.029,
        a.z + wide * Math.cos(a.yaw),
        (circuit / 96) *
          (a.yaw === 0 || a.yaw === -Math.PI ? 1 : 1 - (k * 2.46) / 7) +
          0.08,
        0.013,
        0.118,
        0xfbf7df,
        0,
        a.yaw,
      ])
    }
  }
  for (let i = 0; i < 9; i++)
    box(19.96, 0.026, 10 + i * 0.64, 1.78, 0.017, 0.31, 0xe5e6da)
  for (let x = -37; x < 2; x += 5)
    box(x, 0.023, 8.85, 2.57, 0.013, 0.154, white)
  box(-5, 0.04, 13, 0.25, 0.018, 4.55, 0xffc347)
  const sign = texture(1024, 128, (g) => {
    g.fillStyle = '#102238'
    g.fillRect(0, 0, 1024, 128)
    g.fillStyle = '#ffc44a'
    g.fillRect(0, 0, 12, 128)
    g.font = 'bold 76px sans-serif'
    g.fillText(c.a.id, 43, 92)
    g.fillStyle = 'white'
    g.font = 'bold 48px sans-serif'
    g.fillText('DEPARTURES    ↑     A01 – A09', 252, 84)
  })
  const board = new T.Mesh(
    new T.PlaneGeometry(14, 1.75),
    new T.MeshBasicMaterial({ map: sign }),
  )
  board.position.set(0, 5.3, 2.24)
  root.add(board)
  const object = new T.Object3D()
  function write(mesh, i, X, Y, Z, w, h, d, color, angle = 0, yaw = 0) {
    object.position.set(X, Y, Z)
    object.rotation.set(0, yaw, angle)
    object.scale.set(w, h, d)
    object.updateMatrix()
    mesh.setMatrixAt(i, object.matrix)
    if (color !== undefined) mesh.setColorAt(i, new T.Color(color))
  }
  function batch(items, material, parent = root) {
    const mesh = new T.InstancedMesh(
      new T.BoxGeometry(),
      material,
      items.length,
    )
    items.forEach((params, i) => write(mesh, i, ...params))
    parent.add(mesh)
    return mesh
  }
  batch(fixed, new T.MeshLambertMaterial())
  batch(lit, new T.MeshBasicMaterial())
  const panes = new T.MeshPhongMaterial({
    transparent: true,
    opacity: night ? 0.27 : 0.56,
    depthWrite: false,
    shininess: 80,
    specular: 0xd3e7ff,
  })
  // Stylized view-dependent sky and horizon reflections over the visible interior.
  panes.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
 vec3 viewDir=normalize(vViewPosition);
 vec3 skyRay=inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
 float fArc=pow(1.0-abs(dot(normal,viewDir)),3.0);
 float skyline=0.055+0.025*sin(floor(skyRay.x*51.0)*7.2);
 float skyBand=smoothstep(skyline-0.004,skyline+0.004,skyRay.y);
 vec3 reflection=mix(vec3(.04,.07,.12),mix(vec3(.8,.87,.97),vec3(.12,.38,.65),smoothstep(.04,.5,skyRay.y)),skyBand);
 outgoingLight=mix(outgoingLight,reflection*${night ? '0.14' : '1.0'},.52+.38*fArc);
 #include <opaque_fragment>`,
    )
  }
  if (night) {
    const lobby = texture(512, 256, (g, w, h) => {
      const light = g.createLinearGradient(0, 0, 0, h)
      light.addColorStop(0, '#ffe7b9')
      light.addColorStop(0.36, '#bb986a')
      light.addColorStop(0.8, '#685847')
      light.addColorStop(1, '#182530')
      g.fillStyle = light
      g.fillRect(0, 0, w, h)
      for (let j = 0; j < 8; j++) {
        g.fillStyle = j % 3 ? '#251e1c65' : '#393f4666'
        g.fillRect(64 * j, 40, 58, 195)
        g.fillStyle = '#ffeabd'
        g.fillRect(64 * j, 15, 52, 5)
      }
    })
    lobby.wrapS = lobby.wrapT = T.RepeatWrapping
    lobby.repeat.set(9, 3)
    const back = new T.Mesh(
      new T.PlaneGeometry(84, 12),
      new T.MeshBasicMaterial({ map: lobby }),
    )
    back.position.set(0, 6, -5.7)
    root.add(back)
  }
  const panels = batch(glass, panes)
  const reflect = terminal(root, night, texture, panels, box, batch)
  const drive = vehicles(root, box, batch)
  const boardGate = boarding(root, c, texture)
  const tug = new T.Group()
  root.add(tug)
  const parts = []
  box(0, 0.7, 0, 3.2, 0.77, 1.75, 0xf0af30, parts)
  box(0.55, 1.34, 0, 1.45, 1.05, 1.62, 0x233949, parts)
  box(0.55, 1.94, 0, 1.65, 0.14, 1.8, white, parts)
  box(0, 2.14, 0, 0.2, 0.29, 0.2, 0xff7b04, parts)
  for (const s of [-1, 1]) {
    box(1.61, 0.76, 0.62 * s, 0.04, 0.17, 0.33, white, parts)
    box(0.5, 1.42, 0.82 * s, 0.09, 1, 0.05, white, parts)
  }
  for (let i = 1; i <= 3; i++) {
    box(-i * 3, 0.46, 0, 2.36, 0.26, 1.42, steel, parts)
    for (let j = 0; j < 3; j++) {
      const dx = -i * 3 + (j - 1) * 0.69
      for (let k = 0; k < 2; k++) {
        const h = 0.29 + 0.07 * ((j + k + i) % 3)
        box(
          dx,
          0.59 + h / 2,
          (k - 0.5) * 0.6,
          0.61,
          h,
          0.55,
          [0x304f78, 0xaa5541, 0x283643, 0x757990][(i + k + j) % 4],
          parts,
        )
        box(dx, 0.6 + h, (k - 0.5) * 0.6, 0.19, 0.04, 0.06, ink, parts)
      }
    }
    for (const s of [-1, 1]) {
      box(-i * 3, 0.85, s * 0.702, 2.31, 0.049, 0.049, steel, parts)
      for (const u of [-1, 0, 1])
        box(-i * 3 + u * 1.1, 0.73, s * 0.702, 0.044, 0.45, 0.044, steel, parts)
    }
    box(-i * 3 + 1.5, 0.38, 0, 0.75, 0.09, 0.12, ink, parts)
  }
  const train = Array.from({ length: 4 }, () => new T.Group())
  const assemblies = train.map(() => [])
  for (const [X, Y, Z, w, h, d, col] of parts) {
    const i = Math.max(0, Math.min(3, Math.round(-X / 3)))
    assemblies[i].push([
      new T.BoxGeometry(w, h, d).translate(X + 3 * i, Y, Z),
      col,
    ])
  }
  const shadowMat = new T.MeshBasicMaterial({
    color: 0x10151b,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  })
  for (let i = 0; i < 4; i++) {
    const r = i ? 0.22 : 0.36
    for (const s of [-1, 1])
      for (const k of [-1, 1]) {
        const x = s * (i ? 0.76 : 1.04),
          z = k * (i ? 0.64 : 0.8)
        assemblies[i].push([
          new T.CylinderGeometry(r, r, 0.27, 12)
            .rotateX(Math.PI / 2)
            .translate(x, r, z),
          ink,
        ])
      }
    train[i].add(bake(assemblies[i]))
    const shade = new T.Mesh(
      new T.PlaneGeometry(i ? 2.52 : 3.51, i ? 1.54 : 1.94),
      shadowMat,
    )
    shade.rotation.x = -Math.PI / 2
    shade.position.y = 0.058
    train[i].add(shade)
    tug.add(train[i])
  }
  const beacon = new T.Mesh(
    new T.SphereGeometry(0.163, 8, 5),
    new T.MeshBasicMaterial({ color: 0xffd34a }),
  )
  beacon.position.set(0, 2.27, 0)
  train[0].add(beacon)
  const { group: people, walk: animate } = crowd(root)
  return {
    side,
    reflect,
    update(f, tour) {
      root.userData.tour = tour
      if (tourOnly) {
        root.visible = Boolean(tour)
        if (!tour) return
      }
      const near =
        tour ||
        (Math.abs(f.z - z) < 650 && Math.abs(f.x - x) < 500 && f.h < 200)
      drive(near, f.t)
      boardGate(near, f.t)
      people.visible = tug.visible = near
      if (!near) return
      animate(f.t)
      beacon.visible = f.t % 1 < 0.42
      cartTrain(train, f.t)
    },
    look(camera, t, aspect, wide) {
      if (wide) {
        const a = 0.117 * t
        const u = -4 + 9 * Math.sin(a)
        camera.fov = aspect < 1 ? 55 : aspect < 1.5 ? 42 : 33
        camera.position.set(
          x - side * (47 + 6 * Math.cos(a)),
          base + 7.6 + 3.8 * Math.cos(a),
          -z + side * u,
        )
        camera.lookAt(
          x - side * 22,
          base + 2.16,
          -z + side * (21 + 3 * Math.sin(a)),
        )
        return
      }
      const a = t * 0.13,
        dx = 9 * Math.sin(a)
      camera.fov = aspect < 1 ? 55 : 40
      camera.position.set(
        x - side * (22 + 0.7 * Math.cos(a)),
        3.9 + base + 1.38 * Math.cos(a),
        -z + side * dx,
      )
      camera.lookAt(x - side * 3, base + 3.2, -z - side * dx * 0.26)
    },
  }
}
