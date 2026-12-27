import {surfaceRate, waterStatus} from './traction33.js'

// All three incidents run in the same fixed-step simulation as ordinary
// approaches and departures. Only the jet carries fault and response state.
// Cues describe the next input, never move a control on the player's behalf.
const ft = 3.28084
const { abs, max, min, round } = Math
const first = (label, match) => tape => {
  const index = tape.findIndex(match)
  return index < 0 ? null : { label, index }
}

export const emergencies = [
  {
    id:'gear', name:'Gear jam', airport:'HKG', type:'Approach', level:'Medium', duration:61,
    objective:'Lock the gear by 200 ft AGL, touch down within 16 m of centre and stop before the line.',
    plan:[
      'Tap GEAR or press G. This fictional fault jams the wheels halfway down.',
      'On JAM select UP. Wait for full retraction, then select DOWN again. Keep 48% power.',
      'Bank right on cue. Release to line up. Pull briefly at 25 ft, then hold BRAKE or Space after landing.',
    ],
    opts:{aircraft:1, time:'Night', offset:-19, target:1650},
    initial:{z:-1960, h:118.4, gear:0},
    moveGear, highlight:first('Gear jam', s => s.gearJam32),
  },
  {
    id:'engine', name:'Engine out', airport:'SYD', type:'Departure', level:'Hard', duration:25,
    objective:'Climb to 500 ft on one engine. Stay within 24 m of centre and finish below 12° bank.',
    plan:[
      'Already rolling at full power. At 136 kt pull down to lift off, then release.',
      'The left engine cuts out at 100 ft. Keep full power and let the gear retract.',
      'Watch the drift. Push fully right on RIGHT. Centre the stick on RELEASE and follow any corrections.',
    ],
    opts:{aircraft:0, time:'Day', takeoff:true},
    initial:{z:295, v:85, groundSpeed:85, vz:85*.514444, power:100},
    highlight:first('Engine out', s => s.thrustScale32 === .5),
  },
  {
    id:'brakes', name:'Anti-skid loss', airport:'LHR', type:'Wet runway', level:'Expert', duration:57,
    objective:'Stop before the 2,350 m line in the rain. Three seconds of skidding ruins the tyres.',
    plan:[
      'Hold 48% and pull briefly at 25 ft. Anti-skid is offline on this wet runway.',
      'Hold BRAKE or Space after landing. Let go on RELEASE. At 100% risk the wheels lock and grip drops.',
      'Brake again on HOLD. Repeat until the risk clears below 65 kt, then hold to a stop.',
    ],
    opts:{aircraft:2, time:'Dusk', vis:'Rain', wet:true, target:2350},
    initial:{z:-720, h:53.45, grip32:1, slipRisk32:0, skid32:0},
    highlight:first('Release', s => s.release32),
  },
].map(m => ({...m, emergency:true, art:'op32-'+m.id+'.webp'}))

// First extension sticks halfway in practice, at a variable point in Surprise check. Moving the lever back and
// forth early cannot bypass it. The latch only resets at full retraction.
function moveGear(f, u, dt) {
  if (f.ground || f.contact) return
  if (u.gear != null) f.gearDown32 = u.gear > .5
  if (f.gearDown32) {
    const stop = f.jamPoint32 ?? .5
    f.gear = min(f.reset32 ? 1 : stop, f.gear + dt / 5)
    if (!f.reset32 && f.gear === stop) {
      f.gearJam32 = true
      f.jamAt32 ??= f.t
    }
  } else {
    f.lock32 = undefined
    f.gear = max(0, f.gear - dt / 5)
    if (f.gearJam32 && f.gear === 0) {
      f.reset32 = true
      f.gearJam32 = false
    }
  }
}

