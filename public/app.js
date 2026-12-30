import {riverBrief42,riverTile42,riverResult42} from './hudsonUI42.js'
import {view38,refresh38,cache38,custom38,watchOutlook38} from './outlook38.js'
import {captainFor,chooseCaptain,radioCheck35,audio35,prime35,stopCheck35} from './voice35.js'
import {stopBriefRadio} from './radio34.js'
import { installStick28 } from './stick28.js'
import { installTraining } from './academy20.js'
import { openTrace } from './trace14.js'
import { createLog } from './recorder.js'
import { routeStrip } from './assist.js'
import { flightReview, landingFocus } from './coach.js'
import { data } from './realistic.js'
let installPrompt
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  installPrompt = e
})
window.addEventListener('appinstalled', () => {
  installPrompt = null
  if ($('#install')) $('#install').hidden = true
})
async function installGame() {
  if (installPrompt) {
    const prompt = installPrompt
    installPrompt = null
    await prompt.prompt()
    return
  }
  page(
    `<div class="tag">Final Arc · Web app</div><h2>Install on your phone</h2><p>Open this game in your phone’s browser first. In Instagram or Facebook, use the menu to open in an external browser.</p><h3>iPhone or iPad</h3><p>In Safari, tap Share → Add to Home Screen. Enable Open as Web App if shown, then tap Add.</p><h3>Android</h3><p>In Chrome, tap ⋮ → Add to Home screen → Install. Some versions show Install app directly.</p><h3>Computer</h3><p>Use the install icon in Chrome or Edge’s address bar when available.</p><p>Load each airport online once to cache its scenery. Live weather and shared rankings need a connection.</p><button class="primary" id="copyApp">Copy game link</button><p id="appUrl"></p>`,
  )
  $('#appUrl').textContent = location.origin
  $('#copyApp').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.origin + '/')
      $('#copyApp').textContent = 'Link copied'
    } catch {
      $('#copyApp').textContent = 'Select the link below'
    }
  }
}
import { pilots, portrait, pilotDesk } from './pilots.js'
import { dailyTest27 } from './checkride27.js'
import { examBoard } from './emergencyExam32.js'
import { flightOps } from './sorties26.js'
import { airframe } from './fleet.js'
import { hangar, flightCard, fleetOptions } from './dispatch.js'
import { prepare } from './earth.js'
import { refreshWeather } from './live.js'
import { initRoute, plan } from './route.js'
import { loadSite } from './geography.js'
import ports from './ports.js'
import {practiceAirport54} from './lehRunway54.js'
import {
  day,
  daily,
  start,
  step,
  measure,
  grade,
  papi,
  goals,
  clamp,
} from './flight.js'
let draw, controls, context
const cover = (c) => 'cover-' + c.a.id + '-' + c.time + '.webp'
import {ledger} from './ledger34.js'
import {mountRuns,mountSubmission,standings40,rankingTitle40,metric40,rankingControls40,bindRankings40} from './runView34.js'
import { replay } from './instruments.js'

const $ = (s) => document.querySelector(s),
  main = $('main')
const paths = {
  logo: 'M2 17L22 2 15 22 11 14 2 17Z M11 14L22 2',
  book: 'M12 6Q6 2 2 5V20Q7 17 12 21Q16 17 22 20V5Q17 2 12 6V21',
  cup: 'M6 3H18V9A6 6 0 0 1 6 9Z M6 5H2Q2 12 7 12M18 5H22Q22 12 17 12M12 15V21M7 21H17',
  clock: 'M3 12A9 9 0 1 0 6 5L3 8M3 3V8H8M12 7V12L16 14',
  target:
    'M3 12A9 9 0 1 0 21 12A9 9 0 1 0 3 12M8 12A4 4 0 1 0 16 12A4 4 0 1 0 8 12M12 12L22 2',
  play: 'M6 4L19 12 6 20Z',
}
const icon = (k) =>
  `<svg viewBox="0 0 24 24" fill="${k === 'play' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const memory = {}
window.addEventListener('storage',e=>{
  if(!e.key||e.key==='choice34')delete memory.choice34
})
function save(k, v) {
  memory[k] = v
  try {
    localStorage.setItem(k, JSON.stringify(v))
  } catch {}
}
function get(k) {
  try {
    return memory[k] ?? JSON.parse(localStorage.getItem(k))
  } catch {
    return memory[k]
  }
}
const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('')
// Only read an older device ID when accessing or removing its archive.
const pilot = get('pilot')
const legacy = pilot ? createLog(pilot, uid, k=>k==='sharingChoice25'?false:get(k), save) : null
const journal = ledger(uid,get,save)
let endHub
function hub(tab='radar',options={}) {
  page('<div id="logHub"></div>')
  endHub=mountRuns($('#logHub'),tab,options,{journal,esc,flag,nation,legacy,pilot,leaders,share})
}
function submission(el,f,onRank){
  const row=f.run34
  mountSubmission(el,row,{journal,flag,nation,onRank,
    show:(local,group)=>hub(local?'history':'rank',{mission:row.id,date:row.date,period:'day',group})})
}
const flag = (s) =>
  String.fromCodePoint(...[...s].map((x) => 127397 + x.charCodeAt(0)))
const names = Intl.DisplayNames
  ? new Intl.DisplayNames('en', { type: 'region' })
  : null
const nation = (x) => names?.of(x) || x
const esc = (s) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const facts = (arr) =>
  `<div class="facts">${arr.map(([k, v]) => `<div><small>${k}</small><strong>${v}</strong></div>`).join('')}</div>`
const training = installTraining()
installStick28()
function page(html, root = false) {
  stopBriefRadio()
  stopCheck35()
  endHub?.()
  endHub = null
  main.hidden = false
  main.innerHTML = `<header><button class="brand" id="home">${icon('logo')}FINAL ARC <small class="v3">V33.18.0</small></button><div class="headerActions20"><button id="trainingButton" aria-label="Controls and text size" title="Controls and text size"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h6M13 6h8M3 12h11M18 12h3M3 18h2M9 18h12"/><circle cx="11" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="7" cy="18" r="2"/></svg><span>Controls</span></button><button class="plain" id="back">${root ? icon('book') + 'How to fly' : '← Home'}</button></div></header>${root ? html : `<article class="pad narrow">${html}</article>`}`
  const graphics = $('#renderMode')
  if (graphics && !graphics.querySelector('[value="uhd"]') &&
      (!matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory>=8 && Math.min(screen.width,screen.height)>=720)) && (navigator.deviceMemory || 8)>4 &&
      !navigator.connection?.saveData) {
    graphics.add(new Option('4K output · Adaptive (targets 60 fps)', 'balanced'))
    graphics.add(new Option('Native 4K · Fixed (GPU intensive)', 'uhd'))
  }
  $('#trainingButton').onclick = training
  const seatChoice = main.querySelector('select#seat,select#command,select#op26View,select#energyView,select#examSeat,select#view28')
  if (seatChoice) {
    const setup = document.createElement('details')
    setup.className = 'preflight'
    setup.innerHTML = `<summary>Graphics, ATC radio &amp; cockpit seat</summary>
    <label>Graphics<select id="flightGraphics">${$('#renderMode').innerHTML}</select></label>
    <label>City scenery<select id="online45"><option value="bundled">Included airport & city districts</option><option value="extend">Extend coverage online</option></select></label>
    <p>OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors. Online extension requests surrounding tiles from OpenFreeMap and shares your network address. <a href="credits.html">Map credits</a></p>
    <label>Surface detail<select id="erosion42"><option value="on">Erosion · PBR</option><option value="off">Simple</option></select></label>
    <label>Texture finish<select id="finish49"><option value="coated">Coated · PVC sheen</option><option value="natural">Natural</option><option value="subtle">Soft grain</option></select></label>
    <p>Coated adds a PVC-like sheen to painted panels, sealed roofs and lane markings. Natural reduces gloss. Simple skips the extra texture layers.</p>
    <p>Auto adapts to frame rate. High uses native desktop resolution up to 4K. UHD renders up to 3840 × 2160. Desktop UHD also loads 4K scenery textures with Erosion enabled. Pause to see actual resolution.</p>
    <div class="pair"><label>Pilot replies<select id="replyStyle"><option value="auto">Automatic</option><option value="manual">Manual</option><option value="off">Radio off</option></select></label>
    <label>Cockpit seat<select id="eyeHeight"><option value="normal">Normal</option><option value="high">Raised</option></select></label></div>
    <p>Manual replies use a tap or K. Raise the seat for a clearer view. Pause for radio history and captions.</p>`
    if (main.querySelector('.navalBrief,#view28')) {
      setup.querySelector('summary').textContent='Graphics & deck radio'
      setup.querySelector('p').textContent='Erosion adds deck weathering. Eco reduces resolution for slower phones.'
      setup.querySelector('#eyeHeight').closest('label').remove()
      setup.querySelector('p:last-child')?.remove()
    }
    if (seatChoice.id!=='command' && !main.querySelector('.captain35,.op26-read')) {
      const row=document.createElement('label')
      row.innerHTML='Pilot voice<select id="captainRadio36"><option value="0">Mira Sen</option><option value="1">Dev Rao</option></select>'
      const selector=row.querySelector('select')
      selector.value=String(captainFor())
      selector.onchange=()=>{
        chooseCaptain(+selector.value)
        radioCheck35(+selector.value)
      }
      setup.append(row)
    }
    const cameraRow=seatChoice.closest('.op26-go,.q28-fly')
    if(cameraRow)cameraRow.before(setup)
    else (seatChoice.closest('label')||seatChoice).after(setup)
    for (const [select, key] of [
      ['#flightGraphics', 'arc.renderMode'],
      ['#erosion42', 'arc.erosion42'],
      ['#finish49', 'arc.finish49'],
      ['#replyStyle', 'arc-atc'],
      ['#eyeHeight', 'arcEye13'],
    ]) {
      const box = setup.querySelector(select)
      if (!box) continue
      try {
        const saved = localStorage.getItem(key)
        if (saved && Array.from(box.options).some(o=>o.value===saved)) box.value = saved
      } catch {}
      box.onchange = () => {
        try {
          localStorage.setItem(key, box.value)
        } catch {}
      }
    }
    const picker = setup.querySelector('#flightGraphics')
    if (picker?.querySelector('[value="balanced"]')) {
      const note = document.createElement('p')
      note.id = 'resolution51'
      picker.setAttribute('aria-describedby', note.id)
      picker.closest('label').after(note)
      const explain = () => {
        note.hidden = !['balanced','uhd'].includes(picker.value)
        note.textContent = picker.value === 'balanced'
          ? 'Adaptive renders the scene at up to 1080p and scales it to 4K. The cockpit stays at output resolution. Pause to check FPS and scene size.'
          : 'Fixed draws the full 4K scene every frame. If flight feels slow, choose 4K output · Adaptive.'
      }
      picker.addEventListener('change',explain)
      explain()
    }
  }
  $('#home').onclick = home
  $('#back').onclick = root ? help : home
  scrollTo(0, 0)
}
let camFrame,
  airportView = 3,
  previewRequest = 0
