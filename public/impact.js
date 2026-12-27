import * as T from './three.js'
import { random, clamp } from './flight.js'
import { impactDistance } from './alerts.js'
// A shared pair of small procedural smoke and flame sprites. Each octave
// perturbs the edge of the previous one, with a directional brightness term
// to keep sunlit curls visible against dense soot. No image fetch on impact.
let atlases
function plumeMaps() {
  if (atlases) return atlases
  const randomValue = random(831)
  const n = 128,
    fire = new Uint8Array(n * n * 4),
    plume = new Uint8Array(n * n * 4)
  const density = new Float32Array(n * n)
  for (const step of [32, 16, 8, 4, 2]) {
    const row = 1 + n / step
    const grain = Float32Array.from(
      { length: row * row },
      () => (randomValue() - 0.5) * (step / 32) ** 0.56,
    )
    for (let y = 0; y < n; y++) {
      const v = y / step,
        b = v | 0,
        f = v - b,
        ty = f * f * (3 - 2 * f)
      for (let x = 0; x < n; x++) {
        const u = x / step,
          a = u | 0,
          s = u - a,
          tx = s * s * (3 - 2 * s)
        const i = b * row + a
        const low = grain[i] + (grain[i + 1] - grain[i]) * tx
        const high = grain[i + row] + (grain[i + row + 1] - grain[i + row]) * tx
        density[y * n + x] += low + ty * (high - low)
      }
    }
  }
  for (let i = 0; i < n * n; i++) {
    const x = ((i % n) + 0.5) * (2 / n) - 1,
      y = (((i / n) | 0) + 0.5) * (2 / n) - 1
    const noise = density[i],
      radius = x * x + y * y
    const shade = density[Math.min(n * n - 1, i + n * 4)] - noise
    const fade = clamp((1 - radius) * 4)
    const alpha = clamp((0.65 - radius + noise * 0.99) * 2.3)
    const light = clamp(0.68 + shade * 0.84 + noise * 0.32 + y * 0.15)
    const width = 1.17 + y * 0.54 + noise * 0.7
    const heat = clamp(
      (0.6 - x * x * width * width - (y + 0.09) ** 2 + 0.88 * noise) * 1.72,
    )
    const j = i * 4
    plume[j] = plume[j + 1] = plume[j + 2] = 255 * light
    plume[j + 3] = 255 * alpha * fade
    fire[j] = 255
    fire[j + 1] = 255 * heat ** 1.86
    fire[j + 2] = 255 * heat ** 4
    fire[j + 3] = 255 * fade * heat
  }
  const texture = (data) => {
    const map = new T.DataTexture(data, n, n)
    map.magFilter = map.minFilter = T.LinearFilter
    map.needsUpdate = true
    return map
  }
  return (atlases = [texture(plume), texture(fire)])
}
// If the pilot spends time in the menu, prepare these ahead of the first
// collision. Otherwise the first actual crash creates the maps on demand.
globalThis.requestIdleCallback?.((deadline) => {
  if (deadline.timeRemaining() >= 11) plumeMaps()
})

// Outer panels of the low wing buckle as the strut collapses. Cache only
// affected vertices. The world may be reused immediately on retry or replay,
// so all changes must be reversible, including navigation lights and ailerons.
export function damageRig(jet) {
  const skins = [],
    lights = []
  if (jet)
    for (const part of jet.children) {
      const g = part.geometry
      if (part.isSprite || Math.abs(part.position.x) > 15) {
        if (Math.abs(part.position.x) > 15)
          lights.push([part, part.position.clone()])
        continue
      }
      if (
        !g ||
        !part.isMesh ||
        !g.attributes.position ||
        Math.abs(part.position.x) > 3
      )
        continue
      const { position: pos, color, normal } = g.attributes
      const vertices = []
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i)
        const wx = x + part.position.x
        if (Math.abs(wx) <= 10.8) continue
        vertices.push({
          i,
          x,
          y,
          z,
          side: Math.sign(wx),
          arm: Math.abs(wx) - 10.8,
          shade: color && [color.getX(i), color.getY(i), color.getZ(i)],
          n: normal && [normal.getX(i), normal.getY(i), normal.getZ(i)],
        })
      }
      if (vertices.length) skins.push({ part, pos, color, normal, vertices })
    }
  let amount = 0,
    struck = 0
  return (side, fraction) => {
    if (amount === fraction && (!amount || struck === side)) return
    amount = fraction
    struck = side
    const ang = amount * 1.04
    const cs = Math.cos(ang),
      sn = Math.sin(ang)
    for (const { part, pos, color, normal, vertices } of skins) {
      for (const { i, x, y, z, arm, side: s, shade, n } of vertices) {
        const affected = amount && s === side
        const offset = affected ? arm * (cs - 1) : 0
        pos.setXYZ(
          i,
          x + s * offset,
          y + (affected ? arm * sn : 0),
          z + (affected ? arm * amount * 0.49 : 0),
        )
        if (shade) {
          const soot = affected ? 1 - 0.73 * amount : 1
          color.setXYZ(i, shade[0] * soot, shade[1] * soot, shade[2] * soot)
        }
        if (n)
          normal.setXYZ(
            i,
            affected ? n[0] * cs - s * n[1] * sn : n[0],
            affected ? s * n[0] * sn + n[1] * cs : n[1],
            n[2],
          )
      }
      pos.needsUpdate = true
      if (color) color.needsUpdate = true
      if (normal) normal.needsUpdate = true
      if (!amount) delete part.userData.deflection
    }
    for (const [light, origin] of lights) {
      light.position.copy(origin)
      if (amount && Math.sign(origin.x) === side) {
        const arm = Math.abs(origin.x) - 10.8
        light.position.x += side * arm * (cs - 1)
        light.position.y += arm * sn
        light.position.z += arm * amount * 0.49
      }
    }
  }
}

