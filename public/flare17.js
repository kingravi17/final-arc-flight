import {width44} from './runways44.js'
// A fresh session has no daily date or mission. Only the retry button keeps
// the best sink rate alive, so closing the drill discards the session.
export function flareDrill(a, aircraft, pilotView) {
  return {
    a,
    aircraft,
    pilotView,
    practice: true,
    guided: true,
    flareDrill: { attempts: 0, best: null },
    seed: 17,
    time: 'Day',
    vis: 'Clear',
    wet: false,
    cross: 0,
    head: 0,
    gust: 0,
    offset: 0,
    target: 1550,
  }
}

// Measure the pull at simulation frequency, independent of HUD frame rate.
export function trackFlare(f, y, dt) {
  const pulling = y > 0.1
  if (pulling && !f.flareActive) {
    f.pullStart = Math.round(f.h / 0.3048)
    f.pullDuration = 0
    f.pullWeight = 0
  }
  f.flareActive = pulling
  if (!pulling) return
  f.pullDuration += dt
  f.pullWeight += y * dt
  // Debrief the strongest sustained pull. A tiny correction just before
  // touchdown shouldn't overwrite the timing of the actual flare.
  if (f.pullWeight >= (f.mainPull ?? 0)) {
    f.mainPull = f.pullWeight
    f.flareFeet = f.pullStart
    f.flareSeconds = f.pullDuration
  }
}

export function flareCue(f, keys) {
  const feet = Math.round(f.h / 0.3048)
  const pulling = f.flareActive
  if (pulling && (feet > 25 || f.pullDuration >= 0.5))
    return keys ? 'RELEASE ↓' : 'RELEASE STICK'
  if (feet > 25) return keys ? 'AT 25 FT · HOLD ↓ ½ s' : 'AT 25 FT · PULL DOWN'
  if (pulling) return keys ? 'HOLD ↓' : 'HOLD GENTLY'
  if (f.flareFeet <= 25) return 'LET IT SETTLE'
  return keys ? 'FLARE · HOLD ↓ ½ s' : 'FLARE · PULL DOWN ½ s'
}

export function flareReport(f,a) {
  const sink = f.contact ? Math.round(f.contact.sink) : null
  const safe = Boolean(f.ground && f.contact && !f.crash && !f.bounce)
  const soft = safe && sink <= 350 && f.flareFeet != null
  const title =
    f.crash ||
    f.failed ||
    (f.bounce ? 'Bounced landing' : soft ? 'Soft touchdown' : f.flareFeet == null ? 'No flare' : 'Firm touchdown')
  let tip
  if (f.crash && Math.abs(f.x) > width44(a)/2)
    tip =
      'You start on the centreline. Keep the wings level and pull straight back.'
  else if (f.flareFeet == null)
    tip =
      'No flare detected. Leave power at 48%. At 25 ft, pull the stick down or hold ↓ for half a second.'
  else if (f.flareFeet > 30)
    tip =
      'That pull started early. Wait for 25 ft, then pull for half a second and release.'
  else if (f.flareFeet < 15)
    tip = 'Start closer to 25 ft to give the nose time to rise.'
  else if (f.flareSeconds > 1.2 || f.failed)
    tip =
      'Release sooner. A short pull softens the descent without carrying you far down the runway.'
  else if (soft)
    tip =
      'You met the target. Try the same timing again and see if you can match it.'
  else if (f.crash || f.bounce)
    tip =
      'Leave power at 48% and keep the stick centred until 25 ft. Pull briefly, then release.'
  else
    tip =
      'Try a slightly stronger pull. Hold for half a second, then release and let the jet settle.'
  return { title, tip, sink, safe, soft }
}
