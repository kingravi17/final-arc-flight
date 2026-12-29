// Paint stencils in a 6 × 10 grid. The plane stretches the numerals
// longitudinally to compensate for the shallow approach angle.
const stencils = {
  0: 'M2 1H4L5 2V8L4 9H2L1 8V2Z',
  1: 'M1 3L3 1V9',
  2: 'M1 3V2L2 1H4L5 2V4L1 8V9H5',
  3: 'M1 1H5V3L3 5H4L5 6V8L4 9H1M3 5H2',
  4: 'M4 9V1L1 6H5',
  5: 'M5 1H1V5H4L5 6V8L4 9H1',
  6: 'M5 1H2L1 2V8L2 9H4L5 8V6L4 5H1',
  7: 'M1 1H5L2 9',
  8: 'M2 1H4L5 2V4L4 5H2L1 4V2ZM2 5L1 6V8L2 9H4L5 8V6L4 5',
  9: 'M1 9H4L5 8V2L4 1H2L1 2V4L2 5H5',
  L: 'M1 1V9H5',
  C: 'M5 3V2L4 1H2L1 2V8L2 9H4L5 8V7',
  R: 'M1 9V1H4L5 2V4L4 5H1M3 5L5 9',
}
export function runwayPaint(g, code, rng) {
  const symbol = (key, x, y, sy) => {
    if (!stencils[key]) return
    g.save()
    g.translate(x, y)
    g.scale(39, sy)
    g.lineWidth = 1.28
    g.lineCap = 'square'
    g.strokeStyle = '#f5f1e4'
    g.stroke(new Path2D(stencils[key]))
    g.restore()
  }
  const single = code.length === 2
  symbol(code[0], 9, single ? 83 : 0, single ? 32 : 25)
  symbol(code[1], 269, single ? 83 : 0, single ? 32 : 25)
  if (!single) symbol(code[2], 139, 265, 22)
  g.save()
  g.globalCompositeOperation = 'destination-out'
  g.fillStyle = '#0003'
  for (let i = 0; i < 5500; i++)
    g.fillRect(rng() * 512, rng() * 512, rng() * 3, rng() * 5)
  g.restore()
}

export function airfieldLights(len, lamps, marks, onExit = () => false, width = 50) {
  const mounts = []
  for (let j = -900; j < 0; j += 30) {
    const cross = j % 150 === 0 && j >= -300,
      radius = cross ? 14 : 2
    for (let x = -radius; x <= radius; x += 2) {
      lamps.push([x, j, 1.68, 0xfff0cc])
      mounts.push([x, j, 1.43, 0.36, 0.26, 0.43, 0xffd77d])
    }
    mounts.push([0, j, 1.22, radius * 2 + 0.5, 0.22, 0.34, 0xe4934a])
    for (let x = cross ? -12 : 0; x <= (cross ? 12 : 0); x += 6) {
      mounts.push(
        [x, j, -8, 0.26, 8.6, 0.29, 0x994b30],
        [x, j, 0.6, 0.27, 0.65, 0.3, 0xede7dc],
      )
    }
    if (j >= -270)
      for (const s of [-1, 1])
        for (let k = 0; k < 3; k++) {
          const x = s * (9 + k)
          lamps.push([x, j, 0.83, 0xff3d20])
          mounts.push([x, j, -0.8, 0.28, 1.6, 0.27, 0x8a5543])
        }
  }
  // Recessed centreline, alternating white/red then all red in last 300 m.
  for (let j = 15; j < len - 7; j += 15) {
    const end = len - j
    lamps.push([
      0.55,
      j,
      0.36,
      end < 300 || (end < 900 && j % 30 === 0) ? 0xff3223 : 0xfff5df,
    ])
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < len; j += 46) {
      const x = s * (width*.5+.36)
      const inset = onExit(x, j, 1)
      const y = inset ? 0.23 : 0.56
      lamps.push([x, j, y + 0.09, j > len - 560 ? 0xffa953 : 0xfff3d7])
      // Flush across an exit. Elsewhere a frangible yellow stem carries
      // a broad steel collar and an opal lens above the concrete footing.
      mounts.push([x, j, 0.1, 0.68, 0.096, 0.68, 0x8a8a81])
      if (!inset) mounts.push([x, j, 0.19, 0.13, 0.3, 0.13, 0xffb423])
      mounts.push(
        [x, j, y - 0.07, 0.3, 0.08, 0.3, 0x605e53],
        [x, j, y, 0.22, 0.09, 0.22, 0xffffea],
      )
    }
    for (let j = 14; j < len - 10; j += 31)
      if (!onExit(s * (width*.5+3.7), j, 4))
        marks.push([s * (width*.5+3.7), j, 0.204, 0.58, 0.018, 7.65, 0xe1b249, s * 1.16])
  }
  for (let j = 0; j < 4; j++) {
    const x = -62 + j * 7
    mounts.push(
      [x, 300, 0.88, 1.64, 0.62, 1, 0xe8e4de],
      [x, 299.48, 1.1, 1.46, 0.32, 0.06, 0x2a2e37],
    )
    for (const side of [-1, 1])
      mounts.push([x + side * 0.54, 300, -0.3, 0.14, 1.18, 0.14, 0x737981])
  }
  return mounts
}