// Approximate the effect of offset thrust in the assisted point-mass
// model. Losing the left engine halves available thrust and bends the track
// to the left. The live engine's spool also changes the required correction.
function engineProgress(f,u) {
  // In the surprise departure, a warning BEFORE rotation means a rejected
  // takeoff. The player must close the throttles and build brake pressure.
  if (f.rejectSpeed32) {
    if (!f.rejectAt32 && f.v >= f.rejectSpeed32) f.rejectAt32=f.t
    if (!f.rejectAt32) {
      if (u.brake || u.throttle<92) return 'Early abort'
      return
    }
    if (!f.rolling) return 'Took off after abort call'
    if (f.z>1320) return 'Abort line crossed'
    // Score the decision, not throttle travel (keyboard takes 3.3 s).
    if (u.brake && u.throttle<98) f.rejectDelay32 ??= f.t-f.rejectAt32
    f.drift32=max(f.drift32||0,abs(f.x))
    if (f.groundSpeed<.5) return f.rejectDelay32!=null && u.throttle<5 ? '' : 'Thrust above idle'
    return
  }
  if (f.decision32 && !f.engineAt32 && f.rolling && (u.brake || u.throttle<92)) return 'Early abort'
  f.drift32 = max(f.drift32 || 0, abs(f.x))
  if (f.drift32 > 24) return 'Outside 24 m corridor'
  if (f.h*ft >= (f.failureFt32 ?? 100) && !f.engineAt32) {
    f.engineAt32 = f.t
    f.rightOut32 = !!f.failRight32
  }
  if (!f.engineAt32) return
  f.thrustScale32 = .5
  f.sideForce32 = (f.rightOut32 ? 1 : -1) * (f.power/100)**1.22
  // Lead the release using lateral speed and the bank still to unwind.
  // The gap between start and release thresholds prevents cue chatter.
  const trend = f.x + f.vx*3.5 + f.roll*.39
  if (f.correct32) {
    if (f.correct32*trend >= 1) f.correct32 = 0
  } else if (f.h*ft < 408) {
    if (f.x <= -7.2 && trend < -8) f.correct32 = 1
    if (f.x >= 10 && trend > 13) f.correct32 = -1
  }
  if (!f.done) return
  if (f.hadStall26 || f.h < 152.4) return 'Unstable climb'
  if (abs(f.roll) >= 12) return 'Bank above limit'
  return ''
}

// A simplified wet-pavement fault. Integrate pressure, not button time,
// so a one-frame release cannot restore traction. Once wheels lock, keep
// grip low until the pressure bleeds off, including below the risk band.
function brakeProgress(f, dt) {
  const pressure = f.brakePressure
  const rate = f.slipRate32 == null ? .25*pressure - .7*(1-pressure) : surfaceRate(f)
  f.slipRisk32 = f.v < 65 && f.grip32 === 1
    ? 0 : min(1, max(0, f.slipRisk32 + rate*dt))
  if (f.slipRisk32 >= .73) f.release32 = true
  if (f.slipRisk32 >= 1) f.grip32 = .13
  if (f.slipRisk32 <= .12) {
    f.release32 = false
    f.grip32 = 1
  }
  if (f.v >= 65 && (f.waterAhead33 || f.water33)) f.release32 = true
  if (f.grip32 < 1) {
    f.firstLock33 ??= f.v
    f.skid32 += dt
  }
  f.brakeCue = !f.release32
}

export function emergencyProgress(c, f, u, dt, updateBearing) {
  if (c.sortie.id === 'engine') return engineProgress(f,u)
  const gear = c.sortie.id === 'gear'
  if (gear) {
    // The radio altimeter reads terrain clearance over the harbour, not
    // height above the runway datum. Use that gauge for the deadline too.
    const agl = (f.clearance ?? f.h) * ft
    if (f.gear >= 1 - 1e-8) f.lock32 ??= agl
    else if (agl <= 200) return 'Gear unlocked at 200 ft'
    if (f.lock32 && !f.contact) {
      // Finish the alignment high enough for the bank to settle before
      // the flare. A long held input on final would capture a new heading.
      if (abs(f.turnHold) > .58 || agl < 155) {
        f.bearing26 = abs(f.roll) > 5 ? 'release' : 'hold'
        f.bearingAt26 = f.t
      } else updateBearing(f, -f.x, 2.7)
    }
    if (f.contact && abs(f.contact.offset) > 16) return 'Outside landing corridor'
  }
  if (!f.ground) {
    if (f.h*ft < 30 && u.y > .1) f.pull32 = (f.pull32 || 0) + dt*u.y
    return
  }
  if (gear) f.brakeCue = true
  else {
    brakeProgress(f, dt)
    if (f.skid32 >= 3) return 'Tyres damaged'
  }
  if (f.z >= c.target) return 'Stop line crossed'
  if (f.done && f.contact && !f.v) return ''
}