// Initial launch followed by one low, dissipative bounce. The elapsed
// horizontal propagation freezes after the last contact, avoiding fragments
// sliding forever while the aircraft slows down.
export function fragmentFlight(vy, t) {
  const apex = (2 * vy) / 9.81
  const end = apex * 1.31
  const u = Math.min(Math.max(t, 0), end)
  const post = u > apex
  const age = post ? u - apex : u
  const up = post ? vy * 0.31 : vy
  return {
    height: Math.max(0, age * (up - 4.905 * age)),
    forward: post ? apex + (u - apex) * 0.42 : u,
    spin: u,
    rotation: up - 9.81 * age,
  }
}

export function impactFX(scene, glow, jet) {
  const group = new T.Group()
  group.visible = false
  scene.add(group)
  const r = random(574),
    [map, flameMap] = plumeMaps(),
    dummy = new T.Object3D()
  let damage
  const puffs = Array.from({ length: 52 }, (_, i) => {
    const flame = i < 14
    const mat = new T.SpriteMaterial({
      map: flame ? flameMap : map,
      transparent: true,
      depthWrite: false,
      toneMapped: !flame,
    })
    if (flame) mat.blending = T.AdditiveBlending
    const sprite = new T.Sprite(mat)
    sprite.renderOrder = flame ? 2 : 0
    group.add(sprite)
    return {
      sprite,
      flame,
      seed: r(),
      curl: r(),
      side: i % 2 ? 1 : -1,
      delay: flame ? i * 0.149 : (i - 14) * 0.056,
    }
  })
  const glowQuad = new T.Mesh(
    new T.PlaneGeometry(19, 32),
    new T.MeshBasicMaterial({
      map: glow,
      transparent: true,
      depthWrite: false,
      color: 0xff8623,
      blending: T.AdditiveBlending,
      toneMapped: false,
    }),
  )
  glowQuad.rotation.x = -Math.PI / 2
  group.add(glowQuad)
  // Twin tyre scars or foamy wakes run along the actual ground track.
  const foam = map.clone()
  foam.wrapS = T.RepeatWrapping
  foam.repeat.set(14, 1)
  const scars = [-1, 1].map(() => {
    const mark = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -1,
      }),
    )
    mark.rotation.order = 'YXZ'
    mark.rotation.x = -Math.PI / 2
    group.add(mark)
    return mark
  })
  function batch(count, geometry, material) {
    const mesh = new T.InstancedMesh(geometry, material, count)
    mesh.frustumCulled = false
    group.add(mesh)
    return mesh
  }
  const shards = batch(
    28,
    new T.BoxGeometry(),
    new T.MeshPhongMaterial({ side: T.DoubleSide }),
  )
  const spray = batch(
    236,
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  const spare = new T.TorusGeometry(0.46, 0.19, 8, 19)
  const wheels = batch(4, spare, new T.MeshPhongMaterial({ color: 0x272b2f }))
  const bits = Array.from({ length: 268 }, (_, i) => {
    if (i < 28)
      shards.setColorAt(
        i,
        new T.Color([0x556269, 0xbac5c8, 0xe76638, 0x254568, 0x303339][i % 5]),
      )
    return {
      a: r() * 6.283,
      speed: 6 + 16 * r(),
      h: r(),
      start: i < 32 ? r() * 0.28 : i % 4 ? r() ** 1.54 * 0.93 : r() * 1.94,
      k: r(),
      spin: 4 + 15 * r(),
    }
  })
  const rings = [0, 1, 2].map(() => {
    const geo = new T.TorusGeometry(1, 0.046, 6, 96)
    const { position } = geo.attributes
    for (let j = 0; j < position.count; j++) {
      const x = position.getX(j),
        y = position.getY(j)
      const a = Math.atan2(y, x)
      const ripple = 1 + 0.042 * Math.sin(6 * a) + 0.012 * Math.sin(23 * a)
      position.setXY(j, x * ripple, y * ripple)
    }
    const rim = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        map: foam,
        transparent: true,
        depthWrite: false,
        color: 0xddfaff,
      }),
    )
    rim.rotation.x = Math.PI / 2
    group.add(rim)
    return rim
  })
  return function update(f, x, y, z) {
    group.visible = !!f.impact
    if (!group.visible) {
      damage?.(0, 0)
      return
    }
    const water = f.crash === 'Water impact'
    const age = f.impact
    const speed = f.impactSpeed ?? 60,
      drag = f.impactDrag ?? 1
    const energy = f.impactEnergy ?? 0.75
    const side = f.impactSide || 1
    const force = clamp(0.11 + Math.sqrt(energy), 0.13, 1.1)
    const hard = !water && energy >= 0.31
    const fire = hard && energy >= 0.59
    const bend = hard ? clamp((energy - 0.36) * 1.74) : 0
    if (bend && !damage) damage = damageRig(jet)
    if (damage) {
      const t = clamp((age - 0.075) / 0.48)
      damage(side, bend * t * t * (3 - 2 * t))
    }
    group.position.set(x, y, z)
    group.rotation.y = -(f.impactTrack || 0)
    const trail = (at) => f.slide - impactDistance(speed, drag, at)
    const drift = (f.wind || 0) * 0.5144
    const floor = (f.impactFloor ?? 0) - y
    const height = floor + (water ? 0.18 : 0.27)
    const shimmer = 0.82 + 0.09 * Math.sin(age * 42) + 0.09 * Math.sin(age * 21)
    glowQuad.visible = fire && age > 0.08 && age < 2.56
    glowQuad.position.set(side * 5, height + 0.07, 3)
    glowQuad.material.opacity = 0.58 * shimmer * clamp((2.56 - age) * 3)
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1,
        mark = scars[i]
      mark.visible = f.slide > 0.7 && Math.abs(floor) < 1.3
      if (!mark.visible) continue
      const width = water ? 1.25 + age * 0.8 : hard ? 0.72 : 0.36
      const offset = water ? 3.3 + 0.14 * f.slide : 3.3
      mark.material.color.setHex(water ? 0xcfeeff : 0x261f1a)
      mark.material.opacity = water ? 0.92 * clamp(1 - age / 3) : 0.82
      mark.position.set(s * offset, height, 0.5 * f.slide)
      mark.rotation.y = water ? s * 0.27 : 0
      mark.scale.set(width, f.slide, 1)
    }
    for (const { sprite: p, flame, seed, curl, side: s, delay } of puffs) {
      const t = age - delay
      const life = flame ? 0.66 + 0.28 * seed : water ? 1.65 : hard ? 3.8 : 1.86
      p.visible = t >= 0 && t < life && (!flame || fire)
      if (!p.visible) continue
      const wake = Math.exp(-delay * drag)
      const air = 1 - Math.exp(-t * 1.15)
      const lane = flame ? side : s
      const span = flame ? 5.5 + 2.5 * seed : 2.8 + seed * 4.8
      const climb = water
        ? Math.max(0, (7 + seed * 12) * t * force - 9.2 * t * t)
        : flame
          ? 1 + 5.2 * t
          : t * (hard ? 3.6 + 4.9 * seed : 1.5 + seed)
      const driftX = (t - air / 1.15) * drift + (curl - 0.5) * t * 2.5
      p.position.set(
        lane * (span + t * (water ? 5 : 1.3)) * force + driftX,
        floor + 0.86 + climb,
        trail(delay) + (curl - 0.45) * 4 + 1 - speed * 0.096 * wake * air,
      )
      p.material.rotation = flame
        ? (seed - 0.5) * 1.34 + t * s * 0.55
        : seed * 7 + t * s * 0.45
      if (water) p.material.color.setHex(0xe5f7ff)
      else if (flame)
        p.material.color.setRGB(1, 0.164 + 0.58 * clamp(1 - t * 3), 0.017)
      else if (fire) {
        const warmth = Math.exp(-3.9 * t)
        p.material.color.setRGB(
          0.016 + 0.145 * seed + 0.28 * warmth,
          0.015 + 0.14 * seed + 0.036 * warmth,
          0.014 + 0.139 * seed,
        )
      } else p.material.color.setHex(hard ? 0x847c76 : 0xb39d82)
      p.material.opacity =
        clamp(t * 21) *
        clamp((life - t) * 2.4) *
        (flame ? shimmer : water || !hard ? 0.73 * wake : 0.88) *
        clamp(1 - t / life) ** (flame ? 0.5 : 0.32)
      const d =
        force *
        (flame
          ? 5.8 + t * 6
          : 3.25 + (water ? 9 : 6.4 + seed * 5.2) * Math.sqrt(t))
      p.scale.set(d, d * (flame ? 1.34 : water ? 1.2 : 0.97), 1)
      // Keep the lower edge soft where mist and heat meet the ground.
      if (water) {
        p.position.y = Math.max(p.position.y, floor + p.scale.y * 0.42)
        p.material.opacity *= clamp(0.25 + climb * 0.28)
      } else p.position.y = Math.max(p.position.y, floor + p.scale.y * (flame ? 0.43 : 0.37))
    }
    shards.visible = hard
    wheels.visible = hard && energy > 0.5
    spray.material.color.setHex(water ? 0xd2efff : hard ? 0xffb74a : 0x846855)
    spray.material.opacity = clamp((2.74 - age) * 1.85)
    spray.material.blending = hard ? T.AdditiveBlending : T.NormalBlending
    const instances = [shards, wheels, spray]
    for (const mesh of instances) mesh.count = 0
    for (let i = 0; i < bits.length; i++) {
      const { a, speed: lateral, h, start, k, spin } = bits[i]
      const t = age - start
      const tyre = i >= 28 && i < 32,
        part = i < 32
      const mesh = i < 28 ? shards : tyre ? wheels : spray
      if (!mesh.visible || t <= 0 || (!part && t > (water ? 1.66 : 0.88)))
        continue
      const up =
        (tyre ? 6.6 : water ? 22 : part ? 14 : 8) * (0.21 + 0.79 * h) * force
      const {
        height: rise,
        forward,
        spin: phase,
        rotation,
      } = fragmentFlight(up, t)
      if (!part && rotation <= 0 && rise <= 0.04) continue
      const size = force * (0.27 + k)
      const s = i % 2 ? 1 : -1
      const sideways =
        (water ? s * (3 + h * lateral * 0.65) : Math.cos(a) * lateral) * force
      const speedZ =
        Math.sin(a) * 3 - speed * (part ? 0.29 : 0.11) * Math.exp(-drag * start)
      const posX = tyre ? 3.26 : part ? 8 + k * 5 : 2.5 + 5.8 * k
      dummy.position.set(
        s * posX + sideways * forward,
        height + (tyre ? 0.53 : 0.04) + rise,
        trail(start) + speedZ * forward,
      )
      if (part) {
        const rest = 1 - clamp((t - phase) * 7)
        const angle = phase * spin
        // Settle to the nearest half revolution without rewinding on contact.
        const eased =
          angle + (Math.round(angle / Math.PI) * Math.PI - angle) * (1 - rest)
        dummy.rotation.set(eased, a * 0.6, tyre ? Math.PI / 2 : eased)
        if (tyre) dummy.scale.setScalar(0.94)
        else
          dummy.scale.set(
            (0.12 + 0.65 * h) * size,
            0.075 * size,
            (0.54 + 1.8 * k) * size,
          )
      } else {
        const angle = Math.atan2(sideways, speedZ)
        dummy.rotation.set(
          Math.atan2(Math.hypot(sideways, speedZ), rotation),
          angle,
          0,
          'YXZ',
        )
        dummy.scale.set(
          water ? 0.15 : 0.068,
          (water ? 1.57 : 1.42) * size * clamp((1 - t) * 2),
          0.074,
        )
      }
      dummy.updateMatrix()
      mesh.setMatrixAt(mesh.count++, dummy.matrix)
    }
    for (const mesh of instances)
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true
    rings.forEach((rim, i) => {
      rim.visible = water && age > i * 0.25
      if (!rim.visible) return
      const radius = 3 + (age - i * 0.25) * 8
      rim.material.opacity = clamp(0.74 - age * 0.22)
      rim.scale.set(radius, radius * 0.83, 1)
      rim.position.set(0, height + 0.02, trail(i * 0.25))
    })
  }
}
