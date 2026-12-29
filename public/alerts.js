// All callouts are game aids, independent of the score.
// Use radio height above terrain or the moving deck, not MSL. The two
// low-pass missions intentionally fly with retracted gear and never land.
export function gearWarning(c, f) {
  if (f.ground || f.rolling || f.done || f.gear == null || f.gear >= 1 - 1e-8 ||
      c.sortie?.gearUp || f.bolter || f.wire) return false
  if (c.city45 && f.vs >= -1 && (Math.abs(f.x)>450 || f.z < -5200 || f.z>c.a.len+250)) return false
  const arriving = c.sector === 1 ? f.phase === 'DESCENT' : !c.takeoff
  if (!arriving && !(f.vs < -1 && !f.rolling)) return false
  const height = c.carrier ? f.h - (f.deck ?? 0) : f.clearance ?? f.h
  return height <= 152.4 && f.vs < 1
}

export function warning(c, f) {
  if (f.rejectAt32 && !f.done) return 'ABORT · STOP'
  if (f.ground || f.rolling || f.done) return ''
  if (f.stall) return 'STALL · NOSE DOWN'
  if (f.nearStall) return 'STALL RISK · EASE STICK'
  if(c.hudson){
    if(f.gear>.035)return 'RETRACT GEAR'
    if(Math.abs(f.roll)>15)return 'BANK ANGLE'
    if(f.vs< -6&&f.h<45)return 'SINK RATE'
    return ''
  }
  if (f.shear) return 'WIND SHEAR'
  if (c.carrier) return gearWarning(c, f) ? 'GEAR NOT DOWN' : ''
  // A 2-second sampling interval can miss an entire building. Project the
  // current ground track continuously, including drift and vertical speed.
  const sweep = c.geo?.roof?.sweep
  if ((sweep || c.geo?.stream45?.sweep) && Math.hypot(f.vx || 0, f.vz || 0) > 5) {
    const ahead = { x: f.x + 6*(f.vx || 0), z: f.z + 6*(f.vz || 0), h: f.h + 6*(f.vs || 0) }
    if (sweep?.(f, ahead, null) || c.geo?.stream45?.sweep?.(f, ahead, null)) return 'OBSTACLE · PULL UP'
  }
  if (c.sector === 1) {
    const height = f.clearance ?? f.h
    if (height + Math.min(0, f.vs) * 8 < 45) return 'TERRAIN · PULL UP'
    if (height < 200 && f.vs < -8) return 'SINK RATE'
    if (gearWarning(c, f)) return 'GEAR NOT DOWN'
    if (Math.abs(f.roll) > 40) return 'BANK ANGLE'
    return ''
  }
  const ahead = f.vz || 0
  for (const t of [2, 4, 6, 8]) {
    const z = f.z + ahead * t,
      x = f.x + (f.vx || 0) * t
    const runway = z >= -30 && z <= c.a.len && Math.abs(x) < 32
    if (runway && !c.takeoff) continue
    const ground = c.geo?.altitude(x, z) || 0
    if (f.h + f.vs * t < (c.geo?.roof?.(x, z) ?? -Infinity) + 5)
      return 'OBSTACLE · PULL UP'
    const margin = f.h + f.vs * t - ground
    if (margin < 2 && (!c.takeoff || f.vs < 0 || ground > 8))
      return 'TERRAIN · PULL UP'
  }
  if ((f.clearance ?? f.h) < 46 && f.vs < -9) return 'PULL UP'
  if (gearWarning(c, f)) return 'GEAR NOT DOWN'
  if ((f.clearance ?? f.h) < 105 && f.vs < -6.3) return 'SINK RATE'
  if ((f.clearance ?? f.h) < 50 && Math.abs(f.roll) > 14) return 'BANK ANGLE'
  return ''
}
// Two deceleration phases: an initial transfer to the landing gear / terrain
// and a longer skid. The same analytic trajectory anchors individual debris
// and tyre marks in the world, independent of the rendering frame interval.
export function impactDistance(speed, drag, age) {
  const elapsed = Math.max(0, age)
  return (
    speed *
    ((0.36 * -Math.expm1(-4.3 * elapsed)) / 4.3 +
      (0.64 * -Math.expm1(-drag * elapsed)) / drag)
  )
}

