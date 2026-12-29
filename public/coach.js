import {width44} from './runways44.js'
import { papi } from './flight.js'
import { speeds } from './fleet.js'

// Flight reviews use the 30 Hz recording, never wall time or score inputs.
const abs = Math.abs
const round = Math.round
const ft = (m) => round(abs(m) * 3.28084)
const side = (x) => (x < 0 ? 'left' : 'right')
const rotate = (c) => (s) => s.rolling && s.v >= speeds(c, s).vr
const pitch = (s) => s.attitude ?? s.pitch ?? 0
const first = (tape, condition) => tape.findIndex(condition)
const key = (touch, keyboard) =>
  globalThis.matchMedia?.('(pointer:coarse)').matches ? touch : keyboard

function peakIndex(tape) {
  let peak = -1
  for (let i = 0; i < tape.length; i++)
    if (peak < 0 || pitch(tape[i]) > pitch(tape[peak])) peak = i
  return peak
}

function widest(f) {
  const offsets = f.ringOffsets || []
  return offsets.indexOf(Math.max(...offsets))
}

// The final is deliberately offset. A lateral miss is measured against
// a closing corridor, not distance from centre at the spawn point.
// Require a sustained error and discard it after a sustained recovery.
function unresolved(tape, bad, good) {
  let issue = -1, since = -1, recovery = -1
  for (let i = 0; i < tape.length; i++) {
    const s = tape[i]
    if (s.contact || s.ground || s.z >= 0) break
    if (bad(s)) {
      recovery = -1
      if (since < 0) since = i
      if (issue < 0 && s.t - tape[since].t >= .6) issue = since
    } else {
      since = -1
      if (good(s)) {
        if (recovery < 0) recovery = i
        if (s.t - tape[recovery].t >= 1.5) issue = -1
      } else recovery = -1
    }
  }
  return issue
}

