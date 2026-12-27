import * as T from './three.js'
import { glass, ranges, displayRange, rangeLabel } from './displays.js'
import { solarVector } from './sky14.js'
import { clamp } from './flight.js'

// Cabin coordinates are metres relative to the captain's eye. The near field
// has its own depth buffer so the panel can sit centimetres from the camera.
const rad = Math.PI / 180
const touchCabin = globalThis.matchMedia?.('(pointer: coarse)')
let cabin,
  selectedRange = 0
// The external view needs enough angular resolution to see runway lights
// on a phone. The interior uses a second, near-field lens to keep the
// switches and all three physical screens reachable on narrow devices.
export let seatRaised = false
let master = ''
let pfdOpen = false
const steadyAnnunciators = globalThis.matchMedia?.(
  '(prefers-reduced-motion: reduce)',
)

// The raised seat deliberately keeps only the glareshield inside a short
// display. Project the left and right knobs at their actual depth to keep
// IAS and the other numeric windows to the right of a 100 px thumb pad.
export function stripFit(width, height, angle, lens, eyeX, high) {
  const depth =
    (high ? 0.832 : 1.112) * Math.cos(angle) +
    (high ? 0.584 : 0.294) * Math.sin(angle)
  const px = height / (2 * lens * depth)
  const left = Math.min(99, width * 0.3)
  const right = width - 5
  const scale = Math.min(1, (right - left) / (1.23 * px))
  const x = clamp(
    0,
    (left - width / 2) / px + eyeX + 0.57 * scale,
    (right - width / 2) / px + eyeX - 0.66 * scale,
  )
  return { x, scale }
}
export function cockpitLens(w, h) {
  const r = w / h
  if (seatRaised)
    return r <= 1.05
      ? clamp((2 * Math.atan(0.24 / r)) / rad, 43, 59)
      : h <= 480
        ? 44
        : 55
  if (r <= 1.05) return clamp((2 * Math.atan(0.255 / r)) / rad, 49, 68)
  return h <= 480 ? 52 : r > 2 ? 60 : 64
}
// Reserve the entire phone sightline for the runway during the crab.
// The captain is offset 155 mm to starboard of the cabin's origin.
// Reference the glass depth, so the jamb stays at the edge even when
// a narrow screen moves the eye aft to keep the instruments in view.
export function windshieldPost(aspect, lens, distance, phone) {
  const half = aspect * lens * (1.15 + distance)
  return clamp(0.155 + half * (phone ? 1 : 0.75) + 0.06, 0.71, 1.14)
}
// Ease off long-final magnification when a wind correction puts the
// runway near the edge of a portrait screen. Use the forecast rather
// than instantaneous gusts to keep the zoom steady during turbulence.
export function approachMagnification(w, h, cross = 0) {
  const zoom = h <= 480 ? 0.34 : w <= 500 ? 0.24 : 0.045
  if (w / h > 1.05) return zoom
  return zoom * clamp((25 - Math.abs(cross)) / 13)
}
// In a strong crab, a pilot looks a little way towards the aiming point.
// Keep the aircraft heading, flight director and controls in body axes.
// Remove the glance before the flare and never follow a runway behind us.
function ease(t) {
  const u = clamp(t)
  return u * u * (3 - 2 * u)
}
export function runwayGlance(w, h, c, f) {
  if (w >= 560 || w / h > 1.05 || f.ground || f.impact || c.gates ||
      c.sector === 1 || (c.takeoff && c.sector !== 2) || !(f.z < -180)) return 0
  const wind = ease((Math.abs(c.cross || 0) - 9) / 10)
  if (!wind) return 0
  const aim = Math.atan2(-(f.x || 0), 300 - f.z)
  const relative = aim - (f.heading || 0) * rad
  const delta = Math.atan2(Math.sin(relative), Math.cos(relative))
  const front = ease((38 - Math.abs(delta) / rad) / 19)
  const approach = ease((-f.z - 180) / 980)
  // Compensate for the forecast crab at the nominal 140 kt approach.
  // Basing this offset on live heading canceled part of the pilot's turn.
  const crab = Math.asin(clamp(c.cross / 140, -0.4, 0.4))
  return clamp(0.59 * (aim + crab), -0.097, 0.097) * wind * front * approach
}

// A short head movement follows sustained corrections, not every gust.
// Exponential damping makes the response independent of rendering speed.
export function followGlance(state, target, t) {
  const dt = t - state.time
  state.time = t
  if (!(dt >= 0 && dt < 1)) state.angle = target
  else state.angle += (target - state.angle) * (1 - Math.exp(-dt * 4.5))
  return state.angle
}
export function hitDeck(x, y) {
  if (!cabin) return null
  const ray = new T.Raycaster()
  ray.setFromCamera({ x: x * 2 - 1, y: 1 - y * 2 }, cabin.cam)
  return ray.intersectObjects(cabin.targets, false)[0]?.object.userData.action
}
export function commandDeck(cmd) {
  if (cmd === 'pfd-open' || cmd === 'pfd-closed') {
    pfdOpen = cmd === 'pfd-open'
    return
  }
  if (typeof cmd === 'number' && ranges.includes(cmd)) {
    selectedRange = cmd
    return
  }
  if (cmd === 'seat-high' || cmd === 'seat-low') {
    seatRaised = cmd === 'seat-high'
    return
  }
  if (cmd === 'back') return
  if (cmd?.startsWith('master-')) {
    master = cmd === 'master-clear' ? '' : cmd.slice(7)
    return
  }
  if (cmd === 'range') {
    selectedRange = ranges[(ranges.indexOf(selectedRange) + 1) % ranges.length]
    document
      .querySelector('#game')
      ?.dispatchEvent(new CustomEvent('deckrange', { detail: selectedRange }))
  }
  if (cmd === 'dim' && cabin) cabin.dim = cabin.dim === 1 ? 0.56 : 1
  if (cmd?.startsWith('screen'))
    document
      .querySelector('#game')
      ?.dispatchEvent(
        new CustomEvent('deckfocus', { detail: Number(cmd.at(-1)) }),
      )
}
// One linear sample holds tangent-space XY and roughness. Keep a flat,
// neutral tile bound until decoding finishes, including on offline starts.
function cabinGrain() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 1
  const g = tile.getContext('2d')
  g.fillStyle = '#80808c'
  g.fillRect(0, 0, 1, 1)
  const map = new T.CanvasTexture(tile)
  map.colorSpace = T.NoColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 2
  if (typeof Image === 'function') {
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => {
      map.dispose()
      map.image = image
      map.needsUpdate = true
    }
    image.src = '/grain17.webp'
  }
  return map
}

