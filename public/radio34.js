// Fictional mission radio. Every voice is a local audio recording.
import {approach35,departure35,distressSequence,reply35} from './mayday35.js'
import {play35,prime35,audio35,clipFor,captainFor,chooseCaptain,captainNames} from './voice35.js'
import {line36 as line} from './lines36.js'
import { transmitting } from './radio.js'

// Radio gives the situation and clearance. Switch positions, scoring targets
// and practice instructions stay on the separate flight-steps card.
const briefs={
  energy:['correct','speed','report'],
  wave:['lowApp','low','marker','goAck'],
  reject:['request','touchAndGo','touchAck','early'],
  tower:['traffic','trafficAck','late','report'],
  drop:['boat','boatSight','aim','dropAck'],
  turn:['cleared','turnPlan','turnAck'],
  scan:['mapping','mapAck','hold','report'],
  gear:['fault','gearPlan','cycle'],
  brakes:['anti','wet','wetAck'],
  flaps:['flapFault','flapPlan','flapAck'],
  reserve:['hyd','hydraulicLand','hydAck']
}
export function briefLines(id,a){
  if(id==='glide')return approach35(a)
  if(id==='engine')return departure35(a)
  return (briefs[id]||[]).map(line)
}
export function compact35(text){
  return text.replace(/Arc Two Charlie Delta/g,'Arc 2CD').replace(/Two Charlie Delta/g,'2CD')
    .replace(/one seven nine/gi,'179°').replace(/runway one eight/gi,'runway 18')
    .replace(/five hundred feet/gi,'500 ft').replace(/one three six/gi,'136')
    .replace(/zero nine left/gi,'09L').replace(/zero seven centre/gi,'07C')
    .replace(/two eight right/gi,'28R').replace(/zero two centre/gi,'02C')
    .replace(/zero nine/gi,'09').replace(/zero seven/gi,'07')
}

// The event is distinct from its recording when scenarios share a trigger.
const event=(key,clip=key,urgent=false)=>urgent?[key,line(clip),true]:[key,line(clip)]
export function missionEvent(c, f) {
  if (f.done || !c.sortie) return
  const id = c.sortie.id, check = !!c.check32
  if(id==='hudson'){
    if(f.ground||f.h<65)return
    if(f.t<6)return ['riverCall',approach35(c.a)[0]]
    if(f.t<10)return ['riverAck',approach35(c.a)[2]]
    if(f.t<18)return ['riverRescue',approach35(c.a)[4]]
    return
  }
  if (id === 'engine') {
    if (f.rejectAt32 != null)
      return f.rejectDelay32 != null ? event('stopping') : event('abort','abort',true)
    if (f.engineAt32 != null) return distressSequence(c)(f,new Set())
    if (f.rolling && !check && f.power>90) return event('roll')
    return
  }
  if (id === 'tower' || id === 'wave' || id === 'reject') {
    const triggered = id === 'wave' ? f.passed > 0 : f.call34 != null
    if (triggered) {
      if (id === 'reject') {
        if (f.rolling) return event('touch','touch',true)
        if (!f.liftoff) return
      }
      if (f.vs > 1 && (f.response34 != null || f.respond26 != null || f.power >= 89))
        return event('climb','climb36')
      if (id !== 'reject') return event('go',id==='wave'?'waveGo':'go',true)
      return
    }
    if (f.gear < 1-1e-8) return event('gear')
    if (id === 'tower') return event('traffic')
    if (id === 'wave') return event('marker','lowApp')
    return event('touchAndGo')
  }
  if (id==='glide')return distressSequence(c)(f,new Set())
  if (f.ground) {
    if (id === 'brakes') {
      if (f.grip32 < 1) return event('lock','lock',true)
      if (f.waterAhead33 || f.water33) return event('water')
      if (f.v < 65) return event('clear')
    }
    if (id === 'reserve') {
      if (f.cutout33) return event('cutout')
      if (f.stow33 != null && !f.revOn) return event('stow')
      if (f.revOn && f.v > 75) return event('reverse')
      return
    }
    if (f.v > 60) return event('landed')
    return
  }
  if (id === 'energy') {
    if(f.gate27)return event(f.gate27.ok?'stable':'unstable')
    if(f.recovered27)return event('trim')
    if(f.t<7)return event('speed')
    return
  }
  if (id === 'drop') {
    if (f.package26) return event('released')
    if (f.z < -2600) return event('boat')
    return
  }
  if (id === 'scan') {
    if (f.passed === 1) return event('site1')
    if (f.passed === 2) return event('site2')
    if (!f.passed) return event('mapping')
    return
  }
  if (id === 'turn') {
    if (f.rolling && f.v < 95) return event('cleared')
    if (!f.rolling && f.h > 46) return event('turn')
    return
  }
  if (f.h < 30 || f.contact) return
  if (id === 'gear') {
    if (f.gearJam32) return event('jam','jam',true)
    if (f.gear >= 1-1e-8) return event('locked')
    if (f.reset32) return event('reset')
    return
  }
  if (id === 'reserve') return event(f.armed?'armed':'hydraulics')
  if (id === 'flaps') {
    if (f.flapJam33) return event('flapsJammed','flapsJammed',true)
    if (f.gate33) return event('checked')
    if (f.flaps === .5 && f.flapLever33 === .5) return event('half')
  }
  if (id === 'brakes') return event('wet')
}

