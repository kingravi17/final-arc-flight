import {
  glass,
  guidance,
  displayRange,
  ranges,
  rangeLabel,
  speedTarget,
  systemFault,
  reserveStatus,
  spoilerState,
} from './displays.js'
const $ = (s) => document.querySelector(s)
const round = Math.round
let displayDiscovered = false

function systemsText(f, c, compact) {
  if (c.sortie?.id === 'reserve') {
    const travel = !compact && f.ground ? '   ·   Spoilers ' + spoilerState(f, c) : ''
    return reserveStatus(f) + travel
  }
  if (f.flapJam33 && Number.isFinite(f.flapLever33))
    return 'Flaps ' + round(f.flaps * 100) + '%   ·   Lever ' + round(f.flapLever33 * 100) + '%'
  if (f.revOn || f.reverse > 0.1) return compact ? 'REV ACTIVE' : 'Reverse active'
  if (f.armed) return compact ? 'SPLR ARM' : 'Spoilers armed'
  if (c.real) return compact ? 'SYS MAN' : 'Manual systems'
  return compact ? 'SYS AUTO' : 'Automatic systems'
}

// Match the priority of the spoken alert, even when audio is muted.
export function alertLevel(message) {
  if (!message) return ''
  return /PULL UP|WIND SHEAR|GEAR NOT DOWN|^STALL(?! RISK)/i.test(message)
    ? 'warning'
    : 'caution'
}

// Read simulation time, including time acceleration, just like the analog hands.
export function standbyTime(seconds) {
  const t = Math.max(0, Math.floor(seconds || 0))
  const pair = (value) => String(value).padStart(2, '0')
  const minutes = Math.floor(t / 60)
  return (
    (minutes >= 60 ? Math.floor(minutes / 60) + ':' : '') +
    pair(minutes % 60) +
    ':' +
    pair(t % 60)
  )
}

