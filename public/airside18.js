import * as T from './three.js'
import {width44} from './runways44.js'
import { airfieldLights } from './field14.js'

// Keep only nearby segments. Taxiway coordinates and longitudinal stations
// use +z down the runway. Conversion to scene coordinates happens on upload.
function layout(c, side) {
  const { geo, a } = c
  const lanes = [],
    exits = []
  function segment(x, z, u, v, width, taxi = false) {
    if (Math.min(x, u) > 215 || Math.max(x, u) < -215) return
    const dx = u - x,
      dz = v - z
    const square = dx * dx + dz * dz
    if (!square) return
    lanes.push({ x, z, dx, dz, square, width })
    if (taxi && dx)
      for (const s of [-1, 1]) {
        const t = (s * 37 - x) / dx
        if (t >= 0 && t < 1) exits.push([s, z + t * dz])
      }
  }
  if (geo) {
    for (const p of geo.osm.taxi)
      for (let i = 2; i < p.length; i += 2)
        segment(p[i - 2], p[i - 1], p[i], p[i + 1], 15, true)
    for (const [, x, z, u, v, w] of geo.others) segment(x, z, u, v, w / 2 + 9)
  } else {
    for (let z = 110; z < a.len; z += 411) segment(25, z, 119, z, 12, true)
    segment(119, 0, 119, a.len, 15)
  }
  // The apron traffic loop uses the same 29 m turns as traffic.track().
  if (side) {
    segment(side * 58, 108, side * 58, 1094, 8)
    for (const turn of [-1, 1]) {
      const z = turn < 0 ? 108 : 1094
      for (let j = 0; j < 8; j++) {
        const point = (t) => [
          side * 29 * (1 - Math.cos((t * Math.PI) / 8)),
          z + turn * 29 * Math.sin((t * Math.PI) / 8),
        ]
        segment(...point(j), ...point(j + 1), 10, true)
      }
    }
  }
  const onExit = (x, z, r) => {
    for (const p of lanes) {
      const u = x - p.x,
        v = z - p.z
      const t = Math.min(1, Math.max(0, (u * p.dx + v * p.dz) / p.square))
      if ((u - t * p.dx) ** 2 + (v - t * p.dz) ** 2 < (p.width + r) ** 2)
        return true
    }
    return false
  }
  const dry = (x, z, r) => {
    if (!geo) return true
    for (const dx of [-r, 0, r])
      for (const dz of [-r, 0, r])
        if (geo.ground(x + dx, z + dz) === 7 || geo.roof?.(x + dx, z + dz) > 0)
          return false
    return true
  }
  const reserved = [[-52, 300, 14]]
  function free(x, z, r) {
    if (onExit(x, z, r) || !dry(x, z, r + 4)) return false
    if (
      reserved.some(([u, v, d]) => (u - x) ** 2 + (v - z) ** 2 < (r + d) ** 2)
    )
      return false
    reserved.push([x, z, r])
    return true
  }
  return { exits, free, dry, onExit }
}