function cabinFinish(shader) {
  // The canopy pillars grow with portrait headroom. Keep the grain the
  // same size as the coaming when the player changes the seat height.
  shader.vertexShader = shader.vertexShader.replace(
    '#include <uv_vertex>',
    '#include <uv_vertex>\nvNormalMapUv.y *= length(modelMatrix[1].xyz);',
  )
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <normal_fragment_maps>',
    `vec3 grain = texture2D(normalMap, vNormalMapUv).rgb;
     vec2 slope = (grain.rg * 2.0 - 1.0) * normalScale;
     normal = normalize(tbn * vec3(slope, sqrt(max(.05, 1.0-dot(slope,slope)))));
     roughnessFactor = clamp(roughnessFactor + grain.b - .55, .32, .96);
     diffuseColor.rgb *= 1.0 + .68 * (.55 - grain.b);`,
  )
}

// Give every rounded face a common texel density, including the thin
// front edge of the glareshield and the sides of the hand grips.
function wrapBox(geo, w, h, d, x, y, z) {
  const uv = geo.attributes.uv
  const span = 0.98
  for (const { start, count, materialIndex } of geo.groups) {
    const side = materialIndex < 2
    const top = !side && materialIndex < 4
    const dx = side ? d : w
    const dy = top ? d : h
    for (let i = start; i < start + count; i++) {
      uv.setXY(
        i,
        ((uv.getX(i) - 0.5) * dx + (side ? z : x)) / span,
        ((uv.getY(i) - 0.5) * dy + (top ? z : y)) / span,
      )
    }
  }
}

