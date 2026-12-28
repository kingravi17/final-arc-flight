import {line36} from './lines36.js'
import { captainFor,clipFor,prime35,play35 } from './voice35.js'
import { missionRadio } from './radio34.js'
import { transmitting } from './radio.js'

// Calls follow the aircraft, not a timeline. In fast flight a new sector
// replaces the previous exchange, even if the old readback was pending.
export function clearance(c, f) {
  if (f.done) return ['end']
  if (c.carrier) {
    // Never transmit a hook-down call with the hook retracted. A bolter
    // overrides the approach, and a trap is only called after a real catch.
    if (f.wire) return ['arrest','trap',...(f.power<6?['trapAck']:[])]
    if (f.bolter) return ['missed','bolter','bolterAck']
    if (f.ground || f.circuit28 || f.h-(f.deck??0)<35) return ['quiet']
    return ['deck','paddles','ball','rogerBall']
  }
  if (c.gates) return ['radar', 'tTrack']
  if (c.abort && f.abortNow) return ['abort', 'pAbort', 'tAbort']
  if (f.ground) return ['rollout', 'tGround', 'pGround']
  if (c.route && c.sector === 1) {
    if (f.phase === 'DESCENT') return ['descent', 'tDescend', 'pDescend']
    if (f.phase === 'CRUISE') return ['centre', 'tTrack']
    if (c.route.length > 380000 && c.route.cruise === 10668)
      return ['climb', 'tClimb', 'pClimb']
    return ['depart', 'tHandoff', 'pHandoff']
  }
  if (c.takeoff) {
    if (!f.rolling) return ['depart', 'tHandoff', 'pHandoff']
    if (c.real && f.v < 2 && f.power < 8) return ['line', 'tLine', 'pLine']
    return ['takeoff', 'pReady', 'tGo', 'pGo']
  }
  if (f.h < 62) return ['quiet']
  const established =
    Math.abs(f.x) < Math.max(40, -f.z * 0.045) && Math.abs(f.heading) < 24
  if (f.z > -2760 && established) return ['land', 'tLand', 'pLand']
  return ['approach', 'tFinal', 'pFinal', 'tContinue']
}
export function windCheck(c, f) {
  const head = f.headwind ?? c.head,
    cross = f.wind ?? c.cross
  const kt = Math.round(Math.hypot(head, cross))
  if (!kt) return 'CALM'
  const from = Math.round(
    (c.a.hdg - (Math.atan2(cross, head) * 180) / Math.PI + 360) % 360,
  )
  return String(from || 360).padStart(3, '0') + '° / ' + kt + ' KT'
}
// Omit the repeated call sign on compact displays. Keep every clearance
// and the original wording in the accessible caption and pause log.
function shortCall(text) {
  return text
    .replace(/^(?:Tower, )?(?:Arc )?Two Charlie Delta, /, '')
    .replace(/, (?:Arc )?Two Charlie Delta\.$/, '.')
    .replace('flight level three five zero', 'FL350')
    .replace(/^./, (letter) => letter.toUpperCase())
}
export function flightComms(c, game, ctx) {
  if(c.sortie) return missionRadio(c,game,ctx)
  const captain=captainFor(c)
  let sound = 'auto',
    captions = true
  try {
    sound = localStorage.getItem('arc-atc') || sound
    captions = localStorage.getItem('arc-subs') !== 'off'
  } catch {}
  const messages = [],
    strip = document.createElement('div')
  strip.id = 'airRadio'
  strip.hidden = true
  strip.innerHTML =
    '<span role="status" aria-atomic="true"></span><button type="button" aria-keyshortcuts="K" hidden>Read back</button>'
  const [label, ack] = strip.children
  function caption(text, who, channel) {
    const line = (compact) => {
      const item = document.createElement('em')
      if (compact) item.setAttribute('aria-hidden', 'true')
      if (who) {
        const tag = document.createElement('b')
        const wind = channel.split(' · ').at(-1)
        const brief =
          wind.endsWith(' KT') || wind === 'CALM'
            ? wind
            : channel.replace(' · RWY ', ' ')
        tag.textContent = who + ' · ' + (compact ? brief : channel)
        if (who === 'Pilot' || who === 'Mira' || who === 'Dev') tag.className = 'onMic'
        item.append(tag)
      }
      item.append(compact ? shortCall(text) : text)
      return item
    }
    label.replaceChildren(line(false), line(true))
  }
  game.append(strip)
  if(sound!=='off')prime35(ctx,c,captain)
  // Alternate the first contact on free approaches to the same airport.
  let pilotFirst = false
  if (c.practice && !c.mission && !c.takeoff && !c.route)
    try {
      const previous = Number(sessionStorage.getItem('arc-approach') || 0)
      pilotFirst = previous % 2 === 1
      sessionStorage.setItem('arc-approach', String(previous + 1))
    } catch {}
  let voice,
    state,
    queue = [],
    until = 0,
    awaiting = false,
    pressed = false,
    lastContext = ctx,
    remember,
    skipReady = false
  const readback = () => {
    if (awaiting) pressed = true
  }
  ack.onclick = readback
  function cut() {
    voice?.stop()
    voice = null
    strip.hidden = true
    awaiting = pressed = false
    until = 0
  }
  const stamp = (t) =>
    String(Math.floor(t / 60)).padStart(2, '0') +
    ':' +
    String(Math.floor(t % 60)).padStart(2, '0')
  function tick(ctx, f, warning, rate) {
    const [phase, ...next] = clearance(c, f)
    const now = performance.now()
    if (ctx !== lastContext) {
      lastContext = ctx
      if (ctx) {if(sound!=='off')prime35(ctx,c,captain)}
      else {
        voice?.stop()
        voice = null
      }
    }
    // Stay on an issued clearance with small heading/track variations.
    const keep =
      (phase === 'approach' && state === 'land') ||
      (phase === 'line' && state === 'takeoff')
    if (phase !== state && !keep) {
      cut()
      state = phase
      queue =
        pilotFirst && phase === 'approach' ? ['pFinal', 'tContinue'] : next
      remember = null
      if (phase === 'takeoff' && (skipReady || rate >= 4)) queue.shift()
      if (phase === 'line') skipReady = true
      until = now + 180
    }
    if (sound === 'off') return
    const urgentDeck = phase==='missed' && /BOLTER|POWER NOW/.test(warning)
    if ((warning&&!urgentDeck) || transmitting(ctx)) {
      if (voice || !strip.hidden) cut()
      until = now + 350
      return
    }
    // A slow first fetch may finish after the nominal display interval.
    if (voice?.failed) strip.hidden=false
    if (now < until || (voice?.active && now < until+3200)) return
    if (!queue.length) {
      if (!strip.hidden || voice) cut()
      return
    }
    const key=queue[0], cue=line36(key), selected=clipFor(key,captain)
    if(!cue){queue.shift();return}
    const [role,text]=cue, pilot=role==='Pilot'
    if (key==='ball' && !f.hook) {
      if (!strip.hidden) cut()
      return
    }
    if (key==='bolterAck' && f.power<88) return
    if (key==='trapAck' && f.power>=6) {queue.shift();return}
    if (
      key === 'pFinal' &&
      (Math.abs(f.x) > Math.max(40, -f.z * 0.045) || Math.abs(f.heading) > 24)
    ) {
      if (!strip.hidden) cut()
      return
    }
    if (key === 'tContinue' && f.z < -3630) {
      if (!strip.hidden) cut()
      return
    }
    if (
      pilot &&
      sound === 'manual' &&
      !f.ap &&
      rate === 1 &&
      !pressed &&
      key !== 'pAbort' && key !== 'bolterAck' && key !== 'trapAck'
    ) {
      if (!awaiting) {
        cut()
        awaiting = true
        strip.hidden = false
        ack.hidden = false
        ack.textContent =
          (key === 'pFinal' || key === 'pReady' ? 'Transmit' : 'Read back') +
          '  ·  K'
        caption(!captions ? 'Pilot reply' : remember || text)
      }
      return
    }
    cut()
    queue.shift()
    const controller = c.carrier ? 'Paddles' :
      phase === 'centre' || phase === 'descent' || phase === 'radar'
        ? 'Control'
        : phase === 'climb'
          ? 'Departure'
          : 'Tower'
    const who = pilot ? (captain===0?'Mira':'Dev') : controller
    const channel = c.carrier ? 'CV7' :
      c.a.id +
      (c.sector === 1 ? '' : ' · RWY ' + c.a.rwy) +
      (['tGo', 'tLand'].includes(key) ? ' · ' + windCheck(c, f) : '')
    messages.unshift([stamp(f.t), who, channel, text])
    remember = text
    strip.hidden = !captions
    ack.hidden = true
    caption(text, who, channel)
    try {
      if(selected&&ctx?.state==='running')
        voice=play35(ctx,key,captain,!pilot,pilot?1.025:1.045)
    } catch {voice=null}
    if(!voice)strip.hidden=false
    until=now+(voice?.duration??(selected?selected[2]-selected[1]:2))*1000+185
  }
  function pause(panel) {
    cut()
    const details = document.createElement('details')
    details.className = 'radioLog'
    details.innerHTML =
      '<summary></summary><label>Radio <select id="radioMode"><option value="auto">Automatic readbacks</option><option value="manual">Tap or K to reply</option><option value="off">Off</option></select></label><label><input type="checkbox" id="radioSubs"> Show captions</label><p>The pilot replies automatically on autopilot or fast forward. The speaker mutes all sound.</p><ol></ol>'
    const mode = details.querySelector('select'),
      sub = details.querySelector('input')
    mode.value = sound
    sub.checked = captions
    const title = () =>
      (details.querySelector('summary').textContent =
        'ATC radio · ' +
        { auto: 'Auto', manual: 'Manual', off: 'Off' }[sound] +
        '   /   ' +
        messages.length +
        (messages.length === 1 ? ' message' : ' messages'))
    title()
    for (const [time, who, channel, text] of messages) {
      const li = document.createElement('li'),
        b = document.createElement('b')
      b.textContent = [time, who, channel].join(' · ')
      li.append(b, document.createTextNode(text))
      details.querySelector('ol').append(li)
    }
    details.onchange = () => {
      if (sound === 'off' && mode.value !== 'off') state = null
      sound = mode.value
      captions = sub.checked
      title()
      try {
        localStorage.setItem('arc-atc', sound)
        localStorage.setItem('arc-subs', captions ? 'on' : 'off')
      } catch {}
    }
    panel.append(details)
  }
  return {
    get speaking(){return !!voice?.active},
    tick,
    pause,
    cut,
    readback,
    destroy() {
      cut()
      strip.remove()
    },
  }
}
