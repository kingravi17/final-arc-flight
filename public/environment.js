import {width44,runways44} from './runways44.js'
import {tide49} from './currents49.js'
import {water42} from './water42.js'
import {finishPaving42} from './optics16.js'
import { runwayPaint } from './field14.js'
import { airside, rubber } from './airside18.js'
import { skyFor, skyPainter, hasSky, solarVector } from './sky14.js'
import { woodland, oceanMap, seaReflection, groundFinish42 } from './relief.js'
import { skyline } from './skyline.js'
import { atmosphere, valley } from './weather.js'
import { landscape } from './landscape.js'
import { registerGeneric, registerDetails } from './collision41.js'
import * as T from './three.js'
import { random } from './flight.js'

function texture(w, h, fn) {
  const cn = document.createElement('canvas')
  cn.width = w
  cn.height = h
  fn(cn.getContext('2d'), w, h)
  const tex = new T.CanvasTexture(cn)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
// The inland sheets still use the Phong diffuse map.
function waterColour(seed) {
  return texture(512, 512, (g, w, h) => {
    const noise = random(seed + 896)
    const tile = document.createElement('canvas')
    for (const n of [64, 128, 256]) {
      tile.width = n
      tile.height = n * 2
      const ctx = tile.getContext('2d'),
        pix = ctx.createImageData(n, n * 2)
      for (let i = 0; i < pix.data.length; i += 4) {
        const v = (noise() - 0.5) * 80
        pix.data[i] = 36 + v * 0.67
        pix.data[i + 1] = 114 + v
        pix.data[i + 2] = 138 + v
        pix.data[i + 3] = 255
      }
      ctx.putImageData(pix, 0, 0)
      g.globalAlpha = n === 64 ? 1 : 0.45
      g.drawImage(tile, 0, 0, w, h)
    }
    g.globalAlpha = 1
  })
}
// The previous sky is reusable across retry, departure, cruise and arrival.
// Only keep its source pixels. GPU textures are still disposed with each scene.
let previousSky
// Use a single batch for road traffic, apron markers, the active runway
// and the touchdown box. Size and output are distinct for each function.
// Precision rows carry near and distant diameters and distant radiant
// intensity. The vertex shader interpolates continuously in view space.
export function lampData(lamps, night, clearDay = false) {
  const filterRows = night || clearDay
  const sites = new Float32Array(lamps.length * 3)
  const colours = new Float32Array(sites.length)
  const sizes = filterRows ? new Float32Array(sites.length) : null
  // Signed metres per lamp. Negative for transverse bars, positive for
  // lines running down the runway. Unrelated city lights stay at zero.
  const rows = filterRows ? new Float32Array(lamps.length * 2) : null
  const colour = new T.Color()
  for(let k=0;k<lamps.length;k++){
    const [x,z,y,hex] = lamps[k], n=k*3
    sites[n]=x
    sites[n+1]=y
    sites[n+2]=-z
    colour.setHex(hex)
    if(filterRows){
      const seed=Math.abs((x*.3167+z*.7133)%1)
      let near=3.8, far=1.95, power=.29+.29*seed, pitch=0, gain=0
      if(hex===0x33ff9b || hex===0xff2525){
        near=5.4;far=3.15;power=.96 // threshold and far end
        pitch=-2.4;gain=2.4
      } else if(hex===0xfff3d7 || hex===0xffa953){
        near=5.25;far=2.52;power=.88 // spaced edge lamps
        pitch=46;gain=2.15
      } else if(hex===0xfff0cc || hex===0xff3d20){
        near=5.15;far=2.56;power=.74 // approach bars
        // Groups of three every 30 m, plus a 2 m pitch on the crossbars.
        pitch=hex===0xfff0cc && z>=-300 && z%150===0 ? -2 : 10
        gain=1.65
      } else if(hex===0xfff5df || (hex===0xff3223 && y===.36)){
        near=4.6;far=1.66;power=.46 // dense centre line
        pitch=15;gain=.81
      } else if(hex===0xff17bc || hex===0x20ffe6 || hex===0xffb535){
        near=4.8;far=2.43;power=.84 // gameplay markers
        pitch=hex===0xff17bc ? -4 : 15
        gain=hex===0xff17bc ? .94 : 1.22
      } else if(hex===0x2586ff || hex===0x2683fe || hex===0x2584ff){
        near=4.05;far=2.07;power=.43 // blue perimeter
        colour.multiplyScalar(.74)
      } else if(hex===0xffedbc || hex===0xff4729){
        near=3.22;far=1.65;power=.24 // moving vehicles
      } else if(hex===0xffc77d || hex===0xffac5b || hex===0xffc674 || hex===0xffb752){
        // Roads carry mixed sodium and LED fixtures. Keep adjacent fittings
        // matched within a neighbourhood and vary lamp output individually.
        const sector=Math.floor(x/350)*19+Math.floor(z/475)*11
        if(Math.abs(sector%7)<2) colour.setHex(0xb7d4f4)
        else if(seed<.31) colour.setHex(0xff9852)
        colour.multiplyScalar(.52+.46*seed)
        near=3.6+seed*.65;far=1.91+.73*seed;power=.22+.22*seed
      } else if(colour.r>.75 && colour.g<.14){
        near=4;far=2.3;power=.64 // obstruction lights
      }
      if(!night) {
        // In sunlight the eye needs a dark strip between the edge lamps.
        // The recessed centreline has three times as many lamps per metre.
        // Use the same footprint calculation at both times of day while
        // preserving the original colours and sizes of non-runway lights.
        colour.setHex(hex)
        near=2.15
        far=2.15
        power=pitch===15 && y===.36 ? .18 :
          pitch===46 ? .96 : pitch===-2.4 ? 1 : pitch===10 ? .63 : 1
      }
      sizes[n]=near
      sizes[n+1]=far
      sizes[n+2]=power
      rows[2*k]=pitch
      rows[2*k+1]=gain
    }
    colour.toArray(colours,n)
  }
  return {sites,colours,sizes,rows}
}

export function buildWorld(c, scene) {
  const { a } = c,
    night = c.time === 'Night',
    dusk = c.time === 'Dusk' || c.time === 'Dawn',
    rain = ['Rain', 'Storm'].includes(c.vis),
    rnd = random(a.len + c.seed),
    len = a.len
  const sea = ['coast', 'island'].includes(a.type),
    mount = a.type === 'mountains',
    desert = a.type === 'desert'
  const hazy = c.vis !== 'Clear',
    horizon = rain
      ? night
        ? '#192336'
        : '#8194a1'
      : night
        ? '#263c5c'
        : dusk
          ? '#ffbc86'
          : '#d0e2e3'
  const clearDay = c.time === 'Day' && !hazy && !c.wet
  scene.background = new T.Color(horizon)
  scene.fog = new T.FogExp2(
    horizon,
    c.vis === 'Fog'
      ? 0.00056
      : c.vis === 'Storm'
        ? 0.00043
        : hazy
          ? 0.000257
          : c.city45
            ? 0.000193
          : sea
            ? 0.000096
            : 0.000108,
  )
  const sun = new T.DirectionalLight(
    dusk ? 0xffbf87 : night ? 0xb5d8ff : 0xffedd9,
    night ? 0.63 : dusk ? 1.82 : 2.06,
  )
  if (rain) sun.intensity *= 0.47
  sun.position.fromArray(solarVector(c)).multiplyScalar(800)
  scene.add(
    sun,
    new T.HemisphereLight(
      night ? 0x819bd4 : 0xe6f3ff,
      night ? 0x3c536e : 0x938478,
      night ? 1.18 : 1.76,
    ),
  )
  const skyKey = [c.time, c.vis, c.seed, a.id, a.hdg, c.date, c.wet].join(':')
  const paint = skyPainter(c, horizon)
  const width = typeof innerWidth === 'number' && innerWidth < 760 ? 3072 : 4096
  const skyMap =
    previousSky?.key === skyKey
      ? new T.CanvasTexture(previousSky.image)
      : texture(width, width / 4, paint)
  if (!hasSky(c)) {
    // A slow first decode should never block flying or leave a blank sky.
    skyFor(c).then((ok) => {
      if (!ok || previousSky?.image !== skyMap.image) return
      const cn = skyMap.image
      paint(cn.getContext('2d'), cn.width, cn.height)
      skyMap.needsUpdate = true
    })
  }
  skyMap.colorSpace = T.SRGBColorSpace
  skyMap.anisotropy = 1
  scene.userData.waterSky49 = skyMap
  tide49(skyMap, c)
  previousSky = { key: skyKey, image: skyMap.image }
  const sky = new T.Mesh(
    // The opaque sky renders after terrain. Its depth must be farther
    // than any visible ridge or it overwrites the mountain silhouette.
    new T.SphereGeometry(c.sector === 1 ? 143000 : c.geo?.peaks54 ? 52800 : 12500, 48, 30),
    new T.MeshBasicMaterial({
      map: skyMap,
      side: T.BackSide,
      fog: false,
      depthWrite: false,
    }),
  )
  sky.renderOrder = 40 // shade sky only where opaque objects left the depth clear
  scene.add(sky)
  const clouds = atmosphere(c, scene, texture)
  const glow = texture(64, 64, (g) => {
    const halo = g.createRadialGradient(32, 32, 1, 32, 32, 32)
    for (const [p, v] of [
      [0, '#fff'],
      [0.25, '#ffffffe0'],
      [0.53, '#ffffff42'],
      [1, '#ffffff00'],
    ])
      halo.addColorStop(p, v)
    g.fillStyle = halo
    g.fillRect(0, 0, 64, 64)
  })
  if (c.hudson) {
    if(!c.riverScene)throw Error('River scene unavailable')
    scene.userData.hudsonSky42=skyMap
    return {sky,clouds,glow,papi:[],sock:new T.Group(),silhouette:glow,
      river42:c.riverScene(scene,c)}
  }
  if (c.sector === 1) return {...valley(c, scene, texture, sky, clouds),glow}
  function flat(x, z, width, length, y, mat) {
    const mesh = new T.Mesh(new T.PlaneGeometry(width, length), mat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, y, -z)
    scene.add(mesh)
    return mesh
  }
  const mat = (color, map = null) => new T.MeshLambertMaterial({ color, map })
  function tile(tex, x, y) {
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.repeat.set(x, y)
    return tex
  }
  const ground =
    !c.geo &&
    texture(1024, 1024, (g, w, h) => {
      g.fillStyle = desert ? '#bc996c' : '#6d794f'
      g.fillRect(0, 0, w, h)
      for (let i = 0; i < 340; i++) {
        g.fillStyle = rnd() > 0.5 ? '#342f2130' : '#dacf8c3d'
        g.fillRect(rnd() * w, rnd() * h, 20 + rnd() * 94, 30 + rnd() * 88)
      }
      for (let i = 0; i < 80000; i++) {
        g.fillStyle = rnd() < 0.5 ? '#312a1926' : '#e8d59a30'
        g.fillRect(rnd() * w, rnd() * h, 2, 3)
      }
    })
  // Keep the scenery seed independent of the water texture.
  for (let i = 0; i < 56000; i++) rnd()
  const water = sea ? oceanMap(skyMap) : waterColour(c.seed)
  const landMat =
    !c.geo && mat(0xffffff, tile(ground, sea ? 2 : 18, sea ? 5 : 18))
  let ocean
  if (!c.geo) {
    groundFinish42(c, landMat)
    if (sea) {
      tile(water, 45, 68)
      ocean = flat(
        0,
        0,
        24000,
        24000,
        -3,
        new T.MeshPhongMaterial({
          map: water,
          bumpMap: water,
          bumpScale: 3.2,
          shininess: 54,
          specular: 0x779bad,
        }),
      )
      ocean.userData.coast49 = true
      ocean.material.onBeforeCompile = shader => seaReflection(shader, skyMap, true, night)
      const width = a.type === 'island' ? 810 : 3500
      flat(0, len / 2, width + 50, len + 215, -1, mat(0xe5c491))
      flat(0, len / 2, width, len + 135, 0, landMat)
    } else flat(0, 0, 18000, 18000, 0, landMat)
    // Jagged, layered ridges and the walls of mountain approaches
    const pos = [],
      cols = []
    for (let ring = 0; ring < 3; ring++) {
      let prev
      for (let i = 0; i <= 200; i++) {
        const angle = (i * Math.PI) / 100,
          r = 7450 + ring * 1230 + rnd() * 420
        const x = Math.cos(angle) * r,
          z = Math.sin(angle) * r
        const high =
          (mount ? 1500 : desert ? 320 : sea ? 490 : 360) *
          (0.28 +
            rnd() * 0.35 +
            0.23 * Math.sin(angle * 8 + ring) +
            ring * 0.18)
        const now = [
          [x, high, z],
          [x * 0.73, -10, z * 0.73],
        ]
        if (prev) {
          pos.push(
            ...prev[0],
            ...prev[1],
            ...now[0],
            ...prev[1],
            ...now[1],
            ...now[0],
          )
        }
        prev = now
      }
    }
    if (mount)
      for (const sign of [-1, 1]) {
        let p0, p1
        for (let z = -6500; z <= 7000; z += 210) {
          const a0 = [sign * (340 + rnd() * 90), -3, z],
            a1 = [sign * (1120 + rnd() * 410), 380 + 410 * rnd(), z]
          if (p0) pos.push(...a0, ...a1, ...p1, ...a0, ...p1, ...p0)
          p0 = a0
          p1 = a1
        }
      }
    if (sea) {
      for (const side of [-1, 1]) {
        const shift = a.type === 'island' ? 770 : 1930
        for (let k = 0; k < 5; k++) {
          const x = side * (shift + 230 + rnd() * 360),
            z = -len * rnd(),
            r = 180 + rnd() * 270,
            top = [x, rnd() * 290 + 80, z]
          for (let j = 0; j < 18; j++) {
            const rim = (l) => [
              x + r * Math.sin((l * Math.PI) / 9),
              -3.5,
              z + r * 1.65 * Math.cos((l * Math.PI) / 9),
            ]
            pos.push(...rim(j), ...rim(j + 1), ...top)
          }
        }
      }
    }
    const hills = new T.BufferGeometry()
    hills.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    hills.computeVertexNormals()
    scene.add(
      new T.Mesh(
        hills,
        groundFinish42(c, new T.MeshLambertMaterial({
          color: desert ? 0xb08768 : 0x435e60,
          side: T.DoubleSide,
        })),
      ),
    )
  }
  const boxes = [],
    trees = [],
    towers = [],
    lamps = []
  function batch(data, geom, material) {
    if (!data.length) return
    const m = new T.InstancedMesh(geom, material, data.length),
      o = new T.Object3D()
    data.forEach(([x, z, y, w, h, d, col, angle = 0], i) => {
      o.position.set(x, y + h / 2, -z)
      o.scale.set(w, h, d)
      o.rotation.y = angle
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, new T.Color(col))
    })
    scene.add(m)
  }
  // Preserve the site seed after replacing the legacy window texture.
  for (let i = 0; i < 160; i++) rnd()
  if (c.geo)
    ocean = landscape(
      c,
      scene,
      texture,
      boxes,
      towers,
      trees,
      lamps,
      water,
      skyMap,
    )
  else {
    const span = sea ? (a.type === 'island' ? 355 : 1450) : mount ? 324 : 2250
    for (let j = 0; j < 72; j++) {
      const z = -5500 + j * 153
      if (sea && (z < 30 || z > len)) continue
      if (z < 0 || z > len + 110)
        boxes.push([0, z, 0.035, 2 * span, 0.023, 13, 0x454942])
      for (const side of [-1, 1]) {
        const base = side * (205 + 85 * Math.sin(j * 0.15))
        for (let k = 0; k < 18; k++) {
          const x = side * (165 + rnd() * (span - 165)),
            q = z + rnd() * 139
          if (k < 12)
            trees.push([
              x,
              q,
              0,
              10 + rnd() * 10,
              7 + rnd() * 12,
              10,
              rnd() > 0.5 ? 0x2d5134 : 0x486135,
            ])
          if (
            (desert && k > 3) ||
            (mount && k > 2) ||
            (Math.abs(x) < 310 && q > 0 && q < len)
          )
            continue
          const tall =
            Math.abs(x) > 680 ? rnd() ** 3 * (a.type === 'city' ? 145 : 58) : 0
          const w = 12 + rnd() * 39,
            d = 16 + rnd() * 33,
            h = 6 + rnd() * 13 + tall
          const palette = [0xb8a992, 0x949ea3, 0xf6e8d0, 0x8e8981, 0xb9bbc1]
          const item = [x, q, 0, w, h, d, palette[Math.floor(rnd() * 5)]]
          towers.push(item)
          boxes.push([x + 9, q + 2, 0.09, w + h * 0.5, 0.05, d, 0x3e422f])
          if (night) lamps.push([x, q, h + 0.4, 0xffb752])
        }
        if (!sea && j % 3 === 0)
          boxes.push([side * 315, z, 0.06, 13, 0.06, 465, 0x404744])
        if (!sea && z < -900)
          for (let k = 0; k < 5; k++) {
            const x = side * (8 + rnd() * 120)
            boxes.push([x, z + rnd() * 120, 0, 16, 4 + rnd() * 7, 22, 0xb4ac98])
          }
      }
    }
    if (!sea) {
      for (let i = 0; i < 1300; i++) {
        const z = -900 - rnd() * 4500,
          x = (rnd() - 0.5) * 570
        if (i % 2)
          trees.push([
            x,
            z,
            0,
            13,
            10 + rnd() * 9,
            14,
            i % 3 ? 0x314c2d : 0x597242,
          ])
        else if (a.type === 'city')
          towers.push([x, z, 0, 17 + rnd() * 13, 7 + rnd() * 21, 20, 0xcac5bb])
      }
    }
    if (sea) {
      for (let j = 0; j < 13; j++) {
        const x = (j % 2 ? -1 : 1) * (180 + rnd() * 900),
          z = -520 - rnd() * 4050
        boxes.push(
          [x, z, -3, 16, 5, 84, 0x263843],
          [x, z - 28, 2, 14, 9, 18, 0xe5ebef],
        )
        for (let k = 0; k < 4; k++)
          boxes.push([
            x,
            z + 11 * k - 9,
            2,
            14,
            5,
            10,
            k % 2 ? 0x915548 : 0xb7b9b1,
          ])
        lamps.push([x, z - 28, 12, 0xffeecc])
      }
    }
    // Terminal, glazed control tower, apron, taxi lines and hold bars
    const pavement = mat(0x53565a)
    flat(119, len / 2, 29, len, 0.12, pavement)
    flat(212, len * 0.52, 155, Math.min(1100, len * 0.5), 0.14, mat(0x818586))
    flat(119, len / 2, 0.6, len, 0.18, mat(0xffc42b))
    for (let z = 110; z < len; z += 411) {
      flat(77, z, 103, 24, 0.15, pavement)
      flat(77, z, 100, 0.63, 0.21, mat(0xe6c449))
      for (let t = 0; t < 5; t++)
        lamps.push([44 + t * 15, z + 12, 0.55, 0x2584ff])
    }
    for (let j = -4; j <= 4; j++) {
      const z = len * 0.52 + j * 76
      towers.push([269, z, 0, 56, 17, 75, 0xd9ebff])
      boxes.push(
        [269, z, 17, 64, 2, 76, 0xd1d5d6],
        [223, z, 4, 44, 4.3, 5, 0xdbdee5],
      )
      boxes.push([201, z, 0, 5, 8.5, 7, 0xa1adb9])
      lamps.push([205, z, 10, 0xffd490])
    }
    boxes.push(
      [207, 530, 0, 10, 43, 11, 0xaebac3],
      [207, 530, 43, 21, 3, 21, 0x576373],
      [207, 530, 52, 22, 1.8, 22, 0xdadada],
      [207, 530, 53, 0.65, 12, 0.65, 0x54545c],
    )
    towers.push([207, 530, 46, 19, 6, 19, 0x9bbed5])
    lamps.push([207, 530, 65, 0xff2200])
    registerGeneric(a,towers,boxes)
  }
  batch(boxes, new T.BoxGeometry(), mat(0xffffff))
  // Retain only the planting pivots for the opaque 3-D cores. Fine branch
  // silhouettes still use the original canopy maps in the distance.
  woodland(c, trees, (list,geom,material)=>{
    batch(list,geom,material)
    if(c.geo?.twin44&&!c.overflight&&!c.camera44&&c.sector!==1){
      const groups=scene.userData.crowns46??=[]
      groups.push(list)
    }
  })
  skyline(c, towers, batch, skyMap)
  const asphalt = texture(512, 1024, (g, w, h) => {
    g.fillStyle = c.wet ? '#343b43' : '#545555'
    g.fillRect(0, 0, w, h)
    // A continuous aggregate bed under the repair seams. Build a single
    // block of pixels instead of issuing a fillRect for every speck of grit.
    const stone = random(1205 + a.len)
    const bed = g.getImageData(0, 0, w, h)
    const data = bed.data
    for (let i = 0; i < data.length; i += 4) {
      const d = (stone() - 0.5) * 26 + (stone() - 0.5) * 10
      data[i] += d
      data[i + 1] += d
      data[i + 2] += d
    }
    g.putImageData(bed, 0, 0)
    for (let i = 0; i < w; i += 64) {
      g.fillStyle = stone() < 0.5 ? '#16222d0d' : '#ffe7c009'
      g.fillRect(i, 0, 64, h)
      for (let y = 0; y < h; y += 128) {
        g.fillStyle = stone() < 0.52 ? '#1716120d' : '#e6d8c105'
        g.fillRect(i, y, 64, 128)
      }
    }
    for (let i = 0; i < 18; i++) {
      let x = stone() * w,
        y = stone() * h
      g.beginPath()
      g.moveTo(x, y)
      for (let j = 0; j < 14; j++)
        g.lineTo((x += stone() * 3.2), (y += stone() * 6 - 2))
      g.lineWidth = 0.6 + stone()
      g.strokeStyle = '#14181c6e'
      g.stroke()
    }
    for (let i = 0; i < w; i += 64) {
      g.fillStyle = '#15171b55'
      g.fillRect(i, 0, 1, h)
    }
    for (let i = 0; i < h; i += 128) {
      g.fillStyle = '#191b1e55'
      g.fillRect(0, i, w, 1)
    }
    for (let i = 0; i < 300; i++) {
      g.fillStyle = '#090b101c'
      g.fillRect(
        256 + (rnd() > 0.5 ? 1 : -1) * (12 + rnd() * 49),
        rnd() * h,
        rnd() * 4,
        100 + rnd() * 370,
      )
    }
  })
  // The shoulder sits below both the taxiway and the usable runway.
  // Keep the pavement continuous through the two curved exits.
  const shoulders = mat(c.wet ? 0xb8c8d8 : 0xe5e0d8, asphalt)
  shoulders.emissive.setHex(c.wet ? 0x1d2126 : 0x121414)
  shoulders.emissiveIntensity = night ? 0.14 : 1
  const runwayWidth=width44(a),edge=runwayWidth*.5-1
  flat(0, len / 2, runwayWidth+14, len, 0.102, finishPaving42(shoulders,false,c))
  const surface = flat(
    0,
    len / 2,
    runwayWidth,
    len,
    0.25,
    new T.MeshStandardMaterial({
      map: tile(asphalt, 1, len / 118),
      metalness: 0,
      envMapIntensity: c.wet ? 0.67 : 0.13,
      roughness: c.wet ? 0.47 : 0.9,
    }),
  )
  // Vary recent resurfacing across slabs, independent of the repeating
  // fine course. The second grain sample fades into the base mip at distance.
  if (clearDay) surface.material.defines.ARC_CLEAR_PAINT = 1
  surface.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      vec2 slab=floor(vMapUv*vec2(8.,8.));
      float slabTone=fract(sin(dot(slab,vec2(7.34,17.89)))*1671.31);
      float course=texture2D(map,vMapUv*vec2(3.91,4.07)).g;
      diffuseColor.rgb*=.87+.2*slabTone+.55*course;
    `,
    )
    // Long final can shrink the entire runway to six pixels across.
    // Integrate the physical aiming paint and threshold bar over each
    // pixel instead of making the markings pop in and out with the bank.
    // Geometry takes over again on short final, including cast shadows.
    if (clearDay) shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec2 metres22=vec2((vMapUv.x-.5)*${runwayWidth.toFixed(1)},vMapUv.y*118.);
      vec2 pixel22=max(fwidth(metres22),vec2(.01));
      float far22=smoothstep(470.,1960.,vViewPosition.z);
      float edge22=abs(metres22.x);
      vec2 gap22=abs(vec2(edge22-12.,metres22.y-317.));
      vec2 half22=vec2(3.6,23.);
      vec2 paint22=clamp((half22+.5*pixel22-gap22)/pixel22,vec2(0.),min(vec2(1.),2.*half22/pixel22));
      float threshold22=clamp((15.5+.5*pixel22.y-abs(metres22.y-21.))/pixel22.y,0.,min(1.,31./pixel22.y));
      float ends22=smoothstep(1.,4.,edge22)*(1.-smoothstep(20.,23.,edge22));
      float margin22=clamp((.32+.50*pixel22.x-abs(edge22-${edge.toFixed(1)}))/pixel22.x,0.,min(1.,1.16/pixel22.x));
      float marks22=max(margin22,max(paint22.x*paint22.y,threshold22*ends22*.66));
      outgoingLight=mix(outgoingLight,outgoingLight*.54+vec3(.94,.93,.88)*marks22,far22);
      #include <opaque_fragment>
      `,
    ).replace(
      '#include <fog_fragment>',
      `
      // Preserve contrast of the asphalt under the separate atmosphere
      // pass. Haze, rain and reduced visibility keep their full density.
      vec3 asphalt22=gl_FragColor.rgb;
      #include <fog_fragment>
      gl_FragColor.rgb=mix(gl_FragColor.rgb,asphalt22,.71*far22);
      `,
    )
  }
  groundFinish42(c, surface.material, true)
  // Rubber accumulation near the touchdown zone. The wet surface shader
  // computes moving reflections from the real lamp rows in field14.
  const wear = texture(512, 1024, (g, w, h) =>
    rubber(g, w, h, random(a.len + 544)),
  )
  flat(
    0,
    512,
    22,
    1024,
    0.27,
    new T.MeshBasicMaterial({
      map: wear,
      transparent: true,
      depthWrite: false,
    }),
  )
  const marks = []
  const stroke = (x, z, w, l, color = 0xfaf7e9) =>
    marks.push([x, z, 0.29, w, 0.018, l, color])
  for (const s of [-1, 1]) {
    stroke(edge * s, len / 2, 0.54, len)
    const pairs=runwayWidth>=58 ? 8 : runwayWidth>=44 ? 6 : 4
    const step=(edge-1.6)/pairs
    for(let j=0;j<pairs;j++){
      const x=s*(1.15+step*(j+.5))
      stroke(x,21,step*.59,31)
      stroke(x,len-21,step*.59,31)
    }
    for (let j = 1; j < 7; j++)
      if (j !== 2)
        for (let k = 0; k < Math.ceil((7 - j) / 2); k++)
          stroke(s * (10 + k * 2.5)*Math.min(1,runwayWidth/42), 150 * j, 1.45, 24)
    stroke(Math.min(12,runwayWidth*.26)*s,317,Math.min(7.2,runwayWidth*.16),46)
  }
  for (let j = 115; j < len-110; j += 56) stroke(0, j, 0.78, 32)
  const { mounts, sockSite } = airside(c, scene, texture, lamps, marks)
  // Index the utility buildings and masts, never the pavement or edge lights.
  registerDetails(c,mounts,1,50)
  batch(mounts, new T.BoxGeometry(), mat(0xffffff))
  for (let x = -edge; x <= edge; x += 2.4) {
    lamps.push([x, 2, 0.55, 0x33ff9b], [x, len, 0.6, 0xff2525])
  }
  batch(
    marks,
    new T.BoxGeometry(),
    finishPaving42(new T.MeshBasicMaterial({ color: night ? 0xb3c1d7 : 0xffffff }),true,c),
  )
  const digits = texture(512, 512, (g) => runwayPaint(g, a.rwy, rnd))
  flat(
    0,
    70,
    20,
    55,
    0.34,
    finishPaving42(new T.MeshBasicMaterial({ map: digits, transparent: true }),true,c),
  )
  if(runways44[a.id]){
    const reciprocal=texture(512,512,g=>runwayPaint(g,runways44[a.id].far,rnd))
    const mesh=flat(0,len-70,20,55,.34,finishPaving42(new T.MeshBasicMaterial({map:reciprocal,transparent:true}),true,c))
    mesh.rotateZ(Math.PI)
  }
  if (c.zone) {
    const { aim, radius, width } = c.zone
    const rim = new T.MeshBasicMaterial({color:0x29f6ec, fog:false})
    const stripe = new T.MeshBasicMaterial({color:0xffb535, fog:false})
    const wash = new T.MeshBasicMaterial({color:0x12b9c8, transparent:true, opacity:0.19, depthWrite:false})
    flat(0, aim, width*2, radius*2, 0.37, wash)
    for (const sign of [-1,1]) {
      flat(sign * width, aim, 0.55, radius * 2, 0.39, rim)
      flat(0, aim + sign * radius, width * 2 + 1, 1.65, 0.39, rim)
      for (let j=-3;j<=3;j++)
        lamps.push([sign * width, aim + radius*j/3, 0.6, j ? 0x20ffe6 : 0xffb535])
      flat(sign * 17, aim, 8, 3, 0.4, stripe)
    }
    flat(0,aim,width*2,2.75,0.41,stripe)
  }
  if (!c.takeoff)
    flat(0, c.target, runwayWidth+8, 4, 0.36, new T.MeshBasicMaterial({ color: 0xff1aa2 }))
  if (!c.takeoff)
    for (let x = -edge-4; x <= edge+4; x += 4) lamps.push([x, c.target, 0.65, 0xff17bc])
  if (c.abort)
    flat(0, 1050, 52, 3, 0.36, new T.MeshBasicMaterial({ color: 0xff673b }))
  const points = new T.BufferGeometry()
  const {sites, colours, sizes, rows} = lampData(lamps, night, clearDay)
  points.setAttribute('position',new T.BufferAttribute(sites,3))
  points.setAttribute('color',new T.BufferAttribute(colours,3))
  if (night || clearDay) {
    points.setAttribute('beam',new T.BufferAttribute(sizes,3))
    points.setAttribute('lampRow',new T.BufferAttribute(rows,2))
  }
  // Subpixel threshold and approach lamps otherwise disappear into
  // coastal haze on low-height landscape screens. Use only real lamp sites.
  const bulb = new T.PointsMaterial({
    map: glow,
    size: night ? 4.9 : dusk ? 3.15 : 2.15,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    sizeAttenuation: false,
    fog: c.vis === 'Fog',
  })
  if(night || clearDay) bulb.defines = { ARC_ROW_BEAMS: 1 }
  const approachGlow = { value: 0 }
  bulb.onBeforeCompile = (shader) => {
    shader.uniforms.lampBoost = approachGlow
    shader.vertexShader =
      `uniform float lampBoost;
      #ifdef ARC_ROW_BEAMS
      attribute vec3 beam;
      attribute vec2 lampRow;
      varying float arcFlux;
      varying vec2 arcKernel;
      #endif
      ` +
      shader.vertexShader
        .replace(
          '#include <project_vertex>',
          `
      #include <project_vertex>
      float atThreshold=1.-step(3.,abs(position.z+2.));
      float onPath=step(-5.,position.z)*step(abs(position.x),27.)*step(position.y,2.);
      float boost=lampBoost*onPath*(.12+.88*atThreshold);
    `,
        )
        .replace('gl_PointSize = size;', `
      #ifdef ARC_ROW_BEAMS
        float depth=max(0.,-mvPosition.z);
        float attenuation=1.-1./(1.+depth*.00073);
        float fading=smoothstep(0.,.87,attenuation);
        gl_PointSize=mix(beam.x,beam.y,fading)*(1.+boost*.52);
        arcFlux=mix(1.,beam.z,fading)*(1.-.44*smoothstep(5400.,12000.,depth));
        arcKernel=vec2(0.);
        if(lampRow.x!=0.){
          // Differentiate the perspective projection along each row.
          // 'scale' in the Three.js points shader is half the render height.
          // Looking down a row compresses dozens of lights into one pixel.
          float dz=max(1.,depth);
          vec2 radial=mvPosition.xy/dz;
          vec3 transverse=modelViewMatrix[0].xyz;
          vec3 along=modelViewMatrix[2].xyz;
          float px=scale*projectionMatrix[1][1]/dz;
          float lateral=length(transverse.xy+transverse.z*radial)*px;
          float axial=length(along.xy+along.z*radial)*px;
          float spacing=abs(lampRow.x)*(lampRow.x<0.?lateral:axial);
          // As the runway narrows, conserve the integrated brightness of
          // a row. Use a sharp subpixel response to keep dark pavement
          // visible between the brighter edges and the centre lights.
          float narrow=1.-smoothstep(9.,27.,50.72*lateral);
          float compressed=clamp(spacing*lampRow.y,.044,1.);
          arcFlux*=mix(1.,compressed,narrow);
          gl_PointSize=mix(gl_PointSize,3.,narrow);
          arcKernel=vec2(narrow,gl_PointSize);
        }
      #else
        gl_PointSize=size*(1.+boost);
      #endif
      `)
    if(night || clearDay) shader.fragmentShader = 'varying float arcFlux; varying vec2 arcKernel;\n' +
      shader.fragmentShader.replace('#include <map_particle_fragment>', `
        #include <map_particle_fragment>
        if(arcKernel.x>0.){
          vec2 delta=(gl_PointCoord-.5)*arcKernel.y;
          float kernel=exp2(-5.25*dot(delta,delta));
          diffuseColor.a=mix(diffuseColor.a,opacity*kernel,arcKernel.x);
        }
        diffuseColor.a*=arcFlux;
      `)
  }
  scene.add(new T.Points(points, bulb))
  const papi = []
  for (let j = 0; j < 4; j++) {
    const p = new T.Sprite(
      new T.SpriteMaterial({ map: glow, fog: false, depthWrite: false }),
    )
    p.position.set(-62 + j * 7, 1.4, -300)
    scene.add(p)
    papi.push(p)
  }
  const silhouette = texture(384, 384, (g, w, h) => {
    g.translate(w / 2, h / 2)
    g.scale(8.6, 8.6)
    g.fillStyle = '#080e1d'
    g.shadowColor = '#070e18'
    g.shadowBlur = 6
    g.beginPath()
    g.moveTo(0, -20)
    g.bezierCurveTo(3, -20, 2, 3, 2, 8)
    g.lineTo(0, 18)
    g.lineTo(-2, 8)
    g.bezierCurveTo(-2, 3, -3, -20, 0, -20)
    g.fill()
    for (let i = 0; i < 2; i++) {
      g.beginPath()
      g.moveTo(0, -5)
      g.lineTo(18, 4)
      g.lineTo(18, 6)
      g.lineTo(0, 2)
      g.fill()
      g.fillRect(4.5, -5, 2.6, 5)
      g.beginPath()
      g.moveTo(0, 11)
      g.lineTo(7, 16)
      g.lineTo(7, 17.5)
      g.lineTo(0, 15)
      g.fill()
      g.scale(-1, 1)
    }
  })
  const sock = new T.Group()
  if (sockSite) {
    const stripes = texture(32, 160, (g) => {
      for (let j = 0; j < 5; j++) {
        g.fillStyle = j % 2 ? '#fff6e0' : '#ff4811'
        g.fillRect(0, j * 32, 32, 32)
      }
    })
    const cone = new T.Mesh(
      new T.CylinderGeometry(0.36, 0.9, 5.8, 18, 1, true),
      new T.MeshLambertMaterial({ map: stripes, side: T.DoubleSide }),
    )
    cone.position.y = 2.9
    sock.add(cone)
    sock.position.set(sockSite[0], 9, -sockSite[1])
    scene.add(sock)
  }
  return {
    sky,
    clouds,
    papi,
    glow,
    ocean,
    sock,
    silhouette,
    surface,
    approachGlow,
    water42:water42(scene,c,ocean),
  }
}
