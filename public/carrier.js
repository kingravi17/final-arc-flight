import { fuelState, burnFuel } from './fuel34.js'
import { envelope25 } from './aero25.js'

// Fictional naval jet. Integrate in a frame translating with the ship.
// Metres, seconds and degrees, except instrument speeds (knots) and sink (ft/min).
const kt = 0.514444, rad = Math.PI / 180, g = 9.80665
const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n))
const wrap = angle => angle - 360 * Math.floor((angle + 180) / 360)
const follow = (current, target, rate, dt) =>
  current + (target - current) * -Math.expm1(-rate * dt)

export const shipKnots = 24
export const wires = Object.freeze([52, 65, 78, 91])
// Shared planform with the artwork. Beyond the wires the landing lane
// runs off the angled port side, short of the ship's absolute bow.
export const deckOutline = [
  [-18, 0], [25, 0], [36, 22], [36, 54], [42, 58], [42, 183],
  [46, 195], [46, 274], [40, 300], [11, 300], [6, 271], [2, 233],
  [-13, 193], [-20, 175], [-20, 111], [-26, 100], [-26, 51], [-18, 39],
]
export function overDeck(x, z) {
  if (z < 0 || z >= 300 || x < -26 || x > 46) return false
  let inside = false
  for (let i = 0, j = deckOutline.length - 1; i < deckOutline.length; j = i++) {
    const [a, b] = deckOutline[i], [c, d] = deckOutline[j]
    if ((b > z) !== (d > z) && x < a + (c - a) * (z - b) / (d - b)) inside = !inside
  }
  return inside
}
const hookArm = 4, aim = 70, glide = Math.tan(3.5 * rad)
const mass = 15100, area = 46, ref = 145, trimPower = 57, incidence = 8.5
const qRef = 0.5 * 1.225 * area * (ref * kt) ** 2
const rollGain = 4.75, rollServo = 4.2

// The sea is a deterministic superposition of swell and a shorter wind
// wave. The deck is a rigid plane. Outside its edges, hold the nearest
// pitch/roll displacement so altitude display does not diverge at distance.
const roughness = c => c?.vis === 'Storm' ? 1 : c?.vis === 'Haze' ? 0.42 : 0
export function deckRoll(t, c) {
  const sea = roughness(c)
  return sea ? sea * (1.81 * Math.sin(.57*t-.73) + .53 * Math.sin(.97*t+.42)) : 0
}
function pitchRise(t, sea) {
  return .45 * Math.sin(.68*t + .5) + sea * (1.05 * Math.sin(.54*t + .03) + .24 * Math.sin(1.1*t))
}
export function deckHeight(t, z, c, x=0) {
  const sea = roughness(c)
  const heave = .45 * Math.sin(.81*t) + .15 * Math.sin(1.43*t)
    + sea * (.79 * Math.sin(.59*t + .2) + .28 * Math.sin(1.07*t - 2.7))
  return heave + pitchRise(t, sea) * clamp((z-150)/150, -1, 1)
    - Math.tan(deckRoll(t, c) * rad) * clamp(x, -26, 46)
}
function deckMotion(f,c) {
  f.deckRoll = deckRoll(f.t,c)
  f.deckPitch = Math.atan(pitchRise(f.t, f.sea)/150) / rad
  f.deck = deckHeight(f.t,f.z,c,f.x)
}

export function carrierStart(c) {
  const head = (shipKnots + (c.head ?? 4)) * kt
  const cross = (c.cross ?? 5) * kt
  // Solve for a constant IAS and a deck-referenced 3.5° approach together.
  const k = 1 + glide ** 2
  const vz = (Math.sqrt(k * ((ref * kt) ** 2 - cross ** 2) - (head * glide) ** 2) - head) / k
  const vs = -vz * glide
  const gamma = Math.asin(vs / (ref * kt))
  const crab = Math.atan2(-cross, vz + head) / rad
  const cl = mass * g * Math.cos(gamma) / qRef
  const thrust = qRef * (0.117 + 0.092 * cl ** 2) + mass * g * Math.sin(gamma)
  const attitude = incidence + gamma / rad
  const z = -3500, h = (aim - z) * glide
  const sea = roughness(c)
  const deck = deckHeight(0,z,c,c.offset ?? -18)
  const f = {
    lineCue: Math.abs(c.offset ?? -18) > 4.5 ? -Math.sign(c.offset ?? -18) : 0,
    t: 0, x: c.offset ?? -18, z, h, vx: 0, vz, vs,
    v: ref, airspeed: ref, groundSpeed: vz / kt, throttle: trimPower, power: trimPower,
    wind: cross / kt, headwind: head / kt, heading: crab, crab, yaw: 0, slip: 0,
    roll: 0, rollRate: 0, pitch: 0, pitchRate: 0, attitude, alpha: incidence,
    trimPitch: attitude, trimLift: cl, trimThrust: thrust, stallSpeed: 116,
    // Deck lessons enter mid-approach with the aircraft already configured.
    ...fuelState(c),
    gear: c.carrier && !c.deckDrill ? 0 : 1, flaps: 1, hook: true, wire: 0, ground: false, rolling: false,
    sea, deck, deckPitch: Math.atan(pitchRise(0,sea)/150) / rad, deckRoll: deckRoll(0,c),
    clearance: h - deck, glideError: 0, rudder: 0, trim: 0, spoiler: 0,
    turbulence: 0, shear: false, gustTorque: 0, lateralG: 0, dragBrake: 0,
    lastSteer: -10, pathCue: 0, pathCheck: 0, flightPath: gamma / rad,
    directBank:!!c.directBank && (!c.deckDrill||c.deckDrill.stage==='direct'),
    loadFactor: Math.cos(gamma), bankTime: 0, freeTurn: false, turnBlend: 0,
    energyHeight: h + (ref * kt) ** 2 / (2*g),
    deckBearing: Math.atan2(-(c.offset ?? -18), aim-z)/rad,
    accel: 0, brakePressure: 0, reverse: 0, bounce: 0,
    stall: false, separation: 0, bolter: false, pull: 0, done: false,
  }
  return c.deckDrill && c.deckDrill.stage!=='direct' ? joinPractice(f,c) : f
}

