import test from 'node:test'
import assert from 'node:assert/strict'
import {
  daily,
  day,
  start,
  step,
  measure,
  grade,
  papi,
  clamp,
} from './public/flight.js'
import { validate, localBoard } from './public/board.js'
import { describe, makeRun } from './public/runs34.js'
import { validRun } from './functions/runs34.js'
function verifyFlight(c,f) {
  const run = makeRun(describe(c),c,f)
  const body = JSON.parse(JSON.stringify({...run,receipt:'a'.repeat(32),scope:'stats'}))
  assert.equal(body.outcome,'success',body.id)
  assert.ok(validRun(body),JSON.stringify(body))
}
function sim(c, control) {
  const f = start(c)
  for (let i = 0; !f.done && i < 15000; i++)
    step(
      f,
      c,
      { x: 0, y: 0, throttle: f.ground ? 0 : 48, gear: 1, brake: true, ...control(f, c) },
      1 / 60,
    )
  assert.ok(f.done)
  return measure(f)
}
const c = daily(),
  guide = (f, d) => ({
    y: f.h > 12 ? clamp(((300 - f.z) * 0.0524 - f.h) * 0.025, -0.18, 0.18) : 0,
    x: f.ground
      ? 0
      : clamp(-f.x * 0.035 - (f.yaw + d.cross * 0.075) * 0.19, -1, 1),
  })
test('UTC cycle, flight dynamics and PAPI across all airports', () => {
  const ids = new Set()
  for (let i = 0; i < 365; i++) {
    const d = daily(day(i))
    assert.deepEqual(d, daily(day(i)))
    ids.add(d.a.id)
    if (d.hard) assert.ok(Math.abs(d.cross) >= 16)
    assert.ok(Math.abs(d.cross) <= 25)
    assert.equal(papi(start(d)), 2)
    const m = sim(d, guide)
    assert.equal(m.crash, '', d.date + ' ' + d.a.id)
    assert.ok(m.seconds > 60 && m.td >= 0 && m.td < d.a.len)
  }
  assert.equal(ids.size, 36)
})
test('wet stops longer, off-field impact scores zero', () => {
  const dry = sim({ ...c, wet: false }, guide),
    wet = sim({ ...c, wet: true }, guide)
  assert.ok(wet.stop > dry.stop)
  const crash = sim(c, () => ({ y: -1, x: c.side }))
  assert.ok(crash.crash)
  assert.equal(grade(c, crash).score, 0)
})
test('perfect score, telemetry validation, aggregate and best only', () => {
  const m = sim(c, guide)
  assert.equal(
    grade(c, { td: 300, stop: c.target, offset: 0, sink: 99, bank: 0 }).score,
    1000,
  )
  const b = {
    date: day(),
    pilot: '1'.repeat(32),
    attempt: '2'.repeat(32),
    name: 'Pilot',
    country: 'IN',
    score: grade(c, m).score,
    m,
  }
  assert.ok(validate(b))
  for (const change of [
    { date: day(-1) },
    { score: 1001 },
    { m: { ...m, stop: m.td } },
    { m: { ...m, bank: -1 } },
    { name: '<svg>' },
  ])
    assert.ok(!validate({ ...b, ...change }))
  const results = localBoard(
    [b, { ...b, m: { crash: 'impact' }, score: 0 }],
    b.pilot,
  )
  assert.equal(results.rows.length, 1)
  assert.equal(results.rows[0].score, b.score)
  assert.equal(results.crashes, 1)
  assert.equal(results.attempts, 2)
})
test('advanced control surfaces move over time and rudder produces slip', () => {
  const d = { ...c, manual: true, early: true, gust: 0 }
  const f = start(d)
  const u = { gear: 1, flaps: 1, throttle: 48, rudder: 1, x: 0, y: 0 }
  for (let i = 0; i < 60; i++) step(f, d, u, 1 / 60)
  assert.ok(f.gear > 0.19 && f.gear < 0.21)
  assert.ok(f.flaps > 0.61 && f.flaps < 0.64)
  assert.ok(f.slip > 6)
  for (let i = 0; i < 270; i++) step(f, d, u, 1 / 60)
  assert.equal(f.gear, 1)
  assert.equal(f.flaps, 1)
})
test('headwind alters ground speed, drift reverses and shear reduces indicated airspeed', () => {
  function sample(c, z = -4550) {
    const d = { ...c, manual: true, gust: 0 }
    const f = { ...start(d), z }
    for (let i = 0; i < 120; i++)
      step(f, d, { x: 0, y: 0, throttle: 48 }, 1 / 60)
    return f
  }
  const still = sample({ ...c, head: 0, cross: 0 })
  assert.ok(
    still.groundSpeed - sample({ ...c, head: 15, cross: 0 }).groundSpeed > 12,
  )
  assert.ok(sample({ ...c, cross: 16 }).x - sample({ ...c, cross: -16 }).x > 25)
  const burst = sample({ ...c, shear: true }, -1190)
  assert.ok(burst.shear && burst.v < sample(c, -1190).v)
})
test('each guided daily landing passes the same scoring checks as the worker', () => {
  const saved = Date.now,
    now = saved()
  try {
    for (let i = 0; i < 365; i++) {
      Date.now = () => now + 86400000 * i
      const challenge = daily(),
        m = sim(challenge, guide)
      assert.ok(
        validate({
          date: day(),
          pilot: 'a'.repeat(32),
          attempt: 'b'.repeat(32),
          name: 'Flight',
          country: 'IN',
          score: grade(challenge, m).score,
          m,
        }),
        day() + JSON.stringify(m),
      )
    }
  } finally {
    Date.now = saved
  }
})
import { loadSite } from './public/geography.js'
import ports from './public/ports.js'
test('36 runway-relative terrain grids, airfield features and flyable approaches', async () => {
  for (const a of ports) {
    const geo = await loadSite(a)
    assert.ok(geo && geo.id === a.id, a.id)
    assert.equal(geo.cover.length, 147456)
    assert.equal(geo.dem.length, 21025)
    assert.ok(
      geo.osm.taxi.length && geo.osm.apron.length && geo.osm.buildings.length,
      a.id,
    )
    assert.ok(geo.altitude(0, 300) === 0)
    const m = sim({ ...c, a, geo }, guide)
    assert.equal(m.crash, '', a.id)
  }
})