// Both canvases are kept out of the rendering viewport. The runway remains
// centred in the available space and all cockpit hit testing is relative to it.
export function initDock(c, commandDeck) {
  const game = $('#game'),
    map = $('#movingMap'),
    scope = $('#zoomGlass')
  const panel = document.createElement('aside')
  const nav = $('#navMap'),
    controller = new AbortController()
  if (!displayDiscovered && !c.route && !c.manual) {
    const hint = document.createElement('span')
    hint.id = 'instrumentHint'
    hint.textContent = 'Tap speed or altitude for PFD'
    $('#avionics').append(hint)
  }
  const on = (el, name, fn) =>
    el.addEventListener(name, fn, { signal: controller.signal })
  let mode = -1,
    scale = 0,
    latest = null
  commandDeck(0)
  // U raises the pilot's point of view. Keep one setting across sessions,
  // independent of the keyboard/touch controls and current instrument dock.
  const vector = document.createElement('div')
  vector.id = 'pathVector'
  vector.setAttribute('aria-hidden', 'true')
  vector.hidden = true
  vector.innerHTML =
    '<svg width="100%" height="100%" viewBox="-22 -15 44 30" stroke="currentColor" stroke-linecap="round" stroke-width="2" fill="none"><circle r="8"/><path d="M-21 0H-8 M8 0H21 M0 -8V-14"/></svg>'
  game.append(vector)
  const edge = document.createElement('div')
  edge.id = 'hazardEdges'
  edge.setAttribute('aria-hidden', 'true')
  game.append(edge)
  let hazard = ''
  const announce = (message) => {
    const level = alertLevel(message)
    if (level === hazard) return
    hazard = level
    if (level) game.dataset.master = level
    else delete game.dataset.master
    commandDeck('master-' + (level || 'clear'))
  }
  const seat = document.createElement('button')
  seat.id = 'pilotEye'
  seat.type = 'button'
  seat.setAttribute('aria-keyshortcuts', 'U')
  seat.title = 'Change pilot eye height (U)'
  $('#pauseMenu h2').append(seat)
  let raised = false
  try {
    raised = localStorage.getItem('arcEye13') === 'high'
  } catch {}
  const positionSeat = () => {
    commandDeck(raised ? 'seat-high' : 'seat-low')
    game.classList.toggle('highSeat', raised)
    seat.setAttribute('aria-pressed', String(raised))
    seat.setAttribute(
      'aria-label',
      raised ? 'Lower cockpit seat' : 'Raise cockpit seat',
    )
    seat.innerHTML = raised ? '↓ Lower seat' : '↑ Raise seat'
  }
  const toggleSeat = () => {
    raised = !raised
    positionSeat()
    try {
      localStorage.setItem('arcEye13', raised ? 'high' : 'normal')
    } catch {}
  }
  on(seat, 'click', toggleSeat)
  positionSeat()
  const names = ['Flight display', 'Navigation', 'Engine and systems']
  panel.id = 'instrumentDock'
  panel.hidden = true
  panel.setAttribute('aria-label', 'Flight instruments')
  panel.innerHTML = `<div class="displayBar"><button aria-label="Primary flight display" aria-keyshortcuts="1" title="Primary flight display (1)">PFD</button>
  <button aria-label="Navigation display" aria-keyshortcuts="2" title="Navigation (2)">NAV</button>
  <button aria-label="Engine and systems" aria-keyshortcuts="3" title="Engine and systems (3)">ENG</button>
  <button title="Close" aria-label="Close display">×</button></div>
  <div id="deckCanvas"></div>
  <div class="deckFooter"><div class="deckValues"><strong></strong><span></span><span class="standbyStatus" hidden></span></div>
  <button id="deckRange" title="Cycle map range" aria-label="Cycle map range"></button></div>
  <div class="deckStats"></div>`
  document.body.append(panel)
  const holder = panel.querySelector('#deckCanvas'),
    buttons = [...panel.querySelectorAll('.displayBar button')],
    header = panel.querySelector('strong'),
    detail = panel.querySelector('span'),
    status = panel.querySelector('.standbyStatus'),
    rangeButton = panel.querySelector('#deckRange')
  holder.append(map, scope)
  // Measure the actual glass. A landscape phone can have a wide viewport
  // but a smaller chart than a narrow phone in portrait orientation.
  let smallTray = false,
    tapes = false
  const updateButton = () => {
    const flight = mode === 0 && smallTray
    rangeButton.hidden = !flight && mode !== 1
    const label = flight
      ? tapes
        ? 'Show compact attitude display'
        : 'Show full flight tapes'
      : 'Cycle map range'
    rangeButton.title = label
    rangeButton.setAttribute('aria-label', label)
    if (flight) {
      rangeButton.textContent = tapes ? 'Dial' : 'Tapes'
      rangeButton.setAttribute('aria-pressed', String(tapes))
    } else rangeButton.removeAttribute('aria-pressed')
  }
  const observer = new ResizeObserver(([entry]) => {
    smallTray = entry.contentRect.width > 0 && entry.contentRect.width < 275
    updateButton()
    if (latest && mode >= 0) refresh(latest)
  })
  observer.observe(holder)
  const tags = panel.querySelector('.deckStats')
  for (let i = 0; i < 4; i++)
    tags.insertAdjacentHTML('beforeend', '<div><small></small><b></b></div>')
  const cells = [...tags.querySelectorAll('div')].map((el) => [
    el.firstChild,
    el.lastChild,
  ])
  const set = (el, t) => {
    if (el.textContent !== t) el.textContent = t
  }
  const table = (rows) =>
    rows.forEach(([k, v], i) => {
      set(cells[i][0], k)
      set(cells[i][1], v)
    })
  const h = (v) => String((round(v) + 360) % 360).padStart(3, '0') + '°'
  function refresh(f) {
    latest = f
    if (mode < 0) return
    if (mode === 1 && !status.hidden) status.hidden = true
    const navData = guidance(f, c)
    const course = f.course ?? c.a.hdg
    const height = round(f.h * 3.28084 + (f.base ?? c.a.elev))
    const pitch = (f.attitude ?? f.pitch ?? 0).toFixed(1) + '°'
    const gs = round(f.groundSpeed ?? 0)
    const gear = f.gearJam32 ? 'Jammed' : f.gear < 0.01 ? 'Up' : f.gear > 0.99 ? 'Down' : 'Moving'
    const cross =
      Math.abs(f.wind || 0) < 0.5
        ? 'Calm'
        : round(Math.abs(f.wind ?? 0)) +
          ' kt ' +
          ((f.wind || 0) < 0 ? '←' : '→')
    const range = displayRange(f, c, ranges[scale])
    if (mode === 1) {
      set(header, navData.action)
      set(detail, navData.next)
      set(rangeButton, scale ? rangeLabel(c, range) : 'Auto')
      table([
        ['Course', h(course)],
        [
          'Track',
          h(
            course +
              (Math.atan2(f.vx || 0, Math.max(1, f.vz || 1)) * 180) / Math.PI,
          ),
        ],
        ['Ground', gs + ' kt'],
        ['Crosswind', cross],
      ])
    } else if (mode === 0) {
      const bank = (smallTray ? 'Bank ' : 'Roll ') + round(f.roll) + '°'
      const target = speedTarget(f, c)
      const bug = target ? target.label + ' ' + round(target.knots) + ' kt' : ''
      set(header, 'Pitch ' + pitch + (smallTray ? '' : '   ·   ' + bank))
      set(detail, smallTray ? bank : navData.action + (bug ? ' · ' + bug : ''))
      const showTarget = smallTray && !!bug
      if (status.hidden === showTarget) status.hidden = !showTarget
      if (showTarget) set(status, bug)
      table([
        [f.ground ? 'Ground speed' : 'Airspeed', round(f.v) + ' kt'],
        ['Altitude', height + ' ft'],
        ['Heading', h(course + (f.heading || 0))],
        ['Vertical', round(f.vs * 196.85) + ' fpm'],
      ])
    } else {
      // On phones thrust and gear are already in the throttle HUD and
      // ENG glass. Use that space for the two auxiliary instruments.
      const compact =
        (smallTray || innerWidth < 560) && game.classList.contains('cockpit')
      const fault = systemFault(f, c)
      set(
        header,
        compact
          ? 'MSL ' + height + ' ft'
          : fault || 'Thrust ' + round(f.power) + '%   ·   Gear ' + gear,
      )
      // Keep reverse and spoiler annunciation even during rollout.
      set(detail, compact ? 'T+ ' + standbyTime(f.t) : systemsText(f, c, false))
      if (status.hidden === compact) status.hidden = !compact
      if (compact) set(status, fault || systemsText(f, c, true))
      table([
        ['Flaps', round(f.flaps * 100) + '%'],
        ['Brake', round((f.brakePressure || 0) * 100) + '%'],
        ['Angle of attack', (f.alpha || 0).toFixed(1) + '°'],
        ['Load', (f.loadFactor || 1).toFixed(2) + ' g'],
      ])
    }
    const cv = mode === 1 ? map : scope
    cv.hidden = false
    glass(
      cv.getContext('2d'),
      f,
      c,
      mode,
      range,
      smallTray,
      false,
      smallTray,
      tapes,
      smallTray && innerWidth >= 560 && innerHeight <= 510 &&
        game.classList.contains('cockpit'),
    )
  }
  // A pilot with a raised seat cannot reach the glass below the sill.
  // Both primary HUD values provide direct access without a new toolbar.
  const gauges = [...game.querySelectorAll('#hud .gauge')]
  for (const gauge of gauges) {
    gauge.tabIndex = 0
    gauge.setAttribute('role', 'button')
    gauge.setAttribute('aria-controls', 'instrumentDock')
    gauge.setAttribute('aria-keyshortcuts', '1')
    gauge.title = 'Toggle primary flight display (1)'
    const toggle = () => {
      if (!game.hidden && $('#pauseMenu').hidden &&
          !game.classList.contains('review') && !game.classList.contains('impact'))
        show(mode === 0 ? -1 : 0)
    }
    on(gauge, 'click', toggle)
    on(gauge, 'keydown', event => {
      if (!event.repeat && event.key === 'Enter') {
        event.preventDefault()
        toggle()
      }
    })
  }
  function show(id) {
    mode = id
    commandDeck(id === 0 ? 'pfd-open' : 'pfd-closed')
    game.classList.toggle('withDock', id >= 0)
    panel.hidden = id < 0
    map.hidden = id !== 1
    scope.hidden = id < 0 || id === 1
    updateButton()
    buttons
      .slice(0, 3)
      .forEach((el, i) => el.setAttribute('aria-pressed', String(i === mode)))
    nav.setAttribute('aria-pressed', String(id === 1))
    for (const gauge of gauges)
      gauge.setAttribute('aria-expanded', String(id === 0))
    if (id >= 0) {
      displayDiscovered = true
      $('#instrumentHint')?.remove()
      const canvas = id === 1 ? map : scope
      canvas.setAttribute('aria-label', names[id] + ', tap to close')
      if (latest) refresh(latest)
    }
  }
  on(nav, 'click', () => show(mode === 1 ? -1 : 1))
  on(holder, 'click', () => show(-1))
  on(rangeButton, 'click', () => {
    if (mode === 1) return commandDeck('range')
    if (mode !== 0 || !smallTray) return
    tapes = !tapes
    updateButton()
    if (latest) refresh(latest)
  })
  on(game, 'deckrange', (e) => {
    scale = ranges.indexOf(e.detail)
    if (latest) refresh(latest)
  })
  buttons.forEach((b, i) => on(b, 'click', () => show(i === 3 ? -1 : i)))
  // A 3D panel changes the available viewport on pointerdown. Mobile
  // browsers may retarget its synthetic click to the newly visible chart,
  // closing it or pressing a different button with the same tap.
  let panelTap = false
  const capture = { capture: true, signal: controller.signal }
  document.addEventListener(
    'pointerdown',
    () => {
      panelTap = false
    },
    capture,
  )
  document.addEventListener(
    'click',
    (e) => {
      if (!panelTap || e.detail === 0) return
      panelTap = false
      e.preventDefault()
      e.stopImmediatePropagation()
    },
    capture,
  )
  on(game, 'deckfocus', (e) => {
    panelTap = true
    show(mode === e.detail ? -1 : e.detail)
  })
  on(window, 'keydown', (e) => {
    if (
      e.repeat ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      !$('#pauseMenu').hidden ||
      game.hidden ||
      game.classList.contains('impact')
    )
      return
    const id = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code)
    if (
      e.code === 'KeyU' &&
      game.classList.contains('cockpit') &&
      !document.body.classList.contains('basic')
    )
      toggleSeat()
    else if (e.code === 'KeyN') show(mode === 1 ? -1 : 1)
    else if (id >= 0) show(mode === id ? -1 : id)
  })
  nav.title = 'Navigation (N)'
  if (!c.route) {
    $('#avionics').hidden = false
    $('#avionics').classList.add('localOnly')
  }
  show(-1)
  return {
    update(f, message) {
      announce(message)
      refresh(f)
    },
    destroy() {
      controller.abort()
      observer.disconnect()
      seat.remove()
      $('#instrumentHint')?.remove()
      vector.remove()
      edge.remove()
      announce('')
      game.classList.remove('highSeat')
      commandDeck('seat-low')
      $('#avionics').classList.remove('localOnly')
      show(-1)
      game.append(map, scope)
      panel.remove()
    },
  }
}