// Start from a real integrated flight, rather than teleporting a fresh jet
// to a synthetic waypoint. Keep engine state, roll inertia, gust timing,
// atmospheric motion and ship phase intact. No input is injected after entry.
const checkpoints = new WeakMap()
function joinPractice(f,c) {
  if (checkpoints.has(c)) return {...checkpoints.get(c)}
  const {stage}=c.deckDrill
  const short = stage !== 'line'
  const dusk = c.operation === 'crosswind', storm = c.operation === 'storm'
  const first = storm ? 2.9 : dusk ? 2 : short ? 1 : 0
  const second = storm ? 1.6 : dusk ? .6 : 0
  const sign = dusk ? -1 : 1
  const escape=stage==='bolter' || stage==='foul'
  // The pilot takes over an already stabilised jet. Advance only up to
  // the transfer of control, preserving the same deck and gust clock.
  const seconds = escape ? 67 : stage==='hook' ? 36 : short ? 40 : 23
  const stick = {throttle:trimPower, x:0}
  for (let i=0; i<seconds*60; i++) {
    const t = i/60
    stick.x = t<first ? sign : t>=28 && t<28+second ? -sign : 0
    if(escape){
      stick.y = t>=44 && t<44+lessonTarget(c,false) ? 1 : 0
      if(f.z>= (stage==='bolter'?-465:-760)) break
    }
    carrierStep(f,c,stick,1/60)
  }
  if(stage==='hook' || stage==='bolter') f.hook=false
  f.joined = f.t
  f.pulse = 0
  f.steer = 0
  f.bankWork = 0
  f.pullWork = 0
  f.practiceClock = 0
  f.coachRate = 1
  f.bankReleaseCue = f.pullReleaseCue = null
  f.bankReleaseMs = f.pullReleaseMs = null
  checkpoints.set(c,{...f})
  return f
}


function end(f, reason, impact = true) {
  if (impact) f.crash = reason
  else f.failed = reason
  f.done = true
}

function sampleWind(f, c) {
  const t = f.t, gust = c.gust ?? 0.35
  const p = t * 0.46 + f.z * 0.0031 + f.x * 0.0022 * clamp((Math.abs(f.x)-100)/450)
  f.wind = (c.cross ?? 5) + gust * (Math.sin(p) + 0.5 * Math.sin(t * 2.14))
  f.headwind = shipKnots + (c.head ?? 4) + gust * (Math.sin(1.54 * t) + 0.38 * Math.cos(p))
  f.updraft = gust * (0.23 * Math.sin(t * 1.47) + 0.12 * Math.cos(2.25 * p))
  if (!f.sea || !gust) return
  // Smooth, aircraft-relative penetration of a gust front. Travelling
  // farther off-axis or reaching the ship later changes its effect.
  const cell = (f.z + 1870 + f.x * .27 + (t - 29) * 5.2) / 226
  const front = Math.exp(-cell * cell)
  const shear = clamp(1 - f.h / 95)
  const phase = f.z * .031 - f.x * .017 + t * .28
  const dir = Math.sign(c.cross) || 1
  const wake = Math.exp(-(((f.z + 221) / 170) ** 2)) * clamp(1 - Math.abs(f.x) / 40)
  f.wind += gust * (dir * (1.85 * front - .34 * shear) + .19 * Math.sin(phase))
  f.headwind += gust * (-1.12 * front - .58 * shear + .34 * Math.sin(phase + .9))
  f.updraft += gust * (front * -.13 + .09 * Math.sin(phase * .68 + 1.2)
    + wake * (.17 * Math.sin(t * .86) - .13))
  // The left and right wings see a small difference in the vertical flow.
  // This enters the roll acceleration separately from the steering input.
  f.gustTorque = gust * (.55 * Math.sin(phase - .23) + .73 * Math.sin(t * 1.82)
    + .62 * Math.sin(t * 4.4 + .52) + 1.26 * wake * Math.sin(3.15 * t))
  f.turbulence = clamp((.52 + .33 * front + .23 * wake) * f.sea)
  f.shear = front > .29
}

