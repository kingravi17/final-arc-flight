import {station51,frontage51} from './architecture51.js'
import {lehScene50} from './lehScene50.js'
import {composite38} from './survey38.js'
import {city38} from './scene38.js'
import {airportSections52} from './quarters46.js'
import {mappedMaterial41,plates45,bakedPlates52,bindPlates52} from './facades41.js'
import { shadowSlopes37 } from './daylight37.js'
import { addSigns37, boards37, fieldGuard37, mappedGround44, dryness44, hallFace37, paintFields37, plotMask37, roadVehicle37 } from './ground37.js'
import { populate28 } from './district28.js'
import {width44} from './runways44.js'
import {boundsTile45,frame45,tile45} from './tiles45.js'
import {coverage45} from './coverage45.js'
import {bridges44} from './bridges44.js'
import { runwayClearance, terminalHeight } from './collision41.js'
import { harbour } from './harbour15.js'
import { routeHeight } from './earth.js'
import { facade, streets, controlTower, districtBuildings } from './skyline.js'
import {
  localDetail,
  geology,
  patchGrid,
  seaReflection,
  shoreline,
  shoreBanks,
  shoreMaterial26, keepInland26,
  plantTrees,
  treeShadows,
} from './relief.js'
import { airportAtlas22 } from './surface15.js'
import { apron } from './apron.js'
import { parkedStands } from './stands18.js'
import { obstacles } from './fleet.js'
import * as T from './three.js'
import { random, clamp } from './flight.js'

// The packed contact map stores a concrete apron as full red plus blue.
// Place the stands parallel to the longest surveyed edge of each polygon.
// Drawing the actual taxiways last keeps the movement lanes continuous.
function paintStands(g, polygon, holes, useMapped) {
  if (polygon.length < 6) return
  let longest = 0,
    angle = 0
  const path = new Path2D()
  path.moveTo(polygon[0], polygon[1])
  for (let j = 2; j < polygon.length; j += 2) {
    const dx = polygon[j] - polygon[j - 2]
    const dz = polygon[j + 1] - polygon[j - 1]
    const length = dx * dx + dz * dz
    if (length > longest) {
      longest = length
      angle = Math.atan2(dz, dx)
    }
    path.lineTo(polygon[j], polygon[j + 1])
  }
  path.closePath()
  for(const ring of holes||[]){
    path.moveTo(ring[0],ring[1])
    for(let j=2;j<ring.length;j+=2)path.lineTo(ring[j],ring[j+1])
    path.closePath()
  }
  g.fillStyle = '#ff0054'
  g.fill(path,'evenodd')
  if(useMapped)return
  let lo = Infinity,
    hi = -Infinity,
    first = Infinity,
    last = -Infinity
  const cs = Math.cos(angle),
    sn = Math.sin(angle)
  for (let j = 0; j < polygon.length; j += 2) {
    const u = polygon[j] * cs + polygon[j + 1] * sn
    const v = polygon[j + 1] * cs - polygon[j] * sn
    lo = Math.min(lo, u)
    hi = Math.max(hi, u)
    first = Math.min(first, v)
    last = Math.max(last, v)
  }
  if (hi - lo < 44 || last - first < 34) return
  g.save()
  g.clip(path,'evenodd')
  g.rotate(angle)
  const rows = Math.max(1, Math.floor((last - first) / 84))
  const pitch = (last - first) / rows
  for (let row = 0; row < rows; row++) {
    const v = first + pitch * (row + 0.5)
    const span = Math.min(27, pitch * 0.37)
    g.fillStyle = '#ff003c'
    g.fillRect(lo, v - span - 6, hi - lo, 6)
    for (let u = lo + 23; u < hi - 16; u += 47) {
      // Wheel stains, safety boxes, lead lines and nose stop bars.
      g.fillStyle = '#ff0039'
      g.fillRect(u - 7, v - 4, 4, 15)
      g.fillRect(u + 3, v - 4, 4, 15)
      g.fillStyle = '#ff008d'
      g.fillRect(u - 19, v - span, 1.65, span * 1.52)
      g.fillRect(u - 19, v - span, 38, 1.65)
      g.fillRect(u + 18, v - span, 1.65, span * 1.52)
      g.fillStyle = '#ff00ff'
      g.fillRect(u - 0.78, v - span + 6, 1.56, span * 1.91 - 6)
      g.fillRect(u - 4.8, v - span + 6, 9.6, 1.65)
    }
  }
  g.restore()
}

// Grid coordinates are relative to the threshold. +z follows the landing direction.
// Project coping, sun shades, skylights and rooftop plant onto the surveyed
// polygon instead of assuming a rectangular terminal or a centred roof.
function terminalEdges(
  boxes,
  pts,
  floor,
  height,
  style,
  area,
  limit,
  ramp,
  vaulted,
) {
  const top = floor + height
  const cap = style > 0.72 ? 0xd5dbdd : style > 0.38 ? 0xb8b9b1 : 0x868f97
  let sign = 0
  const edges = []
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const x = pts[j],
      z = pts[j + 1],
      u = pts[i],
      v = pts[i + 1]
    sign += x * v - z * u
    const w = Math.hypot(u - x, v - z)
    if (w > 10)
      edges.push([w, (x + u) / 2, (z + v) / 2, (u - x) / w, (v - z) / w])
  }
  const inside = (x, z) => {
    let hit = false
    for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
      const a = pts[j + 1],
        b = pts[i + 1]
      if (
        a > z !== b > z &&
        x < pts[j] + ((z - a) * (pts[i] - pts[j])) / (b - a)
      )
        hit = !hit
    }
    return hit
  }
  sign = sign < 0 ? -1 : 1
  let equipment = 0
  for (const [len, x, z, cs, sn] of edges
    .sort((a, b) => b[0] - a[0])
    .slice(0, 14)) {
    if (boxes.length >= limit) break
    const angle = Math.atan2(sn, cs)
    const X = (u, v) => x + cs * u - sn * v * sign,
      Z = (u, v) => z + sn * u + cs * v * sign
    function beam(u, v, y, w, h, d, tone) {
      boxes.push([X(u, v), Z(u, v), y, w, h, d, tone, angle])
    }
    const hall = style > 0.52 && area > 2100
    beam(0, 0.08, top - 0.21, len + 0.28, 0.56, hall ? 1.95 : 0.84, cap)
    if (len < 24) continue
    // Head of the glazing, with a dark recess beneath the overhang.
    beam(0, -0.18, top - 0.68, len, 0.36, hall ? 1.39 : 0.53, 0x37434b)
    const front = Math.abs(X(0, -2)) < Math.abs(x)
    if (front && len > 36 && area > 1330 && Math.abs(x) < 830) {
      if (len > 48 && area > 5400 && height >= 6)
        ramp.concourse(X, Z, len, top, height, style)
      const row = Math.min(14, Math.floor(len / (hall ? 14 : 20)))
      const span = Math.min(195, len - 3)
      const shade = floor + Math.min(6.7, height * 0.58)
      beam(0, -1.1, shade, span, 0.42, 2.58, cap)
      beam(0, -2.19, shade - 0.3, span, 0.27, 0.29, 0x475760)
      for (let j = 0; j <= row; j++) {
        const offset = span * (j / row - 0.5)
        beam(offset, -0.36, floor, 0.61, height - 0.36, 0.71, cap)
      }
    }
    if (vaulted || len < 35 || equipment > 1) continue
    // Sample all corners on a concave roof before placing each unit.
    for (let j = 0; j < Math.min(4, Math.floor(len / 27)); j++) {
      const u =
        ((j + 0.5) * len) / Math.min(4, Math.floor(len / 27)) - len * 0.5
      if (
        ![-6, 6].every((p) =>
          [4, 12].every((q) => inside(X(u + p, q), Z(u + p, q))),
        )
      )
        continue
      if (!equipment && style < 0.66 && len > 54) {
        beam(u, 8, top, 11, 0.63, 6, 0x545e62)
        for (const k of [-1, 1])
          beam(u, 8 + k * 1.4, top + 0.63, 10.5, 0.21, 2.45, 0x7994a5)
      } else {
        beam(u, 8, top, 10, 0.33, 5.3, 0x434f57)
        beam(u, 8, top + 0.33, 8.4, 1.81, 4.34, 0x98a2a5)
        beam(u, 8, top + 2.14, 8.7, 0.22, 4.5, 0xc8c9c6)
        for (const k of [-1, 0, 1])
          beam(u + k * 2.55, 8, top + 2.36, 1.97, 0.13, 2.51, 0x45515b)
      }
    }
    equipment++
  }
}
// Geometry and per-face UVs all share one material. A failed or late atlas
// fetch leaves the original vertex colours and built-in panel shadows intact.
// Window emission is restricted to the curtain walls, away from rooftop glass.
function airfieldMaterial(night,skyMap,config52) {
  const material = new T.MeshPhongMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    shininess: 26,
    specular: 0x283140,
  })
  if (typeof document === 'undefined') return material
  const pixel = document.createElement('canvas')
  pixel.width = pixel.height = 1
  const atlas = new T.CanvasTexture(pixel)
  atlas.anisotropy = 2
  atlas.colorSpace = T.SRGBColorSpace
  material.map = atlas
  let active = true
  material.addEventListener('dispose', () => {
    active = false
    atlas.dispose()
  })
  airportAtlas22().then((image) => {
    if (!image || !active) return
    atlas.dispose()
    atlas.image = image
    atlas.needsUpdate = true
  })
  const plate52=config52&&plates45(config52)
  if (night) material.defines = { ARC_RAMP_NIGHT: 1 }
  if (plate52) material.defines = {...material.defines,FA_PLATES45:1}
  if (skyMap) material.defines = { ...material.defines, ARC_RAMP_SKY41: 1 }
  material.onBeforeCompile = (shader) => {
    if (skyMap) shader.uniforms.sky41 = { value:skyMap }
    if(plate52){
      bindPlates52(shader,plate52)
      shader.uniforms.hallNight52={value:night?1:0}
      shader.fragmentShader=bakedPlates52+'uniform float hallNight52;\n'+shader.fragmentShader
    }
    shader.vertexShader='varying vec3 roofSpace41;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nroofSpace41=position;')
    shader.fragmentShader='varying vec3 roofSpace41;\nuniform sampler2D sky41;\n'+shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `vec2 skinUV = vMapUv;
       // Keep the roof plant compact. The outside of each service tile is
       // plain metal. Stretch that border across large fields of roof.
       if (skinUV.y>.5 && skinUV.x>.25 && skinUV.x<.5) {
         vec2 local=fract(skinUV*4.)-.5;
         vec2 inset=abs(local);
         local=sign(local)*(min(inset,vec2(.147))*3.+max(vec2(0.),inset-.147)*.14);
         skinUV=(floor(skinUV*4.)+.5+local)*.25;
       }
       vec4 enamel = texture2D(map,skinUV);
       float coating = step(0.,vMapUv.x)*enamel.a;
       float glazing = (1.-step(.25,vMapUv.y))*coating;
       vec3 pigment = enamel.rgb*(.73+.78*vColor.rgb);
       pigment = mix(pigment,vColor.rgb,step(.5,vMapUv.y)*.19);
       vec3 reflected = inverseTransformDirection(reflect(-normalize(vViewPosition),normalize(vNormal)),viewMatrix);
       float near41=1.-smoothstep(185.,565.,length(vViewPosition));
       #ifdef ARC_RAMP_SKY41
       if (glazing>.01 && near41>.01) {
         vec2 uv41=vec2(fract(atan(reflected.z,-reflected.x)*.159155),.5+.31831*asin(clamp(reflected.y,.037,.98)));
         vec3 sky=textureLod(sky41,uv41,1.7).rgb;
         pigment=mix(pigment,sky*vec3(.68,.88,1.),glazing*near41*(.17+.38*smoothstep(-.15,.31,reflected.y)));
       }
       #endif
       pigment += vec3(.072,.11,.16)*glazing*smoothstep(-.15,.7,reflected.y);
       diffuseColor.rgb = mix(diffuseColor.rgb,pigment,coating*.88);
       // Panel joints and vent strips remain visible even on a cold atlas.
       vec2 seam41=roofSpace41.xz/vec2(2.6,5.3);
       vec2 blur41=clamp(fwidth(seam41)*.57,vec2(.005),vec2(.3));
       vec2 joint41=1.-smoothstep(vec2(.018)-blur41,vec2(.018)+blur41,abs(fract(seam41)-.5));
       vec3 normal41=inverseTransformDirection(normalize(vNormal),viewMatrix);
       float detail41=near41*smoothstep(.61,.93,normal41.y)*(1.-smoothstep(.05,.23,max(blur41.x,blur41.y)));
       diffuseColor.rgb*=1.-.26*detail41*max(joint41.x,joint41.y);
       #ifdef FA_PLATES45
       // Extend the measured material across split roof polygons and
       // the glazed apron ribbons. Keep the bay numbers and trims intact.
       vec2 crop52=(fract(vMapUv*4.)-.016)/.968*vec2(6.,4.);
       vec2 plane52=normal41.y>.61?roofSpace41.xz:crop52;
       vec2 blur52=fwidth(plane52);
       if(bake52>0.&&coating>.01&&(normal41.y>.61||glazing>.01)){
         float stock52=normal41.y>.61?3.:1.;
         float strength52=stock52==3.?.79:.57*glazing;
         diffuseColor.rgb=imprint52(diffuseColor.rgb,plane52,blur52,stock52,.671,hallNight52,strength52);
       }
       #endif
       #ifdef ARC_RAMP_NIGHT
         totalEmissiveRadiance += glazing*(.026+.44*smoothstep(.23,.62,enamel.r))*vec3(1.,.72,.39);
       #endif`,
    )
  }
  return material
}

