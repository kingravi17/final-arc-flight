import {captainNames,captainFor,chooseCaptain,radioCheck35} from './voice35.js'
import { routeStrip } from './assist.js'
import ports from './ports.js'
import { daily } from './flight.js'
import { speeds } from './fleet.js'
import { plan } from './route.js'
import { fleetOptions } from './dispatch.js'
const $ = (s) => document.querySelector(s)
export const pilots = captainNames
export function portrait(id) {
  return `<span class="portrait pilot${id}" aria-hidden="true"></span>`
}
const routes = [
  ['Alps', 'ZRH', 'INN'],
  ['Himalayas', 'DEL', 'IXL'],
  ['Western Ghats', 'BOM', 'PNQ'],
]
export function pilotDesk(page, launch, get, save) {
  let selected = captainFor()
  const list = ports
    .map((a) => `<option value="${a.id}">${a.id} · ${a.city}</option>`)
    .join('')
  page(`<div class="tag">Full flight &nbsp; / &nbsp; Unranked</div><h2>Pilot mode</h2>
 <p>Tap a captain for a radio check. Their voice follows you into missions and full flights.</p>
 <div class="captains">${pilots.map((name, id) => `<button class="choice" data-captain="${id}" aria-pressed="${selected === id}">${portrait(id)}<span><small>Captain</small>${name}</span></button>`).join('')}</div>
 <div class="presets">${routes.map(([label], i) => `<button data-route="${i}">${label}</button>`).join('')}</div>
 <form id="crewPlan">
 <div class="pair"><label>Depart<select id="fromPort">${list}</select></label><label>Arrive<select id="toPort">${list}</select></label></div>
 <div id="pilotProfile"></div>
 <label>Aircraft<select id="craft">${fleetOptions()}</select></label>
 <div class="pair"><label>Weather<select id="met"><option>Clear</option><option>Live</option><option>Rain</option><option>Haze</option></select></label><label>Light<select id="sun"><option>Day</option><option>Dawn</option><option>Dusk</option><option>Night</option></select></label></div>
 <label>At departure<select id="command"><option>Captain flies</option><option>I fly</option></select></label>
 </form><div id="crewBrief" aria-live="polite"></div><button class="primary" id="boardFlight" form="crewPlan">Start pilot flight</button>
 <p>Tap the captain’s portrait or press P to exchange control. Moving the stick takes over immediately. Use 1× to change simulation speed.</p>`)
  const from = $('#fromPort'),
    to = $('#toPort'),
    craft = $('#craft')
  craft.selectedIndex = get('craft6') || 0
  let route
  const refresh = () => {
    if (from.value === to.value)
      to.selectedIndex = (from.selectedIndex + 1) % ports.length
    for (const el of to.options) el.disabled = el.value === from.value
    route = plan(
      ...[from, to].map((el) => ports.find((p) => p.id === el.value)),
    )
    const { from: a, to: b } = route
    for (const btn of document.querySelectorAll('[data-route]')) {
      const [, u, v] = routes[btn.dataset.route]
      btn.setAttribute('aria-pressed', a.id === u && b.id === v)
    }
    routeStrip($('#pilotProfile'), route)
    const { vr, ref } = speeds({ aircraft: craft.selectedIndex })
    const brief = $('#command').selectedIndex
      ? `You have the controls. Rotate at ${vr} kt out of ${a.city}. Approach ${b.city} at ${ref} kt.`
      : `I’ll rotate at ${vr} kt out of ${a.city} and fly the approach to ${b.city} at ${ref} kt.`
    $('#crewBrief').innerHTML = `<b>Capt. ${pilots[selected]}</b>${brief}`
  }
  for (const b of document.querySelectorAll('.choice'))
    b.onclick = () => {
      selected = +b.dataset.captain
      chooseCaptain(selected)
      radioCheck35(selected)
      for (const el of document.querySelectorAll('.choice'))
        el.setAttribute('aria-pressed', el === b)
      refresh()
    }
  for (const b of document.querySelectorAll('[data-route]'))
    b.onclick = () => {
      const [, a, d] = routes[b.dataset.route]
      from.value = a
      to.value = d
      refresh()
    }
  from.onchange = to.onchange = craft.onchange = $('#command').onchange = refresh
  $('[data-route]').click()
  $('#crewPlan').onsubmit = (e) => {
    e.preventDefault()
    save('craft6', craft.selectedIndex)
    const vis = $('#met').value
    launch({
      ...daily(),
      captain: selected,
      practice: true,
      route,
      a: route.from,
      aircraft: craft.selectedIndex,
      pilotView: true,
      takeoff: true,
      autopilot: !$('#command').selectedIndex,
      live: vis === 'Live',
      vis: vis === 'Live' ? 'Clear' : vis,
      time: $('#sun').value,
      cross: 3,
      head: 5,
      gust: 0.3,
      wet: vis === 'Rain',
      hard: false,
      objective: 0,
    })
  }
}
export function captainReport(f, route, c = {}) {
  const dest = route.to
  switch (f.phase) {
    case 'ROLL':
      return f.v < 45
        ? 'Setting takeoff power.'
        : f.v < (f.perf?.vr ?? f.speedBug ?? speeds(c, f).vr)
          ? 'Airspeed rising.'
          : 'Rotating.'
    case 'CLIMB':
      return f.gear > 0.01 && f.h < 200 && f.sector !== 1
        ? f.gear > 0.98
          ? 'Positive climb.'
          : 'Gear coming up.'
        : f.sector === 1
          ? 'Climbing toward ' + dest.city + '.'
          : 'Climbing out of ' + route.from.city + '.'
    case 'CRUISE':
      return 'On course for ' + dest.city + '.'
    case 'DESCENT':
      return f.d > 20500
        ? 'Descending toward ' + dest.city + '.'
        : f.gear > 0.02 && f.gear < 0.99
          ? 'Lowering the gear.'
          : 'Lining up for ' + dest.rwy + '.'
    case 'FINAL':
      return f.gear < 0.99
        ? 'Lowering the gear.'
        : 'Runway ' + dest.rwy + ' in sight.'
    case 'FLARE':
      return 'Thrust idle. Flaring.'
    case 'BRAKE':
      return f.v < 20 ? 'Slowing to a stop.' : 'Touchdown. Braking.'
    default:
      return 'I have the controls.'
  }
}
export function crewDisplay(c, exchange) {
  const pilot = $('#crew')
  pilot.hidden = c.captain == null
  if (pilot.hidden) return () => {}
  const name = pilots[c.captain]
  pilot.innerHTML =
    portrait(c.captain) + '<span><strong></strong><span></span></span>'
  pilot.onclick = exchange
  const title = pilot.querySelector('strong'),
    msg = pilot.querySelector('span span')
  let last = ''
  return (f, warning) => {
    const key =
      warning || (f.ap ? captainReport(f, c.route, c) : name + ' standing by.')
    if (last === key && pilot.classList.contains('hand') === !f.ap) return
    last = key
    pilot.classList.toggle('hand', !f.ap)
    title.textContent = f.ap
      ? 'Capt. ' + name + ' · Take over'
      : 'Your controls · Hand back'
    pilot.setAttribute(
      'aria-label',
      f.ap ? 'Take controls from ' + name : 'Let ' + name + ' fly',
    )
    msg.textContent = key
  }
}