function read(key) {
  try { return localStorage.getItem(key) } catch { return null }
}
function save(key, value) {
  try { localStorage.setItem(key, value ? 'on' : 'off') } catch {}
}
function playLine([who,,key],ctx,cap=captainFor()){
  if(!ctx||!key)return
  try{return play35(ctx,key,cap,who!=='Pilot',who==='Pilot'&&cap===0?1.015:1.045)}
  catch{ /* Keep captions visible if the audio output is unavailable. */ }
}

const readTime = line => Math.max(1430, 262 * line[1].split(/\s+/).length + 150)
let releaseBrief
export function stopBriefRadio() {
  releaseBrief?.()
  releaseBrief = undefined
}

export function mountBriefRadio(c, panel) {
  stopBriefRadio()
  const lines = briefLines(c.sortie?.id,c.a)
  const steps = panel?.querySelector?.('ol')
  if (!steps || !lines.length || c.check32) return
  const host = document.createElement('div')
  host.className = 'missionBrief34'
  host.innerHTML = `<div class="briefTools34">
      <button type="button" class="briefPlay34">Radio</button>
      <button type="button" class="briefMute34" aria-label="Mission voices"></button>
      <select class="captain35" aria-label="Pilot voice"><option value="0">Mira</option><option value="1">Dev</option></select>
    </div>
    <div class="briefText34" role="status" aria-live="polite" aria-atomic="true"><b></b><p></p></div>`
  const tools = host.firstElementChild
  const [play, mute, captain] = tools.children
  let cap=captainFor(c),ctx
  captain.value=String(cap)
  const recorded=lines.some(line=>clipFor(line[2],cap))
  const sub = host.lastElementChild
  const [tag, text] = sub.children
  const head = panel.querySelector('.op26-head')
  const duration = head.querySelector('span')
  if (duration) head.querySelector('h3')?.append(duration)
  head.append(tools)
  steps.before(host)
  host.append(steps)
  let timer, playing = false, voice, row = 0
  let muted = read('arc-missionVoice') === 'off'
  const masterMuted = read('arc-audio') === 'off'
  function showMode() {
    const available = recorded
    mute.disabled = masterMuted || !available
    mute.textContent = !available ? 'Text only' : masterMuted ? 'Muted' : muted ? 'Unmute' : 'Mute'
    mute.setAttribute('aria-pressed',String(!muted && !mute.disabled))
    mute.title = !available ? 'Radio audio unavailable. Captions are available.' :
      masterMuted ? 'Sound is muted in flight settings.' : 'Toggle mission voices'
    play.textContent = playing ? 'Skip' : '▷ Radio'
    play.setAttribute('aria-label',playing ? 'Skip radio and show flight steps' : 'Play simulated radio briefing')
    play.setAttribute('aria-pressed',String(playing))
  }
  function silence() {
    clearTimeout(timer)
    voice?.stop()
    voice = null
  }
  function display() {
    host.classList.toggle('playing', playing)
    sub.hidden = !playing
    steps.setAttribute('aria-hidden', String(playing))
    showMode()
  }
  function stop() {
    silence()
    playing = false
    display()
  }
  function next() {
    silence()
    if (!host.isConnected || document.hidden || row === lines.length) return stop()
    const line = lines[row++]
    tag.textContent = (line[0]==='Pilot'?captainNames[cap]:line[0]) + ' · ' + row + ' / ' + lines.length + ' · Simulation'
    tag.classList.toggle('pilot',line[0]==='Pilot')
    text.textContent = line[1]
    showMode()
    if (!muted && !mute.disabled) voice = playLine(line,ctx,cap)
    const duration = voice?.duration?Math.max(1250,voice.duration*1000-35):readTime(line)
    // Give captions their reading interval even when audio cannot load.
    const deadline = performance.now() + duration + 4000
    function check() {
      if (voice?.active && performance.now() < deadline) timer = setTimeout(check, 100)
      else timer = setTimeout(next, lines[row]?.[0]===line[0]?75:160)
    }
    timer = setTimeout(check, duration)
  }
  function connect(){
    if(!masterMuted&&!muted&&recorded){
      try{ctx=audio35();prime35(ctx,c,cap)}catch{}
    }
  }
  function start() {
    connect()
    row = 0
    playing = true
    display()
    next()
  }
  captain.onchange=()=>{
    cap=+captain.value
    chooseCaptain(cap)
    if(read('arc-atc')!=='off')start()
  }
  play.onclick = () => playing ? stop() : start()
  mute.onclick = () => {
    muted = !muted
    save('arc-missionVoice', !muted)
    voice?.stop()
    voice = null
    showMode()
    if(!muted)connect()
    if (!muted && playing && row) voice = playLine(lines[row-1],ctx,cap)
  }
  const hide = () => { if (document.hidden) stop() }
  document.addEventListener('visibilitychange',hide)
  window.addEventListener('pagehide',stop)
  releaseBrief = () => {
    silence()
    document.removeEventListener('visibilitychange',hide)
    window.removeEventListener('pagehide',stop)
  }
  if (read('arc-atc') === 'off'||globalThis.navigator?.userActivation?.hasBeenActive===false) stop()
  else start()
}