// Low service hangars use the four corners of each mapped bay. Keep the
// full silhouette, including roof vents, inside the collision envelope.
// Architectural sections are specified in local fractions of a surveyed roof.
// The same concourse uses the same span, profile and finish in any weather.
import { cityKit } from './district23.js'
const roofSections = [
  [.16,.74,1,.74,.16],   // vault
  [.19,.59,1,.59,.19],   // folded metal
  [.18,.42,.70,1,.18],   // north light
  [1,.58,.24,.58,1],     // inverted canopy
  [.08,.91,1,.91,.08],   // pavilion
  [.14,1,.48,.28,.14],   // offset fin
  [.28,1,1,1,.28],       // wide top
  [.37,.9,.38,1,.37],    // twin sail
]
const concourses = {
  monsoon:[0,4,7], lagoon:[4,0,1], highland:[1,4,6], alpine:[1,2,5],
  strait:[7,0,3], harbour:[2,6,1], brick:[1,6,2], gulf:[3,7,0],
  sand:[4,3,6], pacific:[5,6,0], limestone:[1,3,4],
}
export function terminalDesign(station, style) {
  const kit = cityKit(station)
  const family = concourses[kit.region]
  const key = (Math.imul(Math.floor(style * 65536) ^ kit.seed, 0x9e3779b1) >>> 0)
  const form = family[(key >>> 15) % family.length]
  return { levels: roofSections[form], form, kit,
    spacing: 50 + (key >>> 26) % 32, accent: (key & 1) ? kit.accent : kit.roofs[(key >>> 8) & 3] }
}
export function hangarBays(night, station, skyMap,config52) {
  const local = station && cityKit(station)
  const positions = [],
    colours = [],
    uvs = [],
    indices = [],
    palette = new Map()
  let count = 0,
    sections = 0
  // Tiles run left-to-right, top-to-bottom in the source WebP layout.
  // The image and the phone bitmap resampler both flip vertically for GL.
  function quad(a, b, c, d, hex, tile = -1, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    if (tile < 0) uvs.push(-1, 0, -1, 0, -1, 0, -1, 0)
    else {
      const u = (tile % 4) * 0.25 + 0.004
      const v = (3 - Math.floor(tile / 4)) * 0.25 + 0.004
      const l = u + 0.242 * u0,
        r = u + 0.242 * u1
      const s = v + 0.242 * v0,
        t = v + 0.242 * v1
      uvs.push(l, s, r, s, r, t, l, t)
    }
    const index = positions.length / 3
    positions.push(...a, ...b, ...c, ...d)
    indices.push(index, index + 1, index + 2, index, index + 2, index + 3)
    if (!palette.has(hex)) palette.set(hex, new T.Color(hex).toArray())
    const tone = palette.get(hex)
    for (let i = 0; i < 4; i++) colours.push(...tone)
  }
  function add(pts, floor, h, x, z) {
    if (
      count >= 32 ||
      h > 18 ||
      pts.length !== 10 ||
      pts[0] !== pts[8] ||
      pts[1] !== pts[9]
    )
      return false
    const v = Array.from({ length: 4 }, (_, i) => [pts[i * 2], pts[i * 2 + 1]])
    // Reject skewed or concave footprints. They keep the traced shell.
    let first = 0,
      near = Infinity
    for (let i = 0; i < 4; i++) {
      const [a, b] = v[i],
        [c, d] = v[(i + 1) % 4],
        [e, f] = v[(i + 2) % 4]
      const width = Math.hypot(a - c, b - d)
      if (
        width < 21 ||
        width > 152 ||
        Math.abs((a - c) * (e - c) + (b - d) * (f - d)) >
          0.22 * width * Math.hypot(e - c, f - d)
      )
        return false
      const distance = Math.abs(a + c)
      if (distance < near) {
        first = i
        near = distance
      }
    }
    const [a, b, c, d] = Array.from({ length: 4 }, (_, i) => v[(first + i) % 4])
    const span = Math.hypot(a[0] - b[0], a[1] - b[1])
    const depth = Math.hypot(a[0] - d[0], a[1] - d[1])
    function p(u, v, y) {
      return [
        (a[0] * (1 - u) + b[0] * u) * (1 - v) + (d[0] * (1 - u) + c[0] * u) * v,
        floor + y,
        -(a[1] * (1 - u) + b[1] * u) * (1 - v) -
          (d[1] * (1 - u) + c[1] * u) * v,
      ]
    }
    // Regularly spaced hangars can alias a simple position modulo. Decorrelate
    // shell, equipment, door and finish using different bits of a site seed.
    const key = Math.abs(Math.round(x * 31 + z * 43)) ^ (local?.seed ?? 0)
    const seed = Math.imul(key ^ (key >>> 11), 0x9e3779b1) >>> 0
    const shape = seed >>> 29
    const roofTile = (seed >>> 17) & 7
    const doorTile = 8 + ((seed >>> 13) & 3)
    const glassTile = 12 + ((seed >>> 6) & 3)
    const roof = [
      0x95a7b5, 0xe1d6be, 0x587180, 0x7998ac, 0xe7e6df, 0x84909b, 0xbb9d76,
      0x7b8999,
    ][roofTile]
    const trim = local && (seed & 1) ? local.accent : [
      0x104777, 0xb44329, 0x14505d, 0x23457a, 0x985834, 0x27717b, 0x374865,
      0x994a1c,
    ][shape]
    const wall = local && ((seed >>> 8) % 3) === 0 ? local.walls[(seed >>> 20)%5]
      : [0xa1adb0, 0xc4c7be, 0x91a5b0, 0xdad6c9][seed % 4]
    const glass = night && seed % 3 === 0 ? 0xffdf94 : 0x294555
    const rise = Math.min(
      h * [0.32, 0.22, 0.4, 0.27, 0.41, 0.27, 0.38, 0.23][shape],
      span * 0.14,
    )
    const eave = h - rise
    const ridge = (u) =>
      eave +
      rise *
        [
          Math.sin(u * Math.PI),
          1 - Math.abs(2 * u - 1),
          Math.abs(Math.sin(2 * Math.PI * u)),
          u,
          // Tall off-centre service spine above two lower assembly bays.
          u < 0.25 ? 0.19 + 0.6 * u : u <= 0.5 ? 1 : 0.64 - 0.48 * (u - 0.5),
          // Three northlight saw teeth.
          (Math.round(u * 9) % 3) / 2,
          Math.min(1, Math.min(u, 1 - u) * 4),
          1 - Math.abs(Math.sin(u * Math.PI)) * 0.8,
        ][shape]
    const n = [8, 4, 12, 4, 8, 9, 4, 6][shape]
    for (let j = 0; j < n; j++) {
      const l = j / n,
        r = (j + 1) / n,
        y = ridge(l),
        Y = ridge(r)
      // Roof panels and recessed longitudinal strips of north light.
      const panel = (s, t, tone, tile = roofTile) =>
        quad(
          p(l, s, y),
          p(r, s, Y),
          p(r, t, Y),
          p(l, t, y),
          tone,
          tile,
          l,
          s,
          r,
          t,
        )
      const northLight =
        shape === 5
          ? j % 3 === 2
          : shape === 4
            ? j === 1 || j === 4
            : (j + 1) % 5 === seed % 3 && (shape === 2 || shape === 0)
      if (northLight) {
        panel(0, 0.08, roof)
        panel(0.08, 0.92, 0x254a5e, -1)
        panel(0.92, 1, roof)
      } else panel(0, 1, roof)
      for (const f of [0, 1]) {
        quad(
          p(l, f, eave - 0.12),
          p(r, f, eave - 0.12),
          p(r, f, Y - 0.12),
          p(l, f, y - 0.12),
          wall,
        )
        quad(
          p(l, f, y - 0.12),
          p(r, f, Y - 0.12),
          p(r, f, Y),
          p(l, f, y),
          0xd5d9d5,
        )
      }
    }
    // The access house lies on the low side of a roof, below its crest.
    // Cap, set-back glazing and equipment skirt have distinct silhouettes.
    if (shape !== 2 && shape !== 5 && shape !== 7) {
      const edge = Math.min(0.15, 7 / span)
      const front = 0.18 + 0.09 * (seed % 4)
      const back = front + Math.min(0.3, 11 / depth)
      const lip = Math.max(ridge(edge), ridge(0))
      const cap = h - 0.04
      if (cap > lip + 0.43) {
        const top = [
          p(0.018, front, cap),
          p(edge, front, cap),
          p(edge, back, cap),
          p(0.018, back, cap),
        ]
        const lower = [
          p(0.018, front, eave),
          p(edge, front, eave),
          p(edge, back, eave),
          p(0.018, back, eave),
        ]
        quad(...top, 0xd8d2bf, 5)
        for (let k = 0; k < 4; k++) {
          const next = (k + 1) % 4
          quad(
            lower[k],
            lower[next],
            top[next],
            top[k],
            k % 2 ? 0x424f59 : 0x717b7d,
          )
        }
      }
    }
    for (const f of [0, 1]) {
      const row = (l, r, base, top, tone, tile = -1) =>
        quad(
          p(f, l, base),
          p(f, r, base),
          p(f, r, top),
          p(f, l, top),
          tone,
          tile,
        )
      const height = ridge(f),
        m = Math.min(10, Math.max(3, Math.round(depth / 8)))
      row(0, 1, -4, 0.37, 0x464f55)
      for (let j = 0; j < m; j++) {
        const l = j / m,
          r = (j + 1) / m,
          s = (j + 0.89) / m
        row(
          l,
          s,
          0.37,
          height - 1.45,
          wall,
          (seed + j) % 3 === 0 ? glassTile : doorTile,
        )
        row(
          l,
          s,
          height - 1.45,
          height - 0.61,
          (j + seed) % 5 === 1 ? wall : glass,
        )
        row(s, r, 0.37, height - 0.61, 0x74838c)
      }
      row(0, 1, height - 0.61, height - 0.27, trim)
      row(0, 1, height - 0.27, height, 0xe2e3da)
      const facade = (l, r, s, t, tone, v = f, tile = -1, u0 = 0, u1 = 1) =>
        quad(
          p(l, v, s),
          p(r, v, s),
          p(r, v, t),
          p(l, v, t),
          tone,
          tile,
          u0,
          0,
          u1,
          1,
        )
      const lip = eave - 0.58,
        inside = f + ((f ? -1 : 1) * 1.4) / depth
      facade(0, 1, lip, eave - 0.12, trim)
      // Recess the corner cladding to carry the service bay number and
      // a high-visibility rub rail without coplanar faces or extra decals.
      const reveal = f + (inside - f) * 0.27
      facade(0, 0.08, -4, lip, trim, reveal)
      facade(0.92, 1, -4, lip, wall, reveal)
      for (const u of [0, 0.08, 0.92, 1]) {
        quad(
          p(u, f, -4),
          p(u, reveal, -4),
          p(u, reveal, lip),
          p(u, f, lip),
          0x53626c,
        )
      }
      facade(0.92, 1, 0.5, 1.06, 0xfcb12c)
      if (!f) {
        // White stencil digit. Geometry stays crisp when the atlas is small.
        const mask = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111][
          (count + 1) % 10
        ]
        const digit = [
          [1, 0, 5, 1],
          [5, 1, 6, 4],
          [5, 5, 6, 8],
          [1, 8, 5, 9],
          [0, 5, 1, 8],
          [0, 1, 1, 4],
          [1, 4, 5, 5],
        ]
        const size = Math.min(0.26, lip / 12, span * 0.011)
        digit.forEach(([l, t, r, b], k) => {
          if (mask & (1 << k))
            facade(
              0.04 + ((l - 3) * size) / span,
              0.04 + ((r - 3) * size) / span,
              lip - 0.23 - b * size,
              lip - 0.23 - t * size,
              0xfff5df,
            )
        })
      }
      for (const side of [0.08, 0.92])
        quad(
          p(side, f, -4),
          p(side, inside, -4),
          p(side, inside, lip),
          p(side, f, lip),
          0x323c45,
        )
      quad(
        p(0.08, f, lip),
        p(0.08, inside, lip),
        p(0.92, inside, lip),
        p(0.92, f, lip),
        0x212d35,
      )
      const leaves = span > 60 ? 7 : 5
      for (let j = 0; j < leaves; j++) {
        const l = 0.08 + (0.84 * j) / leaves,
          r = 0.08 + (0.84 * (j + 1)) / leaves
        const gap = (seed >>> 15) % 4
        const open = !f && j >= 1 && j < 1 + gap
        if (open) {
          facade(l, r, -4, lip, 0x131b21, inside)
          // Lit floor and a workshop strip visible through the sliding doors.
          facade(l, r, 0, 0.29, 0x3d454b, inside * 0.95)
          facade(
            l + 0.012,
            r - 0.012,
            lip * 0.78,
            lip * 0.87,
            night ? 0xffbe68 : 0x556371,
            inside * 0.9,
          )
        } else {
          const paint = j % 2 ? 0x7e8d94 : 0xc4c8c9
          facade(l, r, -4, 0.22, 0x3c4246, inside)
          facade(
            l,
            r,
            0.22,
            lip,
            paint,
            inside,
            doorTile,
            j / leaves,
            (j + 1) / leaves,
          )
        }
      }
    }
    count++
    return true
  }
  // Scalloped aluminium sunshades and glazed concourse bands on long
  // runway-facing piers. Stay inside the existing canopy projection.
  function concourse(X, Z, len, top, height, style) {
    const n = Math.min(11, Math.floor(len / 25)),
      bay = (len - 1) / n
    const point = (u, v, y) => [X(u, -v), top - y, -Z(u, -v)]
    const steel = style > 0.47 ? 0xc8d1d3 : 0xe7e1d3
    const recess = style > 0.47 ? 0x1b404a : 0x243448
    for (let i = 0; i < n && sections < 62; i++, sections++) {
      const a = (i - n * 0.5) * bay,
        b = a + bay
      const deep = (i + Math.round(style * 17)) % 4 === 1
      const profile = Math.floor(style * 8) % 4
      const course = (i % 3 === 1 ? 0.37 : 0.49) * height
      const ribbon = (l, r, v, upper, lower, tone) =>
        quad(
          point(l, v, upper),
          point(r, v, upper),
          point(r, v, lower),
          point(l, v, lower),
          tone,
        )
      // Each glazed bay has a full wall rather than one pane stretched
      // over the whole terminal. Reverse V since y points down here.
      quad(
        point(a, 0.23, 0.92),
        point(b, 0.23, 0.92),
        point(b, 0.23, height - 0.35),
        point(a, 0.23, height - 0.35),
        recess,
        12 + ((Math.floor(style * 19) + Math.floor(i / 3)) % 4),
        0,
        1,
        1,
        0,
      )
      // Break the reflection with solid service cores between gate lounges.
      if (deep) {
        ribbon(a + 0.08, a + bay * 0.21, 0.41, 1.1, height - 0.62, recess)
        ribbon(a + 0.09, a + bay * 0.21, 0.46, 2.1, 2.86, 0xe9ac55)
      }
      ribbon(a, b, 0.31, course, course + 0.44, steel)
      if (!deep && i % 3 === 1) {
        // Amber signage over the airside gate portals.
        ribbon(
          a + 0.28 * bay,
          b - 0.28 * bay,
          0.53,
          course + 0.39,
          course + 1.66,
          0x192f3e,
        )
        ribbon(
          a + 0.3 * bay,
          a + 0.39 * bay,
          0.6,
          course + 0.56,
          course + 1.48,
          0xfec04f,
        )
        ribbon(
          a + 0.42 * bay,
          b - 0.32 * bay,
          0.6,
          course + 0.78,
          course + 1.2,
          0xeadebc,
        )
      }
      ribbon(a, b, 0.29, course + 0.43, course + 1.3, recess)
      for (let j = 0; j < 6; j++) {
        const l = a + (j * bay) / 6,
          r = l + bay / 6
        // Scalloped roofs, folded plates, raised fins and stepped canopies.
        const valence = (k) => {
          const x = k / 6
          const rise =
            profile === 0
              ? 1 - Math.sin(Math.PI * x)
              : profile === 1
                ? Math.abs(2 * x - 1)
                : profile === 2
                  ? 0.35 + 0.6 * Math.abs(Math.sin(2 * Math.PI * x))
                  : 0.45 + 0.38 * Math.cos(Math.PI * (i + x))
          return 0.34 + rise * (deep ? 1.85 : 1.18)
        }
        const low = valence(j),
          high = valence(j + 1)
        quad(
          point(l, 0.18, 0.08),
          point(r, 0.18, 0.08),
          point(r, 2.42, high),
          point(l, 2.42, low),
          steel,
        )
        quad(
          point(l, 2.42, low),
          point(r, 2.42, high),
          point(r, 2.42, high + 0.34),
          point(l, 2.42, low + 0.34),
          0xf7f4f0,
        )
        quad(
          point(l, 0.32, low + 0.32),
          point(r, 0.32, high + 0.32),
          point(r, 0.32, high + 0.7),
          point(l, 0.32, low + 0.7),
          recess,
        )
      }
    }
  }
  // The bundled wall extruder may return an empty cap when bevels are
  // disabled. Triangulate the original outline explicitly in that case.
  // Use the longest local edge as grain direction even on rotated halls.
  function terminalRoof(body, pts, style, top) {
    if (body.groups[0]?.count > 0) return
    const geometry = new T.ShapeGeometry(body.parameters.shapes)
    const position = geometry.attributes.position
    if (!geometry.index?.count) {
      geometry.dispose()
      return
    }
    let longest = 0,
      cs = 1,
      sn = 0
    for (let i = 2; i < pts.length; i += 2) {
      const dx = pts[i] - pts[i - 2],
        dz = pts[i + 1] - pts[i - 1],
        len = Math.hypot(dx, dz)
      if (len > longest) {
        longest = len
        cs = dx / len
        sn = dz / len
      }
    }
    let u0 = Infinity,
      v0 = Infinity,
      u1 = -Infinity,
      v1 = -Infinity
    const axis = (x, z) => [cs * x + sn * z, cs * z - sn * x]
    for (let i = 0; i < pts.length; i += 2) {
      const [u, v] = axis(pts[i], pts[i + 1])
      u0 = Math.min(u0, u)
      v0 = Math.min(v0, v)
      u1 = Math.max(u1, u)
      v1 = Math.max(v1, v)
    }
    if (!(u1 - u0 > 0 && v1 - v0 > 0)) {
      geometry.dispose()
      return
    }
    const tile =
      Math.max(u1 - u0, v1 - v0) > 118
        ? [0, 6, 7, 2, 4, 3, 0, 4][Math.floor(style * 7.999)]
        : [1, 6, 7, 2, 5, 3, 0, 4][Math.floor(style * 7.999)]
    const tone = new T.Color(
      [0xc6caca, 0x9c9c91, 0xa1acb6, 0xd8d6ca][tile % 4],
    ).toArray()
    const x0 = (tile % 4) * 0.25 + 0.004,
      y0 = (3 - Math.floor(tile / 4)) * 0.25 + 0.004
    const base = positions.length / 3
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        z = position.getY(i)
      const [u, v] = axis(x, z)
      positions.push(x, top, -z)
      colours.push(...tone)
      uvs.push(
        x0 + (0.242 * (u - u0)) / (u1 - u0),
        y0 + (0.242 * (v - v0)) / (v1 - v0),
      )
    }
    for (const index of geometry.index.array) indices.push(index + base)
    geometry.dispose()
  }
  // Section a long terminal into bays along its longest surveyed edge.
  // Scanline pairs respect the actual outline, including notches in piers.
  // All profiles consume the top of the existing hull. Compact sheds retain
  // their lower surveyed silhouette. The roof itself adds no draw calls.
  let halls = 0
  function terminalVault(pts, floor, height, area, station, style) {
    if (height < 8.7 || area < 11000 || halls >= 4 || pts.length > 400) return 0
    let cs = 1,
      sn = 0,
      longest = 0,
      winding = 0
    for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
      const dx = pts[i] - pts[j],
        dz = pts[i + 1] - pts[j + 1]
      const len = Math.hypot(dx, dz)
      winding += pts[j] * pts[i + 1] - pts[j + 1] * pts[i]
      if (len > longest) {
        longest = len
        cs = dx / len
        sn = dz / len
      }
    }
    if (longest < 48) return 0
    const poly = []
    for (let i = 0; i < pts.length; i += 2) {
      const x = pts[i],
        z = pts[i + 1]
      poly.push([cs * x + sn * z, cs * z - sn * x])
    }
    const us = poly.map((p) => p[0]),
      vs = poly.map((p) => p[1])
    const start = Math.min(...us),
      run = Math.max(...us) - start
    const near = Math.min(...vs),
      depth = Math.max(...vs) - near
    if (run < 132 || depth < 31) return 0
    const {levels, form, kit, spacing, accent} = terminalDesign(station, style)
    const arch = form === 0 || form === 4 || form === 7
    const count = Math.min(13, Math.max(2, Math.round(run / spacing)))
    const bay = run / count,
      bands = 4,
      width = bay / bands
    const rise = Math.min(height * 0.357, 7.6, bay * 0.14)
    const base = floor + height - rise
    const at = (u) => {
      const z = Math.max(0, (u - start) / width)
      const i = Math.min(bands * count - 1, Math.floor(z))
      const k = i % bands
      return (
        rise * (levels[k] + (levels[k + 1] - levels[k]) * Math.min(1, z - i))
      )
    }
    const point = (u, v, h) => [cs * u - sn * v, base + h, -sn * u - cs * v]
    const edges = []
    const cuts = us.slice()
    const ribs = [start]
    for (let k = 1; k < count * bands; k++) {
      cuts.push(start + width * k)
      ribs.push(start + width * k)
    }
    cuts.sort((a, b) => a - b)
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [u, v] = poly[j],
        [x, z] = poly[i]
      if (Math.abs(u - x) + Math.abs(v - z) < 0.001) continue
      edges.push({ u, v, x, z })
    }
    const spans = []
    const intercept = (e, x) => e.v + ((e.z - e.v) * (x - e.u)) / (e.x - e.u)
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i - 1],
        b = cuts[i],
        m = (a + b) * 0.5
      if (b - a < 0.0001) continue
      const crossings = edges.filter((e) => e.u > m !== e.x > m)
      if (crossings.length % 2) return 0
      crossings.sort((p, q) => intercept(p, m) - intercept(q, m))
      for (let k = 0; k < crossings.length; k += 2) {
        const front = crossings[k],
          rear = crossings[k + 1]
        const p = intercept(front, a),
          q = intercept(front, b),
          r = intercept(rear, b),
          s = intercept(rear, a)
        if (Math.max(r - q, s - p) > 0.0001) spans.push([a, b, p, q, r, s])
      }
    }
    if (!spans.length || spans.length > 530) return 0
    const ivory = form === 5 || form === 2 ? kit.walls[1] : arch ? 0xfff4d7 : 0xdbebf0
    const zinc = accent
    const glass = night ? 0xb18652 : kit.glass[2 + (form % 2)]
    for (const [a, b, p, q, r, s] of spans) {
      const first = (a - start) / bay,
        second = (b - start) / bay
      const bayId = Math.floor((first + second) * 0.5)
      const u = first - bayId,
        v = second - bayId
      const phase = Math.floor((u + v) * bands * 0.5)
      const dark = arch
        ? phase === 2 && bayId % 3 !== 1
        : phase === bands - 1 && bayId % 2 === 0
      const material = dark ? -1 : bayId % 4 === 2 ? 7 : 0
      const tint = dark ? glass : phase < bands / 2 ? ivory : zinc
      const aY = at(a),
        bY = at(b)
      // Map the texture continuously across splits in non-rectangular roofs.
      const n = positions.length / 3
      const color = new T.Color(tint).toArray()
      const corner = (U, V, h, t) => {
        positions.push(...point(U, V, h))
        colours.push(...color)
        if (material < 0) uvs.push(-1, 0)
        else
          uvs.push(
            (material % 4) * 0.25 + 0.004 + 0.242 * t,
            (3 - Math.floor(material / 4)) * 0.25 +
              0.004 +
              (0.242 * (V - near)) / depth,
          )
      }
      corner(a, p, aY, u)
      corner(b, q, bY, v)
      if (r - q > 0.0001) {
        corner(b, r, bY, v)
        indices.push(n, n + 1, n + 2)
      }
      if (s - p > 0.0001) {
        corner(a, s, aY, u)
        const end = positions.length / 3 - 1
        indices.push(n, end - 1, end)
      }
    }
    // Tall clerestory windows sit under a bright coping and its continuous
    // shadow reveal. The frame follows the roof silhouette to each pier tip.
    for (const e of edges) {
      const du = e.x - e.u,
        dv = e.z - e.v,
        len = Math.hypot(du, dv)
      const inward = ((winding > 0 ? 1 : -1) * 0.32) / len
      const frame = (t, y, d = 0) =>
        point(e.u + du * t - dv * d * inward, e.v + dv * t + du * d * inward, y)
      const ticks = [0, 1]
      if (Math.abs(du) > 0.001)
        for (const u of ribs) {
          const t = (u - e.u) / du
          if (t > 0.0001 && t < 0.9999) ticks.push(t)
        }
      const steps = Math.min(20, Math.ceil(Math.abs(dv) / 26))
      for (let k = 1; k < steps; k++) ticks.push(k / steps)
      ticks.sort((x, z) => x - z)
      for (let i = 1; i < ticks.length; i++) {
        const a = ticks[i - 1],
          b = ticks[i]
        if ((b - a) * len < 0.001) continue
        const low = at(e.u + a * du),
          high = at(e.u + b * du)
        const trim = Math.min(0.48, 0.055 * rise)
        quad(
          frame(a, low),
          frame(b, high),
          frame(b, high - trim),
          frame(a, low - trim),
          ivory,
        )
        quad(
          frame(a, low - trim),
          frame(b, high - trim),
          frame(b, high - 2 * trim, 1),
          frame(a, low - 2 * trim, 1),
          0x112b3a,
        )
        quad(
          frame(a, 0, 1),
          frame(b, 0, 1),
          frame(b, high - 2 * trim, 1),
          frame(a, low - 2 * trim, 1),
          glass,
          12 + Math.floor(style * 3.999),
        )
        if ((b - a) * len > 3.8) {
          const foot = a + 0.19 * (b - a),
            arm = Math.min(0.64 / len, (b - a) * 0.09)
          quad(
            frame(foot, 0),
            frame(foot + arm, 0),
            frame(a + arm, low - trim),
            frame(a, low - trim),
            ivory,
          )
        }
      }
    }
    halls++
    return rise
  }
  function mesh() {
    if (!positions.length) return null
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
    g.setIndex(indices)
    g.computeVertexNormals()
    return new T.Mesh(g, airfieldMaterial(night,skyMap,config52))
  }
  return { add, concourse, mesh, terminalRoof, terminalVault }
}
// Test the full footprint of synthetic lots, not just their centre. The
// registered airport and Web Mercator tiles have different bearings. Reserve
// only districts in the bundled manifest. Online extensions, which may be
// unavailable, must not delete a neighbourhood simply because of a setting.
export function mappedLots45(c,canStream=typeof Worker!=='undefined'){
  const m=c.geo, survey=m?.survey44
  if(!survey)return null
  const regions=[]
  function add(x,z,u,v,cs,sn){
    regions.push({x,z,u,v,cs,sn,
      rx:Math.abs(cs)*u+Math.abs(sn)*v,
      rz:Math.abs(sn)*u+Math.abs(cs)*v})
  }
  const extent=m.twin44?.source?.extent
  if(extent){
    const [l,b,r,t]=extent
    const {x=0,z=0,cos=1,sin=0}=survey.registration||{}
    const u=(l+r)*.5-x,v=(b+t)*.5-z
    add(u*cos-v*sin,u*sin+v*cos,(r-l)*.5,(t-b)*.5,cos,sin)
  }
  if(canStream&&extent&&!c.camera44&&!c.overflight&&!c.hudson&&!c.carrier&&c.sector!==1){
    const frame=frame45(m),origin=tile45(frame,0,0)
    // Route scenery extends to 14.4 km beyond the threshold. Allow for
    // transverse displacement, rotation, and a tile containing the origin.
    const limit=1+Math.ceil(18000/(frame.east*360/16384))
    for(let u=origin.x-limit;u<=origin.x+limit;u++)
      for(let v=origin.y-limit;v<=origin.y+limit;v++){
        if(!coverage45.has(u+'-'+v))continue
        const [x,z,a,b,X,Z]=boundsTile45(frame,u,v)
        add((x+X)*.5,(z+Z)*.5,Math.hypot(a-x,b-z)*.5,Math.hypot(X-a,Z-b)*.5,frame.cos,frame.sin)
      }
  }
  return (x,z,w,d,angle=0)=>{
    if(!extent&&survey.inScope(x,z))return true
    const cs=Math.cos(angle),sn=Math.sin(angle),u=w*.5,v=d*.5
    const rx=Math.abs(cs)*u+Math.abs(sn)*v,rz=Math.abs(sn)*u+Math.abs(cs)*v
    for(const box of regions){
      const dx=x-box.x,dz=z-box.z
      if(Math.abs(dx)>=box.rx+rx||Math.abs(dz)>=box.rz+rz)continue
      const a=Math.abs(box.cs*cs+box.sn*sn),b=Math.abs(box.cs*sn-box.sn*cs)
      if(Math.abs(dx*cs+dz*sn)<u+box.u*a+box.v*b&&
         Math.abs(dz*cs-dx*sn)<v+box.v*a+box.u*b&&
         Math.abs(dx*box.cs+dz*box.sn)<box.u+u*a+v*b&&
         Math.abs(dz*box.cs-dx*box.sn)<box.v+v*a+u*b)return true
    }
    return false
  }
}

