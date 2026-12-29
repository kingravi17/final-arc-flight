// Destructive only to test data in the local emulator. Never targets production.
import assert from 'node:assert/strict'
import {
  day,
  daily,
  step,
  start,
  clamp,
  measure,
  grade,
} from './public/flight.js'
import { randomBytes } from 'node:crypto'
const url = 'http://127.0.0.1:8788/api'
const id = () => randomBytes(16).toString('hex')
const pilot = id(),
  date = day(),
  c = daily(),
  f = start(c)
while (!f.done)
  step(
    f,
    c,
    {
      x: f.ground
        ? 0
        : clamp(-f.x * 0.035 - (f.yaw + c.cross * 0.075) * 0.19, -1, 1),
      y:
        f.h > 12 ? clamp(((300 - f.z) * 0.0524 - f.h) * 0.025, -0.18, 0.18) : 0,
      gear: 1,
      flaps: 1,
      throttle: f.ground ? 0 : 48,
      brake: true,
    },
    1 / 60,
  )
const m = measure(f),
  b = {
    date,
    pilot,
    attempt: id(),
    name: 'API check',
    country: 'IN',
    m,
    score: grade(c, m).score,
  }
assert.ok(!m.crash)
const post = (delta = {}) =>
  fetch(url, { method: 'POST', body: JSON.stringify({ ...b, ...delta }) })
const read = async (d = date) =>
  await (await fetch(url + '?date=' + d, {headers:{'X-Arc-Pilot':pilot}})).json()
for (const delta of [
  { date: day(-1) },
  { score: 1001 },
  { score: b.score - 1 },
  { m: { ...m, td: -1 } },
])
  assert.equal((await post(delta)).status, 400)
const before = await read()
assert.equal((await post()).status, 200)
assert.equal((await post()).status, 200)
const best = await read()
assert.equal(best.attempts, before.attempts + 1)
for (let i = 1; i <= 5; i++)
  assert.equal(
    (
      await post({
        attempt: id(),
        score: 0,
        m: { crash: 'Off runway', stop: -40, seconds: 65 },
      })
    ).status,
    200,
  )
assert.equal((await post({ attempt: id() })).status, 429)
const after = await read()
assert.equal(after.rank, best.rank)
assert.equal(after.pilots, before.pilots + 1)
assert.equal(after.attempts, before.attempts + 6)
assert.equal(after.crashes, before.crashes + 5)
assert.ok(after.rows.length <= 50)
assert.ok((await read(day(-1))).rows)
console.log(
  'Local leaderboard passed scoring, telemetry rejection, UTC, idempotency, best rank, aggregates, rate limit and recap',
)