const rad = Math.PI / 180
const sat = (x) => Math.min(1, Math.max(0, x))
export function impactFrame(f, age) {
  age = Math.max(0, age)
  const speed = Math.min(
    155,
    Math.max(0, (f.groundSpeed ?? f.v ?? 0) * 0.514444),
  )
  const water = f.crash === 'Water impact'
  const rolling = f.ground || f.rolling || f.crash === 'Runway excursion'
  const sink = Math.max(0, -(f.vs || 0))
  const strike = /impact|strike|stall|gear up|crab/i.test(f.crash)
  const sharp = /terrain|obstacle|wing/i.test(f.crash)
  const energy = sat(
    (speed / 88) ** 2 * (strike ? 0.76 : 0.35) +
      sat(sink / 14) ** 2 * 0.63 +
      (sharp ? 0.24 : 0),
  )
  const drag = water ? 2.25 : sharp ? 1.6 : strike ? 0.86 + energy * 0.26 : 0.58
  const travel = impactDistance(speed, drag, age)
  const velocity = 0.36 * Math.exp(-4.3 * age) + 0.64 * Math.exp(-drag * age)
  const heading = f.heading || 0
  const bank = f.roll || 0
  const side = Math.sign(Math.abs(bank) > 0.5 ? bank : f.vx || heading) || 1
  const bearing =
    !rolling && Math.hypot(f.vx || 0, f.vz || 0) > 0.1
      ? Math.atan2(f.vx || 0, f.vz || 0)
      : heading * rad
  const floor = f.h - Math.max(0, f.clearance || 0)
  const rebound =
    !water && strike
      ? sat((sink - 3) / 10) * Math.max(0, 2.3 * age - 4.905 * age * age)
      : 0
  const compression = 1 - Math.exp(-age * (water ? 1.6 : 6.8))
  const crush = water || strike || energy > 0.32
  const hullDrop = water
    ? 1.9 * compression + 1.5 * age
    : (crush ? 1.86 : 0.15 + energy * 0.8) * compression
  const yaw = side * (water ? 4 : 24) * energy * (1 - velocity)
  const ringing = Math.sin(age * 16) * Math.exp(-age * 3.9)
  const bite = water ? 8 : 1.3 + 0.7 * energy
  const pitch =
    (f.attitude ?? f.pitch ?? 0) * Math.exp(-age * 7) -
    compression * (crush ? bite : 0.2) -
    ringing * energy * 5
  const roll =
    bank * Math.exp(-age * 5.4) +
    side *
      ((water ? 17 : crush ? 10 : 2) * Math.sqrt(energy) * compression +
        7 * energy * ringing)
  return {
    ...f,
    t: f.t + age,
    ground: false,
    impact: age,
    slide: travel,
    impactFloor: floor,
    impactSpeed: speed,
    impactTrack: bearing,
    impactDrag: drag,
    impactSide: side,
    impactEnergy: energy,
    hullDrop,
    x: f.x + Math.sin(bearing) * travel,
    z: f.z + Math.cos(bearing) * travel,
    h: Math.max(floor, f.h - sink * age - 4.905 * age * age) + rebound,
    attitude: pitch,
    roll,
    heading: heading + yaw,
    power: (f.power || 0) * Math.exp(-age * 2.4),
    fan: (f.fan || 0) + (f.power || 0) * 0.25 * (1 - Math.exp(-age * 2)),
    v: (f.v || 0) * velocity,
    groundSpeed: (speed * velocity) / 0.514444,
    gear: (f.gear ?? 1) * (crush ? 1 - compression : 1),
    done: false,
  }
}

// Short, entirely synthesized one-shots. The existing audio context owns the
// bus, so muting and backgrounding apply to impact sounds as well.
export function impactSound(ctx, f) {
  if (!ctx || ctx.state === 'closed') return
  const { impactEnergy, impactSpeed } = impactFrame(f, 0)
  const water = f.crash === 'Water impact'
  const hard = impactEnergy >= 0.31
  const now = ctx.currentTime
  const scale = 0.24 + 0.76 * Math.sqrt(impactEnergy)
  const noise = ctx.createBuffer(1, 15457, 24000)
  let seed = 1240895
  const pcm = noise.getChannelData(0)
  for (let i = 0; i < pcm.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    pcm[i] = seed / 2147483648 - 1
  }
  const bus = ctx.createGain()
  bus.gain.value = scale
  bus.connect(ctx.destination)
  let remaining = 0
  function burst(delay, rise, duration, gain, from, to, q, filter) {
    const at = now + delay
    const node = ctx.createBufferSource()
    const envelope = ctx.createGain()
    const tone = ctx.createBiquadFilter()
    node.buffer = noise
    node.loop = true
    node.playbackRate.value = 0.83 + ((delay * 9.736) % 0.48)
    tone.type = filter
    tone.Q.value = q
    tone.frequency.setValueAtTime(from, at)
    tone.frequency.exponentialRampToValueAtTime(to, at + duration)
    envelope.gain.setValueAtTime(0.0001, at)
    envelope.gain.linearRampToValueAtTime(gain, at + rise)
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    node.connect(tone).connect(envelope).connect(bus)
    remaining++
    node.onended = () => {
      node.disconnect()
      tone.disconnect()
      envelope.disconnect()
      if (!--remaining) bus.disconnect()
    }
    node.start(at, (delay * 2.1) % 0.57)
    node.stop(at + duration + 0.01)
  }
  // Broad impact followed by a lower body resonance and structural recoil.
  burst(0, 0.008, 0.68, 0.66, water ? 760 : 1680, 145, 0.35, 'lowpass')
  burst(0.026, 0.022, 1.64, 0.9, 199, 57, 2.9, 'lowpass')
  if (water) {
    burst(0.045, 0.17, 1.92, 0.43, 1350, 250, 0.52, 'lowpass')
    burst(0.095, 0.28, 2.35, 0.32, 3800, 690, 0.78, 'bandpass')
    burst(0.37, 0.18, 1.57, 0.55, 710, 155, 0.3, 'lowpass')
  } else {
    // Debris impacts give way to a descending scrape as speed falls.
    burst(0.043, 0.017, 1.76, 0.25, 2650, 290, 1.48, 'bandpass')
    burst(
      0.135,
      0.035,
      2.06,
      0.37,
      860 + impactSpeed * 6,
      124,
      2.72,
      'bandpass',
    )
    if (hard) {
      burst(0.174, 0.005, 0.42, 0.48, 2400, 172, 1.3, 'lowpass')
      for (const d of [0.09, 0.23, 0.31, 0.48, 0.617, 0.91, 1.1])
        burst(
          d,
          0.002,
          0.086 + d * 0.25,
          0.35 / (1 + d * 1.9),
          4570 - 2140 * d,
          680,
          1.56,
          'bandpass',
        )
    }
  }
  return () => bus.disconnect()
}