async function preview() {
  if (main.hidden) return
  if (!$('#preview')) return
  const c = daily()
  const token = ++previewRequest
  const previewCanvas = $('#preview')
  cancelAnimationFrame(camFrame)
  previewCanvas.hidden = true
  if (!$('.feature')?.classList.contains('tour')) return
  const feature = $('.feature')
  feature.classList.add('pending')
  const inside = airportView === 8
  const [renderer, geo] = await Promise.all([
    import('./render.js'),
    inside ? null : loadSite(c.a),
  ])
  draw = renderer.draw
  c.geo = geo
  if (airportView === 8 && $('.feature')?.classList.contains('tour')) {
    try {
      c.concourse = (await import('./interior.js')).concourse
    } catch {
      airportView = 3
      c.geo = await loadSite(c.a)
    }
  }
  if (
    token !== previewRequest ||
    main.hidden ||
    previewCanvas !== $('#preview')
  )
    return
  cancelAnimationFrame(camFrame)
  if ($('.feature').classList.contains('tour')) {
    let last = -100,
      elapsed = 0
    const frame = (now) => {
      if (
        main.hidden ||
        previewCanvas !== $('#preview') ||
        !$('.feature')?.classList.contains('tour')
      )
        return
      if (!document.hidden && now - last >= 50) {
        elapsed += Math.min(0.24, (now - last) * 0.001)
        last = now
        feature.classList.remove('pending')
        previewCanvas.hidden = false
        draw(
          previewCanvas,
          c,
          {
            ...start(c),
            x: 0,
            z: 38,
            h: 0,
            v: 0,
            t: elapsed,
            roll: 0,
            attitude: 0,
          },
          airportView,
          0,
          0,
          true,
        )
      }
      camFrame = requestAnimationFrame(frame)
    }
    camFrame = requestAnimationFrame(frame)
    return
  }
}
// Fetch flight-only modules when the pilot chooses a mission. A look at
// the home page or the scores alone never needs the WebGL bundle.
function briefingAssets(a, weather = {}) {
  if (navigator.connection?.saveData) return
  Promise.all([
    import('./render.js'),
    import('./controls.js'),
    import('./sky14.js').then((sky) => sky.skyFor(weather)),
    loadSite(a),
  ]).catch(() => {})
}
const ops = hangar(
  page,
  launch,
  get,
  save,
  (c, t) => replay(c, t, draw),
  briefingAssets,
)
const exam27=dailyTest27(page,launch,get,save,(c,t)=>replay(c,t,draw),briefingAssets)
const exam32 = examBoard(page,launch,get,save,(c,t)=>replay(c,t,draw),id=>express.open(id))
const express = flightOps(page,launch,get,save,(c,t)=>replay(c,t,draw),briefingAssets,exam32)
// Preview flights stay separate from the daily launch and its scoring.
function desk38(){
  page(view38())
  const root=$('#dispatch38')
  const stop=watchOutlook38(root)
  endHub=()=>{stop();for(const p of root.querySelectorAll('video'))p.pause()}
  $('#back38').onclick=home
  // Delegate so replacement cards retain the same controls and playback rules.
  root.addEventListener('play',e=>{
    for(const p of root.querySelectorAll('video'))if(p!==e.target)p.pause()
  },true)
  root.addEventListener('error',e=>{if(e.target.matches('video'))e.target.hidden=true},true)
  root.onclick=async e=>{
    const control=e.target.closest('[data-chart38],[data-view38]')
    if(!control)return
    const c=daily(control.closest('.card38').querySelector('time').dateTime)
    if(control.dataset.view38)return tour38(c)
    const {briefing37,mount37}=await import('./chart37.js')
    if(!root.isConnected)return
    page(briefing37(c))
    endHub=mount37($('#brief37'),c,launch,desk38,true)
    $('#back').onclick=desk38
    $('#back').textContent='← Flights'
  }
}
async function tour38(c){
  page(`<section id="dispatch38"><div class="kicker38">${c.date} UTC · ${c.a.id} / ${c.a.rwy}</div>
    <h2>${c.a.city}</h2><canvas id="fly38" width="1120" height="630" aria-label="3D flight preview"></canvas>
    <p id="status38">Loading 3D airport…</p><div class="row38"><button id="pause38" disabled>Pause</button><button id="back38">← Flights</button></div>
    <p>Simulated scenery and weather · <a href="credits.html">Map credits</a></p></section>`)
  $('#back38').onclick=desk38
  $('#back').onclick=desk38
  $('#back').textContent='← Flights'
  const canvas=$('#fly38'),status=$('#status38'),toggle=$('#pause38')
  let ended=false,paused=false,elapsed=0,frame,last=0
  endHub=()=>{ended=true;cancelAnimationFrame(frame)}
  try{
    const [{draw:render},geo]=await Promise.all([import('./render.js'),loadSite(c.a)])
    if(ended)return
    if(!geo)throw Error('No survey')
    c.geo=geo
    await Promise.race([Promise.allSettled([import('./surface15.js').then(m=>m.prepareTerrain(c)),import('./sky14.js').then(m=>m.skyFor(c))]),new Promise(resolve=>setTimeout(resolve,1400))])
    if(ended)return
    const f={...start(c),x:0,z:38,h:0,v:0,roll:0,attitude:0}
    const tick=now=>{
      if(ended||paused)return
      if(!document.hidden&&now-last>=40){
        elapsed+=Math.min(.12,(now-last)/1000)
        last=now
        render(canvas,c,{...f,t:elapsed},9,0,0,true)
      }
      frame=requestAnimationFrame(tick)
    }
    tick(performance.now())
    status.textContent=c.time+' · '+c.vis+' · '+Math.abs(c.cross)+' kt crosswind · '+goals[c.objective]
    toggle.disabled=false
    toggle.onclick=()=>{
      paused=!paused
      toggle.textContent=paused?'Resume':'Pause'
      if(paused)cancelAnimationFrame(frame)
      else {last=0;tick(performance.now())}
    }
  }catch{status.textContent='3D unavailable. Reconnect or use the approach map.'}
}
function home() {
  const c = daily(),
    a = c.a
  const newPilot = !get('flown20') && !(get('completed6') || []).length && !get('profile')
  const risk = Math.abs(c.cross) + (c.vis==='Fog'?9:c.vis==='Haze'?3:0)
    + (c.time==='Night'?5:c.time==='Dusk'?2:0) + (c.wet?4:0)
  const difficulty = risk >= 25 ? 'Expert' : risk >= 17 ? 'Hard' : risk >= 9 ? 'Medium' : 'Easy'
  page(
    `<div class="lobby">
 <article class="feature${newPilot?' firstSession20':''}"><div class="hero"><img class="cover" fetchpriority="high" src="${cover(c)}" width="1000" height="570" alt=""/><canvas id="preview" width="1000" height="570" hidden></canvas>
 <div class="ribbon">${icon('cup')} ${custom38(c.date)?'Offline practice':'Today’s top challenge'}</div><time id="resetClock"></time><div id="cams">${['Terminal', 'Taxi', 'Takeoff', 'Landing', 'Apron', 'Inside', 'Flyover'].map((name, i) => `<button data-cam="${3 + i}" aria-pressed="${i === 0}">${name}</button>`).join('')}</div><button id="ramp">Airport cam</button>
 <div class="heroText"><div class="station">${a.id} &nbsp; / &nbsp; RWY ${a.rwy} &nbsp; / &nbsp; ${a.len.toLocaleString('en')} m</div>
 <h1 style="--chars:${Math.max(10, a.city.length)}">${a.city}</h1>
 <div class="weatherLine">${c.time} &nbsp;·&nbsp; ${c.vis} &nbsp;·&nbsp; ${Math.abs(c.cross)} kt crosswind ${c.cross > 0 ? '→' : c.cross < 0 ? '←' : ''} &nbsp;·&nbsp; ${c.wet ? 'Wet' : 'Dry'}</div></div></div>
 <div class="launchRow"><div><small>Objective &nbsp; / &nbsp; 200 pts</small> <span class="dailyLevel20 ${difficulty}">${difficulty}</span><b>${goals[c.objective]}</b></div><button class="primary" id="play">${icon('play')} ${custom38(c.date)?'Practice':'Fly challenge'}</button></div><div class="tools38"><button id="map37"><b>3D map</b><span>RWY ${a.rwy} ↗</span></button><button id="outlook38">Next 3 flights <span>↗</span></button></div><div class="trainingRow20"><button id="firstLaunch20">${icon('logo')}<span>${newPilot?'<small>Start here · 30 s</small>':''}Easy takeoff ${newPilot?'→':'<small>30 s</small>'}</span></button><button id="guided"><strong>Guided landing →</strong></button></div></article>
 ${ops.carrierBoard()}
 ${express.home(riverTile42+`<button type="button" id="emergency32">
    <svg viewBox="0 0 42 42" width="38" height="38" aria-hidden="true"><path d="M18.4 6q2.6-4.6 5.2 0l15.8 27.5Q41 37 37 37H5q-4 0-2.4-3.5Z" stroke="currentColor" stroke-width="2.5" fill="none"/><path d="M21 15v9m0 6v.2" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>
    <span><strong>Emergency flights</strong><small>Five emergencies · Two checks</small></span>
    <b>${express.emergencyCount()}/5 →</b></button>` + exam27.tile(c))}
 <button id="pilots">${portrait(0)}${portrait(1)}<span><strong>Pilot mode</strong><small>Fly with a captain · Mountain routes</small></span><b>→</b></button><aside class="operations"><div class="flightTitle">Free flight</div>
 <button id="full">${icon('logo')}<span>Full flight<small>Airport to airport</small></span></button>
 <button id="realistic">${icon('target')}<span>Realistic mode<small>Manual procedures</small></span></button>
 <div class="split"><button id="depart">↗ Takeoff</button><button id="arrive">↘ Landing</button></div>
 <button id="practice">Custom practice <span>→</span></button>
 <button id="metro45">3D city flight <span>→</span></button>
 <button id="deckPlay">Daily in 3D cockpit <span>→</span></button>
 </aside>
 <div class="arcLinks"><nav class="dailyNav"><button id="leaders">${icon('cup')}<span>Leaderboard <small id="todayBest"></small></span></button><button id="yesterday">${icon('clock')} Yesterday</button><button id="goMissions">Missions ↓</button></nav><div class="arcLaunch"><button id="openRadar"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19"/><circle cx="22" cy="22" r="11"/><path d="M22 22L8 9M22 22l6-18M22 22l16 9M22 22L10 37"/><circle cx="16" cy="14" r="2.5"/><circle cx="32" cy="18" r="2.5"/></svg><span>Flight radar<small>Daily paths in 3D</small></span></button>
 <button id="openLog">${icon('book')}<span>My logbook<small>Career &amp; history</small></span></button></div>
 <button id="loggingInfo">All attempts saved · ${journal.enabled() ? 'Sharing anonymously' : 'Private on device'} · Settings</button></div>
 ${ops.board()}
 </div><footer><button id="install">↓ &nbsp; Install app</button><br>${a.name} · ${nation(a.country)} · Elev. ${a.elev} ft<br>Approximate runway data · UTC reset<br><a href="survey44.html?airport=${a.id}">3D airport survey</a> · <a href="credits.html">Map credits</a> · <a href="refresh.html">Update game</a><br><a href="privacy.html">Privacy</a> · <a href="support.html">Help &amp; support</a></footer>`,
    true,
  )
  $('.cover').onerror = function () {
    this.onerror = null
    this.src = 'm0.webp'
  }
  ops.bind()
  express.bind()
  $('#hudson42').onclick=()=>riverBrief42(page,launch,get)
  $('#emergency32').onclick = () => express.open('emergency')
  $('#energy27').onclick=()=>exam27.brief()
  $('#openRadar').onclick = () => hub()
  $('#openLog').onclick = () => hub('history')
  $('#loggingInfo').onclick = () => hub('history', { settings: true })
  if ($('#guided')) $('#guided').onclick = ops.lesson
  $('#pilots').onclick = () => pilotDesk(page, launch, get, save)
  function pickView(n) {
    airportView = n
    for (const button of document.querySelectorAll('[data-cam]'))
      button.setAttribute('aria-pressed', Number(button.dataset.cam) === n)
  }
  $('#cams').onclick = (e) => {
    if (!e.target.dataset.cam) return
    pickView(Number(e.target.dataset.cam))
    preview()
  }
  $('#outlook38').onclick=()=>{desk38();refresh38()}
  $('#map37').onclick = async e => {
    const control=e.currentTarget
    control.disabled=true
    try {
      const {briefing37,mount37}=await import('./chart37.js')
      if(!control.isConnected||main.hidden)return
      const current=daily()
      page(briefing37(current))
      endHub=mount37($('#brief37'),current,launch,home)
    }catch{
      control.disabled=false
      control.textContent='Map unavailable · Try again'
    }
  }
  $('#ramp').onclick = () => {
    pickView(9)
    const on = $('.feature').classList.toggle('tour')
    $('#ramp').textContent = on ? '← Challenge' : 'Airport cam'
    preview()
  }
  clock()
  const best = $('#todayBest')
  board(c.date).then((d) => {
    if (!(d.best>0)) best.textContent = 'No scores yet'
    else
      best.textContent =
        (d.local ? 'Local ' : 'Best ') + d.best + ' / 1000'
  })

  preview()
  $('#play').onclick = () => launch(daily())
  $('#deckPlay').onclick = () => launch({ ...daily(), pilotView: true })
  $('#realistic').onclick = () => practice('real')
  $('#install').onclick = installGame
  $('#install').hidden =
    matchMedia('(display-mode: standalone)').matches || !!navigator.standalone
  $('#full').onclick = () => practice('route')
  $('#depart').onclick = () => practice(true)
  $('#arrive').onclick = () => practice(false)
  $('#metro45').onclick = () => practice('city',daily().a)
  $('#leaders').onclick = () => leaders(0)
  $('#yesterday').onclick = () => leaders(-1)
  $('#practice').onclick = practice
}
function clock() {
  const el = $('#resetClock')
  if (el)
    el.textContent =
      'Resets in ' +
      new Date(86400000 - (Date.now() % 86400000)).toISOString().slice(11, 19)
}
setInterval(clock, 1000)
addEventListener('resize', preview)
setInterval(() => {
  if ($('#preview') && (current !== day() || custom38(day()))) {
    sync38()
  }
}, 15000)
let current = day()
async function sync38(){
  const date=day(),missing=custom38(date)
  await refresh38()
  if(day()!==date||main.hidden||!$('#preview'))return
  if(current!==date||(missing&&!custom38(date))){current=date;home()}
}
addEventListener('online',sync38)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&current!==day())sync38()})
function help() {
  page(`<h2>How to fly</h2><p>New to flying? Choose Guided landing on the home screen or Lagoon arrival in Missions. Daily challenges start about 70 seconds from touchdown. Let the jet descend at its trimmed speed. GS is ground speed. Cockpit instruments show bank, pitch and deviations from the approach path.</p>
 <h3>Low flight</h3><p>Watch for wind shifts over water, buildings and slopes. In the cockpit, XW shows crosswind, HW headwind and TW tailwind. Leave room for your wings when banking near buildings. A wall or roof strike ends the flight.</p>
 <h3>Carrier landing</h3><p>Fly the Kestrel F7 towards Resolute. Choose Daylight, Crosswind at dusk or Night storm. The hook starts down. Toggle it with HOOK or J. In Crosswind and Night storm, press Q or E for rudder or use the two RUD buttons. Hold Space or AIR BRK to slow down, then release. The air brake retracts at high thrust or near a stall. The deck runs at 24 kt, so follow the closure speed and height above deck. Aim for wire 3 and keep descending through touchdown at 145 kt. Do not flare. If you miss, set full thrust, then pull up to escape. A missed wire scores zero.</p>
 <h3>Roll control</h3><p>On a full carrier mission, choose Direct bank in Flight setup to fly without automatic course correction. Let go to level the wings and keep the new direction. Turn back to aim at the deck. Heading is relative to the landing lane. During a break turn, the arrow shows the ship’s bearing. Direct bank allows 210 seconds, Approach assist 120. Stay within 11.8 km and below 270 kt. In Approach assist, brief inputs help line up and a sustained command keeps turning.</p>
 <h3>Carrier qualifications</h3><p>Train in daylight, crosswind or a night storm. In Hook check, lower the hook before the gate and catch a wire. In Foul deck, add power and go around when the deck closes. In Bolter recovery, climb away after missing the wires. These are local training flights with separate personal bests.</p>
 <h3>Adjust the stick</h3><p>Open Controls to move or resize the joystick and tune how much it responds to small movements. You can change your layout while paused.</p>
 <h3>Takeoff</h3><p>Hold W or slide the throttle to full power. At ROTATE, hold ↓ or pull the stick down. Release gently after liftoff. Use S to reduce power. In Realistic mode, set half flaps (F) first, then full power. At 85% engine power release PARK (B). Hold the nose down until the rotation speed shown. Aim for 12° and raise the gear with G once climbing.</p><h3>1 &nbsp; Line up</h3><p>Drag the left stick sideways or tap ← → or A/D. Steer toward the centreline in short pulses. Release early as the turn takes time to settle. Follow the mint diamond until it centres. The amber tick predicts your position four seconds ahead. In manual practice you must counter-steer to align and correct the full crosswind. Wind arrows show drift. Daily mode helps point into wind and straightens in the flare. Advanced practice adds separate rudder control.</p>
 <h3>Gear and flaps</h3><p>Normal approaches start with the wheels up. Lower the gear early and confirm green DOWN. Emergency drills may preset the systems. Tap GEAR or press G to raise or lower the wheels. Wait for green DOWN before touchdown. Travel takes five seconds on transports and three on the fighter. The wheels lock on the ground. Tap FLAPS or press F to cycle through 0%, 50% and 100%. For a direct setting, hold FLAPS, slide to a percentage and release. Keys 4, 5 and 6 select these settings directly. More flap adds lift and drag. Use 50% for departure and 100% for landing. During a full flight, changing either lever returns time to 1× and overrides that automatic setting until you re-engage AP.</p>
 <h3>2 &nbsp; Follow the lights</h3><p>Two white and two red means on slope. More white means high, push up (↑). More red means low, pull down (↓). Use small taps. Match the REF speed under the airspeed gauge. Kite 90 uses 128 kt, Arc 320 uses 140 kt and Atlas 76F uses 152 kt. Realistic mode adjusts for weight. Bank and retracted flaps raise stall speed. Gusts change airspeed, ground speed and drift independently.</p>
 <h3>3 &nbsp; Flare and stop</h3><p>At 25 ft, pull back gently for a second. Aim for the wide blocks 300 m in. Over 750 ft/min can bounce, over 1,050 crashes. Slide the thrust lever fully down or hold S to reach 0% on landing. In assisted flight spoilers deploy automatically. Coast until BRAKE NOW, then hold Brake or Space for wheel brakes and reverse. If the release cue appears, let go until BRAKE NOW returns. Stop on magenta.</p><p>In Realistic mode arm SPLR (B) on approach, idle the throttle at 30 ft and flare. On the runway hold Brake or Space and select reverse (V) above 52 kt.</p>
 <h3>Sustained turns and stalls</h3><p>In this simulator, tap left or right for fine alignment. A sustained input keeps turning. Release to level on the new heading. Gate and drop missions provide more alignment help on release. In Realistic mode centre the stick to hold bank and counter-steer to level. In a developed stall, push up on the stick (↑) to lower the nose, reduce bank and add thrust. Give the jet time to regain speed before easing out of the descent. At low altitude there may be too little room to recover.</p>
<h3>Precision landings</h3><p>Choose Precision landings below the mission carousel. The cyan box marks where your first contact must happen. The gold stripe gives the most points. Stop at the magenta line. Your debrief shows the error for each limit.</p>
<h3>Pilot mode</h3><p>Choose a captain, then a mountain preset or your own airports. Tap the portrait or press P to switch pilots. Moving the stick or throttle takes manual control and restores 1×. Follow the runway and the approach lights down the valley.</p><h3>Radio · Arc Two Charlie Delta</h3><p>Listen for clearances and pilot readbacks. Pause and open ATC radio to review the conversation, change captions or switch to manual replies. Tap Transmit or Read back, or press K. Autopilot and fast forward handle replies automatically. These are scripted exchanges for the game.</p><h3>Sound and airport views</h3><p>Sound starts with your flight. Tap the speaker to mute or restore the engine, radio and spoken warnings. The game remembers this on your device. Open Airport cam and choose Inside for a moving view through the terminal. WebGL 2 is required for airport cameras.</p><h3>Thrust and stall recovery</h3><p>Power builds after the lever moves. Watch the actual engine percentage and the speed trend. Holding the nose up trades speed for height. At STALL RISK ease back pressure. At STALL lower the nose, level the wings and add power. Recover gently once airspeed builds. The height readout uses the terrain below the plane.</p><h3>Navigation and coaching</h3><p>Drag across the flight plan to compare planned altitude with approximate ground elevation along the route. Pause for a correction based on your current flight or to check the profile again. In realistic takeoffs, bring the pitch marker into the green band at 12°. Ease the stick and raise the gear once climbing.</p><p>Tap NAV or press N in any camera. Select Auto to cycle map ranges. In cockpit view tap a display, or press 1, 2 or 3 for a larger view. After a gate mission, use the replay markers to review each pass.</p><h3>Flight deck</h3><p>Drag the yoke to bank and pitch, or move the twin thrust levers vertically. Tap a display to enlarge it and tap again to close it. Left display shows attitude, speed and altitude. Middle shows the runway and your track. Right shows engine and landing configuration. Use the outer BRT knobs for lighting and inner knobs for map range. Tap the gear or flap handles or use their HUD buttons. Drag the windshield to look around. Pause and choose Raise seat or press U for a clearer view of the approach.</p><h3>Camera and pause</h3><p>Drag the sky to orbit. Tap the camera label or C to switch views. Press Esc or Ⅱ to pause. R restarts. Press H to hide or restore the stick. Thrust stays visible and the wheel brake appears on the ground. Flight paths start private. To share simulated paths and mission scores on Flight radar, turn on sharing in My logbook. Weekly and monthly standings list successful public runs. My logbook saves all attempts on this device. Each score uses a separate receipt.</p>
 <div class="actions"><button id="practice">Practice</button><button id="play">Fly daily</button></div>`)
  $('#practice').onclick = practice
  $('#play').onclick = () => launch(daily())
}
function practice(departure = false, field44) {
  const realistic = departure === 'real'
  const full = departure === 'route'
  const explore = departure === 'city'
  departure = departure === true
  const opts = (items) => items.map((x) => `<option>${x}</option>`).join('')
  page(`<h2>Free flight</h2><p>Practice · unranked</p><form><label>Flight mode<select id="operation"><option>Landing</option><option>Takeoff</option><option>Full flight</option><option>City flight · 3D</option></select></label><label id="passHeight46" hidden>Starting view<select id="cityPass46"><option>Low pass · close to rooftops</option><option>Panorama · above the skyline</option></select></label><p id="brief"></p><label>Aircraft<select id="craft">${fleetOptions()}</select></label><div id="aircraft32"></div><label>Airport<select id="airport">${ports.map((a, i) => `<option value="${i}">${a.id} · ${a.city} · RWY ${a.rwy}</option>`).join('')}</select></label>
 <label id="valley50" hidden>Leh arrival<select id="entry50"><option value="guided">Valley turn · guide rings</option><option value="visual">Valley turn · no rings</option><option value="survey">Mapped valley · no red roof</option><option value="straight">Short final · straight in</option></select></label>
 <details id="route54" hidden><summary>Preview the valley turn</summary><canvas hidden role="img" aria-label="The game route crosses the valley, turns left, then lines up with runway 07." style="display:block;width:100%;max-width:680px;height:auto;border-radius:10px"></canvas><small>Loading route…</small></details>
 <section id="planner" hidden><label>Destination<select id="dest"></select></label>
 <div id="planProfile"></div><div id="itinerary"></div><label>Weather source<select id="source"><option>Live · Open-Meteo</option><option>Manual weather</option></select></label><p id="sourceInfo">Current surface and upper winds along the route via Open-Meteo. Refreshes every 15 minutes. Manual conditions apply if offline. City markers use GeoNames. Elevation uses Mapzen Terrain Tiles and colors use Natural Earth.</p><label>Autopilot<select id="pilot"><option>On · takeoff through braking</option><option>Off · fly by hand</option></select></label></section>
 <label>Crosswind in kt (negative pushes left)<input id="wind" type="number" min="-25" max="25" value="0" required></label>
 <label>Headwind in kt<input id="head" type="number" min="0" max="15" value="0" required></label>
 <label>Light<select id="light">${opts(['Day', 'Dusk', 'Night', 'Dawn'])}</select></label>
 <label>Visibility<select id="weather">${opts(['Clear', 'Haze', 'Fog', 'Rain', 'Storm'])}</select></label>
 <label>Surface<select id="wet">${opts(['Dry', 'Wet'])}</select></label>
 <label>Flight controls<select id="manual"><option>Assisted · alignment and crosswind</option><option>Advanced · manual bank, rudder, flaps and gear</option><option>Advanced · gear up and half flaps</option><option>Realistic · manual procedures</option></select></label>
 <section id="perf" hidden><div class="tag">Performance setup</div>
 <label>Gross mass (% of nominal)<input type="number" id="loadPct" value="100" min="85" max="115" required></label>
 <label>Field temperature (°C)<input type="number" id="temp" value="15" min="-20" max="48" required></label>
 <label>Sea-level pressure (hPa)<input type="number" id="qnh" value="1013" min="950" max="1050" required></label><div id="perfCard"></div></section>
 <label>Gusts<select id="gusts"><option>Natural</option><option>Steady wind</option><option>Strong turbulence</option><option>Wind shear on short final</option></select></label>
 <p id="advancedHint">Advanced mode holds your new heading after a turn. Use Q/E or the rudder buttons to align. G moves the gear over 5 seconds. F cycles flaps. Lower the gear and select full flaps before landing.</p>
 <label>Starting camera<select id="seat"><option>Chase</option><option>Cockpit</option></select></label>
 <button class="primary">Start practice</button></form>`)
  $('#craft').selectedIndex = get('craft6') || 0
  const mode = $('#operation')
  const preview = $('#route54')
  preview.ontoggle = async () => {
    if(!preview.open || preview.hidden)return
    const entry=preview.dataset.entry
    const airport=practiceAirport54(ports[$('#airport').value])
    try{
      const {valleyMap54}=await import('./valleyMap54.js')
      if(preview.open&&preview.dataset.entry===entry)await valleyMap54(preview,airport,entry)
    }catch{preview.querySelector('small').textContent='Map unavailable. Follow the briefing above.'}
  }
  const sim = () => $('#manual').selectedIndex === 3
  const config = () => ({
    a: ports[$('#airport').value],
    aircraft: $('#craft').selectedIndex,
    load: +$('#loadPct').value,
    temp: +$('#temp').value,
    qnh: +$('#qnh').value,
  })
  function compute() {
    const cfg = config(),
      d = data(cfg)
    if (sim()) $('#aircraft32').innerHTML = flightCard(cfg.aircraft, Number.isFinite(d.vr) && d.vr > 0 ? d : null)
    $('#perfCard').innerHTML = Array.from(
      document.querySelectorAll('#perf input'),
    ).every((i) => i.validity.valid)
      ? `<b>${(d.mass / 1000).toFixed(1)} t &nbsp; · &nbsp; Density altitude ${Math.round(d.da)} ft</b><br>VR ${Math.round(d.vr)} kt &nbsp; / &nbsp; VREF ${Math.round(d.ref)} kt<br>RWY ${cfg.a.rwy} &nbsp; · &nbsp; ${cfg.a.len} m`
      : 'Check performance inputs'
  }
  $('form').addEventListener('input', compute)
  $('#manual').onchange = () => {
    if (sim()) {
      $('#seat').selectedIndex = 1
    }
    mode.onchange()
  }
  if (realistic) {
    $('#manual').selectedIndex = 3
    $('#seat').selectedIndex = 1
    $('#gusts').selectedIndex = 1
  }

  mode.selectedIndex = explore ? 3 : full ? 2 : departure ? 1 : 0
  const from = $('#airport'),
    to = $('#dest')
  if(field44 && ports.includes(field44))from.value=String(ports.indexOf(field44))
  to.innerHTML = from.innerHTML
  to.selectedIndex = 1
  function update() {
    const a = ports[from.value]
    for (const o of to.options) o.disabled = o.value === from.value
    if (from.value === to.value)
      to.selectedIndex = (from.selectedIndex + 1) % ports.length
    const r = plan(a, ports[to.value])
    if (mode.selectedIndex === 2) routeStrip($('#planProfile'), r)
    const minutes = Math.round(r.km / 14 + 18)
    $('#itinerary').innerHTML =
      '<b>' +
      a.city +
      ' → ' +
      r.to.city +
      '</b> · About ' +
      Math.floor(minutes / 60) +
      'h ' +
      (minutes % 60) +
      'm at 1×'
  }
  from.onchange = () => { update(); mode.onchange() }
  to.onchange = update
  $('#entry50').onchange = () => mode.onchange()
  update()
  if (full) $('#seat').selectedIndex = 1
  $('#source').onchange = () => {
    const live = mode.selectedIndex === 2 && !$('#source').selectedIndex
    $('#sourceInfo').hidden = !live
    for (const id of ['wind', 'head', 'weather', 'wet', 'gusts'])
      $('#' + id).closest('label').hidden = live
  }
  $('#craft').onchange = () => mode.onchange()
  mode.onchange = () => {
    $('#source').onchange()
    const trip = mode.selectedIndex === 2, city = mode.selectedIndex===3,
      take = mode.selectedIndex === 1 || trip
    $('#planner').hidden = !trip
    $('#passHeight46').hidden=!city
    if (trip && !$('#planProfile').firstChild) update()
    $('#manual').closest('label').hidden = trip||city
    mode.options[2].textContent = sim()
      ? 'Full flight · standard model'
      : 'Full flight'
    if (trip||city) $('#manual').selectedIndex = 0
    const index = $('#craft').selectedIndex, jet = airframe({aircraft:index})
    if (!sim()) $('#aircraft32').innerHTML = flightCard(index)
    $('#brief').textContent = trip
      ? 'Choose your departure for a real-distance great-circle flight. Cruise follows mapped elevations and city locations.'
      : take
        ? 'Set 100% thrust. Stay centred, then pull back at ROTATE and release after liftoff. Climb to 500 ft. Assisted mode retracts the gear.'
        : 'Lower GEAR, slide thrust to idle on touchdown. Join the 3° glide path at ' + jet.ref + ' kt, flare at 25 ft and brake for the magenta line.'
    $('#advancedHint').textContent = trip
      ? 'AP or P toggles automatic flight. Move the stick to take over. Tap NAV for the route. Tap 1× for 4× or 10×. With AP on, 60×, 300× and 1200× run during cruise. Airport operations stay at 10× or below. The rightmost panel knob switches AP. SET KT cycles the cruise target. Gear and flaps are automatic until you override GEAR (G) or FLAPS (F). An M marks your selection. Set full power and pull at ' + jet.vr + ' kt, then follow the altitude and speed cues.'
      : take
        ? 'Start with half flaps. In Advanced, raise the gear with G after liftoff. Use Q/E for rudder or the cockpit controls.'
        : 'Advanced mode holds your turn heading. Use Q/E for rudder, G for gear and F for flaps. Extend the gear and select full flaps before landing.'
    $('#perf').hidden = !sim()
    for (const el of document.querySelectorAll('#perf input'))
      el.disabled = !sim()
    $('h2').textContent = sim() ? 'Realistic mode' : 'Free flight'
    if (sim()) {
      compute()
      $('#brief').textContent = take
        ? matchMedia('(pointer:coarse)').matches
          ? 'Tap FLAPS once for 50%. Slide the throttle to full. At 85% engine power release PARK. At VR pull the stick down and ease toward 12°. Tap GEAR as you climb.'
          : 'Set 50% flaps (F). Hold W for full thrust. At 85% engine power release PARK (B). At VR hold ↓ to lift off. Ease toward 12° and raise gear (G) in the climb.'
        : 'Lower gear (G) on final. Arm SPLR (B), ease thrust to idle at 30 ft and flare with a short pull. After touchdown select reverse (V) and hold Brake or Space.'
      $('#advancedHint').textContent =
        'In the air the stick changes pitch and bank rates. Centre it to hold attitude. Counter-steer to level the wings. Use Q/E for rudder. Watch angle of attack (α) and load in g. Fictional aircraft for play only.'
    }
    if (matchMedia('(pointer:coarse)').matches) {
      const directions = $('#advancedHint')
      directions.textContent = trip
        ? 'Tap AP for automatic flight, NAV for the map or 1× to speed up. Drag the stick to take over. Tap GEAR or FLAPS to take manual control of that lever. M means manual. Re-engage AP to restore both. For manual departure use full thrust and pull at ' + jet.vr + ' kt.'
        : sim()
          ? 'The stick controls how fast the nose and wings move. Centre to hold your attitude. Bank the other way to level. Use the RUD buttons to align. Watch angle of attack and g load.'
          : take
            ? 'Set FLAPS to 50%. In Advanced, tap GEAR to retract the wheels once climbing. Hold a RUD button to steer.'
            : 'Drag left or right to bank. Start with a short nudge. Tap GEAR for green DOWN. Slide thrust to 0% on landing. If needed, hold FLAPS and slide to 100%. In Advanced, use the RUD buttons to straighten before landing.'
      if (sim() && !take && !trip)
        $('#brief').textContent = 'Tap GEAR to lower. Tap SPLR to arm the spoilers. At 30 ft slide thrust to idle and pull down briefly to flare. After touchdown tap REV and hold BRAKE until stopped.'
    }
    if(city){
      $('h2').textContent='3D city flight'
      $('#brief').textContent='Fly through the city or follow the bearing back to final. Watch for towers as you turn. This flight is unranked.'
      $('#advancedHint').textContent='Centre the stick to level the wings. Leave the thrust at its starting setting for cruise. For landing, slow down, extend the flaps and lower the gear. City buildings use OpenStreetMap outlines with estimated heights.'
    }
    const valley = mode.selectedIndex===0 && ports[from.value].id==='IXL'
    const entry = $('#entry50').value
    $('#valley50').hidden = !valley
    const leh = ports.findIndex(p=>p.id==='IXL')
    if(leh>=0)from.options[leh].textContent='IXL · Leh · RWY '+(mode.selectedIndex===0?'07':ports[leh].rwy)
    preview.hidden = !valley || entry==='straight'
    if(preview.hidden)preview.open=false
    if(preview.dataset.entry!==entry){
      preview.dataset.entry=entry
      preview.querySelector('canvas').hidden=true
      if(preview.open)preview.ontoggle()
    }
    if(valley && entry!=='straight'){
      const path = entry==='guided'?'Follow the rings into the valley. Amber rings mark the left turn.':'Follow the valley toward the red roof without guide rings.'
      $('#brief').textContent = entry==='survey'
        ? 'Cross the river valley, then bank left toward runway 07. Watch the turn distance on the HUD. This practice route has no guide rings or red roof.'
        : path+' Turn left before the red roof to join runway 07. The roof and turn are game cues.'
      const controls = sim() ? 'Use opposite stick to level the wings on final.' : 'Centre the stick to level the wings on final.'
      const guide = entry==='guided' ? 'Missing a ring carries no penalty.' : 'Use the runway lights to line up.'
      $('#advancedHint').textContent = 'Start about '+(entry==='survey'?'7.4':'7.9')+' km out. Lower the gear and check for full flaps. '+controls+' '+guide
    }
    $('#manual').options[2].disabled = take
    if (take && $('#manual').selectedIndex === 2) $('#manual').selectedIndex = 1
    $('#gusts').options[3].disabled = take
    if (take && $('#gusts').selectedIndex === 3) $('#gusts').selectedIndex = 0
    $('form button').textContent = city ? 'Fly over city' : trip
      ? 'Start full flight'
      : take
        ? 'Start takeoff'
        : 'Start landing'
  }
  mode.onchange()
  $('form').onsubmit = (e) => {
    e.preventDefault()
    save('craft6', $('#craft').selectedIndex)
    const airport = ports[$('#airport').value]
    const a = mode.selectedIndex===0 ? practiceAirport54(airport) : airport
    launch({
      ...daily(),
      practice: true,
      real: sim(),
      ...(sim() ? config() : {}),
      aircraft: $('#craft').selectedIndex,
      takeoff: mode.selectedIndex === 1 || mode.selectedIndex === 2,
      ...(a.id==='IXL'&&mode.selectedIndex===0?{leh50:$('#entry50').value}:{}),
      city45: mode.selectedIndex === 3,
      cityPass46: mode.selectedIndex===3&&!$('#cityPass46').selectedIndex,
      route: mode.selectedIndex === 2 ? plan(a, ports[to.value]) : null,
      live: mode.selectedIndex === 2 && !$('#source').selectedIndex,
      autopilot: $('#pilot').selectedIndex === 0,
      pilotView: $('#seat').selectedIndex === 1,
      manual: $('#manual').selectedIndex > 0,
      early: $('#manual').selectedIndex === 2,
      gust: [$('#weather').value === 'Storm' ? 4.7 : undefined, 0, 5.2, 1.9][
        $('#gusts').selectedIndex
      ],
      shear: $('#gusts').selectedIndex === 3,
      a,
      time: $('#light').value,
      vis: $('#weather').value,
      wet:
        $('#wet').value === 'Wet' ||
        ['Rain', 'Storm'].includes($('#weather').value),
      objective: 0,
      cross: +$('#wind').value,
      head: +$('#head').value,
      hard: false,
      target: Math.min(1600, a.len - 180),
    })
  }
}
async function launch(c) {
  // Uniform default for daily flights, practice, diversions and deck
  // launches, including briefings which have no camera picker.
  let finish42=$('#erosion42')?.value
  if(!finish42)try{finish42=localStorage.getItem('arc.erosion42')}catch{}
  let finish49=$('#finish49')?.value
  if(!finish49)try{finish49=localStorage.getItem('arc.finish49')}catch{}
  c={...c,finish49:finish49||'coated',online45:$('#online45')?.value==='extend',erosion42:finish42 ? finish42!=='off' : c.erosion42!==false}
  if(!c.practice&&c.date&&custom38(c.date)&&c.seed===daily(c.date,0).seed)
    c={...c,practice:true}
  stopBriefRadio()
  stopCheck35()
  if (main.hidden || main.inert) return
  // Open audio on the same tap, even though graphics load asynchronously.
  if (controls) controls.initSound()
  else {
    let muted = false
    try {
      muted = localStorage.getItem('arc-audio') === 'off'
    } catch {}
    if (!muted)
      try {
        context ??= audio35()
        context.resume().catch(() => {})
      } catch {}
  }
  if(context&&context.state!=='closed'){
    try{
      if(localStorage.getItem('arc-audio')!=='off'&&localStorage.getItem('arc-atc')!=='off')
        prime35(context,c)
    }catch{}
  }
  const loader = $('#loading')
  loader.style.fontFamily = 'var(--menu)'
  loader.querySelector('b').style.fontFamily = 'var(--title)'
  loader.querySelector('b').style.textTransform = 'none'
  // The first load can span several seconds. A pilot may already be holding
  // power as we hand over. Do not replay keys released during loading.
  const held = {}
  const handoff = new AbortController()
  const listen = (name, fn) =>
    window.addEventListener(name, fn, { signal: handoff.signal })
  const hint = document.createElement('small')
  hint.hidden = true
  loader.querySelector('div').append(hint)
  function holdPower(e) {
    if (e.code !== 'KeyW' && e.code !== 'KeyS') return
    const down = e.type === 'keydown'
    if (down && (e.metaKey || e.ctrlKey || e.altKey || e.repeat)) return
    held[e.code] = down
    hint.hidden = !!held.KeyW === !!held.KeyS
    hint.textContent = held.KeyW
      ? 'W held · Power up when ready'
      : 'S held · Power down when ready'
  }
  listen('keydown', holdPower)
  listen('keyup', holdPower)
  listen('blur', () => {
    held.KeyW = held.KeyS = false
    hint.hidden = true
  })
  const locationName = c.hudson ? 'NEW YORK · HUDSON RIVER' : c.carrier ? 'Kestrel F7 · CV7' : c.route
    ? c.route.from.id + ' → ' + c.route.to.id
    : c.a.id + ' · RWY ' + c.a.rwy
  loader.querySelector('small').textContent = locationName
  const port = c.route?.from || c.a
  const light =
    c.time === 'Night' ? 'Night' : /Dusk|Dawn/.test(c.time) ? 'Dusk' : 'Day'
  loader.style.setProperty(
    '--flight-poster',
    c.hudson ? 'url("./hudson42.webp")' : c.carrier ? 'url("/m' + c.mission.index + '.webp")' : 'url("/cover-' + port.id + '-' + light + '.webp")',
  )
  loader.querySelector('b').textContent = c.city45 ? c.a.city+' · City flight' : c.hudson ? 'Hudson Magic' : c.route
    ? c.route.from.city + ' → ' + c.route.to.city
    : port.city + (c.takeoff ? ' departure' : ' approach')
  loader.querySelector('span').textContent = c.live
    ? 'Loading terrain and checking weather…'
    : c.takeoff
      ? 'Runway and aircraft checks…'
      : 'Loading approach scenery…'
  loader.hidden = false
  main.inert = true
  cancelAnimationFrame(camFrame)
  previewRequest++
  try {
    let preset = 'auto'
    try {
      preset = localStorage.getItem('arc.renderMode') || 'auto'
      if((preset==='uhd'||preset==='balanced') && !$('#renderMode').querySelector('[value="uhd"]')) preset='auto'
    } catch {}
    // Overlap large image decodes with the airport download, before
    // pilots see a moving scene. Offline fallbacks can start immediately.
    const surfaces52 = import('./surface15.js').then(m=>m.flightSheets52(c,preset)).catch(()=>{})
    const gameModules = Promise.all([
      import('./render.js'),
      import('./controls.js'),
    ])
    if(c.hudson){
      loader.querySelector('span').textContent='Building the river and skyline…'
      const [,scene] = await Promise.all([gameModules,import('./hudsonScene42.js'),
        import('./sky14.js').then(m=>Promise.race([m.skyFor(c),new Promise(ok=>setTimeout(ok,1100))]))])
      c.riverScene=scene.riverScene
    } else if (c.carrier) {
      loader.querySelector('span').textContent = 'Preparing the fighter and flight deck…'
      await gameModules
    } else await Promise.all([
      gameModules,
      import('./optics16.js').then((m) =>
        Promise.race([
          m.preparePavement(),
          new Promise((resolve) => setTimeout(resolve, 410)),
        ]),
      ),
      import('./surface15.js').then((m) =>
        Promise.race([
          m.prepareTerrain?.(c,preset) ?? m.groundReady,
          new Promise((resolve) => setTimeout(resolve, 410)),
        ]),
      ),
      import('./sky14.js').then((m) =>
        Promise.race([
          m.skyFor(c),
          new Promise((resolve) => setTimeout(resolve, 480)),
        ]),
      ),
      (async () => {
        if (c.route) {
          const r = c.route
          ;[r.originGeo, r.destGeo] = await Promise.all([
            loadSite(r.from),
            loadSite(r.to),
            prepare(r),
            refreshWeather(c),
          ])
        } else c.geo = await loadSite(c.a)
      })(),
    ])
    const modules = await gameModules
    // A cold 4K decode can finish after the generic loading budget. Wait
    // for the requested Leh material before compiling its shader, with a
    // bounded fallback for offline or data-saver play.
    const surfaceBudget = c.a.id==='IXL' && c.erosion42!==false
      ? (preset==='uhd'||preset==='balanced' ? 6000 : 3400) : 1100
    await Promise.race([surfaces52,new Promise(resolve=>setTimeout(resolve,surfaceBudget))])
    draw = modules[0].draw
    loader.querySelector('span').textContent =
      'Setting up the aircraft and lights…'
    if (c.route) initRoute(c)
    await modules[0].prepareFlight(c, start(c), preset, () => {
      loader.querySelector('span').textContent = c.hudson ? 'Preparing water reflections…' : c.carrier ? 'Checking the arresting wires…' : 'Preparing the runway view…'
    })
    if (!controls) {
      controls = modules[1]
      controls.initSound(context)
    }
  } catch (e) {
    console.warn('Flight loading', e)
    loader.hidden = true
    page(
      c.hudson ? '<h2>River view unavailable</h2><p>This mission needs WebGL 2. Try the game in Chrome or Safari with graphics acceleration enabled.</p><button id="again" class="primary">Retry flight</button>' : c.carrier ? '<h2>Carrier unavailable</h2><p>This mission needs WebGL 2. Try Chrome or Safari with graphics acceleration enabled.</p><button id="again" class="primary">Retry flight</button>' : '<h2>Flight data unavailable</h2><p>Check your connection, then try this flight again.</p><button id="again" class="primary">Retry flight</button>',
    )
    $('#again').onclick = () => launch(c)
    return
  } finally {
    handoff.abort()
    hint.remove()
    main.inert = false
  }
  // After first entry, give daily play the primary position on return.
  save('flown20', true)
  if (c.flareDrill) {
    // Keep drill outcomes in the log without ranking them.
    const retry = (power) => {
      main.hidden = true
      controls.fly(c, home, (f) => ops.flareResult(c, f, () => retry()), journal, power)
    }
    return retry(held)
  }
  main.hidden = true
  controls.fly(
    c,
    home,
    (f, tape) => {
      const outcome = c.hudson ? riverResult42(page,launch,get,save,(c,t)=>replay(c,t,draw),c,f,tape) : c.check32 ? exam32.result(c,f,tape) : c.sortie?.id==='energy' ? exam27.result(c,f,tape) : c.sortie ? express.result(c,f,tape) : c.real
        ? simResult(c, f, tape)
        : c.mission
          ? ops.result(c, f, tape)
          : c.route
            ? tripResult(c, f, tape)
            : c.takeoff
              ? departureResult(c, f, tape)
              : result(c, measure(f), tape, f)
      if (c.mission && !c.deckDrill) {
        const scoreButton = document.createElement('button')
        scoreButton.className = 'missionPoints'
        scoreButton.textContent =
          (f.logScore ?? 0) + (journal.enabled() ? ' pts · Mission ranking' : ' pts on device · View rankings') + '\u00a0→'
        scoreButton.onclick = () =>
          hub('rank', { mission: c.mission.index, period: 'all' })
        $('.outcome')?.append(scoreButton)
      }
      if ((c.sortie || c.mission) && !c.deckDrill && f.run34 && main.querySelector('article')) {
        const panel=document.createElement('div')
        panel.className='runResult34'
        main.querySelector('article').append(panel)
        submission(panel,f)
      }
      const replayButton = $('#review')
      if (
        replayButton &&
        tape.length > 10 &&
        typeof HTMLDialogElement !== 'undefined'
      ) {
        const inspect = document.createElement('button')
        inspect.id = 'flightData'
        inspect.textContent = 'Flight data'
        inspect.onclick = () =>
          openTrace(c, tape, (index) => replay(c, tape, draw, index))
        replayButton.after(inspect)
      }
      return outcome
    },
    journal,
    held,
  )
}
function simResult(c, f, tape) {
  const rotation = tape.find((s) => s.rolling && s.pitch >= 1)
  const actual = rotation ? Math.round(rotation.v) : null
  const d = f.perf,
    m = f.contact
  page(`<div class="tag">Realistic · ${c.a.id} · ${(d.mass / 1000).toFixed(1)} t</div><h2>${f.crash || (c.takeoff ? 'Climb complete' : 'Full stop')}</h2>
 <p>Logbook · ${f.logScore} / 1,000</p><p>Density altitude ${Math.round(d.da)} ft · ${c.temp} °C · ${c.qnh} hPa</p>
 ${facts(
   c.takeoff
     ? [
         ['Ground roll', Math.round((f.liftoff || f.z) - 38) + ' m'],
         [
           'Rotate / target',
           (actual ?? '—') + ' / ' + Math.round(d.vr) + ' kt',
         ],
         ['Airspeed', Math.round(f.v) + ' kt'],
         ['Height', Math.round(f.h * 3.28) + ' ft'],
       ]
     : [
         ['VREF', Math.round(d.ref) + ' kt'],
         ['Touchdown', m ? Math.round(m.speed) + ' kt' : '—'],
         ['Sink', m ? Math.round(m.sink) + ' fpm' : '—'],
         ['Rollout', m ? Math.round(f.z - m.td) + ' m' : '—'],
       ],
 )}
 ${flightReview(c, f, tape)}
 <div class="actions"><button id="review">Flight replay</button><button id="again">Try again</button><button id="other">Setup</button></div>`)
  $('#review').onclick = () => replay(c, tape, draw)
  $('#again').onclick = () => launch(c)
  $('#other').onclick = () => practice('real')
}
function tripResult(c, f, tape) {
  const r = c.route
  page(`<div class="tag">${c.captain != null ? 'Pilot mode' : 'Full flight'} · ${r.from.id} → ${r.to.id}</div><h2>${f.crash || 'Flight complete'}</h2>
 ${c.captain != null ? `<div class="captainResult">${portrait(c.captain)}<b>Captain ${pilots[c.captain]}</b></div>` : ''}<p>${r.from.city} to ${r.to.city} · RWY ${r.to.rwy}</p><p>Logbook · ${f.logScore} / 1,000</p>
 ${facts([
   ['Distance', (Math.min(f.s || 0, r.length) / 1000).toFixed(1) + ' km'],
   [
     'Flight time',
     Math.floor(f.t / 3600) +
       'h ' +
       (Math.floor(f.t / 60) % 60) +
       'm ' +
       Math.floor(f.t % 60) +
       's',
   ],
   ['Ground roll', Math.round((f.liftoff || f.z) - 38) + ' m'],
   ['Touchdown', f.contact ? Math.round(f.contact.sink) + ' fpm' : '—'],
   [
     'Centreline',
     f.contact ? Math.abs(f.contact.offset).toFixed(1) + ' m' : '—',
   ],
   ['Stop', f.ground ? Math.round(f.z) + ' m' : '—'],
   ['Autopilot', Math.round(((f.autoTime || 0) / f.t) * 100) + '%'],
 ])}
 <p>${f.crash ? 'Try engaging AP earlier to establish the approach.' : 'Stopped on runway ' + r.to.rwy + ' at ' + r.to.name + '.'} Free flights are unranked.</p>
 ${!f.ap && f.contact ? flightReview(c, f, tape) : ''}
 <div class="actions"><button id="again">Fly again</button><button id="other">New route</button>${f.contact ? '<button id="review">Landing replay</button>' : ''}</div>`)
  $('#again').onclick = () => launch(c)
  $('#other').onclick = () =>
    c.captain != null ? pilotDesk(page, launch, get, save) : practice('route')
  if (f.contact) $('#review').onclick = () => replay(c, tape, draw)
}
function departureResult(c, f, tape) {
  page(`<div class="tag">Takeoff · ${c.a.id} · RWY ${c.a.rwy}</div><h2>${f.crash || 'Climb complete'}</h2>
 <p>${c.a.city} · ${c.time} · ${c.vis}</p><p>Logbook · ${f.logScore} / 1,000</p>
 ${facts([
   ['Ground roll', Math.round((f.liftoff || f.z) - 38) + ' m'],
   ['Altitude', Math.round(Math.max(0, f.h) * 3.28084) + ' ft'],
   ['Airspeed', Math.round(f.v) + ' kt'],
   ['Elapsed', f.t.toFixed(1) + ' s'],
 ])}
 ${flightReview(c, f, tape)}
 <div class="actions"><button id="review">Flight replay</button><button id="again">Try again</button><button id="other">Free flight</button></div>`)
  $('#review').onclick = () => replay(c, tape, draw)
  $('#again').onclick = () => launch(c)
  $('#other').onclick = () => practice(true)
}
function board(date,group='runs',sort='total'){
  return journal.query({date,mission:'daily-'+daily(date).a.id,
    ...(group==='country'?{group,sort}:group==='name'?{group}:{})})
}
function leaders(offset,group='runs',sort='total') {
  const date = day(offset),
    c = daily(date)
  page(
    `<div class="tag">${date} · ${c.a.city}</div><h2>${offset ? 'Yesterday’s recap' : 'Leaderboard'}</h2>
 <div class="moreBoards dailyLinks40"><button id="expandBoard" aria-label="Weekly, monthly and all-time rankings">Periods</button><button id="missionBoard" aria-label="Mission rankings">Missions</button><button id="radarDay" aria-label="All flights in 3D radar">3D radar</button></div>
 <div id="rankSwitch40">${rankingControls40(group,sort)}</div>
 <div id="table" aria-live="polite">Loading…</div>`,
  )
  $('#expandBoard').onclick = () => hub('rank', { date, period: 'week', mission: 'daily', group,sort })
  $('#missionBoard').onclick = () =>
    hub('rank', { date, period: 'all', mission: 0, group,sort })
  $('#radarDay').onclick = () => hub('radar', { date })
  const el=$('#table')
  let generation=0
  async function refresh(next,order){
    const n=++generation
    group=next;sort=order
    el.textContent='Loading…'
    const d=await board(date,group,sort)
    if(n!==generation||!el.isConnected)return
    renderRankings40(el,d,c,offset,group,sort)
  }
  bindRankings40($('#rankSwitch40'),refresh)
  return refresh(group,sort)
}
function renderRankings40(el,d,c,offset,group,sort){
  const {date}=c
  const title=rankingTitle40(group,sort,d.local)
  const label=r=>group==='country'?nation(r.country):(r.country?flag(r.country)+' ':'')+r.name
  if (d.error) {
    el.textContent = d.error
    return
  }
  el.innerHTML = `<p class="source40">${d.local ? journal.localOnly?'This device only':'Offline · Showing this device' : 'Shared daily attempts'} · ${d.abandoned} no result · ${d.failure} failed objectives</p>
 ${facts([
   ['Attempts', d.attempts],
   ['Safe', d.success],
   ['Crashes', d.crash],
   ['Best', d.best>0?d.best:'—'],
 ])}
 ${standings40(d,{group,sort,esc,flag,nation})}
 <div class="actions"><button id="switch">${offset ? 'Today' : 'Yesterday'}</button><button id="copy">Share recap</button><button id="poster">Save recap PNG</button></div>`
  el.querySelector('#poster').onclick = () => {
    const img = document.createElement('canvas')
    img.width = 1080
    img.height = 1350
    const g = img.getContext('2d')
    g.fillStyle = '#102237'
    g.fillRect(0, 0, 1080, 1350)
    const line = (s, x, y, size, col = '#f6fbff', limit = 940) => {
      g.fillStyle = col
      g.font = 'bold ' + size + 'px system-ui'
      g.fillText(s, x, y, limit)
    }
    line(
      'FINAL ARC   /   ' + date + '   /   ' + (d.local ? 'LOCAL' : 'GLOBAL'),
      70,
      115,
      42,
      '#69e5d5',
    )
    line(c.a.city + ' · ' + c.a.id, 70, 255, 100)
    line(goals[c.objective], 70, 345, 46)
    line(String(d.best ?? '—'), 70, 545, 160, '#ff7744')
    line('BEST SCORE', 70, 610, 36)
    line(d.attempts + ' attempts   /   ' + d.abandoned + ' no result', 70, 745, 51)
    line(
      d.success + ' safe   /   ' + d.crash + ' crashes',
      70,
      820,
      51,
    )
    line(d.rows.length?title.toUpperCase():'NO RANKED SCORES', 70, 950, 39, '#69e5d5')
    d.rows.slice(0, 3).forEach((r, i) => {
      line(
        '#' + (i + 1) + '  ' + label(r),
        70,
        1040 + i * 95,
        54,
        'white',
        680,
      )
      line(metric40(r,group,sort), 785, 1040 + i * 95, 55, '#ffbc8e',230)
    })
    download(img, 'Recap-' + date + '.png')
  }
  el.querySelector('#switch').onclick = () => leaders(offset ? 0 : -1,group,sort)
  el.querySelector('#copy').onclick = () =>
    share(
      `Final Arc · ${date} · ${c.a.city} · ${d.local ? 'Local' : 'Global'}\n${d.abandoned} no result · ${d.attempts} attempts · ${d.success} safe · ${d.crash} crashes\n${d.rows.length?title:'No ranked scores'}\n${d.rows
        .slice(0, 3)
        .map((r, i) => `#${i + 1} ${label(r)} — ${metric40(r,group,sort)}`)
        .join('\n')}`,
    )
}
function download(img, name) {
  const link = document.createElement('a')
  link.download = name
  link.href = img.toDataURL()
  link.click()
}
async function share(text) {
  text += '\n' + location.origin
  try {
    if (navigator.share) return await navigator.share({ text })
  } catch (e) {
    if (e.name === 'AbortError') return
  }
  try {
    await navigator.clipboard.writeText(text)
    alert('Copied to clipboard')
  } catch {
    prompt('Copy your result', text)
  }
}
function result(c, m, tape, f) {
  const { score, parts } = grade(c, m),
    round = Math.round
  let rank = 'Unranked'
  const focus = landingFocus(c,tape)
  page(`<section class="landing27">
 <div class="tag">${c.practice ? 'Practice' : c.date} · ${c.a.city} · ${c.a.id}</div>
 <div class="finish27"><h2>${m.crash || (m.sink > 750 ? 'Bounced landing' : m.sink > 550 ? 'Firm landing' : 'Safe landing')}</h2>
 <div class="score">${score}<em> / 1,000</em></div></div>
 ${focus ? `<div class="tip27"><small>${focus.fact} · ${focus.label} at ${tape[focus.index].t.toFixed(1)} s</small><strong>${focus.action}</strong></div>` : ''}
 <div class="actions"><button class="primary" id="again">Try again</button><button id="review" aria-label="${focus ? 'Replay '+focus.label+' at '+tape[focus.index].t.toFixed(1)+' seconds' : 'Flight replay'}">▶ Replay</button></div>
 </section>
 ${m.td == null ? '' : `<p>${round(m.speed)} kt · ${round(m.td)} m in · ${Math.abs(m.offset).toFixed(1)} m ${m.offset < 0 ? 'left' : 'right'} · ${round(m.sink)} ft/min
 ${m.crash ? '' : `<br>Stopped ${round(Math.abs(m.stop - c.target))} m ${m.stop < c.target ? 'short' : 'long'} of ${c.target} m`}</p>`}
 ${m.crash ? flightReview(c, f, tape, focus) : ''}
 ${parts.map((x, i) => `<div class="line"><span>${['Smoothness', 'Stop accuracy', 'Objective', 'Centreline', 'Landing zone'][i]}</span><b class="mono">${x} / ${[280, 240, 200, 160, 120][i]}</b></div><div class="track"><div style="width:${(100 * x) / [280, 240, 200, 160, 120][i]}%"></div></div>`).join('')}
 <p>${goals[c.objective]}</p>
 ${m.crash ? '' : flightReview(c, f, tape, focus)}
 <div id="post"></div>
 <div class="actions"><button id="share">Share score</button><button id="card">Save card</button></div>`)
  $('#review').onclick = () => replay(c, tape, draw)
  $('#again').onclick = () =>
    launch(c.practice ? c : { ...daily(), pilotView: c.pilotView })
  $('#share').onclick = () =>
    share(
      `Final Arc · ${c.practice ? 'Practice' : c.date} · ${c.a.city}\n${goals[c.objective]}\n${score}/1000 · ${rank}`,
    )
  $('#card').onclick = () => {
    const img = document.createElement('canvas')
    img.width = 1080
    img.height = 1350
    const g = img.getContext('2d')
    g.fillStyle = '#112236'
    g.fillRect(0, 0, 1080, 1350)
    const canvas = $('#world'),
      scale = Math.max(1080 / canvas.width, 560 / canvas.height)
    g.save()
    g.beginPath()
    g.rect(0, 0, 1080, 560)
    g.clip()
    g.drawImage(
      canvas,
      (1080 - canvas.width * scale) / 2,
      280 - canvas.height * scale * 0.49,
      canvas.width * scale,
      canvas.height * scale,
    )
    g.restore()
    const line = (s, y, size, col = 'white') => {
      g.fillStyle = col
      g.font = 'bold ' + size + 'px system-ui'
      g.fillText(s, 60, y, 960)
    }
    line(
      'FINAL ARC   /   ' + (c.practice ? 'PRACTICE' : c.date),
      660,
      40,
      '#69e5d5',
    )
    line(c.a.city + '  ·  ' + c.a.id, 790, 82)
    line(score + ' / 1000', 995, 148, '#ff7744')
    line(goals[c.objective], 1110, 43)
    line(rank, 1230, 50)
    download(img, 'FinalArc.png')
  }
  if (!c.practice) submission($('#post'),f,text=>{rank=text})
}
cache38()
if(custom38(day(3))||location.hash==='#outlook')await refresh38()
else refresh38()
const practice44=ports.find(a=>location.hash==='#practice-'+a.id)
const cityField45=ports.find(a=>location.hash==='#city-'+a.id)
if(cityField45){
  practice('city',cityField45)
}else if(practice44){
  practice(false,practice44)
}else if(location.hash==='#outlook'){
  desk38()
  try { history.replaceState(null,'',location.pathname+location.search) } catch {}
} else if (['#leaders','#countries','#names'].includes(location.hash)) {
  leaders(0,location.hash==='#countries'?'country':location.hash==='#names'?'name':'runs')
  try { history.replaceState(null,'',location.pathname+location.search) } catch {}
} else if (['#carrier','#crosswind','#storm'].includes(location.hash)) {
  ops.carrier(location.hash.slice(1))
  try { history.replaceState(null,'',location.pathname+location.search) } catch {}
} else if(location.hash==='#hudson'){
  riverBrief42(page,launch,get)
  try { history.replaceState(null,'',location.pathname+location.search) } catch {}
} else if(location.hash==='#qualify'){
  ops.qualify('carrier')
  try { history.replaceState(null,'',location.pathname+location.search) } catch {}
} else if(location.hash==='#energy'){
  exam27.brief()
  try { history.replaceState(null,'',location.pathname+location.search) } catch {}
} else if (location.hash && (exam32.openDraw(location.hash) || express.open(location.hash.slice(1)))) {
  try { history.replaceState(null,'',location.pathname+location.search) } catch {}
} else home()
let updates
try { updates = navigator.serviceWorker } catch { /* private webview */ }
if (updates) {
  const previous = updates.controller
  updates.addEventListener('controllerchange', () => {
    if (previous && !main.hidden && $('#preview')) location.reload()
  })
  updates
    .register('/sw.js', { updateViaCache: 'none' })
    .then((reg) => {
      reg.update().catch(() => {})
      // The initial page can have loaded before the worker claimed it.
      updates.ready
        .then(() => caches.open('final-arc-v33.18.0'))
        .then(async (cache) => {
          const today = daily()
          for (const path of [
            '/' + cover(today),
            '/site-' + today.a.id + '.js',
            '/site-' + daily(day(1)).a.id + '.js',
          ]) {
            if (!(await cache.match(path))) await cache.add(path)
          }
        })
        .catch(() => {})
    })
    .catch(() => {})
}
