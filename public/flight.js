import { carrierStart, carrierStep } from './carrier.js'
import { airframe, monitor } from './fleet.js'
import { trackFlare } from './flare17.js'
import ports from './ports.js'
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const day = (offset = 0) =>
  new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)
export function random(seed) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
export const goals = [
  'Touch down within 5 m of centreline',
  'Touch down in the first 350 m',
  'Touch down below 300 ft/min',
  'Stop within 40 m of the line',
  'Crosswind · land within 8 m and bank under 6°',
]
export function daily(date = day()) {
  const n = Date.parse(date) / 86400000,
    rand = random(Math.imul(n, 2654435761)),
    pick = (a) => a[Math.floor(rand() * a.length)]
  const a = ports[(n * 13 + 7) % ports.length],
    hard = [0, 6].includes(new Date(date).getUTCDay())
  const speed = Math.min(
    25,
    Math.floor(rand() * (hard ? 10 : 18)) +
      (hard ? 16 : 0) +
      (a.id === 'FNC' ? 5 : 0),
  )
  const objective = Math.floor(rand() * (speed >= 10 ? 5 : 4))
  return {
    a,
    date,
    seed: n,
    cross: pick([-1, 1]) * speed,
    head: Math.floor(rand() * 10),
    objective,
    time: pick(hard ? ['Night', 'Dusk'] : ['Day', 'Dusk', 'Night', 'Day']),
    vis:
      a.id === 'DEL' && [12, 1].includes(+date.slice(5, 7))
        ? 'Fog'
        : pick(['Clear', 'Clear', 'Haze', hard ? 'Fog' : 'Haze']),
    wet: rand() < (hard ? 0.53 : 0.23),
    target: Math.min(a.len - 180, 1450 + Math.floor(rand() * 5) * 100),
    side: pick([-1, 1]),
    hard,
  }
}
import {
  initial,
  density,
  rated,
  maxLift,
  runwayMotion,
  yawResponse,
  resolvedForces,
} from './realistic.js'
export function start(c) {
  return {
    z: c.flareDrill ? -900 : -4550,
    x: c.offset ?? c.side * (c.hard ? 135 : 85),
    h: (c.flareDrill ? 1200 : 4850) * 0.0524,
    v: 140,
    vs: -3.7,
    roll: 0,
    pitch: 0,
    yaw: 0,
    t: 0,
    power: 48,
    gear: c.early ? 0 : 1,
    flaps: c.early ? 0.5 : 1,
    slip: 0,
    headwind: c.head,
    rollRate: 0,
    pitchRate: 0,
    brakePressure: 0,
    reverse: 0,
    groundSpeed: 140 - c.head,
    heading: 0,
    wind: c.cross,
    ground: false,
    ...(c.takeoff
      ? {
          rolling: true,
          groundSpeed: 0,
          vs: 0,
          v: 0,
          power: 0,
          h: 0,
          x: 0,
          z: 38,
          gear: 1,
          flaps: 0.5,
          attitude: 0,
          vx: 0,
          vz: 0,
        }
      : {}),
    bounce: 0,
    ...(c.real ? initial(c) : {}),
    ...(c.carrier ? carrierStart(c) : {}),
    ...(c.sortie?.initial ?? {}),
  }
}
export function grade(c, m) {
  const { offset, sink, td, bank, stop } = m,
    x = Math.abs(offset),
    err = Math.abs(stop - c.target)
  const objective = [
    x <= 5,
    td <= 350,
    sink < 300,
    err <= 40,
    x <= 8 && bank < 6,
  ][c.objective]
  const parts = m.crash
    ? [0, 0, 0, 0, 0]
    : [
        280 * clamp(1 - (sink - 110) / 950),
        240 * clamp(1 - err / 450),
        objective ? 200 : 0,
        160 * clamp(1 - x / 25),
        120 * clamp(1 - Math.abs(td - 300) / 550),
      ].map(Math.round)
  return { parts, score: parts.reduce((a, b) => a + b) }
}
export function measure(f) {
  return { crash: f.crash || '', stop: f.z, seconds: f.t, ...f.contact }
}
export function papi(f) {
  const angle = Math.atan2(f.h, Math.max(1, 300 - f.z)) * 57.296
  return [2.5, 2.83, 3.17, 3.5].filter((x) => angle > x).length
}
// Point-mass flight mechanics. Velocities in m/s, forces in N, angles in radians internally.
// The fictional jet is trimmed for 140 KIAS, full landing configuration.
const kt = 0.514444,
  rad = Math.PI / 180,
  gravity = 9.80665,
  mass = 54000,
  area = 122.6