// Gusts change the air-relative velocity rather than moving the jet directly.
// A short roll input changes line-up. Holding bank lets the heading continue
// around the compass. The pilot controls altitude and speed throughout.
function airborne(f, u, dt) {
  const x = clamp(u.x || 0, -1, 1), y = clamp(u.y || 0, -1, 1)
  const ax = f.vx - f.wind * kt, az = f.vz + f.headwind * kt
  const ay = f.vs - f.updraft, horizontal = Math.hypot(ax, az)
  const v = Math.hypot(horizontal, ay)
  const track = Math.atan2(ax, az), gamma = Math.atan2(ay, horizontal)
  // Rudder generates a transient sideslip before the airframe follows.
  // Use air-relative track for bank demand and body yaw for contact.
  const rudder = clamp(u.rudder || 0, -1, 1)
  f.rudder = follow(f.rudder, rudder, 5.6, dt)
  f.slip = follow(f.slip, 5.4 * f.rudder * (1 - .48 * f.separation), 3.8, dt)
  f.heading = wrap(track / rad + f.slip)
  f.yaw = wrap(track / rad - f.crab)
  f.flightPath = gamma / rad
  // A speed brake takes time to extend. The same key commands wheel
  // brakes on the deck, so retract as soon as a go-around is requested.
  const open = f.sea > 0 && u.brake && !f.bolter && !f.nearStall && f.throttle < 88
  f.spoiler = clamp(f.spoiler + (open ? 1.36 : -2.3) * dt)
  f.gear = clamp(f.gear + clamp((u.gear ?? f.gear) - f.gear, -dt / 3, dt / 3))
  f.flaps = clamp(f.flaps + clamp((u.flaps ?? 1) - f.flaps, -dt / 4, dt / 4))
  const authority = clamp((v / (ref * kt)) ** 2, 0.28, 1.1)
  // A brief nudge commands a precise line-up change. Retain some bank
  // authority as the approach servo reaches that heading, even with small
  // inputs. A continuing command eases into a coordinated free turn.
  const deflection = Math.abs(x), direction=Math.sign(x)
  const held=deflection>.012
  // On release split the correction continuously between re-aligning
  // and holding the rolled-out track. Preserve a short landing tap.
  if(!held && !f.centred28 && !f.bankCommand && !f.directBank && f.freeTurn){
    const elapsed=f.bankTime-(f.turnStart28??f.bankTime)
    const retain=clamp((elapsed-.71*f.capture28)/1.15)
    const inertia=(.24+.19*clamp((Math.abs(f.roll)-18)/32))*g*Math.tan(f.roll*rad)/Math.max(32,horizontal)/rad
    const baseline=f.exitHeading28||0
    f.exitHeading28=wrap(baseline+wrap(f.yaw+inertia-baseline)*retain*retain*(3-2*retain))
  }
  if(held) {
    // A tap on a retained course must not restart runway capture.
    // Bring the bank command and its actual blend into sync together.
    if(Math.abs(f.exitHeading28||0)>2 && !f.bankCommand) {
      f.freeTurn=f.bankCommand=true
      f.turnBlend=1
      // Keep the roll-out datum through a brief correction. In a crosswind
      // a gust can sweep the air track across the original approach course.
      // That alone is not a command to abandon the new heading.
    }
    if(f.bankDirection!==direction&&!f.bankCommand)f.bankTime=0
    f.bankDirection=direction
    f.bankTime+=dt
    f.centred28=0
  }else{
    f.centred28=(f.centred28||0)+dt
    if(f.centred28>.095)f.bankTime=0
  }
  const handover=2.2+1.65*clamp((1-deflection)/.55)
  // As a precise correction becomes a deliberate turn, unwind gently.
  // Do not command an opposite 46° bank when a sustained input ends.
  if (held) {
    // Align only when actually intercepting the beam at approach power.
    // A pilot adding power to circle should keep the rolled-out course.
    f.capture28=clamp((-direction*f.x-9)/15)*clamp((72-f.throttle)/11)
    // For a large displacement the approach needs a longer capture.
    // As the pilot holds past that window, bleed away the extra authority.
    const intercept=f.capture28*(1-clamp((f.bankTime-handover-.71)/.26))
    f.returnLimit28=46-36*clamp((f.bankTime-handover+.76)/.70)*(1-intercept)
  }
  if(held && f.bankTime>handover && !f.freeTurn){
    f.turnStart28=f.bankTime
    f.freeTurn=true
  }
  if((held&&f.bankTime-(f.turnStart28??f.bankTime)>1.15+.71*f.capture28) || Math.abs(f.yaw)>22){
    f.bankCommand=true
    f.freeTurn=true
  }
  if(!held && !f.bankCommand)f.freeTurn=false
  // Once committed, neutral stick requests level wings on the new course.
  // Never re-engage alignment just because heading wraps across north.
  if (f.bankCommand && Math.abs(wrap(f.yaw-(f.exitHeading28||0)))>22) f.leftCourse32=true
  if(f.bankCommand && f.centred28>.28 && Math.abs(f.yaw)<1.2 && Math.abs(f.roll)<2) {
    f.bankCommand=f.freeTurn=false
    if (f.leftCourse32) f.exitHeading28=0
    f.leftCourse32=false
  }
  f.turnBlend=clamp(f.turnBlend+(f.freeTurn?dt:-2.4*dt))
  if (held || Math.abs(rudder) > .08) f.lastSteer = f.t
  // In rough seas a large cross-track correction used to demand up
  // to 46 degrees of automatic opposite bank at approach thrust.
  // Bound the servo independently of intercept range or release time.
  // The pilot still has full authority for an intentional reversal.
  const stormAssist=f.sea===1 && !f.directBank
  const limit=held?46:stormAssist?10:f.returnLimit28??46
  const nudge=stormAssist?6.95:10.4
  const align=clamp(wrap(nudge*x+(f.exitHeading28||0)-f.yaw)*rollGain,-limit,limit)
  // Full throw already has enough inertia to bridge the assist interval.
  // Partial input used to sit at almost zero bank for several seconds.
  const positive=direction*Math.max(direction*align,10*deflection)
  // The approach servo can briefly cancel a held full turn as a
  // wake rolls the jet level. Blend in a minimum bank as power comes
  // above trim for a break, while reserving full-stick landing precision.
  const moving=stormAssist?clamp((f.throttle-60)/10):0
  const assist=held?align+(positive-align)*Math.max(moving,clamp((1-deflection)/.18)):align
  const blend=f.turnBlend**2*(3-2*f.turnBlend)
  // A gust can put the jet beyond the capture heading before the pilot
  // eases off. Keep the blended target on the commanded side, allowing
  // alignment to countersteer only once the stick is centred. Constrain
  // the target, not the actual bank, so inertia and gusts still act.
  const target=assist+blend*(52*x-assist)
  const guided=held?direction*Math.max(2.5*deflection,direction*target):target
  // Direct command is available in the three full recoveries. It never
  // seeks a carrier heading, including just after a reversal or release.
  // The nonlinear stick keeps a gentle approach response near centre.
  const demand=f.directBank?52*x*(.63+.37*Math.abs(x)):guided
  const rollTarget = clamp((demand - f.roll) * rollServo + f.slip * .56, -63, 63)
  const buffet = f.separation * (8 * Math.sin(8.7*f.t) + 11 * Math.sin(3.4*f.t))
  f.rollRate = follow(f.rollRate, rollTarget * authority * (1-.49*f.separation)
    + f.gustTorque + buffet, f.directBank?16:12, dt)
  f.roll = clamp(f.roll + f.rollRate * dt, -54, 54)
  if (Math.abs(f.roll) === 54 && f.roll*f.rollRate > 0) f.rollRate = 0
  const bank = f.roll * rad
  const pressure = clamp((y-.75)/.25)
  f.backPressure = follow(f.backPressure ?? pressure, pressure*pressure*(3-2*pressure), 8, dt)
  f.pull = pressure ? Math.min(4, f.pull + dt) : Math.max(0, f.pull - 4 * dt)
  // The approach trim servo unloads the pilot during small bank manoeuvres.
  // Both terms are limited. A steep turn or a slow aeroplane still sinks.
  // In approach assist, back off bank compensation during a sharp
  // correction in heavy gusts. Excess trim on rollout causes long
  // float. Restore normal load support as the pilot adds break power.
  const relief=stormAssist ? clamp((Math.abs(f.roll)-6)/12)*clamp((72-f.throttle)/11) : 0
  const trim = Math.min(6, (13.2-12.6*relief) * (1 / Math.cos(bank) - 1)) +
    clamp((ref - f.airspeed) * 0.156, -4, 3)
  // Limit the rate at which the compensation actuator can add nose-up
  // trim as loading changes. The basic lesson retains ideal auto-trim.
  f.trim = f.sea ? f.trim + clamp(trim - f.trim, -dt*7, dt*7) : trim
  const command = f.trim + 6.2 * y + 12 * clamp((f.pull - 1.25) / 2.4) * f.backPressure
  const rate = clamp((command - f.pitch) * 3.75, -17, 17) * authority
  f.pitchRate = follow(f.pitchRate, rate - f.separation * (16 - 5 * y), 8, dt)
  f.pitch = clamp(f.pitch + dt * f.pitchRate, -40, 29)
  f.attitude = f.trimPitch + f.pitch
  f.alpha = f.attitude - gamma / rad

  const {stallKt,safeKt} = envelope25(f)
  f.stallSpeed = stallKt
  // Remove bank loading before deriving the lift fraction. This avoids
  // charging the bank twice. Flap loss is already in the underlying polar.
  const levelStall = stallKt * Math.sqrt(Math.cos(bank))
  const normalStall = 116 + 12*(1-f.flaps)
  const loss = (f.spoiler || f.slip) ? clamp(1 - (normalStall / levelStall)**2,0,.35) : 0
  const critical = 16.5 + f.flaps - 1.8*loss
  const excess = f.alpha - critical
  const separation = clamp((excess + 4.6 * f.separation) / 1.6)
  f.separation = follow(f.separation, separation, separation > f.separation ? 5.5 : 1.35, dt)
  const clean = f.trimLift + 0.075 * (Math.min(critical, f.alpha) - incidence) - 0.24 * (1 - f.flaps)
  const cl = clamp(clean * (1-loss) * (1 - 0.68 * f.separation) - 0.036 * clamp(excess, 0, 11), -0.75, 1.8)
  const cd = 0.057 + 0.022 * f.gear + 0.038 * f.flaps + 0.092 * cl ** 2 +
    0.33 * f.separation + 0.009 * clamp(excess, 0, 40) +
    .097 * f.spoiler + .00041 * f.slip ** 2
  const q = 0.5 * 1.225 * v * v * area
  // The landing configuration has a load limiter. Dynamic pressure
  // increases turn authority, but cannot command unlimited lift.
  const lift = clamp(q * cl / mass, -.65*g, 2.6*g)
  const thrust = f.fuelOut ? 0 : 2600 + (f.trimThrust - 2600) * (f.power / trimPower) ** 1.8 +
    45000 * clamp((f.power - 88) / 12) ** 1.4
  // Match the assisted approach detent to current gear drag. At high
  // power and at idle the fighter responds to the full drag change.
  const trimAssist = clamp(1 - Math.abs(f.power - trimPower) / 12)
  const trimReduction = trimAssist * (1-f.gear) * .022 * q
  const forward = (Math.max(0,thrust-trimReduction) - q * cd) / mass
  const side = q * .019 * f.slip / mass
  const normal = lift * Math.cos(bank) - side * Math.sin(bank)
  const lateral = lift * Math.sin(bank) + side * Math.cos(bank)
  f.lateralG = lateral/g
  f.dragBrake = q * .097 * f.spoiler
  const along = forward * Math.cos(gamma) - normal * Math.sin(gamma)
  f.vx += dt * (along * Math.sin(track) + lateral * Math.cos(track))
  f.vz += dt * (along * Math.cos(track) - lateral * Math.sin(track))
  f.vs += dt * (normal * Math.cos(gamma) + forward * Math.sin(gamma) - g)
  f.x += f.vx * dt
  f.z += f.vz * dt
  f.h += f.vs * dt
  f.groundSpeed = Math.hypot(f.vx, f.vz) / kt
  f.v = f.airspeed = v / kt
  f.energyHeight = f.h + v*v/(2*g)
  f.loadFactor = lift / g
  f.deckBearing = wrap((Math.atan2(-f.x, aim-f.z)-Math.atan2(f.vx,f.vz))/rad)
  f.stall = f.separation > (f.stall ? 0.12 : 0.18)
  f.nearStall = f.alpha > critical - 2.5 || f.airspeed < safeKt
  if (f.stall) f.stalled = true
}