// One atlas and a single indexed mesh for all direction, hold and distance
// boards. Black paint on the backs avoids mirrored legends from behind.
function signs(scene, texture, boards) {
  if (!boards.length) return
  const points = [],
    uv = [],
    indices = []
  const rows = Math.ceil(boards.length / 4)
  const atlas = texture(1024, 64 * rows, (g) => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    boards.forEach(({ x, z, w, h, angle, text, type }, i) => {
      const bx = (i % 4) * 256,
        by = Math.floor(i / 4) * 64
      const distance = type === 'distance',
        hold = type === 'hold'
      g.fillStyle = hold ? '#c81919' : distance ? '#191e23' : '#ffc321'
      g.fillRect(bx, by, 256, 64)
      g.fillStyle = distance || hold ? '#fffcf2' : '#121916'
      g.font = 'bold 55px Arial, sans-serif'
      g.save()
      g.translate(bx + 128, by + 35)
      if (distance) g.scale(4, 1)
      g.fillText(text, 0, 0, 231)
      g.restore()
      const cs = Math.cos(angle),
        sn = Math.sin(angle)
      for (const j of [0, 1])
        for (const k of [-1, 1]) {
          points.push(
            x + (k * w * cs) / 2 + sn * 0.129,
            0.38 + j * h,
            -z - (k * w * sn) / 2 + cs * 0.129,
          )
          uv.push(
            (bx + 128 + k * 125) / 1024,
            1 - (by + 62 - j * 60) / (64 * rows),
          )
        }
      const a = i * 4
      indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
    })
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  scene.add(new T.Mesh(geometry, new T.MeshBasicMaterial({ map: atlas })))
}

export function airside(c, scene, texture, lamps, marks) {
  const side = c.geo?.twin44 ? null : scene.userData.apron?.side
  const { exits, dry, free, onExit } = layout(c, side)
  const { len, rwy } = c.a
  const mounts = airfieldLights(len, lamps, marks, onExit,width44(c.a))
  if (c.overflight) return { mounts }
  const boards = []
  const steel = 0x8c9799,
    black = 0x262c31
  function board(x, z, text, type, angle = 0) {
    const w = type === 'distance' ? 1.32 : type === 'hold' ? 4.9 : 4.1
    const h = type === 'distance' ? 1.32 : 1.09
    boards.push({ x, z, w, h, angle, text, type })
    mounts.push(
      [x, z, 0, w + 0.58, 0.1, 1.12, 0x877e6d, angle],
      [x, z, 0.31, w + 0.14, h + 0.14, 0.25, black, angle],
    )
    for (const k of [-1, 1]) {
      const d = k * w * 0.35
      mounts.push([
        x + d * Math.cos(angle),
        z + d * Math.sin(angle),
        0.08,
        0.13,
        0.26,
        0.15,
        steel,
        angle,
      ])
    }
  }

  // Sequential simulator designators follow actual pavement intersections.
  // Multiple curved centrelines through the same exit share one sign.
  const counts = [0, 0],
    last = [-100, -100]
  for (const [s, z] of exits.sort((a, b) => a[1] - b[1])) {
    const k = s > 0 ? 1 : 0
    if (z < 36 || z >= len || z - last[k] < 85) continue
    const x = 36 * s
    for (let dz = 24; dz < 75 && z - dz > 4; dz += 10) {
      if (!free(x, z - dz, 3)) continue
      const id = (s > 0 ? 'A' : 'B') + ++counts[k]
      board(x, z - dz, s > 0 ? id + ' →' : '← ' + id, 'exit', -0.24 * s)
      last[k] = z
      break
    }
  }
  for (let n = 1; n * 304.8 < len - 45; n++) {
    const z = len - n * 304.8
    for (const s of [-1, 1])
      if (free(s * 38, z, 2)) board(s * 38, z, String(n), 'distance', -0.17 * s)
  }
  if (side) {
    const back =
      String(((parseInt(rwy, 10) + 17) % 36) + 1).padStart(2, '0') +
      ({ R: 'L', L: 'R', C: 'C' }[rwy[2]] || '')
    for (const k of [-1, 1]) {
      const z = k === 1 ? 127 : 1075
      const legend = k * side === 1 ? rwy + '–' + back : back + '–' + rwy
      for (const u of [44, 72])
        if (free(side * u, z, 3))
          board(side * u, z, legend, 'hold', k === 1 ? Math.PI : 0)
    }
    for (let z = 112; z <= 1094; z += 36)
      for (const u of [49, 67]) {
        const x = side * u
        if (!dry(x, z, 2) || onExit(x, z, 0.25)) continue
        mounts.push(
          [x, z, 0, 0.18, 0.39, 0.18, 0xe1a333],
          [x, z, 0.39, 0.19, 0.16, 0.19, 0x298ae5],
        )
        lamps.push([x, z, 0.56, 0x2586ff])
      }
  }
  signs(scene, texture, boards)
  // Flush slotted drains at intervals in the outer shoulder.
  for (const s of [-1, 1])
    for (let z = 31; z < len - 3; z += 92) {
      const x = s * 31.14
      if (onExit(x, z, 3)) continue
      mounts.push(
        [x, z, 0.103, 1.03, 0.025, 3.65, 0x686e71],
        [x, z, 0.128, 0.75, 0.016, 3.37, 0x1e2326],
      )
      for (let i = -4; i <= 4; i++)
        mounts.push([x, z + i * 0.36, 0.144, 0.8, 0.018, 0.086, steel])
    }

  const sockSite = windsockSite(free, mounts, lamps)
  for (const s of [-1, 1]) {
    const sites =
      s === (side || 1) ? [244, 346, 490, 158, 23] : [23, -38, 158, 346, 490]
    search: for (const z of sites) {
      for (const u of [85, 113, 148, 184]) {
        const x = s * u
        if (!free(x, z, 17)) continue
        utility(x, z, mounts, lamps)
        // End the access lane at the nearest taxiway shoulder or dry
        // turnout. No projected strip crosses a water cell or movement lane.
        const lane = x - 4.5
        let length = 0
        for (let d = 18; d < 122 && z - d >= -64; d += 8) {
          if (onExit(lane, z - d, 5) || !dry(lane, z - d, 6)) break
          if (
            sockSite &&
            Math.hypot(lane - sockSite[0], z - d - sockSite[1]) < 14
          )
            break
          length += 8
        }
        if (length) {
          const mid = z - 13 - length / 2
          mounts.push(
            [lane, mid, 0, 4.2, 0.09, length, 0x747168],
            [lane, mid, 0.085, 3.6, 0.05, length, 0x505352],
          )
          for (const offset of [-0.91, 0.91])
            mounts.push([
              lane + offset,
              mid,
              0.135,
              0.46,
              0.013,
              length,
              0x474946,
            ])
        }
        break search
      }
    }
  }
  return { mounts, sockSite }
}

function windsockSite(free, boxes, lamps) {
  for (const z of [102, 147, 198, 55, 230, 366])
    for (const x of [-53, 53, -76, 76, -96, 96]) {
      if (!free(x, z, 8)) continue
      boxes.push([x, z, 0, 2.5, 0.16, 2.5, 0x858781])
      for (let i = 0; i < 6; i++)
        boxes.push([
          x,
          z,
          1.5 * i,
          0.21,
          1.5,
          0.21,
          i % 2 ? 0xe9e6da : 0xe33d14,
        ])
      for (let i = 0; i < 36; i++) {
        const a = (i * Math.PI) / 18
        boxes.push([
          x - 6.9 * Math.sin(a),
          z + 6.9 * Math.cos(a),
          0,
          1.24,
          0.062,
          0.52,
          0xe4e3ce,
          a,
        ])
      }
      lamps.push([x, z, 9.14, 0xff5533])
      return [x, z]
    }
}

// Fenced lighting vault with a service spur, cable trenches, breaker
// cabinets, louvres and high visibility corner panels on a common plinth.
function utility(x, z, boxes, lamps) {
  const add = (u, v, y, w, h, d, col) =>
    boxes.push([x + u, z + v, y, w, h, d, col])
  const steel = 0x899394,
    white = 0xe0ded2,
    red = 0xb83c24,
    dark = 0x3e4547
  add(0, 0, 0, 20, 0.085, 14, 0x827d6e)
  add(0, 0, 0.08, 18.5, 0.08, 12.5, 0x797a76)
  add(-4.5, -8, 0, 4.2, 0.09, 10, 0x747168)
  add(-4.5, -8, 0.085, 3.6, 0.05, 10, 0x505352)
  add(2, 1, 0.16, 9, 3.1, 6, white)
  add(2, 1, 3.26, 9.6, 0.29, 6.6, dark)
  add(2, 1, 3.55, 9.4, 0.12, 6.4, steel)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      add(
        -1.75 + i * 1.5,
        1 + s * 3.02,
        i % 2 ? 1.71 : 0.16,
        1.49,
        1.55,
        0.08,
        red,
      )
      if (i < 4)
        add(
          2 + s * 4.52,
          i * 1.5 - 1.25,
          i % 2 ? 1.71 : 0.16,
          0.08,
          1.55,
          1.49,
          red,
        )
    }
    for (let i = -3; i <= 3; i++) add(i * 3, s * 6, 0.16, 0.1, 2.05, 0.1, dark)
    for (let i = -1; i <= 1; i++) add(s * 9, i * 3, 0.16, 0.1, 2.05, 0.1, dark)
    for (const y of [0.53, 1.93]) {
      add(0, s * 6, y, 18, 0.07, 0.07, steel)
      add(s * 9, 0, y, 0.07, 0.07, 12, steel)
    }
  }
  for (let i = 0; i < 3; i++) {
    const u = -6.4 + i * 1.46
    add(u, 0, 0.16, 1.37, 1.85, 1.7, 0x96a099)
    add(u, 0, 2, 1.43, 0.12, 1.85, white)
    for (let j = 0; j < 4; j++)
      add(u, -0.86, 1.37 + j * 0.11, 1.06, 0.052, 0.048, dark)
  }
  add(4, 2, 3.67, 2, 0.84, 1.6, white)
  add(4, 2, 4.51, 1.3, 0.06, 1.2, dark)
  add(-1, -1, 3.67, 0.12, 2, 0.12, steel)
  lamps.push([x - 1, z - 1, 5.75, 0xff3821])
}

