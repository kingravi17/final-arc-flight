import { bindStick28 } from './stick28.js'
import { jetAudio } from './jetAudio24.js'
import { carrierCue, deckLesson, deckMissions28 } from './carrier.js'
import { stickAxis, keyResponse } from './academy20.js'
import { climbReadout } from './medals.js'
import { flightComms } from './comms.js'
import { pauseFlight, windLabel, lessonCue, approachInputs, hudFields53 } from './assist.js'
import { flareCue } from './flare17.js'
import { crewDisplay } from './pilots.js'
import {selectSystem} from './reserve33.js'
import { advisory } from './realistic.js'
import { nearby } from './earth.js'
import { refreshWeather } from './live.js'
import { airframe } from './fleet.js'
import { progress, directive, gateTrend, zoneCue, alignmentCue } from './missions.js'
import { initRoute, routeStep } from './route.js'
import { initDock } from './dock.js'
import { audio35 } from './voice35.js'
import { warmUp, silence, paintSound, radio } from './radio.js'
import { advice50 } from './leh50.js'
import { gearWarning, warning, impactFrame, impactSound } from './alerts.js'
import { start, step, clamp, papi, manualRollout, runwayGuide } from './flight.js'
import { panel } from './instruments.js'
import { hitDeck, commandDeck } from './cockpit.js'
import { meter } from './performance15.js'
import { draw } from './render.js'
const $ = (s) => document.querySelector(s),
  world = $('#world'),
  game = $('#game'),
  round = Math.round
let currentRadio
let ctx,
  engine,
  noise,
  gain,
  wind,
  enabled = true
try {
  enabled = localStorage.getItem('arc-audio') !== 'off'
} catch {}
// Build the flight strip once. The numeric fields refresh independently of
// layout, keeping the wind, heading and flight path visible in every camera.
const touchDevice = () => matchMedia('(pointer: coarse)').matches
function buildHUD(c) {
  const hud = $('#hud')
  hud.innerHTML = `<div class="air-band">
    <div class="air-track"><span id="airCourse"></span><span id="airWind"></span></div>
    <div class="cue"><div id="airPhase"></div><strong id="airPrompt"></strong></div>
  </div>
  <div class="gauge airspeed">KT<b id="airKt"></b><span id="airGs"></span></div>
  <div class="gauge altitude">FT AGL<b id="airAgl"></b><span id="airVs"></span></div>
  <div id="airPerf" hidden></div>`
  hud.classList.toggle('lesson17', !!c.guided)
  return hudFields53(hud.querySelectorAll('[id]'))
}
const lightsText = Array.from(
  { length: 5 },
  (_, n) =>
    Array.from(
      { length: 4 },
      (_, i) => `<i class="${i < n ? '' : 'red'}"></i>`,
    ).join('') +
    ' ' +
    (n === 2 ? 'GLIDE OK' : n > 2 ? 'GLIDE HIGH' : 'GLIDE LOW'),
)
const keyboardToggle = document.createElement('button')
keyboardToggle.id = 'keyDeck'
keyboardToggle.setAttribute('aria-keyshortcuts', 'H')
$('#tools').prepend(keyboardToggle)
// Keyboard hints can follow the last input. The actual controls must stay
// put when someone steers with keys and operates power or brakes by hand.
function showStick(visible) {
  game.classList.toggle('stickHidden', !visible)
  keyboardToggle.textContent = visible ? 'Hide stick' : 'Show stick'
  keyboardToggle.title = keyboardToggle.textContent + ' (H)'
  keyboardToggle.setAttribute('aria-controls', 'stick')
  keyboardToggle.setAttribute('aria-expanded', String(visible))
}
function keyboardCue(cue, c, throttle, enginePower) {
  if (cue === 'FLARE · PULL GENTLY') return 'FLARE · TAP ↓'
  if (cue === 'IDLE · FLARE') return 'S IDLE · ↓ FLARE'
  if (cue === 'SET FULL POWER' || cue === 'SET TAKEOFF POWER') {
    if (throttle >= 99.5) return 'POWER SET · ENG ' + round(enginePower) + '%'
    return throttle < 0.5 ? 'HOLD W · FULL POWER' : 'HOLD W · ' + round(throttle) + '% → 100%'
  }
  if (cue === 'ACCELERATE TO 90 KT') return 'HOLD W · 90 KT'
  if (cue === 'ROTATE · PULL BACK' || cue === 'ROTATE · 12°')
    return c.real ? 'ROTATE · ↓ TO 12°' : 'ROTATE · HOLD ↓'
  if (cue === 'POSITIVE CLIMB · GEAR UP') return 'G · RAISE GEAR'
  if (cue === 'RELEASE PARK') return 'B · RELEASE PARK'
  if (cue === 'ARM SPLR' || cue === 'DEPLOY SPLR') return 'B · ' + cue
  if (cue === 'SELECT REV') return 'V · SELECT REV'
  if (cue === 'GEAR NOT DOWN') return 'GEAR NOT DOWN · G'
  if (cue === 'SET FLAPS 50') return 'F · SET FLAPS 50'
  if (cue === 'IDLE THRUST') return 'HOLD S · IDLE'
  if (cue === 'HOLD BRAKES') return 'HOLD SPACE · BRAKE'
  return cue
}