// f.h and f.z refer to the main gear. Count crossings by the hook rather
// than rolling backwards to the nearest cable at touchdown.
function secure(f, from, to) {
  if (f.wire || !f.ground) return
  if (f.hook && f.hookAtContact && Math.abs(f.x) <= 13 && !f.tooFast) {
    for (let i = 0; i < wires.length; i++) {
      const contact = wires[i] + hookArm
      if (from <= contact && to >= contact) {
        f.wire = i + 1
        f.caughtAt = f.t
        f.cableLoad = Math.max(1, (f.groundSpeed / 117) ** 2)
        f.payout = Math.max(0, to - contact)
        return
      }
    }
  }
  if (to > wires[3] + hookArm) f.bolter = true
}

function rollOut(f, c, u, dt) {
  const previous = f.z
  f.spoiler = clamp(f.spoiler - 2.3*dt)
  f.rudder = follow(f.rudder, 0, 4, dt)
  f.slip = follow(f.slip, 0, 4, dt)
  f.dragBrake = 0
  f.roll = follow(f.roll, f.deckRoll, 4.8, dt)
  f.heading = follow(f.heading, 0, 3.5, dt)
  f.brakePressure = follow(f.brakePressure, u.brake ? 1 : 0, 4, dt)
  if (f.wire) {
    // Progressive cable tension, short initial take-up, then eased runout.
    // Extra thrust opposes the arrest, costing additional payout.
    const tension = f.cableLoad * (15 + Math.min(10, f.payout * 0.22))
    f.cableG = tension / g
    const braking = (c.wet ? .64 : 1.3) * f.brakePressure
    f.vz = Math.max(0, f.vz - (tension - 0.044 * f.power + braking) * dt)
    f.vx = follow(f.vx, -0.16 * f.x, 3.6, dt)
    f.attitude = follow(f.attitude, f.deckPitch, 2.4, dt)
  } else {
    const pull = clamp(u.y || 0)
    f.attitude = follow(f.attitude, f.deckPitch + pull * 11, 3, dt)
    f.vz = Math.max(0, f.vz + dt * (0.072 * (f.power - 61) - (c.wet ? 1.71 : 3.2) * f.brakePressure))
    f.vx = follow(f.vx, clamp((u.x || 0) + f.rudder,-1,1) * 2, 2.7, dt)
  }
  f.z += f.vz * dt
  f.x += f.vx * dt
  deckMotion(f,c)
  f.h = f.deck
  f.vs = 0
  f.v = f.groundSpeed = f.vz / kt
  f.airspeed = f.v + f.headwind
  f.pitch = f.attitude - f.trimPitch
  if (Math.abs(f.x) > 13) return end(f, 'Deck excursion')
  secure(f, previous, f.z)
  if (f.wire) {
    f.payout = f.z - (wires[f.wire - 1] + hookArm)
    if (f.vz === 0) {
      f.vx = f.v = f.groundSpeed = 0
      f.done = true
    }
    return
  }
  if (f.vz === 0) return end(f,'No wire caught',false)
  if (!f.bolter) return
  const launch = f.airspeed > 138 && f.power > 78 && f.attitude > 7
  if (launch || !overDeck(f.x, f.z)) {
    f.ground = false
    f.v = f.airspeed
    f.vs = launch ? 2.7 : -1
    f.pull = 0
    f.h += 0.06
  }
}

