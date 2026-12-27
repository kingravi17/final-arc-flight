// Design-point data for the fictional fleet. Mass in kg, area in m²,
// thrust in N, IAS in knots, lift slope per degree. VREF is the
// landing target at design mass. Runtime trim is calculated in SI.
function calibrate(jet) {
  const qS = 0.5 * 1.225 * (jet.ref * .514444) ** 2 * jet.area
  jet.trimCL = jet.mass * 9.80665 * Math.cos(Math.PI / 60) / qS
  jet.trimDrag = qS * (.039 + .019 + .029 + jet.induced * jet.trimCL ** 2)
  jet.climb = jet.ref + 23
  jet.goldBand = (jet.climb - 3) + '–' + (jet.climb + 3)
  return jet
}
export const fleet = [
  {
    name: 'Arc 320',
    role: 'Passenger',
    mass: 54000,
    area: 122.6, ref: 140, vr: 136, stall: 114,
    slope: .094, induced: .047, groundLift: .213, flapLift: .32, pitch: 1,
    thrust: 225000,
    spool: 1,
    roll: 1,
    span: 1,
    length: 1,
    color: 0xff541c,
    tail: 0x112849,
    brakes: 1,
    desc: 'Balanced handling · 54 t',
  },
  {
    name: 'Kite 90',
    role: 'Regional',
    mass: 34000,
    area: 92, ref: 128, vr: 124, stall: 104,
    slope: .098, induced: .044, groundLift: .195, flapLift: .30, pitch: 1.19,
    thrust: 160000,
    spool: 1.36,
    roll: 1.26,
    span: 0.8,
    length: 0.78,
    color: 0x00b6a5,
    tail: 0x054d5b,
    brakes: 1.09,
    desc: 'Quick response · 34 t',
  },
  {
    name: 'Atlas 76F',
    role: 'Cargo',
    mass: 76000,
    area: 146, ref: 152, vr: 148, stall: 124,
    slope: .090, induced: .050, groundLift: .228, flapLift: .35, pitch: .79,
    thrust: 275000,
    spool: 0.69,
    roll: 0.76,
    span: 1.18,
    length: 1.17,
    color: 0xffbe33,
    tail: 0x443079,
    brakes: 0.91,
    desc: 'Slow spool and longer stops · 76 t',
  },
].map(calibrate)
// The naval airframe has its own dynamics and is restricted to ship missions.
export const navalJet = { name: 'Kestrel F7', role: 'Deck fighter', ref: 145, span: .36, length: .45 }
export function airframe(c) {
  if (c.carrier) return navalJet
  return fleet[c.aircraft] || fleet[0]
}
export function speeds(c, f) {
  return f?.perf ?? airframe(c)
}
export function monitor(f, c) {
  const aircraft = airframe(c)
  const ground = c.geo?.altitude(f.x, f.z) || 0
  f.clearance = Math.max(0, f.h - ground)
  if (f.done || f.ground || f.rolling) return
  const angle = (f.roll * Math.PI) / 180
  const tip = 17.6 * aircraft.span
  const yaw = (f.heading * Math.PI) / 180
  const strike = (reason) => {
    f.done = true
    f.crash = reason
  }
  if (c.sector !== 1 && f.clearance + 4.8 < Math.abs(Math.sin(angle)) * tip)
    return strike('Wing strike')
  if (
    c.sector !== 1 &&
    f.clearance < 3.5 &&
    f.attitude > 14 &&
    f.clearance + 4.1 <
      Math.sin((f.attitude * Math.PI) / 180) * 15 * aircraft.length
  )
    return strike('Tail strike')
  if (!c.geo?.roof || c.sector === 1 || f.clearance > 270) return
  for (const [dx, dz] of [
    [0, 0],
    [0, 13 * aircraft.length],
    [0, -12 * aircraft.length],
    [tip, 0],
    [-tip, 0],
    [tip * 0.5, 0],
    [-tip * 0.5, 0],
  ]) {
    const x = f.x + dx * Math.cos(yaw) + dz * Math.sin(yaw),
      z = f.z + dz * Math.cos(yaw) - dx * Math.sin(yaw)
    const y =
      f.h +
      (dx ? 4.8 : 2.5) -
      dx * Math.sin(angle) +
      dz * Math.sin((f.attitude * Math.PI) / 180)
    if (y < c.geo.roof(x, z)) return strike('Obstacle impact')
  }
}
export function obstacles() {
  const grid = new Map()
  function add(x, z, w, d, top, angle = 0, poly) {
    const radius = Math.hypot(w, d) / 2
    if (Math.abs(x) > 1900 + radius || z > 5100 + radius) return
    const obj = {
      x,
      z,
      w,
      d,
      top,
      cos: Math.cos(angle),
      sin: Math.sin(angle),
      poly,
    }
    for (
      let i = Math.floor((x - radius) / 80);
      i <= Math.floor((x + radius) / 80);
      i++
    )
      for (
        let j = Math.floor((z - radius) / 80);
        j <= Math.floor((z + radius) / 80);
        j++
      ) {
        const k = i + 1000 * j
        if (!grid.has(k)) grid.set(k, [])
        grid.get(k).push(obj)
      }
  }
  function roof(x, z) {
    const list = grid.get(Math.floor(x / 80) + 1000 * Math.floor(z / 80))
    let highest = -Infinity
    if (list)
      for (const o of list) {
        if (o.top <= highest) continue
        const dx = x - o.x,
          dz = z - o.z
        if (o.poly) {
          let inside = false
          const p = o.poly
          for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
            if (
              p[i + 1] > z !== p[j + 1] > z &&
              x <
                ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]
            )
              inside = !inside
          }
          if (inside) highest = o.top
        } else if (
          Math.abs(dx * o.cos + dz * o.sin) <= o.w / 2 &&
          Math.abs(-dx * o.sin + dz * o.cos) <= o.d / 2
        )
          highest = o.top
      }
    return highest
  }
  return { add, roof }
}
