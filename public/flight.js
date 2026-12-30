import {arrival50, axis50, enter50, valleyStart54} from './leh50.js'
import {low46} from './low46.js'
import {offsets45} from './metroOffsets45.js'
import {metro45} from './metro45.js'
import {width44} from './runways44.js'
import {mappedWater44} from './water44.js'
import { carrierStart, carrierStep } from './carrier.js'
import { airframe, monitor } from './fleet.js'
import { collisionPose, buildingImpact } from './collision41.js'
import { fuelState, burnFuel } from './fuel34.js'
import { trackFlare } from './flare17.js'
import ports from './ports.js'
import {regionalWind} from './wind41.js'
import {design37} from './daily37.js'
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
export function daily(date = day(),draw38) {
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
  return design37({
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
  },draw38)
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
// Short lessons and existing scripted faults retain their authored setup.
export function manualRollout(c) {
  return !(c.flareDrill || c.deckDrill || c.sortie?.emergency ||
    c.sortie?.id === 'energy' || c.sortie?.powerOut)
}

function wheelsAtEntry(c) {
  if (c.early || c.sortie?.gearUp) return 0
  if (c.takeoff || c.flareDrill || c.sortie?.emergency || c.sortie?.id === 'energy') return 1
  return 0
}

// Off-course navigation is advisory. The intercept is fixed in airfield
// coordinates so the indicated turn always points back to a stable final.
export function runwayGuide(c,f) {
  const along = c.route && c.sector !== 2
    ? c.route.length - (f.s ?? f.z) : -f.z
  const forward = along - 3000
  const relative = Math.atan2(-f.x,forward)*180/Math.PI
  const course = f.course ?? c.a?.hdg ?? 0
  return {
    distance:Math.hypot(f.x,forward),
    bearing:(360+relative+course)%360,
    turn:wrapHeading(relative-(f.heading ?? 0)),
  }
}

// Begin unranked city exploration in trimmed, clean flight. Calculate the
// pitch for 1 g and solve the existing thrust law for steady cruise.
function cityEntry45(c,jet){
  const m=c.geo
  const centre=metro45(m),[east,forward]=offsets45[m.id]||[0,0]
  const x=centre.x+east,z=centre.z-640+forward
  const floor=m.altitude(x,z)
  const spare=({DXB:970,JFK:675,HKG:610,SIN:430,LHR:440,BLR:350,HYD:310,SFO:485,HND:460,SYD:470})[m.id]||405
  let h=floor+spare
  if(c.cityPass46&&low46[m.id]){
    h=floor+low46[m.id]
    for(let d=-130;d<=130;d+=65)for(let s=-50;s<=1900;s+=50)
      h=Math.max(h,m.altitude(x+d,z+s)+low46[m.id])
  }else for(let s=0;s<=2600;s+=175)h=Math.max(h,m.altitude(x,z+s)+spare*.8)
  const speed=jet.ref+28,Q=.5*1.225*(speed*kt)**2*jet.area
  const cl=jet.mass*gravity/Q
  const level=5.4+(cl-jet.trimCL+jet.flapLift)/jet.slope
  const drag=Q*(.039+jet.induced*cl*cl)
  const power=48+(drag-jet.trimDrag+jet.mass*gravity*Math.sin(3*rad))/(1980*jet.thrust/225000)
  const v=speed*kt*Math.sqrt(1.225/densityAt(c.a.elev*.3048+h))
  return {x,z,h,clearance:h-floor,v:speed,vx:c.cross*kt,vz:v-c.head*kt,vs:0,
    groundSpeed:v/kt-c.head,attitude:level,cityTrim45:level,power:clamp(power,12,96),flaps:0,gear:0}
}
export function start(c) {
  const jet = airframe(c)
  const valley = arrival50(c)
  const entry50 = valley ? valleyStart54(c) : null
  const state = {
    z: c.flareDrill ? -900 : -4550,
    x: c.offset ?? c.side * (c.hard ? 135 : 85),
    h: (c.flareDrill ? 1200 : 4850) * 0.0524,
    v: jet.ref,
    vs: -(jet.ref - c.head) * .514444 * .0524,
    roll: 0,
    pitch: 0,
    yaw: 0,
    t: 0,
    power: 48,
    gear: wheelsAtEntry(c),
    ...fuelState(c),
    flaps: c.early ? 0.5 : 1,
    slip: 0,
    headwind: c.head,
    rollRate: 0,
    pitchRate: 0,
    brakePressure: 0,
    reverse: 0,
    groundSpeed: jet.ref - c.head,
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
    ...(c.real ? initial(valley ? {...c, ...axis50(c)} : c, 0, valley ? entry50.h : undefined) : {}),
    ...(c.carrier ? carrierStart(c) : {}),
    ...(c.sortie?.initial ?? {}),
    ...(c.city45&&c.practice&&c.geo&&!c.real&&!c.takeoff?cityEntry45(c,jet):{}),
  }
  if (!valley) return state
  const rho = c.real ? density(c,entry50.h) : densityAt(c.a.elev*.3048+entry50.h)
  return enter50(state, c, rho)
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
// Each wing is trimmed at its own full-flap reference speed.
const kt = 0.514444,
  rad = Math.PI / 180,
  gravity = 9.80665
const densityAt = (h) => 1.225 * Math.exp(-Math.max(-400, h) / 9700)
const gustStrength = (c) => c.gust ?? Math.abs(c.cross) * 0.073 + 0.22
const windGradient = h => 0.72 + 0.28 * Math.pow(clamp(h / 105), 0.38)
export function windAt(c, h, z, t, x = 0) {
  const seed = (c.seed ?? 0) % 37,
    phase = seed + t * 0.31 + z * 0.0017
  const strength = gustStrength(c)
  const gradient = windGradient(h)
  const shear = (c.shear ? 1 : 0) * Math.exp(-(((z + 970) / 235) ** 2) - (x/380)**2)
  // A radial outflow produces a headwind gain before the downdraft and
  // a loss of headwind beyond it. Each component is sampled at the same point.
  const burst =
    c.real && c.shear ? ((-19 * (z + 970)) / 235) * shear : -shear * 13
  // Terrain boundary layer, deterministic gust field, vertical air and optional microburst.
  return regionalWind({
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
  },c,x,h,z,t,strength)
}
// Precision taps steer onto a parallel track. As the input persists, blend
// into proportional bank and progressively keep the new course on release.
// Never switch control laws at a heading boundary (including ±180°).
function ease01(n) {
  const a = clamp(n)
  return a * a * (3 - 2 * a)
}

export function turnBank(f, x, dt, correction, maxBank, captureTime = 1.2) {
  if (f.ap) {
    f.turnHold = f.retainCourse = f.rolloutCourse = 0
    return correction
  }
  const sign = Math.sign(x)
  if (!sign) {
    const keep = f.retainCourse || 0
    if (f.turnHold && keep > 0 && keep < 1) {
      // Estimate the residual turn while rolling out. Interpolating the
      // target (rather than the gain) prevents a delayed snap to runway.
      const lead = .42 * gravity * Math.tan(f.roll * rad) / (Math.max(60, f.v) * kt * rad)
      // Repeated taps are relative to the last retained heading. Scaling
      // the entire heading on every release steers back the wrong way.
      const baseline = f.rolloutCourse || 0
      f.rolloutCourse = wrapHeading(baseline + keep * wrapHeading(f.yaw + lead - baseline))
    }
    f.turnHold = 0
    if (!keep) return clamp(correction, -15, 15)
    if (keep === 1) return 0
    return clamp(wrapHeading(f.rolloutCourse - f.yaw) * 2.46, -15, 15)
  }
  const elapsed = dt + (Math.sign(f.turnHold) === sign ? Math.abs(f.turnHold) : 0)
  f.turnHold = sign * elapsed
  const blend = ease01((elapsed - 1.2) / .8)
  // A second steering command after a deliberate turn is still direct
  // control. Only an explicit NAV engagement restores course capture.
  f.retainCourse = Math.max(f.retainCourse || 0, ease01((elapsed - captureTime) / 1.25))
  const input = Math.abs(x)
  const demand = sign * Math.max(6 * input, sign * correction)
  const mix = Math.max(blend, f.retainCourse)
  // The outer part of the throw progressively gives access to steep turns.
  const extra = (maxBank - 30) * ease01((elapsed - 3.25) / 1.85) * input ** 2
  return demand + mix * ((30 + extra) * x - demand)
}

export function wrapHeading(degrees) {
  return degrees - 360 * Math.floor((degrees + 180) / 360)
}

export function step(f, c, u, dt) {
  if (f.done || !(dt > 0)) return
  if (c.carrier) return carrierStep(f, c, u, dt)
  if(c.hudson)return c.sortie.advance(f,c,u,dt,windAt(c,f.h,f.z,f.t,f.x))
  burnFuel(f,c,dt)
  const last = f.v
  if (c.flareDrill) trackFlare(f, u.y, dt)
  physics(f, c, u, dt)
  f.fan = ((f.fan || 0) + dt * (2 + f.power * 0.52)) % (2 * Math.PI)
  const decay = c.real ? 0.94 ** (60 * dt) : 0.94
  const gain = c.real ? 1 - decay : 0.06
  f.accel = (f.accel || 0) * decay + (gain * (f.v - last)) / dt
  if (f.buildingHit) return
  if (c.practice) monitor(f, c, true)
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
    area = f.perf?.area ?? profile.area
  const boost = profile.thrust / 225000 / ratio
  if (f.done) return
  f.t += dt
  const fail = (why) => {
    f.crash = why
    f.done = true
  }
  const follow = (a, b, k) => a + (b - a) * (1 - Math.exp(-k * dt))
  const wind = windAt(c, f.h, f.z, f.t, f.x)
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
    f.power = follow(f.power, f.fuelOut ? 0 : u.throttle, 0.87 * profile.spool)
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
      clamp(u.y, 0, 1) * 12 * clamp((f.v - 85) / (profile.vr - 87)),
      1.28,
    )
    f.attitude = f.pitch
    const q = 0.5 * rho * tas ** 2 * area
    f.flaps += clamp((u.flaps ?? f.flaps) - f.flaps, -dt / 8, dt / 8)
    const lift = q * (0.48 + profile.flapLift * f.flaps + (profile.slope + .002) * f.pitch)
    const thrust = profile.thrust * (f.power / 100) ** 1.22
    const accel =
      (thrust - q * (0.0415 + 0.029 * f.flaps + 0.00085 * f.pitch ** 2)) / mass -
      0.16 * clamp(1 - lift / (mass * gravity)) -
      f.brakePressure * profile.brakes * (c.wet ? 3.2 : 4.7)
    f.vz = f.parking ? 0 : Math.max(0, f.vz + dt * accel)
    f.vx =
      f.vz * Math.sin(f.heading * rad) + wind.cross * 0.027 * clamp(f.v / 130)
    f.groundSpeed = f.vz / kt
    f.z += f.vz * dt
    f.x += f.vx * dt
    if (Math.abs(f.x) > width44(c.a)/2 || f.z > c.a.len) return fail('Runway excursion')
    if (f.v > profile.vr + 52) return fail(f.rejectAt32 ? 'Abort missed' : 'Rotation missed')
    if (f.fuelOut && f.groundSpeed < .5) {
      f.failed = 'Fuel exhausted before takeoff'
      f.done = true
      return
    }
    if (f.parking) f.parkTime = f.t
    if (lift > mass * gravity * 1.015 && f.v >= profile.vr - 4) {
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
  const rejected = c.sortie?.id === 'reject' && f.liftoff != null
  if (c.sortie?.moveGear) c.sortie.moveGear(f, u, dt)
  else if (!f.ground && (!f.contact || rejected)) f.gear = clamp(f.gear + clamp((u.gear ?? f.gear) - f.gear, -dt / 5, dt / 5))
  if (c.sortie?.moveFlaps) c.sortie.moveFlaps(f,u,dt)
  else f.flaps = clamp(f.flaps + clamp((u.flaps ?? 1) - f.flaps, -dt / 8, dt / 8))
  if (f.ground) {
    f.roll = follow(f.roll, 0, 4)
    f.pitch = follow(f.pitch, 0, 2)
    f.attitude = follow(f.attitude ?? f.pitch, 0, 2)
    // The lever stays live. Propulsive force opposes deceleration until
    // the pilot reduces thrust. Wheel braking alone never reverses an engine
    // with an open throttle.
    const lever = manualRollout(c) && !f.fuelOut ? clamp(u.throttle, 0, 100) : 0
    f.power = follow(f.power, lever, lever > f.power ? .87*profile.spool : 1.64)
    f.brakePressure = follow(f.brakePressure, u.brake ? 1 : 0, 4.5)
    if (!c.sortie?.groundForce) f.reverse = follow(f.reverse, !f.fuelOut && !c.sortie?.powerOut && lever<=3 && u.brake && f.v > 52 ? 1 : 0, 2.25)
    f.heading = follow(f.heading, clamp(u.x + rudder, -1, 1) * 4, 1.96)
    const speed = f.v * kt,
      relative = speed + wind.head * kt
    f.vx = speed * (Math.sin(f.heading * rad) + wind.cross * 0.014 / 72)
    f.x += dt * f.vx
    // Rolling resistance, spoiler drag, speed-limited reverse and wet tyre friction.
    const decel = c.sortie?.groundForce?.(f,dt,relative,profile) ?? (
      0.51 +
      0.000108 * relative ** 2 +
      f.brakePressure * gravity * profile.brakes * (f.grip32 ?? 1) * (f.surfaceGrip33 ?? 1) * (c.wet ? 0.135 : 0.202) +
      f.reverse * 0.38 -
      (manualRollout(c) ? profile.thrust / mass * (f.power / 100) ** 1.5 : 0))
    f.v = Math.max(0, (speed - decel * dt) / kt)
    f.groundSpeed = f.v
    f.vz = f.v * kt * Math.cos(f.heading * rad)
    f.z += dt * f.vz
    if (Math.abs(f.x) > width44(c.a)/2 || f.z > c.a.len) return fail('Runway excursion')
    if (f.v < 0.5) {
      f.groundSpeed = f.vx = f.vz = f.v = 0
      f.done = true
    }
    return
  }
  const pose = collisionPose(f,c)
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
  // Follow the same boundary-layer taper as the wind field. Correcting
  // for the full wind at altitude all the way to the wheels over-crabbed.
  const crab = -Math.asin(clamp((0.82 * c.cross * windGradient(f.h) * kt) / Math.max(1,V), -0.6, 0.6))
  const bias = c.manual ? 0 : crab
  f.yaw = wrapHeading((track - bias) / rad)
  let bankDemand = c.manual || c.real
    ? u.x * (30 + 16 * u.x ** 2)
    : turnBank(f, u.x, dt, clamp(wrapHeading(u.x * 9.6 + (f.ap ? 0 : f.rolloutCourse || 0) - f.yaw) * 2.46, -24, 24),
        42, c.sortie?.drop ? 3.85 : c.gates ? 2.65 : 1.2)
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
      -50,
      50,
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
  f.roll = clamp(f.roll + dt * f.rollRate, -53, 53)
  f.power = follow(
    f.power,
    f.fuelOut || c.sortie?.powerOut ? 0 : u.throttle,
    (u.throttle > f.power ? 0.79 : 1.16) * profile.spool,
  )
  // Short pulls flare. Sustained back pressure can exceed the critical angle.
  // Blend the extra pull over the outer quarter of the stick. A one-pixel
  // input change should never arm a full elevator command.
  const pull = f.ap ? 0 : ease01((u.y - .75) / .25)
  f.pull = clamp((f.pull || 0) + dt * (pull ? 1 : -4), 0, 4)
  f.backPressure = follow(f.backPressure ?? pull, pull, 8)
  // Silent final starts with nose-down trim to preserve speed on the
  // unpowered descent. The pilot still controls pitch and flare.
  const pitchCommand =
    (c.sortie?.trim ?? 0) + clamp((f.pull - 1.3) / 2.2) * 15 * f.backPressure +
    u.y * (c.manual || c.route ? 8 : 5.8) +
    (c.manual ? 0 : Math.min(5.2, (9 + 4 * ease01((Math.abs(f.roll) - 26) / 16)) *
      (1 / Math.cos(f.roll * rad) - 1)))
  const critical = 12.8 + 1.3 * f.flaps
  const separated = f.separation || 0
  // A separated wing loses pitch stability. Reduce the trim servo's
  // authority and model a nose drop, with room for a deliberate push.
  const drop = separated * (3.5 + 0.25 * clamp((f.alpha || 0) - critical, 0, 22))
  const servo = clamp((pitchCommand - f.pitch) * 2.7 * profile.pitch, -8, 8)
  const rate = c.real
    ? u.y * 4.6 * profile.pitch * authority
    : servo + separated * (4.6 * u.y - servo)
  // In assisted flight a deliberate forward push asks the pitch servo
  // to finish unloading. Realistic flight requires direct elevator input.
  f.unload = (c.real || !f.stall || u.y > 0.2)
    ? 0
    : clamp((f.unload || 0) + dt * clamp(-u.y - 0.12) * 4)
  const push = Math.min(0, u.y) * 5 * separated
  const assist = f.unload * clamp((f.alpha || 0) - critical + 6, 0, 6)
  f.pitchRate = follow(f.pitchRate, rate - drop + push - assist, 6 * profile.pitch)
  f.pitch = clamp(f.pitch + dt * f.pitchRate, -48, 32)
  const trimAngle = Math.atan2(
    -Math.max(25, horizontal - wind.head * kt) * 0.05241,
    horizontal,
  )
  const pitch = c.real
    ? f.pitch * rad
    : c.route
      ? (f.trim + f.pitch) * rad
      : c.takeoff || rejected
        ? (9.5 + clamp((f.v - profile.ref - 15) * 0.1, -3, 4) + f.pitch * 0.78) * rad
        : f.cityTrim45!=null && f.gear<1
          ? (f.cityTrim45*(1-f.gear)+f.gear*(trimAngle/rad+5.4)+f.pitch)*rad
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
  const diverted = Math.abs(f.x)>550 || f.z< -5300 || f.z>c.a.len+80
  const heightAGL = diverted ? f.clearance ?? f.h : f.h
  const ground = clamp(1 - heightAGL / 15) ** 1.6
  // Once separated, the wing must unload several degrees below the
  // original critical angle before airflow can attach again. Lift and
  // drag use the same state as the warning and control response.
  const excess = f.alpha - critical
  const onset = clamp((excess + 0.15 + separated * 4.8) / 1.45)
  f.separation = follow(separated, onset, onset > separated ? 5.5 : 1.52)
  const liftCurve =
    (c.real ? 0.47 + profile.flapLift + profile.slope * 5.4 : profile.trimCL) +
    profile.slope * (Math.min(f.alpha, critical) - 5.4) -
    profile.flapLift * (1 - f.flaps)
  const CL = clamp(
    liftCurve * (1 - 0.62 * f.separation) -
      0.025 * clamp(excess, 0, 13) +
      (c.real ? 0.08 : profile.groundLift) * ground,
    -0.6,
    2.25,
  )
  const CD =
    0.039 +
    0.019 * f.gear +
    0.029 * f.flaps +
    profile.induced * CL ** 2 * (1 - 0.36 * ground) +
    0.00036 * f.slip ** 2 +
    0.016 * clamp(excess, 0, 35) +
    0.24 * f.separation
  const qS = 0.5 * rho * V * V * area
  const lift = CL * qS,
    drag = CD * qS
  const indicatedThrust = f.fuelOut || c.sortie?.powerOut ? 0 : c.real
    ? rated(c, rho, V) * (f.power / 100) ** 1.5
    : (c.takeoff || rejected) && !c.route
      ? profile.thrust * 0.96444 * (f.power / 100) ** 1.22
      : Math.max(
          2000,
          profile.trimDrag -
            mass * gravity * Math.sin(3 * rad) +
            (f.power - 48) * 1980 * ratio * boost,
        )
  // The assisted 48% approach detent is speed-trimmed for landing.
  // Compensate for the absent gear drag until the wheels extend, fading
  // out off the detent. Manual/realistic modes retain raw gear drag.
  const trimAssist = c.real || c.manual || c.route || c.takeoff || c.sortie || f.cityTrim45!=null ? 0 :
    clamp(1 - Math.abs(f.power - 48) / 9)
  const trimReduction = trimAssist * (1 - f.gear) * .019 * qS
  const thrust = Math.max(0, indicatedThrust - trimReduction) * (f.thrustScale32 ?? 1)
  const forces = c.real
    ? resolvedForces(f, thrust, lift, drag, qS, gamma)
    : null
  const forward = forces?.forward ?? (thrust - drag) / mass,
    normal = forces?.normal ?? (lift * Math.cos(bank)) / mass,
    lateral =
      forces?.lateral ??
      (lift * Math.sin(bank)) / mass + (c.manual ? rudder * 0.86 : 0) + (f.sideForce32 || 0)
  const along = forward * Math.cos(gamma) - normal * Math.sin(gamma)
  f.vx += dt * (along * Math.sin(track) + lateral * Math.cos(track))
  f.vz += dt * (along * Math.cos(track) - lateral * Math.sin(track))
  f.vs += dt * (normal * Math.cos(gamma) + forward * Math.sin(gamma) - gravity)
  f.x += dt * f.vx
  f.z += dt * f.vz
  f.h += dt * f.vs
  f.groundSpeed = Math.hypot(f.vz, f.vx) / kt
  if (buildingImpact(f,pose,profile)) return
  if (c.real) {
    f.tas = V / kt
    f.loadFactor = (lift + thrust * Math.sin(f.alpha * rad)) / (mass * gravity)
  }
  const minimum = c.real
    ? Math.sqrt(
        (2 * mass * gravity) /
          (1.225 * area * maxLift(f.flaps, profile) * Math.cos(bank)),
      ) / kt
    : (profile.stall + 14 * (1 - f.flaps)) / Math.sqrt(Math.max(0.5, Math.cos(bank)))
  // The published 1g minimum is a warning reference. An unloaded wing can
  // still be attached below it. Entry and recovery depend on incidence.
  f.stall = f.separation > (f.stall ? 0.11 : 0.18)
  f.nearStall = f.alpha > critical - 2.4 || f.v < minimum + 6
  f.stallSpeed = minimum
  // Use runway datum over the strip and actual terrain on a diversion.
  // Leaving an elevated airport can put a jet below runway height without
  // hitting anything. The same rule applies after a rejected landing.
  const outside = f.z < 0 || f.z > c.a.len || Math.abs(f.x) > width44(c.a)/2
  const urbanWater=outside&&c.geo?.stream45?.water(f.x,f.z)
  const water = outside && (c.geo ? c.geo.ground?.(f.x,f.z) === 7 :
    ['coast','island'].includes(c.a.type) && f.z < -80)
  // A surveyed inland lake sits on the terrain, even where the old
  // cover grid marks it as water. Only the open sea uses sea-level datum.
  const sea = urbanWater===undefined && water && (!c.geo?.twin44 || c.a.type==='coast' || c.a.type==='island')
  const floor = !outside || !c.geo ? 0 : sea ? -c.a.elev*.3048 :
    c.geo.altitude(f.x,f.z)
  if (diverted || f.clearance != null) f.clearance = Math.max(0,f.h-floor)
  if (outside && f.h <= floor) {
    f.h = floor
    if (urbanWater ?? mappedWater44(c.geo,c.a,f.x,f.z) ?? water) return fail('Water impact')
    if (floor > 0) return fail('Terrain strike')
    if (!c.takeoff && !rejected) return fail('Off runway')
  }
  if (c.takeoff || rejected) {
    f.peak = Math.max(f.peak || 0, f.h)
    if (f.h <= floor) return fail(f.stall ? 'Stall' : 'Ground impact')
    if (!c.route && !rejected && f.h >= 152.4) f.done = true
    return
  }
  if (f.h > floor) return
  // Arriving below a raised runway is an embankment strike, even if the
  // aircraft cleared water below the threshold on the preceding step.
  if (f.h < -Math.abs(f.vs)*dt-.25) return fail('Terrain strike')
  f.h = 0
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
  if (f.gear < 1 - 1e-8) return fail('Gear up')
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