// Daily landing and free landing share a recording. Keep mission-specific
// callouts, unrecorded flights and ongoing navigation outside this path.
export function landingFocus(c, tape) {
  if (!c.date || c.carrier || c.mission || c.sortie || c.gates || c.route ||
      c.takeoff || c.real || c.abort || c.flareDrill || tape.length < 2) return null
  const end=tape.length-1, f=tape[end], td=f.contact
  if (!f.done || !Number.isFinite(f.t)) return null
  const ref=round(speeds(c, f).ref)
  const at=(label,index,fact,action,detail)=>{
    if(index<0)return null
    const s=tape[index]
    let startIndex=index
    while(startIndex>0 && s.t-tape[startIndex].t<2.5)startIndex--
    return {label,index,startIndex,fact,action,detail,landing:true}
  }
  const from=s=>s.z <= -1000 ? (-s.z/1000).toFixed(1)+' km out' : round(-s.z)+' m out'
  const impact=first(tape,s=>s.contact)
  const flare=first(tape,s=>!s.ground && s.h*3.28084<=25 && s.vs<0)
  const stall=first(tape,s=>s.stall)
  if (stall>=0 && (f.crash==='Stall' || (!td && f.crash && f.t-tape[stall].t<5)))
    return at('Stall',stall,round(tape[stall].v)+' kt at stall','Lower the nose and add power.',
      'Unload the wings before pulling back. Recover speed and level the wings before flaring.')
  const short=!td && f.z<0 && ['Off runway','Water impact','Terrain strike','Obstacle impact'].includes(f.crash)
  if (short) {
    const low=unresolved(tape,s=>papi(s)<2 && s.h-(300-s.z)*.0524 < -3,s=>papi(s)>=2)
    const fact=round(-f.z)+' m short'
    if(low>=0) {
      const s=tape[low], slow=s.v<ref-6
      const action=slow?'Add power sooner.':s.stickY<-.08?'Ease the push earlier.':'Lift the nose gently.'
      return at('Glide low',low,fact,action,
        'Below the glide path '+from(s)+' at '+round(s.v)+' kt. '+(slow?'Recover '+ref+' kt, then settle back on the glide path.':'Use two white and two red lights to check your descent.'))
    }
    if(f.crash!=='Obstacle impact' && f.crash!=='Terrain strike')
      return at('Impact',end,fact,'Reduce the descent sooner.','Keep the aiming blocks steady and watch for two white and two red lights.')
  }
  if ((f.crash==='Off runway' && f.z>=0 && abs(f.x)>width44(c.a)/2) ||
      (!f.crash && td && abs(td.offset)>5 && td.sink<=550)) {
    const x=td?.offset ?? f.x
    const allowed=s=>Math.max(5,abs(tape[0].x)*s.z/Math.min(-1,tape[0].z))
    const delta=s=>s.x*Math.sign(x)-allowed(s)
    const drift=unresolved(tape,s=>delta(s)>7,s=>delta(s)<2)
    const fallback=first(tape,s=>s.z>=-300)
    const i=drift>=0?drift:fallback>=0?fallback:Math.max(0,impact)
    const s=tape[i]
    return at('Line up',i,round(abs(x))+' m '+side(x),'Bank '+side(-x)+' earlier.',
      (s.z<0?'At '+from(s)+' you were '+round(abs(s.x))+' m '+side(s.x)+' of centre. ':'')+'Use a short bank and release before you reach the centreline.')
  }
  if (td && (f.crash==='Hard impact' || (!f.crash && (td.sink>550 || f.bounce))))
    return at(flare>=0?'25 ft':'Touchdown',flare>=0?flare:impact,round(td.sink)+' ft/min at contact','Pull gently at 25 ft.',
      'Start the flare near 25 ft and ease the stick back to centre as the descent slows.')
  if (td && f.crash==='Wing strike') {
    const tilt=abs(td.bank)>15
    return at('Touchdown',impact,round(abs(tilt?td.bank:f.heading))+'° '+(tilt?'bank':'off heading'),
      tilt?'Level the wings sooner.':'Align with the runway.',
      'Finish the turn earlier and hold the wings level through the flare.')
  }
  if (td && f.crash==='Gear up') {
    const index=first(tape,s=>s.h<152.4 && s.gear<1-1e-8)
    return at('Gear',index<0?impact:index,'Gear up at contact','Lower the gear sooner.',
      'Select gear down at least five seconds before touchdown and confirm the green lights.')
  }
  if (f.crash==='Runway excursion') {
    if (abs(f.x)>width44(c.a)/2) {
      const index=first(tape,s=>s.ground && s.x*Math.sign(f.x)>12)
      return at('Drift',index<0?end:index,round(abs(f.x))+' m '+side(f.x),'Steer '+side(-f.x)+' sooner.',
        'Use small corrections during rollout. Centre the stick before you reach the line.')
    }
    const cue=first(tape,s=>s.brakeCue)
    return at(cue<0?'Runway end':'Brake cue',cue<0?end:cue,round(f.v)+' kt at the end','Brake earlier.',
      'Keep the touchdown near the aiming blocks and hold the brakes from BRAKE NOW.')
  }
  if (f.crash==='Missed runway') {
    const fast=f.v>215, slow=f.v<45
    return at('Missed',end,round(f.v)+' kt',fast?'Reduce power.':slow?'Add power sooner.':'Keep the runway in sight.',
      fast||slow?'Use small changes in power to hold '+ref+' kt.':'Correct the approach with short, shallow banks. Release as the runway comes to centre.')
  }
  if (!td && f.crash)
    return at('Impact',end,round(f.v)+' kt at impact','Check terrain clearance.',
      'Stay aligned with the approach lights and correct a low glide path before you reach the threshold.')
  if (f.crash || !td) return null
  const over=f.z-c.target
  if(abs(over)>40 && td.td<=550) {
    const cue=first(tape,s=>s.brakeCue)
    const brake=first(tape,s=>s.ground && s.brakePressure>.1)
    const showCue=cue>=0 && (brake<0 || cue<=brake)
    const index=showCue?cue:brake
    if(index>=0) return at(showCue?'Brake cue':'Braking',index,
      round(abs(over))+' m '+(over>0?'past the line':'before the line'),
      over>0?'Brake sooner.':'Coast longer.', 
      cue>=0 && brake>=0 && tape[brake].t-tape[cue].t>.65
        ? 'Brake pressure built '+(tape[brake].t-tape[cue].t).toFixed(1)+' s after the cue. Hold the brake from BRAKE NOW.'
        : 'Use BRAKE NOW to time your stop. Hold the brake until the aircraft is still.')
  }
  if(td.speed>ref+7) {
    const fast=unresolved(tape,s=>s.v>ref+7,s=>s.v<ref+3)
    if(fast>=0)return at('Fast',fast,round(td.speed)+' kt at contact','Reduce power earlier.',
      'Speed crossed '+(ref+7)+' kt '+from(tape[fast])+'. Aim for '+ref+' kt before the flare.')
  }
  if(td.td>550) return at('Touchdown',impact,round(td.td)+' m past threshold','Shorten the flare.',
    'Aim for the landing blocks. Ease off the pull as soon as your descent slows.')
  return at('Touchdown',impact,round(abs(over))+' m from the line',
    td.sink>360?'Try a softer flare.':'Repeat this approach.',
    'Touchdown '+abs(td.offset).toFixed(1)+' m from centre at '+round(td.sink)+' ft/min. Review your flare and brake timing.')
}