function checkApproach(f, prevZ, prevHeight, oldDeck, dt, c) {
  const onDeck = overDeck(f.x, f.z)
  if (f.h <= -18) {
    f.h = -18
    return end(f, 'Water impact')
  }
  if (f.z >= 100 && f.z <= 175 && f.x >= 15 && f.x <= 44 && f.h < 32) {
    return end(f, 'Island strike')
  }
  if (onDeck && f.h <= f.deck) {
    if (f.h < f.deck - 0.35 || (prevZ < 0 && prevHeight < 0))
      return end(f, 'Ramp strike')
    if (Math.abs(f.x) > 13) return end(f, 'Outside landing lane')
    if (f.contact) return end(f, 'Deck strike')
    // Interpolate the wheel crossing in the ship frame. A rising deck makes
    // the same descent harder, a falling deck makes it softer.
    const rise = (f.deck - oldDeck) / dt
    const sink = Math.max(0, rise - f.vs) * 196.85
    const ratio = clamp(prevHeight / Math.max(1e-6, prevHeight + f.deck - f.h))
    const td = prevZ + (f.z - prevZ) * ratio
    // The deployed hook trails behind the wheels. If it is still aft of
    // the stern when the struts compress, it fouls the edge of the ramp.
    if (td < (f.hook ? hookArm : 0)) return end(f, 'Ramp strike')
    f.h = f.deck
    const bank = Math.abs(f.roll - f.deckRoll)
    f.contact = { td, offset: f.x, sink, bank, speed: f.airspeed }
    if (f.gear < 1 - 1e-8) return end(f, 'Gear up')
    if (f.stall) return end(f, 'Stall')
    if (sink > 1450) return end(f, 'Hard impact')
    if (f.attitude - f.deckPitch > 15) return end(f, 'Tail strike')
    if (bank > 14) return end(f, 'Wing strike')
    if (Math.abs(f.heading) > 13 || f.vz <= 0) return end(f, 'Excessive crab')
    f.touch = f.t
    f.ground = true
    f.hookAtContact = f.hook
    f.tooFast = f.groundSpeed > 148 || f.airspeed > 181
    f.v = f.groundSpeed
    f.vs = 0
    secure(f, td, f.z)
    return
  }
  // A banked break away from final is not a missed wire. Keep the
  // ship in the moving reference frame, even abeam and behind the jet.
  if((!c.deckDrill || c.deckDrill.stage==='direct') && !f.contact){
    if((f.directBank||f.bankCommand)&&Math.abs(f.yaw)>24&&
       (f.z< -350 || Math.abs(f.x)>170)) f.circuit28=true
    if(f.circuit28&&f.z> -7300&&f.z< -220&&Math.abs(f.x)<190&&Math.abs(f.yaw)<15&&f.vz>0)
      f.circuit28=false
    if(Math.abs(f.x)>170 || f.z< -7400) f.circuit28=true
    if(f.circuit28) return
  }
  if (f.z > wires[3] + hookArm) f.bolter = true
  if (f.z > 300 && (f.h > 4 || (f.h >= 0 && f.vs > 0))) {
    return end(f, f.contact ? 'Bolter - safe climb' : 'Wave-off - safe climb', false)
  }
  if ((c.deckDrill && f.t > (f.directBank ? 210 : 120)) || (f.contact && f.z > 680))
    return end(f, 'Missed carrier', false)
}

function tick(f, c, u, dt) {
  const oldV = f.v, prevZ = f.z
  const oldDeck = deckHeight(f.t, prevZ, c, f.x)
  const prevHeight = f.h - oldDeck
  if(f.joined && !f.ground) {
    // Integrate the pilot's actual displacement, including partial stick.
    // The lesson never writes to the control input or forces a correction.
    if(f.t < 37) f.steer += clamp(u.x || 0,-1,1)*dt
    f.pulse += clamp(u.y || 0,-1,1)*dt
    // Credit actual pilot travel in the requested direction while the
    // exercise is active. Ignore tiny stick noise and any ground inputs.
    const lateral = (c.operation==='storm'?-1:1)*(u.x||0)
    if(f.t<37 && lateral>.08) f.bankWork+=Math.min(lateral,1)*dt
    if(f.t>=39 && u.y>.08) f.pullWork+=Math.min(u.y,1)*dt
  }
  f.t += dt
  sampleWind(f, c)
  f.throttle = clamp(u.throttle ?? f.throttle, 0, 100)
  burnFuel(f,c,dt)
  const target = f.fuelOut || (f.wire && c.deckDrill) ? 0 : f.throttle
  // Low spool speeds respond slowly. Rapid lever reversals cannot skip
  // the rotor inertia or instantaneously change the jet's momentum.
  const spool = target > f.power ? 1.02 + .83*clamp(f.power / trimPower) : 2.65
  f.power = follow(f.power, target, spool, dt)
  if (f.ground) {
    rollOut(f, c, u, dt)
  } else {
    airborne(f, u, dt)
    deckMotion(f,c)
    checkApproach(f, prevZ, prevHeight, oldDeck, dt, c)
  }
  if (!f.ground) updateLineup(f)
  f.glideError = f.h - Math.max(0, aim - f.z) * glide
  if (f.sea) {
    // Blend towards deck-relative aim over the final few seconds only.
    const eta = clamp((aim-f.z)/Math.max(10,f.vz),0,4)
    f.glideError -= clamp(1 - eta/4) * deckHeight(f.t+eta, aim, c, 0)
    updatePath(f, u)
  }
  f.clearance = Math.max(0, f.h - f.deck)
  f.accel = follow(f.accel, (f.v - oldV) / dt, 3.7, dt)
  if(f.joined && c.deckDrill.qualification) qualifyStep(f,c,u,dt)
}

export function carrierStep(f, c, u, dt) {
  if (f.done || !(dt > 0) || !Number.isFinite(dt)) return
  const count = Math.ceil(dt * 120)
  const elapsed = dt/count
  for (let i = 0; i < count && !f.done; i++) {
    // Only an entered lesson has a separate clock. Preserve the same
    // aerodynamic integration and controls, including for its initial join.
    const pace = f.joined ? practicePace(f,c,u,elapsed) : 1
    tick(f,c,u,elapsed*pace)
  }
}

// Close offsets can cost a point even if a 0.1 m gauge rounds them to zero.
export function centreError(metres) {
  const d = Math.abs(metres)
  if (d === 0) return '0 cm'
  if (d < .005) return 'Under 1 cm'
  return d < 1 ? Math.round(100*d) + ' cm' : d.toFixed(1) + ' m'
}
export function carrierGrade(f) {
  const hit = f.contact
  const stopped = hit && f.done && f.ground && f.v === 0 &&
    f.hook && Number.isInteger(f.wire) && f.wire >= 1 && f.wire <= 4 && !f.crash && !f.failed
  const parts = stopped ? [
    [0, 180, 255, 300, 220][f.wire],
    250 * clamp(1 - Math.abs(hit.offset) / 13),
    200 * clamp(1 - Math.abs(hit.td - aim) / 70),
    150 * clamp(1 - Math.abs(hit.sink - 720) / 730),
    100 * clamp(1 - Math.abs(hit.speed - ref) / 30),
  ].map(Math.round) : [0, 0, 0, 0, 0]
  return { parts, score: parts.reduce((a, b) => a + b, 0) }
}

