import {readBounded, validIdentity} from './guard29.js'
import { day } from '../public/flight.js'
import { validate, callsign25, publicRow25 } from '../public/board.js'
export async function onRequest({ request, env }) {
  const json = (obj, status = 200) =>
    Response.json(obj, { status, headers: { 'Cache-Control': 'no-store' } })
  const db = env.DB
  if (!db) return json({}, 503)
  const q = new URL(request.url).searchParams
  if (!validIdentity(request,q)) return json({},400)
  let date = q.get('date'),
    pilot = request.headers.get('X-Arc-Pilot') || ''
  let rankedAttempt = true
  if (request.method === 'POST') {
    let b
    try {
      const bytes = await readBounded(request,2048)
      if (!bytes) return json({}, 413)
      b = JSON.parse(new TextDecoder().decode(bytes))
    } catch {
      return json({}, 400)
    }
    if (!validate(b))
      return json({ error: 'Invalid flight or expired challenge' }, 400)
    ;({ date, pilot } = b)
    rankedAttempt = !b.m.crash && b.score > 0
    const source = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode(
            date + request.headers.get('CF-Connecting-IP'),
          ),
        ),
      ),
    ).join('-')
    const now = Date.now()
    const result = await db
      .prepare(
        `INSERT OR IGNORE INTO flights
   SELECT ?,?,?,?,?,?,?,?,? WHERE
   (SELECT count(*) FROM flights WHERE stamp>? AND pilot=?)<6 AND
   (SELECT count(*) FROM flights WHERE stamp>? AND source=?)<60`,
      )
      .bind(
        date,
        b.attempt,
        pilot,
        callsign25(pilot),
        b.country,
        b.score,
        +!!b.m.crash,
        now,
        source,
        now - 60000,
        pilot,
        now - 60000,
        source,
      )
      .run()
    if (
      !result.meta.changes &&
      !(await db
        .prepare('SELECT 1 FROM flights WHERE attempt=? AND pilot=?')
        .bind(b.attempt, pilot)
        .first())
    )
      return json({ error: 'Rate limit' }, 429)
  } else if (request.method !== 'GET') return json({}, 405)
  if (![day(), day(-1)].includes(date)) return json({}, 400)
  const [stats, leaders] = await db.batch([
    db
      .prepare(
        'SELECT count(*) attempts, count(distinct pilot) pilots, coalesce(sum(crash),0) crashes FROM flights WHERE day=?',
      )
      .bind(date),
    db
      .prepare(
        `WITH numbered AS (SELECT *, row_number() over(partition by pilot order by (crash=0 AND score>0) DESC,score desc,stamp,attempt) n,count(*) over(partition by pilot) attempts FROM flights WHERE day=?),
   ranked AS (SELECT pilot AS id25,country,score,attempts,pilot=? mine,row_number() over(order by score desc,stamp,attempt) pos FROM numbered WHERE n=1 AND crash=0 AND score>0)
   SELECT * FROM ranked WHERE pos<=50 OR mine ORDER BY pos`,
      )
      .bind(date, pilot),
  ])
  return json({
    ...stats.results[0],
    rank: rankedAttempt ? (leaders.results.find((r) => r.mine)?.pos || 0) : 0,
    rows: leaders.results.slice(0, 50).map(publicRow25),
  })
}
