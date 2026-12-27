import { stickDead28 } from './stick28.js'
// All input profiles preserve full movement. A small dead band keeps
// thumb jitter from changing the flight path. The practice pad and the
// live controls use this same function, including on touch cancellations.
export function stickResponse(value, feel = 'standard', dead = .07) {
  const a = Math.min(1, Math.max(0, (Math.abs(value) - dead) / (1 - dead)))
  const linear = feel === 'fine' ? .34 : feel === 'direct' ? 1 : .72
  return Math.sign(value) * a * (linear + (1 - linear) * a)
}
export function keyResponse(value, precision) {
  return precision ? value * .38 : value
}
const modes = ['standard', 'fine', 'direct']
function stored(k) {
  try { return localStorage.getItem(k) } catch { return null }
}
function remember(k, v) {
  try { localStorage.setItem(k, v) } catch {}
}
let feel = stored('arc.stick20')
if (!modes.includes(feel)) feel = 'standard'
// Tune the centre sensitivity separately on both axes while retaining full
// travel. The rational curve stays smooth and strictly monotonic.
export function tuneAxis(value, percent=100) {
  const v = Math.max(-1, Math.min(1, value))
  if (!Number.isFinite(percent) || percent === 100) return v
  const k = Math.min(1.5, Math.max(.5, percent / 100))
  return v*k / (1+(k-1)*Math.abs(v))
}
const settings = ['bank','pitch'].map(axis=>{
  const n = Number(stored('arc.'+axis+'25'))
  return n>=50 && n<=150 ? Math.round(n/5)*5 : 100
})
export const stickAxis = (value, axis=0) => tuneAxis(stickResponse(value, feel, stickDead28()),settings[axis])

