import { routeSurface, position } from './earth.js'
import { conditions } from './live.js'
import { enroute } from './enroute.js'
import coords from './coords.js'
import { clamp, step } from './flight.js'
const rad = Math.PI / 180
export function plan(from, to) {
  const [a, b] = coords[from.id].map((n) => n * rad),
    [x, y] = coords[to.id].map((n) => n * rad)
  const km =
    12742 *
    Math.asin(
      Math.sqrt(
        clamp(
          Math.sin((x - a) / 2) ** 2 +
            Math.cos(a) * Math.cos(x) * Math.sin((y - b) / 2) ** 2,
        ),
      ),
    )
  const course =
    (Math.atan2(
      Math.sin(y - b) * Math.cos(x),
      Math.cos(a) * Math.sin(x) - Math.sin(a) * Math.cos(x) * Math.cos(y - b),
    ) /
      rad +
      360) %
    360
  const length = km * 1000
  return {
    from,
    to,
    km,
    course,
    length,
    cruise: 10668,
  }
}
export function track(r, s) {
  return 0
}
export function initRoute(c) {
  const r = c.route
  conditions(c, 0, 0, r.from.hdg)
  Object.assign(c, {
    a: r.from,
    geo: r.originGeo,
    takeoff: true,
    target: Math.min(1600, r.to.len - 180),
    sector: 0,
    manual: false,
  })
}
export function routeStep(f, c, u, dt) {
  const r = c.route,
    L = r.length
  const s = f.z + (c.sector === 0 ? 0 : c.sector === 1 ? 5000 : L)
  const joining = s >= L - 6250 && c.sector === 1
  if (s >= 5000 && c.sector === 0) {
    f.z = s - 5000
    c.sector = 1
    c.geo = routeSurface(r)
    f.h += r.from.elev * 0.3048
    f.pull = 0
    f.heading =
      Math.atan2(f.vx - f.wind * 0.514444, f.vz + f.headwind * 0.514444) / rad
  }
  if (joining) {
    f.z = s - L
    c.sector = 2
    f.h -= r.to.elev * 0.3048
    f.clearance = undefined
    c.a = r.to
    c.geo = r.destGeo
    c.takeoff = false
  }
  const d = L - s
  const base = c.sector === 1 ? 0 : c.a.elev
  const bearing = position(r, s).course
  const heading =
    d < 20000
      ? turn(bearing, r.to.hdg, (20000 - d) / 13750)
      : turn(r.from.hdg, bearing, (s - 5000) / 13000)
  conditions(
    c,
    s,
    c.sector === 1
      ? Math.max(
          0,
          f.h - (r.from.elev + ((r.to.elev - r.from.elev) * s) / L) * 0.3048,
        )
      : 0,
    heading,
  )
  if (c.sector === 1) {
    Object.assign(f, { s, d, base, err: -f.x, course: heading, sector: 1 })
    return enroute(f, c, u, dt)
  }
  const h = f.h,
    v = f.v
  const waypoint = track(r, s),
    err = waypoint - f.x
  const range = Math.min(520, (d + 300) * 0.0524)
  const target = Math.max(
    0,
    Math.min(Math.max(0, (s - (f.liftoff || 750)) * 0.115), range),
  )
  const climb = target < range && target < 520 && !f.ground
  const phase = f.rolling
    ? 'ROLL'
    : f.ground
      ? 'BRAKE'
      : climb
        ? 'CLIMB'
        : d > 9630
          ? 'CRUISE'
          : d > 5700
            ? 'DESCENT'
            : h > 10
              ? 'FINAL'
              : 'FLARE'
  const spd = c.sector === 0 ? 165 : 140
  const offset = track(r, s + 500) - waypoint
  // Blend runway and cruise reference headings through the terminal turns.
  function turn(a, b, q) {
    q = clamp(q)
    return (360 + a + (((b - a + 540) % 360) - 180) * q * q * (3 - 2 * q)) % 360
  }
  Object.assign(f, {
    s,
    d,
    base,
    phase,
    err,
    goal: target,
    speedBug: spd,
    course: heading,
    sector: c.sector,
  })
  const auto = f.ap
  if (f.rolling) {
    if (auto)
      Object.assign(u, {
        x: clamp(-f.x * 0.11, -1, 1),
        y: v >= 136 ? 1 : 0,
        throttle: 100,
        brake: false,
      })
  } else if (!f.ground) {
    if (h > 8 || d < 7500) u.gear = f.selectedGear ?? (d < 7500 ? 1 : 0)
    u.flaps = f.selectedFlaps ?? (d < 7800 ? 1 : h > 90 ? 0 : 0.5)
    // Feed forward required lift at indicated airspeed and close the loop on path deviation.
    const required = 1.35 * (140 / Math.max(105, v)) ** 2
    const alpha =
      5.4 +
      (required -
        1.35 +
        0.32 * (1 - f.flaps) -
        0.213 * clamp(1 - h / 15) ** 1.6) /
        0.094
    const slope = climb ? 0.115 : d < 9630 ? -0.0524 : 0
    const desiredVS = clamp(slope * f.vz + (target - h) * 0.146, -9.4, 13)
    const path = Math.atan2(desiredVS, Math.max(50, f.vz)) / rad
    f.trim = alpha + (climb ? 5.8 : d < 9630 ? -3 : 0)
    // Cruise uses absolute attitude. The terminal model uses pitch relative
    // to trim, so translate the state instead of snapping the nose to trim.
    if (joining) f.pitch = f.attitude - f.trim
    if (auto) {
      const correction = clamp(err * 0.155 + (offset * f.vz) / 500, -15, 15)
      const rate = clamp(correction - f.vx, -5, 5)
      u.x = clamp((f.yaw + rate * 3.3) / 9.6, -1, 1)
      const command = alpha + path + clamp((desiredVS - f.vs) * 0.32, -3, 3)
      u.y = clamp((command - f.trim) / 8, -1, 1)
      const feed = 47 + desiredVS * 3.3 - (1 - f.gear) * 4 - (1 - f.flaps) * 6
      u.throttle = clamp(
        feed +
          (spd - v) * 4.5 +
          clamp((spd - 140) * 0.56, 0, 15) +
          9 * (d < 6000 ? 1 : 0),
        0,
        100,
      )
      if (h < 10 && d < 400) {
        u.y = clamp((alpha - 1.55 - f.trim) / 8, -1, 1)
        u.throttle = 12
      }
    }
  } else if (auto) {
    u.brake = true
    u.throttle = 0
    u.x = clamp(-f.x * 0.09, -1, 1)
    u.y = 0
  }
  step(f, c, u, dt)
}
