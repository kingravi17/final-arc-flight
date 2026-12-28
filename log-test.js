import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import {
  daily,
  day,
  step,
  start,
  clamp,
  measure,
  grade,
} from './public/flight.js'
import { flightRecord, point } from './public/recorder.js'
import { bounds, getScore } from './public/records.js'
import { dispatch, missions, progress } from './public/missions.js'
import { journalAPI } from './functions/log.js'
const a = 'a'.repeat(32),
  b = 'b'.repeat(32)
const pilotID = (n) => n.toString(16).padStart(32, '0')
function lab() {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync('schema.sql', 'utf8'))
  const sql = { exec: (q, ...args) => db.prepare(q).all(...args) }
  async function request(q, body, pilot = a, code = 200) {
    const r = await journalAPI(
      new Request('http://local/api/log?' + q, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', 'X-Arc-Pilot': pilot },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
      sql,
    )
    const res = await r.json()
    assert.equal(r.status, code, JSON.stringify(res).slice(0, 200))
    return res
  }
  function publish(day, pilot, attempt, score) {
    db.prepare('INSERT INTO flights VALUES(?,?,?,?,?,?,?,?,?)').run(
      day,
      attempt,
      pilot,
      'Pilot ' + pilot[0],
      'IN',
      score,
      score === 0 ? 1 : 0,
      Date.now(),
      'test',
    )
  }
  return { request, publish, db }
}
function fly(c = daily(), attempt = a, pilot = a, crash = false) {
  const f = start(c),
    rec = flightRecord(c, f, attempt, pilot),
    initial = rec.snapshot(f)
  let paused
  while (!f.done && f.t < 190) {
    const u = {
      x: crash
        ? 1
        : f.ground
          ? 0
          : clamp(-f.x * 0.035 - (f.yaw + c.cross * 0.075) * 0.19, -1, 1),
      y:
        f.h > 12 ? clamp(((300 - f.z) * 0.0524 - f.h) * 0.025, -0.18, 0.18) : 0,
      throttle: f.ground ? 0 : 48,
      gear: 1,
      brake: true,
    }
    step(f, c, u, 1 / 60)
    if (c.mission) progress(c, f)
    rec.sample(f)
    if (!paused && f.t > 2) paused = rec.snapshot(f)
  }
  assert.ok(f.done)
  return { f, initial, paused, row: rec.snapshot(f) }
}
test('start, checkpoint, finish and publication preserve one complete path and one pilot', async () => {
  const { request, publish } = lab()
  const c = daily(),
    { initial, paused, row, f } = fly(c)
  await request('', initial)
  await request('', paused)
  const response = await request('', row)
  assert.equal(response.score, grade(c, measure(f)).score)
  await request('', paused)
  await request('', row)
  publish(row.date, a, row.attempt, row.score)
  const group = await request('view=radar')
  assert.equal(group.totals.attempts, 1)
  assert.equal(group.totals.points, row.score)
  assert.deepEqual(group.rows[0].points, row.points)
  assert.ok(row.points.length > 20 && row.points.length <= 128)
  assert.ok(!JSON.stringify(group).includes(a))
  assert.ok(!JSON.stringify(group).includes('Pilot a'))
  assert.equal((await request('view=history', null, b)).totals.attempts, 0)
})
test('A crash and a restart count as distinct outcomes and an old checkpoint cannot overwrite them', async () => {
  const { request } = lab()
  const { row } = fly(daily(), a, a, true)
  assert.equal(row.outcome, 'failure')
  const c = daily(),
    f = start(c),
    rec = flightRecord(c, f, b, a)
  const active = rec.snapshot(f),
    aborted = rec.snapshot(f, 'Restarted')
  await request('', row)
  await request('', aborted)
  await request('', active)
  const t = (await request('view=history')).totals
  assert.equal(t.aborted, 1)
  assert.equal(t.failure, 1)
  assert.equal(t.success, 0)
})
test('Missions score on verified completion. Unfinished and forged runs cannot win.', async () => {
  const { request } = lab(),
    c = dispatch(missions[1], 0, false)
  const { row, initial } = fly(c)
  assert.equal(row.outcome, 'success')
  await request('', initial)
  const result = await request('', { ...row, score: 100000 })
  assert.equal(result.score, getScore(row))
  assert.equal((await request('view=rank&period=all&mission=1')).rank, 1)
  assert.equal((await request('view=rank&period=all&mission=2')).rank, 0)
  assert.equal((await request('view=rank&period=all')).rank, 0)
  await request('', { ...row, attempt: b, m: { ...row.m, v: 160 } }, a, 400)
  await request(
    '',
    {
      ...row,
      attempt: b,
      points: [
        [0, 0, -4550, 255],
        [0.4, 0, 900, 0],
      ],
    },
    a,
    400,
  )
  await request('', { ...row, pilot: b }, b, 400)
  await request('view=history', null, '', 400)
  await request('view=radar&date=2300-03-03', null, a, 400)
})
test('Prior daily submissions survive the migration. UTC weekly and monthly totals count one best score each day', async () => {
  const { request, publish, db } = lab()
  const date = '2025-03-31'
  publish('2025-03-30', a, pilotID(1), 800)
  publish(date, a, pilotID(2), 300)
  publish(date, a, pilotID(3), 930)
  publish('2025-04-01', a, pilotID(4), 730)
  publish(date, b, pilotID(5), 950)
  db.exec(readFileSync('schema.sql', 'utf8'))
  for (const [period, rank, score] of [
    ['day', 2, 930],
    ['week', 1, 1660],
    ['month', 1, 1730],
    ['all', 1, 2460],
  ]) {
    const result = await request('view=rank&date=' + date + '&period=' + period)
    assert.equal(result.rank, rank)
    assert.equal(result.rows.find((r) => r.mine).score, score)
  }
  assert.deepEqual(bounds('week', '2025-03-30'), ['2025-03-24', '2025-03-30'])
  assert.deepEqual(bounds('month', '2024-02-04'), ['2024-02-01', '2024-02-29'])
  assert.equal((await request('view=history')).totals.attempts, 4)
  const old = await request('view=radar&date=' + date)
  assert.equal(old.totals.attempts, 3)
  assert.ok(old.rows.every((r) => !r.points.length))
})
test('Members outside top 50 still get their rank. Daily export pages have no omissions or duplicate rows.', async () => {
  const { request, publish } = lab()
  for (let i = 0; i < 145; i++) publish(day(), pilotID(i), pilotID(i), 900 - i)
  const ranks = await request('view=rank', null, pilotID(144))
  assert.equal(ranks.rows.length, 50)
  assert.equal(ranks.rank, 145)
  let page,
    rows = []
  do {
    page = await request('view=radar' + (page ? '&before=' + page.next : ''))
    rows.push(...page.rows)
  } while (page.next)
  assert.equal(new Set(rows.map((r) => r.id)).size, 145)
  assert.equal(rows.length, 145)
})
test('Interrupted flights become abandoned after five minutes and can resume later', async () => {
  const { request, db } = lab(),
    { initial, row } = fly()
  await request('', initial)
  db.exec('UPDATE journeys SET stamp=0')
  assert.equal((await request('view=radar')).totals.aborted, 1)
  await request('', row)
  assert.equal((await request('view=radar')).totals.aborted, 0)
})
test('Full routes retain both endpoints and absolute positions across sector switches', () => {
  const c = dispatch(missions[8], 0, true)
  const { route: r } = c
  const f = start(c)
  c.sector = 0
  const rec = flightRecord(c, f, a, a)
  c.sector = 1
  f.h = 4000
  for (let i = 0; i < 9500; i++) {
    f.t += 1
    f.z += 10
    rec.sample(f)
  }
  c.sector = 2
  Object.assign(f, { z: 900, h: 0, t: 9600 })
  const final = rec.snapshot(f, 'Exited')
  assert.equal(final.points[0][2], Math.round(38 - r.length))
  assert.deepEqual(point(c, f), [9600, 0, 900, 0])
  assert.deepEqual(final.points.at(-1), [9600, 0, 900, 0])
  assert.ok(final.points.length <= 128)
})
import { missionBreakdown, byCode } from './public/records.js'
import { loadSite } from './public/geography.js'
test('Coastal sites contain no extreme isolated peaks from corrupt survey samples', async () => {
  for (const [id, cap] of Object.entries({
    SAN: 285,
    JFK: 110,
    GOI: 165,
    DOH: 70,
    HND: 115,
    SYD: 190,
    MLE: 10,
  })) {
    const g = await loadSite(byCode[id])
    assert.ok(Math.max(...g.dem) <= cap, id)
    if (id === 'SAN') assert.ok(g.altitude(-2295, 675) < 10)
  }
})
test('Displayed mission components match the logged total at every ring precision', () => {
  const c = dispatch(missions[2], 0, false)
  for (let i = 0; i <= 100; i++) {
    const f = {
      passed: 3,
      done: true,
      ringOffsets: c.gates.map((g) => (i * g.radius) / 100),
    }
    const parts = missionBreakdown(c, f)
    assert.equal(
      parts.reduce((s, x) => s + x.max, 0),
      1000,
    )
    assert.equal(
      parts.reduce((s, x) => s + x.earned, 0),
      Math.max(1, 1000 - 10 * i),
    )
    assert.ok(parts.every((x) => x.earned >= 0 && x.earned <= x.max))
  }
})
test('Arrival starts a new sampling interval even after a long cruise', () => {
  const c = dispatch(missions[8], 0, false),
    f = start(c)
  c.route.length = 12000000
  c.sector = 0
  const log = flightRecord(c, f, a, a)
  c.sector = 1
  Object.assign(f, { t: 55000, z: c.route.length - 12000, h: 780 })
  log.sample(f)
  c.sector = 2
  Object.assign(f, { t: 55007, z: -6250, h: 343 })
  log.sample(f)
  for (let i = 1; i <= 90; i++) {
    f.t++
    f.z += 70
    f.h -= 3
    log.sample(f)
  }
  const row = log.snapshot(f, 'Exited')
  assert.ok(row.points.filter((x) => x[2] > -5000).length > 20)
  assert.ok(row.points.some((x) => x[2] === -6250))
})

