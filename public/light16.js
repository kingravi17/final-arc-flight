import * as T from './three.js'
import {moveSun50} from './finish50.js'
import {shadowBudget42,surveyedDepth42} from './shadows42.js'
import { solarVector } from './sky14.js'
import { cloudCover37 } from './daylight37.js'

const clamp = (x) => Math.max(0, Math.min(1, x))
const up = new T.Vector3(0, 1, 0)
function smooth(value) {
  const x = clamp(value)
  return x * x * (3 - 2 * x)
}

// The animated flaps, spoilers and elevators use separate draw calls in
// the color pass. Pack those tiny triangle lists into one depth caster.
// Only the transformed vertex positions are needed for the light camera.
function panelShadow(jet, panels) {
  if (panels.length < 2) return
  const count = panels.reduce(
    (n, p) => n + p.geometry.attributes.position.count,
    0,
  )
  const position = new T.BufferAttribute(new Float32Array(count * 3), 3)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', position)
  const proxy = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      side: T.DoubleSide,
      depthWrite: false,
      colorWrite: false,
    }),
  )
  proxy.castShadow = true
  proxy.frustumCulled = false
  jet.add(proxy)
  const point = new T.Vector3()
  for (const p of panels) p.castShadow = false
  return (enabled) => {
    proxy.visible = enabled && jet.visible
    if (!proxy.visible) return
    let n = 0
    for (const p of panels) {
      if (!p.visible) continue
      p.updateMatrix()
      const input = p.geometry.attributes.position
      for (let i = 0; i < input.count; i++) {
        point.fromBufferAttribute(input, i).applyMatrix4(p.matrix)
        position.setXYZ(n++, point.x, point.y, point.z)
      }
    }
    geometry.setDrawRange(0, n)
    position.needsUpdate = true
  }
}

// Group the nearby roofs into one shadow pass. A city contains thousands
// of full-detail façades. Reuse their world transforms with simpler eaves
// for the light camera, and keep the distant baked shadows on the terrain.
function roofBank(scene, blocks) {
  if (!blocks.length) return null
  const roofs = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    512,
  )
  roofs.castShadow = true
  roofs.frustumCulled = false
  roofs.visible = false
  scene.add(roofs)
  const raw = roofs.instanceMatrix.array
  let lastX = Infinity,
    lastZ = Infinity
  function gather(x, z) {
    if (Math.abs(lastX - x) < 22 && Math.abs(lastZ - z) < 22) return
    lastX = x
    lastZ = z
    let n = 0
    for (const mesh of blocks) {
      const m = mesh.instanceMatrix.array
      for (let i = 0; i < m.length && n < raw.length; i += 16) {
        if (Math.abs(m[i + 12] - x) > 210 || Math.abs(m[i + 14] - z) > 210)
          continue
        // Inset eaves keep a gable or parapet from shading itself.
        for (let j = 0; j < 16; j++) raw[n + j] = m[i + j]
        raw[n] *= 0.87
        raw[n + 2] *= 0.87
        raw[n + 8] *= 0.87
        raw[n + 10] *= 0.87
        raw[n + 5] *= 0.9
        n += 16
      }
    }
    if (n) {
      roofs.instanceMatrix.clearUpdateRanges()
      roofs.instanceMatrix.addUpdateRange(0, n)
      roofs.instanceMatrix.needsUpdate = true
    }
    roofs.count = n / 16
  }
  return (active, x, z) => {
    if (active) gather(x, z)
    roofs.visible = active && roofs.count > 0
  }
}

// Basic runway paint has no lighting model, which makes white stripes
// shine through the aircraft shadow. Let those surfaces see the sun too.
function runwayPaint(o, night, low) {
  const g = o.geometry
  const m = o.material
  if (!m.isMeshBasicMaterial) return
  const stripes =
    o.isInstancedMesh &&
    g.type === 'BoxGeometry' &&
    Math.abs(o.instanceMatrix.array[13] - 0.299) < 0.01
  const digits =
    m.transparent &&
    g.parameters?.width === 20 &&
    g.parameters?.height === 55 &&
    o.position.y === 0.34
  if (!stripes && !digits) return
  o.material = new T.MeshLambertMaterial({
    map: m.map,
    transparent: m.transparent,
    depthWrite: m.depthWrite,
    color: m.color,
    emissive: night ? 0x6a7790 : low ? 0x756a58 : 0x4b4741,
  })
  m.dispose()
}

