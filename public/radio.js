import { speeds } from './fleet.js'
// Each clip is cut from a timed mono sprite. Boundaries (s) include a short lead-in.
const intervals = [
  [0.49, 1.37],
  [2.27, 3.13],
  [4.43, 5.32],
  [6.22, 7.31],
  [8.42, 9.6],
  [10.28, 11.39],
  [12.39, 13.35],
  [14.35, 15.29],
  [16.39, 17.15],
  [18.51, 19.2],
  [20.49, 21.2],
  [22.65, 23.32],
  [24.66, 25.27],
  [26.53, 27.67],
  [28.22, 29.41],
  [30.02, 31.32],
]

let voice,
  terrain,
  source,
  busy = 0,
  priority = 0
export function warmUp(context) {
  const decode = async (file) => {
    try {
      const res = await fetch(file)
      if (res.ok) return await context.decodeAudioData(await res.arrayBuffer())
    } catch {}
  }
  if (!voice) decode('/alerts.mp3').then((v) => (voice = v))
  if (!terrain) decode('/terrain.wav').then((v) => (terrain = v))
}
export function transmitting(ctx) {
  return !!ctx && ctx.currentTime < busy
}
export function silence() {
  source?.stop()
  source = null
  busy = priority = 0
}
function chime(ctx, high) {
  const osc = ctx.createOscillator(),
    gain = ctx.createGain(),
    now = ctx.currentTime
  osc.frequency.value = high ? 940 : 550
  gain.gain.setValueAtTime(0.045, now)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26)
  osc.connect(gain).connect(ctx.destination)
  osc.start()
  osc.stop(now + 0.27)
  source = osc
}
function say(ctx, id, rank) {
  if (!ctx || ctx.state !== 'running' || id == null) return false
  const now = ctx.currentTime
  if (now < busy && rank <= priority) return false
  silence()
  const buf = id === 16 ? terrain : voice
  priority = rank
  if (!buf) {
    chime(ctx, rank >= 2)
    busy = now + 0.3
    return true
  }
  const [start, end] = id === 16 ? [0, buf.duration] : intervals[id]
  source = ctx.createBufferSource()
  const gain = ctx.createGain()
  gain.gain.value = id === 16 ? 0.32 : 0.64
  source.buffer = buf
  source.connect(gain).connect(ctx.destination)
  source.start(now, start, Math.min(buf.duration, end) - start)
  busy = now + (end - start) - 0.09
  return true
}
export function alertId(s) {
  if (s.startsWith('STALL')) return 2
  if (s.includes('WIND SHEAR')) return 3
  if (s.includes('PULL UP')) return 1
  if (s.includes('TERRAIN')) return 16
  if (s.includes('BANK ANGLE')) return 4
  if (s.includes('GEAR')) return 5
  if (s.includes('SINK')) return 0
}
export function radio() {
  let lastThreat,
    lastTime = -10,
    previous, previousGear,
    wasAP,
    rotated = false,
    climbed = false
  const spoken = new Set()
  return (ctx, c, f, warning, rate = 1) => {
    const height = (f.clearance ?? f.h) * 3.28084
    const last = previous ?? height,
      disconnected = wasAP && !f.ap
    previous = height
    wasAP = f.ap
    if (!ctx || f.done || f.ground) return
    // In the glide, selecting DOWN immediately can put the wheels a few
    // frames short of lock at 500 ft. Keep the warning visible and allow
    // the height call only while the last part of extension is advancing.
    const locking=c.sortie?.id==='glide'&&warning==='GEAR NOT DOWN'&&
      height>400&&f.gear>.82&&f.gear>previousGear
    previousGear=f.gear
    const threat = locking ? undefined : alertId(warning)
    if (threat != null) {
      const elapsed = ctx.currentTime - lastTime
      if (
        (threat !== lastThreat || elapsed > (threat===0&&c.sortie?.id==='glide'?7:2.4)) &&
        say(ctx, threat, [1, 2, 16].includes(threat) ? 3 : 2)
      ) {
        lastThreat = threat
        lastTime = ctx.currentTime
      }
      // During the unpowered descent the initial sink warning and any
      // escalation still take priority. Keep subsequent height calls audible.
      if(c.sortie?.id!=='glide'||threat!==0||transmitting(ctx))return
    }
    if (disconnected) {
      say(ctx, 15, 1)
      return
    }
    if (rate > 4) return
    if (f.rolling && !rotated && f.v >= speeds(c,f).vr) {
      rotated = true
      say(ctx, 13, 1)
    }
    if (c.takeoff && !climbed && !f.rolling && height > 30 && f.vs > 0) {
      climbed = true
      say(ctx, 14, 1)
    }
    if (c.takeoff || c.sector === 1 || height >= last || f.vs > 0) return
    for (const [ft, id] of [
      [10, 12],
      [20, 11],
      [30, 10],
      [50, 9],
      [100, 8],
      [200, 7],
      [500, 6],
    ]) {
      if (last > ft && height <= ft && !spoken.has(ft)) {
        spoken.add(ft)
        say(ctx, id, 1)
        break
      }
    }
  }
}
export function paintSound(button, on) {
  button.setAttribute('aria-label', on ? 'Mute sound' : 'Enable sound')
  button.setAttribute('aria-pressed', String(on))
  button.title = button.getAttribute('aria-label')
  button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/>${on ? '<path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>' : '<path d="M16 9l6 6m0-6l-6 6"/>'}</svg>`
}