const reference = 140 * kt
const densityAt = (h) => 1.225 * Math.exp(-Math.max(-400, h) / 9700)
const dynamicRef = 0.5 * 1.225 * reference ** 2 * area
const trimCL = (mass * gravity * Math.cos(3 * rad)) / dynamicRef
const trimDrag = dynamicRef * (0.039 + 0.019 + 0.029 + 0.047 * trimCL ** 2)
const gustStrength = (c) => c.gust ?? Math.abs(c.cross) * 0.073 + 0.22
export function windAt(c, h, z, t) {
  const seed = (c.seed ?? 0) % 37,
    phase = seed + t * 0.31 + z * 0.0017
  const strength = gustStrength(c)
  const gradient = 0.72 + 0.28 * Math.pow(clamp(h / 105), 0.38)
  const shear = (c.shear ? 1 : 0) * Math.exp(-(((z + 970) / 235) ** 2))
  // A radial outflow produces a headwind gain before the downdraft and
  // a loss of headwind beyond it. Each component is sampled at the same point.
  const burst =
    c.real && c.shear ? ((-19 * (z + 970)) / 235) * shear : -shear * 13
  // Terrain boundary layer, deterministic gust field, vertical air and optional microburst.
  return {
    cross:
      c.cross * gradient +
      strength *
        (Math.sin(phase) +
          0.54 * Math.sin(t * 1.59 + seed) +
          0.28 * Math.sin(t * 2.82)),
    head:
      c.head * gradient +
      strength *
        (0.55 * Math.sin(t * 0.62 + seed) + 0.31 * Math.sin(phase * 3)) +
      burst,
    up:
      strength *
        (0.19 * Math.sin(phase * 2.3) + 0.11 * Math.sin(t * 1.71)) *
        (0.3 + 0.7 * clamp(h / 40)) -
      shear * 3.1,
    shear: shear > 0.16,
  }
}
// A short assisted nudge is a precision correction relative to the runway.
// A sustained deflection blends into bank command. Level the wings when the
// pilot releases the stick, preserving the new heading until NAV is engaged.
export function turnBank(f, x, dt, correction, maxBank) {
  // A centred stick near the runway course brings back fine alignment.
  if (f.ap || (f.sector !== 1 && Math.abs(x) < 0.05 && Math.abs(f.yaw) < 8)) {
    f.turnHold = 0
    f.bankControl = false
    return correction
  }
  if (!f.bankControl) {
    const direction = Math.abs(x) > 0.05 ? Math.sign(x) : 0
    f.turnHold = direction * (
      dt * (0.25 + 0.75 * x * x) +
      (direction === Math.sign(f.turnHold || 0) ? Math.abs(f.turnHold || 0) : 0)
    )
    const blend = clamp((Math.abs(f.turnHold) - 1.2) / 0.8)
    if (blend < 1) return correction + blend * blend * (3 - 2 * blend) *
      (maxBank * x - correction)
    f.bankControl = true
  }
  return maxBank * x
}

export function wrapHeading(degrees) {
  return degrees - 360 * Math.floor((degrees + 180) / 360)
}

