import {width44} from '../public/runways44.js'
import {readBounded, validIdentity} from './guard29.js'
import {
  byCode,
  bounds,
  validDay,
  getScore,
  modes,
  outcomes,
  periods,
} from '../public/records.js'
import { daily, day } from '../public/flight.js'
import { missions, ship } from '../public/missions.js'
import { wires, deckHeight, carrierStart } from '../public/carrier.js'
import { plan } from '../public/route.js'
const id = (x) => typeof x === 'string' && /^[a-f0-9]{32}$/.test(x)
const between = (x, a, b) => Number.isFinite(x) && x >= a && x <= b
const integer = (x, a, b) => Number.isInteger(x) && between(x, a, b)
const json = (data, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
function ensure(ok) {
  if (!ok) throw new RangeError('Invalid flight data')
}
const LIMIT = 72
const clean = (str) =>
  typeof str === 'string' && /^[A-Za-z0-9 .-]{0,60}$/.test(str) ? str : ''
function checkedData(b) {
  ensure(
    b &&
      id(b.attempt) &&
      id(b.pilot) &&
      validDay(b.date) &&
      Object.hasOwn(modes, b.mode) &&
      Object.hasOwn(outcomes, b.outcome),
  )
  ensure(
    Object.hasOwn(byCode, b.airport) &&
      (!b.dest || (Object.hasOwn(byCode, b.dest) && b.dest !== b.airport)),
  )
  ensure(
    integer(b.craft, 0, 3) &&
      integer(b.seq, 1, 1000000) &&
      between(b.seconds, 0, 400000),
  )
  const carrier = b.mode === 'mission' && !!missions[b.mission]?.options.carrier
  ensure((b.craft === 3) === carrier && (b.airport === ship.id) === carrier && b.dest !== ship.id)
  const route = b.dest ? plan(byCode[b.airport], byCode[b.dest]) : null
  ensure(
    b.mode === 'mission'
      ? integer(b.mission, 0, missions.length - 1)
      : b.mission === -1,
  )
  const mission = missions[b.mission]
  if (mission)
    ensure(b.airport === mission.id && b.dest === (mission.options.to || ''))
  else ensure((b.mode === 'route') === !!route)
  if (b.mode === 'daily') ensure(b.airport === daily(b.date).a.id)
  ensure(
    Array.isArray(b.points) && b.points.length > 0 && b.points.length <= 128,
  )
  let prev = null
  for (const p of b.points) {
    ensure(Array.isArray(p) && p.length === 4)
    const [t, x, z, h] = p
    ensure(
      between(t, 0, b.seconds + 0.1) &&
        integer(x, -500000, 500000) &&
        integer(z, -21000000, 21000000) &&
        integer(h, -10000, 50000),
    )
    if (prev) {
      const dt = t - prev[0]
      ensure(
        dt >= 0 &&
          Math.hypot(x - prev[1], z - prev[2], h - prev[3]) <
            (route ? 650 : 240) * (dt + 0.21) + 15,
      )
    } else ensure(t === 0)
    prev = p
  }
  const [t, x, z, h] = prev
  ensure(Math.abs(t - b.seconds) < 0.2)
  const start = b.points[0]
  if (carrier) {
    const first = carrierStart(mission.options)
    ensure(start[2] === first.z && start[1] === first.x && start[3] === Math.round(first.h))
  } else if (route) ensure(Math.abs(start[2] + route.length - 38) < 2)
  else {
    ensure(Math.abs(start[2]) <= 4550)
    if (b.mode === 'daily' || mission)
      ensure(start[2] === (mission?.type === 'Takeoff' ? 38 : -4550))
  }
  const meta = {
    auto: Math.round(Math.max(0, Math.min(Number(b.m?.auto) || 0, 100))),
  }
  if (b.outcome === 'success') {
    const m = b.m
    ensure(
      m &&
        between(m.z, z - 1, z + 1) &&
        between(m.h, h - 1, h + 1) &&
        between(m.x, x - 1, x + 1) &&
        b.seconds >= 5,
    )
    if (carrier) {
      const td = m.contact
      ensure(td && m.ground === true && m.hook === true && integer(m.wire,1,4) &&
        m.v === 0 && m.groundSpeed === 0 && between(m.gear, .99, 1) &&
        between(b.seconds, 26, 130) && between(td.bank,0,14) &&
        between(td.sink,0,1450) && between(td.offset,-13,13) && between(td.speed,65,181) &&
        between(td.td,0,wires[m.wire-1]+4) && (m.wire === 1 || td.td > wires[m.wire-2]+4) && Math.abs(m.x)<=13 &&
        between(m.z,wires[m.wire-1]+4,300) &&
        Math.abs(m.h-deckHeight(t,m.z,mission.options,m.x))<0.06)
      // The path samples are rounded to metres. Check contact against the
      // observed crossing in the moving deck frame before recomputing points.
      const at = b.points.findIndex(p=>p[2]>=td.td)
      ensure(at > 0)
      const left=b.points[at-1], right=b.points[at]
      const ratio=(td.td-left[2])/Math.max(1,right[2]-left[2])
      ensure(Math.abs(left[1]+ratio*(right[1]-left[1])-td.offset)<6 &&
        Math.abs(left[3]+ratio*(right[3]-left[3]))<7 &&
        right[0]-left[0]<=2.1)
      Object.assign(meta,{wire:m.wire, sink:Math.round(td.sink),offset:Math.round(td.offset*10)/10,stop:z})
    } else if (mission?.options.gates) {
      ensure(
        m.passed === 3 &&
          Array.isArray(m.ringOffsets) &&
          m.ringOffsets.length === 3 &&
          b.seconds > 20,
      )
      const gates = mission.options.gates
      ensure(m.ringOffsets.every((r, i) => between(r, 0, gates[i].radius)))
      ensure(Math.abs(z - gates[2].z) < 5)
      for (const [i, g] of gates.entries()) {
        const n = b.points.findIndex((p) => p[2] >= g.z)
        ensure(n > 0)
        const a = b.points[n - 1],
          e = b.points[n],
          k = (g.z - a[2]) / Math.max(1, e[2] - a[2])
        ensure(
          Math.abs(
            Math.hypot(
              a[1] + (e[1] - a[1]) * k - g.x,
              a[3] + (e[3] - a[3]) * k - g.h,
            ) - m.ringOffsets[i],
          ) < 10,
        )
      }
      meta.gates = m.ringOffsets.map((n) => Math.round(n * 10) / 10)
    } else if (mission?.options.abort) {
      ensure(
        m.abortNow === true &&
          between(m.groundSpeed, 0, 0.5) &&
          between(z, 200, 1050) &&
          between(m.drift, 0, Math.max(26,width44(byCode[b.airport])/2+.01)) &&
          b.seconds > 10,
      )
    } else if (
      mission?.type === 'Takeoff' ||
      b.mode === 'takeoff' ||
      (b.mode === 'realistic' && start[2] === 38)
    ) {
      ensure(
        h >= 152 &&
          b.seconds > 10 &&
          z > 200 &&
          between(m.v, 35, 400) &&
          between(m.liftoff, 38, byCode[b.airport].len + 2),
      )
      if (mission)
        ensure(
          between(m.liftoff, 100, byCode[b.airport].len) &&
            between(m.drift, 0, Math.max(26,width44(byCode[b.airport])/2+.01)) &&
            (m.peakPitch === undefined || between(m.peakPitch, 0, 90)) &&
            typeof m.stalled === 'boolean' &&
            between(m.gear, 0, 1),
        )
    } else {
      const a = byCode[b.dest || b.airport],
        edge44=Math.max(26,width44(a)/2+.01),
        td = m.contact
      ensure(
        m.ground === true &&
          m.v === 0 &&
          td &&
          between(td.td, 0, a.len) &&
          between(td.sink, 0, 1051) &&
          between(td.offset, -edge44, edge44) &&
          between(td.bank, 0, 16) &&
          between(td.speed, 35, 240) &&
          between(m.z, td.td, a.len + 2) &&
          b.seconds >= 30,
      )
      ensure(
        Math.abs(x) <= edge44 &&
          Math.abs(h) <= 2 &&
          (!route || b.seconds > route.length / 600),
      )
      if (mission?.options.to) ensure(m.handFinal === true)
      Object.assign(meta, {
        sink: Math.round(td.sink),
        offset: Math.round(td.offset * 10) / 10,
        stop: z,
      })
    }
  }
  const score = getScore(b)
  ensure(score === null || integer(score, 0, 1000))
  if (mission && b.outcome === 'success') ensure(score > 0)
  return { score, meta }
}
async function write(request, sql) {
  ensure(
    request.headers.get('content-type')?.split(';')[0] === 'application/json',
  )
  const bytes = await readBounded(request,10000)
  if (!bytes) return json({ error: 'Oversize' }, 413)
  const b = JSON.parse(new TextDecoder().decode(bytes)),
    { score, meta } = checkedData(b)
  const now = Date.now()
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(
      day() + '-' + (request.headers.get('CF-Connecting-IP') || 'local'),
    ),
  )
  const source = Array.from(new Uint8Array(digest).slice(0, 16)).join('-')
  const first = (...args) => Array.from(sql.exec(...args))[0]
  const existing = first(
    'SELECT pilot,day,seq,outcome,mode,mission,airport,dest,craft,seconds FROM journeys WHERE attempt=?',
    b.attempt,
  )
  if (existing) {
    ensure(
      existing.pilot === b.pilot &&
        existing.day === b.date &&
        existing.mode === b.mode &&
        existing.mission === b.mission &&
        existing.airport === b.airport &&
        existing.dest === b.dest &&
        existing.craft === b.craft,
    )
    if (existing.outcome !== 'active' || existing.seq >= b.seq)
      return json({ saved: true })
    ensure(b.seconds >= existing.seconds)
  } else {
    if (
      first(
        'SELECT count(*) AS n FROM journeys WHERE pilot=? AND stamp>?',
        b.pilot,
        now - 60000,
      ).n >= 25 ||
      first(
        'SELECT count(*) AS n FROM journeys WHERE source=? AND stamp>?',
        source,
        now - 60000,
      ).n >= 180
    )
      return json({ error: 'Retry later' }, 429)
    sql.exec('INSERT OR IGNORE INTO callsigns(pilot) VALUES (?)', b.pilot)
  }
  sql.exec(
    `INSERT INTO journeys(attempt,pilot,day,mode,mission,airport,dest,outcome,reason,score,seconds,path,craft,seq,stamp,source,stats)
 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
 ON CONFLICT(attempt) DO UPDATE SET outcome=excluded.outcome,reason=excluded.reason,score=excluded.score,seconds=excluded.seconds,path=excluded.path,seq=excluded.seq,stamp=excluded.stamp,stats=excluded.stats
 WHERE journeys.outcome='active' AND journeys.seq<excluded.seq AND excluded.pilot=journeys.pilot`,
    b.attempt,
    b.pilot,
    b.date,
    b.mode,
    b.mission,
    b.airport,
    b.dest,
    b.outcome,
    clean(b.reason),
    score,
    b.seconds,
    JSON.stringify(b.points),
    b.craft,
    b.seq,
    now,
    source,
    JSON.stringify(meta),
  )
  return json({ saved: true, score })
}
import { publicRow25 } from '../public/board.js'
function ranking(sql, pilot, q, date) {
  const period = q.get('period') || 'day'
  ensure(Object.hasOwn(periods, period))
  const [from, to] = bounds(period, date)
  const mission = Number(q.get('mission') ?? -1)
  ensure(integer(mission, -1, missions.length - 1))
  const args = [from, to]
  // A single best result counts per day on daily boards. Mission boards
  // compare each pilot's highest completed run in the selected interval.
  const base =
    mission < 0
      ? `WITH ranked_days AS (SELECT *,ROW_NUMBER() OVER(PARTITION BY day,pilot ORDER BY score DESC,stamp,attempt) AS n
 FROM flights WHERE day BETWEEN ? AND ? AND crash=0 AND score>0),
 latest AS (SELECT *,ROW_NUMBER() OVER(PARTITION BY pilot ORDER BY day DESC) AS newest FROM ranked_days WHERE n=1),
 totals AS (SELECT pilot,max(CASE WHEN newest=1 THEN name END) name,max(CASE WHEN newest=1 THEN country END) country,sum(score) score,count(*) days,max(stamp) stamp FROM latest GROUP BY pilot)`
      : `WITH wins AS (SELECT pilot,score,day,stamp,ROW_NUMBER() OVER(PARTITION BY pilot ORDER BY score DESC,stamp,attempt) AS n FROM journeys WHERE day BETWEEN ? AND ? AND mission=? AND outcome='success' AND score>0),
 totals AS (SELECT j.pilot,'Pilot '||callsigns.number AS name,'' AS country,max(score) score,count(distinct day) days,max(CASE WHEN n=1 THEN stamp END) stamp
 FROM wins j JOIN callsigns ON j.pilot=callsigns.pilot GROUP BY j.pilot)`
  if (mission >= 0) args.push(mission)
  const rows = Array.from(
    sql.exec(
      base +
        `, placed AS (SELECT pilot AS id25,country,score,days,pilot=? mine,count(*) OVER() pilots,ROW_NUMBER() OVER(ORDER BY score DESC,stamp,pilot) pos FROM totals)
 SELECT * FROM placed WHERE pos<=50 OR mine ORDER BY pos`,
      ...args,
      pilot,
    ),
  )
  return {
    from,
    to,
    rows: rows.slice(0, 50).map(publicRow25),
    pilots: rows[0]?.pilots || 0,
    rank: rows.find((r) => r.mine)?.pos || 0,
  }
}
function browse(sql, pilot, q, date, mine) {
  const where = [mine ? 'pilot=?' : 'date=?'],
    args = [mine ? pilot : date]
  if (q.get('mode')) {
    const mode = q.get('mode')
    ensure(Object.hasOwn(modes, mode))
    where.push('mode=?')
    args.push(mode)
  }
  if (q.get('mission')) {
    const m = Number(q.get('mission'))
    ensure(integer(m, 0, missions.length - 1))
    where.push('mission=?')
    args.push(m)
  }
  const source = ' FROM activity13 WHERE ' + where.join(' AND ')
  // The legacy table folded crashes into failures. Do not expose stale points
  // for those rows, even when an old client sent an inconsistent score.
  const shownScore = "CASE WHEN outcome='failure' THEN 0 ELSE score END"
  const first = (...params) => Array.from(sql.exec(...params))[0]
  const totals = first(
    `SELECT count(*) attempts,count(distinct daykey) days,count(distinct pilot) pilots,
 coalesce(sum(outcome='success'),0) success,coalesce(sum(outcome='failure'),0) failure,
 coalesce(sum(outcome='aborted'),0) aborted,coalesce(sum(outcome='active'),0) active,
 coalesce(sum(score),0) points,max(score) best,coalesce(sum(seconds),0) seconds FROM (SELECT date AS daykey,pilot,outcome,${shownScore} AS score,seconds` +
      source +
      ')',
    ...args,
  )
  const breakdown = Array.from(
    sql.exec(
      `SELECT mode,mission,count(*) attempts,sum(outcome='success') success,sum(outcome='failure') failure,max(${shownScore}) best` +
        source +
        ' GROUP BY mode,mission ORDER BY attempts DESC',
      ...args,
    ),
  )
  const before = Number(q.get('before') || Number.MAX_SAFE_INTEGER)
  ensure(Number.isSafeInteger(before))
  const data = Array.from(
    sql.exec(
      `SELECT id,date,mode,mission,airport,dest,craft,outcome,${shownScore} AS score,seconds,path` +
        (mine ? ',reason,stats' : '') +
        source +
        ' AND id<? ORDER BY id DESC LIMIT ?',
      ...args,
      before,
      LIMIT + 1,
    ),
  )
  const more = data.length > LIMIT
  const rows = data.slice(0, LIMIT).map(({ path, stats, ...r }) => ({
    ...r,
    airport: r.airport || daily(r.date).a.id,
    points: JSON.parse(path),
    ...(mine ? { stats: JSON.parse(stats) } : {}),
  }))
  return { totals, breakdown, rows, next: more ? rows.at(-1).id : null }
}
export async function journalAPI(request, sql) {
  try {
    if (request.method === 'POST') return await write(request, sql)
    if (request.method !== 'GET') return json({}, 405)
    const q = new URL(request.url).searchParams
    if (!validIdentity(request,q)) return json({},400)
    const pilot = request.headers.get('X-Arc-Pilot') || '',
      view = q.get('view'),
      date = q.get('date') || day()
    ensure(validDay(date) && (!pilot || id(pilot)))
    if (view === 'rank') return json(ranking(sql, pilot, q, date))
    ensure(view === 'radar' || (view === 'history' && id(pilot)))
    return json(browse(sql, pilot, q, date, view === 'history'))
  } catch (e) {
    if (
      e instanceof RangeError ||
      e instanceof SyntaxError ||
      e instanceof TypeError
    )
      return json({ error: 'Invalid flight data' }, 400)
    console.error('Flight log unavailable', e.message)
    return json({ error: 'Log unavailable' }, 503)
  }
}
