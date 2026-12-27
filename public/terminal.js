import { bake, positionVehicle, dispatchTime, circuit } from './ramp20.js'
import * as T from './three.js'
import { random } from './flight.js'
const steel = 0xb7c0c4,
  white = 0xe6e7e6,
  dark = 0x192534
export function terminal(root, night, texture, panels, box, batch) {
  const rng = random(98762)
  const plate = texture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#777875'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 90000; i++) {
      g.fillStyle = rng() > 0.5 ? '#120f0924' : '#ffffff16'
      g.fillRect(w * rng(), h * rng(), 0.5 + rng() * 1.8, rng() * 2)
    }
    for (let i = 0; i < 25; i++) {
      g.fillStyle = '#17171e09'
      g.beginPath()
      g.ellipse(
        rng() * w,
        rng() * h,
        rng() * 125,
        rng() * 70,
        rng() * 6,
        0,
        Math.PI * 2,
      )
      g.fill()
    }
  })
  plate.wrapS = plate.wrapT = T.RepeatWrapping
  plate.repeat.set(5, 3)
  const pad = new T.Mesh(
    new T.PlaneGeometry(88, 54),
    new T.MeshPhongMaterial({ map: plate, specular: 0x19191d, shininess: 9 }),
  )
  pad.rotation.x = -Math.PI / 2
  pad.position.set(0, 0.006, 10)
  root.add(pad)
  const frames = []
  const strut = (x, y, z, X, Y, Z, r) => {
    const delta = new T.Vector3(X - x, Y - y, Z - z)
    const tube = new T.CylinderGeometry(r, r, delta.length(), 9)
    tube.applyMatrix4(
      new T.Matrix4().makeRotationFromQuaternion(
        new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          delta.normalize(),
        ),
      ),
    )
    frames.push(tube.translate((X + x) / 2, (Y + y) / 2, (Z + z) / 2))
  }
  const height = (z) => 12.34 + 0.011 * (z + 9) ** 2
  for (let x = -42; x <= 42; x += 6) {
    for (const s of [-1, 1]) {
      strut(x, 0.05, 1.21, x + s * 2.75, 11.9, 1.76, 0.097)
      strut(x, 8, 1.39, x + s * 1.75, 12.3, 5.82, 0.084)
    }
    strut(x, 12, 1.5, x, height(6), 6, 0.13)
    strut(x, 11.9, 1.5, x, 12, 6, 0.08)
  }
  for (let j = -14; j < 7; j += 0.75) {
    strut(-42, height(j), j, 42, height(j), j, 0.065)
  }
  const surface = new T.PlaneGeometry(86, 21, 1, 42)
  const a = surface.attributes.position
  for (let i = 0; i < a.count; i++) {
    const z = a.getY(i) - 3.5
    a.setXYZ(i, a.getX(i), height(z) + 0.04, z)
  }
  surface.computeVertexNormals()
  root.add(
    new T.Mesh(
      surface,
      new T.MeshPhongMaterial({
        color: white,
        side: T.DoubleSide,
        shininess: 48,
      }),
    ),
  )
  const skeleton = new T.Mesh(
    T.mergeGeometries(frames),
    new T.MeshPhongMaterial({ color: steel, shininess: 46 }),
  )
  frames.forEach((g) => g.dispose())
  root.add(skeleton)
  const fixtures = []
  for (let i = -40; i < 41; i += 4) {
    for (const floor of [0, 4, 8]) {
      box(i, floor + 1.14, -0.26, 3.94, 0.046, 0.075, steel, fixtures)
      box(i, floor + 1.18, -0.23, 0.063, 2.2, 0.12, steel, fixtures)
    }
    for (let j = 0; j < 5; j++) {
      const X = i + j * 0.65
      box(X, 0.74, -4.35, 0.54, 0.64, 0.125, dark, fixtures)
      box(X, 0.5, -4, 0.53, 0.09, 0.59, 0x546e89, fixtures)
      box(X, 0.28, -4, 0.06, 0.44, 0.06, steel, fixtures)
    }
  }
  batch(fixtures, new T.MeshPhongMaterial({ shininess: 22 }))
  const shadeMap = texture(128, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, '#0c1017d9')
    grad.addColorStop(0.59, '#111b2e77')
    grad.addColorStop(1, '#15233700')
    g.fillStyle = grad
    g.fillRect(0, 0, w, h)
  })
  const shadow = new T.Mesh(
    new T.PlaneGeometry(85, 8),
    new T.MeshBasicMaterial({
      map: shadeMap,
      transparent: true,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.set(0, 0.033, 4)
  root.add(shadow)
  // A single planar reflection for all panes. The reflector clips geometry behind the glass.
  let mirror
  return (camera, tour) => {
    // A planar pass doubles the scene draw. Only the two observation
    // cameras can inspect the glass at a distance where it matters.
    const use =
      (tour || root.userData.tour) &&
      root.worldToLocal(camera.position.clone()).z > 0
    if (use && !mirror) {
      const base = T.Reflector.ReflectorShader
      const shader = {
        ...base,
        fragmentShader: base.fragmentShader.replace(
          '#include <tonemapping_fragment>',
          `gl_FragColor.a=${night ? '.34' : '.62'}; gl_FragColor.rgb+=vec3(.016,.037,.051);
 #include <tonemapping_fragment>`,
        ),
      }
      mirror = new T.Reflector(new T.PlaneGeometry(84, 11.96), {
        shader,
        textureWidth: 640,
        textureHeight: 384,
        multisample: 0,
        clipBias: 0.0004,
        color: 0x9eb5bf,
      })
      mirror.getRenderTarget().texture.type = T.UnsignedByteType
      mirror.position.set(0, 6, 0.039)
      mirror.material.transparent = true
      mirror.material.depthWrite = false
      mirror.renderOrder = 3
      root.add(mirror)
    }
    if (mirror) mirror.visible = use
    panels.visible = !use
  }
}
export function vehicles(root, box, batch) {
  const fleet = []
  for (let i = 0; i < 2; i++) {
    const bus = i === 0,
      vehicle = new T.Group()
    root.add(vehicle)
    fleet.push(vehicle)
    const parts = []
    function block(x, y, z, w, h, d, color) {
      box(x, y, z, w, h, d, color, parts)
    }
    function shape(geom, x, y, z, color) {
      body.push([geom.translate(x, y, z), color])
    }
    const body = []
    const shell = (x, y, z, w, h, d, r, c) =>
      shape(new T.RoundedBoxGeometry(w, h, d, 1, r), x, y, z, c)
    shell(0, 0.77, 0, 9, 0.75, 2.51, 0.14, bus ? 0xeceff2 : 0x303644)
    if (bus) {
      shell(0, 1.92, 0, 9, 1.93, 2.54, 0.24, 0x183041)
      shell(0, 2.88, 0, 9.06, 0.34, 2.64, 0.16, white)
      shell(-0.63, 3.13, 0, 4.3, 0.3, 1.7, 0.12, steel)
      for (const side of [-1, 1]) {
        for (let j = -4; j <= 4; j++)
          block(j, 1.92, 1.28 * side, 0.066, 1.68, 0.055, 0x141923)
        block(0, 1.14, side * 1.28, 8.85, 0.4, 0.06, 0x19ada9)
        block(-0.3, 2.45, side * 1.276, 8.1, 0.085, 0.036, 0x7492a1)
        for (const d of [-2.5, 2.5])
          block(d, 0.95, side * 1.312, 1.1, 1.02, 0.047, dark)
      }
    } else {
      shell(3.13, 1.84, 0, 2.63, 2.47, 2.55, 0.24, white)
      shell(3.34, 2.23, 0, 2.26, 0.96, 2.61, 0.15, 0x1c3547)
      shape(
        new T.CylinderGeometry(1.12, 1.12, 5.73, 32).rotateZ(Math.PI / 2),
        -1.48,
        2.11,
        0,
        0xcfd5da,
      )
      for (const side of [-1, 1]) {
        shape(
          new T.SphereGeometry(1.117, 14, 9).scale(0.31, 1, 1),
          -1.48 + side * 2.85,
          2.11,
          0,
          steel,
        )
        block(-1.48, 2.12, side * 1.12, 5.87, 0.25, 0.032, 0xe67029)
      }
      for (const dx of [-3.7, -1.48, 0.74])
        shape(
          new T.TorusGeometry(1.126, 0.047, 6, 32).rotateY(Math.PI / 2),
          dx,
          2.11,
          0,
          0x798691,
        )
    }
    for (const side of [-1, 1]) {
      block(4.5, 0.84, side * 0.86, 0.12, 0.23, 0.53, 0xffffbb)
      block(-4.5, 0.74, side * 0.87, 0.06, 0.25, 0.37, 0xd22421)
      for (const x of bus ? [-3.3, 3.32] : [-3.55, -2.38, 3.2]) {
        shape(
          new T.CylinderGeometry(0.51, 0.51, 0.34, 20).rotateX(Math.PI / 2),
          x,
          0.515,
          side * 1.16,
          0x15181b,
        )
        shape(
          new T.CylinderGeometry(0.29, 0.29, 0.38, 20).rotateX(Math.PI / 2),
          x,
          0.515,
          side * 1.16,
          steel,
        )
      }
    }
    // Mirrors, tire shoulders, roof beacons, passenger doors and chevrons.
    for (const k of [-1, 1]) {
      block(4.11, 2.41, 1.39 * k, 0.1, 0.06, 0.31, steel)
      block(4.12, 2.27, 1.56 * k, 0.14, 0.38, 0.095, dark)
      block(3.65, 3.103, 0.64 * k, 0.2, 0.17, 0.18, 0xff8110)
      if (bus) {
        for (const j of [-2.5, 2.5]) {
          block(j, 1.95, 1.321 * k, 1.1, 1.67, 0.014, 0x122631)
          block(j, 1.57, 1.335 * k, 0.042, 2.32, 0.016, 0x819399)
          block(j, 0.51, 1.341 * k, 1.05, 0.065, 0.016, 0xffd437)
        }
      } else {
        block(2.95, 1.41, 1.28 * k, 2.42, 0.21, 0.05, 0xe97321)
        block(-1.38, 3.27, 0.54 * k, 4.8, 0.095, 0.13, dark)
      }
    }
    for (const [x, y, z, w, h, d, col] of parts)
      shape(new T.BoxGeometry(w, h, d), x, y, z, col)
    const unit = bake(body)
    unit.name = bus ? 'Passenger shuttle' : 'Fuel tanker'
    vehicle.add(unit)
    const bulbs = []
    for (const k of [-1, 1]) {
      bulbs.push(
        [4.57, 0.84, k * 0.86, 0.08, 0.2, 0.5, 0xffefca],
        [-4.535, 0.74, k * 0.87, 0.04, 0.21, 0.31, 0xff2211],
      )
    }
    batch(bulbs, new T.MeshBasicMaterial(), vehicle)
    const alert = batch(
      [
        [-0.42, 0, 0, 0.3, 0.14, 0.18, 0xff9918],
        [0.42, 0, 0, 0.3, 0.14, 0.18, 0xff9918],
      ],
      new T.MeshBasicMaterial(),
      vehicle,
    )
    alert.position.set(bus ? 2.54 : 3.15, 3.17, 0)
    vehicle.userData.alert = alert
    const shade = new T.Mesh(
      new T.PlaneGeometry(9.6, 2.95),
      new T.MeshBasicMaterial({
        color: 0x101521,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
    )
    shade.position.y = 0.041
    shade.rotation.x = -Math.PI / 2
    vehicle.add(shade)
  }
  return (near, t) => {
    for (const [i, vehicle] of fleet.entries()) {
      vehicle.visible = near
      if (!near) continue
      positionVehicle(vehicle, dispatchTime(t) + (i * circuit) / 3)
      vehicle.userData.alert.visible = (t + 0.45 * i) % 1.2 < 0.34
    }
  }
}
