// Replay local simulation inputs into the same compact telemetry payload
// and in-memory SQLite handler used for the other mission integration tests.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { start, step } from './public/flight.js'
import { carrierGrade } from './public/carrier.js'
import { dispatch, missions, progress } from './public/missions.js'
import { flightRecord } from './public/recorder.js'
import { missionBreakdown } from './public/records.js'
import { journalAPI } from './functions/log.js'

const mission = missions.find(m => m.options.carrier)
const pilot = 'd'.repeat(32)
const id = n => n.toString(16).padStart(32, '0')

function lab(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(readFileSync('schema.sql', 'utf8'))
  const sql = { exec: (q, ...args) => db.prepare(q).all(...args) }
  return async function request(view, row, status = 200) {
    const request = new Request('http://local/api/log?' + view, {
      method: row ? 'POST' : 'GET',
      headers: { 'X-Arc-Pilot': pilot, 'Content-Type': 'application/json' },
      ...(row && { body: JSON.stringify(row) }),
    })
    const response = await journalAPI(request, sql)
    const data = await response.json()
    assert.equal(response.status, status, JSON.stringify(data).slice(0, 160))
    return data
  }
}

function flight(n, edit = () => {}) {
  const c = dispatch(mission, 0, false)
  const f = start(c)
  const rec = flightRecord(c, f, id(n), pilot)
  const initial = rec.snapshot(f)
  let checkpoint
  for (let i = 0; !f.done && i < 60 * 125; i++) {
    const input = { throttle: f.wire ? 0 : 57, gear: 1, x: i < 60 ? 1 : 0, y: 0 }
    edit(f, input, i / 60)
    step(f, c, input, 1 / 60)
    progress(c, f)
    rec.sample(f)
    if (i === 1500) checkpoint = rec.snapshot(f)
  }
  assert.ok(f.done)
  return { initial, checkpoint, row: rec.snapshot(f), f, c }
}

test('Carrier launch, checkpoint and all four valid wire catches replay through the journal', async t => {
  const request = lab(t)
  const cases = [
    flight(1, (f, u, time) => { u.x = time < 1.4 ? 1 : 0 }),
    flight(2),
    flight(3, (f, u, time) => { u.x = time < 2.6 ? 0.5 : 0 }),
    flight(4, (f, u, time) => { u.y = time > 40 && time < 40.26 ? 1 : 0 }),
  ]
  for (const [i, { initial, checkpoint, c, row, f }] of cases.entries()) {
    assert.equal(row.m.wire, i + 1)
    assert.equal(row.outcome, 'success')
    assert.equal(row.craft, 3)
    assert.equal(row.airport, 'CV7')
    assert.equal(row.score, carrierGrade(f).score)
    assert.equal(row.score, missionBreakdown(c, f).reduce((n, p) => n + p.earned, 0))
    assert.equal((await request('', initial)).score, null)
    assert.equal((await request('', checkpoint)).score, null)
    const result = await request('', { ...row, score: 1 })
    assert.equal(result.score, row.score)
    await request('', row)
    await request('', checkpoint)
  }
  const history = await request('view=history&mission=' + mission.index)
  assert.equal(history.totals.attempts, 4)
  assert.equal(history.totals.success, 4)
  for (const [i, { row }] of cases.entries()) {
    const old = history.rows.find(r => r.stats.wire === i + 1)
    assert.equal(old.score, row.score)
    // JSON normalises -0 from rounded deck heave to 0 in transit.
    assert.deepEqual(old.points, JSON.parse(JSON.stringify(row.points)))
  }
  for (const period of ['day', 'week', 'month', 'all']) {
    const board = await request('view=rank&mission=' + mission.index + '&period=' + period)
    assert.equal(board.rows.length, 1)
    assert.equal(board.rank, 1)
    assert.equal(board.rows[0].score, Math.max(...cases.map(r => r.row.score)))
  }
  assert.equal((await request('view=rank')).rows.length, 0)
})

test('Hook-up water strike, safely escaped bolter and abandoned approach stay off the ranking', async t => {
  const request = lab(t)
  const strike = flight(5, f => { f.hook = false }).row
  const escape = flight(6, (f, u) => {
    f.hook = false
    if (f.bolter) { u.throttle = 100; u.y = 1 }
  }).row
  assert.equal(strike.reason, 'Water impact')
  assert.match(escape.reason, /Bolter/)
  for (const row of [strike, escape]) {
    assert.equal(row.outcome, 'failure')
    assert.equal((await request('', row)).score, 0)
  }
  const c = dispatch(mission, 0, false)
  const f = start(c)
  const recorder = flightRecord(c, f, id(7), pilot)
  const abandoned = recorder.snapshot(f, 'Restarted')
  assert.equal((await request('', abandoned)).score, null)
  const history = await request('view=history')
  assert.equal(history.totals.failure, 2)
  assert.equal(history.totals.aborted, 1)
  assert.ok(history.rows.some(r => r.reason === escape.reason))
  const radar = await request('view=radar&mission=' + mission.index)
  assert.equal(radar.totals.attempts, 3)
  assert.equal(radar.totals.success, 0)
  assert.equal((await request('view=rank&mission=' + mission.index)).rows.length, 0)
})

test('Carrier validation rejects the wrong deck, aircraft, path, wire or arrest state', async t => {
  const request = lab(t)
  const { row } = flight(8)
  assert.equal(row.m.wire, 2)
  for (const change of [
    b => { b.airport = 'BOM' },
    b => { b.craft = 0 },
    b => { b.points[0][2] = -3450 },
    b => { b.m.groundSpeed = 15 },
    b => { b.m.h += 0.25 },
    b => { b.m.hook = false },
    b => { b.m.wire = 1 },
    b => { b.m.wire = 3 },
    b => { b.m.contact.offset = 11 },
    b => { b.m.contact.sink = 1501 },
  ]) {
    const invalid = structuredClone(row)
    change(invalid)
    await request('', invalid, 400)
  }
  assert.equal((await request('view=history')).totals.attempts, 0)
})

