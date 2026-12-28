import { routeSurface, routeHeight, position } from './earth.js'
import { conditions } from './live.js'
import { enroute, departureSpeed } from './enroute.js'
import { airframe } from './fleet.js'
import coords from './coords.js'
import { clamp, step } from './flight.js'
const rad = Math.PI / 180,
  kt = 0.514444,
  gravity = 9.80665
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
// Extend the two endpoint surveys into the same route DEM as the field
// border, even after a diversion beyond the original terminal approach.
function terminalSite(r,arrival) {
  const site=arrival ? r.destGeo : r.originGeo
  if (!site || !r.sample) return site
  const a=arrival ? r.to : r.from, offset=arrival ? r.length : 0
  const base=a.elev*.3048
  function altitude(x,z) {
    const d=Math.max(Math.abs(x),Math.abs(z))
    const local=site.altitude(x,z)
    if(d<=7680)return local
    const s=z+offset, source=r.sample(x,s)
    const back=arrival && z>7680 && a.type==='mountains'
    const cruise=routeHeight(r,x,s,source.h)-base
    const slope=back ? Math.max(cruise,source.h-base) : cruise
    const relief = back ? clamp((slope-440)/1350) * (
      87*Math.sin(x*.0045-z*.0037)+40*Math.sin(-z*.009-x*.012)+
      26*Math.sin(x*.021-z*.015)) : 0
    const t=clamp((d-7680)/1560)
    return local+(slope+relief-local)*t*t*(3-2*t)
  }
  function ground(x,z) {
    return Math.max(Math.abs(x),Math.abs(z))<9240 ? site.ground(x,z) :
      r.sample(x,z+offset).sea ? 7 : 1
  }
  return {...site,altitude,ground}
}
export function initRoute(c) {
  const r = c.route
  conditions(c, 0, 0, r.from.hdg)
  Object.assign(c, {
    a: r.from,
    geo: terminalSite(r,false),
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
    f.heading = Math.atan2(f.vx - f.wind * kt, f.vz + f.headwind * kt) / rad
  }
  if (joining) {
    f.z = s - L
    c.sector = 2
    f.h -= r.to.elev * 0.3048
    f.clearance = undefined
    c.a = r.to
    c.geo = terminalSite(r,true)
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
  const climb = c.sector === 0
  const slope = climb ? 0.115 : -0.0524
  const target = Math.max(0, (climb ? s - (f.liftoff ?? s) : -d - 300) * slope)
  // Allow about two seconds to round out from the 3-degree glide path.
  const flareHeight = clamp(f.vz * 0.105, 6.5, 11)
  const phase = f.rolling
    ? 'ROLL'
    : f.ground
      ? 'BRAKE'
      : climb
        ? 'CLIMB'
        : d > 5700
          ? 'DESCENT'
          : h > flareHeight
            ? 'FINAL'
            : 'FLARE'
  const profile = airframe(c)
  const spd = f.rolling ? profile.vr : climb ? departureSpeed(profile) : profile.ref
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
        y: v >= profile.vr ? 1 : 0,
        throttle: 100,
        brake: false,
      })
  } else if (!f.ground) {
    // Pilot-selected gear persists, including during final handoff.
    // A full AP flight may configure itself. Hand-flown arrivals and the
    // timed AP-disconnect mission wait for an explicit gear command.
    u.gear = f.selectedGear ?? (climb ? (h > 8 ? 0 : 1)
      : auto && !c.mission ? 1 : u.gear ?? 0)
    const clean = h > 90 && v > profile.ref + 10
    u.flaps = f.selectedFlaps ?? (!climb ? 1 : clean ? 0 : 0.5)
    // Limit the initial pull while the flight path catches up to rotation.
    // Target the same sink rate in the flare at every field elevation.
    const flare = phase === 'FLARE' && d < 400
    const maxVS = climb ? Math.min(13, f.vs + 3.8) : 13
    const desiredVS = flare
      ? -1.6
      : clamp(slope * f.vz + (target - h) * 0.146, -9.4, maxVS)
    // A ground-referenced slope needs an air-relative pitch. Use the same
    // dynamic pressure, flap lift and ground effect as the terminal wing.
    const horizontal = Math.hypot(f.vz + f.headwind * kt, f.vx - f.wind * kt)
    const path = Math.atan2(desiredVS, Math.max(50, horizontal))
    const indicated = Math.max(profile.stall * 0.92, v) * kt
    const qS = 0.5 * 1.225 * indicated ** 2 * profile.area
    const weight = profile.mass * gravity
    const required = weight * Math.cos(path) / qS
    const ground = clamp(1 - h / 15) ** 1.6
    const alpha = 5.4 +
      (required - profile.trimCL +
        profile.flapLift * (1 - f.flaps) -
        profile.groundLift * ground) / profile.slope
    f.trim = alpha + (climb ? 5.8 : -3)
    // Rotation and cruise use absolute attitude. Translate both to pitch
    // relative to terminal trim without snapping the nose to a new angle.
    if (joining || f.offTime === f.t) f.pitch = f.attitude - f.trim
    if (auto) {
      const correction = clamp(err * 0.155 + (offset * f.vz) / 500, -15, 15)
      const rate = clamp(correction - f.vx, -5, 5)
      u.x = clamp((f.yaw + rate * 3.3) / 9.6, -1, 1)
      const command = alpha + path / rad + clamp((desiredVS - f.vs) * 0.32, -3, 3)
      const pitch = climb ? Math.min(14, command) : command
      u.y = clamp((pitch - f.trim) / 8, -1, 1)
      // At VREF, full configuration and -3 degrees this reduces to 48%.
      const drag = qS *
        (0.039 + 0.019 * f.gear + 0.029 * f.flaps +
          profile.induced * required ** 2 * (1 - 0.36 * ground) +
          0.00036 * f.slip ** 2)
      const extra = drag - profile.trimDrag +
        weight * (Math.sin(path) + Math.sin(3 * rad))
      const feed = 48 + extra / (1980 * profile.thrust / 225000)
      u.throttle = flare ? 12 : clamp(feed + (spd - v) * 4.5, 0, 100)
    }
  } else if (auto) {
    u.brake = true
    u.throttle = 0
    u.x = clamp(-f.x * 0.09, -1, 1)
    u.y = 0
  }
  step(f, c, u, dt)
}
