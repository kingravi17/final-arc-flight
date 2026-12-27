import * as T from './three.js'
import { airliner } from './airframe.js'
import { fleet } from './fleet.js'
import ports from './ports.js'

// A self-contained gate interior, with the floor as the only reflection pass.
// Coordinates are in metres. The glass curtain wall faces the negative Z apron.
export function concourse(c, scene) {
  const hills = [],
    highland = c.a.type === 'mountains',
    sea = ['coast', 'island'].includes(c.a.type)
  const night = c.time === 'Night',
    low = c.time === 'Dusk' || c.time === 'Dawn'
  const white = 0xe3e9eb,
    steel = 0x81909b,
    ink = 0x142438,
    yellow = 0xffcd46,
    teal = 0x11635e
  const pi = Math.PI,
    obj = new T.Object3D(),
    color = new T.Color()
  let seed = 42
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const root = new T.Group()
  scene.add(root)
  scene.add(
    new T.HemisphereLight(
      night ? 0xfff0db : 0xe3f2ff,
      0xd7c7bf,
      night ? 1.44 : 1.92,
    ),
  )
  const key = new T.DirectionalLight(
    low ? 0xffd3a3 : night ? 0xb9d9ff : 0xfff3df,
    night ? 1.04 : 1.7,
  )
  key.position.set(5, 8, -7)
  scene.add(key)
  scene.background = new T.Color(night ? 0x10182c : 0xcce6ff)
  const shapes = [],
    lights = [],
    seats = [],
    posts = [],
    shadows = []
  function staticBatch(items, geometry, material) {
    const mesh = new T.InstancedMesh(geometry, material, items.length)
    for (let i = 0; i < items.length; i++) {
      const [x, y, z, w, h, d, col, rx = 0, ry = 0, rz = 0] = items[i]
      obj.rotation.set(rx, ry, rz)
      obj.position.set(x, y, z)
      obj.scale.set(w, h, d)
      obj.updateMatrix()
      mesh.setMatrixAt(i, obj.matrix)
      mesh.setColorAt(i, color.setHex(col))
    }
    root.add(mesh)
  }
  const box = (...p) => shapes.push(p),
    lamp = (...p) => lights.push(p),
    post = (...p) => posts.push(p)
  function cast(x, z, w, d) {
    shadows.push([x, 0.015, z, w, 1, d, 0x111b28])
  }
  function mesh(g, m, x, y, z, yaw = 0) {
    const o = new T.Mesh(g, m)
    o.position.set(x, y, z)
    o.rotation.y = yaw
    root.add(o)
    return o
  }
  function texture(w, h, paint) {
    const el = document.createElement('canvas')
    el.width = w
    el.height = h
    paint(el.getContext('2d'), w, h)
    const tex = new T.CanvasTexture(el)
    tex.colorSpace = T.SRGBColorSpace
    tex.anisotropy = 2
    return tex
  }
  function panel(x, y, z, w, h, paint, angle = 0) {
    const map = texture(1024, Math.round((1024 * h) / w), paint)
    return mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map }),
      x,
      y,
      z,
      angle,
    )
  }
  const fill = (g, col, x, y, w, h) => {
    g.fillStyle = col
    g.fillRect(x, y, w, h)
  }
  function label(g, col, txt, x, y, size, max = 1000) {
    g.fillStyle = col
    g.font = 'bold ' + size + 'px Arial, sans-serif'
    g.fillText(txt, x, y, max)
  }
  // Warm terrazzo, brushed metal edging and an optically softened reflection.
  const tiles = texture(512, 512, (g, w, h) => {
    fill(g, night ? '#867d76' : '#ada9a2', 0, 0, w, h)
    for (let i = 0; i < 14500; i++)
      fill(
        g,
        rand() > 0.5 ? '#edeae52e' : '#28343e24',
        rand() * w,
        rand() * h,
        rand() * 2.2,
        1 + rand(),
      )
    for (let i = 0; i < 4; i++) {
      fill(g, '#514e4866', 128 * i, 0, 1, h)
      fill(g, '#514e4866', 0, 128 * i, w, 1)
    }
  })
  tiles.wrapS = tiles.wrapT = T.RepeatWrapping
  tiles.repeat.set(6, 10)
  const floor = mesh(
    new T.PlaneGeometry(30, 50),
    new T.MeshPhongMaterial({ map: tiles, shininess: 48, specular: 0x41484f }),
    0,
    0,
    10,
  )
  floor.rotation.x = -pi / 2
  const base = T.Reflector.ReflectorShader
  const floorMirror = new T.Reflector(new T.PlaneGeometry(30, 50), {
    shader: {
      ...base,
      fragmentShader: base.fragmentShader
        .replace(
          'vec4 base = texture2DProj( tDiffuse, vUv );',
          `
 vec2 coord=vUv.xy/vUv.w;
 vec4 base=texture2D(tDiffuse,coord)*.4;
 base+=texture2D(tDiffuse,coord+vec2(.001,.005))*.3;
 base+=texture2D(tDiffuse,coord-vec2(.001,.005))*.3;
 `,
        )
        .replace(
          '#include <tonemapping_fragment>',
          'gl_FragColor.a = 0.245;\n#include <tonemapping_fragment>',
        ),
    },
    textureWidth: 512,
    textureHeight: 300,
    multisample: 0,
    color: 0xb8c6cc,
    clipBias: 0.002,
  })
  floorMirror.getRenderTarget().texture.type = T.UnsignedByteType
  floorMirror.rotation.x = -pi / 2
  floorMirror.position.set(0, 0.009, 10)
  floorMirror.material.transparent = true
  floorMirror.material.depthWrite = false
  floorMirror.renderOrder = 1
  root.add(floorMirror)
  const glow = texture(128, 128, (g) => {
    const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 63)
    gradient.addColorStop(0, '#ffdb996c')
    gradient.addColorStop(1, '#ffba6c00')
    g.fillStyle = gradient
    g.fillRect(0, 0, 128, 128)
  })
  const pools = []
  for (const z of [-6, 6, 18]) {
    pools.push([-10, 0.011, z, 8, 1, 10, 0xffbd60])
  }
  for (const x of [-5, 5])
    for (const z of [-12, 0, 9, 18])
      pools.push([x, 0.013, z, 7, 1, 4, 0xfff2e1])
  staticBatch(
    pools,
    new T.PlaneGeometry(1, 1).rotateX(-pi / 2),
    new T.MeshBasicMaterial({
      transparent: true,
      map: glow,
      blending: T.AdditiveBlending,
      depthWrite: false,
      opacity: night ? 0.44 : 0.29,
    }),
  )
  for (const s of [-1, 1]) {
    box(s * 3.05, 0.007, 10, 0.48, 0.009, 48, 0x303c45)
    box(s * 2.76, 0.008, 10, 0.045, 0.012, 48, 0xbc9860)
  }
  // Exterior aircraft can be seen through the main hall at the end of the tour.
  panel(0, 17, -108, 258, 62, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, night ? '#071222' : low ? '#6588b0' : '#448dcd')
    sky.addColorStop(0.59, night ? '#18284d' : low ? '#ffbc72' : '#bde4fd')
    sky.addColorStop(1, night ? '#73566a' : '#fffaf5')
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
  })
  box(
    0,
    -4.3,
    sea ? -40 : -54,
    210,
    0.12,
    sea ? 66 : 94,
    night ? 0x1f293c : 0x858e94,
  )

  // Several layers of receding foothills at the edge of the airfield.

  for (let i = 0; i < 24; i++) {
    const x = i * 8.2 - 96
    const h = highland
      ? 10 + 6 * Math.sin(i * 0.39) ** 2
      : 2 + 3 * Math.sin(i * 0.39) ** 2
    hills.push([x, -3, -103, 13, h, 11, night ? 0x283754 : 0x8badbb])
  }
  if (!sea)
    staticBatch(
      hills,
      new T.IcosahedronGeometry(1, 1),
      new T.MeshLambertMaterial(),
    )
  for (let i = 0; i < (sea ? 0 : 95); i++) {
    const x = rand() * 180 - 90,
      h = 1 + rand() ** 3 * 13,
      z = -106 + rand() * 13
    box(x, h / 2 - 4, z, 2 + rand() * 5, h, 4, night ? 0x15243b : 0x91a5b2)
    for (let k = 0; k < 6; k++)
      lamp(
        x + rand(),
        h * rand() - 4,
        z + 2.01,
        0.7,
        0.25,
        0.02,
        night ? 0xffdc95 : 0xc4dfec,
      )
  }
  if (sea) box(0, -4.8, -90, 210, 0.4, 36, night ? 0x0a274b : 0x2588ad)
  for (let i = -16; i <= 16; i++)
    lamp(i * 3, -3.94, -56, 0.13, 0.27, 0.09, i % 3 ? 0xb6efff : 0xffc051)
  for (let i = -16; i <= 16; i++) {
    const x = 5 * i
    box(x, -4.18, -24, 3.2, 0.035, 0.18, 0xffe566)
    if (i % 4 === 0) {
      post(x, 1.17, -60, 0.18, 10.6, 0.18, steel)
      lamp(x, 6.28, -60, 1.95, 0.46, 0.62, 0xffecb3)
    }
  }
  const plane = airliner(fleet[0])
  plane.rotation.y = 1.12
  plane.position.set(3, -4.15, -41)
  root.add(plane)
  const second = airliner(fleet[1])
  second.scale.setScalar(0.7)
  second.rotation.y = -pi / 2
  root.add(second)
  // Long-span ceiling with timber fins, deep trusses and diffused linear lights.
  box(0, 9.45, 10, 30, 0.23, 50, 0x313742)
  box(0, 8.86, -14.63, 30, 1.96, 0.28, 0x4c5865)
  for (let i = -54; i <= 54; i++) {
    const x = i * 0.27,
      h = 8.96 - x * x * 0.007
    box(x, h, 10, 0.17, 0.4, 50, i % 2 ? 0xac7850 : 0x875439)
    if (i % 7 === 0) lamp(x, h - 0.23, 10, 0.096, 0.05, 50, 0xffebc8)
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const z = -13 + i * 8
      post(s * 10.58, 3.46, z, 0.33, 6.92, 0.33, 0xbebfba)
      post(s * 10.58, 0.32, z, 0.39, 0.64, 0.39, steel)
      cast(s * 10.58, z, 0.63, 0.59)
      for (const d of [-1, 1])
        post(
          s * 10.58 + d * 1.19,
          6.77,
          z,
          0.13,
          3.85,
          0.13,
          white,
          0,
          0,
          -0.67 * d,
        )
    }
  }
  for (let i = 0; i < 7; i++) box(0, 7.63, -13 + i * 8, 29, 0.14, 0.35, steel)
  // Broad frameless panes with recessed mullions and frosted safety bands.
  for (let i = -5; i <= 5; i++)
    box(i * 3, 4.32, -14.52, 0.094, 8.64, 0.19, 0x35414e)
  for (let i = 0; i < 4; i++)
    box(0, i * 2.68 + 0.2, -14.52, 30, 0.084, 0.19, steel)
  for (let i = -6; i <= 6; i++) box(14.6, 4, 10 + i * 4, 0.16, 8, 0.092, steel)
  box(14.7, 1.21, 10, 0.15, 0.09, 50, steel)
  box(14.7, 5.7, 10, 0.15, 0.09, 50, steel)
  box(14.7, 0.15, 10, 0.15, 0.3, 50, steel)
  box(14.7, 8, 10, 0.15, 1.41, 50, steel)
  mesh(
    new T.PlaneGeometry(29.7, 8.6),
    new T.MeshPhongMaterial({
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      color: 0x6cbede,
    }),
    0,
    4.34,
    -14.47,
  )
  box(0, -2, -14.78, 30, 4, 0.42, 0x4f6575)
  for (let i = -130; i <= 130; i++)
    box(i * 0.11, 1.13, -14.4, 0.07, 0.054, 0.015, white)
  // Rows of upholstered linked seats. Keep the central aisle and cross-aisles clear.
  for (const s of [-1, 1])
    for (const z of [-8, -5, 1, 4, 10, 13, 19, 22]) {
      const side = s * 7
      cast(side, z, 3.62, 0.67)
      box(side, 0.29, z, 5.96, 0.09, 0.11, steel)
      for (let i = 0; i < 8; i++) {
        const x = side + (i - 3.5) * 0.74
        const seatColor = i % 5 ? 0x173e58 : 0x27697c
        seats.push([x, 0.466, z, 0.695, 0.105, 0.565, seatColor])
        seats.push([x, 0.82, z - 0.334, 0.698, 0.73, 0.099, seatColor, -0.175])
        box(x + 0.35, 0.62, z - 0.079, 0.044, 0.044, 0.437, steel)
        box(x + 0.35, 0.495, z + 0.104, 0.044, 0.2, 0.046, steel)
        if (i % 3 === 0) {
          box(x, 0.17, z, 0.07, 0.35, 0.17, steel)
          box(x, 0.036, z, 0.14, 0.055, 0.77, steel)
        }
      }
    }
  // Live airport identifier and a fictional timetable, readable at walking speed.
  const codes = ports.filter((p) => p.id !== c.a.id)
  function flightList(g, w, h) {
    fill(g, '#071e31', 0, 0, w, h)
    fill(g, '#f5bf48', 0, 0, w, 111)
    label(g, '#131f2e', 'DEPARTURES', 34, 84, 80)
    label(g, '#131f2e', c.a.id, 824, 83, 74)
    label(
      g,
      '#8dc3ce',
      'TIME      FLIGHT        DESTINATION                         GATE',
      41,
      188,
      32,
    )
    const hour = night ? 21 : low ? (c.time === 'Dusk' ? 17 : 6) : 11
    for (let i = 0; i < 13; i++) {
      const p = codes[(i * 11 + 3) % codes.length],
        y = 209 + i * 76
      if (i % 2 === 0) fill(g, '#132f47', 0, y, w, 76)
      label(
        g,
        '#ffcf6b',
        String(hour + Math.floor(i / 6)).padStart(2, '0') +
          ':' +
          String((i % 6) * 10).padStart(2, '0'),
        38,
        y + 51,
        38,
      )
      label(g, '#d6eafa', 'FA ' + (218 + i * 31), 198, y + 51, 38)
      label(g, '#ffffff', p.city, 410, y + 51, 43, 420)
      label(g, '#7ee0dc', 'A' + (12 + i), 864, y + 51, 42)
    }
  }
  for (const z of [6.8, -5.5]) {
    box(-4.58, 1.9, z, 2.78, 3.33, 0.38, ink)
    panel(-4.58, 1.97, z + 0.198, 2.66, 3.13, flightList)
    box(-4.58, 0.12, z, 3, 0.24, 0.63, steel)
    cast(-4.58, z, 1.75, 0.62)
  }
  function wayfinding(z, main) {
    box(0, 4.08, z, 7.05, 1.07, 0.23, 0x121d27)
    for (const x of [-2.7, 2.7]) post(x, 6.51, z, 0.03, 4.05, 0.03, steel)
    panel(0, 4.08, z + 0.12, 6.98, 1.013, (g, w, h) => {
      fill(g, '#101a25', 0, 0, w, h)
      fill(g, '#ffcb47', 0, 0, 152, h)
      label(g, '#06162a', '↑', 34, 116, 118)
      label(g, '#f5f7f9', main ? 'Gates' : 'Gate', 190, 104, 83)
      label(g, '#ffcb47', main ? 'A12 – A19' : 'A12', 450, 104, 83)
      fill(g, '#ffffff', 831, 24, 2, h - 48)
      label(g, '#f6f7fa', '✈', 872, 115, 110)
    })
  }
  wayfinding(6.5, true)
  wayfinding(-8.4, false)
  box(0, 0.592, -11.65, 4.8, 1.185, 1, 0x143c4d)
  box(0, 1.22, -11.65, 4.92, 0.095, 1.1, steel)
  lamp(0, 0.1, -11.12, 4.81, 0.042, 0.025, 0xffdb84)
  for (const x of [-1.43, 1.43]) {
    box(x, 1.51, -11.52, 0.81, 0.45, 0.09, ink)
    box(x, 1.27, -11.52, 0.09, 0.16, 0.06, steel)
  }
  panel(0, 0.68, -11.137, 4.52, 0.72, (g, w, h) => {
    fill(g, '#123649', 0, 0, w, h)
    label(g, '#ffda77', 'A12', 36, 123, 114)
    label(g, '#fff', 'NOW BOARDING', 340, 110, 74)
  })
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      post(s * 2, 0.485, -9.97 + 1.65 * i, 0.037, 0.94, 0.037, steel)
      post(s * 2, 0.03, -9.97 + 1.65 * i, 0.195, 0.06, 0.195, ink)
      if (i !== 3) box(s * 2, 0.87, -9.145 + i * 1.65, 0.03, 0.079, 1.64, teal)
    }
  // Retail counter, slatted cladding, shelving and suspended pendants.
  box(-14.7, 4.45, 10, 0.25, 9, 51, ink)
  for (const z of [-6, 6, 18]) {
    box(-12.8, 1, z, 0.91, 2, 9, 0xa46a39)
    box(-12.7, 2.02, z, 1.4, 0.11, 9, steel)
    box(-12.5, 4.3, z, 3.9, 0.99, 11.6, ink)
    panel(
      -10.54,
      4.3,
      z,
      9.6,
      0.855,
      (g, w, h) => {
        fill(g, '#142438', 0, 0, w, h)
        label(
          g,
          '#ffcf7b',
          z === 6 ? 'THE   COFFEE   BAR' : 'TRAVEL    ESSENTIALS',
          130,
          71,
          62,
        )
      },
      pi / 2,
    )
    for (let i = -4; i <= 4; i++) {
      post(-11.51, 3.55, z + i, 0.016, 1, 0.016, ink)
      lamp(-11.51, 3.02, z + i, 0.22, 0.27, 0.22, 0xffdf90)
      for (let j = 0; j < 3; j++) {
        box(-14.09, 2 + j * 0.56, z + i, 0.72, 0.04, 0.91, white)
        box(
          -14,
          2.21 + j * 0.56,
          z + i,
          0.37,
          0.36,
          0.67,
          rand() > 0.5 ? teal : 0xf89b45,
        )
      }
    }
  }
  // Foliage and planter shadows.
  for (const x of [-4.11, 4.11])
    for (const z of [-9, -1.7, 8.5, 16]) {
      post(x, 0.342, z, 0.37, 0.684, 0.37, 0xbebbb3)
      post(x, 0.69, z, 0.345, 0.017, 0.345, 0x322b25)
      cast(x, z, 0.61, 0.5)
      for (let i = 0; i < 29; i++) {
        const a = rand() * pi * 2,
          span = 0.37 * rand()
        seats.push([
          x + Math.cos(a) * span,
          1.15 + rand() * 0.21,
          z + Math.sin(a) * span,
          0.072,
          0.98,
          0.14,
          i % 2 ? 0x306e46 : 0x678b46,
          0,
          -a,
          -span * 2.08,
        ])
      }
    }
  staticBatch(
    shapes,
    new T.BoxGeometry(),
    new T.MeshPhongMaterial({ shininess: 18, specular: 0x23272a }),
  )
  staticBatch(lights, new T.BoxGeometry(), new T.MeshBasicMaterial())
  staticBatch(
    posts,
    new T.CylinderGeometry(1, 1, 1, 12),
    new T.MeshPhongMaterial({ shininess: 55, specular: 0x595851 }),
  )
  staticBatch(
    seats,
    new T.RoundedBoxGeometry(1, 1, 1, 1, 0.119),
    new T.MeshPhongMaterial({ shininess: 12 }),
  )
  staticBatch(
    shadows,
    new T.CircleGeometry(1, 14).rotateX(-pi / 2),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  )
  const walk = travellers(root, obj, color)
  return {
    update(camera, t, aspect) {
      const p = 1 - Math.cos(0.113 * t)
      const x = Math.sin(0.193 * t) * 0.53
      camera.position.set(x, 1.662 + 0.014 * Math.sin(5 * t), 16.65 - p * 9.7)
      camera.aspect = aspect
      camera.near = 0.075
      camera.far = 230
      camera.fov = aspect < 1.4 ? 64 : aspect > 2.25 ? 55 : 50
      camera.zoom = 1
      camera.lookAt(
        -1.25 * Math.sin(0.135 * t) + Math.pow(p / 2, 5) * 2.2,
        1.93,
        -11.3,
      )
      camera.updateProjectionMatrix()
      walk(t)
      plane.userData.update({ gear: 1, flaps: 0, fan: t * 1.6, t })
      second.position.set(-77 + ((t * 5.4 + 74) % 154), -4.18, -72)
      second.userData.update({ gear: 1, flaps: 0, fan: t * 20, t })
    },
  }
}

