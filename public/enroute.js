import {collisionPose, buildingImpact} from './collision41.js'
import { burnFuel } from './fuel34.js'
import { airframe } from './fleet.js'
import { clamp, windAt, turnBank, wrapHeading } from './flight.js'
const kt = 0.514444,
  rad = Math.PI / 180
export const departureSpeed = (profile) => profile.ref + 25
// Reduced-order cruise model. Indicated speed is converted to true speed at
// pressure altitude. Wind changes ground track without changing commanded IAS.
export function enroute(f, c, u, dt) {
  burnFuel(f,c,dt)
  const profile = airframe(c)
  const pose = collisionPose(f,c)
  const d = f.d,
    s = f.s,
    r = c.route,
    alt = f.h
  const climb = r.from.elev * 0.3048 + 500 + (s - 5000) * 0.078
  const descent = r.to.elev * 0.3048 + (d + 300) * 0.0524
  const target = Math.min(r.cruise, climb, descent)
  const phase =
    target === descent ? 'DESCENT' : target === climb ? 'CLIMB' : 'CRUISE'
  const slope = phase === 'CLIMB' ? 0.078 : phase === 'DESCENT' ? -0.0524 : 0
  // Retain the pilot's cruise selection. Limit it by the speed the aircraft
  // can reach after departure or shed before the stabilised final.
  const selected = 240 + (f.selected || 25)
  const speed = Math.min(
    selected,
    departureSpeed(profile) + Math.max(0, s - 5000) * 0.002,
    profile.ref + Math.max(0, d - 9300) * 0.0024,
  )
  const wind = windAt(c, alt, f.z, f.t, f.x)
  const delta = (a, b, max) => a + clamp(b - a, -max * dt, max * dt)
  const follow = (a, b, k) => a + (b - a) * (1 - Math.exp(-k * dt))
  const desired = clamp(slope * f.vz + 0.11 * (target - alt), -16, 21)
  // Wind-corrected angular error allows NAV to recapture even if the
  // aircraft is outbound with almost zero cross-track velocity.
  const before = Math.max(25, f.v * kt * Math.exp(alt / 19400))
  const targetVx = f.ap
    ? clamp(-f.x * 0.045, -40, 40)
    : u.x * Math.min(38, before * Math.sin(12 * rad))
  const intercept = Math.asin(clamp((targetVx - wind.cross * kt) / before, -0.94, 0.94))
  const error = wrapHeading(intercept / rad - f.heading) * rad
  const capture = clamp(error * before * 3.15, -25, 25)
  const bank = turnBank(f, u.x, dt, capture, 30)
  const response = 0.085 * (profile.thrust / profile.mass) / (225000 / 54000)
  const addedDrag =
    (f.gear * 0.3 + f.flaps * 0.45) * (f.v / (profile.ref + 5)) ** 2
  if (f.ap) {
    // Compensate for actual extension as the gear and flaps travel. Waiting
    // for a speed error alone leaves the aircraft below VREF on final.
    const feed = 46 + desired * 1.65 + addedDrag / response
    u.throttle = clamp(feed + (speed - f.v) * 4, 0, 100)
    u.y = clamp((desired - f.vs) * 0.16, -1, 1)
    u.x = bank / 25
  }
  f.power = follow(f.power, f.fuelOut ? 0 : u.throttle, 0.85 * profile.spool)
  const prevRoll = f.roll
  f.roll = follow(f.roll, bank, 1.65 * profile.roll)
  f.rollRate = (f.roll - prevRoll) / dt
  // Limit changes in vertical speed and attitude instead of applying an
  // instantaneous pitch change on a stick reversal or an AP handoff.
  // In an unpowered glide the aeroplane has to trade altitude for
  // airspeed. Pitching up slows it down instead of granting free height.
  const unpoweredSink = -before / 15.5 - addedDrag * 2.8
  const stickVS = clamp((f.fuelOut ? unpoweredSink : slope * f.vz) + u.y * 26, -35, 30)
  const requestedVS = f.ap
    ? desired
    : Math.min(stickVS, Math.max(0, (13200 - alt) * 0.08))
  // A stalled wing loses support progressively, including under a
  // neutral stick. The cruise integrator still carries vertical inertia
  // through the break and recovery, even when NAV takes control.
  const separated = f.separation || 0
  const sink = Math.min(-20 - 7 * clamp(u.y), requestedVS)
  const climbVS = requestedVS + separated * (sink - requestedVS)
  const nextVS = delta(f.vs, follow(f.vs, climbVS, 0.8), 6.5)
  const verticalG = (nextVS - f.vs) / (9.81 * dt)
  f.vs = nextVS
  const acceleration = f.fuelOut
    ? addedDrag + 9.81 * (unpoweredSink - f.vs) / before / kt
    : (f.power - 46 - f.vs * 1.65) * response
  // The pilot can unload before full reattachment. Reducing incidence
  // cuts the drag penalty, letting descent and thrust restore energy.
  const unloading = f.ap ? 1 : clamp(-u.y * 1.6)
  f.accel = clamp(acceleration - addedDrag, -3, 3.2) -
    separated * (2.5 + 0.7 * clamp(u.y) - 1.75 * unloading)
  f.v = clamp(f.v + dt * f.accel, 60, 365)
  const tas = f.v * kt * Math.exp(alt / 19400)
  // Integrate heading as an angle. Reconstructing it from the previous frame's
  // lateral speed and the new TAS also steers the plane when thrust changes.
  const airHeading = f.heading * rad +
    (9.81 * Math.tan((prevRoll + f.roll) * 0.5 * rad) * dt) / tas
  f.vx = tas * Math.sin(airHeading) + wind.cross * kt
  f.vz = tas * Math.cos(airHeading) - wind.head * kt
  f.groundSpeed = Math.hypot(f.vx, f.vz) / kt
  f.heading = wrapHeading(airHeading / rad)
  f.yaw = wrapHeading(
    f.heading + Math.asin(clamp((0.82 * c.cross * kt) / tas, -0.6, 0.6)) / rad,
  )
  f.wind = wind.cross
  f.headwind = wind.head
  f.updraft = wind.up
  f.shear = wind.shear
  f.tas = tas / kt
  const load = 1 / Math.max(0.68, Math.cos(f.roll * rad))
  f.stallSpeed = (profile.stall + 14 * (1 - f.flaps)) * Math.sqrt(load)
  const slow = clamp((f.stallSpeed + 28 - f.v) / 28)
  // With full flap the trimmed incidence at VREF matches the terminal wing.
  const equilibrium = Math.min(
    20,
    2.1 + (4.5 - 1.2 * f.flaps) * load * (profile.ref / f.v) ** 2 + 6 * slow ** 2,
  )
  const gamma = Math.atan2(f.vs - wind.up, tas) / rad
  const elevator = f.ap ? 0 : 4 * verticalG + slow * (u.y < 0 ? 7 : 2) * u.y
  const pitch = gamma + equilibrium + elevator
  const initial = f.attitude ?? pitch
  f.attitude = delta(initial, follow(initial, pitch, 3.5), 8)
  f.alpha = f.attitude - gamma
  f.nearStall = f.v < f.stallSpeed + 8 || f.alpha > 11.4
  const broken = f.v < f.stallSpeed || f.alpha > 13.7
  const unloaded = f.v > f.stallSpeed + 5 && f.alpha < 11.3
  const detached = broken || (f.stall && !unloaded)
  f.separation = follow(separated, detached ? 1 : 0, detached ? 4.5 : 1.7)
  f.stall = broken || f.separation > 0.12
  f.pitchRate = (f.attitude - initial) / dt
  f.fan = ((f.fan || 0) + dt * (2 + f.power * 0.52)) % (2 * Math.PI)
  f.x += f.vx * dt
  f.z += f.vz * dt
  f.h += f.vs * dt
  f.t += dt
  const floor = c.geo.altitude(f.x, f.z)
  // First detent, gear, then landing flap. A manual lever selection takes
  // precedence independently of the other lever until AP is re-engaged.
  const aboveRef = f.v - profile.ref
  const flap =
    d < 12200 && aboveRef < 20 ? 1 : d < 20500 && aboveRef < 35 ? 0.5 : 0
  u.flaps = f.selectedFlaps ?? flap
  u.gear = f.selectedGear ?? (f.ap && !c.mission && d < 14500 && aboveRef < 25 ? 1 : 0)
  f.flaps = delta(f.flaps, u.flaps, 0.125)
  f.gear = delta(f.gear, u.gear, 0.2)
  Object.assign(f, {
    phase,
    goal: target,
    speedBug: speed,
    clearance: f.h - floor,
  })
  if (buildingImpact(f,pose,profile)) {
    f.s=f.z+5000
    f.d=r.length-f.s
    f.clearance=f.h-c.geo.altitude(f.x,f.z)
    return
  }
  if (f.h <= floor) {
    f.done = true
    f.crash = c.geo.ground(f.x, f.z) === 7 ? 'Water impact' : 'Terrain strike'
  }
}