export function landscape(
  c,
  scene,
  texture,
  boxes,
  towers,
  trees,
  lamps,
  water,
  skyMap,
) {
  const { a, geo: m } = c,
    night = c.time === 'Night',
    randomSite = random(a.len * 33 + a.id.charCodeAt(1)),
    beacon = random(a.len * 47 + a.id.charCodeAt(0)),
    rnd = randomSite
  // The DXB extract retains the arterial and four slip roads but omits
  // the local streets they serve. Close each pair onto a curved frontage
  // street in the adjoining dry block, meeting the next mapped junction.
  // These are illustrative connectors in local metres, not survey data.
  const serviceLinks = !m.twin44 && a.id === 'DXB' ? [
    [10,[796,-3707,791,-3713,784,-3715,775,-3715,764,-3713,
      746,-3710,712,-3706,697,-3703,687,-3698,681,-3690,678,-3679,678,-3655]],
    [10,[773,-3684,777,-3696,776,-3704,772,-3709,764,-3713]],
    [10,[753,-3581,759,-3577,766,-3576,776,-3578,833,-3594,
      853,-3602,868,-3614,886,-3621]],
    [10,[767,-3596,765,-3590,766,-3585,770,-3580,776,-3578]]
  ] : []
  const approachRoads=serviceLinks.length ? [...m.osm.roads,...serviceLinks] : m.osm.roads
  const sand = ['DXB', 'DOH', 'JAI', 'IXL'].includes(a.id)
  const rich = [
    'GOI',
    'COK',
    'SIN',
    'DPS',
    'MLE',
    'SXM',
    'FNC',
    'HKG',
    'BOM',
  ].includes(a.id)
  const dry44=dryness44(a), plots44=mappedGround44(m)
  const mappedFields=fieldGuard37(plots44)
  const pal = [
    rich ? '#295337' : '#375334',
    '#777955',
    '#85895e',
    '#8e875d',
    '#837c77',
    sand ? '#c59f74' : '#ae9a7b',
    '#d6e3e8',
    '#25768a',
    '#4d725c',
    '#173f34',
    '#758a58',
  ]
  if (rich) {
    pal[2] = '#627649'
    pal[3] = '#6c794b'
  } else if(dry44>.25){
    pal[0]='#51543b'
    pal[1]='#816945'
    pal[2]=sand?'#ae9774':'#927753'
    pal[3]=sand?'#ac905e':'#9b7a54'
  }
  const sea = ['coast', 'island'].includes(a.type)
  const shoreMask = sea ? shoreline(m.cover) : null
  // Rasterise the airport's enclosed midfield in runway coordinates.
  // Parallel taxiways can surround hundreds of metres of urban-labelled
  // land. Reserving their individual pavements leaves that land buildable.
  const left = new Float32Array(384).fill(Infinity)
  const right = new Float32Array(384).fill(-Infinity)
  for (const line of [...m.osm.taxi, ...m.osm.apron]) {
    for (let i = 2; i < line.length; i += 2) {
      const x = line[i - 2],
        z = line[i - 1]
      const dx = line[i] - x,
        dz = line[i + 1] - z
      const steps = 1 + Math.floor(Math.abs(dz) / 30)
      for (let j = 0; j <= steps; j++) {
        const row = Math.floor(192 + (z + (dz * j) / steps) / 40)
        const u = x + (dx * j) / steps
        for (let k = Math.max(0, row - 1); k <= Math.min(383, row + 1); k++) {
          left[k] = Math.min(left[k], u - 57)
          right[k] = Math.max(right[k], u + 57)
        }
      }
    }
  }
  const field = document.createElement('canvas')
  field.width = field.height = 384
  const fc = field.getContext('2d')
  const pixels = fc.createImageData(384, 384)
  const paletteRGB = pal.map((v) => parseInt(v.slice(1), 16))
  for (let i = 0; i < m.cover.length; i++) {
    const k = m.cover[i]
    if (sea && shoreMask[i] <= 0.2) continue
    const row = Math.floor(i / 384),
      x = ((i % 384) - 191.5) * 40
    const midfield = k === 4 && left[row] <= x && x <= right[row]
    const v = midfield
        ? sand
          ? 0x998a70
          : 0x787d5e
        : sea && k === 7
          ? rich
            ? 0xc6b383
            : 0x847f70
          : paletteRGB[k],
      j = 4 * ((i % 384) + (383 - Math.floor(i / 384)) * 384)
    pixels.data[j] = v >> 16
    pixels.data[j + 1] = (v >> 8) & 255
    pixels.data[j + 2] = v & 255
    const opacity = k === 4 && !midfield ? 192 : 255
    pixels.data[j + 3] = sea
      ? Math.min(opacity, (255 * (shoreMask[i] - 0.2)) / 0.695)
      : opacity
  }
  fc.putImageData(pixels, 0, 0)
  const runways = [[a.rwy, 0, 0, 0, a.len, width44(a)], ...m.others]
  const resolution = c.overflight ? 1024 :
    scene.userData.uhd44 || (m.inset38&&innerWidth>=1100&&!matchMedia('(pointer:coarse)').matches) ? 4096 : 2048
  const taxiWidths=new Map(),apronHoles=new Map(),standLines=[]
  for(const [kind,p,w] of m.twin44?.lines||[]){
    if(kind==='taxiway'&&w>=7&&w<=55)taxiWidths.set(p,Math.round(w))
    if(kind==='parking_position')standLines.push(p)
  }
  for(const [type,p,,holes] of m.twin44?.pavement||[])
    if(type==='apron'&&holes?.length)apronHoles.set(p,holes)
  const terrainMap = texture(resolution, resolution, (g, w) => {
    const step = w / 15360
    g.drawImage(field, 0, 0, w, w)
    composite38(g,w,m)
    // The high-resolution crop texture supplies field boundaries and wheel
    // tracks. Leave the low-resolution land-class map free of baked strips.
    g.translate(w / 2, w / 2)
    g.scale(step, -step)
    paintFields37(g,plots44,dry44,!!m.photo38)
    function path(arr) {
      g.beginPath()
      for (let j = 0; j < arr.length; j += 2) g.lineTo(arr[j], arr[j + 1])
    }
    for (const [width, pts] of approachRoads) {
      path(pts)
      g.strokeStyle = night ? '#c48444' : width === 5 ? '#726e60' : '#595d5b'
      g.lineWidth = width * 0.76
      g.stroke()
    }
    for (const [, x, z, u, v, b] of runways) {
      const len = Math.hypot(u - x, v - z)
      g.save()
      g.translate(x, z)
      g.rotate(-Math.atan2(u - x, v - z))
      // Keep the shoulder visible in the registered image. The painted
      // strip would also replace concrete at intersecting runways.
      if (!m.photo38) {
        g.fillStyle = sand ? '#99876a' : dry44>.25 ? '#93805e' : '#777953'
        g.fillRect(-79, -32, 158, len + 64)
      }
      g.fillStyle = '#363a3e'
      g.fillRect(-b / 2, 0, b, len)
      g.fillStyle = '#c9c9c7'
      for (let i = 48; i < len - 32; i += 60) g.fillRect(-2, i, 4, 28)
      g.restore()
    }
    // The procedural street grid needs shoulders, but a 77 m grass stroke
    // across every taxi centreline erases the photographed apron between them.
    if (!m.photo38) {
      for (const pts of m.osm.taxi) {
        path(pts)
        g.lineWidth = 48
        g.strokeStyle = sand ? '#9b8966' : dry44>.25 ? '#968463' : '#787b58'
        g.stroke()
      }
      for (const pts of m.osm.apron) {
        path(pts)
        g.fillStyle = '#8b8981'
        g.fill()
      }
    }
    g.lineCap = 'round'
    g.lineJoin = 'round'
    for (const pts of m.osm.taxi) {
      path(pts)
      g.lineWidth = taxiWidths.get(pts)||26
      g.strokeStyle = '#515354'
      g.stroke()
    }
    for (const pts of m.osm.taxi) {
      path(pts)
      g.lineWidth = night || c.overflight ? 1.75 : 0.24
      g.strokeStyle = '#b89b5b'
      g.stroke()
    }
  })
  const surface = new T.MeshLambertMaterial({
    map: terrainMap,
    // Inland coverage is always 192/255 or higher. Only coastal
    // masks need fragment discard, so keep early depth tests elsewhere.
    alphaTest: sea ? 0.43 : 0,
    side: T.DoubleSide,
  })
  // The mapped river uses the same sky as the open water.
  surface.userData.riverSky = skyMap
  if (c.route?.sample && c.route.length > 41000)
    airportPatch(c, scene, surface, texture, skyMap)
  else localDetail(c, scene, surface, texture, mappedFields)

  // Single packed map for the approach. Red stores road materials, green
  // stores projected shadows and ambient contact, blue stores taxiway markings.
  const contacts = texture(resolution, resolution, (g, w, h) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    g.setTransform(w / 5120, 0, 0, -h / 8192, w * 0.5, h * 0.375)
    g.lineJoin = g.lineCap = 'round'
    plotMask37(g,plots44)
    const roads = new Map()
    for (const [width, pts] of approachRoads) {
      if (!roads.has(width)) roads.set(width, new Path2D())
      const path = roads.get(width)
      path.moveTo(pts[0], pts[1])
      for (let i = 2; i < pts.length; i += 2) path.lineTo(pts[i], pts[i + 1])
    }
    // Reserve a soft shoulder before stroking the carriageways. The first
    // pass also cuts the procedural street grid back from mapped roads.
    for (const [width, path] of roads) {
      g.strokeStyle = '#200000'
      g.lineWidth = width * 0.76 + 10
      g.stroke(path)
    }
    for (const [width, path] of roads) {
      g.strokeStyle = '#730000'
      g.lineWidth = width * 0.76
      g.stroke(path)
    }
    if (night)
      for (const [width, path] of roads)
        if (width > 5) {
          // Staggered footprints survive the atlas mip levels. Keep a darker
          // gap between each pair so main roads retain depth at night.
          // A narrow longitudinal beam and broken shoulder light replace
          // the old round white dots at fixed intervals down each highway.
          g.save()
          g.lineCap='butt'
          g.lineDashOffset=(width*19.3)%47
          g.setLineDash([26,13,18,16,31,25,17,49])
          g.strokeStyle='#8f0000'
          g.lineWidth=Math.min(10,width*.49)
          g.stroke(path)
          g.lineDashOffset+=3.7
          g.setLineDash([12,32,7,24,16,56,9,39])
          g.strokeStyle='#ae0000'
          g.lineWidth=Math.min(4,width*.23)
          g.stroke(path)
          g.restore()
        }
    g.setLineDash([])
    if (night) {
      for (const [width, pts] of approachRoads) {
        if (width < 10) continue
        for (let i = 2; i < pts.length; i += 2) {
          const x = pts[i],
            z = pts[i + 1]
          if (
            Math.abs(x) > 1900 ||
            z < -4750 ||
            z > 3600 ||
            (Math.abs(x) < 150 && z > -300)
          )
            continue
          lamps.push([
            x,
            z,
            m.altitude(x, z) + 4.4,
            width > 15 ? 0xffc77d : 0xffac5b,
          ])
        }
      }
    }
    // Clear taxiways and runways where carriageways enter airport tunnels.
    g.strokeStyle = '#000'
    for (const [, x, z, u, v, b] of runways) {
      g.beginPath()
      g.moveTo(x, z)
      g.lineTo(u, v)
      g.lineWidth = b + 55
      g.stroke()
    }

    if (m.photo38) {
      // Reserve blue 8/255 just below the taxiway paint range. Secondary
      // strips such as ZRH 14 extend beyond the main threshold and must
      // not inherit emissive city lots from the underlying land survey.
      g.save()
      g.lineCap = 'butt'
      g.strokeStyle = '#000008'
      for (const [, x, z, u, v, b] of runways) {
        g.beginPath()
        g.moveTo(x, z)
        g.lineTo(u, v)
        g.lineWidth = b + 4
        g.stroke()
      }
      g.restore()
    }

    // Preserve paved polygons, including grass islands. Measured surface
    // width overrides nominal pavement width for tagged taxiways.
    function trace44(p){
      g.moveTo(p[0],p[1])
      for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1])
    }
    for(const [type,p,,holes] of m.twin44?.pavement||[]){
      if(type!=='taxiway'&&type!=='taxilane'&&type!=='helipad')continue
      g.beginPath();trace44(p)
      for(const hole of holes||[])trace44(hole)
      g.fillStyle=type==='helipad'?'#ff0054':'#00005b'
      g.fill('evenodd')
    }
    for (const p of m.osm.apron) paintStands(g,p,apronHoles.get(p),standLines.length>=4)
    const lanes44=new Map()
    for (const p of m.osm.taxi) {
      const w=taxiWidths.get(p)||26
      if(!lanes44.has(w))lanes44.set(w,new Path2D())
      const taxiways=lanes44.get(w)
      taxiways.moveTo(p[0], p[1])
      for (let j = 2; j < p.length; j += 2) taxiways.lineTo(p[j], p[j + 1])
    }
    for (const [width, col] of [
      [30, '#000039'],
      [25, '#000075'],
      [22, '#00005b'],
      [12, '#00003e'],
      [5, '#000055'],
      [1.55, night || c.overflight ? '#0000ff' : '#000055'],
    ]) {
      g.strokeStyle = col
      for(const [w,taxiways] of lanes44){
        g.lineWidth=width===1.55?width:w*width/26
        g.stroke(taxiways)
      }
    }
    if(standLines.length){
      g.save()
      g.beginPath()
      for(const p of standLines)trace44(p)
      g.strokeStyle='#ff00ee'
      g.lineWidth=1.35
      g.stroke()
      g.restore()
    }
  })
  contacts.colorSpace = ''
  contacts.anisotropy = 2
  const parcelAt = streets(c, surface, texture, contacts, runways)
  if (c.route?.sample && c.route.length > 41000) {
    const district = surface.onBeforeCompile
    surface.onBeforeCompile = (shader) => {
      district(shader)
      shader.fragmentShader = shader.fragmentShader.replace(
        'vec3 tileA=',
        `
        float districtEdge=max(abs(gridCity.x),abs(gridCity.y)) + 150.*sin(gridCity.x*.00671) + 195.*cos(gridCity.y*.0083);
        cityMask*=1.-smoothstep(6290.,7560.,districtEdge);
        vec3 tileA=`,
      )
    }
  }
  const anchorage = harbour(c, scene)
  const waterLevel = sea ? -Math.max(2, a.elev * 0.3048) : -3
  water.wrapS = water.wrapT = T.RepeatWrapping
  water.repeat.set(38, 55)
  const ocean = new T.Mesh(
    new T.PlaneGeometry(24000, 24000),
    new T.MeshPhongMaterial({
      color: rich ? 0x8df0eb : 0x7596ae,
      map: water,
      bumpMap: water,
      bumpScale: 2.5,
      shininess: 48,
      specular: 0x708589,
    }),
  )
  // Sample the existing sky dome in the reflected view direction. Reuse the
  // animated wave texture for fine ripples instead of a second render pass.
  if (skyMap && sea)
    ocean.material.onBeforeCompile = (shader) =>
      seaReflection(
        shader,
        skyMap,
        true,
        night,
        c.route?.to.id === a.id ? c.route.length : 0,
        terrainMap,
        a.type === 'island' || a.id === 'MLE' || a.id === 'SXM',
      )
  ocean.position.y = -Math.max(2, a.elev * 0.3048 + 2)
  // Draw the water plane behind the land. The depth buffer then rejects
  // hidden waves and specular lighting underneath mountains and inland cities.
  // The shoreline cutouts still reveal the same ocean at the same elevation.
  ocean.renderOrder = 12
  ocean.rotation.x = -Math.PI / 2
  scene.add(ocean)
  // Inland rivers are shaded directly in the land-cover mesh. A second, coarser
  // water sheet intersects steep slopes when a higher-detail terrain cell loads.
  // Vertical runway shoulders and coastlines under elevated airfields.
  const coast = sea ? shoreBanks(shoreMask, m.altitude, waterLevel, rich) : []
  const cliff = new T.BufferGeometry()
  cliff.setAttribute('position', new T.Float32BufferAttribute(coast, 3))
  cliff.computeVertexNormals()
  scene.add(
    new T.Mesh(
      cliff,
      shoreMaterial26(surface.userData.grain, waterLevel, rich),
    ),
  )
  // Clip procedural settlements away from mapped airfield infrastructure.
  const safe = runwayClearance(runways)
  // Cars, paired headlamps and tail lamps follow sampled road segments.
  // A single mesh keeps the lane markings narrower than the 2.5 m
  // contact-sheet pixels. Sample short strips to follow rolling ground.
  if (!c.overflight) {
    const lines = []
    const pitch = c.route?.sample && c.route.length > 41000 ? 96 : 32
    function roadHeight(x, z) {
      const u = x / pitch,
        v = -z / pitch
      const a = Math.floor(u),
        b = Math.floor(v)
      const ax = u - a,
        bz = v - b
      const sample = (i, j) => m.altitude((a + i) * pitch, -(b + j) * pitch)
      return ax + bz < 1
        ? sample(0, 0) * (1 - ax - bz) + sample(1, 0) * ax + sample(0, 1) * bz
        : sample(1, 1) * (ax + bz - 1) +
            sample(1, 0) * (1 - bz) +
            sample(0, 1) * (1 - ax)
    }
    for (const [width, pts] of approachRoads) {
      if (width < 9) continue
      for (let j = 2; j < pts.length; j += 2) {
        const x = pts[j - 2],
          z = pts[j - 1]
        const dx = pts[j] - x,
          dz = pts[j + 1] - z
        const len = Math.hypot(dx, dz)
        if (len < 4) continue
        const cs = dx / len,
          sn = dz / len
        function strip(t, end, offset, w) {
          const px = x + cs * t - sn * offset,
            pz = z + sn * t + cs * offset
          const qx = px + cs * (end - t),
            qz = pz + sn * (end - t)
          const a = roadHeight(px, pz) + 0.18,
            b = roadHeight(qx, qz) + 0.18
          const u = sn * w,
            v = cs * w
          lines.push(
            px - u,
            a,
            -pz - v,
            px + u,
            a,
            -pz + v,
            qx - u,
            b,
            -qz - v,
            px + u,
            a,
            -pz + v,
            qx + u,
            b,
            -qz + v,
            qx - u,
            b,
            -qz - v,
          )
        }
        for (let t = 0; t < len - 1; t += 14) {
          const u = x + cs * t,
            v = z + sn * t
          if (
            Math.abs(u) > 1580 ||
            v < -4470 ||
            v > 970 ||
            !safe(u, v, 140) ||
            m.ground(u, v) === 7 ||
            Math.abs(m.altitude(u, v) - roadHeight(u, v)) > 1.2
          )
            continue
          const row = Math.floor(v / 40 + 192)
          if (u >= left[row] && u <= right[row]) continue
          strip(t, Math.min(len, t + 5.5), 0, 0.235)
          if (width > 15)
            for (const side of [-1, 1])
              strip(t, Math.min(len, t + 14), side * width * 0.308, 0.17)
        }
      }
    }
    // A sub-metre painted line cannot be resolved by the low-frequency
    // land cover map. Lay one joined ribbon batch over the taxiway network.
    function taxiPaintHeight(x, z) {
      const y = roadHeight(x, z)
      // Bring surveyed leads above the AI taxi lane at intersections.
      // Centreline and touchdown markings on the active runway stay on top.
      return Math.abs(x) > 27 && Math.abs(x) < 83 && z > 55 && z < 1150
        ? Math.max(0.184, y + 0.078)
        : y + 0.078
    }
    const paths = []
    for (const pts of m.osm.taxi) {
      for (let j = 2; j < pts.length; j += 2) {
        const x = pts[j - 2],
          z = pts[j - 1],
          dx = pts[j] - x,
          dz = pts[j + 1] - z
        const span = Math.hypot(dx, dz)
        if (span < 0.5 || Math.abs(x) > 2900 || Math.abs(z - a.len / 2) > 4500)
          continue
        const u = (0.19 * dz) / span,
          v = (0.19 * dx) / span
        const steps = Math.ceil(span / 15)
        for (let k = 0; k < steps; k++) {
          const px = x + (dx * k) / steps,
            pz = z + (dz * k) / steps
          const qx = px + dx / steps,
            qz = pz + dz / steps
          // These ribbons follow the terrain triangles below the runway,
          // so threshold and centreline paint always take precedence.
          const h = taxiPaintHeight(px, pz),
            b = taxiPaintHeight(qx, qz)
          paths.push(
            px - u,
            h,
            -pz - v,
            px + u,
            h,
            -pz + v,
            qx - u,
            b,
            -qz - v,
            qx - u,
            b,
            -qz - v,
            px + u,
            h,
            -pz + v,
            qx + u,
            b,
            -qz + v,
          )
        }
      }
    }
    if (paths.length) {
      const paint = new T.BufferGeometry()
      paint.setAttribute('position', new T.Float32BufferAttribute(paths, 3))
      const guidanceLines = new T.MeshBasicMaterial({
        color: night ? 0xa3814b : 0xebbc56,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        opacity: 0.95,
      })
      // Gold ribbons are only 38 cm across. Subpixel coverage flickers
      // against dark asphalt before the underlying junction disappears.
      guidanceLines.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `diffuseColor.a *= 1.-smoothstep(145.,710.,1./max(0.00001,gl_FragCoord.w));
          #include <opaque_fragment>`,
        )
      }
      scene.add(new T.Mesh(paint, guidanceLines))
    }
    if (lines.length) {
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(lines, 3))
      const paint = new T.MeshBasicMaterial({
        color: night ? 0x8a8578 : sand ? 0xc1b69b : 0xb3b1a3,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        opacity: 0.86,
      })
      paint.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `diffuseColor.a *= 1.-smoothstep(115.,396.,gl_FragCoord.w > 0. ? 1./gl_FragCoord.w : 396.);
          #include <opaque_fragment>`,
        )
      }
      scene.add(new T.Mesh(geometry, paint))
    }
  }
  const cars = randomSite
  let count = 0, detailedCars = 0
  for (const [width, pts] of approachRoads) {
    for (let i = 2; i < pts.length && count < 560; i += 2) {
      const dx = pts[i] - pts[i - 2],
        dz = pts[i + 1] - pts[i - 1],
        l = Math.hypot(dx, dz)
      if (l < 25) continue
      for (let t = cars() * 40; t < l; t += 30 + cars() * 100) {
        const side = cars() < 0.5 ? 1 : -1
        const x = pts[i - 2] + (dx * t + side * dz * width * 0.18) / l,
          z = pts[i - 1] + (dz * t - side * dx * width * 0.18) / l
        if (
          Math.abs(x) > 1850 ||
          z > 4200 ||
          !safe(x, z, 95) ||
          m.ground(x, z) === 7
        )
          continue
        const h = m.altitude(x, z)
        const ang = -Math.atan2(dx, dz)
        const detail=!c.overflight && detailedCars<180 && Math.abs(x)<1000 && z> -4700
        roadVehicle37(boxes,x,z,h,ang,cars(),detail)
        if(detail)detailedCars++
        if (night) lamps.push([x, z, h + 1.3, side > 0 ? 0xff4729 : 0xffedbc])
        count++
      }
    }
  }
  const areas = new Set()
  const mark = (x, z) =>
    areas.add(Math.floor(x / 85) + 256 * Math.floor(z / 85))
  for (const pts of m.osm.taxi) {
    for (let j = 2; j < pts.length; j += 2) {
      const x = pts[j - 2],
        z = pts[j - 1],
        dx = pts[j] - x,
        dz = pts[j + 1] - z
      const n = Math.ceil(Math.hypot(dx, dz) / 57)
      for (let k = 0; k < n; k++) {
        const a = x + (dx * k) / n,
          b = z + (dz * k) / n
        mark(a, b)
        if (night && Math.abs(a) < 2200 && beacon() < 0.45)
          lamps.push([a, b, m.altitude(a, b) + 0.5, 0x2683fe])
      }
    }
  }
  for (const [, x, z, X, Z, rwWidth] of m.others) {
    const d = Math.hypot(X - x, Z - z),
      u = (X - x) / d,
      v = (Z - z) / d
    for (let j = 0; j < d; j += 110)
      for (const side of [-1, 1].map(sign=>sign*((rwWidth||44)/2+1))) {
        const a = x + u * j + v * side,
          b = z + v * j - u * side
        lamps.push([a, b, m.altitude(a, b) + 0.55, 0xffe2a0])
      }
  }
  const shells = [], halls37 = []
  const ramp = hangarBays(night, a.id, skyMap,c)
  const servicePads = []
  const edgeLimit = boxes.length + (c.overflight ? 0 : 1560)
  const structures = obstacles()
  let towerSite
  // Only the inspector needs this index. Key by ring to distinguish multiple
  // exterior shells of a single OSM relation.
  const inspector=c.camera44&&m.survey44?(m.survey44.drawn=new WeakMap()):null
  for (const [area, h, pts, meta] of m.osm.buildings) {
    const corners = []
    let x = 0,
      z = 0
    for (let i = 0; i < pts.length; i += 2) {
      corners.push(new T.Vector2(pts[i], pts[i + 1]))
      x += pts[i]
      z += pts[i + 1]
      mark(pts[i], pts[i + 1])
    }
    x /= corners.length
    z /= corners.length
    if (!safe(x, z, 75) || corners.length < 3) continue
    const floor = m.altitude(x, z),
      height = terminalHeight(area,h)
    inspector?.set(pts,height)
    const radius = Math.max(...corners.map((v) => Math.hypot(v.x - x, v.y - z)))
    structures.add(x, z, 2 * radius, 2 * radius, floor + height, 0, pts, floor - 4,meta?.holes)
    const style = Math.abs(Math.sin(x * 0.215 + z * 0.396))
    const serviceBay =
      !meta && !c.overflight &&
      area >= 970 &&
      area <= 10400 &&
      Math.abs(x) >= 125 &&
      Math.abs(x) < 765 &&
      z >= 0 &&
      z <= a.len &&
      ramp.add(pts, floor, height, x, z)
    if (serviceBay) servicePads.push(pts)
    const vault =
      !meta?.holes?.length && !serviceBay &&
      !c.overflight &&
      Math.abs(x) < 1310 &&
      Math.abs(x) > 155 &&
      z >= -100 &&
      z < a.len + 300
        ? ramp.terminalVault(pts, floor, height, area, a.id, style)
        : 0
    const eave = height - vault
    if(!c.overflight && !serviceBay && area>1250 && z> -180 && z<a.len+180) {
      const face=hallFace37(pts,floor,eave)
      if(face && safe(face.x,face.z,120)){
        face.eave=eave
        face.span51=frontage51(pts,face)
        halls37.push(face)
      }
    }
    if (!serviceBay) {
      const shape = new T.Shape(corners)
      for(const ring of meta?.holes||[]){
        const hole=new T.Shape()
        hole.moveTo(ring[0],ring[1])
        for(let i=2;i<ring.length;i+=2)hole.lineTo(ring[i],ring[i+1])
        shape.holes.push(hole)
      }
      const body = new T.ExtrudeGeometry(shape, {
        bevelEnabled: false,
        depth: eave + 4,
      })
      body.rotateX(-Math.PI / 2)
      body.translate(0, floor - 4, 0)
      // Preserve the individual eaves, panel spacing and finish when all
      // airport buildings (including their top faces) are merged in one draw.
      const uv = body.attributes.uv
      // Reserve full-height roller shutters for lower service buildings.
      const finish=eave>12&&style<.52?.54+.84*style:style
      for (let j = 0; j < uv.count; j++) uv.setXY(j, floor + eave, finish)
      if (!vault&&!meta?.holes?.length) ramp.terminalRoof(body, pts, style, floor + height)
      shells.push(body)
    }
    if (
      area > 1500 &&
      Math.abs(x) < 730 &&
      Math.abs(x) > 160 &&
      z > 45 &&
      z < a.len - 140 &&
      (!towerSite ||
        Math.abs(z - a.len * 0.5) < Math.abs(towerSite[1] - a.len * 0.5))
    )
      towerSite = [x, z]
    if (area > 1800) {
      lamps.push([x, z, floor + height + 1, 0xff4433])
      if (
        !serviceBay &&
        boxes.length < edgeLimit &&
        Math.abs(x) < 1750 &&
        z > -450 &&
        z < a.len + 450
      )
        terminalEdges(
          boxes,
          pts,
          floor,
          eave,
          style,
          area,
          edgeLimit,
          ramp,
          vault,
        )
    }
  }

  if(m.survey44)bridges44(m,scene,structures,skyMap,night)
  const rampModel = ramp.mesh()
  if (rampModel) scene.add(rampModel)
  if (shells.length) {
    const hangars = facade(c,false,skyMap)
    hangars.defines = { ...hangars.defines, FA_AIRPORT: 1 }
    scene.add(new T.Mesh(T.mergeGeometries(shells), hangars))
    shells.forEach((g) => g.dispose())
  }
  // Keep the original obstacle volumes around the observation deck.
  const towerBounds = []
  let [tx, tz] = towerSite || [310, a.len * 0.6]
  tx *= 0.82
  tz += 92
  // At coastal sites one cell of dry land can be an offshore islet.
  // Require a contiguous footprint inside the usable runway length.
  const drySite = (x, z) =>
    safe(x, z, 125) &&
    [-42, 0, 42].every((dx) =>
      [-42, 0, 42].every((dz) => m.ground(x + dx, z + dz) !== 7),
    ) &&
    Math.abs(m.altitude(x, z)) < 15
  const surveyedTower=m.survey44?.tower
  if(surveyedTower){tx=surveyedTower.x;tz=surveyedTower.z}
  if (!m.twin44 && !drySite(tx, tz)) {
    search: for (const k of [0.53, 0.42, 0.67, 0.3, 0.75]) {
      for (const dx of [230, -230, 175, -175, 320, -320, 430, -430]) {
        if (!drySite(dx, a.len * k)) continue
        tx = dx
        tz = a.len * k
        break search
      }
    }
  }
  if (surveyedTower || (!m.twin44 && drySite(tx, tz))) {
    const b = m.altitude(tx, tz),
      h = surveyedTower ? Math.max(15,surveyedTower.h-20) : a.len > 3000 ? 47 : 26
    if(surveyedTower)inspector?.set(surveyedTower.p,null)
    scene.add(controlTower(tx, b, -tz, h, night, a.id,c))
    towerBounds.push(
      [tx, tz, b, 11, h, 11, 0xbec2bd],
      [tx, tz, b + h, 21, 3, 21, 0x626b70],
      [tx, tz, b + h + 3, 19, 6, 19, 0x29404d],
      [tx, tz, b + h + 9, 23, 2, 23, 0xe3e3df],
      [tx, tz, b + h + 11, 0.8, 9, 0.8, 0x655955],
    )
    lamps.push([tx, tz, b + h + 20, 0xff2222])
  }

  // Reserve rotated buildings and actual road segments immediately. Compare
  // oriented footprints on both sets of axes so diagonal neighbours can share
  // a block without interpenetrating. The coarse index keeps lookups local.
  const blocked = new Map()
  const reserved45=mappedLots45(c)
  let mapped38
  function occupied(x, z, w, d, angle, write = false, tree = false) {
    if(!write&&!tree&&w>=5&&d>=5&&reserved45?.(x,z,w,d,angle))return true
    if(!write&&mapped38&&w>=5&&d>=5&&mapped38.covered(x,z))return true
    if(!write && !tree && w>=7 && d>=7 && mappedFields?.(x,z,w,d))return true
    const cs = Math.cos(angle),
      sn = Math.sin(angle)
    const u = w * 0.5 + 0.75,
      v = d * 0.5 + 0.75
    const rx = Math.abs(cs) * u + Math.abs(sn) * v
    const rz = Math.abs(sn) * u + Math.abs(cs) * v
    const tile = 56
    const entry = write && { x, z, u, v, cs, sn }
    for (
      let ax = Math.floor((x - rx) / tile);
      ax <= Math.floor((x + rx) / tile);
      ax++
    )
      for (
        let az = Math.floor((z - rz) / tile);
        az <= Math.floor((z + rz) / tile);
        az++
      ) {
        const key = ax + az * 1024,
          list = blocked.get(key)
        if (write) {
          if (list) list.push(entry)
          else blocked.set(key, [entry])
        } else if (list)
          for (const o of list) {
            const dx = x - o.x,
              dz = z - o.z
            const c = Math.abs(cs * o.cs + sn * o.sn),
              s = Math.abs(sn * o.cs - cs * o.sn)
            if (
              Math.abs(dx * cs + dz * sn) < u + o.u * c + o.v * s &&
              Math.abs(dz * cs - dx * sn) < v + o.v * c + o.u * s &&
              Math.abs(dx * o.cs + dz * o.sn) < o.u + u * c + v * s &&
              Math.abs(dz * o.cs - dx * o.sn) < o.v + v * c + u * s
            )
              return true
          }
      }
    return false
  }

  // Keep whole building footprints clear of paved aprons, hangars and
  // taxiway curves. Mark the interior too, even on long sparse polygons.
  for (let i = 0; i < left.length; i++)
    if (right[i] > left[i])
      occupied(
        (left[i] + right[i]) / 2,
        (i - 191.5) * 40,
        right[i] - left[i],
        40,
        0,
        true,
      )
  for (const poly of [
    ...m.osm.apron,
    ...m.osm.buildings.map((item) => item[2]),
  ]) {
    let low = Infinity,
      high = -Infinity
    for (let j = 1; j < poly.length; j += 2) {
      low = Math.min(low, poly[j])
      high = Math.max(high, poly[j])
    }
    for (let z = low; z <= high; z += 16) {
      const edges = []
      for (let j = 0, k = poly.length - 2; j < poly.length; k = j, j += 2) {
        if (poly[j + 1] > z === poly[k + 1] > z) continue
        edges.push(
          poly[j] +
            ((poly[k] - poly[j]) * (z - poly[j + 1])) /
              (poly[k + 1] - poly[j + 1]),
        )
      }
      edges.sort((a, b) => a - b)
      for (let j = 1; j < edges.length; j += 2)
        occupied(
          (edges[j] + edges[j - 1]) * 0.5,
          z,
          edges[j] - edges[j - 1] + 8,
          24,
          0,
          true,
        )
    }
  }
  function reserveRoad(width,p) {
    for (let k = 2; k < p.length; k += 2) {
      const x = p[k - 2],
        z = p[k - 1],
        dx = p[k] - x,
        dz = p[k + 1] - z
      const len = Math.hypot(dx, dz),
        n = Math.ceil(len / 84)
      for (let j = 0; j < n; j++)
        occupied(
          x + (dx * (j + 0.5)) / n,
          z + (dz * (j + 0.5)) / n,
          len / n + width,
          width + 2,
          Math.atan2(dz, dx),
          true,
        )
    }
  }
  if((!c.overflight||m.twin44)&&m.detail38){
    mapped38=city38(m,safe,structures,occupied)
    if(mapped38){
      const sections=airportSections52(mapped38.mesh,mappedMaterial41(c,skyMap))
      sections[0].name='Mapped city '+a.id
      for(const model of sections)scene.add(model)
      scene.userData.mapped38=mapped38.records.length
      scene.userData.plots46=mapped38.records
      if(inspector)for(const [,high,p] of mapped38.records)inspector.set(p,high)
    }
  }
  for (const [width,p] of m.osm.roads) reserveRoad(width,p)
  for (const p of m.osm.taxi) reserveRoad(65,p)
  for (const [x, z, , w, , d] of towerBounds) occupied(x, z, w, d, 0, true)
  if (a.id === 'IXL') lehScene50(c,scene,{
    safe,occupied,structures,surface,ground: terrainMap.image.getContext('2d'),contact: contacts.image.getContext('2d'),
  })
  if(!c.overflight) {
    const signs=boards37(m,safe).filter(({x,z,floor})=>structures.roof(x,z)<=floor)
    for(const b of signs)occupied(b.x,b.z,b.width,1,Math.atan2(b.nx,-b.nz),true)
    addSigns37(c,scene,texture,boxes,structures,halls37,signs)
    station51(c,scene,halls37,{safe,occupied,structures,contact:contacts.image.getContext('2d')})
  }
  function dryFoundation(x, z, w, d, angle) {
    const c = Math.cos(angle),
      s = Math.sin(angle),
      y = m.altitude(x, z)
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const u = x + (i * w * c - j * d * s) * 0.5,
          v = z + (i * w * s + j * d * c) * 0.5
        if (m.ground(u, v) === 7 || Math.abs(m.altitude(u, v) - y) > 3.5)
          return false
      }
    return true
  }
  const colors = [0xb8ada0, 0xe5d8c5, 0x838c95, 0xc5c7be, 0x96979c, 0xb09881]
  const harbor = a.id === 'HND'
  const gulf = a.id === 'DXB' || a.id === 'DOH'
  const monsoon = a.id === 'BOM'
  const village = [
    'INN',
    'ZRH',
    'PBH',
    'KTM',
    'IXL',
    'SXM',
    'FNC',
    'DPS',
    'GOI',
    'MLE',
  ].includes(a.id)
  // Group tall buildings in business districts. Use an existing legal
  // parcel to anchor each skyline, keeping towers well away from final.
  const centres = gulf
    ? [
        [1860, -1040, 288],
        [-1940, 920, 196],
        [2640, 3800, 179],
        [-3220, -2350, 141],
      ]
    : []
  const district = (x, z) => {
    let weight = 0
    for (const [u, v] of centres)
      weight = Math.max(weight, 1 - Math.hypot((x - u) / 1120, (z - v) / 1450))
    return weight
  }
  // Locations come from the land-cover grid. Heights and facade styles are artistic.
  for (let j = 0; j < 12600; j++) {
    const x = (rnd() - 0.5) * (j < 5700 ? 3200 : 9700),
      z = -5400 + rnd() * 11500
    const k = m.ground(x, z)
    if (
      areas.has(Math.floor(x / 85) + 256 * Math.floor(z / 85)) ||
      !safe(x, z, 170)
    )
      continue
    const y = m.altitude(x, z)
    const cap =
      Math.abs(x) < 340 && z < 0 ? Math.max(0, -z * 0.037 - y - 5) : 180
    if (k === 4) {
      if (cap < 6) continue
      const intensity = district(x, z)
      const high =
        !village &&
        Math.abs(x) > (gulf ? 980 : 550) &&
        rnd() >
          (harbor
            ? 0.947
            : monsoon
              ? 0.8
              : gulf
                ? 0.985 - 0.32 * intensity
                : 0.84)
      const height = Math.min(
        cap,
        high
          ? 24 +
              rnd() ** 1.65 * (gulf ? 18 + 149 * intensity : harbor ? 41 : 83)
          : 5 + rnd() * (village ? 8 : harbor ? 8 : monsoon ? 19 : 14),
      )
      const width =
          (gulf && high ? 23 : 12) +
          rnd() * (village ? 11 : harbor ? 39 : monsoon || gulf ? 21 : 31),
        depth =
          (gulf && high ? 21 : 13) +
          rnd() * (village ? 9 : harbor || gulf ? 17 : 28)
      const tone = colors[Math.floor(rnd() * colors.length)]
      if (!high) rnd()
      const lit = night && beacon() > 0.38
      const fit = parcelAt(x, z, width, depth)
      if (!fit) continue
      const [bx, bz, angle] = fit
      if (
        occupied(bx, bz, width, depth, angle) ||
        !dryFoundation(bx, bz, width, depth, angle) ||
        !safe(bx, bz, 170) ||
        m.ground(bx, bz) !== 4 ||
        areas.has(Math.floor(bx / 85) + 256 * Math.floor(bz / 85))
      )
        continue
      const ground = m.altitude(bx, bz)
      if (Math.abs(bx) < 340 && bz < 0 && ground + height > -bz * 0.037 - 5)
        continue
      // Let the commercial district rise in clusters and step down to the
      // adjacent houses. Never exceed the protected approach height.
      const core =
        0.51 +
        0.27 * Math.sin(0.0024 * bx + 0.0031 * bz + a.id.charCodeAt(0)) +
        0.22 * Math.cos(0.0031 * bx - 0.0026 * bz)
      const rise =
        high && !gulf
          ? Math.min(
              height,
              18 + (height - 18) * (0.34 + 0.66 * clamp((core - 0.22) * 2.13)),
            )
          : height
      const item = [bx, bz, ground - 4, width, rise + 4, depth, tone, angle]
      occupied(bx, bz, width, depth, angle, true)
      towers.push(item)

      // A rooftop beacon should identify a structure, not light every
      // residential roof. The facade atlas supplies the occupied rooms.
      if (lit && !gulf && rise > 65 && Math.abs(bx) > 740)
        lamps.push([bx, bz, ground + rise + 0.3, 0xff3223])
    } else if ((k === 0 || k === 9 || (k === 2 && rnd() < 0.13)) && cap > 10) {
      // The vector district layer does not provide individual trees.
      // Preserve vegetation and its seed outside the surveyed airport.
      if (m.survey44?.inScope(x,z) || occupied(x,z,6,6,0,false,true)) continue
      trees.push([
        x,
        z,
        y - 4,
        15 + rnd() * 16,
        Math.min(cap, 14 + rnd() * 13),
        22,
        rnd() < 0.5 ? 0x294c35 : 0x48663e,
      ])
    } else if (sea && k === 7 && rnd() < 0.004 && Math.abs(x) > 320) {
      anchorage.boat(x, z, waterLevel)
    }
  }

  for (const [index, [u, v, height]] of centres.entries()) {
    let anchor,
      best = 1120
    for (const item of towers) {
      const [x, z, , w, , d] = item
      if (item.crown || Math.abs(x) < 1350 || Math.min(w, d) < 26) continue
      const score =
        Math.hypot(x - u, z - v) +
        Math.max(0, 36 - w) * 18 +
        Math.max(0, 31 - d) * 18
      if (score < best) {
        best = score
        anchor = item
      }
    }
    if (!anchor) continue
    anchor[4] = height
    anchor.crown = index + 1
    lamps.push([anchor[0], anchor[1], anchor[2] + height + 0.35, 0xff2523])
    // Step the surrounding blocks down towards adjacent villa districts.
    // Each satellite keeps its original surveyed lot and collision bounds.
    const neighbours = towers.filter(
      ([x, z, , w, , d]) =>
        Math.abs(x) > 1090 &&
        Math.min(w, d) > 18 &&
        Math.hypot(x - anchor[0], z - anchor[1]) < 735,
    )
    neighbours.sort(
      (a, b) =>
        Math.hypot(a[0] - anchor[0], a[1] - anchor[1]) -
        Math.hypot(b[0] - anchor[0], b[1] - anchor[1]),
    )
    let rank = 0
    for (const item of neighbours) {
      if (item.crown) continue
      const variation = Math.abs(Math.sin(item[0] * 0.057 + item[1] * 0.041))
      const h = height * (0.23 + 0.49 * variation) * Math.exp(-rank * 0.066)
      item[4] = Math.max(
        item[4],
        Math.min(h, Math.min(item[3], item[5]) * 6.25),
      )
      if (item[4] > 120 && night)
        lamps.push([item[0], item[1], item[2] + item[4], 0xff3223])
      if (++rank >= 19) break
    }
  }

  // Build terraces beside existing urban parcels. Reserve the actual
  // approach corridor, mapped roads, taxiways and the larger footprints.
  // All extra roofs are registered in the existing collision index below.
  const infill = random(a.len * 125 + a.id.charCodeAt(1))
  const mountain = ['ZRH', 'INN', 'PBH', 'KTM', 'SEA', 'LHR', 'CDG'].includes(
    a.id,
  )
  const metro = [
    'DXB',
    'BOM',
    'BLR',
    'SIN',
    'BKK',
    'JFK',
    'HND',
    'HKG',
    'DEL',
  ].includes(a.id)

  // Anchor distinct business districts in the actual urban mask. These
  // are fictional structures with airport-specific silhouettes.
  // Keep all of them well outside the protected field, near existing roads,
  // and choose only plots that already passed the terrain and overlap checks.
  if (
    !gulf &&
    !c.overflight &&
    (metro || ['MAA', 'CCU', 'SYD', 'SFO', 'HYD', 'LAX'].includes(a.id))
  ) {
    const seed =
      a.id.charCodeAt(0) * 41 + a.id.charCodeAt(1) * 13 + a.id.charCodeAt(2)
    const reach = monsoon ? 165 : harbor ? 131 : metro ? 157 : 113
    const districts = [
      [1300, -1390],
      [-1780, -1960],
      [2370, 1620],
      // Departure-side centres stay on legal urban plots, off the extended
      // runway and clear of low climb paths on crossing runways.
      ...(metro || monsoon
        ? [
            [1580, a.len + 1040],
            [-2100, a.len + 1420],
            [-3030, -1970],
          ]
        : []),
    ]
    const anchors = []
    for (let i = 0; i < districts.length; i++) {
      const [u, v] = districts[i]
      const targetX = u + 240 * Math.cos(seed + i * 8),
        targetZ = v + 395 * Math.sin(seed - i * 7)
      let best = 1460,
        anchor
      for (const b of towers) {
        const [x, z, , w, , d] = b
        if (
          b.crown ||
          Math.abs(x) < 1040 ||
          Math.min(w, d) < 20 ||
          !safe(x, z, 820)
        )
          continue
        if (i >= 3 && (Math.abs(x) < 1260 || !safe(x, z, 1070))) continue
        const cost =
          Math.abs(x - targetX) * 0.91 +
          Math.abs(z - targetZ) * 0.76 +
          Math.max(0, 31 - Math.min(w, d)) * 30
        if (cost < best) {
          best = cost
          anchor = b
        }
      }
      if (!anchor) continue
      const [x, z, y, w, , d] = anchor
      anchor.crown = 1
      anchor.model = i < 3 ? 31 + ((seed + i * 2) % 3) : [38, 36, 40][i - 3]
      anchor[4] = Math.max(
        anchor[4],
        Math.min(Math.min(w, d) * 6.1, reach * (1 - 0.105 * (i % 3))),
      )
      anchors.push(anchor)
      lamps.push([x, z, y + anchor[4] + 0.16, 0xff3121])
    }
    for (const site of towers) {
      const [x, z, , w, , d] = site
      if (
        site.crown ||
        Math.abs(x) < 810 ||
        Math.min(w, d) < 15 ||
        !safe(x, z, 550)
      )
        continue
      for (const [u, v, , , h] of anchors) {
        const distance = (x - u) ** 2 + (z - v) ** 2
        if (distance > 380 ** 2) continue
        const grade =
          (1 - distance / 380 ** 2) *
          (0.23 + 0.44 * Math.abs(Math.sin(x * 0.032 - z * 0.058)))
        site[4] = Math.max(site[4], Math.min(Math.min(w, d) * 3.9, h * grade))
      }
    }
  }

  const housing = [],
    groveColors = [0x58683f, 0x48664b, 0x334b39]

  const slots = monsoon ? 3550 : metro ? 3070 : 1720
  const townAngle = -m.ang
  for (let i = 0; i < 13500 && housing.length < slots; i++) {
    // Concentrate the visual detail under the low-altitude part of final.
    const sx = (infill() - 0.5) * (i % 5 < 3 ? 1250 : i % 5 === 3 ? 2380 : 5300)
    const sz = i % 3 ? infill() * 4100 - 4180 : infill() * 6650 - 4860
    const k = m.ground(sx, sz)
    if (k !== 4 || (Math.abs(sx) < 135 && sz > -680) || !safe(sx, sz, 204))
      continue
    const quarter =
      Math.sin(sx * 0.0023 - sz * 0.0014) +
      0.48 * Math.sin(-sz * 0.003 + sx * 0.006)
    const turn =
      townAngle + (quarter > 0 ? 0.347 : 0) + (infill() - 0.5) * 0.069
    const dx = Math.cos(turn),
      dz = Math.sin(turn)
    const cols = 2 + Math.floor(infill() * 4)
    const rows = infill() < 0.41 ? 1 : 2
    // Older neighbourhoods use smaller lots and narrow shopfronts,
    // while larger complexes follow the nearby arterial roads.
    const oldQuarter =
      (monsoon || ['DEL', 'CCU', 'MAA', 'PNQ', 'HYD'].includes(a.id)) &&
      Math.sin(0.0073 * sx + 0.0041 * sz) +
        0.63 * Math.cos(0.0068 * sz - 0.0023 * sx) >
        -0.26
    const w = oldQuarter ? 8 + infill() * 6 : 11 + infill() * (metro ? 16 : 10),
      d = oldQuarter ? 10 + infill() * 9 : 11 + infill() * (metro ? 14 : 10)
    const cadence = w + (oldQuarter ? 2.7 + infill() * 2 : 4 + infill() * 7)
    const homes = mountain || infill() < 0.43
    for (let j = 0; j < cols * rows; j++) {
      const ix = (j % cols) * cadence
      const iz = Math.floor(j / cols) * (d + 6) + infill() * 3
      const fit = parcelAt(
        sx + dx * ix - dz * iz,
        sz + dz * ix + dx * iz,
        w * 1.04,
        d * 1.05,
      )
      if (!fit) continue
      const [x, z, blockAngle] = fit
      if (
        (Math.abs(x) < 135 && z > -680) ||
        m.ground(x, z) !== 4 ||
        occupied(x, z, w * 1.04, d * 1.05, blockAngle) ||
        !dryFoundation(x, z, w, d, blockAngle) ||
        areas.has(Math.floor(x / 85) + 256 * Math.floor(z / 85)) ||
        !safe(x, z, 182)
      )
        continue
      const y = m.altitude(x, z)
      if (Math.abs(m.altitude(x + 9, z + 8) - y) > 4.2) continue
      if (infill() < (gulf ? 0.13 : 0.19)) {
        if (Math.abs(x) < 255 && -z * 0.037 - y - 5 < 20) continue
        trees.push([
          x,
          z,
          y - 2,
          7 + infill() * 10,
          10 + infill() * 10,
          11,
          groveColors[j % 3],
        ])
      } else {
        const maxHeight = Math.min(
          village ? 13 : 44,
          Math.abs(x) < 340 ? Math.max(0, -z * 0.037 - y - 5) : 44,
        )
        const h = Math.min(
          maxHeight,
          3.3 *
            (1 +
              Math.floor(
                infill() * (oldQuarter ? 3 : homes ? 3 : metro ? 6 : 4),
              )) +
            1,
        )
        if (h < 4) continue
        const item = [
          x,
          z,
          y - 2.8,
          w * (0.79 + 0.25 * infill()),
          h + 2.8,
          d * (0.71 + 0.34 * infill()),
          colors[j % 5],
          blockAngle,
        ]
        // A common architectural family on this street, varied between blocks.
        item.terrace = oldQuarter ? 2 : homes ? (sand ? 0 : 1) : 0
        housing.push(item)
      }
      occupied(x, z, w * 1.04, d * 1.05, blockAngle, true)
    }
  }
  // Fill small unused plots on built-up streets with low shopfronts. Use a
  // separate stream and a common cap for identical obstacles on every device.
  // All 3D pieces are reserved in occupied() and registered as obstacles.
  if (
    !village &&
    !c.overflight &&
    (metro || gulf || ['MAA', 'CCU', 'HYD', 'LAX', 'SFO', 'SYD'].includes(a.id))
  ) {
    const budget = monsoon ? 795 : metro ? 535 : 416
    const stream = random(a.len * 31 + 73)
    let count = 0
    for (let n = 0; n < 4400 && count < budget; n++) {
      const sx = (stream() - 0.5) * (n % 3 === 0 ? 1980 : 4050)
      const sz = stream() * 4890 - 4100
      if (m.ground(sx, sz) !== 4 || Math.abs(sx) < 255) continue
      const w = 8 + stream() * 6,
        d = 8.8 + stream() * 7
      const lot = parcelAt(sx, sz, w, d)
      if (!lot) continue
      const [x, z, bearing] = lot
      if (
        Math.abs(x) < 250 ||
        m.ground(x, z) !== 4 ||
        areas.has(Math.floor(x / 85) + 256 * Math.floor(z / 85)) ||
        occupied(x, z, w, d, bearing) ||
        !safe(x, z, 208) ||
        !dryFoundation(x, z, w, d, bearing)
      )
        continue
      const y = m.altitude(x, z)
      const cap = Math.abs(x) < 365 ? Math.max(0, -z * 0.037 - y - 6) : 21
      const h = Math.min(
        cap,
        3.35 * (1 + Math.floor(stream() * (monsoon ? 4 : 3))) + 1.15,
      )
      if (h < 4.2) continue
      const lotItem = [
        x,
        z,
        y - 3.5,
        w,
        h + 3.5,
        d,
        colors[count % colors.length],
        bearing,
      ]
      lotItem.terrace = monsoon ? 2 : 0
      occupied(x, z, w, d, bearing, true)
      housing.push(lotItem)
      count++
    }
  }
  towers.push(...housing)

  // In the valley, put individual trees beside garden walls. Keep them off
  // adjoining dwellings and the road surface, and outside the approach.
  if (a.id === 'INN' || a.id === 'ZRH' || a.id === 'PBH') {
    const garden = random(a.len * 7 + 12)
    let count = 0
    for (const [x, z, , w, , d, , turn] of housing) {
      if (Math.abs(x) < 180 || Math.abs(x) > 1250 || z > 400 || z < -3750)
        continue
      const side = garden() < 0.5 ? 1 : -1
      const u = (garden() - 0.5) * w,
        v = (d * 0.5 + 4) * side
      const tx = x + u * Math.cos(turn) - v * Math.sin(turn),
        tz = z + u * Math.sin(turn) + v * Math.cos(turn)
      if (
        occupied(tx, tz, 3, 3, turn) ||
        m.ground(tx, tz) === 7 ||
        !safe(tx, tz, 182)
      )
        continue
      const ty = m.altitude(tx, tz)
      if (Math.abs(tx) < 340 && -tz * 0.037 - ty - 5 < 14) continue
      trees.push([
        tx,
        tz,
        ty - 1.5,
        5 + 3 * garden(),
        7 + 6 * garden(),
        6,
        groveColors[count % 3],
      ])
      occupied(tx, tz, 3, 3, turn, true)
      if (++count === 325) break
    }
  }

  // A few civic buildings mark the old village centres. Use parcels already
  // clear of mapped roads, the riverbank and all airfield movements.
  if (a.id === 'INN' || a.id === 'ZRH') {
    for (const [u, v] of [
      [430, -1540],
      [-810, -2960],
      [1260, 930],
    ]) {
      let lot,
        distance = 430
      for (const site of towers) {
        const [x, z, , w, , d] = site
        if (Math.abs(x) < 360 || Math.min(w, d) < 13 || Math.max(w, d) < 17)
          continue
        const radius = Math.hypot(x - u, z - v)
        if (radius < distance) {
          lot = site
          distance = radius
        }
      }
      if (lot) {
        lot.civic = true
        lot[4] = 29 + Math.abs(Math.sin(lot[0])) * 6
      }
    }
  }
  const buildings = districtBuildings(c, towers)
  // A split site can have narrow wings or podium pieces near a district
  // boundary. The list here is synthetic only. Real terminals, real city
  // geometry, and all of their collision records were registered separately.
  if(reserved45){
    let kept=0
    for(const item of buildings)
      if(!reserved45(item[0],item[1],item[3],item[5],item[7]))buildings[kept++]=item
    buildings.length=kept
  }
  if(gulf && !c.overflight){
    // Give scattered distant roofs a neighbourhood on the far side of
    // the creek. Use the same mapped land, setback and obstruction tests
    // as the near buildings. Never split an existing footprint a second time.
    const rng=random(a.len*79+5147)
    const outer=buildings.filter(([x,z])=>Math.abs(x)>2080 && Math.abs(x)<6600 && z<1200 && z>-6890)
    let budget=780
    const occupiedSites=new Set()
    for(let i=outer.length-1;i>=0 && budget>0;i--){
      const [cx,cz,,,,,,bearing=0]=outer[i]
      const cell=Math.floor(cx/180)*65536+Math.floor(cz/180)
      if(occupiedSites.has(cell))continue
      occupiedSites.add(cell)
      const cs=Math.cos(bearing),sn=Math.sin(bearing)
      const tower=rng()>.78
      const variation=2+Math.floor(rng()*4)
      const frontage=28+rng()*10
      for(let j=0;j<variation && budget>0;j++){
        const u=(j%3-1)*frontage, v=(j<3?1:-1)*(34+5*rng())
        const w=12+rng()*13, d=15+rng()*13
        const x=cx+u*cs-v*sn, z=cz+v*cs+u*sn
        if(m.ground(x,z)!==4||!safe(x,z,630)||
          occupied(x,z,w,d,bearing)||!dryFoundation(x,z,w,d,bearing))continue
        const floors=tower?6+Math.floor(rng()*9):2+Math.floor(5*rng())
        const annex=[x,z,m.altitude(x,z)-3,w,3+floors*3.4,d,colors[j%5],bearing]
        annex.terrace=tower?0:1
        buildings.push(annex)
        occupied(x,z,w,d,bearing,true)
        budget--
      }
    }
  }
  if (!c.overflight && (monsoon || a.id==='DEL')) {
    // Join single houses into short rows along the actual village lanes.
    // Anchor in the existing survey rather than seeding the open countryside.
    // Independent RNG and a fixed budget keep scenery / collision identical.
    const rng=random(a.len*247+191)
    let left=monsoon?480:360
    const anchors=buildings.filter(([x,z])=>Math.abs(x)>165&&Math.abs(x)<1250&&z< -320&&z> -4090)
    const seen=new Set()
    for(let k=anchors.length-1;k>=0&&left>0;k--){
      const [cx,cz,,,,,,angle=0]=anchors[k]
      const cell=Math.floor(cx/59)*65536+Math.floor(cz/59)
      if(seen.has(cell))continue
      seen.add(cell)
      const cs=Math.cos(angle),sn=Math.sin(angle)
      const storeys=1+Math.floor(rng()*(monsoon?4:2))
      for(let j=0;j<7&&left>0;j++){
        const u=j<4?(j%2?1:-1)*(j<2?18:37):((j-5)*25)
        const v=j<4?(rng()-.5)*8:(rng()>.5?-1:1)*(23+19*rng())
        const w=7.9+8.3*rng(),d=9+9.4*rng()
        const parcel=parcelAt(cx+u*cs-v*sn,cz+v*cs+u*sn,w,d)
        if(!parcel)continue
        const [x,z,b]=parcel
        if(Math.abs(x)<185 || m.ground(x,z)!==4 || !safe(x,z,235) ||
           occupied(x,z,w,d,b) || !dryFoundation(x,z,w,d,b))continue
        const y=m.altitude(x,z)
        const cap=Math.abs(x)<370?Math.min(14,-z*.032-y-5):22
        const h=Math.min(cap,3.2*(storeys+Math.floor(rng()*2))+.85)
        if(h<4)continue
        const wing=[x,z,y-3,w,h+3,d,colors[Math.floor(rng()*colors.length)],b]
        wing.terrace=monsoon?2:1
        buildings.push(wing)
        occupied(x,z,w,d,b,true)
        left--
      }
    }
  }
  // Small gardens and windbreaks on the wooded and scrub plots between
  // streets. These surveyed clearings lie below the approach, so check
  // terrain, street setbacks, obstacles and glide clearance at each tree.
  if(!c.overflight && (monsoon || a.id==='DEL')){
    const plots=monsoon ? [
      [-346,-1096,34,20,-.64,23],[-284,-1080,29,12,.41,13],
      [638,-1882,52,28,-.26,43],[594,-1870,28,9,.62,14],
      [-91,-869,51,32,.47,12],[-113,-806,37,19,-.28,11]
    ] : [
      [-148,-2642,52,21,.48,32],[-148,-2790,42,12,1.12,19],
      [-90,-2866,49,21,-.54,25],[-33,-2804,28,14,.6,15],
      [-61,-2662,47,18,1.3,19],[12,-2589,34,24,.6,27]
    ]
    const grow=random(a.len*71+37)
    for(const [cx,cz,u,v,axis,count] of plots){
      let left=count
      for(let i=0;i<count*9&&left;i++){
        const turn=grow()*Math.PI*2,rad=Math.sqrt(grow())
        const dx=Math.cos(turn)*u*rad,dz=Math.sin(turn)*v*rad
        const pt=parcelAt(cx+dx*Math.cos(axis)-dz*Math.sin(axis),
                          cz+dz*Math.cos(axis)+dx*Math.sin(axis),3,3)
        if(!pt)continue
        const [x,z,b]=pt, h=5.1+grow()*6.8, y=m.altitude(x,z)
        if(!safe(x,z,300)||m.ground(x,z)===7||occupied(x,z,4,4,b)||
           !dryFoundation(x,z,4,4,b)||y+h+6> -z*.031)continue
        const w=4+grow()*3
        trees.push([x,z,y-1.1,w,h,w,groveColors[(i+left)%3]])
        occupied(x,z,4,4,b,true)
        left--
      }
    }
  }
  // The links follow open ground in the seeded neighbourhood. Reserve
  // them for later infill without rerolling the original building sites.
  for(const [width,p] of serviceLinks) reserveRoad(width,p)
  populate28(c,buildings,{safe,occupied,dryFoundation,colors})
  parcelAt.bakeDistrict(buildings)
  plantTrees(c, trees, safe, occupied, parcelAt, mappedFields)
  if (shoreMask) keepInland26(trees,shoreMask)
  const contact = contacts.image.getContext('2d')
  contact.save()
  contact.globalCompositeOperation = 'lighter'
  for (const [x, z, , w, , d, , angle = 0] of buildings) {
    if (Math.abs(x) > 2600 || z < -5180 || z > 3110) continue
    contact.save()
    contact.translate(x, z)
    contact.rotate(angle)
    contact.fillStyle = '#002c00'
    contact.fillRect(-w * 0.5 - 3.6, -d * 0.5 - 3.6, w + 7.2, d + 7.2)
    contact.fillStyle = '#008700'
    contact.fillRect(-w * 0.5 - 1.1, -d * 0.5 - 1.1, w + 2.2, d + 2.2)
    contact.restore()
  }
  // Two narrow contact bands attach the hangars to the apron at night
  // and in hazy light. Reuse the mapped green channel, preserving paint.
  if (servicePads.length) {
    contact.beginPath()
    for (const pad of servicePads) {
      contact.moveTo(pad[0], pad[1])
      for (let i = 2; i < pad.length; i += 2) contact.lineTo(pad[i], pad[i + 1])
      contact.closePath()
    }
    contact.strokeStyle = '#002800'
    contact.lineWidth = 7.2
    contact.stroke()
    contact.strokeStyle = '#006b00'
    contact.lineWidth = 2.8
    contact.stroke()
  }
  // Bake the building silhouettes into the ground map to avoid real-time shadow maps.
  if (!night) {
    const g = contact
    g.fillStyle = c.vis === 'Clear' ? '#00bb00' : '#006900'
    const {east,forward}=shadowSlopes37(c)
    // Sweep each footprint away from the light. Project in local building
    // axes so angled streets and the reversed dawn sun keep convex shadows.
    for (const item of [...buildings, ...boxes, ...towerBounds]) {
      const [x, z, y, w, h, d, , turn = 0] = item
      if (h < 5) continue
      const pitch = [1, 11, 12, 18, 19].includes(item.model) ? 0.87 : 1
      const height = Math.max(3, pitch * h - Math.max(0, m.altitude(x, z) - y))
      const cos = Math.cos(turn),
        sin = Math.sin(turn)
      const a = height * (east * cos + forward * sin)
      const b = height * (forward * cos - east * sin)
      const taper = item.crown ? 0.22 : h > 58 ? 0.67 : pitch
      const u = (a < 0 ? -1 : 1) * w * 0.5,
        v = (b < 0 ? -1 : 1) * d * 0.5
      g.beginPath()
      for (const [i, j] of [
        [-u, -v],
        [u, -v],
        [u * taper + a, -v * taper + b],
        [u * taper + a, v * taper + b],
        [-u * taper + a, v * taper + b],
        [-u, v],
      ])
        g.lineTo(x + cos * i - sin * j, z + sin * i + cos * j)
      g.closePath()
      g.fill()
    }

    // Mapped hangars also occlude the apron. Project each perimeter edge,
    // filling all faces together to keep overlapping corners from darkening.
    for (const [area, levels, p, survey] of (mapped38?[...m.osm.buildings,...mapped38.records]:m.osm.buildings)) {
      const h = survey===true ? levels : clamp(levels > 5 ? levels : Math.sqrt(area) * 0.089, 6, 48)
      const a = east * h,
        b = forward * h
      g.beginPath()
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const x = p[i],
          z = p[i + 1],
          u = p[j],
          v = p[j + 1]
        if ((u - x) * b - (v - z) * a < 0) continue
        g.moveTo(x, z)
        g.lineTo(u, v)
        g.lineTo(u + a, v + b)
        g.lineTo(x + a, z + b)
        g.closePath()
      }
      g.fill()
    }
    treeShadows(g, trees, east, forward, c.vis === 'Clear')
  }
  contact.restore()
  contacts.needsUpdate = true
  // Keep each complete tower layer, the apron structures and the actual
  // subdivided blocks. Parent development lots contain empty streets.
  for (const list of [boxes,towerBounds,buildings])
    for (const [x,z,y,w,h,d,,angle] of list)
      if (h>=.4 && (list!==boxes || !c.overflight || h>3))
        structures.add(x,z,w,d,y+h,angle,null,y)
  // Keep vegetation within the pre-existing approach warning footprint.
  for (const [x,z,y,w,h,d,,angle] of trees) {
    const radius=Math.hypot(w,d)/2
    if (h>=4 && Math.abs(x)<=1900+radius && z<=5100+radius)
      structures.add(x,z,w,d,y+h,angle,null,y)
  }
  m.roof = structures.roof
  // loadSite caches maps across flights. Discard the scene-specific grid
  // when the renderer releases this world, unless a new one has replaced it.
  cliff.addEventListener('dispose',()=>{
    if(m.roof===structures.roof)delete m.roof
  })
  towers.length = 0
  towers.push(...buildings)
  if (!c.overflight)
    scene.userData.apron = apron(c, scene, safe, structures, texture)
  parkedStands(c, scene, safe, boxes, contact)
  if (c.route?.sample && c.route.length > 41000) {
    // Extend the outer settlements beyond the detailed airport. Keep all
    // purely visual geometry away from the flight corridor and obstacles.
    const local = random(a.len * 51),
      outbound = a.id === c.route.from.id
    const dry = ['IXL', 'DXB', 'DOH', 'JAI'].includes(a.id)
    const alpine = ['ZRH', 'INN', 'SEA', 'KTM', 'PBH'].includes(a.id)
    const n = outbound && !dry ? 325 : 124
    for (let i = 0; i < n; i++) {
      const u = (local() - 0.5) * 12600,
        v = outbound ? 5480 + local() * 8900 : -5300 - local() * 2050
      const kind = m.ground(u, v)
      if (kind === 7 || Math.abs(u) < 550) continue
      const hamlet = kind === 4 || (!dry && v > 7600 && local() < 0.29)
      if (!hamlet && (dry || (kind !== 0 && kind !== 9 && v < 7600))) continue
      const du = local() * 30 + 21,
        dv = local() * 18 + 19
      const count = 3 + Math.floor(local() * (hamlet ? 9 : 19))
      const turn = local() * Math.PI
      for (let j = 0; j < count; j++) {
        const dx = hamlet ? du * (j % 3) + local() * 9 : local() * 133,
          dz = hamlet ? dv * Math.floor(j / 3) + local() * 7 : local() * 106,
          x = u + dx * Math.cos(turn) - dz * Math.sin(turn),
          z = v + dz * Math.cos(turn) + dx * Math.sin(turn)
        if (Math.abs(x) < 460 || m.ground(x, z) === 7) continue
        const h =
          z < 7680
            ? m.altitude(x, z)
            : routeHeight(c.route, x, z, c.route.sample(x, z).h) -
              a.elev * 0.3048
        if (h < -a.elev * 0.3048 + 2 && z > 7680) continue
        if (hamlet) {
          const height=13+local()*(village?6:alpine?10:22)
          if(reserved45?.(x,z,du*.73,dv*.76,turn))continue
          towers.push([
            x,
            z,
            h - 6,
            du * 0.73,
            height,
            dv * 0.76,
            0x927c69,
            turn,
          ])
        } else {
          const w = 15 + local() * 18
          trees.push([
            x,
            z,
            h - 6,
            w,
            18 + local() * 16,
            w,
            local() < 0.4 ? 0x284931 : 0x496440,
          ])
        }
      }
    }
  }
  for(let i=buildings.length;i<towers.length;i++) {
    const [x,z,y,w,h,d,,angle]=towers[i]
    structures.add(x,z,w,d,y+h,angle,null,y)
  }
  anchorage.finish()
  return ocean
}