// All profile surfaces are built once, only for the interior tour. A pair of
// shared textures gives the sculpted heads and tailored coats their smaller
// features without one draw per face, seam or button.
function profile(rows, sides, paint) {
  const g = new T.BufferGeometry()
  const vertices = [],
    index = [],
    uv = []
  for (let j = 0; j < rows.length; j++) {
    const [y, w, d, z = 0, nose = 0] = rows[j]
    for (let i = 0; i <= sides; i++) {
      const a = 2 * Math.PI * (i / sides - 0.5)
      vertices.push(
        w * Math.sin(a),
        y,
        d * Math.cos(a) + z + nose * Math.exp(-a * a * 28),
      )
      uv.push(i / sides, y)
      if (j && i) {
        const b = j * (sides + 1) + i,
          c = b - sides - 1
        index.push(c - 1, c, b, b, b - 1, c - 1)
      }
    }
  }
  g.setIndex(index)
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const p = canvas.getContext('2d')
  p.fillStyle = '#fff'
  p.fillRect(0, 0, 512, 256)
  function stroke(col, width, x, y, ...pairs) {
    p.beginPath()
    p.moveTo(x, y)
    for (let j = 0; j < pairs.length; j += 2) p.lineTo(pairs[j], pairs[j + 1])
    p.strokeStyle = col
    p.lineWidth = width
    p.stroke()
  }
  function dot(x, y, w, h, col) {
    p.beginPath()
    p.ellipse(x, y, w, h, 0, 0, 2 * Math.PI)
    p.fillStyle = col
    p.fill()
  }
  paint(p, stroke, dot)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return [g, new T.MeshPhongMaterial({ map, shininess: 8, specular: 0x141414 })]
}