export function installTraining() {
  const $ = key => document.getElementById(key)
  const sheet = document.createElement('dialog')
  sheet.id = 'training20'
  sheet.setAttribute('aria-labelledby','trainingTitle')
  sheet.innerHTML = `<header><h2 id="trainingTitle">Controls</h2><button id="closeTraining" aria-label="Close controls">×</button></header>
    <div class="tune20"><label>Stick response<select id="stickFeel">
    <option value="standard">Standard</option><option value="fine">Fine control</option><option value="direct">Direct</option>
    </select></label><label>Menu text<select id="menuText"><option>Regular</option><option>Large</option></select></label></div>
    <p id="feelNote"></p>
    <details class="trim25"><summary>Fine tune touch and mouse</summary>
      <p>Lower the centre sensitivity for smaller movements. Full stick always gives full control.</p>
      ${['Bank','Pitch'].map((axis,i)=>`<label>${axis}<output id="axisLevel25-${i}"></output><input id="axis25-${i}" aria-label="${axis} sensitivity" type="range" min="50" max="150" step="5"></label>`).join('')}
      <button id="trimDefault25" type="button">Restore defaults</button>
    </details>
    <div class="sandbox20">
    <div id="trainer" role="group" aria-label="Practice stick. Drag or use arrow keys." tabindex="0">
    <span></span></div>
    <div><small>STICK TEST</small><output id="axisReport">Level</output><p>Drag or use arrows. Pull down to raise the nose. Release to centre.</p></div></div>
    <dl><dt>Bank</dt><dd>Stick left/right · ← → or A/D</dd>
    <dt>Pitch</dt><dd>Stick up or down · ↑ ↓</dd>
    <dt>Fine input</dt><dd>Hold Shift with arrows or A D</dd>
    <dt>Thrust</dt><dd>Right slider · W S</dd>
    <dt>Gear</dt><dd>Tap GEAR or G in flight · green DOWN before landing</dd>
    <dt>Flaps</dt><dd>Tap FLAPS or F · 0%, 50%, 100%</dd>
    <dt>Brake</dt><dd>Hold Brake or Space on the ground</dd>
    <dt>Fighter</dt><dd>Hook or J to catch wires. In gusts, rudder or Q/E to steer. Air brake or Space slows the jet.</dd>
    <dt>View</dt><dd>Camera or C · Drag open sky to orbit</dd>
    <dt>Pause</dt><dd>Pause or Esc · R to restart</dd></dl>
    <button id="doneTraining" class="primary">Done</button>`
  document.body.append(sheet)
  const pad = $('trainer'), select = $('stickFeel'), size = $('menuText')
  const knob = pad.firstElementChild, report = $('axisReport')
  let pointer = null
  const keys = new Set()
  function show(x, y) {
    knob.style.transform = `translate(${x * 34}px,${y * 34}px)`
    const line = (v, a, b) => v ? (v < 0 ? a : b) + ' ' + Math.round(Math.abs(v) * 100) + '%' : ''
    report.textContent = [line(x,'Left','Right'),line(y,'Nose down','Nose up')].filter(Boolean).join(' · ') || 'Level'
  }
  function reset() {
    if (pointer != null && pad.hasPointerCapture(pointer)) pad.releasePointerCapture(pointer)
    pointer = null
    keys.clear()
    show(0, 0)
  }
  const axes = ['bank','pitch'].map((axis,i)=>{
    const input = $('axis25-'+i)
    const value = $('axisLevel25-'+i)
    input.value = settings[i]
    value.textContent = input.value+'%'
    input.oninput = () => {
      settings[i] = Number(input.value)
      value.textContent = input.value+'%'
      remember('arc.'+axis+'25',input.value)
    }
    return input
  })
  $('trimDefault25').onclick = () => {
    for (const input of axes) {
      input.value = 100
      input.oninput()
    }
    select.value = 'standard'
    select.onchange()
    reset()
  }
  select.value = feel
  function note() {
    $('feelNote').textContent = {
      standard: 'Balanced for short corrections and longer turns.',
      fine: 'Smaller corrections near centre for lining up and flaring. Full travel still gives full control.',
      direct: 'A linear response beyond the dead zone for quicker corrections.'
    }[feel]
  }
  note()
  select.onchange = () => {
    feel = select.value
    remember('arc.stick20', feel)
    note()
  }
  size.selectedIndex = stored('arc.type20') === 'large' ? 1 : 0
  function type() { document.documentElement.classList.toggle('large20', size.selectedIndex === 1) }
  type()
  size.onchange = () => {
    type()
    remember('arc.type20', size.selectedIndex === 1 ? 'large' : 'normal')
  }
  function move(e) {
    if (pointer !== e.pointerId) return
    const rect = pad.getBoundingClientRect()
    show(stickAxis(((e.clientX-rect.left)/rect.width-.5)*2.6),
      stickAxis(((e.clientY-rect.top)/rect.height-.5)*2.6,1))
  }
  pad.onpointerdown = e => {
    if (pointer !== null) return
    pointer = e.pointerId
    pad.setPointerCapture(pointer)
    move(e)
  }
  pad.onpointermove = move
  pad.onlostpointercapture = pad.onpointercancel = pad.onpointerup = e => {
    if (e.pointerId === pointer) reset()
  }
  pad.onblur = reset
  pad.onkeydown = pad.onkeyup = e => {
    if (!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyA','KeyD','ShiftLeft','ShiftRight'].includes(e.code)) return
    e.preventDefault()
    if (e.type === 'keydown') keys.add(e.code)
    else keys.delete(e.code)
    show(keyResponse((keys.has('ArrowRight') || keys.has('KeyD')) - (keys.has('ArrowLeft') || keys.has('KeyA')), e.shiftKey),
      keyResponse(keys.has('ArrowDown') - keys.has('ArrowUp'), e.shiftKey))
  }
  sheet.onclose = reset
  $('closeTraining').onclick = $('doneTraining').onclick = () => sheet.close()
  $('pausedTraining').onclick = () => sheet.showModal()
  return () => sheet.showModal()
}

// Flight card descriptions correspond to the mission judge. Times are
// estimates for a successful flight, including runway roll where applicable.
const durations = ['30 s','100 s','50 s','25 s','100 s','50 s','30 s','100 s','3–5 min','100 s','100 s','100 s']
export function levelDescription(m) {
  const o = m.options
  if (o.operation === 'storm') return { duration: '67 s', skill: 'Night recovery', constraint: '19 kt + gusts' }
  if (o.operation === 'crosswind') return { duration: '64 s', skill: 'Rudder control', constraint: '13 kt crosswind' }
  if (o.carrier) return {duration: '63 s', skill: 'Carrier recovery', constraint: '4 arresting wires'}
  return {
    duration: durations[m.index],
    skill: ['Rotation', 'Flare & brake', 'Steering', 'Rejected takeoff', 'Wet braking', 'Bank control', 'Gear & drift', 'Crosswind', 'Manual final', 'Touchdown box', 'Valley final', 'Night & rain'][m.index],
    constraint: o.zone ? '±' + o.zone.width + ' m centre' : o.gates ?
      o.gates[0].radius+' m radius' : o.to ? '5 km handover' : o.abort ? 'Idle at 90 kt' :
      m.type === 'Takeoff' ? o.manual ? 'Manual gear' : 'Auto gear' : Math.abs(o.cross || 0)+' kt crosswind'
  }
}
import { airframe } from './fleet.js'
export function briefingDiagram(m, aircraft = 0) {
  const jet = airframe({ aircraft })
  const {gates,abort,to,manual,target,zone} = m.options
  if (zone) return ''
  const items = m.options.carrier
    ? [['Airspeed','145 kt'],['Approach','No flare'],['Target','Wire 3']]
    : gates
    ? gates.map((g,i) => ['Gate '+(i+1), g.x === 0 ? 'Centre' : Math.abs(g.x) + ' m ' + (g.x<0?'left':'right')])
    : abort ? [['Roll','Full thrust'],['At 90 kt','Idle + brake'],['Stop','≤ 1,050 m']]
    : to ? [['Depart',m.id + ' · NAV'],['Take control','5 km out'],['Land',to + ' · ' + jet.ref + ' kt']]
    : m.type === 'Takeoff' ? [['Power','100%'],['Rotate',jet.vr + ' kt'],['Climb',manual?'Gear up':'500 ft']]
    : [['Final',jet.ref + ' kt'],['Flare','25 ft'],['Stop',target ? '±120 m' : 'On runway']]
  const points = gates ? gates.map((g,i)=>[42+98*i, 39-g.x*.44]) : null
  const gatesChart = points ? `<svg viewBox="0 0 280 78" aria-hidden="true"><path stroke="#7296ad" stroke-dasharray="5 4" d="M0 39H280"/><polyline points="0,39 ${points.map(p=>p.join(',')).join(' ')} 280,39" fill="none" stroke="#6cebd5" stroke-width="2"/>${points.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="7" stroke="#f1c472" fill="#132239" stroke-width="3"/>`).join('')}</svg>` : ''
  return `<div class="briefMap20">${gatesChart}<div>${items.map(([step,val])=>`<span><small>${step}</small><b>${val}</b></span>`).join('')}</div>${gates?'<p>Offsets from centre · Each ring has a '+gates[0].radius+' m radius.</p>':''}</div>`
}

// Explain the largest recoverable deduction without changing the scoring
// order or recomputing the game's rounded total. First item wins ties.
export function missionFocus(rows) {
  let best=null
  for(const {name,max,earned,detail} of rows){
    const lost=max-earned
    if(lost>0 && (!best || lost>best.lost)) best={name,lost,detail}
  }
  return best
}
export function pilotCopy(message, touch) {
  if(!touch) return message
  return message
    .replaceAll('with S or the slider', 'with the throttle slider')
    .replaceAll('Space or the brake button','the brake button')
    .replaceAll('with G or GEAR','with GEAR')
    .replaceAll('Tap GEAR or press G','Tap GEAR')
    .replaceAll(' or press G','')
    .replace(/ or (?:hold W|hold ↓|tap ↓|← →|→|W|S|Space|↓)(?=[ .,]|$)/g,'')
}