export function carrierCue(f) {
  if (f.crash || f.failed) return (f.crash || f.failed).toUpperCase()
  if (f.wire) return 'WIRE ' + f.wire + (f.done ? ' · SECURED' : ' · ARRESTING')
  if (f.stall) return 'STALL · NOSE DOWN'
  if (f.bolter) return f.power < 85 ? 'BOLTER · FULL POWER' : 'PULL UP · CLIMB'
  if (f.ground) return !f.hook || f.tooFast ? 'BOLTER · FULL POWER' : 'HOOK · CROSSING'
  if (f.nearStall) return 'STALL RISK · POWER'
  if (f.vs < -7) return 'SINK · PULL UP'
  if (f.h < 2 && f.z < 0) return 'LOW · PULL UP'
  if (!f.hook) return 'HOOK UP · LOWER'
  if (f.gear < 0.99 && f.h < 152.4) return 'LOWER GEAR'
  if (f.circuit28 && f.airspeed>245)return 'FAST · EASE POWER'
  if (f.circuit28 && f.h<35 && f.vs<0)return 'LOW · PULL UP'
  if (f.circuit28 && Math.abs(f.deckBearing)>12)
    return f.deckBearing<0?'TURN LEFT TO SHIP':'TURN RIGHT TO SHIP'
  if (f.airspeed < 137) return 'SLOW · ADD POWER'
  if (f.airspeed > 154) return 'FAST · EASE POWER'
  // In the last second the bearing to the aim point swings past the
  // nose. Do not call for a hard turn over the arresting cables.
  if ((f.freeTurn||f.directBank) && f.z<0 && Math.abs(f.deckBearing)>24)
    return f.deckBearing < 0 ? 'TURN LEFT' : 'TURN RIGHT'
  if(f.directBank && f.t<(f.linePause28||0))return 'RELEASE · LEVEL'
  if (f.sea) {
    if (f.spoiler > .1 && f.airspeed < 146) return 'RETRACT AIR BRAKE'
    if (f.pathCue) return f.pathCue < 0 ? 'LOW · PULL GENTLY' : 'HIGH · NOSE DOWN'
    if (f.lineCue && !f.freeTurn) return f.lineCue < 0 ? 'NUDGE LEFT' : 'NUDGE RIGHT'
    if (f.freeTurn || f.t-f.lastSteer<1.25) return 'RELEASE · LEVEL'
    if (f.t < f.pathCheck) return 'RELAX PITCH'
    if (f.shear) return 'GUST · WATCH DRIFT'
    if (f.z > -650) return 'HOLD · NO FLARE'
    return 'ON GLIDE · 145 KT'
  }
  if (f.glideError < -2.3) return 'LOW · PULL GENTLY'
  if (f.glideError > 2.3) return 'HIGH · NOSE DOWN'
  if (f.lineCue && !f.freeTurn) return f.lineCue < 0 ? 'NUDGE LEFT' : 'NUDGE RIGHT'
  if (Math.abs(f.roll) > 4 || Math.abs(f.rollRate) > 6 || f.freeTurn || Math.abs(f.vx) > 1.4)
    return 'RELEASE · LEVEL'
  if (f.z > -650) return 'HOLD · NO FLARE'
  return 'ON GLIDE · 145 KT'
}

// Lesson guidance measures the correction being made, so a half-stick
// pull advances the bar more slowly. Live safety warnings always win.
function lessonTarget(c,bank) {
  const storm=c.operation==='storm', dusk=c.operation==='crosswind'
  if (bank) return storm?1.6:dusk?.6:1
  return storm?1.36:dusk?.80:.10
}

// A wire is a safe recovery. A practice pass additionally demonstrates
// the manoeuvre. Leave room for shorter corrections and fine adjustments.
export function missingCorrection(c,f) {
  if (!c.deckDrill || c.deckDrill.stage==='direct') return ''
  if (c.deckDrill.stage==='hook' && !f.hookGate28) return 'Lower the hook'
  if (c.deckDrill.stage==='line' && !(f.bankWork>=lessonTarget(c,true)*.35))
    return c.operation==='storm'?'Bank left':'Bank right'
  if (!(f.pullWork>=lessonTarget(c,false)*.35)) return 'Pull down'
  return ''
}

// The tutor stretches the final part of a manoeuvre while the pilot is
// actually moving the stick in the requested direction. It never inserts
// commands or holds the jet on the path. Keeping the time scale positive
// lets the pilot overcorrect, and holding too long restores normal time.
function practicePace(f,c,u,dt) {
  const cue=lessonProgress(f,c)
  if (cue?.release) {
    const key=cue.bank?'bank':'pull'
    if (f[key+'ReleaseCue']==null) {
      f[key+'ReleaseCue']=f.t
      f[key+'SignalAt']=f.practiceClock
    }
  }
  if(f.bankReleaseCue!=null && f.bankReleaseMs==null && Math.abs(u.x||0)<.08)
    f.bankReleaseMs=Math.round(1000*(f.practiceClock-f.bankSignalAt))
  if(f.pullReleaseCue!=null && f.pullWork>0 && f.pullReleaseMs==null && Math.abs(u.y||0)<.08)
    f.pullReleaseMs=Math.round(1000*(f.practiceClock-f.pullSignalAt))
  f.practiceClock+=dt
  let rate=1
  if (!c.deckDrill.realTime && cue && (cue.bank?(u.x||0)*cue.sign:u.y||0)>.08) {
    // Ease in over the final fifth of a full-stick second, then ease
    // out again if a player keeps holding despite the release signal.
    const k=clamp(Math.max(cue.remaining-.08,-cue.remaining-.15)/.12)
    rate=.20+.8*k*k*(3-2*k)
  }
  // Smooth both transitions. The short daylight cue still accepts a
  // deliberate 100 ms tap when a player anticipates the release.
  f.coachRate=cue ? clamp(rate,f.coachRate-9*dt,f.coachRate+5*dt) : 1
  return f.coachRate
}

function lessonProgress(f,c) {
  if(!c.deckDrill||c.deckDrill.stage==='bolter'||c.deckDrill.stage==='foul') return null
  if(!f.joined || f.done || f.ground || f.stall || f.bolter || !f.hook ||
     f.nearStall || f.airspeed<137 || f.airspeed>154 || f.vs< -7 || f.h<2 ||
     Math.abs(f.roll)>44 || f.spoiler>.1 || f.freeTurn) return null
  const storm=c.operation==='storm'
  const bank=f.t<36 && c.deckDrill.stage==='line'
  // At mission speed allow one normal reaction interval before the gust.
  // Neither the integration clock nor the actual controls change.
  const full=!!c.deckDrill.realTime
  const at=(bank?28:44)-(full?.20:0)
  // A shallow stick movement can be interrupted by a gust warning.
  // Allow it to resume and reach the signal before the next exercise.
  if(f.t<at-5.01 || f.t>=at+8) return null
  const sign=bank && storm ? -1 : 1
  const target=lessonTarget(c,bank)
  const applied=bank?f.steer*sign:f.pulse
  const remaining=target-applied
  const tap=full && target<=.11
  // Estimate the remaining stick travel while a pilot sees and responds
  // to the signal. Give the very short daylight tap a fixed visual pulse.
  const travel=clamp(bank?sign*(f.stickX||0):f.stickY||0)
  const lead=full ? Math.min((storm&&!bank?.27:.225)*travel,target*.61-.055) : 0
  const signalled=(bank?f.bankReleaseCue:f.pullReleaseCue)!=null
  const release=full && signalled || (tap ? f.t>=at+.125 :
    remaining<.055+lead && applied>=target*.36)
  const threshold=tap?.125:target-.055-lead
  // Light stick travel can reach the target several seconds after a
  // full deflection. Count the settling hint from the actual release.
  const signal=bank ? f.bankReleaseCue : f.pullReleaseCue
  if(release && signal!=null && f.t>signal+2 && (bank ? Math.abs(f.stickX||0) : Math.abs(f.stickY||0))<.05) return null
  return {at,bank,sign,target,remaining,applied,release,tap,threshold}
}

