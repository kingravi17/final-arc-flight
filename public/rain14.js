import { random, clamp } from './flight.js'
const rng = random(43419)
export const cap = 285
const layer = Array.from({ length: cap }, () => [
  rng(),
  rng(),
  0.16 + 0.84 * rng() ** 1.8,
  rng(),
  rng(),
])
// Independent paths at different depths. Derive the streaks from simulation
// time so paused and rewound frames never introduce random flicker.
export function streaks(f, c, w, h, paint) {
  const count = Math.ceil(
    (c.vis === 'Storm' ? cap : 123) *
      clamp(Math.sqrt((w * h) / 880000), 0.48, 1),
  )
  const v = clamp(f.v / 150, 0, 1.6),
    wind = f.wind ?? 0
  for (let i = 0; i < count; i++) {
    const [u, q, depth, angle, scale] = layer[i]
    const t = q + (f.t * (175 + depth * 470 + 91 * scale)) / (h + 66)
    const cycle = Math.floor(t),
      fall = t - cycle
    const x0 =
      u +
      cycle * (0.27 + angle * 0.48) +
      fall * (wind * 0.002 + (angle - 0.5) * 0.016)
    const x = (x0 - Math.floor(x0)) * (w + 36) - 18
    const y = fall * (h + 66) - 33
    const len = (4.7 + v * 15) * (0.23 + depth) * (0.52 + 0.55 * scale)
    const dx =
      len * (wind * 0.029 + (angle - 0.5) * 0.12 + (x / w - 0.5) * v * 0.74)
    const dy = len * (0.76 + (y / h - 0.5) * v * 0.48)
    paint(i, x, y, x + dx, y + dy, 0.46 + 0.8 * depth, 0.12 + 0.35 * depth)
  }
  return count
}
