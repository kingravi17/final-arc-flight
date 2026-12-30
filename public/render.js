import {horizonMesh50} from './range50.js'
import {prepareNature53,warmNature53} from './nature53.js'
import {dressVillage50,prepareLife50,glaze50} from './finish50.js'
import {valley49} from './surface49.js'
import {advanceTide49} from './currents49.js'
import {flyoverPose,flyoverCamera} from './flyover38.js'
import { followTerrain, trackTower } from './diversion34.js'
import { makeLens } from './lens16.js'
import {hotSection42} from './exhaust42.js'
import {shadowSlopes37,drift37} from './daylight37.js'
import { lightRig } from './light16.js'
import { hangarLight, surfaceOptics } from './optics16.js'
import { meter, pixelBudget } from './performance15.js'
import { valleyGates50,arrival50 } from './leh50.js'
import { predictedGate } from './missions.js'
import { streaks, cap } from './rain14.js'
import {materialQuality42} from './material42.js'
import { impactFX } from './impact.js'
import { buildingPose41, impact41 } from './impact41.js'
import * as T from './three.js'
import {
  prepareCabin,
  renderCabin,
  seatRaised,
  cockpitLens,
  approachMagnification,
  runwayGlance,
  followGlance,
} from './cockpit.js'
import { airframe } from './fleet.js'
import { traffic } from './traffic.js'
import { airliner } from './airframe.js'
import {streaming45} from './stream45.js'
import { buildWorld } from './environment.js'
import { papi, clamp, windAt } from './flight.js'
import { chaseBearing, draw as basic } from './scene.js'
let engine,
  lens,
  disabled = false,
  level