export function replayMarker(c, tape) {
  const f = tape.at(-1)
  if (!f) return null
  const focus = landingFocus(c, tape)
  if (focus) return focus
  if (c.sortie?.highlight) {
    const cue = c.sortie.highlight(tape)
    if (cue) return cue
  }
  function mark(label, fn) {
    const index = first(tape, fn)
    return index < 0 ? null : { index, label }
  }
  const end = (label) => ({ index: tape.length - 1, label })
  if (c.carrier) {
    if(c.deckDrill?.stage==='foul' && f.signal28!=null)
      return mark('Wave off',s=>s.signal28!=null)
    if (f.wire) return mark('Wire '+f.wire, (s)=>s.wire)
    return mark('Bolter', (s)=>s.bolter) || mark('Touchdown', (s)=>s.contact) || end(f.crash?'Impact':'Wave-off')
  }
  if (c.abort) return mark('Abort', (s) => s.abortNow) || end('Stop')
  if (f.stalled || f.crash === 'Stall')
    return mark('Stall', (s) => s.stall) || end('Stall')
  if (f.crash && f.crash !== 'Rotation missed' && !f.contact)
    return end('Impact')
  if (c.gates) {
    const i =
      c.replayGate ?? (f.failed ? f.passed || 0 : Math.max(0, widest(f)))
    const label = 'Gate ' + (i + 1)
    return (
      mark(
        label,
        (s) => s.ringPasses?.[i] || s.passed > i || s.z >= c.gates[i].z,
      ) || end(label)
    )
  }
  if (c.takeoff) {
    if (c.mission?.index === 6 && f.drift > 6)
      return mark('Drift', (s) => s.drift > 6)
    return mark('Rotate', rotate(c)) || mark('Liftoff', (s) => s.liftoff)
  }
  if (c.mission && f.ground && !f.crash && abs(f.z - c.target) > 40) {
    const braking =
      mark('Brake cue', (s) => s.brakeCue) ||
      mark('Braking', (s) => s.brakePressure > 0.1)
    if (braking) return braking
  }
  return mark('Touchdown', (s) => s.contact) || (f.crash ? end('Impact') : null)
}