test('All six takeoff combinations earn full liftoff points at the briefing speed', async () => {
  const { request } = lab()
  for (const mission of [0, 6])
    for (const craft of [0, 1, 2]) {
      const c = dispatch(missions[mission], craft, true),
        f = start(c)
      const rec = flightRecord(c, f, pilotID(200 + mission * 10 + craft), a)
      let rotation
      while (f.t < 70 && !f.done) {
        if (f.v >= [136, 124, 148][craft]) rotation ??= f.t
        step(
          f,
          c,
          {
            gear: f.h > 8 ? 0 : 1,
            flaps: 0.5,
            x: f.rolling ? clamp(-f.x * 0.12, -1, 1) : 0,
            y: +(f.rolling && f.t - rotation >= 0.25),
            throttle: Math.min(100, f.t * 30),
            brake: false,
          },
          1 / 60,
        )
        progress(c, f)
        rec.sample(f)
      }
      const row = rec.snapshot(f)
      assert.equal(row.outcome, 'success')
      const lift = missionBreakdown(c, f)[1]
      assert.equal(lift.earned, 280, 'jet ' + craft + ' at ' + f.liftoff + ' m')
      const result = await request('', row)
      assert.equal(
        result.score,
        missionBreakdown(c, f).reduce((s, r) => s + r.earned, 0),
      )
    }
})