// The pilot camera hides the exterior model. Buildings move through the
// shadow volume slowly in this view. Reuse depth until the light has moved
// 9 m or 125 ms have passed, tightening the interval for ramp vehicles.
export function refreshDepth(previous, t, x, z, agl) {
  if (!previous || t<previous.t) return true
  const near = agl < 40
  const dx=x-previous.x, dz=z-previous.z
  return t-previous.t >= (near ? .032 : .125) || dx*dx+dz*dz >= (near ? 9 : 81)
}
export function lightRig(scene, c, engine, terrain, jet, preset) {
  const sun = scene.children.find((o) => o.isDirectionalLight)
  const hemi = scene.children.find((o) => o.isHemisphereLight)
  const night = c.time === 'Night'
  const low = /Dawn|Dusk/.test(c.time)
  const cruise = c.sector === 1
  const rain = c.vis === 'Rain' || c.vis === 'Storm'
  const storm = c.vis === 'Storm'
  const fog = c.vis === 'Fog'
  const direction = new T.Vector3(...solarVector(c))
  const right = new T.Vector3().crossVectors(up, direction).normalize()
  const vertical = new T.Vector3().crossVectors(direction, right)
  const center = new T.Vector3()
  const theta = (c.seed % 370) * 0.01745
  const urban = ['city', 'coast', 'desert'].includes(c.a.type)
  const map = sun.shadow
  const cam = map.camera
  const small =
    typeof matchMedia === 'function' &&
    matchMedia('(pointer:coarse), (max-width: 760px)').matches
  const budget = shadowBudget42(small, preset==='high'||preset==='cinema'||preset==='uhd')
  const {resolution, span} = budget
  const pitch = span / resolution
  const targets = []
  const blocks = []
  const panels = []
  if (!cruise) {
    for (const o of scene.children) {
      if (o.isGroup && o !== jet && o !== terrain.clouds) {
        // The local apron is the only non-aircraft group with moving
        // ground equipment. Its opaque structures also shade the tugs.
        o.traverse((part) => {
          if (
            !part.isMesh ||
            part.material.transparent ||
            part.material.isMeshBasicMaterial
          )
            return
          part.castShadow = true
          targets.push(part)
        })
      }
      if (!o.isMesh || o === terrain.sky || !o.material) continue
      runwayPaint(o, night, low)
      const mat = o.material
      const features = mat.defines || {}
      if (features.FA_ELEVATIONS && o.isInstancedMesh) blocks.push(o)
      if (features.FA_AIRPORT) o.castShadow = true
      if (
        mat.isMeshLambertMaterial ||
        mat.isMeshPhongMaterial ||
        mat.isMeshStandardMaterial
      )
        targets.push(o)
    }
  }
  {
    jet.traverse((o) => {
      if (!o.isMesh || o.material.transparent || o.material.isMeshBasicMaterial)
        return
      o.castShadow = true
      if (
        o.parent === jet &&
        !o.geometry.index &&
        o.geometry.attributes.position.count <= 30
      )
        panels.push(o)
      targets.push(o)
    })
  }
  const nearby = surveyedDepth42(scene,budget,right,vertical,direction)
  const roofs = roofBank(scene, blocks)
  const tabs = panelShadow(jet, panels)
  map.mapSize.set(resolution, resolution)
  Object.assign(cam, {
    left: -span / 2,
    right: span / 2,
    bottom: -span / 2,
    top: span / 2,
    near: 1,
    far: 1050,
  })
  cam.updateProjectionMatrix()
  map.bias = small ? -0.000049 : -0.000031
  map.normalBias = small ? 0.066 : 0.038
  sun.color.setHex(
    night ? 0xb5ceff : rain ? 0xe4eeff : low ? 0xffb166 : 0xffefda,
  )
  hemi.color.setHex(
    night ? 0x829eda : rain ? 0xc4daf3 : low ? 0xe0d4ee : 0xd9edff,
  )
  hemi.groundColor.setHex(
    night
      ? urban
        ? 0x85504a
        : 0x3d4764
      : rain
        ? 0x837a71
        : low
          ? 0x996455
          : c.a.type === 'island'
            ? 0x689499
            : 0x997e64,
  )
  if(c.hudson && low){
    // Low sun, cool sky fill and water bounce. The light direction also
    // drives the wet surface, cloud occlusion and directional shadow map.
    sun.color.setHex(0xffbf84)
    hemi.color.setHex(0xcddffa)
    hemi.groundColor.setHex(0x748798)
  }
  scene.add(sun.target)
  let lamp = null
  if (!cruise && (night || low || fog || rain)) {
    // The beam is attached to the nose. Keeping the light in the scene as
    // its intensity fades avoids compiling shaders during the flare.
    lamp = new T.SpotLight(0xfff2d5, 0, 210, 0.26, 0.79, 2)
    scene.add(lamp, lamp.target)
  }
  const daylight = night ? 0.72 : low ? (c.hudson ? 2.26 : 2.45) : 2.83
  const skyPower = night ? 1.08 : rain ? 1.92 : low ? (c.hudson ? 1.74 : 1.82) : 1.43
  const cover = storm
    ? 0.68
    : rain
      ? 0.52
      : fog
        ? 0.57
        : c.vis === 'Haze'
          ? 0.24
          : 0
  let wasEnabled, lastDepth = null
  const update = (f, camera, stamp, quality, hero, landingLight) => {
    const t = f.t || 0
    const agl = Math.max(0, f.clearance ?? f.h)
    // Cloud edges move with the actual wind and the travelled distance.
    // Keep the variations slow in accelerated route flight.
    const seconds = cruise ? t * 0.043 : t
    const advect =
      (terrain.clouds.position.x + jet.position.x) * 0.0019 -
      jet.position.z * 0.0011
    const scattered = clamp(
      0.5 +
        0.36 * Math.sin(theta + advect + seconds * 0.061) +
        0.19 * Math.sin(theta * 2 - advect * 0.63 + seconds * 0.099),
    )
    // Project each bank onto the aircraft along the same ray as the
    // shadow map. Only a handful of multiply-adds per visible bank.
    const clouds=cruise?scattered:.26*scattered+
      .74*cloudCover37(terrain.clouds,jet.position,direction)
    const strength =
      (c.live
        ? clamp((c.cover ?? 60) / 100)
        : rain
          ? 0.74
          : fog
            ? 0.76
            : night
              ? 0.15
              : c.wet ? .65 : 0.46) * (cruise ? 0.42 : 1)
    moveSun50(c,terrain.clouds,direction,strength)
    const shade = clamp(cover + clouds * strength * 0.44)
    sun.intensity = daylight * (1 - shade)
    hemi.intensity = skyPower * (1 + 0.19 * shade)
    if (night) hemi.intensity *= 1 + (urban ? 0.15 : 0) * clamp(1 - agl / 390)
    if (lamp) {
      const gain = clamp((f.gear ?? 1) * 1.8) * clamp(1 - agl / 91)
      lamp.intensity = (night ? 52000 : low ? 22200 : 15200) * gain
      lamp.position
        .set(0, 2.45, -9)
        .applyQuaternion(jet.quaternion)
        .add(jet.position)
      lamp.target.position
        .set(0, -4.3, -83)
        .applyQuaternion(jet.quaternion)
        .add(jet.position)
      if (landingLight) landingLight.material.opacity *= 0.32
    }
    // Chrome, WebViews and low-power phones can reduce resolution while in
    // flight. Stop updating the depth texture when projection is enough.
    const enabled = quality > .72 && !!engine.shadowMap && (!cruise || !small || preset==='high' || preset==='cinema')
    if (enabled !== wasEnabled) {
      wasEnabled = enabled
      if (enabled) {
        engine.shadowMap.type = T.PCFSoftShadowMap
        engine.shadowMap.enabled = true
        sun.castShadow = true
      }
      map.autoUpdate = enabled
      map.needsUpdate = enabled
      for (const o of targets) o.receiveShadow = enabled
    }
    const depth = (agl + 3) / direction.y
    const local = enabled && jet.visible
    tabs?.(local)
    const weight = local ? 1 - smooth((depth - 480) / 117) : 0
    // The jet, roof proxies and receivers share one orthographic camera.
    // Snap its two light-space coordinates to texels, never its forward
    // axis. This keeps the sun direction stable under camera movement.
    center.copy(jet.position)
    if (hero && !jet.visible) {
      // The airport cameras can be kilometres away from the player.
      // Centre the shadow bounds just beyond the viewing position.
      center
        .set(0, 0, -44)
        .applyQuaternion(camera.quaternion)
        .add(camera.position)
    }
    center.y += 3
    const a = center.dot(right),
      b = center.dot(vertical)
    center.addScaledVector(right, Math.round(a / pitch) * pitch - a)
    center.addScaledVector(vertical, Math.round(b / pitch) * pitch - b)
    const reuse = enabled && small && quality <= 1 && !hero && !jet.visible
    const refresh = !reuse || refreshDepth(lastDepth,t,center.x,center.z,agl)
    map.autoUpdate = enabled && !reuse
    if (refresh) {
      lastDepth = reuse ? {x:center.x,z:center.z,t} : null
      map.needsUpdate = enabled
      sun.target.position.copy(center)
      sun.position.copy(center).addScaledVector(direction, 405)
    }
    map.intensity = enabled ? (night ? 0.64 : rain ? 0.69 : 0.97)*(1-.54*shade) : 0
    if (local && depth > 480) {
      // Cross-fade into the far-field stamp before reaching the far plane.
      // Restore self-shadowing when the ground is outside the map.
      map.intensity *= weight + smooth((depth - 715) / 110)
    }
    // As the map runs out of depth bring back the high-altitude proxy.
    if (stamp?.visible) {
      stamp.material.opacity *= (1-weight)*(1-.54*shade)
      stamp.visible = stamp.material.opacity > 0.01
    }
    if (refresh) nearby?.(enabled && agl<395,center)
    if (refresh) roofs?.(
      enabled && depth < 570,
      center.x - direction.x * depth,
      center.z - direction.z * depth,
    )
  }
  return {
    update,
    dispose() {
      sun.shadow.dispose()
      if (engine.shadowMap) engine.shadowMap.enabled = false
    },
  }
}