export function replayMarkers(c, tape) {
  const main = replayMarker(c, tape)
  const list = main ? [main] : []
  const add = (label, index) => {
    if (index >= 0 && !list.some((m) => m.label === label))
      list.push({ label, index })
  }
  const f = tape.at(-1)
  if (!f) return []
  if (main?.landing && f.crash && !f.contact && main.index<tape.length-1) add('Impact',tape.length-1)
  if (main?.landing && f.crash==='Runway excursion' && main.index<tape.length-1) add('Exit',tape.length-1)
  if(c.hudson){
    add('35 ft',first(tape,s=>s.h<=10.67&&s.vs<0&&!s.ground))
    add('Water entry',first(tape,s=>s.contact))
    if(f.ground && !f.crash)add('Afloat',tape.length-1)
  }else if (c.carrier) {
    if (c.deckDrill?.qualification) {
      add('Lower hook',first(tape,s=>s.hookAt28!=null))
      add('Power call',first(tape,s=>s.signal28!=null && c.deckDrill.stage==='bolter'))
      add('Full power',first(tape,s=>s.full28!=null))
      add('Climb',first(tape,s=>s.lift28 && s.vs>0 && !s.ground))
    }
    add('Stern', first(tape, (s)=>s.z>=0))
    add('Touchdown', first(tape,(s)=>s.contact))
    if (f.crash) add('Impact',tape.length-1)
  } else if (c.sortie?.drop) {
    add('Drop cue', first(tape, (s)=>s.brakeCue))
    add('Release', first(tape, (s)=>s.package26))
    add('Splashdown', first(tape,(s)=>s.package26 && s.t>=s.package26.when+s.package26.t))
  } else if (c.gates) {
    c.gates.forEach((g, i) => {
      const leg = gateLeg(c, tape, i)
      if (!leg) return
      const label = 'Gate ' + (i + 1)
      add(label, leg.end)
      // Keep the pin at passage, but play from just before the first control
      // movement. A straight approach still gets eight seconds of context.
      const onset = leg.bankAt ?? leg.end - 7 * 30
      list.find((m) => m.label === label).startIndex = Math.max(
        0,
        leg.start - 30,
        Math.min(onset - 30, leg.end - 4 * 30),
      )
    })
  } else if (c.abort) {
    add(
      'Braking',
      first(tape, (s) => s.abortNow && s.brakePressure > 0.1),
    )
  } else if (c.takeoff) {
    add('Rotate', first(tape, rotate(c)))
    add(
      'Liftoff',
      first(tape, (s) => s.liftoff),
    )
    const p = peakIndex(tape)
    if (f.liftoff && pitch(tape[p]) > 1) add('Pitch', p)
    if ((c.real || c.manual) && f.liftoff)
      add(
        'Gear',
        first(tape, (s) => s.liftoff && s.gear < 0.999),
      )
  } else {
    add(
      '25 ft',
      first(tape, (s) => s.h * 3.28084 <= 25 && s.vs < 0 && !s.ground),
    )
    add(
      'Touchdown',
      first(tape, (s) => s.contact),
    )
    add(
      'Brake cue',
      first(tape, (s) => s.brakeCue),
    )
    add(
      'Braking',
      first(tape, (s) => s.ground && s.brakePressure > 0.1),
    )
    if (f.bounce)
      add(
        'Bounce',
        first(tape, (s) => s.bounce),
      )
  }
  add(
    'Stall',
    first(tape, (s) => s.stall),
  )
  return list.sort((a, b) => a.index - b.index)
}

// Review each leg in isolation. Using only the signed miss would advise
// another turn even when the pilot simply held the original bank too long.
function gateLeg(c, tape, i) {
  const crossing = (n) =>
    first(tape, (s) => s.ringPasses?.[n] || s.passed > n || s.z >= c.gates[n].z)
  const end = crossing(i)
  if (end < 0) return null
  const start = i ? Math.max(0, crossing(i - 1)) : 0
  let bankAt,
    left = 0,
    right = 0
  for (let j = start; j <= end; j++) {
    const s = tape[j]
    const bank = s.roll || 0
    if (abs(s.stickX) > 0.06 || abs(bank) > 1) bankAt ??= j
    // Weight actual bank over the leg. A brief countersteer at the ring
    // should not hide the turn that brought the jet across the centre.
    if (bank < -1) left -= bank
    if (bank > 1) right += bank
  }
  return { start, end, bankAt, left, right }
}