import { warning, impactFrame } from './public/alerts.js'
test('takeoff and climb to 500 ft on all runways', async () => {
  for (const a of ports) {
    const d = {
      ...c,
      takeoff: true,
      a,
      geo: await loadSite(a),
      cross: 0,
      head: 0,
      gust: 0,
    }
    const f = start(d)
    for (let i = 0; i < 8000 && !f.done; i++)
      step(
        f,
        d,
        {
          x: 0,
          y: f.rolling && f.v >= 136 ? 1 : 0,
          throttle: 100,
          gear: f.h > 8 ? 0 : 1,
          flaps: 0.5,
        },
        1 / 60,
      )
    assert.ok(
      !f.crash && f.done && f.liftoff < a.len && f.h >= 152,
      a.id + ' ' + f.crash,
    )
  }
})
test('terrain lookahead, suppressed runway warning, impact deceleration', () => {
  const f = { ...start(c), z: -1000, h: 30, vz: 72, vs: -5, x: 0 }
  assert.match(warning(c, f), /TERRAIN/)
  assert.equal(warning(c, { ...f, z: 100, gear: 1 }), '')
  assert.ok(impactFrame(f, 1).v < f.v)
})
test('land and water short of threshold both produce named zero-score crashes', () => {
  for (const water of [true, false]) {
    const d = {
      ...c,
      geo: { altitude: () => 0, ground: () => (water ? 7 : 2) },
    }
    const m = sim(d, () => ({ y: -1 }))
    assert.equal(m.crash, water ? 'Water impact' : 'Off runway')
    assert.equal(grade(d, m).score, 0)
  }
})
import { plan, initRoute, routeStep } from './public/route.js'
test('route navigation, configuration, crosswind approach and autobrake at all destinations', async () => {
  for (let i = 0; i < ports.length; i++) {
    const route = plan(ports[i], ports[(i + 1) % ports.length])
    route.originGeo = await loadSite(route.from)
    route.destGeo = await loadSite(route.to)
    const d = {
      ...daily('2026-12-24'),
      route,
      practice: true,
      cross: i % 2 ? -19 : 17,
      head: i % 10,
      wet: true,
    }
    initRoute(d)
    const f = { ...start(d), ap: true, selected: [15, 25, 35][i % 3] },
      u = { gear: 1, flaps: 0.5 }
    const phases = new Set()
    for (let k = 0; k < 330000 && !f.done; k++) {
      routeStep(f, d, u, d.sector === 1 && f.d > 6600 ? 0.5 : 1 / 60)
      phases.add(f.phase)
    }
    assert.ok(
      f.done && !f.crash && f.ground && f.v === 0,
      route.from.id + '-' + route.to.id + ' ' + f.crash,
    )
    verifyFlight(d,f)
    assert.ok(f.contact && Math.abs(f.contact.offset) < 5 && f.z < route.to.len)
    assert.ok(
      phases.has('CLIMB') &&
        phases.has('CRUISE') &&
        phases.has('DESCENT') &&
        phases.has('FINAL'),
    )
    assert.equal(d.a.id, route.to.id)
    initRoute(d)
    assert.equal(d.a.id, route.from.id)
  }
})
test('hand flight and autopilot recapture use the same aircraft state', () => {
  const route = plan(ports[0], ports[1])
  const d = { ...daily(), route, cross: 0, head: 0, wet: false }
  initRoute(d)
  const f = { ...start(d), ap: false },
    u = { gear: 1, flaps: 0.5, throttle: 100, x: 0, y: 0 }
  for (let i = 0; i < 54000 && !f.done; i++) {
    if (f.t < 37) {
      u.y = f.rolling && f.v >= 136 ? 1 : 0
      u.x = f.t > 31 ? 0.42 : 0
    } else f.ap = true
    routeStep(f, d, u, d.sector === 1 && f.d > 6600 ? 0.5 : 1 / 60)
  }
  assert.ok(
    f.liftoff &&
      f.ground &&
      f.done &&
      !f.crash &&
      Math.abs(f.contact.offset) < 4,
  )
})

