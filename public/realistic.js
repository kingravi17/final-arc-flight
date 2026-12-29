import {width44} from './runways44.js'
import { airframe } from './fleet.js'
// Fictional performance envelope. SI units except for indicated speeds, altitude input and QNH.
const kt = 0.514444,
  g = 9.80665,
  rad = Math.PI / 180
const limit = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

export function density(c, h = 0) {
  const field = c.a.elev * 0.3048
  const pressure = c.qnh * 100 * (1 - (0.0065 * field) / 288.15) ** 5.256
  const t = 273.15 + c.temp
  return (pressure / (287.05 * t)) * (1 - (0.0065 * h) / t) ** 4.256
}
export function data(c) {
  const jet = airframe(c),
    mass = (jet.mass * c.load) / 100,
    area = jet.area
  const rho = density(c)
  const vs = (flap) =>
    Math.sqrt((2 * mass * g) / (1.225 * area * maxLift(flap, jet))) / kt
  const vr = 1.12 * vs(0.5),
    ref = 1.27 * vs(1)
  const da = (44330 * (1 - (rho / 1.225) ** (1 / 4.256))) / 0.3048
  return { mass, area, vr, ref, da }
}
export const maxLift = (flap, jet) =>
  0.47 + (jet?.flapLift ?? .32) * flap + (jet?.slope ?? .094) * (12.8 + 1.3 * flap)
export function rated(c, rho, trueSpeed = 0) {
  // Approximate ram drag on a turbofan at subsonic approach/climb speeds.
  const lapse = 1 - Math.min(0.25, 0.00145 * Math.max(0, trueSpeed))
  return airframe(c).thrust * (rho / 1.225) ** 0.78 * lapse
}
export function initial(c, gear = 0, approachHeight) {
  const jet = airframe(c), perf = data(c),
    { mass, area, vr, ref } = perf
  if (c.takeoff) return { perf, parking: true, flaps: 0, speedBug: vr }
  const h = approachHeight ?? 4850 * Math.tan(Math.PI / 60),
    rho = density(c, h)
  const tas = ref * kt * Math.sqrt(1.225 / rho)
  const vx = -c.cross * kt
  const path = Math.tan(Math.PI / 60)
  // Resolve total airspeed on a ground-referenced three-degree glide path.
  const head = c.head * kt
  const vz =
    (Math.sqrt(
      (1 + path * path) * (tas * tas - vx * vx) - path * path * head * head,
    ) -
      head) /
    (1 + path * path)
  const vs = -vz * path
  const gamma = Math.asin(vs / tas)
  const qS = 0.5 * rho * tas * tas * area
  // Balance thrust normal to the flight path as well as along it.
  // The second solution is an advisory only. The lever remains manual.
  const trimFor = wheels => {
    let cl = (mass * g * Math.cos(gamma)) / qS, thrust = 0, alpha = 0
    for (let i = 0; i < 4; i++) {
      alpha = (cl - .47 - jet.flapLift) / jet.slope
      thrust =
        (qS * (.068 + .019 * wheels + jet.induced * cl ** 2) + mass * g * Math.sin(gamma)) /
        Math.cos(alpha * rad)
      cl = (mass * g * Math.cos(gamma) - thrust * Math.sin(alpha * rad)) / qS
    }
    return {alpha,power:100 * (thrust / rated(c, rho, tas)) ** (1 / 1.5)}
  }
  const {alpha,power} = trimFor(gear)
  const pitch = gamma / rad + alpha
  return {
    perf,
    x: 0,
    h,
    v: ref,
    vx: 0,
    vz,
    vs,
    heading: Math.atan2(vx, vz + head) / rad,
    yawRate: 0,
    alpha,
    tas: tas / kt,
    loadFactor: 1,
    groundSpeed: vz / kt,
    pitch,
    attitude: pitch,
    power,
    gearPower: gear === 1 ? power : trimFor(1).power,
    speedBug: ref,
  }
}