function makeCabin() {
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(58, 1, 0.025, 6)
  const targets = [],
    screens = [],
    switches = [],
    leds = [],
    matCache = new Map()
  const slate = 0x45515b,
    charcoal = 0x26313a,
    edge = 0x65717a,
    dark = 0x141b21,
    trim = 0xaeb7ba
  const grain = cabinGrain()
  function padded(color, depth, roughness) {
    const m = new T.MeshStandardMaterial({
      color,
      roughness,
      normalMap: grain,
      normalScale: new T.Vector2(depth, depth),
    })
    m.onBeforeCompile = cabinFinish
    return m
  }
  const lining = padded(0x4b5661, 0.75, 0.64)
  const leather = padded(0x29323a, 0.98, 0.57)
  const rubber = padded(0x20272e, 0.87, 0.67)
  function mat(color) {
    if (typeof color !== 'number') return color
    if (!matCache.has(color))
      matCache.set(
        color,
        new T.MeshStandardMaterial({
          color,
          roughness: color === trim ? 0.33 : 0.68,
          metalness: color === trim ? 0.63 : color === edge ? 0.24 : 0.06,
        }),
      )
    return matCache.get(color)
  }
  const fixed = new Map()
  function mesh(geo, x, y, z, color, parent = scene, action) {
    const m = new T.Mesh(geo, mat(color))
    m.position.set(x, y, z)
    parent.add(m)
    if (action) {
      targets.push(m)
      m.userData.action = action
    } else if (m.material.isMeshStandardMaterial) {
      // Only fixed parts that share a transform and surface can be joined.
      // Each moving lever and each raycast target stays independent.
      if (!fixed.has(parent)) fixed.set(parent, new Map())
      const byFinish = fixed.get(parent)
      if (!byFinish.has(m.material)) byFinish.set(m.material, [])
      byFinish.get(m.material).push(m)
    }
    return m
  }
  function box(x, y, z, w, h, d, color, parent, action, r = 0.004) {
    const geo = r
      ? new T.RoundedBoxGeometry(w, h, d, r >= 0.011 ? 2 : 1, r)
      : new T.BoxGeometry(w, h, d)
    if (color.normalMap) wrapBox(geo, w, h, d, x, y, z)
    return mesh(geo, x, y, z, color, parent, action)
  }
  function knob(x, y, z, r, d, col, parent, action, fluted = false) {
    const geo = new T.CylinderGeometry(
      r,
      r,
      d,
      fluted ? 36 : r < 0.012 ? 10 : 24,
    )
    if (fluted) {
      const { position } = geo.attributes
      for (let i = 0; i < position.count; i++) {
        const a = position.getX(i),
          b = position.getZ(i)
        if (Math.cos(18 * Math.atan2(a, b)) < 0)
          position.setXYZ(i, 0.89 * a, position.getY(i), 0.89 * b)
      }
      geo.computeVertexNormals()
    }
    return mesh(geo.rotateX(Math.PI / 2), x, y, z, col, parent, action)
  }
  function pipe(points, r, col, parent, action) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    return mesh(
      new T.TubeGeometry(path, 28, r, 9, false),
      0,
      0,
      0,
      col,
      parent,
      action,
    )
  }
  function screw(x, y, z, parent, r = 0.007) {
    knob(x, y, z, r * 1.34, 0.002, dark, parent)
    knob(x, y, z + 0.001, r, 0.003, trim, parent)
    box(
      x,
      y,
      z + 0.0026,
      r * 1.55,
      r * 0.42,
      0.001,
      dark,
      parent,
      null,
      0,
    ).rotation.z = 34 * x + 71 * y
  }
  function canvasMat(w, h) {
    const cn = document.createElement('canvas')
    cn.width = w
    cn.height = h
    const map = new T.CanvasTexture(cn)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    return { g: cn.getContext('2d'), m: new T.MeshBasicMaterial({ map }) }
  }
  function face(x, y, z, w, h, m, action) {
    return mesh(new T.PlaneGeometry(w, h), x, y, z, m, scene, action)
  }
  function label(
    str,
    x,
    y,
    z,
    w,
    h,
    bg = '#242f3c',
    color = '#ebf2f6',
    action,
  ) {
    const { g, m } = canvasMat(256, 64)
    g.fillStyle = bg
    g.fillRect(0, 0, 256, 64)
    g.fillStyle = color
    g.font = 'bold 41px system-ui'
    g.textAlign = 'center'
    g.fillText(str, 128, 46, 235)
    return face(x, y, z, w, h, m, action)
  }
  const ambient = new T.HemisphereLight(0xf4faff, 0x889db2, 1.5)
  const key = new T.DirectionalLight(0xfff3de, 2.05)
  key.position.set(-2, 4, 1)
  // Soft bounce from the starboard window catches the bevels even with
  // the sun forward of the aircraft and the instrument faces in shade.
  const bounce = new T.DirectionalLight(0xddeaff, 0.91)
  bounce.position.set(1, 0.63, 0.58)
  scene.add(key, ambient, bounce)
  const cabin = {
    scene,
    cam,
    targets,
    screens,
    dim: 1,
    ambient,
    key,
    bounce,
    last: -1,
  }
  // Dashboard shell, coaming, windscreen posts and lower side consoles.
  box(0.33, -0.84, -1.05, 2.72, 0.99, 0.45, charcoal)
  box(0.33, -0.404, -0.918, 2.67, 0.141, 0.332, rubber)
  box(0.33, -0.335, -0.828, 2.86, 0.057, 0.215, leather, scene, null, 0.02)
  box(0.33, -0.343, -0.72, 2.83, 0.013, 0.02, dark)
  // Rolled coaming with joints between panels and a recessed demister grille.
  for (let i = -1; i <= 2; i++) {
    const x = 0.33 + (i - 0.5) * 0.71
    box(x, -0.32, -0.731, 0.704, 0.032, 0.047, leather, scene, null, 0.012)
    box(x, -0.308, -0.853, 0.477, 0.007, 0.063, dark)
    for (let j = -1; j <= 1; j++)
      box(x, -0.304, -0.853 + j * 0.017, 0.459, 0.004, 0.006, slate)
    for (const s of [-1, 1]) {
      box(x + s * 0.136, -0.303, -0.853, 0.008, 0.005, 0.062, charcoal)
      screw(x + s * 0.314, -0.321, -0.707, scene, 0.0048)
    }
  }
  // Removable lower fascia and side access covers with recessed joints.
  for (const [left, right, top] of [
    [-0.98, -0.546, -0.477],
    [-0.54, -0.34, -0.477],
    [-0.334, 0.284, -0.812],
    [0.29, 0.764, -0.812],
    [0.77, 1.62, -0.477],
  ]) {
    const h = 1.116 + top
    box(
      (left + right) / 2,
      top - h / 2,
      -0.824,
      right - left,
      h,
      0.026,
      lining,
      scene,
      null,
      0.009,
    )
    for (const x of [left + 0.022, right - 0.022])
      for (const y of [top - 0.023, -1.079]) screw(x, y, -0.811, scene)
  }
  for (const x of [-0.72, 0.942]) {
    box(x, -0.568, -0.806, 0.229, 0.121, 0.022, dark)
    for (let j = -2; j <= 2; j++)
      box(x, -0.568 + j * 0.019, -0.793, 0.201, 0.01, 0.018, slate).rotation.x =
        -0.3
  }
  const roof = (cabin.roof = new T.Group())
  scene.add(roof)
  const uprights = (cabin.uprights = [])
  box(0.34, 0.498, -0.68, 2.82, 0.195, 1.33, slate, roof)
  box(0.35, 0.362, -0.839, 2.76, 0.1, 0.34, leather, roof, null, 0.015)
  box(0.35, 0.314, -0.799, 2.7, 0.019, 0.052, rubber, roof)
  box(0.35, 0.311, -0.701, 2.7, 0.009, 0.013, slate, roof)
  for (const [bottom, top, r] of [
    [-0.91, -0.67, 0.052],
    [0.72, 0.565, 0.037],
    [1.62, 1.44, 0.06],
  ]) {
    const pillar = new T.Group(),
      post = new T.Group()
    scene.add(pillar)
    pillar.add(post)
    pillar.position.set((bottom + top) / 2, 0.005, -1.15)
    box(0, 0, 0, r * 2.44, 0.92, 0.067, dark, post, null, 0.011)
    box(0, 0, 0.042, r * 1.86, 0.92, 0.042, edge, post, null, 0.008)
    box(0, 0, 0.065, r * 1.74, 0.92, 0.064, lining, post, null, 0.017)
    box(0, 0, 0.097, r * 0.95, 0.92, 0.004, charcoal, post)
    box(0, 0, 0.099, r * 0.82, 0.92, 0.006, lining, post)
    for (const y of [-0.265, 0.265])
      box(0, y, 0.098, r * 1.39, 0.006, 0.009, dark, post)
    for (const y of [-0.224, 0, 0.224]) screw(0, y, 0.103, pillar, 0.0075)
    uprights.push({ pillar, post, delta: bottom - top, x: pillar.position.x })
  }
  const sideRails = (cabin.sideRails = new T.Group())
  const sidePosts = (cabin.sidePosts = new T.Group())
  scene.add(sideRails, sidePosts)
  sidePosts.position.y = -0.3
  for (const side of [-1, 1]) {
    const x = side < 0 ? -0.955 : 1.7
    box(x, -0.705, -0.08, 0.26, 0.94, 1.65, lining)
    box(x, -0.202, -0.08, 0.28, 0.072, 1.65, leather, scene, null, 0.022)
    box(x, 0.378, -0.29, 0.16, 0.77, 0.089, slate, sidePosts)
    box(x, 0.385, 0.44, 0.17, 0.86, 0.18, charcoal, sidePosts)
    box(x, 0.406, -0.36, 0.24, 0.18, 1.98, edge, sideRails)
    for (let j = 0; j < 6; j++)
      knob(
        x,
        -0.152,
        -0.33 + j * 0.074,
        0.019,
        0.036,
        j % 3 ? dark : trim,
      ).rotation.x = 1.57
  }
  box(0.32, -1.21, -0.18, 2.3, 0.15, 2.64, dark)
  // Two flush master lights. Their reflection uses the existing dashboard
  // fill light, so activating a warning never compiles a new shader variant.
  cabin.clusters = []
  const glare = (cabin.glare = new T.Group())
  scene.add(glare)
  for (const side of [-1, 1]) {
    const backing = box(
      side * 0.109,
      0,
      0,
      0.211,
      0.032,
      0.019,
      dark,
      glare,
      null,
      0.006,
    )
    for (const severity of ['warning', 'caution']) {
      const color = new T.MeshBasicMaterial({
        color: 0x291818,
        toneMapped: false,
      })
      const lamp = box(
        backing.position.x + (severity === 'warning' ? -0.049 : 0.049),
        0,
        0.011,
        0.087,
        0.019,
        0.008,
        color,
        glare,
        null,
        0.004,
      )
      cabin.clusters.push({ severity, color: lamp.material.color })
    }
  }
  // Live glass displays with physical bezels, panel screws and soft keys.
  const centers = [-0.186, 0.128, 0.463]
  for (let i = 0; i < 3; i++) {
    const x = centers[i],
      y = -0.64
    box(x, y, -0.848, 0.311, 0.338, 0.077, edge)
    box(x, y, -0.805, 0.298, 0.326, 0.034, dark)
    box(x, y, -0.786, 0.29, 0.288, 0.014, 0x020505)
    const screen = canvasMat(448, 448)
    screen.m.map.generateMipmaps = false
    screen.m.map.minFilter = T.LinearFilter
    screens.push(screen)
    face(x, y, -0.776, 0.285, 0.284, screen.m)
    // Include the bezel and its soft keys in the touch target. The ray
    // still follows the real instrument plane during head movements.
    const pad = face(x, y, -0.776, 0.311, 0.338, screen.m, 'screen' + i)
    pad.visible = false
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        screw(x + s * 0.138, y + t * 0.15, -0.787, scene, 0.0056)
    for (let j = -3; j <= 3; j++)
      box(x + j * 0.03, -0.791, -0.78, 0.021, 0.012, 0.012, edge)
  }
  // Flight guidance strip. Each numeric window is fed by the simulation.
  const strip = canvasMat(1536, 144)
  const guidance = (cabin.guidance = new T.Group())
  scene.add(guidance)
  guidance.add(face(0.033, -0.416, -0.739, 1.28, 0.108, strip.m))
  cabin.strip = strip
  for (const [i, x] of [
    -0.558, -0.35, -0.145, 0.07, 0.28, 0.49, 0.627,
  ].entries()) {
    const action =
      i === 6
        ? 'master'
        : i === 1
          ? 'speed'
          : i < 2
            ? 'dim'
            : i < 6
              ? 'range'
              : 'dim'
    knob(x, -0.404, -0.733, 0.035, 0.016, dark, guidance)
    knob(x, -0.404, -0.724, 0.031, 0.004, edge, guidance)
    const k = knob(
      x,
      -0.404,
      -0.712,
      0.027,
      0.038,
      i === 0 || i === 6 ? charcoal : trim,
      guidance,
      action,
      true,
    )
    knob(
      x,
      -0.404,
      -0.691,
      0.021,
      0.006,
      i === 0 || i === 6 ? edge : 0xa5adb2,
      guidance,
      action,
    )
    box(x, -0.39, -0.686, 0.005, 0.014, 0.005, dark, guidance, action, 0.001)
    switches.push(k)
  }
  // Overhead circuit breakers, illuminated warnings and reading lights
  for (let j = -5; j <= 7; j++) {
    const x = j * 0.097
    box(x, 0.356, -0.649, 0.086, 0.076, 0.046, dark, roof)
    box(
      x,
      0.361,
      -0.62,
      0.047,
      0.034,
      0.021,
      j === -3 || j === 5 ? 0x9f372b : edge,
      roof,
    )
    box(
      x,
      0.337,
      -0.623,
      0.037,
      0.004,
      0.013,
      new T.MeshBasicMaterial({ color: j % 4 ? 0x80c7ad : 0xffb753 }),
      roof,
    )
  }
  // Landing gear lever and annunciator panel beside engine display
  box(0.698, -0.635, -0.794, 0.137, 0.316, 0.048, leather)
  for (const s of [-1, 1])
    for (const t of [-1, 1])
      screw(0.698 + s * 0.052, -0.635 + t * 0.142, -0.77, scene, 0.005)
  label('GEAR', 0.698, -0.51, -0.764, 0.101, 0.026, '#141a23', '#ddd', 'gear')
  for (const [x, y] of [
    [0.698, -0.549],
    [0.676, -0.576],
    [0.72, -0.576],
  ]) {
    leds.push(
      box(
        x,
        y,
        -0.763,
        0.028,
        0.016,
        0.009,
        new T.MeshBasicMaterial({ color: 0x39ff89 }),
      ),
    )
  }
  box(0.698, -0.672, -0.766, 0.03, 0.119, 0.018, blackColor())
  function blackColor() {
    return 0x030609
  }
  const gear = new T.Group()
  scene.add(gear)
  box(0, 0, 0, 0.015, 0.019, 0.077, trim, gear, 'gear')
  knob(0, 0, 0.039, 0.028, 0.029, dark, gear, 'gear').rotation.y = 1.57
  cabin.gear = gear
  cabin.leds = leds
  // Captain's control column, hand grips, trim switches and horn buttons.
  const column = new T.Group(),
    wheel = new T.Group()
  scene.add(column)
  column.add(wheel)
  column.position.set(-0.206, -0.708, -0.536)
  box(0, -0.246, -0.034, 0.066, 0.482, 0.069, leather, column, 'stick', 0.016)
  knob(0, 0, 0, 0.049, 0.095, dark, wheel, 'stick')
  knob(0, 0, -0.022, 0.051, 0.009, edge, wheel)
  box(0, 0, 0.052, 0.122, 0.08, 0.049, leather, wheel, 'stick', 0.015)
  box(0, 0, 0.079, 0.104, 0.059, 0.008, edge, wheel, 'stick')
  box(0, 0, 0.082, 0.098, 0.053, 0.008, dark, wheel, 'stick')
  for (const s of [-1, 1]) screw(s * 0.038, 0, 0.086, wheel, 0.0045)
  for (let k = -1; k <= 1; k++)
    box(
      0,
      k * 0.01,
      0.087,
      0.042 + k * 0.017,
      0.004,
      0.002,
      trim,
      wheel,
      'stick',
      0,
    )
  for (const [x, text, action] of [
    [0.205, 'BRAKE', 'brake'],
    [0.311, 'THRUST', 'throttle'],
    [0.432, 'FLAPS', 'flaps'],
  ]) {
    label(
      text,
      x,
      -0.804,
      -0.433,
      0.088,
      0.029,
      '#212d35',
      '#f1eece',
      action,
    ).rotation.x = -1.26
  }
  for (const s of [-1, 1]) {
    pipe(
      [
        [0, 0, 0.01],
        [s * 0.076, -0.016, 0.015],
        [s * 0.127, 0.007, 0.034],
        [s * 0.134, 0.086, 0.046],
      ],
      0.016,
      dark,
      wheel,
      'stick',
    )
    box(
      s * 0.132,
      0.065,
      0.047,
      0.05,
      0.103,
      0.055,
      rubber,
      wheel,
      'stick',
      0.021,
    )
    for (let j = 0; j < 4; j++)
      box(s * 0.132, 0.032 + j * 0.014, 0.073, 0.031, 0.005, 0.006, dark, wheel)
    box(s * 0.125, 0.091, 0.044, 0.054, 0.008, 0.052, edge, wheel)
    box(
      s * 0.113,
      0.112,
      0.037,
      0.062,
      0.042,
      0.054,
      dark,
      wheel,
      'stick',
      0.012,
    )
    box(
      s * 0.112,
      0.119,
      0.067,
      0.032,
      0.018,
      0.013,
      s === -1 ? 0xea4033 : trim,
      wheel,
      'stick',
    )
  }
  cabin.wheel = wheel
  cabin.column = column
  // Thrust quadrant and flight detents on the centre pedestal
  const pedestal = new T.Group()
  cabin.pedestal = pedestal
  scene.add(pedestal)
  box(0.325, -0.904, -0.33, 0.36, 0.362, 0.578, charcoal, pedestal)
  box(0.325, -0.718, -0.335, 0.359, 0.026, 0.559, lining, pedestal, null, 0.011)
  for (const x of [0.154, 0.496])
    box(x, -0.706, -0.335, 0.014, 0.017, 0.542, edge, pedestal)
  for (const x of [0.203, 0.279, 0.338, 0.444]) {
    box(x, -0.704, -0.447, 0.035, 0.008, 0.305, edge, pedestal)
    box(x, -0.702, -0.447, 0.026, 0.009, 0.301, dark, pedestal)
    if (x !== 0.279)
      for (let i = -3; i <= 3; i++)
        box(
          x - 0.03,
          -0.704,
          -0.46 + i * 0.031,
          i % 3 ? 0.011 : 0.019,
          0.003,
          0.005,
          trim,
          pedestal,
          null,
          0,
        )
  }
  const handles = []
  for (const [x, action, col] of [
    [0.203, 'brake', dark],
    [0.279, 'throttle', charcoal],
    [0.338, 'throttle', charcoal],
    [0.444, 'flaps', 0xd8d9cd],
  ]) {
    const pivot = new T.Group()
    pedestal.add(pivot)
    pivot.position.set(x, -0.787, -0.456)
    box(0, 0.085, 0, 0.017, 0.172, 0.022, trim, pivot, action)
    const throttle = action === 'throttle'
    box(0, 0.14, 0, 0.034, 0.014, 0.043, edge, pivot)
    box(
      0,
      0.163,
      0,
      0.056,
      0.051,
      0.065,
      throttle ? rubber : col,
      pivot,
      action,
      0.014,
    )
    if (throttle) {
      const number = label(
        x < 0.3 ? '1' : '2',
        0,
        0.163,
        0.033,
        0.047,
        0.031,
        '#151c21',
        '#ebe7d9',
        action,
      )
      pivot.add(number)
    }
    box(
      0,
      0.189,
      0.012,
      0.04,
      0.004,
      0.007,
      action === 'brake' ? 0xff4433 : throttle ? edge : dark,
      pivot,
      action,
    )
    handles.push(pivot)
  }
  cabin.handles = handles
  for (const [x, text, action] of [
    [0.193, 'BRK', 'brake'],
    [0.305, 'THR', 'throttle'],
    [0.449, 'FLP', 'flaps'],
  ]) {
    const caption = label(
      text,
      x,
      -0.698,
      -0.332,
      0.086,
      0.032,
      '#263447',
      '#fafafa',
      action,
    )
    caption.rotation.x = -1.57
    pedestal.add(caption)
  }
  // Narrow panels present these as digital readouts in the ENG tray.
  // Group their cases and needles together so they never float by the stick.
  const standby = (cabin.standby = new T.Group())
  scene.add(standby)
  for (const [index, y] of [-0.553, -0.717].entries()) {
    knob(-0.446, y, -0.796, 0.079, 0.071, dark, standby)
    knob(-0.446, y, -0.762, 0.074, 0.005, trim, standby)
    const { g, m } = canvasMat(256, 256)
    g.fillStyle = '#060809'
    g.fillRect(0, 0, 256, 256)
    for (let j = 0; j < (index ? 50 : 60); j++) {
      g.save()
      g.translate(128, 128)
      g.rotate((j * Math.PI) / (index ? 25 : 30))
      g.fillStyle = 'white'
      g.fillRect(-1, -119, 3, j % 5 ? 7 : 15)
      if (!(j % 5)) {
        g.font = 'bold 26px monospace'
        g.textAlign = 'center'
        g.fillText(index ? j / 5 : j / 5 || 12, 0, -80)
      }
      g.restore()
    }
    mesh(new T.CircleGeometry(0.068, 48), -0.446, y, -0.758, m, standby)
    const needles = []
    for (let j = 0; j < 2; j++) {
      const needle = new T.Group()
      standby.add(needle)
      needle.position.set(-0.446, y, -0.753 + j * 0.003)
      box(
        0,
        0.023 - j * 0.007,
        0,
        0.004,
        0.05 - j * 0.014,
        0.002,
        j ? 0xffb356 : 0xe8ebef,
        needle,
        null,
        0,
      )
      needles.push(needle)
    }
    cabin['clock' + index] = needles
  }
  for (const [parent, byFinish] of fixed) {
    for (const [material, parts] of byFinish) {
      if (parts.length < 2) continue
      const geometry = T.mergeGeometries(
        parts.map((part) => {
          part.updateMatrix()
          const geo = part.geometry
          return (geo.index ? geo.toNonIndexed() : geo).applyMatrix4(
            part.matrix,
          )
        }),
      )
      parent.remove(...parts)
      parent.add(new T.Mesh(geometry, material))
    }
  }
  return cabin
}
// Keep the phone canvases close to twice the projected glass resolution.
// This reduces GPU uploads and prevents linear sampling from skipping
// entire strokes of a digit at 60–90 CSS pixels per instrument.
function sizePanel(b, size) {
  const resize = ({ g, m }, w, h) => {
    if (g.canvas.width === w) return
    m.map.dispose()
    g.canvas.width = w
    g.canvas.height = h
  }
  for (const screen of b.screens) resize(screen, size, size)
  const width = Math.min(1536, size * 5)
  resize(b.strip, width, (width * 3) / 32)
  const g = b.strip.g
  g.setTransform(width / 1536, 0, 0, width / 1536, 0, 0)
  const fascia = g.createLinearGradient(0, 0, 0, 144)
  fascia.addColorStop(0, '#151d24')
  fascia.addColorStop(0.28, '#313e49')
  fascia.addColorStop(1, '#242e38')
  b.strip.fascia = fascia
  b.strip.m.map.generateMipmaps = size === 448
  b.strip.m.map.minFilter =
    size === 448 ? T.LinearMipmapLinearFilter : T.LinearFilter
  b.panelSize = size
}
// Pick an information density for the physical glass, not the viewport.
// At 1366 x 768 the main screen projects to about 160 px. Full tape
// labels would be 6 px there even on a retina display. Use the same
// legible attitude, range and engine dials as the expanded phone deck.
// Do not switch density as the pilot pans or the head bobs.
export function glassDensity(height, lens, seatDistance, eyeY, down) {
  const depth = (0.776 + seatDistance) * Math.cos(down) +
    (0.64 + eyeY) * Math.sin(down)
  const width = height * 0.285 / (2 * lens * Math.max(0.1, depth))
  return width < 135 ? 'micro' : width < 265 ? 'dial' : 'tapes'
}
// The enlarged PFD already shows attitude. Use the small panel for
// cross-track error and the signed vertical deviation from a 3° path.
export function precisionScan(f, c) {
  const lateral = Math.round((f.err ?? -f.x) || 0)
  const track = Math.abs(lateral) + ' m' + (lateral > 0 ? ' L' : lateral < 0 ? ' R' : '')
  const ground = f.ground || f.rolling
  if (!ground && !c.takeoff && !c.gates && (!c.route || c.sector === 2) && f.z <= 0) {
    const above = Math.round((f.h - (300 - f.z) * 0.0524) * 3.28084)
    return ['GLIDE FT', (above > 0 ? '+' : '') + above, track, Math.abs(above) > 70]
  }
  return [ground ? 'GS KT' : 'WIND KT',
    String(Math.round(ground ? f.groundSpeed || 0 : Math.abs(f.wind || 0))), track, false]
}
function drawPrecision(g, f, c) {
  const [label, value, track, caution] = precisionScan(f,c)
  const scale = g.canvas.width / 400
  g.setTransform(scale, 0, 0, scale, 0, 0)
  g.fillStyle = '#091b2b'
  g.fillRect(0,0,400,400)
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  for (const [v,y,s,tone] of [
    [label, 69, 77, '#83efff'],
    [value, 175, 114, caution ? '#ffb363' : '#fbfeff'],
    ['OFFSET', 264, 77, '#83efff'],
    [track, 370, 112, '#72ffe0'],
  ]) {
    g.font = '700 ' + s + 'px Condensed, sans-serif'
    g.fillStyle = tone
    g.fillText(v, 200, y, 381)
  }
}
function updatePanel(b, c, f, mobile, layout) {
  const range = displayRange(f, c, selectedRange)
  const g = b.strip.g
  g.fillStyle = b.strip.fascia
  g.fillRect(0, 0, 1536, 144)
  g.fillStyle = '#485460'
  g.fillRect(0, 139, 1536, 3)
  const labels = ['', 'IAS  KT', 'HDG', 'ALT  FT', 'V/S', 'MAP']
  if (c.route) {
    labels[1] = f.t < f.adjustingUntil ? 'CRZ KT' : f.ap ? 'AP KT' : 'TGT KT'
  }
  const values = [
    '',
    Math.round(
      c.route && f.t < f.adjustingUntil
        ? f.selected + 240
        : c.route
          ? (f.speedBug ??
            (c.sector === 0
              ? 165
              : c.sector === 2
                ? 140
                : (f.selected || 25) + 240))
          : f.v,
    ),
    String(
      (360 + Math.round((f.course ?? c.a.hdg) + f.heading)) % 360,
    ).padStart(3, '0'),
    Math.round(f.h * 3.28084 + (f.base ?? c.a.elev)),
    Math.round(f.vs * 196.85),
    rangeLabel(c, range).toUpperCase(),
    '',
  ]
  const slots = [-0.558, -0.35, -0.145, 0.07, 0.28, 0.49]
  if (mobile) {
    labels[1] = c.route ? labels[1].split(' ')[0] : 'IAS'
    labels[3] = 'MSL'
    values[5] = values[5].replace(' KM', 'KM')
  }
  // On phones the top corners already show IAS and vertical speed.
  // Use the guidance strip for speed references and actual wing angle
  // of attack. Retain the selected-speed control in full flight mode.
  if (layout === 'micro') {
    if (!c.route && !c.gates) {
      labels[1] = c.takeoff ? 'VR' : 'VREF'
      values[1] = Math.round(c.takeoff ? f.perf?.vr ?? 136 : f.perf?.ref ?? 140)
    }
    if (!f.rolling && !f.ground && Number.isFinite(f.alpha)) {
      labels[4] = 'AOA'
      values[4] = f.alpha.toFixed(1) + '°'
    }
  }
  g.textAlign = 'center'
  const compactStrip = mobile || layout !== 'tapes'
  for (let j = 1; j <= 5; j++) {
    // Viewed from the captain's seat the projecting knobs are slightly
    // farther apart than their mounts. Centre each value between the caps.
    const center = (slots[j - 1] + slots[j]) / 2
    const x = (center * 1.026 + 0.607) * 1200
    g.font = mobile ? '700 66px Condensed, sans-serif' :
      compactStrip ? '700 42px Barlow, sans-serif' : 'bold 34px monospace'
    g.fillStyle = '#ffffff'
    g.fillText(labels[j], x, mobile ? 50 : 38, 158)
    g.fillStyle = '#64727e'
    g.fillRect(x - 81, mobile ? 55 : 46, 162, mobile ? 88 : 96)
    g.fillStyle = '#01070d'
    g.fillRect(x - 81, mobile ? 53 : 44, 162, mobile ? 86 : 96)
    g.font = mobile ? '700 97px Condensed, sans-serif' :
      compactStrip ? '700 78px Barlow, sans-serif' : 'bold 68px monospace'
    g.fillStyle = j === 4 && labels[4] === 'AOA' && (f.stall || f.nearStall)
      ? '#ff805c' : '#ffda93'
    g.fillText(values[j], x, mobile ? 130 : 120, 149)
  }
  b.strip.m.map.needsUpdate = true
  for (let j = 0; j < 3; j++) {
    const { g, m } = b.screens[j]
    if (j === 0 && mobile && pfdOpen) drawPrecision(g, f, c)
    else glass(g, f, c, j, range, true, layout === 'micro', layout === 'dial')
    m.map.needsUpdate = true
    m.color.setScalar(b.dim)
  }
}