// Paired main wheels land at different stations and the tracks converge
// as the tyres spin up. A long fade avoids visible edges on the runway.
export function rubber(g, w, h, rnd) {
  const pixels = w / 22
  for (let i = 0; i < 420; i++) {
    const bias = (rnd() + rnd() + rnd() - 1.5) * 2.65
    const z = 84 + rnd() ** 1.65 * 425 + rnd() * 109
    const span = 23 + rnd() ** 2 * 338
    const wheel = 3.1 + rnd() * 2.1
    const ink = g.createLinearGradient(0, h - z, 0, h - z - span)
    ink.addColorStop(0, '#11101300')
    ink.addColorStop(0.07, '#10111630')
    ink.addColorStop(0.32, '#15161a16')
    ink.addColorStop(1, '#1a181a00')
    g.strokeStyle = ink
    g.lineWidth = pixels * (0.16 + rnd() * 0.24)
    const drift = (rnd() - 0.5) * 1.35
    g.beginPath()
    for (const side of [-1, 1]) {
      const y = h - z + rnd() * 6
      for (const gap of [-0.34, 0.34]) {
        const x = w / 2 + (side * wheel + bias + gap) * pixels
        g.moveTo(x, y)
        g.quadraticCurveTo(
          x + drift * pixels,
          y - span * 0.55,
          x - bias * pixels * 0.4,
          y - span,
        )
      }
    }
    g.stroke()
  }
}