// Both takeoff and landing resolve the wheel velocities in the body frame.
// Longitudinal braking and turning share a tyre friction budget. The ground
// may push up on the wheels, but cannot pull them down when lift exceeds weight.
export function runwayMotion(f, c, u, wind, dt) {
  const jet = airframe(c),
    { mass, area, vr } = f.perf
  const rho = density(c),
    weight = mass * g
  const follow = (a, b, k) => a + (b - a) * -Math.expm1(-k * dt)
  const head = wind.head * kt,
    cross = wind.cross * kt
  const departure = f.rolling,
    wet = c.wet
  const speed = Math.hypot(f.vx, f.vz)
  f.power = follow(
    f.power,
    f.fuelOut ? 0 : u.throttle,
    (u.throttle > f.power ? 0.87 : 1.45) * jet.spool,
  )
  f.brakePressure = follow(f.brakePressure, u.brake || f.parking ? 1 : 0, 4.5)
  const control = limit(u.x + (u.rudder || 0), -1, 1)
  const steering = control * (7 - 3 * limit(speed / 65, 0, 1))
  const steerAuthority = limit(speed / 5, 0, 1)
  // The tail weathercocks into crosswind as the wheels unload.
  const weathervane = limit(-cross * speed * speed * 0.000024, -1.8, 1.8)
  const oldHeading = f.heading
  f.heading = follow(f.heading, steering + weathervane, 2.45 * steerAuthority)
  f.yawRate = (f.heading - oldHeading) / dt
  const sin = Math.sin(f.heading * rad),
    cos = Math.cos(f.heading * rad)
  let forward = f.vz * cos + f.vx * sin
  const sideways = f.vx * cos - f.vz * sin
  const airflow = Math.max(0, forward + head * cos - cross * sin)
  const sideflow = sideways - cross * cos - head * sin
  const qS = 0.5 * rho * airflow * airflow * area
  const indicated = (airflow * Math.sqrt(rho / 1.225)) / kt
  f.tas = airflow / kt
  f.v = departure ? indicated : speed / kt
  if (departure) {
    f.flaps += limit((u.flaps ?? f.flaps) - f.flaps, -dt / 8, dt / 8)
    const rotation = limit((indicated - 85) / Math.max(vr - 85, 10), 0, 1)
    f.pitchRate = follow(
      f.pitchRate,
      limit((12 * limit(u.y, 0, 1) * rotation - f.pitch) * 1.7, -8, 6.8),
      7,
    )
  } else {
    f.roll = follow(f.roll, 0, 4)
    f.pitchRate = follow(f.pitchRate, -f.pitch * 1.7, 6)
    f.spoiler = follow(f.spoiler || 0, f.armed ? 1 : 0, 2.5)
    if (f.fuelOut || u.throttle > 3 || f.v <= 52) f.revOn = false
    f.reverse = follow(f.reverse, f.revOn ? 1 : 0, 2.25)
  }
  f.pitch = Math.max(0, f.pitch + dt * f.pitchRate)
  f.attitude = f.pitch
  f.alpha = f.pitch
  const dump = departure ? 0 : f.spoiler
  const cl =
    (0.47 + jet.flapLift * f.flaps + jet.slope * f.pitch + 0.08) * (1 - 0.87 * dump)
  const cd = 0.058 + 0.029 * f.flaps + jet.induced * cl * cl * 0.64 + 0.135 * dump
  const thrust =
    rated(c, rho, airflow) * ((f.power / 100) ** 1.5 - 0.24 * f.reverse)
  const support = qS * cl + thrust * Math.sin(f.pitch * rad)
  const normal = Math.max(0, weight - support)
  const speedFactor = limit(speed / 65, 0, 1)
  const mu =
    (wet ? 0.24 - 0.074 * speedFactor : 0.365 - 0.072 * speedFactor) *
    jet.brakes
  const grip = mu * normal
  const requestedBrake = grip * f.brakePressure
  // Anti-skid control leaves part of the contact patch available to steer.
  const sideLimit = Math.sqrt(
    Math.max(0, grip ** 2 - (0.9 * requestedBrake) ** 2),
  )
  const wheelForce = limit(-sideways * mass * 4.6, -sideLimit, sideLimit)
  const brake = Math.min(
    requestedBrake,
    Math.sqrt(Math.max(0, grip ** 2 - wheelForce ** 2)),
  )
  const airForce =
    -0.5 * rho * area * 0.55 * sideflow * Math.hypot(airflow, sideflow)
  const lateral = airForce + wheelForce
  const side =
    speed < 0.04 && Math.abs(airForce) <= sideLimit
      ? 0
      : sideways + (lateral * dt) / mass
  const net =
    thrust * Math.cos(f.pitch * rad) - qS * cd - 0.016 * normal - brake
  forward = Math.max(0, forward + (net * dt) / mass)
  f.vz = f.parking ? 0 : forward * cos - side * sin
  f.vx = f.parking ? 0 : forward * sin + side * cos
  f.groundSpeed = Math.hypot(f.vx, f.vz) / kt
  f.x += f.vx * dt
  f.z += f.vz * dt
  f.wheelLoad = normal / weight
  if (!departure) f.v = f.groundSpeed
  if (Math.abs(f.x) > width44(c.a)/2 || f.z > c.a.len) return 'Runway excursion'
  if (!departure) {
    if (f.groundSpeed < 0.5) {
      f.v = f.groundSpeed = f.vz = f.vx = 0
      f.done = true
    }
    return
  }
  if (f.v > 188) return 'Rotation missed'
  if (f.parking) f.parkTime = f.t
  if (f.fuelOut && f.groundSpeed < .5) {
    f.failed = 'Fuel exhausted before takeoff'
    f.done = true
    return
  }
  if (!f.parking && support > weight) {
    f.rolling = false
    f.liftoff = f.z
    f.offTime = f.t
    f.vs = (dt * (support - weight)) / mass
    f.h = f.vs * dt
    // Blend the rotation rate into the airborne pitch controller.
    f.pitchRate *= 0.35
  }
}