import { position, corridor } from './public/earth.js'
import coords from './public/coords.js'
import cities from './public/cities.js'
import { conditions } from './public/live.js'
test('distance and spherical projection including trans-Pacific routes', () => {
  for (const a of ports)
    for (const b of ports) {
      if (a === b) continue
      const r = plan(a, b),
        p = position(r, r.length)
      assert.ok(r.length > 100000 && r.length === r.km * 1000)
      assert.ok(
        Math.abs(p.lat - coords[b.id][0]) < 1e-5 &&
          Math.abs(p.lon - coords[b.id][1]) < 1e-5,
      )
    }
  const r = plan(ports[0], ports[1])
  assert.ok(Math.abs(r.km - 1136) < 2)
  assert.ok(corridor(r, cities).some((c) => c.name === 'Mumbai'))
})
test('wind interpolation and weather fallback', () => {
  const c = { live: true, route: { length: 1e6 } }
  conditions(c, 0, 0, 0)
  assert.match(c.report, /Offline/)
  const w = {
    time: '2026-12-24T09:00',
    weather_code: 63,
    wind_speed_10m: 10,
    wind_direction_10m: 90,
    wind_speed_300hPa: 70,
    wind_direction_300hPa: 180,
  }
  c.observations = [w, w]
  conditions(c, 0, 0, 0)
  assert.ok(c.wet && c.cross === -10 && c.vis === 'Rain')
  conditions(c, 500000, 10000, 0)
  assert.ok(c.head === -70)
})
import { missions, dispatch, progress, evaluate } from './public/missions.js'
import { fleet, monitor, obstacles } from './public/fleet.js'
import { warning as alertText } from './public/alerts.js'
test('All mission objectives are achievable with every airframe', async () => {
  for (let ac = 0; ac < fleet.length; ac++)
    for (const m of missions) {
      // The ship uses a single fixed naval jet. Its reference flight runs in carrier23-test.js.
      if (m.options.carrier) continue
      const c = dispatch(m, ac, false)
      if (c.route) {
        c.route.destGeo = await loadSite(c.route.to)
        c.route.originGeo = await loadSite(c.route.from)
        initRoute(c)
      } else c.geo = await loadSite(c.a)
      const f = { ...start(c), ap: !!c.route }
      let applyBrake = false
      for (let i = 0; i < 33000 && !f.done; i++) {
        const target = c.gates?.[f.passed || 0]?.x || 0
        const x = f.rolling
          ? -f.x * 0.12
          : c.takeoff
            ? 0
            : clamp(
                (target - f.x) * 0.035 - (f.yaw + c.cross * 0.075) * 0.19,
                -1,
                1,
              )
        const u = {
          x,
          y:
            f.rolling && f.v >= fleet[ac].vr
              ? 1
              : f.h > 12 && !c.takeoff
                ? clamp(((300 - f.z) * 0.0524 - f.h) * 0.025, -0.18, 0.18)
                : 0,
          gear: c.takeoff && f.h > 8 ? 0 : 1,
          flaps: c.takeoff ? 0.5 : 1,
          throttle: c.takeoff ? (f.abortNow ? 0 : 100) : f.ground ? 0 : 48,
          brake: f.abortNow || (f.ground && !c.wet && f.z > 380),
        }
        // Track lateral velocity rather than using a fixed crab correction for all wings.
        if (c.zone && !f.ground)
          u.x = clamp(-f.x * .025 - (f.vx || 0) * .095 - f.roll * .008, -.6, .6)
        if (c.zone || (c.wet && !c.takeoff)) {
          if (c.zone && f.h > 9 && !f.contact)
            u.y = clamp(((c.zone.aim - (c.wet ? 4 : 30) - f.z)*.0524 - f.h)*.028, -.22,.22)
          // Steady back pressure near the ground cushions a faster sink.
          if (c.zone && f.h < 6.8 && !f.contact) u.y = c.wet ? .22 : .06
          if (f.ground) {
            if (!applyBrake && i % 10 === 0) {
              const trial={...f}
              for(let j=0;j<500 && !trial.done;j++)
                step(trial,c,{...u,brake:true},.1)
              applyBrake=trial.z>=c.target-8
            }
            u.brake=applyBrake
          }
        }
        if (c.route) {
          routeStep(f, c, u, c.sector === 1 && f.d > 6600 ? 0.5 : 1 / 60)
          if (f.d <= 5000) {
            f.ap = false
            f.handFinal = true
          }
        } else step(f, c, u, 1 / 60)
        progress(c, f)
      }
      assert.ok(
        evaluate(c, f),
        JSON.stringify([m.name, ac, f.crash, f.z, f.contact]),
      )
      verifyFlight(c,f)
    }
})
test('engine spool, stall onset and recovery, missed gate', () => {
  const speed = []
  for (let i = 0; i < fleet.length; i++) {
    const c = dispatch(missions[0], i, false),
      f = start(c)
    for (let j = 0; j < 180; j++)
      step(f, c, { throttle: 100, x: 0, y: 0 }, 1 / 60)
    speed.push(f.v)
    const power = f.power
    step(f, c, { throttle: 0, x: 0, y: 0 }, 1 / 60)
    assert.ok(f.power < power && f.power > power * 0.9)
    const approach = dispatch(missions[1], i, false),
      a = start(approach)
    let alarm = false,
      stall = false
    for (let j = 0; j < 550 && !a.done; j++) {
      step(
        a,
        approach,
        {
          x: 0,
          y: j < 260 ? 1 : j < 315 ? -0.6 : 0,
          throttle: j < 260 ? 48 : 90,
          gear: 1,
          flaps: 1,
        },
        1 / 60,
      )
      alarm ||= alertText(approach, a).includes('STALL RISK')
      stall ||= a.stall
    }
    assert.ok(alarm && stall && !a.stall && !a.done)
  }
  assert.ok(speed[1] > speed[0] && speed[0] > speed[2])
  const c = dispatch(missions[2], 0, false),
    f = { ...start(c), x: 200, z: -3449 }
  progress(c, f)
  assert.ok(f.done && !evaluate(c, f))
})
test('clearance, building footprint, tip and tail contact', () => {
  const index = obstacles()
  index.add(0, 0, 40, 30, 21, 0, [-20, -15, 20, -15, 20, 15, -20, 15])
  const c = { geo: { altitude: () => 2, roof: index.roof } }
  const f = { h: 21, x: 0, z: 0, heading: 0, roll: 0, attitude: 0 }
  monitor(f, c)
  assert.equal(f.clearance, 19)
  assert.ok(!f.done)
  f.h = 15
  monitor(f, c)
  assert.equal(f.crash, 'Obstacle impact')
  const tip = { ...f, done: false, z: 90, h: 3, roll: 28 }
  monitor(tip, c)
  assert.equal(tip.crash, 'Wing strike')
  const tail = { ...f, done: false, z: 90, h: 2.5, attitude: 22 }
  monitor(tail, c)
  assert.equal(tail.crash, 'Tail strike')
})
import { data, density, initial } from './public/realistic.js'
const jet7 = {
  ...daily(),
  a: { elev: 39, len: 3509 },
  real: true,
  manual: true,
  practice: true,
  load: 100,
  temp: 15,
  qnh: 1013,
  cross: 0,
  head: 0,
  gust: 0,
  wet: false,
  aircraft: 0,
}
function fly7(opts, armed = true, rev = true) {
  const c = { ...jet7, ...opts },
    f = start(c),
    power = c.takeoff ? 0 : initial(c,1).power // add thrust with gear extension
  let flare
  f.armed = armed
  for (let i = 0; i < 10000 && !f.done; i++) {
    if (f.rolling && f.t >= 6) f.parking = false
    if (f.h < 8 && !c.takeoff) flare ??= f.t
    if (f.ground) f.revOn = rev
    step(
      f,
      c,
      {
        x: 0,
        y: c.takeoff ? +(f.rolling && f.v >= f.perf.vr) : +(f.t - flare < 0.35),
        gear: +(!c.takeoff || f.rolling),
        flaps: c.takeoff ? 0.5 : 1,
        brake: f.ground,
        throttle: c.takeoff ? 100 : flare ? 0 : power,
      },
      1 / 60,
    )
    if (f.parking) assert.equal(f.z, 38)
  }
  assert.ok(f.done && !f.crash, f.crash || 'Timeout')
  return f
}
test('Realistic operations across all jets', () => {
  for (let aircraft = 0; aircraft < 3; aircraft++) {
    const dep = fly7({ aircraft, takeoff: true })
    assert.ok(dep.gear === 0 && dep.h >= 152.4)
    const land = fly7({ aircraft })
    assert.ok(land.v === 0 && land.contact.sink < 750)
  }
})
test('Density, weight and runway performance', () => {
  assert.ok(data({ ...jet7, load: 115 }).vr > data(jet7).vr)
  assert.ok(density({ ...jet7, temp: 40, qnh: 980 }) < density(jet7))
  const departure = fly7({ takeoff: true })
  for (const cond of [{ temp: 42 }, { load: 112 }, { qnh: 960 }])
    assert.ok(fly7({ ...cond, takeoff: true }).liftoff > departure.liftoff)
  const land = fly7({})
  assert.ok(fly7({ wet: true }).z > land.z)
  assert.ok(fly7({}, false, true).z > land.z)
  assert.ok(fly7({}, true, false).z > land.z)
})
test('Realistic holds bank, pitch and responds to overpull', () => {
  const f = start(jet7)
  const tick = (x, y) =>
    step(f, jet7, { x, y, flaps: 1, gear: 1, throttle: 32 }, 1 / 60)
  for (let i = 0; i < 24; i++) tick(1, 1)
  for (let i = 0; i < 120; i++) tick(0, 0)
  assert.ok(f.roll > 7 && f.pitch > 3)
  for (let i = 0; i < 900 && !f.done && !f.stall; i++) tick(0, 1)
  assert.ok(f.stall)
})
import { track, lineup } from './public/traffic.js'
test('Aircraft traffic touches down, brakes, turns and rotates continuously', () => {
  const landing = track(-6)
  assert.ok(landing.y > 10 && landing.gear === 1)
  assert.equal(track(0).y, 0)
  assert.equal(track(12).braking, true)
  assert.equal(track(60).phase, 'Taxi')
  assert.equal(track(60, -1).x, -58)
  assert.equal(track(lineup).phase, 'Takeoff')
  assert.ok(track(lineup + 23).y > 20)
  assert.equal(track(lineup + 26).gear, 0)
  let prev = landing
  for (let i = -599; i < Math.ceil((lineup + 31) * 100); i++) {
    const p = track(i / 100)
    assert.ok(p.y >= 0 && p.x >= 0 && p.x <= 58)
    assert.ok(Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) < 0.9)
    prev = p
  }
})
test('Airport traffic clears every ranked final before the player reaches the threshold', () => {
  for (let t = 0; t < 52; t += 0.1) {
    const jet = track(lineup + t + 5)
    assert.ok(jet.z - (-4550 + 110 * t) > 900 || jet.y > 120)
  }
})