export function step(f, c, u, dt) {
  if (f.done || !(dt > 0)) return
  if (c.carrier) return carrierStep(f, c, u, dt)
  const last = f.v
  if (c.flareDrill) trackFlare(f, u.y, dt)
  physics(f, c, u, dt)
  f.fan = ((f.fan || 0) + dt * (2 + f.power * 0.52)) % (2 * Math.PI)
  const decay = c.real ? 0.94 ** (60 * dt) : 0.94
  const gain = c.real ? 1 - decay : 0.06
  f.accel = (f.accel || 0) * decay + (gain * (f.v - last)) / dt
  if (c.practice) monitor(f, c)
  if (c.sortie) c.sortie.progress(c,f,u,dt)
  if (c.flareDrill && !f.done) {
    if (f.contact) f.done = true
    else if (f.t >= 30) {
      f.failed = 'Floated long'
      f.done = true
    }
  }
}
function physics(f, c, u, dt) {
  const profile = airframe(c),
    mass = f.perf?.mass ?? profile.mass,
    ratio = mass / 54000,
    area = f.perf?.area ?? 122.6 * ratio
  const boost = profile.thrust / 225000 / ratio
  if (f.done) return
  f.t += dt
  const fail = (why) => {
    f.crash = why
    f.done = true
  }
  const follow = (a, b, k) => a + (b - a) * (1 - Math.exp(-k * dt))
  const wind = windAt(c, f.h, f.z, f.t)
  f.wind = wind.cross
  f.headwind = wind.head
  f.updraft = wind.up
  f.shear = wind.shear
  if (c.real && (f.rolling || f.ground)) {
    const reason = runwayMotion(f, c, u, wind, dt)
    if (reason) fail(reason)
    return
  }
  if (f.rolling) {
    f.power = follow(f.power, u.throttle, 0.87 * profile.spool)
    f.brakePressure = follow(f.brakePressure, u.brake || f.parking ? 1 : 0, 5)
    const steer = clamp(u.x + (u.rudder || 0), -1, 1)
    f.heading = follow(
      f.heading,
      steer * (7 - 3 * clamp(f.groundSpeed / 130)),
      2.4,
    )
    const rho = densityAt(c.a.elev * 0.3048)
    const tas = Math.max(0, f.vz + wind.head * kt)
    f.v = (tas * Math.sqrt(rho / 1.225)) / kt
    f.pitch = follow(
      f.pitch,
      clamp(u.y, 0, 1) * 12 * clamp((f.v - 85) / ((f.perf?.vr ?? 134) - 85)),
      1.28,
    )
    f.attitude = f.pitch
    const q = 0.5 * rho * tas ** 2 * area
    const lift = q * (0.64 + 0.096 * f.pitch)
    const thrust = profile.thrust * (f.power / 100) ** 1.22
    const accel =
      (thrust - q * (0.056 + 0.00085 * f.pitch ** 2)) / mass -
      0.16 * clamp(1 - lift / (mass * gravity)) -
      f.brakePressure * profile.brakes * (c.wet ? 3.2 : 4.7)
    f.vz = f.parking ? 0 : Math.max(0, f.vz + dt * accel)
    f.vx =
      f.vz * Math.sin(f.heading * rad) + wind.cross * 0.027 * clamp(f.v / 130)
    f.groundSpeed = f.vz / kt
    f.z += f.vz * dt
    f.x += f.vx * dt
    if (Math.abs(f.x) > 25 || f.z > c.a.len) return fail('Runway excursion')
    if (f.v > 188) return fail('Rotation missed')
    if (f.t - (f.parkTime || 0) > 130) return fail('Departure timed out')
    if (f.parking) f.parkTime = f.t
    if (lift > mass * gravity * 1.015 && f.v >= 132) {
      f.rolling = false
      f.liftoff = f.z
      f.offTime = f.t
      f.h = 0.1
      f.vs = 0.95
      f.pitch = f.attitude - 9.5
    }
    return
  }
  const rudder = clamp(u.rudder || 0, -1, 1)
  f.gear = clamp(f.gear + clamp((u.gear ?? 1) - f.gear, -dt / 5, dt / 5))
  f.flaps = clamp(f.flaps + clamp((u.flaps ?? 1) - f.flaps, -dt / 8, dt / 8))
  if (f.ground) {
    f.roll = follow(f.roll, 0, 4)
    f.pitch = follow(f.pitch, 0, 2)
    f.power = follow(f.power, 0, 1.64)
    f.brakePressure = follow(f.brakePressure, u.brake ? 1 : 0, 4.5)
    f.reverse = follow(f.reverse, !c.sortie?.powerOut && u.brake && f.v > 52 ? 1 : 0, 2.25)
    f.heading = follow(f.heading, clamp(u.x + rudder, -1, 1) * 4, 1.96)
    const speed = f.v * kt,
      relative = speed + wind.head * kt
    f.x +=
      dt *
      (speed * Math.sin(f.heading * rad) + (wind.cross * 0.014 * speed) / 72)
    // Rolling resistance, spoiler drag, speed-limited reverse and wet tyre friction.
    const decel =
      0.51 +
      0.000108 * relative ** 2 +
      f.brakePressure * gravity * profile.brakes * (c.wet ? 0.135 : 0.202) +
      f.reverse * 0.38
    f.v = Math.max(0, (speed - decel * dt) / kt)
    f.groundSpeed = f.v
    f.z += dt * f.v * kt * Math.cos(f.heading * rad)
    if (Math.abs(f.x) > 25 || f.z > c.a.len) return fail('Runway excursion')
    if (f.v < 0.5) {
      f.v = 0
      f.done = true
    }
    return
  }
  const rho = c.real
      ? density(c, f.h)
      : densityAt((f.base ?? c.a.elev) * 0.3048 + f.h),
    rhoRatio = Math.sqrt(rho / 1.225)
  if (f.vx == null) {
    const tas = (f.v * kt) / rhoRatio
    f.vx = (wind.cross - (c.manual ? 0 : c.cross * 0.82)) * kt
    f.vz = Math.sqrt(tas ** 2 - (f.vx - wind.cross * kt) ** 2) - wind.head * kt
    f.vs = -f.vz * Math.tan(3 * rad)
  }
  // Wind changes the air-relative vector immediately. Inertia keeps ground velocity continuous.
  const ax = f.vx - wind.cross * kt,
    az = f.vz + wind.head * kt,
    ay = f.vs - wind.up
  const horizontal = Math.hypot(ax, az),
    V = Math.hypot(horizontal, ay)
  const track = Math.atan2(ax, az),
    gamma = Math.atan2(ay, horizontal)
  f.v = (V * rhoRatio) / kt
  const crab = -Math.asin(clamp((0.82 * c.cross * kt) / V, -0.6, 0.6))
  const bias = c.manual ? 0 : crab
  f.yaw = wrapHeading((track - bias) / rad)
  let bankDemand = c.manual || c.real
    ? u.x * 30
    : turnBank(f, u.x, dt, clamp(wrapHeading(u.x * 9.6 - f.yaw) * 2.46, -24, 24), 30)
  const turbulence = (wind.cross - c.cross) * 0.46 * Math.sin(f.t * 1.57)
  const authority = c.real
    ? clamp((f.v / f.perf.vr) ** 2, 0.28, 1.05) *
      clamp(1.35 - (f.alpha || 0) * 0.032, 0.48, 1)
    : 1
  // A rate-command roll controller should not integrate a passing gust
  // forever. Perturb the held attitude and wash the disturbance back out.
  if (c.real) {
    f.bankTrim = clamp(
      (f.bankTrim ?? f.roll) + dt * u.x * 22 * profile.roll * authority,
      -36,
      36,
    )
    const gust = gustStrength(c)
    const gustTilt =
      gust *
      (0.37 * Math.sin(2.13 * f.t + ((c.seed ?? 0) % 31)) +
        0.16 * Math.sin(3.77 * f.t))
    bankDemand = f.bankTrim + gustTilt
  }
  f.rollRate = follow(
    f.rollRate,
    c.real
      ? clamp((bankDemand - f.roll) * 5, -31, 31)
      : clamp((bankDemand + turbulence - f.roll) * 3.4 * profile.roll, -32, 32),
    7.2 * profile.roll,
  )
  f.roll = clamp(f.roll + dt * f.rollRate, -36, 36)
  f.power = follow(
    f.power,
    c.sortie?.powerOut ? 0 : u.throttle,
    (u.throttle > f.power ? 0.79 : 1.16) * profile.spool,
  )
  // Short pulls flare. Sustained back pressure can exceed the critical angle.
  f.pull =
    !f.ap && u.y > 0.8
      ? Math.min(4, (f.pull || 0) + dt)
      : Math.max(0, (f.pull || 0) - dt * 4)
  // Silent final starts with nose-down trim to preserve speed on the
  // unpowered descent. The pilot still controls pitch and flare.
  const pitchCommand =
    (c.sortie?.trim ?? 0) + clamp((f.pull - 1.3) / 2.2) * 15 +
    u.y * (c.manual || c.route ? 8 : 5.8) +
    (c.manual ? 0 : 9 * (1 - Math.cos(f.roll * rad)))
  const critical = 12.8 + 1.3 * f.flaps
  const separated = f.separation || 0
  // A separated wing loses pitch stability. Reduce the trim servo's
  // authority and model a nose drop, with room for a deliberate push.
  const drop = separated * (3.5 + 0.25 * clamp((f.alpha || 0) - critical, 0, 22))
  const servo = clamp((pitchCommand - f.pitch) * 2.7 * profile.roll, -8, 8)
  const rate = c.real
    ? u.y * 4.6 * profile.roll * authority
    : servo + separated * (4.6 * u.y - servo)
  // In assisted flight a deliberate forward push asks the pitch servo
  // to finish unloading. Realistic flight requires direct elevator input.
  f.unload = (c.real || !f.stall || u.y > 0.2)
    ? 0
    : clamp((f.unload || 0) + dt * clamp(-u.y - 0.12) * 4)
  const push = Math.min(0, u.y) * 5 * separated
  const assist = f.unload * clamp((f.alpha || 0) - critical + 6, 0, 6)
  f.pitchRate = follow(f.pitchRate, rate - drop + push - assist, 6)
  f.pitch = clamp(f.pitch + dt * f.pitchRate, -48, 32)
  const trimAngle = Math.atan2(
    -Math.max(25, horizontal - wind.head * kt) * 0.05241,
    horizontal,
  )
  const pitch = c.real
    ? f.pitch * rad
    : c.route
      ? (f.trim + f.pitch) * rad
      : c.takeoff
        ? (9.5 + clamp((f.v - 155) * 0.1, -3, 4) + f.pitch * 0.78) * rad
        : trimAngle + 5.4 * rad + f.pitch * rad
  f.attitude = pitch / rad
  f.alpha = (pitch - gamma) / rad
  if (c.real) yawResponse(f, track, horizontal, rudder, authority, dt)
  else {
    f.slip = follow(
      f.slip,
      c.manual ? rudder * 9 : (-crab / rad) * clamp(1 - f.h / 14),
      3.4,
    )
    f.heading = wrapHeading(track / rad + f.slip)
  }
  const bank = f.roll * rad
  const ground = clamp(1 - f.h / 15) ** 1.6
  // Once separated, the wing must unload several degrees below the
  // original critical angle before airflow can attach again. Lift and
  // drag use the same state as the warning and control response.
  const excess = f.alpha - critical
  const onset = clamp((excess + 0.15 + separated * 4.8) / 1.45)
  f.separation = follow(separated, onset, onset > separated ? 5.5 : 1.52)
  const liftCurve =
    (c.real ? 0.79 + 0.094 * 5.4 : trimCL) +
    0.094 * (Math.min(f.alpha, critical) - 5.4) -
    0.32 * (1 - f.flaps)
  const CL = clamp(
    liftCurve * (1 - 0.62 * f.separation) -
      0.025 * clamp(excess, 0, 13) +
      (c.real ? 0.08 : 0.213) * ground,
    -0.6,
    2.25,
  )
  const CD =
    0.039 +
    0.019 * f.gear +
    0.029 * f.flaps +
    0.047 * CL ** 2 * (1 - 0.36 * ground) +
    0.00036 * f.slip ** 2 +
    0.016 * clamp(excess, 0, 35) +
    0.24 * f.separation
  const qS = 0.5 * rho * V * V * area
  const lift = CL * qS,
    drag = CD * qS
  const thrust = c.sortie?.powerOut ? 0 : c.real
    ? rated(c, rho, V) * (f.power / 100) ** 1.5
    : c.takeoff && !c.route
      ? profile.thrust * 0.96444 * (f.power / 100) ** 1.22
      : Math.max(
          2000,
          trimDrag * ratio -
            mass * gravity * Math.sin(3 * rad) +
            (f.power - 48) * 1980 * ratio * boost,
        )
  const forces = c.real
    ? resolvedForces(f, thrust, lift, drag, qS, gamma)
    : null
  const forward = forces?.forward ?? (thrust - drag) / mass,
    normal = forces?.normal ?? (lift * Math.cos(bank)) / mass,
    lateral =
      forces?.lateral ??
      (lift * Math.sin(bank)) / mass + (c.manual ? rudder * 0.86 : 0)
  const along = forward * Math.cos(gamma) - normal * Math.sin(gamma)
  f.vx += dt * (along * Math.sin(track) + lateral * Math.cos(track))
  f.vz += dt * (along * Math.cos(track) - lateral * Math.sin(track))
  f.vs += dt * (normal * Math.cos(gamma) + forward * Math.sin(gamma) - gravity)
  f.x += dt * f.vx
  f.z += dt * f.vz
  f.h += dt * f.vs
  f.groundSpeed = Math.hypot(f.vz, f.vx) / kt
  if (c.real) {
    f.tas = V / kt
    f.loadFactor = (lift + thrust * Math.sin(f.alpha * rad)) / (mass * gravity)
  }
  const minimum = c.real
    ? Math.sqrt(
        (2 * mass * gravity) /
          (1.225 * area * maxLift(f.flaps) * Math.cos(bank)),
      ) / kt
    : (114 + 14 * (1 - f.flaps)) / Math.sqrt(Math.max(0.65, Math.cos(bank)))
  // The published 1g minimum is a warning reference. An unloaded wing can
  // still be attached below it. Entry and recovery depend on incidence.
  f.stall = f.separation > (f.stall ? 0.11 : 0.18)
  f.nearStall = f.alpha > critical - 2.4 || f.v < minimum + 6
  f.stallSpeed = minimum
  if (c.takeoff) {
    f.peak = Math.max(f.peak || 0, f.h)
    if (f.h <= 0) return fail(f.stall ? 'Stall' : 'Ground impact')
    if (f.h < (c.geo?.altitude(f.x, f.z) ?? 0) && c.geo.ground(f.x, f.z) !== 7)
      return fail('Terrain strike')
    if (!c.route && f.h >= 152.4) {
      f.done = true
      return
    }
    if (
      f.v > 230 ||
      f.v < 55 ||
      f.t - (f.parkTime || 0) > (c.route ? Infinity : 120)
    )
      return fail('Climb incomplete')
    return
  }
  // A turn through 90° has no runway-relative forward component. Keep
  // flying until actual terrain, airspeed or the local scenery boundary.
  if (f.v > 215 || f.v < 45 || Math.abs(f.x) > 6000 || f.z < -10500)
    return fail('Missed runway')

  if (f.t > (c.route ? Infinity : 130) || f.z > c.a.len)
    return fail('Missed runway')
  if (
    c.geo &&
    f.h > 0 &&
    f.h < c.geo.altitude(f.x, f.z) &&
    c.geo.ground(f.x, f.z) !== 7
  )
    return fail('Terrain strike')
  if (!c.geo && c.a.type === 'mountains' && Math.abs(f.x) > 340 + f.h * 1.6)
    return fail('Terrain strike')
  if (f.h > 0) return
  f.h = 0
  if (f.z < 0 || Math.abs(f.x) > 25)
    return fail(
      (
        c.geo
          ? c.geo.ground(f.x, f.z) === 7
          : ['coast', 'island'].includes(c.a.type) && f.z < -80
      )
        ? 'Water impact'
        : 'Off runway',
    )
  const impact = Math.abs(f.vs) * 196.85
  if (!f.contact)
    f.contact = {
      td: f.z,
      offset: f.x,
      sink: impact,
      bank: Math.abs(f.roll),
      speed: f.v,
    }
  if (c.real && Math.abs(f.heading) > 7) return fail('Excessive crab')
  if (f.gear < 0.99) return fail('Gear up')
  if (f.stall) return fail('Stall')
  if (impact > 1050) return fail('Hard impact')
  if (Math.abs(f.roll) > 15 || Math.abs(f.heading) > 12)
    return fail('Wing strike')
  if (impact > 750 && !f.bounce) {
    f.bounce = f.t
    f.vs = 3
    return
  }
  f.ground = true
  f.v = Math.max(0, f.groundSpeed)
  f.vs = 0
  f.touch = f.t
}