function steering(dx, dy, c, tape, i) {
  if (abs(dx) >= abs(dy)) {
    const leg = gateLeg(c, tape, i)
    if (leg) {
      const needed = c.gates[i].x - tape[leg.start].x
      const turn = Math.sign(needed)
      // A corrective bank after crossing the target can cancel (or exceed)
      // the initial bank. Use the actual displacement for this case.
      if (
        leg.bankAt != null &&
        abs(needed) > 1 &&
        turn * dx > 0 &&
        abs(dx) > 0.5
      ) {
        return `Release your ${side(turn)} bank sooner. Let the wings level before the ring centres.`
      }
      const toward = turn < 0 ? leg.left : leg.right
      const away = turn < 0 ? leg.right : leg.left
      if (leg.bankAt != null && abs(needed) > 1 && toward > Math.max(5, away)) {
        if (leg.bankAt - leg.start > (leg.end - leg.start) * 0.35)
          return `Start your ${side(turn)} bank earlier to give the jet time to turn.`
        return `Hold your ${side(turn)} bank a little longer before levelling out.`
      }
    }
    return `Bank ${side(-dx)} earlier and level out as the ring centres.`
  }
  return dy > 0
    ? 'Nudge the stick up to descend sooner.'
    : 'Pull the stick down gently to reduce your descent.'
}
function gates(c, f, tape) {
  const g = c.gates[f.passed || 0]
  if (!g) {
    const i = widest(f),
      hit = f.ringPasses?.[i]
    if (!hit)
      return 'All three rings cleared. Try starting your next turn as you cross each ring.'
    return hit.distance < 1
      ? 'All three rings within 1 m of centre. Tap any gate to review its approach.'
      : `Widest pass at gate ${i + 1}. ${steering(hit.dx, hit.dy, c, tape, i)} Tap a gate to replay its approach.`
  }
  const x = f.x - g.x,
    y = f.h - g.h,
    missed = Math.hypot(x, y) - g.radius
  const distance = missed < 0.1 ? 'under 0.1' : missed.toFixed(1)
  const offsets = []
  if (abs(x) >= 0.05) offsets.push(`${abs(x).toFixed(1)} m ${side(x)}`)
  if (ft(y) > 0) offsets.push(`${ft(y)} ft ${y < 0 ? 'low' : 'high'}`)
  return `You missed the ring by ${distance} m. You were ${offsets.join(' and ')}. ${steering(x, y, c, tape, f.passed || 0)}`
}

