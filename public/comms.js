import { transmitting } from './radio.js'

// Calls follow the aircraft, not a timeline. In fast flight a new sector
// replaces the previous exchange, even if the old readback was pending.
export function clearance(c, f) {
  if (f.done) return ['end']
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
const clips = {}
let manifest, ready
function prepare(ctx) {
  if (!ready)
    ready = fetch('/comms.json')
      .then((r) => r.json())
      .then((data) => {
        manifest = data
      })
      .catch(() => {
        ready = null
      })
  if (!ctx) return
  carrier(ctx)
  for (const id of ['tower19', 'pilot19']) {
    if (clips[id]) continue
    clips[id] = 'pending'
    fetch('/' + id + '.mp3')
      .then((r) => r.arrayBuffer())
      .then((b) => ctx.decodeAudioData(b))
      .then((buf) => {
        clips[id] = buf
      })
      .catch(() => {
        clips[id] = 'unavailable'
      })
  }
}
// Reuse a short burst of radio hiss, so keying the transmitter never
// allocates a buffer or fills it with random samples during an approach.
const carriers = new WeakMap()
function carrier(ctx) {
  if (!carriers.has(ctx)) {
    const buf=ctx.createBuffer(1,Math.round(ctx.sampleRate/4),ctx.sampleRate)
    const data=buf.getChannelData(0)
    for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1
    carriers.set(ctx,buf)
  }
  return carriers.get(ctx)
}
function speak(ctx, [id, start, end]) {
  if (!ctx || ctx.state !== 'running' || !clips[id]?.duration) return
  const src = ctx.createBufferSource(),
    hi = ctx.createBiquadFilter(),
    lo = ctx.createBiquadFilter(),
    out = ctx.createGain()
  const at = ctx.currentTime,
    duration = end - start
  hi.type = 'highpass'
  const tower = id === 'tower19'
  hi.frequency.value = tower ? 340 : 220
  lo.type = 'lowpass'
  lo.frequency.value = tower ? 3350 : 4250
  out.gain.value = tower ? 0.91 : 0.76
  src.buffer = clips[id]
  const emphasis=ctx.createBiquadFilter()
  emphasis.type='peaking'
  emphasis.frequency.value=tower ? 1850 : 1520
  emphasis.Q.value=0.92
  emphasis.gain.value=tower ? 3 : 1.4
  src.connect(hi).connect(lo).connect(emphasis).connect(out).connect(ctx.destination)
  // Low level carrier noise, with a slight squelch at key-up and release.
  const buf = carrier(ctx)
  const air = ctx.createBufferSource(),
    gain = ctx.createGain()
  air.buffer = buf
  air.loop = true
  air.connect(gain).connect(hi)
  gain.gain.setValueAtTime(tower ? 0.065 : 0.033, at)
  gain.gain.exponentialRampToValueAtTime(tower ? 0.016 : 0.006, at + 0.06)
  gain.gain.setValueAtTime(tower ? 0.016 : 0.006, at + duration - 0.07)
  gain.gain.linearRampToValueAtTime(0.04, at + duration - 0.025)
  gain.gain.linearRampToValueAtTime(0, at + duration + 0.045)
  air.start(at)
  air.stop(at + duration + 0.05)
  src.start(at, start, duration)
  return () => {
    src.stop()
    air.stop()
    out.disconnect()
  }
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
        if (who === 'Pilot') tag.className = 'onMic'
        item.append(tag)
      }
      item.append(compact ? shortCall(text) : text)
      return item
    }
    label.replaceChildren(line(false), line(true))
  }
  game.append(strip)
  prepare(ctx)
  // Alternate the first contact on free approaches to the same airport.
  let pilotFirst = false
  if (c.practice && !c.mission && !c.takeoff && !c.route)
    try {
      const previous = Number(sessionStorage.getItem('arc-approach') || 0)
      pilotFirst = previous % 2 === 1
      sessionStorage.setItem('arc-approach', String(previous + 1))
    } catch {}
  let stop,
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
    stop?.()
    stop = null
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
      if (ctx) prepare(ctx)
      else {
        stop?.()
        stop = null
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
    if (sound === 'off' || !manifest) return
    if (warning || transmitting(ctx)) {
      if (stop || !strip.hidden) cut()
      until = now + 350
      return
    }
    if (now < until) return
    if (!queue.length) {
      if (!strip.hidden || stop) cut()
      return
    }
    const key = queue[0],
      pilot = key[0] === 'p',
      clip = manifest[key]
    if (!clip) {
      queue.shift()
      return
    }
    if (ctx && clips[clip[0]] === 'pending' && f.t < 4) return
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
      key !== 'pAbort'
    ) {
      if (!awaiting) {
        cut()
        awaiting = true
        strip.hidden = false
        ack.hidden = false
        ack.textContent =
          (key === 'pFinal' || key === 'pReady' ? 'Transmit' : 'Read back') +
          '  ·  K'
        caption(!captions ? 'Pilot reply' : remember || clip[3])
      }
      return
    }
    cut()
    queue.shift()
    const controller =
      phase === 'centre' || phase === 'descent' || phase === 'radar'
        ? 'Control'
        : phase === 'climb'
          ? 'Departure'
          : 'Tower'
    const who = pilot ? 'Pilot' : controller
    const channel =
      c.a.id +
      (c.sector === 1 ? '' : ' · RWY ' + c.a.rwy) +
      (['tGo', 'tLand'].includes(key) ? ' · ' + windCheck(c, f) : '')
    const text = clip[3]
    messages.unshift([stamp(f.t), who, channel, text])
    remember = text
    strip.hidden = !captions
    ack.hidden = true
    caption(text, who, channel)
    try {
      stop = speak(ctx, clip)
    } catch {}
    until = now + (clip[2] - clip[1]) * 1000 + 300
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
