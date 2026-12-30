// Use the browser frame clock. Accelerated flight time and the simulation
// substeps are deliberately absent from both sampling and quality decisions.
export function renderScale(width, height, dpr, quality, flightDeck = false) {
  const base = Math.min(dpr, 1.65, Math.sqrt(1750000 / (width * height)))
  // One rendered pixel per CSS pixel protects the actual glass readouts.
  // Restrict this floor to small cockpits and keep the large-screen cap.
  const floor = flightDeck && width * height <= 420000 ? 1 : 0
  return Math.min(dpr, Math.max(floor, base * quality), Math.sqrt(2550000 / (width * height)))
}
// Draw the scene into a smaller offscreen target on high-DPI touch devices.
// Instruments come afterwards on the output canvas. They keep sharp edges
// even when GPU pressure lowers the world resolution. Fixed presets bypass
// both budgets because the player deliberately selected their quality.
export function pixelBudget(w, h, dpr, quality, cockpit, preset, phone) {
  // UHD is explicitly selected. Fitting the buffer to a UHD rectangle also gives a
  // cleaner runway centreline on a 1080p desktop. Bound both dimensions
  // so an ultrawide display cannot exceed the texture budget.
  if (preset === 'balanced' && !phone) {
    // Present at 4K with independent geometry, depth and atmosphere targets.
    // Keep an upper limit on the *area* even for very wide aspect ratios.
    const display = Math.min(3840 / Math.max(w,h), 2160 / Math.min(w,h))
    const world = Math.min(display, Math.sqrt(2073600 / (w*h)) * quality)
    return {display,world}
  }
  if (preset === 'uhd' && !phone) {
    const scale = Math.min(3840/Math.max(w,h), 2160/Math.min(w,h))
    return {display:scale,world:scale}
  }
  if(preset==='high'&&!phone){
    const native=Math.min(dpr,3840/Math.max(w,h),2160/Math.min(w,h))
    return {display:native,world:native}
  }
  const mobile = phone && (preset === 'auto' || preset === 'balanced') && Math.min(w, h) <= 1024
  const original = renderScale(w, h, dpr, quality, cockpit && preset !== 'eco')
  if (!mobile) return { display: original, world: original }
  const budget = Math.sqrt(600000 / (w * h))
  const base = Math.min(cockpit ? 1.14 : 1.48, dpr, budget)
  const display = Math.min(dpr, cockpit ? 1.52 : 1.48,
    Math.sqrt((cockpit ? 1220000 : 980000) / (w * h)))
  // Keep fractional pixel coverage above a practical floor on small phones.
  const floor = Math.min(base, w * h < 420000 ? .88 : .66)
  return { display, world: Math.min(display, Math.max(floor, base * quality)) }
}

export function frameSummary(intervals) {
  if (!intervals.length) return null
  const ordered = [...intervals].sort((a,b) => a-b)
  const duration = ordered.reduce((sum,n) => sum+n,0)
  if (!duration) return null
  const round = n => Math.round(n*10)/10
  return { frames: ordered.length, fps: round(1000*ordered.length/duration),
    p95: round(ordered[Math.ceil(ordered.length*.95)-1]),
    worst: round(ordered.at(-1)), stalls: ordered.filter(t => t>50).length }
}

export function meter(initial) {
  let frames = [],
    elapsed = 0,
    count = 0,
    smooth = 0,
    stalled = false,
    scale = 1,
    mode
  function reset() {
    frames.length = 0
    elapsed = count = smooth = 0
    stalled = false
  }
  function select(next) {
    mode = ['eco', 'high', 'cinema', 'uhd', 'balanced'].includes(next) ? next : 'auto'
    scale =
      mode === 'eco'
        ? 0.72
        : mode === 'high' || mode === 'uhd'
          ? 1.21
          : mode === 'cinema'
            ? 1.03
            : 1
    reset()
  }
  select(initial)
  return {
    get mode() {
      return mode
    },
    get quality() {
      return scale
    },
    get fps() {
      const span = frames.at(-1) - frames[0]
      return span >= 750
        ? Math.round((1000 * (frames.length - 1)) / span)
        : null
    },
    get stats() {
      return frameSummary(frames.slice(1).map((t,i) => t-frames[i]))
    },
    reset,
    select,
    sample(time) {
      const dt = time - frames.at(-1)
      if (dt <= 0 || dt > 3000) reset()
      frames.push(time)
      while (frames.length > 2 && frames[1] < time - 3000) frames.shift()
      const adaptive = mode === 'balanced'
      if ((!adaptive && mode !== 'auto') || frames.length < 2) return
      // Keep real timestamps for the FPS readout. Ignore one isolated stall
      // per window, then count repeated slow frames at a bounded cost.
      if (dt > 120 && !stalled) {
        stalled = true
        smooth = 0
        return
      }
      elapsed += Math.min(dt, 60)
      count++
      if (count < (adaptive ? 28 : 36) && elapsed < (adaptive ? 650 : 1000)) return
      const average = elapsed / count
      // A locked 30 Hz display cannot present 60 frames by downscaling.
      // A single delayed callback shortens the next interval by the
      // same amount. Tolerate that pair, but react to sustained misses.
      let locked = 0
      if (frames.length >= 20 && average > 32.4 && average < 34.4)
        for (let i = frames.length - 18; i < frames.length; i++)
          if (Math.abs(frames[i] - frames[i - 1] - 1000 / 30) < 1.35) locked++
      const capped = locked >= 16
      if (adaptive && average > 18.3) {
        // 30 fps can be vsync falling back to every other refresh. Probe
        // a lower workload before deciding that the display itself is capped.
        const drop = average > 24 ? .18 : .09
        scale = Math.max(.55, +(scale-drop).toFixed(2))
      } else if (!adaptive && average > 19.6 && !capped) scale = Math.max(0.64, scale - 0.12)
      smooth = average < (adaptive ? 16.98 : 17.8) || (!adaptive && capped) ? smooth + 1 : 0
      if (smooth >= (adaptive ? 10 : 5) && scale < 1) {
        scale = Math.min(1, scale + (adaptive ? 0.09 : 0.12))
        smooth = 0
      }
      elapsed = count = 0
      stalled = false
    },
  }
}