// The same 1° pitch threshold is used by the takeoff facts panel.
function climbReview(c, f, tape) {
  const vr = round(speeds(c, f).vr)
  const rise = tape.find((s) => s.rolling && s.pitch >= 1)
  const peak = tape[peakIndex(tape)]
  const max = peak ? pitch(peak) : pitch(f)
  const diff = max - 12
  const delta = rise ? round(rise.v) - vr : 0
  const gear = tape.find((s) => s.liftoff && s.gear < 0.999)
  const after =
    gear && f.offTime != null ? Math.max(0, gear.t - f.offTime) : null
  const actualGear = f.gear < 0.01 ? 'Up' : f.gear > 0.99 ? 'Down' : 'Moving'
  const metrics = [
    ['Peak pitch', max.toFixed(1) + '°', c.real && abs(diff) > 1.5],
    [c.real ? 'Pitch target' : 'Rotate at', c.real ? '12°' : vr + ' kt'],
    ...(c.real || c.manual
      ? [
          [
            !f.liftoff ? 'Liftoff' : after == null ? 'Gear' : 'Gear selected',
            !f.liftoff
              ? 'Missed'
              : after == null
                ? actualGear
                : '+' + after.toFixed(1) + ' s',
            !f.liftoff || f.gear > 0.01,
          ],
        ]
      : [
          [
            'Liftoff',
            f.liftoff
              ? round(tape.find((s) => s.liftoff)?.v ?? f.v) + ' kt'
              : '—',
          ],
        ]),
  ]
  let notes = []
  const stall = tape.find((s) => s.stall)
  if (stall)
    notes.push(
      `Stall at ${round(stall.v)} kt. Lower the nose, level the wings and add power.`,
    )
  if (!rise && !f.liftoff)
    notes.push(
      `At ${vr} kt, ${key('pull down on the stick', 'hold ↓')} until liftoff.`,
    )
  if (rise && abs(delta) > 3)
    notes.push(
      `Rotation was ${abs(delta)} kt ${delta > 0 ? 'late' : 'early'}. Pull at ${vr} kt.`,
    )
  else if (rise && !stall) notes.push('Rotation within 3 kt of target.')
  if (f.liftoff && c.real) {
    if (diff > 1.5)
      notes.push(
        `You peaked ${diff.toFixed(1)}° high. Ease off as pitch approaches 12°.`,
      )
    else if (diff < -1.5)
      notes.push('Build pitch smoothly toward 12° after rotation.')
    else if (!stall) notes.push('Peak pitch within 1.5° of target.')
  }
  if (f.liftoff && (c.real || c.manual) && f.gear > 0.01) {
    notes.push(
      `Gear ${actualGear === 'Down' ? 'still down' : 'still moving'}. ${key('Tap GEAR', 'Press G')} as soon as you climb.`,
    )
  } else if (after != null && after > 3)
    notes.push('Select gear up earlier, once the climb is positive.')
  if (f.crash === 'Runway excursion' && abs(f.x) > width44(c.a)/2)
    notes.unshift(
      `Left the runway on the ${side(f.x)}. Use smaller steering inputs.`,
    )
  if (notes.length === 0)
    notes.push(
      f.crash
        ? 'Keep full power and level the wings during climb.'
        : 'Clear of the runway. Practise holding the centreline in a crosswind.',
    )
  return [metrics, notes.join(' ')]
}
function landingReview(c, f, tape) {
  const td = f.contact
  const ref = round(speeds(c, f).ref)
  const stall = tape.find((s) => s.stall)
  const brake = tape.find((s) => s.ground && s.brakePressure > 0.1)
  const cue = tape.find((s) => s.brakeCue)
  const delay = cue && brake ? brake.t - cue.t : null
  const over = f.z - c.target
  const final = tape.find((s) => s.h * 3.28084 <= 50 && !s.ground)
  const metrics = [
    [
      'At 50 ft',
      final ? round(final.v) + ' kt' : '—',
      final && abs(final.v - ref) > 6,
    ],
    [
      td ? 'Bank at contact' : 'Last bank',
      abs(td?.bank ?? f.roll ?? 0).toFixed(1) + '°',
      abs(td?.bank ?? f.roll ?? 0) > 6,
    ],
    delay != null
      ? [
          'Brake timing',
          delay < -0.05 ? 'Early' : abs(delay).toFixed(1) + ' s',
          delay < -0.05 || delay > 0.65,
        ]
      : td
        ? ['Rollout', round(Math.max(0, f.z - td.td)) + ' m']
        : ['Last speed', round(f.v) + ' kt', f.v < ref - 12],
  ]
  const target = `${ref} kt`
  let note
  if (f.crash === 'Stall' || stall)
    note = `Stall at ${round((stall || f).v)} kt. Ease forward and add power. Return to ${target} before flaring.`
  else if (f.crash === 'Gear up')
    note =
      'Select gear down at least 5 s before touchdown. Check the green lights.'
  else if (f.crash === 'Wing strike')
    note =
      'Level the wings before touchdown. Align the nose with the runway using small rudder inputs.'
  else if (f.crash === 'Excessive crab')
    note = `You touched down ${round(abs(f.heading))}° off heading. Ease in opposite rudder to align with the runway.`
  else if (f.crash === 'Runway excursion')
    note =
      abs(f.x) > width44(c.a)/2
        ? `You left the runway on the ${side(f.x)}. Use small corrections at touchdown.`
        : c.real
          ? 'Close the throttle, deploy spoilers and select reverse before holding the brakes.'
          : 'Touch down near the aiming blocks and hold the brake at BRAKE NOW.'
  else if (f.crash === 'Terrain strike' || f.crash === 'Obstacle impact')
    note =
      'Keep the approach lights in sight and correct the descent before the terrain warning.'
  else if (!td) {
    if (f.z < 0)
      note = `You came down ${round(abs(f.z))} m short. Hold ${target} and two white, two red lights on final.`
    else if (abs(f.x) > width44(c.a)/2)
      note = `You missed ${round(abs(f.x))} m ${side(f.x)}. Steer ${side(-f.x)} earlier and straighten before the threshold.`
    else
      note = `Aim for the first large blocks at ${target}. Reduce pitch if the jet starts to float.`
  } else if (td.sink > 550 || f.bounce || f.crash === 'Hard impact')
    note = `${round(td.sink)} ft/min at contact. At 25 ft, pull gently to slow the descent. Release before the nose rises too far.`
  else if (abs(td.offset) > 5)
    note = `Touchdown ${abs(td.offset).toFixed(1)} m ${side(td.offset)} of centre. Steer ${side(-td.offset)} earlier and level out before the flare.`
  else if (td.speed > ref + 7 || td.td > 550)
    note = `Carry ${target} on final. Extra speed and a long flare can both delay touchdown.`
  else if (c.real)
    note = `Stopped with ${round(c.a.len - f.z)} m remaining. ${!f.armed ? 'Arm the spoilers before final to reduce the ground roll.' : !tape.some((s) => s.revOn) ? 'Select reverse above 52 kt to shorten rollout.' : 'Spoilers and reverse helped slow the jet.'}`
  else if (abs(over) > 40) {
    if (over < 0)
      note =
        delay != null && delay < 0
          ? 'You braked before the cue. Coast until BRAKE NOW, then hold the brake.'
          : 'You stopped short. Coast slightly longer before holding the brake.'
    else
      note =
        delay != null && delay > 0.65
          ? `Braking began ${delay.toFixed(1)} s after the cue. Start on BRAKE NOW and keep holding.`
          : 'You rolled past the line. Hold the brake from BRAKE NOW until the jet stops.'
  } else
    note =
      'Stopped within 40 m of the line. Try a gentler flare while keeping the wings level.'
  return [metrics, note]
}