// The local and enroute cameras share this same land-cover tile. Extend the
// mapped survey into route heights, so a synthetic ring of tall mountains
// never materialises in front of a departing aircraft.

import {horizon49} from './surface49.js'
function airportPatch(c, scene, surface, texture, skyMap) {
  const { a, geo, route } = c,
    origin = a.id === route.from.id ? 0 : route.length
  if (a.type === 'mountains' && c.vis === 'Clear' && scene.fog)
    scene.fog.density = 0.000095
  const base = a.elev * 0.3048
  geology(c, surface, texture)
  const height = (x, z) => geo.altitude(x, -z)
  height.shade49=horizon49(c)
  const ground = patchGrid(0, 0, 15360, 160, false, height, true)
  const inlet52=new T.Mesh(ground,surface)
  inlet52.renderOrder=8
  scene.add(inlet52)

  // Four border strips. Both edges of each strip refer to the same grid
  // samples at every corner. Gradually tuck the last row under the cruise DEM.
  const tint = new T.Color(),
    steps = 160,
    rings = 28
  const apron = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  })
  // Shade the border in the same coordinates as the enroute grid. Both
  // materials must see the same elevation, field grain and snow line.
  geology(c, apron, texture, true, skyMap)
  const shade = apron.onBeforeCompile
  apron.onBeforeCompile = (shader) => {
    shade(shader)
    shader.vertexShader = shader.vertexShader.replace(
      'arcSurface=vec4(position,normal.y);',
      `arcSurface=vec4(position+vec3(0.,${base.toFixed(2)},-${origin.toFixed(2)}),normal.y);`,
    )
  }
  apron.customProgramCacheKey = () => 'border-' + a.id + '-' + origin

  const points = [],
    colors = [],
    tri = []
  const bound = 7680
  const dry = ['IXL', 'DXB', 'DOH', 'JAI'].includes(a.id)
  const palette = [
    0x375334,
    0x777955,
    0x85895e,
    0x8e875d,
    0x837c77,
    dry ? 0xc59f74 : 0xae9a7b,
    0xd6e3e8,
    0x25768a,
    0x4d725c,
    0x173f34,
    0x758a58,
  ].map((k) => new T.Color(k))
  for (let j = 0; j <= rings; j++) {
    const d = bound + 255 * j + 0.85 * j * j
    for (let i = 0; i < 4 * steps; i++) {
      const u = ((i % steps) * 2) / steps - 1
      const quad = Math.floor(i / steps)
      const x = d * [u, 1, -u, -1][quad],
        z = d * [-1, u, 1, -u][quad],
        s = origin - z
      const q = route.sample(x, s),
        n = q.n,
        rgb = q.colors
      const blend = clamp(j / 6) ** 2 * (3 - 2 * clamp(j / 6))
      const local = height(x, z)
      const cruise = routeHeight(route, x, s, q.h) - base
      // The flight corridor terminates here. Preserve the natural mountains
      // behind the runway instead of projecting its flat slope to infinity.
      const back = origin > 0 && z < -bound && a.type === 'mountains'
      const slope = back ? Math.max(cruise, q.h - base) : cruise
      // Distant relief behind mountain airports. A low-amplitude ridgeline
      // breaks up long interpolated facets beyond the playable corridor.
      const relief = back
        ? clamp((slope - 440) / 1350) *
          (87 * Math.sin(x * 0.0045 + z * 0.0037) +
            40 * Math.sin(z * 0.009 - x * 0.012) +
            26 * Math.sin(x * 0.021 + z * 0.015))
        : 0
      const y =
        local +
        (slope + relief - local) * blend -
        (c.overflight && !back ? clamp((j - 7) / 12) ** 2 * 900 : 0)
      points.push(x, y, z)
      if (q.sea) tint.setHex(0x235b75)
      else if (rgb)
        tint.setRGB(
          (rgb[n] * 0.79) / 255,
          (rgb[n + 1] * 0.86) / 255,
          (rgb[n + 2] * 0.78) / 255,
          T.SRGBColorSpace,
        )
      else tint.setHex(0x68845e)
      const k = geo.ground(x, -z)
      // At the join both meshes now use exactly the same satellite palette.
      const mapped = clamp(1 - j / 6)
      tint.lerp(palette[k] || palette[2], mapped * mapped * (3 - 2 * mapped))
      colors.push(tint.r, tint.g, tint.b)
      if (j) {
        const b = i + j * steps * 4,
          next = j * steps * 4 + ((i + 1) % (4 * steps))
        tri.push(b - steps * 4, next, b, next - steps * 4, next, b - steps * 4)
      }
    }
  }
  const rim = new T.BufferGeometry()
  rim.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  rim.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  rim.setIndex(tri)
  rim.computeVertexNormals()
  scene.add(new T.Mesh(rim, apron))
}