function engineCue(f, keys) {
  if ((f.lever ?? f.power) < 95) return ['POWER LOW', keys ? 'FULL POWER · W' : 'FULL POWER']
  if (f.rolling) return ['ROTATE AT 136 KT', f.v < 136 ? 'HOLD STRAIGHT' : 'PULL DOWN ↓']
  if (!f.engineAt32) return ['CLIMB · 500 FT', 'RELEASE STICK']
  const steer = f.correct32 === 1 ? 'BANK RIGHT →' : f.correct32 === -1 ? '← BANK LEFT'
    : abs(f.roll) > 7 || abs(f.stickX) > .05 ? 'RELEASE STICK' : 'STICK CENTRED'
  return [f.rightOut32?'RIGHT ENG OUT':'LEFT ENG OUT', steer]
}

function gearCue(f, keys) {
  const down = keys ? 'GEAR DOWN · G' : 'TAP GEAR ↓'
  if (f.gearJam32)
    return ['GEAR JAM', f.gearDown32 ? (keys ? 'GEAR UP · G' : 'TAP GEAR ↑') : 'WAIT FOR UP']
  if (!f.gearDown32) return [f.reset32 ? 'RESET · GEAR UP' : 'GEAR UP', down]
  return ['EXTENDING · '+min(99,round(f.gear*100))+'%', 'WAIT FOR LOCK']
}

export function emergencyCue(c, f, keys) {
  const id = c.sortie.id
  if (id === 'engine') return engineCue(f, keys)
  if (f.ground) {
    const hold = keys ? 'HOLD SPACE' : 'HOLD BRAKE'
    if (id === 'gear' || (f.v < 65 && f.grip32 === 1))
      return ['STOP · '+max(0,round(c.target-f.z))+' M', hold]
    const phase = f.grip32 < 1 ? 'WHEELS LOCKED' : 'SKID RISK '+round(f.slipRisk32*100)+'%'
    return [phase, f.release32 ? (keys ? 'RELEASE SPACE' : 'RELEASE BRAKE') : hold]
  }
  if (id === 'gear' && f.gear < 1-1e-8) return gearCue(f, keys)
  if (f.bounce) return ['BOUNCE', 'RELEASE STICK']
  if (f.h*ft <= 25 || f.pull32)
    return ['FLARE · '+round(f.h*ft)+' FT', f.pull32 >= .36 ? 'RELEASE STICK' : 'PULL DOWN ↓']
  if (id === 'gear' && f.bearing26 !== 'hold') {
    const bank = f.bearing26 === 'right' ? 'BANK RIGHT →' : f.bearing26 === 'left' ? '← BANK LEFT' : 'RELEASE STICK'
    return ['GEAR LOCKED', bank]
  }
  return [id === 'gear' ? 'GEAR LOCKED' : 'ANTI-SKID OFF', 'PULL AT 25 FT']
}

export function emergencyStatus(c, f) {
  const side = abs(f.x)<.5 ? 'CENTRED' : round(abs(f.x))+' M '+(f.x<0?'L':'R')
  if (f.rejectAt32) return max(0,round(1320-f.z))+' M LEFT'
  if (c.sortie.id === 'engine') return side+' / 24 M'
  if (f.ground && f.slipRate32 != null) return waterStatus(f)
  if (f.ground && f.skid32 > 0) {
    const time = min(3, f.skid32).toFixed(1)
    return f.grip32 < 1 ? 'LOCK '+time+' / 3 S' : max(0, round(c.target-f.z))+' M · '+time+' S SKID'
  }
  if (f.ground) return max(0, round(c.target-f.z))+' M TO LINE'
  if (c.sortie.id === 'brakes') return 'WET · 2,350 M'
  return f.lock32 ? side+' / 16 M' : 'LOCK BY 200 FT'
}