// A hollow flight path vector follows actual ground velocity, including
// drift and sink, in the outside camera. Hide it as the nose flares.
const flightPath = new T.Vector3()
function projectVelocity(camera, f, w, h) {
  const dot = document.getElementById('pathVector')
  if (!dot) return
  flightPath
    .set(f.vx || 0, f.vs || 0, -(f.vz || 0))
    .transformDirection(camera.matrixWorldInverse)
  const z = -flightPath.z
  const x = 0.5 + (flightPath.x * camera.projectionMatrix.elements[0]) / (2 * z)
  const y = 0.5 - (flightPath.y * camera.projectionMatrix.elements[5]) / (2 * z)
  dot.hidden = !(
    z > 0.2 &&
    x > 0.08 &&
    x < 0.92 &&
    y > 0.12 &&
    y < 0.7 &&
    f.v > 45 &&
    !f.ground &&
    !f.rolling &&
    (f.clearance ?? f.h) > 10
  )
  if (!dot.hidden)
    dot.style.transform = `translate3d(${Math.round(x * w)}px,${Math.round(y * h)}px,0) translate(-50%,-50%)`
}
const sunLocal = new T.Quaternion()
export function prepareCabin(renderer, env) {
  cabin ??= makeCabin()
  cabin.scene.environment = env ?? null
  return renderer.compileAsync(cabin.scene, cabin.cam)
}
export function renderCabin(
  renderer,
  c,
  f,
  look,
  tilt,
  w,
  h,
  outside,
  environment,
  attitude,
  glance = 0,
) {
  cabin ??= makeCabin()
  const b = cabin,
    cam = b.cam
  const night = c.time === 'Night'
  const low = /Dusk|Dawn/.test(c.time)
  const cloudy = /Fog|Storm|Rain/.test(c.vis)
  b.scene.environment = environment ?? null
  b.scene.environmentIntensity = night ? 0.09 : 0.2
  const sun = solarVector(c)
  if (attitude) {
    sunLocal.copy(attitude).invert()
    b.scene.environmentRotation.setFromQuaternion(sunLocal)
    b.key.position.fromArray(sun).applyQuaternion(sunLocal)
  }
  b.key.color.set(
    night ? 0xbad4ff : cloudy ? 0xe4eeff : low ? 0xffc382 : 0xfff3e1,
  )
  b.key.intensity = night ? 0.39 : cloudy ? 0.69 : low ? 1.53 : 1.86
  b.ambient.intensity = night ? 0.66 : low ? 1.52 : 1.92
  b.bounce.intensity = night ? 0.27 : low ? 0.6 : 0.91
  const pulse = !master
    ? 0
    : steadyAnnunciators?.matches || master === 'caution'
      ? 1
      : 0.78 + 0.22 * Math.cos(performance.now() * 0.0063)
  b.bounce.color.setHex(
    master === 'warning' ? 0xff2917 : master ? 0xffad32 : 0xddeaff,
  )
  b.bounce.intensity += pulse * (night ? 1.6 : 2.9)
  for (const lamp of b.clusters) {
    const red = lamp.severity === 'warning'
    if (lamp.severity === master)
      lamp.color.setRGB(pulse, (red ? 0.029 : 0.49) * pulse, 0.006)
    else lamp.color.setHex(red ? 0x491d1b : 0x453425)
  }
  const aspect = w / h
  const portrait = aspect <= 1.05
  const small = h < 480
  const shortDeck = !portrait && h <= 480 && !seatRaised
  const raisedDeck = !portrait && h <= 480 && seatRaised
  const narrow = clamp((1.33 - aspect) / 0.43)
  const fov = portrait ? 78 : shortDeck ? 62 : aspect > 2 ? 61 : 66
  const lens = Math.tan((fov * rad) / 2)
  const framing = Math.min(Math.max(1, w - 97) / 0.91, 0.43 * h)
  // A shallower sightline on short phones exposes more windshield and
  // less of the coaming. Pin the lower edge of the glass at 97.5% height.
  const eyeY = shortDeck ? -0.11 : -0.014
  const seatDistance = portrait
    ? Math.max(0.08, h / (2 * lens * framing) - 0.76)
    : shortDeck
      ? 0.485
      : 0.063 + 0.078 * narrow
  const bottom = clamp(1 - (small ? 115 : 138) / h, 0.68, 0.763)
  const eyeDown = portrait
    ? Math.atan2(0.765, 0.776 + seatDistance) -
      Math.atan(2 * (bottom - 0.5) * lens)
    : shortDeck
      ? Math.atan2(0.7755 + eyeY, 0.776 + seatDistance) - Math.atan(0.95 * lens)
      : 0.308
  const largeDeck = !portrait && h >= 620 && w >= 960
  // Seat the coaming just above the thumb pads. The physical displays
  // and raycast targets share this projection, including while panning.
  const phone = portrait && w < 560
  const windowShift = phone && !seatRaised
    ? 0.009 + 0.05 * clamp((h - 575) / 130) + 0.033 * clamp((h - 680) / 165)
    : 0
  const raise = seatRaised
    ? eyeDown -
      (raisedDeck
        ? Math.atan2(0.65, 0.859) - Math.atan((1 - 1 / h) * lens)
        : portrait
          ? 0.03
          : largeDeck
            ? 0.2
            : 0.125)
    : 0
  // The engine screen ends at x=.6055 m. Keep 66 CSS pixels clear on
  // its right for the throttle, including on very tall portrait displays.
  const railShift =
    phone && !seatRaised
      ? clamp(0.6055 - 0.155 - (w / 2 - 66) / framing, 0, 0.09)
      : 0
  // Keep the IAS window and its selector together at the left edge.
  // In split landscape keep IAS beyond the right rim of the thumb pad.
  b.guidance.scale.x = phone ? 0.89 : 1
  b.guidance.position.x = phone
    ? 0.028 + railShift + Math.max(0, 0.605 - (w / 2 - 10) / framing)
    : 0
  const thumbClearance = !portrait && small ? 0.14 * clamp((450 - w) / 100) : 0
  if (raisedDeck || shortDeck) {
    const fit = stripFit(
      w,
      h,
      eyeDown - raise,
      lens,
      0.155 * narrow - thumbClearance,
      raisedDeck,
    )
    b.guidance.scale.x = fit.scale
    b.guidance.position.x = fit.x
  }
  // The high portrait seat looks over the hood. A clipped strip of glass
  // under the controls adds no information. Keep the lamp pod just above it.
  const highPortrait = seatRaised && portrait
  b.glare.position.set(
    highPortrait ? 0.155 : 0,
    highPortrait ? -0.286 : -0.315,
    highPortrait ? -0.968 : -0.706,
  )
  b.glare.scale.x = highPortrait ? 0.63 : 1
  b.glare.rotation.x = highPortrait ? -0.98 : 0
  cam.aspect = aspect
  cam.fov = fov
  cam.updateProjectionMatrix()
  // The cabin uses a wider near lens. Pivot its view around the instrument
  // strip so the wide-angle windscreen follows the glance without sliding
  // the speed or gear controls off a narrow screen. Free look stays 1:1.
  const nearGlance = glance * 0.32
  cam.rotation.set(-eyeDown + raise + windowShift - tilt, -look - nearGlance, 0, 'YXZ')
  cam.position.set(
    0.024 * Math.sin(look) + 0.155 * narrow - thumbClearance + railShift,
    seatRaised ? (largeDeck ? 0.095 : highPortrait ? 0.39 : 0.18) : eyeY,
    seatRaised ? (largeDeck ? 0.185 : 0.12) : seatDistance,
  )
  cam.position.x -= (cam.position.z + 0.86) * Math.tan(nearGlance)
  // The wide windshield cutout follows the same projection as its pillars.
  const headroom = seatRaised
    ? portrait
      ? 1.01
      : 0.325
    : portrait
      ? clamp(
          (0.84 + seatDistance) *
            Math.tan(Math.atan(0.83 * lens) - eyeDown + windowShift) -
            0.313,
          0,
          1.45,
        )
      : shortDeck
        ? 0.715
        : 0
  // Side rails should meet the roof when the tablet view looks aft.
  b.sideRails.position.y = headroom
  b.sidePosts.scale.y = 1 + b.sideRails.position.y / 0.76
  const jamb = portrait
    ? windshieldPost(aspect, lens, cam.position.z, phone)
    : shortDeck || raisedDeck ? 0.835 : 0
  if (
    headroom !== b.roof.position.y ||
    jamb !== b.jamb ||
    phone !== b.phone ||
    railShift !== b.railShift
  ) {
    b.phone = phone
    b.jamb = jamb
    b.railShift = railShift
    b.roof.position.y = headroom
    for (const { pillar, post, delta, x } of b.uprights) {
      pillar.position.x = railShift + (jamb && x > 0 && x < 1
        ? jamb : x + (phone ? Math.sign(x) * 0.067 : 0))
      pillar.rotation.z = Math.atan2(delta, 0.75 + headroom)
      pillar.rotation.x = -Math.atan2(0.265, 0.75 + headroom)
      post.scale.y = 1 + headroom / 0.78
      pillar.position.y = 0.005 + headroom * 0.5
    }
  }
  const mobile =
    Math.min(w, h) < 520 || (portrait && w < 850 && touchCabin?.matches)
  // Keep the same instrument layout while the pilot pans.
  const clipped =
    phone || highPortrait || raisedDeck || (shortDeck && w / 2 < 102 + 0.38 * h)
  b.standby.visible = !clipped
  const layout = glassDensity(h, lens, cam.position.z, cam.position.y,
    eyeDown - raise - windowShift)
  const panelSize = layout === 'tapes'
    ? 448
    : layout === 'dial'
      ? 320
      : Math.min(w, h) <= 360
        ? 128
        : w < 560 || shortDeck
          ? 192
          : 256
  if (seatRaised) projectVelocity(outside, f, w, h)
  if (
    f.t < b.last ||
    f.t - b.last > 0.063 ||
    f.done ||
    b.panelSize !== panelSize ||
    b.layout !== layout
  ) {
    if (b.panelSize !== panelSize) sizePanel(b, panelSize)
    b.layout = layout
    updatePanel(b, c, f, mobile, layout)
    b.last = f.t
  }
  // A narrow viewport backs the lens away from the control column.
  // Reposition near controls so they stay below the primary scan.
  // The column runs down and forward below the display. Leave room for
  // the upper horn to clear the PFD even with roll and pitch combined.
  const travel = (f.stickY || 0) * 0.063
  const backedOff = portrait || shortDeck
  b.column.position.y = (backedOff ? -0.85 : -0.738) + Math.min(0, travel) * 0.9
  b.pedestal.position.y = backedOff ? -0.09 : 0
  b.column.position.z = -0.536 + travel
  b.wheel.rotation.z = -(f.stickX || 0) * 1.34
  b.gear.position.set(0.698, -0.62 - f.gear * 0.101, -0.723)
  b.leds.forEach((l) =>
    l.material.color.setHex(
      f.gear === 1 ? 0x2afe79 : f.gear === 0 ? 0x39433c : 0xff9d27,
    ),
  )
  b.handles.forEach(
    (p, i) =>
      (p.rotation.x =
        i === 0
          ? f.brakePressure * 0.64
          : i === 3
            ? f.flaps * 0.98 - 0.52
            : 0.46 - (f.lever ?? f.power) * 0.0094),
  )
  b.clock0[0].rotation.z = -f.t * 6 * rad
  b.clock0[1].rotation.z = -f.t * 0.1 * rad
  const feet = f.h * 3.28084 + (f.base ?? c.a.elev)
  b.clock1[0].rotation.z = (-feet * Math.PI) / 500
  b.clock1[1].rotation.z = (-feet * Math.PI) / 5000
  renderer.autoClear = false
  try {
    renderer.clearDepth()
    renderer.render(b.scene, cam)
  } finally {
    renderer.autoClear = true
  }
}