export function flightReview(c, f, tape = [], focus = null) {
  f ??= tape.at(-1)
  if (!f) return ''
  const [cells, note] = c.takeoff
    ? climbReview(c, f, tape)
    : landingReview(c, f, tape)
  return `<section class="flightCoach" aria-label="Flight review"><div class="fcStats">${cells.map(([name, value, flag]) => `<div${flag ? ' class="attention"' : ''}><small>${name}</small><b>${value}</b></div>`).join('')}</div><p>${focus?.detail || note}</p></section>`
}

function takeoff(c, f, tape) {
  const at = tape.find(rotate(c))
  const control =
    `At ${round(speeds(c, f).vr)} kt, pull the stick down or hold ↓ until the wheels lift.`
  if (f.crash === 'Rotation missed') {
    if (!at) return control
    const pull = tape.find((s) => s.rolling && s.t >= at.t && s.stickY > 0.1)
    const dt = ((pull || f).t - at.t).toFixed(1)
    if (!pull) return `No pull detected in the ${dt} s after ROTATE. ${control}`
    if (+dt >= 1)
      return `You pulled ${dt} s after ROTATE at ${round(pull.v)} kt. ${control}`
    return `You started pulling at ${round(pull.v)} kt. Pull farther and hold until the wheels lift.`
  }
  if (c.mission?.index === 6 && f.drift > 6)
    return `You drifted ${(f.drift - 6).toFixed(1)} m beyond the 6 m limit. Use small steering taps against the crosswind while on the runway.`
  if (c.mission?.index === 6 && f.gear >= 0.01 && f.h >= 152.4)
    return `Gear was still ${round(100 * f.gear)}% down at 500 ft. Tap GEAR or press G as soon as you have a positive climb.`
  if (f.rolling)
    return `You reached ${round(f.v)} kt. Hold W or raise the throttle to 100%. Release the brake and keep the nose straight.`
  if (f.crash)
    return `Your peak was ${ft(f.peak || 0)} ft. Keep full power and release the stick after liftoff to establish a steady climb.`
  if (at && f.offTime)
    return `Liftoff ${(f.offTime - at.t).toFixed(1)} s after ROTATE. You climbed clear of the runway.`
  return 'Climb established. You reached the target altitude.'
}