// Keep yaw inertia separate from air-relative track. A lateral gust changes
// sideslip immediately, while the body and ground velocity respond over time.
export function yawResponse(f, track, velocity, rudder, authority, dt) {
  const heading = f.heading * rad
  const beta = Math.atan2(Math.sin(heading - track), Math.cos(heading - track))
  const coordinated = (g * Math.tan(f.roll * rad)) / Math.max(velocity, 30)
  const command =
    coordinated / rad + (rudder * 9 - beta / rad) * 2.9 * authority
  const rate = f.yawRate ?? 0
  f.yawRate = rate + (limit(command, -22, 22) - rate) * -Math.expm1(-5.4 * dt)
  f.heading += dt * f.yawRate
  if (f.heading >= 180) f.heading -= 360
  if (f.heading < -180) f.heading += 360
  f.slip = limit(beta / rad + dt * f.yawRate, -30, 30)
}

// Resolve thrust on body axes, lift and drag on wind axes. The angular
// separation matters most at rotation and when thrust is applied in a slip.
export function resolvedForces(f, thrust, lift, drag, qS, gamma) {
  const bank = f.roll * rad,
    pitch = f.pitch * rad,
    beta = f.slip * rad
  const thrustAlong = thrust * Math.cos(pitch) * Math.cos(beta)
  const tangent =
    thrustAlong * Math.cos(gamma) + thrust * Math.sin(pitch) * Math.sin(gamma)
  const perpendicular =
    thrust * Math.sin(pitch) * Math.cos(gamma) - thrustAlong * Math.sin(gamma)
  const side = 0.55 * qS * Math.sin(beta)
  return {
    forward: (tangent - drag) / f.perf.mass,
    normal:
      (lift * Math.cos(bank) + perpendicular - side * Math.sin(bank)) /
      f.perf.mass,
    lateral:
      (lift * Math.sin(bank) +
        side * Math.cos(bank) +
        thrust * Math.cos(pitch) * Math.sin(beta)) /
      f.perf.mass,
  }
}

export function advisory(f, c, cue) {
  if (f.rolling) {
    if (f.flaps !== 0.5) return 'SET FLAPS 50'
    if (f.parking) return f.power < 85 ? 'SET TAKEOFF POWER' : 'RELEASE PARK'
    return f.v >= f.perf.vr ? 'ROTATE · 12°' : 'HOLD CENTRE'
  }
  if (f.ground)
    return f.lever > 3
      ? 'IDLE THRUST'
      : !f.armed
        ? 'DEPLOY SPLR'
        : !f.revOn && f.v > 52
          ? 'SELECT REV'
          : 'HOLD BRAKES'
  if (f.stall || f.shear || /TERRAIN|PULL UP|OBSTACLE|SINK|STALL|WIND SHEAR|BANK ANGLE/.test(cue)) return cue
  if (f.nearStall) return 'LOW SPEED'
  if (c.takeoff)
    return f.gear > 0.01 ? 'POSITIVE CLIMB · GEAR UP' : 'CLIMB TO 500 FT'
  if (f.gear < 1 - 1e-8) return 'GEAR NOT DOWN'
  if (f.h < 17 && f.h >= 9 && Math.abs(f.heading) > 7)
    return f.heading > 0 ? 'LEFT RUDDER' : 'RIGHT RUDDER'
  if (f.h < 9) return 'IDLE · FLARE'
  if (!f.armed) return 'ARM SPLR'
  if (!f.fuelOut && f.h>55 && f.z < -1500 && Math.abs(f.x)<250 &&
      f.power < f.gearPower-3 && f.v <= f.perf.ref+2 && !/ FT|MINIMUMS/.test(cue))
    return 'THRUST · '+Math.round(f.gearPower)+'%'
  return cue
}