// Existing HUD, flight controls, audio switch, pause and replay lifecycle.
// A mission call is passive. There is no mandatory readback during a fault.
export function missionRadio(c, game, context) {
  if(read('arc-atc')!=='off')prime35(context,c)
  const strip = document.createElement('div')
  strip.id = 'missionRadio34'
  strip.hidden = true
  strip.setAttribute('role', 'status')
  strip.setAttribute('aria-atomic', 'true')
  const tag = document.createElement('b')
  const words = document.createElement('span')
  strip.append(tag, words)
  game.querySelector('#hud .air-band').after(strip)
  const seen = new Set(), messages = []
  let voice, active, deadline = 0, gap = 0, pending, followup
  let muted = read('arc-missionVoice') === 'off'
  let captions = read('arc-subs') !== 'off'
  let off = read('arc-atc') === 'off'
  function cut() {
    voice?.stop()
    voice = active = pending = followup = undefined
    strip.hidden = true
    tag.textContent = words.textContent = ''
    deadline = 0
    heldAt = null
  }
  const captain=captainFor(c),sequence=distressSequence(c)
  const scripted=key=>['mayday','ack','steer','priority','readback','failedEngine','climb35','ground','braking'].includes(key)
  let heldAt=null
  function tick(ctx,f,warning){
    if(off||f.done||document.hidden){
      if(active)cut()
      return
    }
    const now=performance.now()
    const airborne=c.sortie.id==='glide'&&!f.ground&&!f.contact
    const dispatch=sequence&&(c.sortie.id==='glide'||(f.engineAt32!=null&&f.rejectAt32==null))
    // Finish one transmission before pulling the next turn from the script.
    // An aircraft touching down or entering its flare invalidates old calls.
    const changePhase=active&&scripted(active)&&c.sortie.id==='glide'&&
      (!!f.ground!==['ground','braking'].includes(active)||f.contact&&!f.ground||airborne&&f.h<(active==='readback'?60.96:72))
    if(changePhase)cut()
    let next=dispatch?sequence(f,seen):missionEvent(c,f)
    // A readback stays valid only while its triggering condition holds.
    const original=next?.[0]
    if(!dispatch&&!active)next=reply35(c,f,next,seen)
    // A persistent sink indication is expected during this glide. Spoken
    // callouts still pre-empt the radio, including every sink-rate repeat.
    const alert=!!warning&&!warning.startsWith('ABORT')&&!(airborne&&warning==='SINK RATE')
    const blocked=alert||transmitting(ctx)
    if(active&&scripted(active)&&dispatch){
      // A one-second height announcement can land in the middle of a
      // clearance. Pause its buffer at the exact sample instead of losing it.
      if(blocked){
        if(heldAt==null){
          heldAt=now
          if(voice?.hold)voice.hold(true)
          else if(voice){voice.stop();voice=null}
        }
        strip.hidden=alert
        return
      }
      if(heldAt!=null){
        deadline+=now-heldAt
        heldAt=null
        voice?.hold?.(false)
        strip.hidden=!(captions||!voice)
      }
    }else if(blocked&&!next?.[2]){
      if(active)cut()
      gap=now+120
      return
    }
    const changed=active&&(!scripted(active)||!dispatch)&&original!==(followup||active)
    if(active&&(changed||now>=deadline&&(!voice?.active||now>deadline+3600))){
      cut()
      gap=now+(changed?170:105)
    }
    if(active&&blocked&&voice){
      voice.stop()
      voice=null
      strip.hidden=false
    }
    if(!active&&next&&!seen.has(next[0])&&(now>=gap||next[2])){
      const [key,line]=next
      if(!line)return
      if(original!==key)followup=original
      seen.add(key)
      active=key
      pending=line
      deadline=now+readTime(line)
      const [who,text]=line
      const clock=Math.floor(f.t/60)+'∶'+String(Math.floor(f.t%60)).padStart(2,'0')
      const label=who==='Pilot'?captainNames[captain].split(' ')[0]:who
      messages.unshift([clock,label,text])
      tag.textContent=label
      tag.classList.toggle('pilot',who==='Pilot')
      words.textContent=compact35(text)
      strip.setAttribute('aria-label',label+' · '+text)
      strip.hidden=false
    }
    if(pending&&!blocked){
      if(ctx?.state==='running'&&!muted&&now<deadline-200){
        voice=playLine(pending,ctx,captain)
        if(voice?.duration)deadline=now+Math.max(1300,voice.duration*1000-50)
      }
      pending=undefined
      strip.hidden=!(captions||!voice)
    }
    if(voice?.failed)strip.hidden=false
  }
  function pause(panel) {
    cut()
    const log = document.createElement('details')
    log.className = 'radioLog'
    log.innerHTML = `<summary></summary>
      <label><input type="checkbox" id="missionTalk34"> Mission radio</label>
      <label><input type="checkbox" id="missionVoice34"> Voice playback</label>
      <label><input type="checkbox" id="radioSubs"> Show captions</label>
      <p>Simulated calls for this game. K skips the current call. The speaker mutes all sound.</p>
      <ol></ol>`
    const [radio, speak, subs] = log.querySelectorAll('input')
    radio.checked = !off
    speak.checked = !muted
    subs.checked = captions
    function refresh() {
      log.querySelector('summary').textContent =
        'Mission radio · ' + (off ? 'Off' : messages.length + (messages.length===1?' call':' calls'))
      speak.disabled = off
      subs.disabled = off
    }
    refresh()
    log.onchange = () => {
      off = !radio.checked
      muted = !speak.checked
      captions = subs.checked
      save('arc-missionVoice', !muted)
      save('arc-subs', captions)
      if (off || read('arc-atc')==='off') {
        try { localStorage.setItem('arc-atc',off ? 'off' : 'auto') } catch {}
      }
      refresh()
    }
    for (const [time,who,text] of messages) {
      const li = document.createElement('li'), label = document.createElement('b')
      label.textContent = [time,who,c.a.id].join(' · ')
      li.append(label,document.createTextNode(text))
      log.querySelector('ol').append(li)
    }
    panel.append(log)
  }
  return {tick, cut, pause, get speaking(){return !!voice?.active&&heldAt==null},readback:cut, destroy() { cut(); strip.remove() }}
}