const rad = Math.PI / 180
// Draw rain between the exterior and the three-dimensional cabin. The
// windshield frame, cockpit instruments and overhead block these streaks.
function textureForIntercept() {
  const cn = document.createElement('canvas')
  cn.width = cn.height = 96
  const g = cn.getContext('2d')
  for (const [color, width] of [
    ['#071523', 14],
    ['#ffffff', 7],
  ]) {
    g.beginPath()
    g.arc(48, 48, 17, 0, Math.PI * 2)
    g.moveTo(6, 48)
    g.lineTo(31, 48)
    g.moveTo(65, 48)
    g.lineTo(90, 48)
    g.moveTo(48, 10)
    g.lineTo(48, 31)
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke()
  }
  return new T.CanvasTexture(cn)
}
let rain
function cabinRain(f, c, w, h) {
  if (c.vis !== 'Rain' && c.vis !== 'Storm') return
  if (!rain) {
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(90, 1, 0.1, 2)
    const mesh = new T.BufferGeometry()
    const pos = new T.BufferAttribute(new Float32Array(cap * 18), 3)
    const colors = new T.BufferAttribute(new Float32Array(cap * 24), 4)
    mesh.setAttribute('color', colors)
    mesh.setAttribute('position', pos)
    const mat = new T.MeshBasicMaterial({
      side: T.DoubleSide,
      color: 0xd4eafe,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      fog: false,
    })
    const lines = new T.Mesh(mesh, mat)
    lines.frustumCulled = false
    scene.add(lines)
    cam.position.z = 1
    rain = { scene, cam, mesh, pos, mat }
  }
  const { scene, cam, mesh, pos, mat } = rain
  const colors = mesh.attributes.color
  const count = streaks(f, c, w, h, (i, x0, y0, x1, y1, width, alpha) => {
    const x = (x0 * 2) / w - 1,
      y = 1 - (2 * y0) / h,
      a = (x1 * 2) / w - 1,
      b = 1 - (2 * y1) / h,
      r = width / w,
      k = i * 6
    for (let j = 0; j < 6; j++)
      colors.setXYZW(k + j, 1, 1, 1, (j === 2 || j > 3 ? 1.15 : 0.34) * alpha)
    pos.setXYZ(k, x - r, y, 0)
    pos.setXYZ(k + 1, x + r, y, 0)
    pos.setXYZ(k + 2, a - r, b, 0)
    pos.setXYZ(k + 3, x + r, y, 0)
    pos.setXYZ(k + 4, a + r, b, 0)
    pos.setXYZ(k + 5, a - r, b, 0)
  })
  colors.needsUpdate = true
  mesh.setDrawRange(0, count * 6)
  mat.opacity = c.vis === 'Storm' && f.t % 12.3 < 0.107 ? 1.6 : 1
  pos.needsUpdate = true
  engine.autoClear = false
  try {
    engine.render(scene, cam)
  } finally {
    engine.autoClear = true
  }
}
function init() {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
  })
  if (!gl) throw Error('WebGL 2 unavailable')
  engine = new T.WebGLRenderer({ canvas, context: gl, antialias: false })
  lens = makeLens(engine)
  reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  canvas.id = 'viewport'
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
  document.querySelector('#world').after(canvas)
  canvas.addEventListener('webglcontextlost', () => {
    disabled = true
    document.body.classList.add('basic')
    canvas.hidden = true
  })
}
let hall, reducedMotion
const mobileInput = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)')
const upAxis = new T.Vector3(0,1,0)
const sockVector = new T.Vector3()
// Soft, uneven droplets replace the round lamp texture on wet wheels.
// Shared by the spray sprites for the entire lifetime of a wet airfield.
function sprayTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 192
  canvas.height = 96
  const g = canvas.getContext('2d')
  let seed = 915
  const sample = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 580; i++) {
    const a = sample() * Math.PI * 2,
      r = sample() ** 0.68
    const x = 96 + Math.cos(a) * r * 79,
      y = 52 + Math.sin(a) * r * 32
    const s = 1 + sample() ** 2 * 13
    const grad = g.createRadialGradient(x, y, 0, x, y, s)
    grad.addColorStop(
      0,
      'rgba(255,255,255,' + (0.18 + 0.34 * sample()) * (1 - r * 0.85) + ')',
    )
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(x - s, y - s, s * 2, s * 2)
  }
  for (let i = 0; i < 1850; i++) {
    const x = (sample() - 0.5) * 184,
      y = (sample() - 0.5) * 89
    if ((x * x) / 8400 + (y * y) / 2000 > 1) continue
    g.fillStyle = 'rgba(255,255,255,' + (0.14 + sample() * 0.48) + ')'
    g.fillRect(96 + x, 48 + y, 0.38 + sample(), 1.4)
  }
  return new T.CanvasTexture(canvas)
}
// Staggered wisps are anchored to each tyre. Their lowest opaque pixels
// stay clear of the runway plane even when viewed from just above it.
function tyreVapour() {
  const cn = document.createElement('canvas')
  cn.width = cn.height = 128
  const g = cn.getContext('2d')
  let seed = 918
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 92; i++) {
    const a = random() * Math.PI * 2,
      r = Math.sqrt(random()) * 40
    const x = 64 + Math.cos(a) * r,
      y = 64 + Math.sin(a) * r * 0.76,
      size = 9 + random() * 13
    const glow = g.createRadialGradient(x, y, 0, x, y, size)
    glow.addColorStop(0, 'rgba(255,255,255,' + (0.4 - 0.006 * r) + ')')
    glow.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = glow
    g.fillRect(x - size, y - size, 2 * size, 2 * size)
  }
  return new T.CanvasTexture(cn)
}
// Airport meshes share textures, materials and geometry across hundreds of
// draws. Dispose each shared resource once, including secondary water maps.
export function releaseScene(scene) {
  const resources = new Set([scene.environment])
  const include = (m) => {
    if (!m) return
    resources.add(m.userData?.grain)
    resources.add(m.map)
    resources.add(m.bumpMap)
    resources.add(m)
  }
  scene.traverse((o) => {
    resources.add(o.geometry)
    if (Array.isArray(o.material)) o.material.forEach(include)
    else include(o.material)
    if (o.isReflector || o.isInstancedMesh) resources.add(o)
  })
  for (const item of resources) item?.dispose()
}
let navalScene, navalKey
function clearLand() {
  level?.districts?.dispose()
  level?.vapour?.dispose()
  level?.mist?.dispose()
  level?.rig.dispose()
  if (level) releaseScene(level.scene)
  level = null
}
function clearDeck(){
  navalScene?.dispose()
  navalScene = null
}
function build(c, key, preset) {
  clearDeck()
  clearLand()
  const scene = new T.Scene()
  terrainMaps.materialTier50(c,preset)
  scene.userData.uhd44=preset==='uhd'||preset==='balanced'
  if (c.sortie?.scene) scene.userData.ops26 = c.sortie.scene(T,scene,c)
  const terrain = buildWorld(c, scene),
    profile = airframe(c),
    jet = airliner(profile, c, preset)
  dressVillage50(scene,c)
  glaze50(jet,c,terrain.sky?.material?.map)
  if(c.geo)c.geo.lehDistrict50=scene.userData.leh50
  if(c.erosion42!==false&&preset!=='eco')horizonMesh50(T,scene,c,valley49,mobileInput?.matches)
  hangarLight(scene, terrain.sky, c)
  if (terrain.surface) terrain.surface.material.envMap = scene.environment
  jet.scale.set(profile.span, 1, profile.length)
  if(c.erosion42!==false&&preset!=='eco')hotSection42(jet)
  const rings = (c.gates || []).map((g) => {
    const ring = new T.Mesh(
      new T.TorusGeometry(g.radius, 1.85, 6, 64),
      new T.MeshBasicMaterial({
        color: 0x62ffe5,
        transparent: true,
        opacity: 0.94,
        fog: false,
      }),
    )
    ring.position.set(g.x, g.h + 3.5, -g.z)
    scene.add(ring)
    return ring
  })
  if (rings.length) {
    // A small velocity vector symbol at the forecast intercept in the next
    // gate plane. It stays registered to the ring as the camera moves.
    const path = textureForIntercept()
    const pin = new T.Sprite(
      new T.SpriteMaterial({
        map: path,
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    )
    scene.add(pin)
    scene.userData.intercept = (f, cam, height) => {
      const hit = predictedGate(c, f)
      pin.visible = Boolean(hit && hit.g.z - f.z > 45)
      if (!pin.visible) return
      const { g, dx, dy, miss } = hit
      pin.position.set(g.x - dx, g.h + 3.5 - dy, -g.z + 0.1)
      const size =
        (2 *
          cam.position.distanceTo(pin.position) *
          Math.tan(cam.fov * rad * 0.5) *
          27) /
        height
      pin.scale.setScalar(clamp(size, 2.4, g.radius * 0.85))
      pin.material.color.setHex(miss < g.radius * 0.78 ? 0x8cffec : 0xffbc55)
      pin.material.opacity = clamp((g.z - f.z - 45) / 38)
    }
  }
  scene.add(jet)
  const shadow = new T.Mesh(
    new T.PlaneGeometry(44.6, 44.6),
    new T.MeshBasicMaterial({
      map: terrain.silhouette,
      color: 0xeeeeee,
      transparent: true,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  scene.add(shadow)
  const contactShade = new T.Mesh(
    new T.PlaneGeometry(36, 54),
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      color: 0x091120,
      map: terrain.glow,
    }),
  )
  contactShade.rotation.order = 'YXZ'
  contactShade.rotation.x = -Math.PI / 2
  scene.add(contactShade)
  const landingLight = new T.Mesh(
    new T.PlaneGeometry(45, 120),
    new T.MeshBasicMaterial({
      map: terrain.glow,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      color: 0xfff2d9,
    }),
  )
  landingLight.rotation.x = -Math.PI / 2
  scene.add(landingLight)
  const strobes = []
  for (const side of [-1, 1]) {
    const flash = new T.Sprite(
      new T.SpriteMaterial({
        map: terrain.glow,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    flash.position.set(side * 18.2, 7.1, 5.83)
    flash.scale.setScalar(3.6)
    jet.add(flash)
    strobes.push(flash)
  }
  const smoke = [],
    vapour = tyreVapour()
  for (let i = 0; i < 14; i++) {
    const puff = new T.Sprite(
      new T.SpriteMaterial({
        map: terrain.glow,
        color: 0xe8edf4,
        transparent: true,
        depthWrite: false,
      }),
    )
    scene.add(puff)
    smoke.push(puff)
  }
  level = {
    fringe: c.hudson ? null : followTerrain(T, scene, c, valley49),
    districts: c.camera44 || c.overflight ? null : streaming45(c,scene,preset,engine),
    valley50: valleyGates50(T,scene,c),
    survey53: !!c.city45,
    optics: surfaceOptics(terrain, jet, c, profile),
    rig: lightRig(scene, c, engine, terrain, jet, preset),
    mist: c.wet && c.sector !== 1 ? sprayTexture() : null,
    traffic:
      c.sector !== 1 && scene.userData.apron
        ? traffic(c, scene, terrain.silhouette, scene.userData.apron.side)
        : null,
    key,
    rings,
    profile,
    landingLight,
    strobes,
    contactShade,
    scene,
    terrain,
    jet,
    shadow,
    smoke,
    vapour,
    camera: new T.PerspectiveCamera(46, 1, 0.46, 15000),
  }
}
export function sceneKey(c) {
  return [
    c.aircraft ?? 0,
    c.mission?.index ?? -1,
    c.sortie?.id || '',
    c.sortie?.initial?.surfaceSeed33 ?? '',
    c.leh50 || '',
    c.erosion42===false ? 'simple' : c.finish49||'natural',
    c.sector ?? 0,
    c.route?.to?.id || '',
    !!c.takeoff,
    !!c.geo,
    c.geo?.pack39?.id || '',
    c.geo?.twin44?.source?.date || '',
    !!c.city45,!!c.online45,!!c.camera44,
    c.a.id,
    c.a.hdg,
    c.date,
    c.seed,
    c.time,
    c.wet,
    c.vis,
    c.target,
  ].join(':')
}
// Compile against the exact target and light set used in flight. The loading
// overlay remains visible and neither the flight clock nor recorder has started.
import * as terrainMaps from './surface15.js'
// An animation frame marks a browser presentation opportunity, not the end
// of texture uploads. Check the GPU fence without blocking the UI thread.
// Slow drivers and suspended WebViews still have a bounded launch delay.
export function settleFrame(gl, nextFrame = requestAnimationFrame) {
  return new Promise((resolve) => {
    let fence, finished = false
    const finish = () => {
      if (finished) return
      finished = true
      clearTimeout(timeout)
      if (fence) gl.deleteSync(fence)
      resolve()
    }
    const timeout = setTimeout(finish, 360)
    if (gl.fenceSync) {
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      if (fence) gl.flush()
    }
    const check = () => {
      if (finished) return
      if (fence && !gl.isContextLost() &&
          gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) nextFrame(check)
      else finish()
    }
    nextFrame(check)
  })
}

export async function prepareFlight(c, f, preset, notify) {
  terrainMaps.materialTier50(c,preset)
  prepareLife50(c)
  prepareNature53(c)
  if(c.hudson && disabled)throw Error('WebGL 2 required')
  if (c.carrier) {
    if (disabled) throw Error('WebGL 2 required')
    if (!engine) init()
    engine.domElement.hidden = true
    materialQuality42(preset)
    if (hall) { releaseScene(hall.scene); hall = null }
    clearLand()
    lens.release()
    const [{makeCarrierView}] = await Promise.all([
      import('./carrierView.js'),
      import('./sky14.js').then(m => Promise.race([m.skyFor(c),new Promise(resolve=>setTimeout(resolve,900))])),
    ])
    const shipKey = [c.mission?.index,c.time,c.vis,c.cross,c.seed,c.erosion42!==false,c.finish49,preset].join('/')
    if (navalKey !== shipKey) clearDeck()
    if (!navalScene) navalScene = makeCarrierView(engine,c,preset)
    navalKey = shipKey
    notify?.()
    draw(document.getElementById('world'),c,f,c.pilotView?1:0,0,0,false,1,preset,true)
    return
  }
  clearDeck()
  if (disabled) return
  const key = sceneKey(c)+':'+preset
  // A retry with a different viewport, lens or seat needs a fresh warm
  // draw. Reuse geometry and skip redundant shader compilation on restarts.
  const reuse = level?.key === key
  if (reuse && level.warm &&
      level.warm.preset === preset && level.warm.cockpit === !!c.pilotView &&
      level.warm.width === innerWidth && level.warm.height === innerHeight &&
      level.warm.dpr === devicePixelRatio) return
  try {
    if (!engine) init()
    engine.domElement.hidden = true
    Promise.resolve(terrainMaps.prepareTerrain?.(c)).catch(() => {})
    materialQuality42(preset)
    if (!reuse) build(c, key, preset)
    const { rig, camera, jet, shadow, landingLight, scene } = level
    jet.visible = !c.pilotView
    jet.position.set(f.x, f.h + 0.33, -f.z)
    rig.update(
      f,
      camera,
      shadow,
      preset === 'eco' ? 0.72 : 1,
      false,
      landingLight,
    )
    notify?.()
    const parallel = engine
      .getContext()
      .getExtension('KHR_parallel_shader_compile')
    const promises = parallel ? lens.precompile(level, preset) : []
    const districtStart=level.districts?.start(f)
    if(districtStart)promises.push(districtStart)
    // Switching to the panel should not start a fresh shader compilation
    // while the aircraft is moving. The instruments still update on demand.
    if (parallel && (c.pilotView || (preset !== 'eco' && !c.overflight && !c.camera44)))
      promises.push(prepareCabin(engine, scene.environment))
    // A WebView may lose its GPU context while hidden. Don't leave the
    // launch screen waiting on a driver that no longer completes queries.
    let limit
    try {
      await Promise.race([
        Promise.all(promises),
        new Promise((resolve) => {
          limit = setTimeout(resolve, 8000)
        }),
      ])
    } finally {
      clearTimeout(limit)
    }
    // Compilation alone doesn't upload textures or allocate the full-size
    // lens buffers. Draw the starting pose while the game is still hidden,
    // before any flight time or inputs can accrue. Let the GPU consume it.
    const world = document.getElementById('world')
    if (world && !disabled && !engine.getContext().isContextLost()) {
      warmNature53(engine,c)
      const sampler = meter(preset)
      draw(
        world, c, f, c.pilotView ? 1 : 0, 0, 0, false,
        sampler.quality, sampler.mode, true,
      )
      if(c.hudson && disabled)throw Error('WebGL 2 required')
      await settleFrame(engine.getContext())
      if (level?.key === key) level.warm = {
        preset, cockpit: !!c.pilotView, dpr: devicePixelRatio,
        width: innerWidth, height: innerHeight,
      }
    }
  } catch (err) {
    // The first live draw still has the normal Canvas fallback for a missing
    // or lost WebGL context. Never prevent a pilot from entering the game.
    if(c.hudson)throw err
    console.warn('Preflight graphics', err)
  }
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
  preset = 'auto',
  preflight = false,
) {
  if (disabled) return basic(...arguments)
  try {
    if (!engine) init()
    const key = sceneKey(c)+':'+preset
    const w = preflight ? window.innerWidth : canvas.clientWidth,
      h = preflight ? window.innerHeight : canvas.clientHeight
    if (!w || !h) return
    const aspect = w / h
    const budget = pixelBudget(w, h, devicePixelRatio, quality, view === 1 && !hero,
      preset, !hero && mobileInput.matches && !((preset==='uhd'||preset==='balanced') && navigator.deviceMemory>=8 && Math.min(screen.width,screen.height)>=720))
    const W = Math.round(w * budget.display), H = Math.round(h * budget.display)
    const sceneW = Math.round(w * budget.world), sceneH = Math.round(h * budget.world)
    if (engine.domElement.width !== W || engine.domElement.height !== H)
      engine.setSize(W, H, false)
    if (engine.domElement.hidden !== (hero || preflight))
      engine.domElement.hidden = hero || preflight
    if (c.carrier) {
      const scaled = sceneW !== W || sceneH !== H
      const composite = scaled ? lens.presentation(sceneW,sceneH,true) : null
      if (engine.domElement.dataset.path !== 'deck') engine.domElement.dataset.path = 'deck'
      engine.domElement.worldWidth = sceneW
      engine.domElement.worldHeight = sceneH
      engine.setRenderTarget(null)
      navalScene.draw(f,view,orbit,lift,w,h,composite)
      return
    }
    if (navalScene) clearDeck()
    if (hero && view === 8 && c.concourse) {
      if (!hall) {
        const scene = new T.Scene()
        hall = {
          scene,
          camera: new T.PerspectiveCamera(),
          tour: c.concourse(c, scene),
        }
      }
      hall.tour.update(hall.camera, f.t, aspect)
      engine.render(hall.scene, hall.camera)
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W
        canvas.height = H
      }
      canvas.getContext('2d').drawImage(engine.domElement, 0, 0)
      return
    }
    // Keep the last matching view while swapping the route mesh for the local
    // airfield. Only two short windows per flight need a colour buffer copy.
    const previous = level?.key !== key && level?.still
    materialQuality42(preset)
    if (level?.key !== key) build(c, key, preset)
    const { jet, scene, camera, terrain, shadow, smoke } = level
    if (f.impact && f.buildingHit) f = buildingPose41(f, c, reducedMotion.matches)
    const warm = level.warm
    if (warm && (hero || warm.preset !== preset || warm.cockpit !== (view === 1) ||
        warm.width !== w || warm.height !== h || warm.dpr !== devicePixelRatio))
      level.warm = null
    if (hall) {
      releaseScene(hall.scene)
      hall = null
    }
    const climb =
      c.sector === 1
        ? clamp(
            (f.h -
              Math.max(c.route.from.elev, c.route.to.elev) * 0.3048 -
              600) /
              5500,
          )
        : 0
    const x = f.x,
      y = f.h + 0.33,
      z = c.sector === 1 ? 0 : -f.z
    const yaw = -(f.heading || 0) * rad,
      pitch = (f.attitude ?? f.pitch + 2.4) * rad
    jet.position.set(x, y - (f.hullDrop ?? 0), z)
    if (!hero) {
      level.fringe?.(f)
      level.districts?.advance(f)
    }
    scene.userData.ops26?.(f)
    jet.rotation.set(pitch, yaw, -f.roll * rad, 'YXZ')
    jet.visible = view !== 1
    // The cockpit has independent switches, yoke and glass displays.
    // Exterior animation can restart directly from the current flight state.
    if (jet.visible || f.impact) jet.userData.update(f)
    level.valley50?.(f,hero)
    level.rings.forEach((ring, i) => {
      ring.visible = i >= (f.passed || 0) && f.z < c.gates[i].z + 1
      ring.material.opacity = i === (f.passed || 0) ? 0.93 : 0.36
    })
    const agl = f.clearance ?? f.h
    const projection = shadowSlopes37(c)
    const sx = x + projection.east * (agl + 3)
    const sz = z - projection.forward * (agl + 3)
    const floor = c.geo?.altitude(sx, -sz) ?? 0
    shadow.position.set(sx, floor + 0.42, sz)
    shadow.scale.set(
      level.profile.span * Math.cos(f.roll * rad),
      level.profile.length,
      1,
    )
    shadow.material.opacity =
      (c.time === 'Night' ? 0.18 : c.vis === 'Clear' ? 0.68 : 0.32) *
      clamp(1 - agl / 230)
    shadow.visible = !c.hudson && c.sector !== 1 && agl < 230

    const lamp = level.landingLight
    lamp.visible =
      c.sector !== 1 &&
      c.time !== 'Day' &&
      agl < 75 &&
      f.z > -60 &&
      f.gear > 0.5
    lamp.position.set(x - 65 * Math.sin(yaw), 0.46, z - 65 * Math.cos(yaw))
    lamp.rotation.order = 'YXZ'
    lamp.rotation.y = yaw
    lamp.material.opacity = 0.47 * clamp(1 - agl / 75)
    for (const flash of level.strobes)
      flash.visible = c.sector !== 1 && f.t % 1.45 < 0.085
    shadow.rotation.order = 'YXZ'
    shadow.rotation.y = yaw
    const shade = level.contactShade
    shade.visible = !c.hudson && c.sector !== 1 && agl < 26
    shade.position.set(x, (c.geo?.altitude(x, f.z) || 0) + 0.39, z)
    shade.rotation.y = yaw
    shade.scale.set(level.profile.span, level.profile.length, 1)
    shade.material.opacity = 0.52 * clamp(1 - agl / 26) ** 2
    if (f.hit41) {
      level.fx?.({impact:0}, x, y, z)
      lamp.visible = false
      for (const flash of level.strobes) flash.visible = false
      level.wallFx ??= impact41(scene, jet, terrain.glow, mobileInput.matches || Math.min(w,h)<520)
    } else {
      level.wallFx?.reset()
      if (f.impact && !level.fx) level.fx = impactFX(scene, terrain.glow, jet)
      level.fx?.(f, x, y, z)
    }
    const age = f.t - (f.touch ?? f.bounce)
    smoke.forEach((p, i) => {
      if (f.impact || c.hudson || (terrain.water42 && c.wet)) {
        p.visible = false
        return
      }
      p.material.color.setHex(0xe8edf4)
      const spray =
        c.wet && (f.rolling || (f.ground && age > 0.7)) && f.groundSpeed > 24
      p.visible = spray || (!!(f.touch || f.bounce) && age < 2.1)
      if (!p.visible) return
      p.material.map = spray ? level.mist : level.vapour
      if (spray) {
        const phase = (f.t * 1.76 + Math.floor(i / 2) / 7) % 1
        p.material.color.setHex(c.time === 'Night' ? 0x798999 : 0xc7d6e0)
        const windDrift = (f.wind || 0) * 0.12 * phase
        p.position.set(
          x + (i % 2 ? -1 : 1) * (3.5 + phase * 3.5) + windDrift,
          0.83 + phase * 2.46,
          z + 4 + phase * f.groundSpeed * 0.32,
        )
        p.scale.set(2.65 + phase * 9, 1.08 + phase * 5.25, 1)
        p.material.opacity =
          Math.min(1, phase * 10) *
          (1 - phase) *
          clamp((f.groundSpeed - 24) / 46)
        return
      }
      p.position.set(
        x + (i % 2 ? -3 : 3) + Math.sin(i) * age * 2,
        0.92 + age * (1.92 + i * 0.135),
        z + age * (28 + i * 2.5),
      )
      p.material.opacity = 0.39 * (1 - age / 2.1) ** 1.36
      p.scale.set(2.45 + age * 6.1, 1.46 + age * 4.2, 1)
    })
    camera.near = view === 1 ? 1.4 : view === 2 ? 3 : 4
    camera.aspect = aspect
    camera.fov = view === 1 ? cockpitLens(w, h) : aspect < 1 ? 55 : 41
    // Give the valley a wider opening view, then settle into the regular
    // lens before the turn. Cockpit, tower and manual orbit keep their framing.
    if(view===0 && !hero && arrival50(c) && aspect<1 && !orbit){
      const reveal=clamp((-f.z-(c.leh50==='survey'?4100:4700))/1450)
      camera.fov+=7*reveal*reveal*(3-2*reveal)
    }
    // Give narrow touch screens more runway pixels without changing
    // the instrument lens. Blend back to the usual view near the field.
    const approach =
      view === 1 && (!c.takeoff || c.sector === 2) && !c.gates && c.sector !== 1
        ? clamp((-f.z - 650) / 2250) * clamp((7200 + f.z)/1800) *
          clamp((1700-Math.abs(f.x))/1300) * clamp((f.vz ?? 70)/35)
        : 0
    const focus = approach * approach * (3 - 2 * approach)
    camera.zoom = 1 + focus * approachMagnification(w, h, c.cross)
    if(terrain.approachGlow) terrain.approachGlow.value =
      focus * (c.time === 'Night' ? 0.2 : h <= 480 ? 0.48 : 0.51)

    let glance = 0
    const ramp = scene.userData.apron
    if (hero) canvas.dataset.ramp = ramp ? '1' : '0'
    if (hero && (view === 3 || view === 7) && ramp) {
      camera.near = 0.4
      ramp.look(camera, f.t, aspect, view === 7)
    } else if (hero) {
      camera.fov = 30
      const dist = Math.max(42, 88 / aspect),
        a = orbit || -0.88
      camera.position.set(
        x + dist * Math.sin(a),
        y + dist * (0.13 + lift) + 3,
        z + dist * Math.cos(a),
      )
      camera.lookAt(x, y + 4, z)
    } else if (view === 2 && c.sector !== 1) {
      camera.position.set(132 + orbit * 38, 45 + lift * 90, -490)
      trackTower(camera.position, jet.position)
      // Track from the fixed tower with a telephoto lens. Frame the jet
      // by wingspan instead of trying to include the ground at altitude.
      // Ease wider at the threshold to show wheel contact and the rollout.
      const range = Math.max(1, camera.position.distanceTo(jet.position))
      const side = clamp((1450 - range) / 1160)
      const pass = side * side * (3 - 2 * side)
      const size = Math.max(level.profile.span, level.profile.length)
      const half = size * Math.max(25 + pass * 11, (27 + pass * 6) / aspect)
      const lead = pass * size * clamp((f.vz || 0) / 70, -1, 1) * 6
      camera.lookAt(x, y + 4.5 - pass * 2, z - lead)
      camera.near = clamp(range * 0.008, 3, 40)
      camera.fov = (2 * Math.atan(half / range)) / rad
    } else if (view === 1) {
      if (w < 560 && aspect <= 1.05 && !reducedMotion.matches) {
        glance = followGlance(level.headTurn ??= {}, runwayGlance(w, h, c, f), f.t)
      } else level.headTurn = null
      // The pilot moves with the aircraft, including roll and the different
      // distances from the main gear to the flight deck across the fleet.
      camera.position.set(0, 5.3, -15 * level.profile.length)
        .applyQuaternion(jet.quaternion).add(jet.position)
      camera.rotation.set(
        pitch -
          (aspect <= 1.05
            ? (seatRaised ? 0.038 : 0.086 + 0.042 * clamp((h - 390) / 325)) +
              0.112 * clamp(f.h / 36)
            : seatRaised
              ? 0.111
              : h <= 480
                ? 0.164
                : 0.308) -
          lift -
          0.105 * climb,
        yaw - orbit - glance,
        -f.roll * rad,
        'YXZ',
      )
    } else {
      const distance =
        (1 + clamp((f.accel || 0) / 90, -0.03, 0.055)) *
        Math.max(
          56,
          36 /
            (Math.min(aspect, 1.1) *
              0.65 *
              2 *
              Math.tan((camera.fov * rad) / 2)),
        )
      const a = orbit - chaseBearing(f, c)
      camera.position.set(
        x + Math.sin(a) * distance,
        // The low city pass looks down over the wings to expose the
        // geometry beneath the aircraft. Ease to the normal approach
        // framing when lowering the gear or reaching the final corridor.
        y + 5 + distance * (0.214 + lift + 0.29 * climb +
          // Hold the landmark above the left wing until the pre-turn cue.
          (arrival50(c) ? (aspect<1?.092:.062)*clamp((-f.z-4350)/1000) : 0) +
          (c.cityPass46 && !f.ground ? (aspect<1?.245:.18)*(1-(f.gear||0))*
            clamp((Math.hypot(x,z)-4600)/1800) : 0)),
        z + Math.cos(a) * distance,
      )
      if (c.sector!==1 && c.geo && (Math.abs(x)>600 || Math.abs(z)>5300)) {
        const floor = c.geo.altitude(camera.position.x,-camera.position.z)
        camera.position.y = Math.max(camera.position.y, floor+3)
      }
      camera.lookAt(x, y + 4 + distance * (aspect < 1 ? 0.123 : 0.096), z)
    }
    if(c.hudson && f.ground && view===1)camera.position.y=Math.max(1.35,camera.position.y-f.hullDrop)
    if (!hero && view === 0 && !f.impact) c.sortie?.chase?.(camera,f,aspect,orbit,lift)
    camera.far = c.sector === 1 ? 162000 : c.geo?.range50 && !c.route ? (c.geo.peaks54 ? 53500 : 33200) : 15000
    terrain.update?.(f)
    ramp?.update(f, hero && (view === 3 || view === 7))
    if (hero && view >= 3) {
      jet.visible = shadow.visible = shade.visible = lamp.visible = false
    }
    if(hero && view===9){
      const pose=flyoverPose(c,f.t)
      if(pose.clock!=null)level.traffic?.({...f,t:pose.clock},6,camera,aspect)
      else level.traffic?.(f,view,camera,aspect)
      flyoverCamera(camera,pose,aspect)
    }else level.traffic?.(f, hero ? view : 0, camera, aspect)
    if(hero && view===10 && c.camera44){
      const {x,z,h:focusHeight,yaw,tilt,range}=c.camera44
      const flat=range*Math.cos(tilt)
      camera.fov=46
      camera.near=Math.max(.4,Math.min(6,range*.003))
      camera.zoom=1
      camera.position.set(x+Math.sin(yaw)*flat,focusHeight+Math.sin(tilt)*range,-z+Math.cos(yaw)*flat)
      camera.lookAt(x,focusHeight,-z)
      camera.setViewOffset(w,h,0,h*(aspect<1?.115:.04),w,h)
    }
    if (f.hit41) level.wallFx.update(f, c, camera, aspect)
    ramp?.reflect(camera, hero && view === 3)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    if(!hero)level.districts?.view46?.(f,camera,quality)
    scene.userData.refine?.(f, camera)
    scene.userData.intercept?.(f, camera, h)
    terrain.sky.position.copy(camera.position)
    advanceTide49(terrain.sky.material.map, f.t)
    if (c.sector === 1)
      terrain.sky.material.color.setRGB(
        1 - 0.39 * clamp(f.h / 10000),
        1 - 0.22 * clamp(f.h / 10000),
        1 - 0.1 * clamp(f.h / 10000),
      )
    terrain.clouds.position.x = drift37(f.t,c.cross)
    if (c.sector!==1) terrain.clouds.position.z = drift37(f.t,c.head)
    const opacity37 = c.live
      ? 0.12 + (0.88 * (c.cover ?? 60)) / 100
      : c.vis === 'Clear'
        ? c.wet ? .57 : .42
        : c.vis === 'Haze'
          ? c.wet ? .77 : .68
          : 1
    const layers=terrain.clouds.userData.layers
    for(let i=0;i<layers.length;i++)layers[i].opacity=opacity37
    terrain.clouds.userData.update42?.(f.t,quality,hero)
    if (c.route) {
      const edge = Math.min(Math.abs(f.s - 5000), Math.abs(f.d - 6250))
      scene.fog.density = terrain.density ??= scene.fog.density
      if (c.sector === 1) {
        const near = clamp(1 - Math.max(0, edge) / 11500)
        const airport = f.s < f.d ? c.route.from : c.route.to
        const local =
          c.vis === 'Clear'
            ? airport.type === 'mountains'
              ? 0.000095
              : airport.type === 'coast' || airport.type === 'island'
                ? 0.00012
                : 0.000144
            : terrain.density
        const high = 0.000021 + 0.000032 * clamp(1 - f.h / 4150)
        scene.fog.density = high + (local - high) * near * near * (3 - 2 * near)
      }
      // The same terrain now spans both sectors. Keep the approach visible
      // all the way through the handoff at 6.25 km.
    }

    const winds = windAt(c, 9, -terrain.sock.position.z, f.t, terrain.sock.position.x)
    terrain.sock.quaternion.setFromUnitVectors(
      upAxis,
      sockVector.set(
        winds.cross,
        -3 + 0.37 * Math.sin(f.t * 6),
        winds.head,
      ).normalize(),
    )
    if (terrain.ocean) terrain.ocean.material.map.offset.y = f.t * 0.002
    const lights = papi(f)
    terrain.papi.forEach((p, i) => {
      p.material.color.setHex(i < lights ? 0xffffff : 0xff1a10)
      p.scale.setScalar(
        clamp(camera.position.distanceTo(p.position) * 0.013, 2.1, 9),
      )
    })
    if (!f.hit41 && !reducedMotion.matches && (f.stall || f.nearStall)) {
      const buffet = f.stall ? 0.009 : 0.002
      camera.rotation.z += buffet * Math.sin(f.t * 32)
      camera.rotation.x += buffet * 0.58 * Math.sin(f.t * 47)
    }
    if (f.impact && !f.hit41 && !reducedMotion.matches) {
      camera.rotation.z +=
        Math.sin(f.impact * 32) * 0.055 * Math.exp(-f.impact * 3)
    }
    level.rig.update(f, camera, level.shadow, quality, hero, level.landingLight)
    level.optics(f, quality > 0.72 && (!hero || jet.visible))
    terrain.river42?.(f, camera, quality, reducedMotion.matches, jet)
    terrain.water42?.(f, camera, level.profile, quality, reducedMotion.matches, hero)
    let path
    if (view === 2 && !hero && c.sector !== 1) {
      // The long lens needs enough contrast to track the aircraft in mist.
      // Limit extinction only for this shot, keeping the extra low cloud
      // pass and restoring the flight visibility even if rendering fails.
      const density = scene.fog.density
      const distance = Math.max(1, camera.position.distanceTo(jet.position))
      const limit = c.vis === 'Fog' ? 0.82 : c.vis === 'Storm' ? 0.75 : 0.63
      try {
        scene.fog.density = Math.min(density, limit / distance)
        path = lens.render(level, c, f, view, hero, quality, preset, sceneW, sceneH)
      } finally {
        scene.fog.density = density
      }
    } else {
      path = lens.render(level, c, f, view, hero, quality, preset, sceneW, sceneH)
    }
    if (engine.domElement.dataset.path !== path)
      engine.domElement.dataset.path = path
    if (engine.domElement.worldWidth !== sceneW || engine.domElement.worldHeight !== sceneH) {
      engine.domElement.worldWidth = sceneW
      engine.domElement.worldHeight = sceneH
    }
    if (view === 1) {
      cabinRain(f, c, w, h)
      renderCabin(
        engine,
        c,
        f,
        orbit,
        lift,
        w,
        h,
        camera,
        scene.environment,
        jet.quaternion,
        glance,
      )
    }
    if (
      c.route &&
      !hero &&
      !f.done &&
      !f.impact &&
      !reducedMotion.matches
    ) {
      if (
        previous &&
        previous.route === c.route &&
        previous.view === view &&
        (view !== 1 || (Math.abs(orbit) < .03 && Math.abs(lift) < .03)) &&
        previous.sector + 1 === c.sector &&
        previous.frame.animate
      ) {
        const image = previous.frame
        image.style.cssText = engine.domElement.style.cssText
        engine.domElement.after(image)
        const fade = image.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 480,
          easing: 'ease-out',
          fill: 'forwards',
        })
        fade.onfinish = fade.oncancel = () => image.remove()
      }
      const remaining =
        c.sector === 0 ? 5000 - f.s : c.sector === 1 ? f.d - 6250 : Infinity
      if (
        remaining >= 0 &&
        remaining < 180 &&
        (view !== 1 || (Math.abs(orbit) < .03 && Math.abs(lift) < .03)) &&
        (!level.still || performance.now() - level.still.time > 90)
      ) {
        const frame = level.still?.frame || document.createElement('canvas')
        if (frame.width !== W || frame.height !== H) {
          frame.width = W
          frame.height = H
        }
        const capture = frame.getContext('2d')
        capture.clearRect(0, 0, W, H)
        capture.drawImage(engine.domElement, 0, 0)
        // Keep the old scenery for the transition, never the old aircraft.
        // At high time compression the two poses can be many seconds apart.
        if (view === 1) {
          // The cabin was drawn onto the same canvas. Blend the horizon
          // exclusively, so instruments never show stale AP data on handoff.
          const mask = capture.createLinearGradient(0, 0, 0, H)
          mask.addColorStop(0, '#0000')
          mask.addColorStop(.16, '#000')
          mask.addColorStop(.34, '#000')
          mask.addColorStop(.47, '#0000')
          capture.save()
          capture.globalCompositeOperation = 'destination-in'
          capture.fillStyle = mask
          capture.fillRect(0, 0, W, H)
          capture.restore()
        } else {
          const center = jet.position.clone()
          center.y += 4
          const distance = Math.max(1, camera.position.distanceTo(center))
          center.project(camera)
          const x = (W * (1 + center.x)) / 2,
            y = (H * (1 - center.y)) / 2
          const radius = (H * 13) / Math.tan(camera.fov * rad * 0.5) / distance
          const erase = capture.createRadialGradient(
            x,
            y,
            radius,
            x,
            y,
            radius * 1.4,
          )
          erase.addColorStop(0, '#000')
          erase.addColorStop(1, '#0000')
          capture.save()
          capture.globalCompositeOperation = 'destination-out'
          capture.fillStyle = erase
          capture.fillRect(0, 0, W, H)
          capture.restore()
        }
        level.still = {
          frame,
          view,
          route: c.route,
          sector: c.sector,
          time: performance.now(),
        }
      }
    }
    if (hero || f.done) {
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W
        canvas.height = H
      }
      canvas.getContext('2d').drawImage(engine.domElement, 0, 0)
    }
  } catch (e) {
    if (c.carrier && preflight) { clearDeck(); throw e }
    console.warn('Canvas fallback', e)
    disabled = true
    document.body.classList.add('basic')
    if (engine) engine.domElement.hidden = true
    basic(...arguments)
  }
}
