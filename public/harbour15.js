import * as T from './three.js'
import { random } from './flight.js'

// One surface for the anchorage. Each hull is lofted through five sections,
// from the squared stern to a narrow, raised bow.
export function harbour(c, scene) {
  const pos = [],
    colors = []
  function boat(x, z, level) {
    const rand = random((Math.abs(x * 8192 + z * 4) | 0) + 37)
    const kind = rand(),
      launch = kind < 0.46,
      sail = kind > 0.72,
      freighter = !launch && !sail && c.a.id !== 'MLE'
    const l =
      (launch ? 15 : sail ? 22 : freighter ? 78 : 35) * (0.75 + rand() * 0.58)
    const b = l * (launch ? 0.158 : sail ? 0.128 : 0.105),
      ang = rand() * Math.PI * 2
    if (
      [-1, 1].some(
        (dir) =>
          c.geo.ground(
            x + dir * l * Math.sin(ang) * 0.64,
            z + dir * l * Math.cos(ang) * 0.64,
          ) !== 7,
      )
    )
      return
    const co = Math.cos(ang),
      sn = Math.sin(ang),
      y = level + 0.12
    const point = (s, h, t) => [
      x + s * b * co + t * l * sn,
      y + h * b,
      -z + s * b * sn - t * l * co,
    ]
    const color = new T.Color()
    function face(a, b, c, d, tint) {
      color.setHex(tint)
      for (const q of [a, b, c, c, d, a]) {
        pos.push(...q)
        colors.push(color.r, color.g, color.b)
      }
    }
    const shell = [0xfaf6e5, 0xc54927, 0x183f58, 0x216479, 0xc1e5f0][
      Math.floor(rand() * 5)
    ]
    function loft(stations, bottom, top, paint, deck) {
      let last
      for (const [t, q, rise = 0] of stations) {
        const p = [
          point(-q * 0.73, bottom, t),
          point(-q, top + rise, t),
          point(q, top + rise, t),
          point(q * 0.73, bottom, t),
        ]
        if (last) {
          for (let j = 0; j < 3; j++)
            face(last[j], p[j], p[j + 1], last[j + 1], j === 1 ? deck : paint)
        } else face(...p, paint)
        last = p
      }
      face(...last, paint)
    }
    const shape = [
      [-0.5, 0.77],
      [-0.32, 1],
      [0.21, 0.98],
      [0.4, 0.68, 0.07],
      [0.55, 0.015, 0.22],
    ]
    loft(shape, -0.45, 0.36, shell, 0xd4b89a)
    const roof = (start, end, w, base, h, color) =>
      loft(
        [
          [start, w],
          [end, w * 0.9],
        ],
        base,
        base + h,
        color,
        0xe8eff1,
      )
    if (freighter) {
      roof(-0.43, -0.29, 0.85, 0.36, 0.82, 0xfaf4ec)
      roof(-0.43, -0.29, 0.9, 1.04, 0.12, 0x2a3d4e)
      for (let i = 0; i < 5; i++)
        roof(
          -0.26 + i * 0.13,
          -0.15 + i * 0.13,
          0.76,
          0.36,
          0.33,
          i % 2 ? 0x973823 : 0x486873,
        )
    } else {
      roof(-0.26, 0.21, 0.76, 0.36, 0.3, 0xf1edda)
      roof(-0.22, 0.16, 0.69, 0.65, 0.22, 0x154353)
      roof(-0.28, 0.16, 0.77, 0.87, 0.08, 0xfdf6e9)
      if (sail) {
        roof(-0.018, 0.008, 0.035, 0.95, 4.8, 0x696969)
        face(
          point(0, 1.09, -0.42),
          point(0, 1.09, -0.025),
          point(0, 5.65, -0.025),
          point(0, 5.34, -0.055),
          0xfdf8e7,
        )
        face(
          point(0, 1.04, 0.02),
          point(0, 1.04, 0.43),
          point(0, 1.43, 0.39),
          point(0, 4.5, 0.02),
          shell,
        )
      } else if (!launch) roof(-0.16, 0.03, 0.51, 0.95, 0.31, 0xfdf6e9)
    }
  }
  function finish() {
    if (!pos.length) return
    const mesh = new T.BufferGeometry()
    mesh.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    mesh.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    mesh.computeVertexNormals()
    scene.add(
      new T.Mesh(
        mesh,
        new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }),
      ),
    )
  }
  return { boat, finish }
}
