import { random, clamp } from './flight.js'
// Fractal value noise shared by the cloud density and the cruise terrain.
export function noiseSource(seed) {
  const next = random(seed),
    grid = Float32Array.from({ length: 65536 }, () => next())
  function sample(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y)
    let a = x - i,
      b = y - j
    a *= a * (3 - 2 * a)
    b *= b * (3 - 2 * b)
    const at = (u, v) => grid[(u & 255) + (v & 255) * 256]
    return (
      (1 - b) * ((1 - a) * at(i, j) + a * at(i + 1, j)) +
      b * ((1 - a) * at(i, j + 1) + a * at(i + 1, j + 1))
    )
  }
  return (x, y) =>
    sample(x, y) * 0.52 +
    sample(2 * x, 2 * y) * 0.26 +
    sample(4 * x, 4 * y) * 0.13 +
    sample(8 * x, 8 * y) * 0.065 +
    sample(16 * x, 16 * y) * 0.032
}

// A periodic relief field for detail below the DEM spacing. The red channel
// holds ridged noise, green and blue store its gradient. Alpha is the
// illumination of a stand of individual conifer crowns viewed from above.
// Generate once, then reuse it at three scales through ordinary mipmapping.
let relief
export function reliefData() {
  if (relief) return relief
  const w = 512,
    count = w * w,
    r = random(34655)
  const seeds = Float32Array.from({ length: w * w }, r)
  const ridge = new Float32Array(count)
  const data = new Uint8ClampedArray(count * 4)
  const index = (x, z) => (x & 511) + (z & 511) * w
  function noise(x, z, n) {
    const u = Math.floor(x),
      v = Math.floor(z),
      m = n - 1
    const a = x - u,
      b = z - v
    const i = u & m,
      j = (u + 1) & m,
      k = (v & m) * w,
      l = ((v + 1) & m) * w
    return (
      (1 - b) * (seeds[i + k] * (1 - a) + seeds[j + k] * a) +
      b * (seeds[i + l] * (1 - a) + seeds[j + l] * a)
    )
  }
  for (let z = 0; z < w; z++)
    for (let x = 0; x < w; x++) {
      const i = index(x, z)
      const u = x / w + 0.068 * noise(x / 32, z / 32, 16),
        v = z / w + 0.061 * noise(z / 32, x / 32, 16)
      let height = 0,
        amplitude = 0.52
      for (let n = 8; n <= 256; n *= 2) {
        const h =
          1 - Math.abs(2 * noise(u * n + 0.13 * n, v * n - 0.32 * n, n) - 1)
        height += amplitude * h * h
        amplitude *= 0.52
      }
      ridge[i] = height
      data[i * 4] = 255 * height
      data[i * 4 + 3] = 48 + seeds[i] * 44
    }
  for (let z = 0; z < w; z++)
    for (let x = 0; x < w; x++) {
      const j = index(x, z) * 4
      data[j + 1] =
        128 + 860 * (ridge[index(x - 1, z)] - ridge[index(x + 1, z)])
      data[j + 2] =
        128 + 860 * (ridge[index(x, z - 1)] - ridge[index(x, z + 1)])
    }
  for (let tree = 0; tree < 5000; tree++) {
    const x = Math.floor(r() * w),
      z = Math.floor(r() * w),
      radius = 2 + r() * 4.7,
      sun = 184 + r() * 72
    for (let j = -7; j <= 7; j++)
      for (let i = -7; i <= 7; i++) {
        const d = (i * i + j * j) / (radius * radius)
        if (d > 1) continue
        const k = 4 * index(x + i, z + j) + 3
        data[k] = Math.max(
          data[k],
          sun *
            (0.89 - 0.61 * d - (0.19 * (i + j)) / radius + 0.19 * (r() - 0.5)),
        )
      }
  }
  relief = document.createElement('canvas')
  relief.width = relief.height = w
  relief.getContext('2d').putImageData(new ImageData(data, w, w), 0, 0)
  return relief
}