function jacket() {
  // Width changes independently of depth from hem through chest, shoulders and neck.
  return profile(
    [
      [0, 0, 0],
      [0.02, 0.176, 0.132],
      [0.06, 0.181, 0.136],
      [0.1, 0.176, 0.131],
      [0.28, 0.164, 0.124],
      [0.52, 0.179, 0.13, 0.008],
      [0.72, 0.193, 0.139, 0.012],
      [0.85, 0.211, 0.122, 0.009],
      [0.9, 0.204, 0.105],
      [0.98, 0.087, 0.074],
      [1, 0.07, 0.07],
    ],
    16,
    (p, line, dot) => {
      for (let s of [-1, 1]) {
        p.save()
        p.translate(256, 0)
        p.scale(s, 1)
        line('#aaa', 4, 31, 6, 61, 55, 36, 52, 49, 66, 0, 135)
        line('#bbb', 5, 6, 12, 0, 249)
        line('#aaa', 6, 37, 171, 79, 152)
        line('#ddd', 4, 37, 177, 79, 158)
        line('#ddd', 3, 140, 18, 162, 40, 256, 42)
        line('#ddd', 3, 150, 38, 132, 85, 139, 230)
        line('#aaa', 3, 2, 240, 256, 240)
        for (let y of [125, 154, 199, 216])
          line('#0001', 5, 140, y, 95, y - 5, 61, y + 4)
        p.restore()
      }
      for (let y = 123; y < 235; y += 31) dot(256, y, 3, 3, '#555')
    },
  )
}
function faceShape() {
  // Jaw, cheeks, nose bridge, temples, forehead, crown.
  return profile(
    [
      [0, 0, 0, 0.056],
      [0.049, 0.042, 0.055, 0.036],
      [0.16, 0.075, 0.085, 0.012],
      [0.24, 0.085, 0.1, 0.002],
      [0.34, 0.092, 0.108, 0, 0.003],
      [0.395, 0.097, 0.11, 0, 0.022],
      [0.5, 0.1, 0.106, 0, 0.011],
      [0.56, 0.099, 0.11, 0, 0.003],
      [0.69, 0.101, 0.11],
      [0.84, 0.088, 0.098],
      [0.95, 0.057, 0.072],
      [1, 0, 0],
    ],
    24,
    (p, line, dot) => {
      for (let s of [-1, 1]) {
        p.save()
        p.translate(256, 0)
        p.scale(s, 1)
        dot(34, 129, 25, 13, '#8a513d29')
        dot(34, 128, 14, 5.7, '#fff')
        dot(34, 128, 5.6, 5.5, '#3f312a')
        dot(34, 128, 3.9, 4, '#100f10')
        dot(33, 126, 1.6, 1.6, 'white')
        line('#362c26', 2, 19, 130, 30, 123, 37, 123, 49, 128)
        line('#4b3a30', 4, 12, 113, 29, 109, 42, 108, 56, 114)
        dot(8, 162, 4, 2, '#773b2e88')
        line('#bf786b', 5, 0, 187, 8, 188, 20, 186)
        line('#773b2e', 1.8, 0, 188, 12, 189, 21, 185)
        dot(41, 160, 24, 17, '#e1745d1c')
        p.restore()
      }
    },
  )
}