export function initSound(warmedContext) {
  paintSound($('#audio'), enabled)
  if (!enabled) return
  try {
    if (!ctx) {
      ctx =
        warmedContext ||
        audio35()
      warmUp(ctx)
      engine = ctx.createOscillator()
      engine.type = 'triangle'
      gain = ctx.createGain()
      gain.gain.value = 0
      engine.connect(gain).connect(ctx.destination)
      engine.start()
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const a = buf.getChannelData(0)
      for (let i = 1; i < a.length; i++)
        a[i] = a[i - 1] * 0.94 + (Math.random() - 0.5) * 0.16
      noise = ctx.createBufferSource()
      noise.buffer = buf
      noise.loop = true
      wind = ctx.createGain()
      wind.gain.value = 0
      noise.connect(wind).connect(ctx.destination)
      noise.start()
    }
    ctx.resume().catch(() => {})
  } catch {
    enabled = false
    paintSound($('#audio'), false)
  }
}
$('#audio').onclick = () => {
  enabled = !enabled
  if (!enabled) {
    currentRadio?.cut()
    silence()
    ctx?.suspend()
  }
  initSound()
  try {
    localStorage.setItem('arc-audio', enabled ? 'on' : 'off')
  } catch {}
}
export function fly(c, exit, finish, journal, held = {}) {
  const tape = []
  const manualPower=manualRollout(c)
  let lastFuelWarning=''
  // A tap can begin and end between animation frames. Preserve one release
  // until it reaches the physics integrator. Ordinary brakes stay continuous.
  let pendingDrop = false
  const brake = $('#brake'), brakeHint = brake.querySelector('small')
  $('#power').classList.toggle('powerLoss', !!c.sortie?.powerOut)
  const drop = !!c.sortie?.drop
  brake.querySelector('b').textContent = drop ? 'DROP' : 'BRAKE'
  brakeHint.hidden = drop
  brake.setAttribute('aria-label', drop ? 'Drop package' : 'Hold brake')
  // A second press in the cockpit must not cancel an existing held pad.
  const brakeSources = new Set()
  function setBrake(source, down) {
    if (down) brakeSources.add(source)
    else brakeSources.delete(source)
    u.brake = brakeSources.size > 0
    if (down && drop && !f.package26) pendingDrop = true
    paintBrake(u.brake || !!keys.Space)
  }
  let keyTips = !touchDevice()
  game.classList.add('liveHud')
  showStick(true)
  const set = buildHUD(c)
  const hook = $('#hook23')
  const advancedDeck = c.carrier && c.operation !== 'carrier'
  const extras = $('#deckControls24')
  extras.hidden = !advancedDeck
  let fighterSound
  game.classList.toggle('naval23', !!c.carrier)
  game.classList.toggle('training25', !!c.deckDrill)
  hook.hidden = !c.carrier
  if (c.carrier) {
    $('#instruments').getContext('2d').clearRect(0, 0, $('#instruments').width, $('#instruments').height)
    $('.altitude').firstChild.nodeValue = 'FT DECK'
  }
  $('#airPerf').hidden = !c.real
  game.classList.toggle('routeView', !!c.route)
  const trip = c.route,
    profile = airframe(c)
  if (trip) initRoute(c)
  let rate = 1
  const status = $('#flightInfo')
  status.hidden = !trip
  status.textContent = ''
  const map = $('#movingMap')
  map.hidden = true
  $('#avionics').hidden = !trip
  $('#rate').textContent = '1×'
  $('#rate').onclick = () => {
    const rates = f.ap ? [1, 4, 10, 60, 300, 1200] : [1, 4, 10]
    rate = rates[(rates.indexOf(rate) + 1) % rates.length]
    $('#rate').textContent = rate + '×'
  }
  const dock = c.carrier ? null : initDock(c, commandDeck)
  const transmit = radio()
  // Short final needs the height callouts, without an ATC exchange or
  // advancing the alternating radio conversation for the next free flight.
  const comms = (currentRadio = c.flareDrill||c.city45
    ? null
    : flightComms(c, game, enabled ? ctx : null))
  let eventAge = 0, stopImpact
  game.classList.remove('impact')
  game.classList.toggle('departure', !!c.takeoff)
  let f = start(c),
    u = {
      x: 0,
      y: 0,
      rudder: 0,
      gear: f.gear,
      flaps: f.flaps,
      brake: false,
      throttle: f.power,
    },
    keys = {},
    throttleCredit = 0,
    view = c.pilotView ? 1 : 0,
    orbit = 0,
    lift = 0,
    paused = false,
    active = true,
    last = performance.now(),
    debt = 0,
    frameId,
    lastHUD = -1,
    wireSound = false,
    notified = false
  const sampler = meter()
  const mode = $('#renderMode')
  try {
    const saved = localStorage.getItem('arc.renderMode')
    if (Array.from(mode.options).some(o=>o.value===saved)) sampler.select(saved)
  } catch {}
  mode.value = sampler.mode
  mode.onchange = () => {
    sampler.select(mode.value)
    try {
      localStorage.setItem('arc.renderMode', sampler.mode)
    } catch {}
    $('#frameReport').textContent = 'Applies on resume'
  }
  function reportFrames() {
    const screen = $('#viewport')
    const webgl =
      screen && !screen.hidden && !document.body.classList.contains('basic')
    const buffer = webgl ? screen : world
    const fps = sampler.fps
    const stats = fps === null ? null : sampler.stats
    mode.hidden = !webgl
    const report = $('#frameReport')
    report.textContent =
      (fps === null ? 'Sampling' : fps + ' fps') +
      ' · ' +
      (webgl ? '' : '2D · ') +
      buffer.width +
      '×' +
      buffer.height
    if(c.geo?.stats45){
      const meta=document.createElement('span'),d=c.geo.stats45
      meta.style.display='block'
      const district50=c.geo.lehDistrict50
      meta.textContent=d.tiles&&(d.count||!district50)?'Streamed · '+d.count.toLocaleString()+' buildings · '+d.tiles+(d.tiles===1?' tile':' tiles'):
        d.failed?'3D map · base survey only':'3D map · airport survey'
      report.append(meta)
      if(district50){
        const district=document.createElement('span')
        district.style.display='block'
        district.textContent='Leh valley · '+(district50.homes+district50.lodges+Number(district50.landmark))+' homes · '+district50.trees+' trees'
        report.append(district)
      }
      if(d.trees||d.roads3D){
        const layer=document.createElement('span')
        layer.style.display='block'
        layer.textContent='Nearby · '+d.trees+' trees · '+d.roads3D+' road sections · '+d.cars+' cars'
        report.append(layer)
      }
    }
    if (stats) {
      const separate = webgl && (screen.dataset.path === 'lens' || screen.dataset.path === 'deck') &&
        screen.worldWidth && screen.worldWidth !== screen.width
      const detail = document.createElement('span')
      detail.style.display = 'block'
      detail.textContent = (separate ? '3D scene ' + screen.worldWidth + '×' + screen.worldHeight + ' · ' : '') +
        'p95 ' + stats.p95 + ' ms'
      report.append(detail)
      if(sampler.mode==='uhd' && fps<50 && mode.querySelector('[value="balanced"]')){
        const hint=document.createElement('span')
        hint.style.display='block'
        hint.textContent='For smoother flight, try 4K output · Adaptive.'
        report.append(hint)
      }
    }
  }
  function engage(on) {
    f.ap = !!on && !f.handFinal && !f.fuelOut
    if (f.ap) f.selectedGear = f.selectedFlaps = f.configUntil = undefined
    on = f.ap
    $('#ap').textContent = f.handFinal ? 'HAND' : on ? 'AP ON' : 'AP OFF'
    $('#ap').classList.toggle('lit', on)
    if (!on) {
      rate = 1
      $('#rate').textContent = '1×'
    }
  }
  engage(!!trip && c.autopilot)
  const recording = journal?.begin(c, f)
  $('#ap').onclick = () => engage(!f.ap)
  const updateCrew = crewDisplay(c, () => {
    if (active && !paused && !f.done) engage(!f.ap)
  })
  const controller = new AbortController()
  bindStick28(game,controller.signal)
  const releaseDrags = []
  const on = (target, name, fn) =>
    target.addEventListener(name, fn, { signal: controller.signal })
  // Browsers generally synthesize a click only for the first finger.
  // A pilot must be able to operate the levers with a second thumb
  // while keeping continuous control of the yoke. Use a completed tap,
  // never a touch-down, and discard any follow-up compatibility click.
  const taps = new Map()
  const touchButtons = '#gear,#flaps,#hook23,#camera,#audio,#pause,#ap,#navMap,#rate,#system,#rev'
  const synthetic = new WeakMap()
  // A long press exposes all three detents away from the thumb. Keep
  // pointer capture on FLAPS, even with a second contact on the stick.
  let flapPointer, detents, detentTimer
  function closeDetents() {
    clearTimeout(detentTimer)
    detents?.remove()
    detents = flapPointer = undefined
  }
  function showDetents() {
    if (!active || paused || f.done || flaps.disabled || flaps.hidden) return
    const rect = flaps.getBoundingClientRect()
    detents = document.createElement('div')
    detents.id = 'flapDetents'
    detents.setAttribute('aria-hidden', 'true')
    // Some phone layouts wrap FLAPS onto its own row. Place the
    // selector clear of the whole cluster and the live flight gauges.
    const row = config.getBoundingClientRect()
    const obstacles = Array.from(game.querySelectorAll(
      '#hud .gauge,#hud .air-band,#advanced button,#stick,#power,#brake,#tools button,#airRadio,#missionRadio34,#avionics button'
    ), el => el.getBoundingClientRect()).filter(r => r.width && r.height)
    // The fallback renderer draws its instruments into a canvas, so
    // include their screen area along with the DOM flight gauges.
    if (document.body.classList.contains('basic') && game.classList.contains('cockpit') &&
        innerWidth <= 480 && innerHeight >= 500 && innerHeight > innerWidth) {
      const cx = innerWidth / 2
      obstacles.push({left:cx-92, right:cx+92, top:innerHeight*.615-14, bottom:innerHeight*.615+14},
        {left:cx-70, right:cx+96, top:innerHeight*.698, bottom:innerHeight})
    }
    const anchor = rect.left + rect.width/2
    const xs = [anchor - 90, ...obstacles.flatMap(r => [r.left - 186, r.right + 6])]
    const ys = [row.top - 70, row.bottom + 10, ...obstacles.flatMap(r => [r.top - 66, r.bottom + 6])]
    let best = Infinity
    for (const y of ys) {
      if (y < 5 || y + 65 > innerHeight) continue
      for (const guess of xs) {
        const x = clamp(guess, 6, innerWidth - 186)
        const overlaps = obstacles.some(r => r.left < x+180 && r.right > x && r.top < y+60 && r.bottom > y)
        const cost = (overlaps ? 2000 : 0) + Math.hypot(x+90-anchor, y+30-rect.top-rect.height/2)
        if (cost >= best) continue
        detents.style.left = x + 'px'
        detents.style.top = y + 'px'
        best = cost
      }
    }
    for (const value of [0, .5, 1]) {
      const tile = document.createElement('span')
      tile.textContent = value * 100 + '%'
      tile.classList.toggle('selected', u.flaps === value)
      detents.append(tile)
    }
    game.append(detents)
  }
  function detentAt(e) {
    const box = detents.getBoundingClientRect()
    const i = Math.floor(3 * (e.clientX - box.left) / box.width)
    return i >= 0 && i < 3 && e.clientY >= box.top && e.clientY <= box.bottom ? i : -1
  }
  on(game, 'pointermove', e => {
    if (e.pointerId !== flapPointer || !detents) return
    const index = detentAt(e)
    Array.from(detents.children).forEach((el, i) => el.classList.toggle('aimed', i === index))
  })
  on(window, 'resize', () => {
    taps.delete(flapPointer)
    closeDetents()
  })
  on(game, 'pointerdown', e => {
    const button = e.target.closest(touchButtons)
    if (!button || button.disabled || paused || e.button !== 0) return
    if ([...taps.values()].includes(button)) return
    synthetic.delete(button)
    if (button === flaps) {
      flapPointer = e.pointerId
      detentTimer = setTimeout(showDetents, 320)
    } else if (e.pointerType !== 'touch') return
    taps.set(e.pointerId, button)
    button.setPointerCapture(e.pointerId)
  })
  for (const name of ['pointercancel','lostpointercapture']) {
    on(game, name, e => {
      taps.delete(e.pointerId)
      if (flapPointer === e.pointerId) closeDetents()
    })
  }
  on(game, 'pointerup', e => {
    const button = taps.get(e.pointerId)
    if (!button) return
    taps.delete(e.pointerId)
    synthetic.set(button, performance.now() + 650)
    if (button === flaps) {
      const index = detents && detentAt(e)
      closeDetents()
      if (index != null) {
        if (index >= 0 && active && !button.disabled) selectFlaps(index / 2)
        return
      }
    }
    if (paused || !active || button.disabled) return
    const rect = button.getBoundingClientRect()
    if (rect.width && e.clientX >= rect.left && e.clientX <= rect.right &&
        e.clientY >= rect.top && e.clientY <= rect.bottom) button.click()
  })
  game.addEventListener('click', e => {
    const button = e.target.closest(touchButtons)
    if (button && e.isTrusted && e.detail && performance.now() < synthetic.get(button)) {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  }, {capture:true, signal:controller.signal})
  if (c.carrier) on(hook,'click',()=>{
    if (paused || f.done || f.ground || f.contact || f.bolter) return
    f.hook = !f.hook
    paintHook()
  })
  function paintHook() {
    hook.textContent = f.hook ? 'HOOK ↓' : 'HOOK ↑'
    hook.setAttribute('aria-pressed', String(f.hook))
    hook.title = (f.hook ? 'Raise' : 'Lower') + ' tailhook (J)'
  }
  if (c.carrier) paintHook()
  if (advancedDeck) {
    const rudders = new Set()
    for (const [id,sign] of [['#port24',-1],['#starboard24',1]]) {
      const read=()=>{u.rudder=Number(rudders.has(1))-Number(rudders.has(-1))}
      drag($(id),()=>{rudders.add(sign);read()},()=>{rudders.delete(sign);read()})
    }
    drag($('#speedBrake24'),()=>{u.brake=true},()=>{u.brake=false})
  }
  game.hidden = false
  const config = $('#advanced'), gear = $('#gear'), flaps = $('#flaps')
  config.hidden = false
  config.classList.toggle('compactConfig', !c.manual)
  $('#rudL').hidden = $('#rudR').hidden = !c.manual
  game.classList.toggle('real', !!c.real)
  const system = $('#system'),
    rev = $('#rev')
  const reserve = !!c.sortie?.manualRollout
  config.classList.toggle('reserve33',reserve)
  system.hidden = rev.hidden = !c.real && !reserve
  for(const btn of [system,rev]){
    btn.disabled=false
    btn.removeAttribute('aria-label')
    btn.removeAttribute('aria-pressed')
    btn.removeAttribute('aria-keyshortcuts')
  }
  system.title=reserve?'Arm backup spoilers (B)':''
  rev.title=reserve?'Deploy or stow reverse thrust (V)':''
  if(reserve){
    system.setAttribute('aria-keyshortcuts','B')
    rev.setAttribute('aria-keyshortcuts','V')
  }
  $('#gear').hidden = $('#flaps').hidden = false
  system.onclick = () => {
    if (reserve && !paused) { selectSystem(f,'spoiler'); paintConfiguration(); return }
    if (!c.real || paused) return
    if (f.rolling && f.groundSpeed < 1) f.parking = !f.parking
    else if (!c.takeoff) f.armed = !f.armed
  }
  rev.onclick = () => {
    if (reserve && !paused) { selectSystem(f,'reverse'); paintConfiguration(); return }
    if (!paused && c.real && f.ground && u.throttle <= 3 && f.v > 52)
      f.revOn = !f.revOn
  }
  // Store commands separately from actuator travel. A second tap in
  // transit reverses the lever, not the instantaneous wheel position.
  const contactLock=()=>!!f.contact && !(c.sortie?.id==='reject'&&f.liftoff!=null)
  function paintConfiguration() {
    const locked = f.ground || contactLock()
    if(reserve){
      config.hidden=false
      gear.hidden=flaps.hidden=true
      gear.disabled=flaps.disabled=true
      system.disabled=!!(f.ground && f.armed)
      rev.disabled=!f.ground || f.v<=45
      const splr=f.ground ? round(100*f.spoiler)+'%' : f.armed?'ARMED':'ARM'
      const reverse=f.cutout33?'CUT':!f.ground?'LOCK':f.revOn?'ON':'OFF'
      for (const [btn,name,value,on] of [[system,'SPLR',splr,f.armed],[rev,'REV',reverse,f.revOn]]){
        const label=name+' '+value
        if(btn.getAttribute('aria-label')!==label){
          btn.innerHTML='<small>'+name+'</small><b>'+value+'</b>'
          btn.setAttribute('aria-label',label)
        }
        btn.classList.toggle('lit',!!on)
        btn.setAttribute('aria-pressed',String(!!on))
      }
      return
    }
    config.hidden = !!(f.ground && !c.real)
    gear.hidden = flaps.hidden = !!f.ground
    gear.disabled = !!(locked || f.rolling)
    flaps.disabled = !!locked
    const warning = gearWarning(c, f)
    const down = f.gear >= 1 - 1e-8
    const moving = Math.abs(f.gear - u.gear) > 1e-8
    const flapTravel = Math.abs(f.flaps - u.flaps) > 1e-8
    const travel = clamp(round(f.gear * 100), 1, 99)
    const gearState = moving ? (u.gear ? '↓' : '↑') + travel + '%' : down ? 'DOWN' : 'UP'
    // The lever reads the selected detent. The bar tracks physical travel.
    const jammed = !!f.flapJam33 && u.flaps > .5
    const flapState = jammed ? '50/100' : (flapTravel ? (u.flaps > f.flaps ? '↓' : '↑') : '') + round(u.flaps * 100) + '%'
    for (const [key, text, target, actual] of [
      [gear, gearState, u.gear ? 'down' : 'up', f.gear],
      [flaps, flapState, round(u.flaps * 100)+'%', f.flaps]
    ]) {
      const label = key === gear ? 'Landing gear' : 'Flaps'
      const overridden = trip && (key === gear ? f.selectedGear : f.selectedFlaps) != null
      const name = label + ' ' + round(actual * 100) + '%, selected ' + target +
        (overridden ? ', manual' : '') + (key === gear ? ', ' + text :
          jammed ? ', locked at 50%' : flapTravel ? (u.flaps > f.flaps ? ', extending' : ', retracting') : ', set')
      if (key.getAttribute('aria-label') === name) continue
      key.firstElementChild.textContent = (key === gear ? 'GEAR' : jammed ? 'LIMIT' : 'FLAPS') + (overridden ? ' M' : '')
      key.lastElementChild.textContent = text
      key.setAttribute('aria-label', name)
      key.style.setProperty('--throw',round(100 * actual)+'%')
    }
    gear.title = gear.disabled ? 'Gear locked on ground' : u.gear ? 'Raise landing gear (G)' : 'Lower landing gear (G)'
    gear.classList.toggle('unsafe', warning)
    gear.classList.toggle('down', down && !moving)
    gear.classList.toggle('inTransit', moving)
    flaps.classList.toggle('inTransit', flapTravel && !jammed)
    flaps.classList.toggle('jammed33',jammed)
  }
  function manualConfig() {
    f.configUntil = f.t + 3.5
    if (trip && rate > 1) {
      rate = 1
      debt = 0
      $('#rate').textContent = '1×'
    }
    paintConfiguration()
  }
  gear.onclick = () => {
    if (reserve || paused || f.done || f.ground || f.rolling || contactLock()) return
    f.selectedGear = u.gear = 1 - u.gear
    f.configNote = u.gear ? 'GEAR DOWN' : 'GEAR UP'
    manualConfig()
  }
  flaps.title = 'Tap to cycle or hold and slide to select flaps'
  flaps.setAttribute('aria-keyshortcuts', 'F 4 5 6')
  flaps.onclick = () => selectFlaps(u.flaps >= 1 ? 0 : u.flaps + .5)
  function selectFlaps(value) {
    if (reserve || paused || f.done || f.ground || contactLock()) return
    f.selectedFlaps = u.flaps = value
    f.configNote = 'FLAPS ' + round(u.flaps*100) + '%'
    manualConfig()
  }
  paintConfiguration()
  drag(
    $('#rudL'),
    () => (u.rudder = -1),
    () => (u.rudder = 0),
  )
  drag(
    $('#rudR'),
    () => (u.rudder = 1),
    () => (u.rudder = 0),
  )
  $('#pauseMenu').hidden = true
  if (enabled) ctx.resume()
  function closeDisplay() {
    commandDeck('back')
    $('#zoomGlass').hidden = true
  }
  function cleanup() {
    stopImpact?.()
    fighterSound?.dispose()
    extras.hidden = true
    recording?.end('Exited')
    comms?.destroy()
    currentRadio = null
    dock?.destroy()
    hook.hidden = true
    game.classList.remove('naval23','training25')
    $('#crew').hidden = true
    $('#crew').onclick = null
    releaseDrags.forEach((end) => end())
    closeDisplay()
    status.hidden = true
    if (ctx && gain) {
      gain.gain.cancelScheduledValues(ctx.currentTime)
      wind.gain.cancelScheduledValues(ctx.currentTime)
      gain.gain.value = wind.gain.value = 0
    }
    active = false
    $('#avionics').hidden = map.hidden = true
    $('#advanced').hidden = true
    game.classList.remove(
      'cockpit',
      'departure',
      'impact',
      'routeView',
      'stickHidden',
      'liveHud',
    )
    game.hidden = true
    closeDetents()
    controller.abort()
    cancelAnimationFrame(frameId)
    silence()
    ctx?.suspend()
  }
  function reset() {
    if (c.check32) c.check32.restarted = true
    recording?.end('Restarted')
    cleanup()
    fly(c, exit, finish, journal)
  }
  function pause() {
    closeDetents()
    taps.clear()
    paused = !paused
    $('#pauseMenu').hidden = !paused
    keys = {}
    throttleCredit = 0
    releaseDrags.forEach((end) => end())
    debt = 0
    u.x = u.y = u.rudder = 0
    u.brake = pendingDrop = false
    brakeSources.clear()
    paintBrake(false)
    orbit = lift = 0
    if (paused) {
      recording?.pause()
      if (c.carrier) {
        $('#pauseCoach').innerHTML = '<div class="pauseMeta">' + (c.deckDrill?.qualification?deckMissions28[c.deckDrill.stage].title:c.mission.name) + ' · KESTREL F7 · ' + round(f.v) + ' KT</div><h3>' +
          (deckLesson(f,c)?.action || carrierCue(f)) + '</h3><p>' + (c.deckDrill?.qualification?deckMissions28[c.deckDrill.stage].goal:'Hold 145 kt to the wires. Keep the hook down and fly onto the deck without a flare. Missed the wires? Set full power and pull up.') + '</p><small>' + (keyTips ? 'HOOK or J toggles the tailhook · C changes camera' : 'Tap HOOK to move the tailhook. Tap the camera name to change view.') + '</small>' +
            (advancedDeck ? (keyTips ? '<p>Hold Q / E or a RUD button for small heading corrections. Hold Space or AIR BRK to slow down. Watch for gusts and deck movement.</p>' : '<p>Hold a RUD button for small corrections and AIR BRK to slow down. Watch for gusts and deck movement.</p>') : '') +
            '<details class="gauges25"><summary>Read the gauges</summary><p>KT is speed through the air. Closing is speed toward the ship. FT DECK is height above the deck. A negative fpm means you are descending in feet per minute.</p><p>Bank tilts the wings. Pull down to lift the nose. Keep descending as you cross the rear edge of the deck.</p></details>'
      } else if (c.sortie) $('#pauseCoach').innerHTML = c.sortie.pause(c,f,keyTips)
      else pauseFlight(c, f, keyTips)
      const coach = $('#pauseCoach')
      if(c.city45)coach.innerHTML='<div class="pauseMeta">CITY FLIGHT · PRACTICE</div><h3>'+c.a.city+'</h3><p>Bank to explore. Follow the bearing to join final. Extend the flaps and lower the landing gear before landing.</p><small>© OpenStreetMap contributors · OpenFreeMap · © OpenMapTiles</small>'
      const alert = $('#hud').classList.contains('warning') && $('#airPrompt')?.textContent
      if (alert) {
        const headline = coach.querySelector('h3') || document.createElement('h3')
        if (!headline.parentElement) coach.prepend(headline)
        headline.textContent = alert
        headline.classList.add('priority31')
        const advice = /PULL UP|OBSTACLE|TERRAIN/.test(alert) ? 'Level the wings, add power and pull up smoothly. Clear the hazard before returning to the mission.'
          : /GEAR/.test(alert) && c.sortie?.id === 'gear' ? (c.check32 ? 'Gear must be down and locked by 200 ft.' : f.gearJam32 ? 'Retract the jammed gear fully before extending it again.' : f.reset32 ? 'Extend the gear fully after reset.' : 'Select DOWN to begin the gear cycle.')
          : /GEAR/.test(alert) && c.sortie?.id === 'wave' ? (u.gear ? 'Wait for green DOWN. Fly through the ring and climb away.' : 'Tap GEAR to lower the wheels. Keep flying through the ring.')
          : /GEAR/.test(alert) ? (u.gear ? 'Wait for green DOWN. Go around if the wheels cannot lock before touchdown.' : 'Tap GEAR to lower the wheels. Confirm green DOWN before touchdown.')
          : /STALL/.test(alert) ? 'Ease the pull, lower the nose, level the wings and add power.'
          : /SINK/.test(alert) ? 'Add thrust and ease the descent without a sharp pull.'
          : ''
        if (advice) {
          const hint = document.createElement('p')
          hint.textContent = advice
          headline.after(hint)
        }
      }
      if(Number.isFinite(f.fuelKg)){
        const fuel=document.createElement('p')
        fuel.className='fuelReadout34'
        fuel.textContent='Fuel remaining · '+Math.ceil(f.fuelKg)+' kg / '+Math.ceil(f.startFuelKg)+' kg · '+Math.ceil(f.fuelPct)+'%'
        coach.append(fuel)
      }
      comms?.pause(coach)
      reportFrames()
      sampler.reset()
      silence()
      ctx?.suspend()
      cancelAnimationFrame(frameId)
    } else {
      if (enabled) ctx.resume()
      last = performance.now()
      frameId = requestAnimationFrame(frame)
    }
  }
  function camera() {
    closeDisplay()
    orbit = lift = 0
    game.classList.toggle('cockpit', view === 1)
    $('#camera').textContent = ['Chase', 'Cockpit', 'Tower'][view]
  }
  function cycle() {
    view = (view + 1) % 3
    camera()
  }
  camera()
  $('#camera').onclick = cycle
  $('#pause').onclick = $('#resume').onclick = pause
  $('#restart').onclick = reset
  $('#quit').onclick = () => {
    recording?.end('Exited')
    cleanup()
    exit()
  }
  on(document, 'visibilitychange', () => {
    if (document.hidden && !paused) pause()
  })
  on(window, 'blur', () => {
    if (!paused) pause()
  })
  on(game, 'pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.target.closest('#stick,#power,#brake,#speedBrake24')) keyTips = false
  })
  // Give a quick W/S tap one visible percentage point, even if keydown and
  // keyup land between physics steps. A sustained press still moves at 30%/s.
  function powerInput(code) {
    if (c.sortie?.powerOut) return
    if (f.ap) {
      engage(false)
      debt = 0
    }
    const sign = code === 'KeyW' ? 1 : -1
    u.throttle = clamp(u.throttle + sign, 0, 100)
    throttleCredit = 1
    paintPower()
  }
  if (!!held.KeyW !== !!held.KeyS) {
    const code = held.KeyW ? 'KeyW' : 'KeyS'
    keys[code] = 1
    keyTips = true
    powerInput(code)
  }
  on(window, 'keydown', (e) => {
    if ($('#training20')?.open) return
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'Escape' && !e.repeat) return pause()
    if (paused) return
    if (c.carrier && e.code === 'KeyJ' && !e.repeat) hook.click()
    if (e.code === 'KeyK' && !e.repeat) comms?.readback()
    if (e.code === 'KeyH' && !e.repeat) keyboardToggle.click()
    if (
      !e.repeat &&
      (e.code.startsWith('Arrow') ||
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(e.code))
    ) {
      keyTips = true
    }
    if (trip && !e.repeat) {
      if (e.code === 'KeyP') $('#ap').click()
      if (e.code === 'KeyT') $('#rate').click()
    }
    if (!e.repeat) {
      if ((c.real || reserve) && e.code === 'KeyB') system.click()
      if ((c.real || reserve) && e.code === 'KeyV') rev.click()
      if (e.code === 'KeyG') $('#gear').click()
      if (e.code === 'KeyF') $('#flaps').click()
      if (/^Digit[456]$/.test(e.code)) selectFlaps((Number(e.code.at(-1)) - 4) / 2)
    }
    if (e.code === 'KeyR' && !e.repeat) return reset()
    if (e.code === 'KeyC' && !e.repeat) cycle()
    if (!e.repeat && (e.code === 'KeyW' || e.code === 'KeyS'))
      powerInput(e.code)
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
    if(e.code==='Space' && c.sortie?.drop && !e.repeat && !f.package26) pendingDrop = true
    keys[e.code] = 1
    if (e.code === 'Space' && !e.repeat) paintBrake(true)
  })
  on(window, 'keyup', (e) => {
    // A focused HUD button must not also activate when the brake is released.
    if (e.code === 'Space' && keys.Space) e.preventDefault()
    keys[e.code] = 0
    if (e.code === 'Space') paintBrake(u.brake)
  })
  function drag(el, move, end) {
    // Ignore compatibility taps when a pause overlay replaces a held pad.
    if (el !== world) el.addEventListener('touchstart', e => {
      if (e.cancelable && !paused) e.preventDefault()
    }, { passive: false, signal: controller.signal })
    let id
    on(el, 'pointerdown', (e) => {
      if (paused || id != null) return
      id = e.pointerId
      el.setPointerCapture(id)
      move(e, true)
    })
    on(el, 'pointermove', (e) => {
      if (e.pointerId === id) move(e, false)
    })
    function release(e) {
      if (id == null || (e && e.pointerId !== id)) return
      const pointer = id
      id = null
      if (el.hasPointerCapture(pointer)) el.releasePointerCapture(pointer)
      end()
    }
    releaseDrags.push(release)
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
      on(el, event, release)
    return release
  }
  const releaseStick = drag(
    $('#stick'),
    (e) => {
      const b = $('#stick').getBoundingClientRect()
      u.x = stickAxis(((e.clientX - b.left) / b.width - 0.5) * 2.6)
      u.y = stickAxis(((e.clientY - b.top) / b.height - 0.5) * 2.6,1)
    },
    () => (u.x = u.y = 0),
  )
  on(keyboardToggle, 'click', () => {
    const restore = game.classList.contains('stickHidden')
    if (!restore) releaseStick()
    showStick(restore)
  })
  drag(
    $('#power'),
    (e) => {
      if (c.sortie?.powerOut) return
      const rail = $('#power'), b = rail.getBoundingClientRect()
      if (f.ap) engage(false)
      // Invert the drawn lever travel (6–94% of the inner track), including
      // the rail border. Touching either painted end reaches idle or full.
      const y = (e.clientY - b.top - rail.clientTop) / rail.clientHeight
      u.throttle = 100 * clamp((0.94 - y) / 0.88)
      paintPower()
    },
    () => {},
  )
  drag(
    brake,
    (_, down) => { if (down) setBrake('pad', true) },
    () => setBrake('pad', false),
  )
  let px, py, action, initial
  drag(
    world,
    (e, down) => {
      if (down) {
        px = e.clientX
        py = e.clientY
        initial = u.throttle
        action =
          !c.carrier && view === 1 && !document.body.classList.contains('basic')
            ? hitDeck(px / world.clientWidth, py / world.clientHeight)
            : null
        if (action === 'master') {
          if (trip) engage(!f.ap)
          else commandDeck('dim')
        }
        if (action === 'speed') {
          if (trip) {
            f.selected = f.selected === 35 ? 15 : f.selected === 15 ? 25 : 35
            f.adjustingUntil = f.t + 2
          } else commandDeck('range')
        }
        if (action === 'throttle' && f.ap) engage(false)
        if (action === 'gear') $('#gear').click()
        if (action === 'flaps') $('#flaps').click()
        if (action === 'brake') setBrake('cockpit', true)
        if (action) commandDeck(action)
      }
      if (action === 'stick') {
        u.x = stickAxis((e.clientX - px) / 60)
        u.y = stickAxis((e.clientY - py) / 60,1)
      }
      if (action === 'throttle')
        {
          // The two 3D handles are linked. Either one can reach both stops
          // even if the pilot grabs the quadrant near the bottom of a phone.
          const delta=py-e.clientY
          const travel=delta<0 ? Math.min(162,Math.max(12,world.getBoundingClientRect().bottom-py-5))
            : Math.min(162,Math.max(12,py-world.getBoundingClientRect().top-5))
          u.throttle=clamp(initial+delta*(delta<0?initial:100-initial)/travel,0,100)
          if(e.clientY>=world.getBoundingClientRect().bottom-3)u.throttle=0
          paintPower()
        }
      if (action) return
      orbit = ((px - e.clientX) * 5) / world.clientWidth
      lift = clamp((e.clientY - py) / world.clientHeight, -0.16, 0.33)
    },
    () => {
      if (action === 'stick') u.x = u.y = 0
      if (action === 'brake') setBrake('cockpit', false)
      action = null
      orbit = lift = 0
    },
  )
  let callout = '',
    until = 0,
    trackSteering = c.guided ? approachInputs() : null,
    previous = c.flareDrill ? f.h * 3.28084 : 999
  const pressed = (...names) => +names.some((k) => keys[k])
  function guidance34(input){
    const air=!f.ground&&!f.rolling&&!f.done
    const valley=air&&!f.ap&&advice50(c,f)
    const guidance=air&&!f.ap&&!c.carrier&&!c.gates&&(!trip||c.sector===2)&&
      (!c.takeoff||c.sector===2)&&!c.sortie&&
      (Math.abs(f.x)>600||f.z>c.a.len||Math.abs(f.heading)>70||f.z< -5500)
    if(valley){
      set('airCourse',valley.course)
      set('airPhase',valley.phase)
      if(!f.fuelOut&&!warning(c,f)){
        const cue=valley.prompt||(!u.gear?'LOWER GEAR':'VISUAL APPROACH')
        set('airPrompt',cue==='LOWER GEAR'?(keyTips?'G · LOWER GEAR':'TAP GEAR ↓'):cue)
      }
    }else if(guidance){
      const g=runwayGuide(c,f)
      if(g){
        set('airCourse','JOIN '+round(g.bearing)+'° · '+(g.distance/1000).toFixed(1)+' km')
        set('airPhase',Math.abs(g.turn)<3?'TRACK TO FINAL':(g.turn<0?'← ':'→ ')+round(Math.abs(g.turn))+'° TO FINAL')
        if(!warning(c,f))set('airPrompt',f.fuelOut?'GLIDE · HOLD SPEED':'RETURN TO '+c.a.id)
      }
    }
    if(air&&c.city45&&f.gear<.5&&!warning(c,f)){
      const g=runwayGuide(c,f),s=c.geo?.stats45
      set('airCourse',c.a.id+' · '+round(g.bearing)+'° · '+(g.distance/1000).toFixed(1)+' km')
      set('airPhase','CITY FLIGHT')
      set('airPrompt',s?.tiles?'OSM · '+c.a.city.toUpperCase():s?.failed?'LOCAL TERRAIN':'CITY · EXPLORE')
    }
    if(air&&!c.city45&&!f.ap&&f.gear<1-1e-8&&!c.sortie?.gearUp&&!c.takeoff&&!c.gates&&
      !c.deckDrill&&!c.check32&&(!c.sortie||['wave','glide','tower','reject'].includes(c.sortie.id))&&
      !guidance && !warning(c,f) && f.t<5 && !u.gear)
      set('airPrompt',keyTips?'G · LOWER GEAR':'TAP GEAR ↓')
    if(f.ground && manualPower && !f.ap && !f.done && !f.fuelOut && u.throttle>3)
      set('airPrompt',keyTips?'HOLD S · IDLE':'THRUST ↓ 0%')
    if(f.fuelWarning && air) {
      set('airWind',f.fuelWarning+' · '+Math.ceil(f.fuelPct)+'%')
      if(f.fuelOut&&!warning(c,f))set('airPrompt','GLIDE · KEEP SPEED')
      if(lastFuelWarning!==f.fuelWarning && enabled && ctx){
        const tone=ctx.createOscillator(), g=ctx.createGain(), t=ctx.currentTime
        tone.frequency.value=f.fuelOut?390:620
        g.gain.setValueAtTime(.065,t)
        g.gain.exponentialRampToValueAtTime(.0001,t+.32)
        tone.connect(g).connect(ctx.destination)
        tone.start(t);tone.stop(t+.33)
      }
      lastFuelWarning=f.fuelWarning
    }
  }
  function instruments(input) {
    paintConfiguration()
    if (c.carrier) {
      if (advancedDeck) {
        extras.hidden = !!(f.ground || f.impact || f.crash || f.wire)
        $('#port24').setAttribute('aria-pressed',String(input.rudder<0))
        $('#starboard24').setAttribute('aria-pressed',String(input.rudder>0))
        const speedBrake=$('#speedBrake24')
        speedBrake.setAttribute('aria-pressed',String(!!input.brake))
        speedBrake.style.setProperty('--travel',round(100*f.spoiler)+'%')
        speedBrake.textContent = input.brake && (u.throttle>=88 || f.bolter || f.nearStall) ? 'INHIBIT' :
          f.spoiler > .02 ? round(f.spoiler*100)+'%' : 'AIR BRK'
      }
      const lesson = c.deckDrill && deckLesson(f,c)
      let cue = lesson ? lesson.action==='LOWER HOOK · J' && !keyTips ? 'TAP HOOK ↓' : lesson.action : carrierCue(f)
      const drillLabel = c.deckDrill?.realTime ? '1× · ' : lesson && f.coachRate<.95 ? 'SLOW · ' : 'DRILL · '
      if(c.deckDrill) {
        const prompt=$('#airPrompt')
        prompt.classList.toggle('coachPulse25',!!lesson)
        prompt.classList.toggle('release26',!!lesson?.release)
        if(lesson)prompt.style.setProperty('--progress',round(100*lesson.fraction)+'%')
      }
      if (gearWarning(c, f) && !/STALL|PULL UP|SINK|BOLTER/.test(cue)) cue = 'GEAR NOT DOWN'
      if (cue === 'GEAR NOT DOWN' && u.gear === 1) cue = 'GEAR EXTENDING'
      const danger = /STALL|PULL UP|SINK|HOOK UP|GEAR NOT DOWN|GEAR EXTENDING|LOW DECK|BOLTER|POWER NOW/.test(cue)
      const lateral = Math.abs(f.x)
      const glide = Math.abs(f.glideError ?? 0)
      const toDeck = Math.hypot(f.z,f.x)
      set('airCourse', f.z >= 0 && !f.circuit28 ? 'DECK · ' + round(f.z) + ' m' : (c.deckDrill ? drillLabel : 'CV7 · ') + (toDeck > 999 ? (toDeck/1000).toFixed(2)+' km' : round(toDeck)+' m'))
      const manoeuvre=!f.ground && (Math.abs(input.x)>.012 || f.freeTurn || f.directBank || f.circuit28 || Math.abs(f.roll)>10 || f.t-f.lastSteer<1.4)
      const heading28=String((round(f.heading)+360)%360).padStart(3,'0')
      const bank28=round(Math.abs(f.roll))
      set('airWind', manoeuvre ? 'HDG '+heading28+'° · '+(bank28?(f.roll<0?'L ':'R ')+bank28+'°':'LEVEL') : 'WIND ' + (f.wind<0?'← ':'→ ') + round(Math.abs(f.wind)) + ' · SHIP 24 KT')
      set('airPhase', lesson ? lesson.label : f.wire ? 'WIRE ' + f.wire + ' · TRAP' :
        f.circuit28 ? 'CV7 '+(f.deckBearing<0?'← ':'→ ')+round(Math.abs(f.deckBearing))+'° · '+round(Math.max(0,(f.directBank?210:120)-f.t))+' S' :
        !f.ground && !f.directBank && (f.freeTurn || Math.abs(f.exitHeading28||0)>2) ?
          (f.bankCommand ? 'FREE TURN' : f.freeTurn ? 'ASSIST FADING' : 'COURSE HOLD') + ' · ' + heading28+'°' :
        (lateral < 1 ? 'CENTRE' : f.directBank ?
          round(lateral)+(f.x<0?' m LEFT':' m RIGHT') : (f.x<0?'→ ':'← ') + round(lateral)+' m') +
        ' · ' + (glide < 1.2 ? 'ON PATH' : round(glide*3.28) + (f.glideError>0?' FT HIGH':' FT LOW')))
      set('airPrompt', cue)
      set('airKt', round(f.airspeed ?? f.v))
      const range28=Math.hypot(f.x,70-f.z)
      const closing28=range28>1?((70-f.z)*f.vz-f.x*f.vx)/(range28*.514444):f.groundSpeed
      set('airGs', (closing28<0?'OPENING ':'CLOSING ')+round(Math.abs(closing28)))
      set('airAgl', round((f.h - (f.deck ?? 0)) * 3.28084))
      set('airVs', round(f.vs * 196.85) + ' fpm')
      hook.disabled = !!(f.contact || f.ground || f.bolter)
      $('#hud').classList.toggle('warning', danger)
      transmit(enabled ? ctx : null, c, f, danger ? cue : '', rate)
      comms?.tick(enabled ? ctx : null, f, danger ? cue : '', rate)
      return paintControls(input)
    }
    const alt = round(f.h * 3.28084),
      lights = papi(f)
    const axis = round(f.x)
    let cue = f.stall
      ? 'STALL · NOSE DOWN'
      : f.bounce
        ? 'BOUNCE · LEVEL'
        : alt < 26
          ? 'FLARE · PULL GENTLY'
          : alignmentCue(c, f.x)
    for (const mark of [500, 200, 100, 50]) {
      if (
        !c.takeoff &&
        previous > mark &&
        (f.clearance ?? f.h) * 3.28084 <= mark
      ) {
        callout = mark === 100 ? '100 · MINIMUMS' : mark + ' FT'
        until = f.t + 0.9
      }
    }
    previous = (f.clearance ?? f.h) * 3.28084
    if (c.manual && !f.ground && !f.stall && alt > 26)
      cue =
        'Δ HDG ' +
        (f.heading > 0 ? '+' : '') +
        f.heading.toFixed(1) +
        '° · ' +
        Math.abs(axis) +
        ' m ' +
        (axis > 0 ? 'R' : 'L')
    if (f.t < until && !f.stall && alt > 26) cue = callout
    if (f.shear) cue = 'WIND SHEAR'
    if (f.stall) cue = 'STALL · NOSE DOWN'
    if (c.takeoff) {
      cue = f.rolling
        ? u.throttle < 88 || (f.v < 48 && u.throttle < 99.5)
          ? 'SET FULL POWER'
          : f.v >= (f.perf?.vr ?? profile.vr)
            ? 'ROTATE · PULL BACK'
            : Math.abs(f.x) > 4
              ? f.x > 0
                ? '← STEER LEFT'
                : 'STEER RIGHT →'
              : 'HOLD CENTRELINE'
        : f.gear > 0.01 && c.manual
          ? 'POSITIVE CLIMB · GEAR UP'
          : 'CLIMB TO 500 FT'
    }
    if (trip) {
      if (c.live && Date.now() >= c.nextWeather) refreshWeather(c)
      const [coord, city] = nearby(trip, f)
      const nowRate = c.sector === 1 ? rate : Math.min(rate, 10)
      status.textContent =
        (c.sector === 1 ? city || coord : c.a.city) +
        ' · ' +
        (c.report || 'Manual weather') +
        (trip.partial ? ' · Partial map' : '') +
        (nowRate !== rate ? ' · 10× until cruise' : '')
      if (f.configUntil > f.t) status.textContent = 'MANUAL · ' + f.configNote + ' · 1×'
      status.title = coord
      if (f.ap && f.rolling) cue = 'TAKEOFF POWER'
      if (!f.rolling && !f.ground)
        cue = f.ap
          ? f.phase === 'FINAL'
            ? 'TRACKING GLIDESLOPE'
            : f.phase === 'FLARE'
              ? 'AUTO FLARE'
              : 'NAV · ' + trip.to.id + ' · ' + round(f.speedBug) + ' KT'
          : (Math.abs(f.err) > 8
              ? (f.err > 0 ? '→ ' : '← ') + round(Math.abs(f.err)) + 'm · '
              : '') +
            round(f.goal * 3.28) +
            'FT ' +
            round(f.speedBug) +
            'KT'
    }
    if (c.mission) cue = directive(c, f) || cue
    if (c.gates) {
      const gate = c.gates[f.passed || 0]
      if (gate) f.err = gate.x - f.x
    }
    let extra = ''
    if (c.real) {
      cue = advisory(f, c, cue)
      system.hidden = c.takeoff && (!f.rolling || f.groundSpeed >= 1)
      system.textContent = f.rolling
        ? f.parking
          ? 'PARK ON'
          : 'PARK OFF'
        : f.armed
          ? f.ground
            ? 'SPLR UP'
            : 'ARMED'
          : 'SPLR'
      system.classList.toggle('lit', !!(f.parking || f.armed))
      rev.hidden = !f.ground
      rev.textContent = f.revOn ? 'REV ON' : 'REV'
      rev.classList.toggle('lit', !!f.revOn)
      extra =
        c.takeoff && !f.ground && f.v > 85
          ? 'Pitch ' +
            (f.attitude || 0).toFixed(1) +
            '° · ' +
            (f.rolling
              ? 'Aim 12°'
              : 'Gear ' +
                (f.gear < 0.01 ? 'up' : f.gear > 0.99 ? 'down' : 'in transit'))
          : f.rolling || f.ground
            ? round(c.a.len - f.z) + ' m left · ' + round(f.groundSpeed) + ' GS'
            : 'α ' +
              (f.alpha || 0).toFixed(1) +
              '° · ' +
              (f.loadFactor || 0).toFixed(2) +
              ' g · ' +
              round(f.tas || 0) +
              ' TAS'
    }
    // Retain the pitch target through liftoff. Never let a coaching cue
    // suppress a warning or the instruction to retract the gear.
    if (c.takeoff && !c.abort && !trip && !f.ground) {
      const target = f.perf?.vr ?? profile.vr
      const pitch = f.attitude || 0
      if (
        f.rolling &&
        f.v >= target &&
        !f.parking &&
        (!c.real || f.flaps === 0.5)
      ) {
        if (pitch >= 9.8) cue = 'EASE · HOLD 12°'
      } else if (!f.rolling && c.real) {
        if (pitch > 14 || (pitch > 11 && f.pitchRate > 4)) {
          cue = 'EASE · AIM 12°'
        } else if (pitch < 6 && f.v > target && f.vs < 1.5 && f.gear < 0.01) {
          cue = 'RAISE NOSE GENTLY'
        }
      }
      if (c.real && f.v > 85) {
        extra = 'Pitch ' + pitch.toFixed(1) + '° · Aim 12°'
        if (!f.rolling && f.gear > 0.01 && u.gear === 0 && pitch <= 14)
          cue = 'GEAR RETRACTING'
        if (!f.rolling && f.gear === 0 && Math.abs(pitch - 12) < 2)
          cue = 'HOLD CLIMB · 500 FT'
      }
    }
    const alert = warning(c, f)
    updateCrew(f, alert)
    dock.update(f, alert)
    if (alert) cue = alert
    transmit(enabled ? ctx : null, c, f, alert, rate)
    comms?.tick(enabled ? ctx : null, f, alert, rate)
    $('#hud').classList.toggle('warning', !!alert)
    if (f.ground && f.ap) cue = 'AUTOBRAKE'
    if (f.ground && !f.ap && !c.real && !c.sortie?.emergency && !c.hudson) {
      let braking = 0,
        v = f.v * 0.514444,
        b = f.brakePressure,
        rev = f.reverse
      // Integrate the actual ground forces for the full-braking prediction.
      for (let i = 0; v > 0.25 && i < 400; i++) {
        b += (1 - b) * 0.36
        rev += ((!c.sortie?.powerOut && v > 26.75 ? 1 : 0) - rev) * 0.2
        const delta =
          0.51 +
          0.000108 * (v + f.headwind * 0.514444) ** 2 +
          9.80665 * b * profile.brakes * (c.wet ? 0.135 : 0.202) +
          0.38 * rev
        braking += Math.max(0, v - 0.05 * delta) * 0.1
        v -= 0.1 * delta
      }
      const distance = c.target - f.z
      const reaction = Math.max(1, f.v * 0.514444 * 0.31)
      // The decision is latched, so pressure changes cannot flip a "hold"
      // instruction back to "release" once the braking point is reached.
      if (c.sortie?.powerOut || distance - braking <= reaction) f.brakeCue = true
      if (f.brakeCue)
        cue = input.brake
          ? keys.Space
            ? 'HOLD SPACE'
            : 'HOLD BRAKE'
          : keyTips
            ? 'BRAKE NOW · SPACE'
            : 'BRAKE NOW'
      else if (input.brake) cue = keys.Space ? 'RELEASE SPACE' : 'RELEASE BRAKE'
      else cue = 'COAST · WAIT FOR BRAKE'
    }
    const steering = trackSteering?.(f.t, input.x)
    if (
      c.guided &&
      !f.ground &&
      !alert &&
      !f.stall &&
      !f.bounce &&
      !f.shear &&
      f.t >= until
    )
      cue = lessonCue(f, keyTips, steering.held, steering.sinceRelease, c) || cue
    const climbGoal =
      c.mission?.type === 'Takeoff' && !c.abort && !f.rolling && !f.ground
    const climb = climbGoal && climbReadout(f, windLabel(f.wind, f.headwind))
    const lostGold = climbGoal && climb.lost
    if (climbGoal && cue === 'CLIMB TO 500 FT') {
      if ((f.attitude ?? 0) > 13.7)
        cue = keyTips ? 'TAP ↑ · LOWER NOSE' : 'EASE NOSE DOWN'
      else if (f.v > profile.climb + 3 || (f.v > profile.climb - 6 && f.accel > 0.75 && u.throttle > 69))
        cue = keyTips ? 'S · EASE POWER' : 'EASE POWER'
      else if (f.v < profile.climb - 5 && f.accel < 0.2 && u.throttle < 85)
        cue = keyTips ? 'W · ADD POWER' : 'ADD POWER'
    }
    if (cue === 'GEAR NOT DOWN' && u.gear === 1) cue = 'GEAR EXTENDING'
    if (keyTips && !f.ap) cue = keyboardCue(cue, c, u.throttle, f.power)
    if (!keyTips && cue === 'ROTATE · PULL BACK')
      cue = 'ROTATE · PULL STICK DOWN'

    const height = round((f.clearance ?? f.h) * 3.28084)
    const telemetry =
      (f.accel || 0) > 0.35 ? '↑' : (f.accel || 0) < -0.35 ? '↓' : '–'
    const hdg =
      String(
        (round((f.course ?? c.a.hdg) + (f.heading || 0)) + 360) % 360,
      ).padStart(3, '0') + '°'
    const distance =
      trip && !f.ground
        ? trip.to.id +
          ' ' +
          (Math.max(0, f.d ?? trip.length) / 1000).toFixed(1) +
          ' km'
        : c.takeoff
          ? f.rolling
            ? round(c.a.len - f.z) + ' m left'
            : round(f.h * 3.28) + ' ft'
          : f.z < 0
            ? (-f.z / 1000).toFixed(2) + ' km'
            : Math.abs(round(c.target - f.z)) +
              (c.target >= f.z ? ' m to line' : ' m past')
    const phase =
      trip && !f.rolling && !f.ground
        ? f.phase + ' · ' + alt + (c.sector === 1 ? ' MSL' : ' FT RWY')
        : c.takeoff
          ? f.rolling
            ? c.abort
              ? 'REJECTED TAKEOFF'
              : 'TAKEOFF · VR ' + round(f.perf?.vr ?? profile.vr) + ' KT'
            : c.mission && !c.abort && !trip
              ? climb ? climb.phase : 'PITCH ' + (f.attitude ?? f.pitch).toFixed(1) + '° / 14°'
              : 'DEPARTURE'
          : f.ground
            ? f.ap
              ? 'ROLLOUT'
              : !c.real && !f.brakeCue
                ? 'ROLLOUT'
                : c.real && f.revOn
                  ? 'REVERSE'
                  : input.brake
                    ? f.reverse > 0.25
                      ? 'REV + BRAKES'
                      : 'BRAKING'
                    : 'ROLLOUT'
            : alt < 26
              ? 'FLARE · ' + Math.max(0, alt) + ' FT'
              : lightsText[lights]
    if (c.flareDrill) {
      set('airCourse', 'FLARE DRILL · ' + c.a.id + ' ' + c.a.rwy)
      set('airWind', 'GOAL ≤ 350 FT/MIN')
      if (!alert && !f.stall) cue = flareCue(f, keyTips)
    } else if (c.guided && !trip && !f.ground && f.z < 0 &&
               (innerWidth < 560 || innerHeight <= 510)) {
      // Keep corrections on their own line, even on 320 px displays.
      set('airCourse', hdg + ' · ' + (-f.z / 1000).toFixed(2) + ' km')
      set('airWind', windLabel(f.wind, f.headwind).replace(/^WIND /, '').replace(' · ', ' '))
    } else {
      set(
        'airCourse',
        climbGoal
          ? hdg + (lostGold ? ' · ' : ' · ★ ') + profile.goldBand + ' KT'
          : c.a.id + ' ' + c.a.rwy + ' · ' + hdg + ' · ' + distance,
      )
      set('airWind', climb ? climb.secondary : windLabel(f.wind, f.headwind))
    }
    const gate = gateTrend(c, f) || (!alert && zoneCue(c, f))
    $('#airPhase').classList.toggle(
      'gateRisk',
      /^(BANK|PITCH|EDGE)/.test(gate) || lostGold,
    )
    set('airPhase', gate || phase, !gate && phase === lightsText[lights])
    set('airPrompt', cue)
    set('airKt', round(f.v) + telemetry)
    set('airGs', f.ground ? 'GROUND' : f.rolling && !c.abort ? 'VR ' + round(f.perf?.vr ?? profile.vr)
      : !c.takeoff && !c.gates && !c.sortie?.gearUp && !c.sortie?.powerOut && (!trip || c.sector === 2) && alt > 30
        ? 'REF ' + round(c.sortie?.id==='flaps' ? f.speedBug : f.perf?.ref ?? profile.ref)
        : 'GS ' + round(f.groundSpeed))
    set('airAgl', String(height))
    set('airVs', round(f.vs * 196.85) + ' fpm')
    const waterSignal = f.waterAhead33 ? 'ahead' : f.water33 ? 'over' : f.t-f.clearAt33 < 1.8 ? 'clear' : ''
    const waterLabel = $('#airWind')
    if(waterLabel.dataset.water !== waterSignal)waterLabel.dataset.water=waterSignal
    if (c.sortie) c.sortie.hud(c,f,set,alert,keyTips)
    else if (!c.real && !c.manual && !trip && !f.ground && !f.rolling && !alert &&
             !f.stickX && !f.ap && Math.abs(f.roll) >= 3 && !c.flareDrill && !climb)
      set('airWind', f.retainCourse === 1 ? 'AUTO LEVEL' : 'ALIGN ASSIST')
    if (c.real) {
      set('airPerf', extra)
      $('#airPerf').classList.toggle(
        'pitchGuide',
        Boolean(c.takeoff && f.v > 85 && !f.ground),
      )
      $('#airPerf').style.setProperty(
        '--angle',
        clamp((f.attitude || 0) / 24) * 100 + '%',
      )
      $('#airPerf').classList.toggle(
        'excess',
        Boolean(c.takeoff && (f.attitude || 0) > 14),
      )
    }
    paintControls(input)
  }
  function paintBrake(pressed) {
    const hidden = !!c.hudson || (drop ? !!f.package26 : !!c.carrier || !(f.ground || f.rolling))
    if (brake.hidden !== hidden) brake.hidden = hidden
    const state = String(!!pressed)
    if (brake.getAttribute('aria-pressed') !== state) brake.setAttribute('aria-pressed', state)
    if (brake.hidden) return
    // Show force buildup from the wheel model, never a timer that suggests
    // the player can release after a fixed delay. Let go to release pressure.
    brake.style.setProperty('--pressure', String(clamp(f.brakePressure || 0)))
    const wait = f.ground && !c.real && !f.brakeCue && !c.check32
    const due = !c.check32 && f.brakeCue || f.abortNow ||
      (c.real && f.ground && f.lever <= 3 && f.armed && (f.revOn || f.v <= 52))
    brake.classList.toggle('now', !!due && !drop && !f.ap && !pressed)
    const standby = f.rolling && !due && !f.parking && !pressed && !f.ap
    brake.classList.toggle('standby', !!standby)
    if (drop) return
    const hint = f.ap ? 'AUTO' : f.parking ? 'PARKED'
      : c.check32 && f.ground ? round(100 * (f.brakePressure || 0)) + '%'
      : standby ? 'HOLD TO STOP'
      : wait ? (pressed ? 'RELEASE' : 'WAIT')
      : pressed ? 'HELD' : 'HOLD'
    if (brakeHint.textContent !== hint) brakeHint.textContent = hint
  }
  function paintControls(input) {
    paintBrake(input.brake)
    $('#stick i').style.left = 50 + input.x * 32 + '%'
    $('#stick i').style.top = 50 + input.y * 32 + '%'
    paintPower()
  }
  function paintPower() {
    $('#power i').style.top = 94 - u.throttle * 0.88 + '%'
    const lever = round(u.throttle),
      actual = round(f.power)
    const engineFault = !!f.engineAt32
    $('#power').classList.toggle('powerLoss', engineFault || !!c.sortie?.powerOut)
    const idle = f.ground && (f.ap || !manualPower) && !c.real && (!c.carrier || f.wire)
    const engine = $('#engineLevel')
    const display = $('#power b'), level = lever + '%'
    if (display.textContent !== level) display.textContent = level
    engine.classList.toggle('split32',engineFault)
    engine.classList.toggle('synced', !c.sortie?.powerOut && !engineFault && !idle && actual === lever)
    const fuel=$('#fuel34')
    if(fuel){
      fuel.hidden=!Number.isFinite(f.fuelPct)
      if(!fuel.hidden){
        const caption='F '+Math.ceil(f.fuelPct)+'%'
        if(fuel.textContent!==caption)fuel.textContent=caption
        fuel.classList.toggle('low',!!f.fuelWarning)
        fuel.style.bottom=lever>50?'7%':'auto'
        fuel.style.top=lever>50?'auto':'7%'
      }
    }
    const readout = f.fuelOut ? 'FUEL OUT' : engineFault ? (f.rightOut32 ? 'L '+actual+'% · R 0' : 'L 0 · R '+actual+'%') : c.sortie?.powerOut ? 'ENG OFF' : idle ? 'AUTO IDLE' : 'ENG ' + actual + '%'
    if (engine.textContent !== readout) engine.textContent = readout
    engine.style.setProperty('--engine', actual + '%')
  }
  function frame(t) {
    if (paused || !active) return
    if (f.done && f.crash) {
      eventAge += clamp((t - last) / 1000, 0, 0.1)
      last = t
      if (eventAge < 2.9) {
        const image = impactFrame(f, eventAge)
        draw(
          world,
          c,
          image,
          0,
          -1.18 + 0.2 * eventAge,
          0.068,
          false,
          sampler.quality,
          sampler.mode,
        )
        frameId = requestAnimationFrame(frame)
        return
      }
      cleanup()
      finish(f, tape)
      return
    }
    if (f.t > 0.4) sampler.sample(t)
    const elapsedSeconds = clamp((t - last) / 1000, 0, 0.15)
    last = t
    const fine = pressed('ShiftLeft', 'ShiftRight')
    const input = {
      x: keyResponse(pressed('ArrowRight', 'KeyD') - pressed('ArrowLeft', 'KeyA'), fine) || u.x,
      y: keyResponse(pressed('ArrowDown') - pressed('ArrowUp'), fine) || u.y,
      brake: u.brake || keys.Space || pendingDrop,
      gear: u.gear,
      flaps: u.flaps,
      rudder: (c.manual || advancedDeck) ? pressed('KeyE') - pressed('KeyQ') || u.rudder : 0,
    }
    if (
      f.ap &&
      (Math.abs(input.x) > 0.1 ||
        Math.abs(input.y) > 0.1 ||
        input.brake ||
        keys.KeyW ||
        keys.KeyS)
    ) {
      engage(false)
      debt = 0
    }
    // Apply the selected rate only after a possible manual takeover. The
    // first hand-flown frame must never receive any accelerated AP time.
    debt += elapsedSeconds * (c.sector === 1 ? rate : Math.min(rate, 10))
    while (debt >= 1 / 60 && !f.done) {
      const inCruise = trip && c.sector === 1
      const dt =
        inCruise && f.ap && rate > 10 && f.d > 6600
          ? Math.min(debt, 0.5)
          : 1 / 60
      const thrust = pressed('KeyW') - pressed('KeyS')
      if (thrust) {
        const applied = Math.min(30 * dt, throttleCredit)
        throttleCredit -= applied
        u.throttle = clamp(u.throttle + thrust * (30 * dt - applied), 0, 100)
      }
      if (!trip && c.takeoff && !c.manual && f.selectedGear == null && !f.rolling && f.h > 8) {
        u.gear = 0
        input.gear = 0
      }
      if (f.ground && !manualPower && !c.real && (!c.carrier || f.wire)) u.throttle = 0
      if (c.sortie?.powerOut) u.throttle = 0
      input.throttle = u.throttle
      f.stickX = input.x
      f.stickY = input.y
      f.lever = input.throttle
      if (trip) {
        const hadAP=f.ap
        routeStep(f, c, input, dt)
        if(hadAP&&f.fuelOut) { engage(false); debt=dt }
        // Taper very high cruise rates to keep the arrival scenery in view
        // even when the simulation could cross the airport in one frame.
        if (inCruise && c.sector === 1 && rate > 10 && f.d <= 14500) {
          const nextRate = f.d <= 8200 ? 10 : 60
          if (rate > nextRate) {
            rate = nextRate
            $('#rate').textContent = rate + '×'
            debt = dt
          }
        }
        if (inCruise && c.sector === 2) {
          debt = dt
          if (rate > 10) {
            rate = 10
            $('#rate').textContent = '10×'
          }
        }
        u.gear = input.gear
        u.flaps = input.flaps
        u.throttle = input.throttle
        if (f.ap) f.autoTime = (f.autoTime || 0) + dt
        f.stickX = input.x
        f.stickY = input.y
        f.lever = input.throttle
      } else step(f, c, input, 1 / 60)
      if (pendingDrop) pendingDrop = false
      if (c.mission) {
        if (trip && f.d <= 5000 && !f.handFinal) {
          f.handFinal = true
          engage(false)
          debt = dt
        }
        progress(c, f)
      }
      recording?.sample()
      if (
        !c.flareDrill &&
        (!trip || c.sector === 2) &&
        // The replay player consumes 30 samples per real second. A guided
        // drill's simulation clock briefly slows around release cues.
        (f.done || Math.round((f.practiceClock ?? f.t) * 60) % 2 === 0)
      )
        if (!f.parking || tape.length < 2) {
          // Keep a bounded rolling replay on long diversions.
          if(tape.length>=5400)tape.splice(0,600)
          tape.push({ ...f })
        }
      debt -= dt
    }
    recording?.checkpoint()
    if (enabled && c.carrier) {
      if (!fighterSound) fighterSound=jetAudio(ctx,c.vis==='Storm')
      fighterSound.update(f,view,comms?.speaking)
      wind.gain.setTargetAtTime(0,ctx.currentTime,.06)
    } else if (enabled) {
      // Keep the pilot and ATC intelligible over the engine on a phone.
      const bed=comms?.speaking ? .43 : 1
      engine.frequency.setTargetAtTime(
        47 + f.power * 0.85,
        ctx.currentTime,
        0.09,
      )
      gain.gain.setTargetAtTime(
        f.fuelOut || c.sortie?.powerOut ? 0 : bed * (0.018 + f.power * 0.00027),
        ctx.currentTime,
        0.05,
      )
      wind.gain.setTargetAtTime(
        bed * (Math.min(0.17, f.v * 0.00058) + (c.hudson && f.ground ? .22*Math.min(1,f.v/95)+.12*Math.exp(-2*(f.t-f.touch)) : f.ground && input.brake ? 0.14 : 0)),
        ctx.currentTime,
        0.12,
      )
    }
    if (c.carrier && f.wire && !wireSound) {
      wireSound = true
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate?.([40,28,70])
      if (enabled) {
        // Fast metallic engagement followed by a descending cable hiss.
        // Feed the existing noise source through a short resonant sweep.
        const now=ctx.currentTime, band=ctx.createBiquadFilter(), envelope=ctx.createGain()
        const cable=ctx.createBufferSource()
        cable.buffer=noise.buffer
        band.type='bandpass'
        band.Q.value=2.7
        band.frequency.setValueAtTime(2450,now)
        band.frequency.exponentialRampToValueAtTime(180,now+.87)
        envelope.gain.setValueAtTime(1.75,now)
        envelope.gain.exponentialRampToValueAtTime(.49,now+.08)
        envelope.gain.exponentialRampToValueAtTime(.001,now+.9)
        cable.connect(band).connect(envelope).connect(ctx.destination)
        cable.start(now)
        cable.stop(now+.91)
      }
    }
    if ((f.contact || f.crash) && !notified) {
      notified = true
      navigator.vibrate?.(f.crash ? 230 : 60)
      if (enabled) wind.gain.setValueAtTime(0.48, ctx.currentTime)
    }
    draw(world, c, f, view, orbit, lift, false, sampler.quality, sampler.mode)
    // Keep cues on the player clock. At 0.2× simulation speed, using
    // flight time here would add up to a third of a second of HUD lag.
    const hudTime = f.practiceClock ?? f.t
    const releaseNow = c.deckDrill && (f.bankSignalAt > lastHUD || f.pullSignalAt > lastHUD)
    const cadence = f.coachRate < 1 ? .033 : .066
    if (!(c.flareDrill && f.done) && (hudTime - lastHUD > cadence || releaseNow || f.done)) {
      if (!c.carrier) panel(f, c, view === 1)
      instruments(input)
      guidance34(input)
      set.flush()
      lastHUD = hudTime
    }
    if (
      !c.flareDrill &&
      f.crash &&
      ![
        'Missed runway',
        'Climb incomplete',
        'Departure timed out',
        'Rotation missed',
      ].includes(f.crash)
    ) {
      closeDisplay()
      map.hidden = true
      comms?.cut()
      fighterSound?.dispose()
      game.classList.add('impact')
      $('#hud').innerHTML = '<div class="impactTitle">' + f.crash + '</div>'
      if (enabled) {
        silence()
        stopImpact = impactSound(ctx, f)
        wind.gain.setTargetAtTime(0.04, ctx.currentTime, 0.4)
        gain.gain.setTargetAtTime(0.0, ctx.currentTime, 0.2)
      }
      frameId = requestAnimationFrame(frame)
      return
    }
    if (f.done) {
      // A held touch can end over the newly mounted replay button on iOS.
      // Ignore that compatibility click only, until the next physical press.
      if (u.brake || (c.flareDrill && (u.x || u.y))) {
        const guard = new AbortController(),
          opts = { capture: true, signal: guard.signal }
        window.addEventListener('pointerdown', () => guard.abort(), opts)
        window.addEventListener(
          'click',
          (e) => {
            if (e.detail !== 0) {
              e.preventDefault()
              e.stopImmediatePropagation()
            }
            guard.abort()
          },
          opts,
        )
        setTimeout(() => guard.abort(), 3000)
      }
      cleanup()
      finish(f, tape)
      return
    }
    frameId = requestAnimationFrame(frame)
  }
  // Draw at t = 0 after the controls are wired. Removing the loading cover
  // before the first animation callback exposes an empty HUD for a frame.
  // This also covers instant restarts that bypass preflight entirely.
  frame(last)
  last = performance.now()
  $('#loading').hidden = true
  if (document.hidden && !paused) pause()
}