export function emergencyTip(c, f) {
  if (c.sortie.id === 'engine') {
    if (f.failed==='Early abort') return 'Maintain full power unless you see ABORT. If the runway stays clear, rotate at 136 kt.'
    if (f.rejectAt32) return 'On ABORT, cut thrust all the way to idle and hold the brake until stopped.'
    if (f.rolling || !f.engineAt32) return 'Keep full power and pull at 136 kt. Release as the aircraft leaves the ground.'
    if (f.failed === 'Bank above limit') return 'Still banked '+round(abs(f.roll))+'° at 500 ft. Release sooner and let the wings settle.'
    if (f.rightOut32) return f.x>0 ? 'The right engine failed. Bank left to oppose the drift, then ease out before 500 ft.' : 'You crossed the centreline. Release the left bank earlier.'
    return 'You drifted '+round(abs(f.x))+' m '+(f.x < 0 ? 'left. Bank right as the jet starts drifting left.' : 'right. Release the right bank sooner.')
  }
  if (c.sortie.id === 'gear') {
    if (!f.lock32 || f.gear < 1-1e-8) return !f.jamAt32 ? 'Select DOWN as soon as the approach begins. Allow time for a complete reset.'
      : !f.reset32 ? 'On JAM select UP once. Wait for full retraction to reset this simulated fault.'
      : 'Select DOWN again as soon as RESET appears. The gear takes five seconds to lock.'
    if (abs(f.contact?.offset ?? f.x) > 16)
      return 'Start correcting as soon as the gear locks. Level the wings early so drift carries you towards the centreline.'
  }
  if (f.skid32 >= 3 && f.slipRate32 != null)
    return 'Three seconds of skidding damaged the tyres. Release when water is ahead. Wait for WATER CLEAR and risk at or below 12% before braking again.'
  if (f.skid32 >= 3) return 'The wheels locked for three seconds. Lift off the brake before risk reaches 100%. Reapply as risk falls below 12%.'
  if (!f.contact) return 'Keep the stick centred at 48% power. Make a short pull at 25 ft and release.'
  if (f.contact.td > 750) return 'You used '+round(f.contact.td)+' m before touchdown. Release the pull sooner to leave space for braking.'
  if (f.slipRate32 != null) return 'Use the gaps between patches. Brake promptly on WATER CLEAR once skid risk falls to 12% or less.'
  return c.sortie.id === 'gear' ? 'Hold the brake as soon as the wheels settle.' : 'Brake as soon as the wheels settle. Release briefly when skid risk builds, then brake again.'
}

export function emergencyScore(c, f, add) {
  if (c.sortie.id === 'engine') {
    if (f.rejectAt32) {
      add('Brake response',450,max(0,f.rejectDelay32-.6),2.8,f.rejectDelay32.toFixed(2)+' s','Close the throttles and brake together on ABORT.')
      add('Stopping margin',350,max(0,f.z-1100),220,round(1320-f.z)+' m left','Apply full braking earlier and keep it held.')
      add('Runway track',200,f.drift32,15,f.drift32.toFixed(1)+' m','Stay close to the centreline while braking.')
      return
    }
    add('Drift',450,f.drift32,32,f.drift32.toFixed(1)+' m peak',f.rightOut32?'Bank left sooner to keep the track near centre.':'Bank right sooner to keep the track near centre.')
    add('Bank',300,f.roll,19,abs(f.roll).toFixed(1)+'° at 500 ft','Release earlier to level out by 500 ft.')
    add('Heading',250,f.heading,8,abs(f.heading).toFixed(1)+'° off track','Use short corrections to stay on runway heading.')
    return
  }
  if (c.sortie.id === 'gear') {
    add('Gear lock',400,max(0,260-f.lock32),85,round(f.lock32)+' ft','Select DOWN promptly once the fault resets.')
    add('Alignment',300,f.contact.offset,22,abs(f.contact.offset).toFixed(1)+' m off centre','Level the wings after the initial correction. Watch where the centreline is moving.')
  } else {
    const patches = f.slipRate32 != null
    add('Grip',400,f.skid32,3,f.skid32.toFixed(1)+' s locked',patches ? 'Release when water is ahead or risk reaches 73%.' : 'Release before the risk reaches 100%.')
    add('Stop',300,max(0,f.z-1950),450,round(c.target-f.z)+' m spare',patches ? 'Brake promptly once clear of water and below 12% risk.' : 'Brake again when skid risk drops below 12%.')
  }
  add('Touchdown',300,max(0,f.contact.sink-280),260,round(f.contact.sink)+' ft/min','At 25 ft make a short pull to soften touchdown.')
}