// Five batches for the whole crowd, including cabin bags and contact shadows.
function travellers(root, obj, color) {
  const count = 20,
    body = new T.InstancedMesh(
      new T.SphereGeometry(1, 8, 6),
      new T.MeshPhongMaterial({ shininess: 7 }),
      count * 64,
    )
  const bags = new T.InstancedMesh(
    new T.RoundedBoxGeometry(1, 1, 1, 1, 0.12),
    new T.MeshPhongMaterial({ shininess: 14 }),
    count * 8,
  )
  const shade = new T.InstancedMesh(
    new T.CircleGeometry(1, 12).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      color: 0x192339,
    }),
    count * 2,
  )
  const coats = new T.InstancedMesh(...jacket(), count)
  const heads = new T.InstancedMesh(...faceShape(), count)
  const batches = [body, bags, shade, coats, heads]
  for (const o of batches) {
    o.frustumCulled = false
    root.add(o)
  }
  const clothes = [0x955039, 0x3f758a, 0x35445a, 0xe7d7bd, 0x355950, 0x664754]
  const tones = [0xb67954, 0xeac5a9, 0x955239, 0x693d2b, 0xdfaa83]
  const black = 0x181c25
  let first = true
  return (t) => {
    let n = 0,
      m = 0
    for (let i = 0; i < count; i++) {
      const front = i < 2,
        seated = i >= 12,
        sign = front ? 1 : i % 2 ? 1 : -1
      const scale = 0.91 + ((3 * i + 1) % 5) * 0.032,
        speed = 1.21
      const travel = t * speed
      // Two separated pedestrian paths curve from the corridor into the cross-aisle.
      const lane = sign === 1 ? -3.21 : -0.93
      const route = (travel + 7.1 * i) % 35.5,
        radius = 1.32,
        turn = Math.PI * 0.5 * radius
      const path = sign > 0 ? 35.5 - route : route
      const span = 24 + lane
      const arc = Math.max(0, Math.min(Math.PI / 2, (path - span) / radius))
      const edge = Math.max(0, path - span - turn)
      const x = front
        ? i * 1.35 - 0.67
        : seated
          ? (i % 2 ? 1 : -1) * (5.15 + 1.48 * (Math.floor(i / 2) % 3))
          : sign * (1.67 + radius * (1 - Math.cos(arc)) + edge)
      const z = front
        ? -12.25
        : seated
          ? [-8, -5, 1, 4][Math.floor((i - 12) / 2)]
          : lane + radius - Math.min(path - span, 0) - radius * Math.sin(arc)
      const yaw = seated || front ? 0 : sign === 1 ? -arc : Math.PI + arc
      const skin = tones[i % 5],
        shirt = front ? 0x163655 : clothes[(i + Math.floor(i / 6)) % 6],
        pant = i % 2 ? 0x223042 : 0x403736
      const dx = Math.sin(yaw),
        dz = Math.cos(yaw)
      const cycle = front || seated ? 0 : travel * 5.35 + i,
        hip = seated ? 0.605 : 0.92 + 0.023 * Math.sin(cycle * 2)
      function part(a, b, d, w, h, r, col, tilt = 0, type = body) {
        obj.position.set(
          x + scale * (a * dz + d * dx),
          b * scale,
          z + scale * (d * dz - a * dx),
        )
        obj.rotation.set(tilt, yaw, 0, 'YXZ')
        obj.scale.set(w * scale, h * scale, r * scale)
        obj.updateMatrix()
        const index =
          type === body
            ? n++
            : type === bags
              ? m++
              : type === shade
                ? i * 2 + (d < -0.38 ? 1 : 0)
                : i
        type.setMatrixAt(index, obj.matrix)
        if (first && type !== shade) type.setColorAt(index, color.setHex(col))
      }
      part(0, 0.02, 0, 0.38, 1, 0.58, black, 0, shade)
      part(
        0,
        0.021,
        -0.53,
        front || seated ? 0.001 : 0.27,
        1,
        0.28,
        black,
        0,
        shade,
      )
      const lean = seated ? 0.12 : 0.053
      const style = (i + Math.floor(i / 6)) % 6,
        hair = [0x38251e, 0x221c1c, 0x201916, 0x553421, 0x221a16, 0x7e7167][
          style
        ]
      const pack =
        !seated && !front && (style === 0 || style === 4 || style === 1)
      const jacketW = [0.93, 0.89, 1.05, 0.95, 0.89, 1.06][style]
      const jacketL = style === 2 || style === 3 ? 0.635 : 0.54
      const scarf = [
        0xf7cb76, 0xa8704b, 0x617b89, 0x9c3548, 0xe6ddd0, 0x736156,
      ][style]
      part(0, hip, 0, 0.153, 0.128, 0.109, pant)
      part(
        0,
        hip + 0.506 - jacketL,
        -0.008,
        jacketW,
        jacketL,
        1.04,
        shirt,
        lean,
        coats,
      )
      part(0, hip + 0.512, 0.033, 0.064, 0.118, 0.063, skin)
      part(
        0,
        hip + 0.538,
        0.054,
        0.86 + 0.1 * jacketW,
        0.267,
        0.93,
        skin,
        front ? 0 : seated ? 0.19 : 0.025,
        heads,
      )
      // Swept hairline, temples, nape and bun or ponytail.
      part(0, hip + 0.711, 0.018, 0.105, 0.113, 0.112, hair, -0.235)
      part(-0.023, hip + 0.766, 0.078, 0.088, 0.054, 0.075, hair, 0.21)
      part(0.059, hip + 0.747, 0.084, 0.044, 0.052, 0.066, hair, -0.25)
      if (style === 1 || style === 4) {
        part(0, hip + 0.71, -0.097, 0.069, 0.065, 0.069, hair)
        part(0, hip + 0.579, -0.13, 0.057, 0.138, 0.049, hair, -0.247)
      } else if (style === 3) {
        part(0, hip + 0.614, -0.055, 0.112, 0.181, 0.059, hair)
      } else if (style === 2) {
        part(0, hip + 0.566, 0.103, 0.067, 0.03, 0.049, hair, 0.07)
      }
      if (style === 1 || style === 5) {
        part(0, hip + 0.671, 0.162, 0.016, 0.004, 0.005, black)
        for (const k of [-1, 1]) {
          part(0.038 * k, hip + 0.671, 0.155, 0.032, 0.02, 0.007, 0x283345)
          part(0.038 * k, hip + 0.68, 0.161, 0.021, 0.004, 0.003, 0x71798b)
          part(0.077 * k, hip + 0.671, 0.103, 0.004, 0.004, 0.052, black)
        }
      }
      if (front) {
        part(-0.086, hip + 0.394, 0.17, 0.064, 0.021, 0.005, 0xffc35d)
        part(0, hip + 0.366, 0.169, 0.023, 0.104, 0.009, 0xe0e7ee)
      } else if (style === 3 || style === 4) {
        part(0, hip + 0.494, 0.057, 0.129, 0.047, 0.124, scarf)
        part(0.047, hip + 0.341, 0.177, 0.038, 0.16, 0.021, scarf)
        part(-0.035, hip + 0.382, 0.177, 0.041, 0.113, 0.02, scarf)
      }
      if (pack) {
        part(0, hip + 0.265, -0.189, 0.147, 0.242, 0.095, black)
        part(0, hip + 0.211, -0.254, 0.121, 0.124, 0.043, 0x384455)
        part(0, hip + 0.253, -0.292, 0.096, 0.01, 0.007, 0xb5a997)
        part(0, hip + 0.21, -0.298, 0.027, 0.014, 0.003, 0xb37e47)
      }
      for (const k of [-1, 1]) {
        part(k * 0.09, hip + 0.654, 0.045, 0.014, 0.023, 0.017, skin)
        part(k * 0.086, hip + 0.71, 0.059, 0.016, 0.038, 0.028, hair, -0.31)
        if (pack) {
          part(k * 0.112, hip + 0.418, 0.11, 0.029, 0.086, 0.037, black, 0.42)
          part(k * 0.109, hip + 0.492, 0.02, 0.027, 0.036, 0.124, black)
        }
        const phase = (cycle / (2 * Math.PI) + (k > 0 ? 0.5 : 0)) % 1
        const swing = (phase - 0.5) * 2
        const step =
            front || seated
              ? 0
              : phase < 0.5
                ? 1 - 4 * phase
                : -Math.cos(swing * Math.PI),
          lift =
            front || seated || phase < 0.5
              ? 0
              : 0.14 * Math.sin(swing * Math.PI)
        const foot = seated ? 0.482 : step * 0.293,
          ankle = 0.096 + lift
        const knee = seated ? 0.56 : (hip + ankle) / 2,
          forward = seated ? 0.408 : foot / 2 + 0.066 + lift * 0.72
        function joint(y1, z1, y2, z2, side, rad, col) {
          part(
            k * side,
            (y1 + y2) / 2,
            (z1 + z2) / 2,
            rad,
            Math.hypot(y1 - y2, z1 - z2) * 0.67,
            rad,
            col,
            Math.atan2(z1 - z2, y1 - y2),
          )
        }
        joint(hip, 0, knee, forward, 0.083, 0.08, pant)
        joint(knee, forward, ankle, foot, 0.09, 0.067, pant)
        part(0.093 * k, knee, forward, 0.069, 0.095, 0.067, pant)
        part(0.093 * k, ankle + 0.034, foot, 0.053, 0.099, 0.057, pant)
        const sole = style === 1 || style === 4 ? 0xe6ded5 : 0x121519
        part(0.093 * k, ankle - 0.033, foot + 0.039, 0.061, 0.053, 0.139, black)
        part(0.093 * k, ankle - 0.071, foot + 0.041, 0.064, 0.022, 0.141, sole)
        const elbowZ = seated ? 0.141 : k > 0 ? -0.094 : -step * 0.126
        const handZ = seated ? 0.322 : k > 0 ? -0.219 : -step * 0.242 + 0.09
        const shoulder = 0.199 * jacketW
        const wristY = hip + (seated ? 0.143 : -0.017)
        joint(hip + 0.402, 0.028, hip + 0.167, elbowZ, shoulder, 0.067, shirt)
        part(k * shoulder, hip + 0.41, 0.028, 0.062, 0.073, 0.064, shirt)
        part(k * shoulder, hip + 0.167, elbowZ, 0.051, 0.063, 0.054, shirt)
        joint(
          hip + 0.167,
          elbowZ,
          wristY,
          handZ,
          shoulder + 0.014,
          0.051,
          shirt,
        )
        part((shoulder + 0.017) * k, wristY, handZ, 0.04, 0.041, 0.042, shirt)
        part(
          (shoulder + 0.025) * k,
          wristY - 0.052,
          handZ,
          0.036,
          0.067,
          0.046,
          skin,
        )
      }
      if (front || seated) continue
      part(
        0.275,
        0.33,
        -0.495,
        0.352,
        0.54,
        0.218,
        clothes[(i + 4) % 6],
        0.395,
        bags,
      )
      part(0.275, 0.29, -0.612, 0.342, 0.038, 0.029, black, 0.395, bags)
      part(0.275, 0.47, -0.55, 0.318, 0.021, 0.024, black, 0.395, bags)
      part(0.18, 0.43, -0.583, 0.048, 0.089, 0.019, 0xf5ede1, 0.395, bags)
      part(0.275, 0.585, -0.38, 0.284, 0.026, 0.126, black, 0.395, bags)
      for (const k of [-1, 1]) {
        part(
          0.275 + k * 0.07,
          0.705,
          -0.302,
          0.014,
          0.368,
          0.013,
          0x767e8a,
          0.46,
          bags,
        )
        part(0.275 + k * 0.113, 0.055, -0.572, 0.033, 0.055, 0.055, black)
      }
      part(0.275, 0.852, -0.218, 0.188, 0.03, 0.025, black, 0, bags)
    }
    body.count = n
    bags.count = m
    for (const o of batches) o.instanceMatrix.needsUpdate = true
    first = false
  }
}