export function deckLesson(f,c) {
  if (c.deckDrill?.stage==='direct') {
    if(f.done || f.wire || f.ground || f.circuit28)return null
    const base=carrierCue(f)
    // Exactly the same guidance and clock as a full direct-bank trap.
    // Translate the alignment hint into a short input and settling phase.
    // Any safety, energy or glide cue still takes priority.
    const tap=base==='NUDGE LEFT'||base==='NUDGE RIGHT'
    const settle=base==='RELEASE · LEVEL'
    const final=base==='HOLD · NO FLARE'
    if(!tap&&!settle&&!final&&base!=='ON GLIDE · 145 KT')return null
    const lateral=Math.round(Math.abs(f.x))
    const label=lateral<1?'CENTRE':lateral+' M '+(f.x<0?'LEFT':'RIGHT')
    const active=Math.abs(f.stickX||0)>.012
    const release=active || (settle && (Math.abs(f.roll)>2 || f.t-f.lastSteer<.7))
    const action=release?'CENTRE STICK':tap?(f.lineCue<0?'← TAP LEFT':'TAP RIGHT →'):
      final||f.z> -650?'HOLD · NO FLARE':'STEADY · 57%'
    return {action,label:tap&&!release?'LIGHT TAP · '+label:label,
      fraction:release?1:tap?0:clamp(1-lateral/18),release}
  }
  if (f.joined && c.deckDrill.qualification && !f.done) {
    const guidance=qualificationCue(f,c)
    if(guidance)return guidance
  }
  const cue=lessonProgress(f,c)
  if(!cue) return null
  const {at,bank,sign,applied,release,tap,threshold}=cue
  const direction=bank ? sign<0?'← BANK LEFT':'BANK RIGHT →' : 'PULL DOWN ↓'
  const ready=applied<.025 && f.t+1e-6<at
  return {
    action: release?'RELEASE STICK':tap?'TAP DOWN ↓':direction,
    label: release?'LET JET SETTLE':ready?'IN '+Math.ceil(at-f.t-1e-6)+' s':tap?'NOW · TAP':'NOW · HOLD',
    fraction:release?1:clamp((tap?f.t-at:applied)/threshold),
    release,
  }
}

function updatePath(f,u) {
  const error = f.glideError
  // The jet keeps moving as pitch and vertical speed settle. Ask to
  // relax the stick before reaching the path, not after crossing it.
  const closing = f.vs + f.vz*glide
  const correction = closing * .68 + .27*(f.pitch-f.trim) + .034*f.pitchRate
  const projected = error + correction * clamp((aim-f.z)/Math.max(10,f.vz),0,1)
  if (f.pathCue && (error*f.pathCue < 1.2 || projected*f.pathCue < .48)) {
    f.pathCue = 0
    if (Math.abs(u.y || 0)>.05) f.pathCheck = f.t + 1.5
  }
  if (!f.pathCue && (f.t >= f.pathCheck || Math.abs(error)>5) &&
      Math.abs(error)>2.3 && error*projected>3.8) f.pathCue = Math.sign(error)
}
function updateLineup(f) {
  // Estimate residual lateral travel as the roll servo levels the wings.
  const runwayTime = clamp((aim - f.z) / Math.max(10, f.vz), 0, 1.6)
  const velocity = f.vx + g * rad * (f.roll + f.rollRate / 12) / rollServo
  if(f.directBank) {
    // Direct bank keeps the new heading. Allow the wings to settle before
    // assessing another correction. Include residual lateral velocity,
    // which can cover the full landing lane even after a short bank.
    const seconds=clamp((aim-f.z)/Math.max(15,f.vz),0,24)
    const miss=f.x+velocity*seconds
    const command=sec=>{f.linePause28=f.t+sec;f.lineCue=0}
    if(f.t<(f.linePause28||0))return
    if(f.lineCue && (f.lineCue*miss>-1.9 || f.lineCue*f.roll>2.2)) {
      command(clamp(seconds*.18,.72,2.65))
    } else if(!f.lineCue && Math.abs(miss)>5.8 && seconds>1) {
      f.lineCue=-Math.sign(miss)
    }
    return
  }
  const lag = 1 + 0.32 * clamp((Math.abs(f.roll) - 15) / 20)
  const error = f.x + runwayTime * velocity * lag
  // Keep a dead band between capture and a new cue, even as gusts vary.
  if (f.lineCue && f.lineCue * error > -2.6) f.lineCue = 0
  if (!f.lineCue && Math.abs(error) > 4.5) f.lineCue = -Math.sign(error)
}


  
// Local 1x carrier qualification. Only the conditions and objectives change.
// An escape uses the normal spool, arrest, ground roll and flight model.
export const deckMissions28 = {
  hook: {title:'Hook check',goal:'Start with the hook up. Lower it with HOOK or J before the timer runs out. Pull on NOW, release on cue and catch a wire.'},
  foul: {title:'Foul deck',goal:'Hold 57% until WAVE OFF. Set full power within 2.5 s, then pull fully on cue. Clear the ship without touching down and climb at least 65 ft above deck.'},
  bolter: {title:'Bolter recovery',goal:'Keep the hook up. Set full power within 2.5 s of the call. Pull fully on BOLTER, clear the bow and climb at least 13 ft.'},
}
const signalZ = (c) => c.deckDrill.stage==='bolter' ? -64 :
  c.operation==='storm' ? -306 : c.operation==='crosswind' ? -358 : -411