export function flightTip(c, f, tape = []) {
  const td = f.contact
  if (td && c.zone && !f.crash) {
    const z = c.zone, delta=td.td-z.aim
    if (Math.abs(delta)>z.radius)
      return 'First contact was '+Math.round(Math.abs(delta))+' m '+(delta<0?'before the gold stripe. Carry the flare a little longer.':'past the gold stripe. Avoid excess speed and ease the flare later.')
    if (Math.abs(td.offset)>z.width)
      return 'The touchdown distance was good. Correct the drift '+(td.offset>0?'left':'right')+' earlier and level the wings before the box.'
    if (td.sink>z.sink) return 'Inside the box, but too firm. Start easing the nose up slightly earlier.'
    if (Math.abs(f.z-c.target)>z.stop)
      return 'The box was good. '+(f.z>c.target?'Start braking sooner.':'Coast longer before full braking.')
  }
  if (f.crash === 'Runway excursion' && f.z <= c.a.len)
    return `You left the runway ${abs(f.x).toFixed(1)} m ${side(f.x)} of centre. Use shorter taps ${side(-f.x)} to stay aligned.`
  if (c.abort) {
    if (!f.rolling)
      return 'The nose came up during the abort. Leave the stick centred while you idle the throttle and hold the brake.'
    if (!f.abortNow)
      return `You ended the run at ${round(f.v)} kt. Reach 90 kt before braking.`
    if (f.z > 1050)
      return `You crossed the limit at ${round(f.groundSpeed)} kt. At 90 kt, hold the brake and cut power together.`
    return `You stopped with ${round(1050 - f.z)} m to spare.`
  }
  if (f.crash === 'Stall' || (c.takeoff && f.stalled)) {
    const s = tape.find((s) => s.stall) || f
    return `Stall at ${round(s.v)} kt and ${ft(s.h)} ft. Ease the stick forward and add power before pulling again.`
  }
  if (c.gates && !f.crash) return gates(c, f, tape)
  if (c.takeoff) return takeoff(c, f, tape)
  const ref = round(speeds(c, f).ref)
  if (f.crash === 'Runway excursion')
    return `You reached the runway end at ${round(f.groundSpeed)} kt. Aim for the first large blocks, then brake sooner.`
  if (f.crash === 'Wing strike')
    return 'The wing touched down first. Finish turning earlier and level the wings before the flare.'
  if (f.crash === 'Gear up')
    return 'Lower the gear before final and wait for the green indicators.'
  if (td) {
    if (f.crash === 'Hard impact' || (c.mission?.index === 7 && td.sink >= 650))
      return `Touchdown was ${round(td.sink)} ft/min. At 25 ft, ease the stick down or tap ↓ to slow the descent.`
    if (c.mission?.index === 7 && abs(td.offset) > 6)
      return `You touched down ${abs(td.offset).toFixed(1)} m ${side(td.offset)}. Steer ${side(-td.offset)} earlier and level out inside 6 m.`
    if (abs(f.z - c.target) > 40) {
      if (f.z < c.target)
        return 'You stopped short. Release the brake when prompted and coast until BRAKE NOW appears.'
      if (td.td > 550)
        return `You floated ${round(td.td)} m beyond the threshold. Hold ${ref} kt and flare briefly over the aiming blocks.`
      const cue = tape.find((s) => s.ground && s.brakeCue)
      const brake = tape.find((s) => s.ground && s.brakePressure > 0.1)
      const delay = brake && cue ? brake.t - cue.t : 0
      return (
        (delay > 0.8
          ? `Braking began ${delay.toFixed(1)} s late.`
          : 'You rolled beyond the stop line.') +
        ' Hold the brake from BRAKE NOW until stopped.'
      )
    }
    return 'You stopped within 40 m of the line. Try a softer touchdown with a short flare at 25 ft.'
  }
  if (f.stall)
    return 'Speed fell too low. Add power and lower the nose gently to restore airflow.'
  if (
    f.z < 0 &&
    ['Water impact', 'Off runway', 'Terrain strike'].includes(f.crash)
  )
    return `You came down ${round(-f.z)} m short of the runway. Hold ${ref} kt and aim for two white and two red lights.`
  if (abs(f.x) > width44(c.a)/2)
    return `You were ${round(abs(f.x))} m ${side(f.x)} of centre. Bank ${side(-f.x)} earlier and level out before the threshold.`
  return `Fly at ${ref} kt. Use small pitch corrections to hold two white and two red lights until the flare.`
}