function qualifyStep(f,c,u,dt){
  const {stage}=c.deckDrill
  if(stage==='hook'){
    const age=f.t-f.joined
    if(f.hook && f.hookAt28==null)f.hookAt28=age
    if(age>=5 && f.hookGate28==null) f.hookGate28=f.hook
    return
  }
  const bolt=stage==='bolter'
  if(f.signal28==null){
    if(f.z<signalZ(c)){
      if(f.throttle>75 || Math.abs(u.y||0)>.4)f.early28=true
      return
    }
    f.signal28=f.t
  }
  if(f.throttle>=92 && f.full28==null)f.full28=f.t
  if(f.full28!=null && (!bolt||f.bolter) && u.y>.08)
    f.lift28=(f.lift28||0)+dt*clamp(u.y)
  if(f.z>=0 && f.stern28==null) f.stern28=f.clearance
  // For a commanded escape the standard unranked safe-climb event
  // is the finish, not the normal missed-wire failure.
  if(f.done && (f.failed==='Bolter - safe climb'||f.failed==='Wave-off - safe climb')){
    f.escaped28=true
    f.failed=''
  }
}
function qualificationCue(f,c) {
  const {stage}=c.deckDrill
  function cue(label,action,fraction=0,release=false){return {label,action,fraction:clamp(fraction),release}}
  if(f.stall || f.nearStall || f.vs< -7 || f.wire) return null
  if(stage==='hook'){
    const age=f.t-f.joined
    if(age<5)return cue('HOOK · '+Math.ceil(5-age)+' S',f.hook?'DOWN · HOLD 57%':'LOWER HOOK · J',age/5)
    return null
  }
  const bolt=stage==='bolter'
  if(f.signal28==null){
    const left=Math.max(1, Math.ceil((signalZ(c)-f.z)/Math.max(1,f.vz)))
    return cue((bolt?'HOOK UP':'STANDBY')+' · '+left+' S',bolt&&f.hook?'RAISE HOOK · J':'HOLD 57%',0)
  }
  const call=bolt?(f.bolter?'BOLTER':'TOUCH & GO'):'WAVE OFF'
  if(f.throttle<92)return cue(call,'FULL POWER',f.throttle/100)
  if(bolt&&!f.bolter)return cue('HOOK UP','HOLD DESCENT',1)
  const target=bolt?2.15:7.35
  if((f.lift28||0)<target)return cue(call,'PULL FULL ↓',(f.lift28||0)/target)
  if((f.stickY||0)>.08)return cue('CLIMB','RELEASE STICK',1,true)
  return cue('CLEAR BOW','WINGS LEVEL',1,true)
}
export function qualificationReport(c,f){
  const {stage}=c.deckDrill, bolt=stage==='bolter'
  const hook=stage==='hook', hit=f.contact
  const round=Math.round
  const height=round((f.clearance||0)*3.28084)
  const delay=f.full28!=null ? round((f.full28-f.signal28)*100)/100:null
  const clearance=bolt?13:65
  const lane=Math.abs(hit?.offset??f.x)
  const aim=hook?13:bolt?30:45
  const stopped=f.ground && f.wire && f.v===0 && f.hook
  const result=hook ? !!(stopped && !missingCorrection(c,f)) :
    !!(f.escaped28 && !f.early28 && delay!=null && delay<=2.5 && !f.stalled &&
       (f.lift28||0)>=.2 && height>=clearance && f.vs>0 && lane<=aim &&
       (bolt ? !!hit && !f.hookAtContact && f.bolter : !hit))
  const ok=!!(f.done && !f.crash && !f.failed && result)
  // The hook trails the wheels. Diagnose the first missed opportunity
  // to arrest, even if the subsequent escape ends in the water.
  const lastCatch=wires[wires.length-1]+hookArm
  const long=hook && !f.wire && hit && hit.td>lastCatch
  const overrun=long ? centreError(hit.td-lastCatch) : ''
  const lateRelease=Number.isFinite(f.pullReleaseMs) && f.pullReleaseMs>=450
  const timing=lateRelease ? 'Stick held '+round(f.pullReleaseMs)+' ms past the release cue. Let go sooner.' :
    'Shorten the pull and let the jet descend.'
  const rows=hook?[
    ['Hook gate',200,f.hookGate28?1:0,f.hookGate28?'Hook down at 5 s':f.hookGate28===false?'Missed at 5 s':'Not reached'],
    ['Wire',300,[0,.60,.85,1,.73][f.wire]||0,f.wire?'Wire '+f.wire+' · aim 3':long?overrun+' long':f.hookAtContact===false?'Hook up':f.tooFast?'Too fast':hit?'No trap':'No contact'],
    ['Centreline',250,hit?1-lane/13:0,hit?centreError(lane):'No contact'],
    ['Deck sink',250,hit?1-Math.abs(hit.sink-720)/730:0,hit?round(hit.sink)+' ft/min':'No contact']
  ]:[
    ['Full power',300,!f.early28&&delay!=null?1-Math.max(0,delay-.40)/3.5:0,f.early28?'Too early':delay!=null?delay.toFixed(2)+' s':'Not set'],
    [bolt?'Touchdown':'Pass over deck',250,bolt?(hit&&!f.hookAtContact?1-Math.abs(hit.td-70)/85:0):(!hit&&f.stern28!=null?1:0),
      bolt?(hit?round(hit.td)+' m from stern':'No contact'):hit?'Deck contact':f.stern28!=null?round(f.stern28*3.28084)+' ft at stern':'Not reached'],
    ['Climb',250,(f.lift28||0)>=.2&&f.vs>0?height/clearance:0,height+' ft · need '+clearance],
    [hit?'Touchdown offset':'Track',200,1-lane/aim,centreError(lane)]
  ]
  for(const row of rows)row[2]=round(row[1]*clamp(row[2]))
  const score=ok?rows.reduce((sum,row)=>sum+row[2],0):0
  const tip=ok?(hook?'Target wire 3, level wings and 720 ft/min down.':'Climb established. Stay centred and power up on cue.'):
    f.early28?'Keep pitch neutral and hold 57% power until the call.':
    hook && f.hookGate28===false?'The hook was up at 5 s. Lower it before the gate and keep it down through contact.':
    hook && f.hookAtContact===false?'You passed the hook gate but raised the hook again. Leave it down until the jet stops.':
    f.crash==='Wing strike'?'The wings were '+round(hit.bank)+'° off deck level. Finish the bank earlier and centre the stick.':
    f.crash==='Hard impact'?'Deck sink was '+round(hit.sink)+' ft/min. Ease the descent before the stern and aim for 720 ft/min.':
    f.crash==='Tail strike'?'The nose was too high at contact. Release the pull sooner and avoid a flare.':
    f.crash==='Ramp strike'?'You reached the stern too low. Start the pull sooner to clear the ramp.':
    f.crash==='Excessive crab'?'The jet crossed the deck sideways. Align the nose before touchdown.':
    f.crash==='Outside landing lane'||f.crash==='Deck excursion'||f.crash==='Island strike'?
      'You left the landing lane to the '+(f.x<0?'left':'right')+'. Correct '+(f.x<0?'right':'left')+' earlier and level the wings.':
    hook && long?'Wheels touched at '+hit.td.toFixed(1)+' m, beyond the '+lastCatch+' m catch limit. '+timing+' If you miss, use full power and climb.':
    hook && f.tooFast?'Too fast to catch a wire. Approach at 145 kt with 57% thrust.':
    f.stalled||f.stall?'The wing stalled. Ease the pull and restore airspeed before climbing.':
    hook && missingCorrection(c,f)?'Pull back on NOW. Release as the bar fills.':
    hook && !hit && f.z>lastCatch?'You flew beyond wire 4 without touching down. '+timing:
    hook?'Line up before the stern and descend onto the deck without flaring.':
    bolt&&f.hookAtContact?'Raise the hook before touchdown for this simulated missed-wire recovery.':
    delay==null||delay>2.5?(delay==null?'Power never reached 92%. ':'Power took '+delay.toFixed(2)+' s. ')+'Reach 92% within 2.5 seconds of FULL POWER.':
    !bolt&&hit?'Pull sooner after full power. The deck is closed.':
    bolt&&!hit?'Keep descending to touchdown. Wait for BOLTER before pulling.':
    lane>aim?'Level the wings and stay closer to the centreline.':
    height<clearance?'You reached '+height+' ft at the finish. Pull fully on cue and climb to at least '+clearance+' ft.':
    'Pull down on cue to establish a climb. Release before the jet stalls.'
  return {ok,score,rows,tip}
}
