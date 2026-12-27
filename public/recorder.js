import { day } from './flight.js'
import { evaluate } from './missions.js'
import { getScore, sessionOutcome } from './records.js'

// JSON represents -0 as 0. Keep the local replay and published samples identical.
const round = n => Math.round(n) + 0
export function point(c, f) {
  const r = c.route,
    shift = r
      ? c.sector === 2
        ? 0
        : (c.sector === 1 ? 5000 : 0) - r.length
      : 0
  const elevation =
    r && c.sector !== 2
      ? ((c.sector === 0 ? r.from.elev : 0) - r.to.elev) * 0.3048
      : 0
  return [
    round(f.t * 100) / 100,
    round(f.x),
    round(f.z + shift),
    round(f.h + elevation),
  ]
}
// Sample in simulated time so accelerated routes keep their approach and climb.
export function flightRecord(c, initial, attempt, pilot) {
  const mission = c.mission?.index ?? -1,
    airport = (c.route?.from || c.a).id
  const base = {
    attempt,
    pilot,
    date: !c.practice ? c.date : day(),
    airport,
    dest: c.route?.to.id || '',
    craft: c.aircraft || 0,
    mission,
    mode:
      mission >= 0
        ? 'mission'
        : c.route
          ? 'route'
          : c.real
            ? 'realistic'
            : c.takeoff
              ? 'takeoff'
              : c.practice
                ? 'practice'
                : 'daily',
  }
  const path = [point(c, initial)]
  let seq = 0,
    spacing = 1,
    seen = 0,
    next = 1,
    sector = c.sector
  function sample(f) {
    if (
      f.t < next &&
      !f.done &&
      seen === (f.passed || 0) &&
      sector === c.sector
    )
      return
    sector = c.sector
    if (path.length >= 124) {
      const keep = path.filter((p, i) => i === 0 || i % 2 === 1)
      path.splice(0, path.length, ...keep)
      spacing *= 2
    }
    seen = f.passed || 0
    const p = point(c, f)
    if (p[0] > path.at(-1)[0]) path.push(p)
    const cruise = c.sector === 1 ? Math.max(1, c.route.length / 13500) : 1
    next = f.t + spacing * cruise
  }
  function snapshot(f, reason = '') {
    const end = point(c, f),
      points = path.slice()
    if (end[0] > points.at(-1)[0]) points.push(end)
    else if (points.length > 1) points[points.length - 1] = end
    const ok = mission >= 0 ? evaluate(c, f) : !f.crash && !f.failed
    const outcome = f.done
      ? ok
        ? 'success'
        : 'failure'
      : reason
        ? 'aborted'
        : 'active'
    const m = {
      x: f.x,
      z: f.z,
      h: f.h,
      v: f.v,
      gear: f.gear,
      liftoff: f.liftoff,
      peakPitch: f.peakPitch,
      ground: !!f.ground,
      groundSpeed: f.groundSpeed,
      contact: f.contact,
      ...(c.carrier ? {wire: f.wire, hook: f.hook} : {}),
      stalled: !!f.stalled,
      passed: f.passed || 0,
      ringOffsets: f.ringOffsets,
      drift: f.drift || 0,
      abortNow: !!f.abortNow,
      handFinal: !!f.handFinal,
      auto: f.t ? ((f.autoTime || 0) * 100) / f.t : 0,
    }
    const row = {
      ...base,
      points,
      seconds: end[0],
      seq: ++seq,
      reason:
        f.crash ||
        f.failed ||
        reason ||
        (f.done && !ok ? 'Objective missed' : ''),
      stamp: Date.now(),
      m,
      outcome,
    }
    row.score = getScore(row)
    return row
  }
  return { sample, snapshot }
}

// IndexedDB keeps complete local records plus an outbox across restarts.
// One key per attempt. Older in-flight requests cannot replace a final result.
let db,
  offline = false
const memory = new Map()
function open() {
  if (!db)
    db = new Promise((resolve) => {
      try {
        const req = indexedDB.open('final-arc-log', 1)
        req.onupgradeneeded = () => {
          const store = req.result.createObjectStore('flights', {
            keyPath: 'attempt',
          })
          store.createIndex('pending', 'pending')
          store.createIndex('date', 'date')
        }
        req.onsuccess = () => resolve(req.result)
        req.onerror = req.onblocked = () => resolve(null)
      } catch {
        resolve(null)
      }
    })
  return db
}
async function storeRow(row) {
  const client = await open()
  if (client)
    try {
      await new Promise((ok, no) => {
        const tx = client.transaction('flights', 'readwrite'),
          store = tx.objectStore('flights')
        const old = store.get(row.attempt)
        old.onsuccess = () => {
          const prev = old.result
          if (
            !prev ||
            row.seq > prev.seq ||
            (row.seq === prev.seq && !row.pending)
          )
            store.put(row)
        }
        tx.oncomplete = ok
        tx.onabort = tx.onerror = no
      })
      return
    } catch {}
  const prev = memory.get(row.attempt)
  if (!prev || prev.seq <= row.seq) memory.set(row.attempt, row)
}
async function rows(index, value) {
  const client = await open()
  let data = []
  if (client)
    try {
      data = await new Promise((ok, no) => {
        const store = client.transaction('flights').objectStore('flights')
        const req = index ? store.index(index).getAll(value) : store.getAll()
        req.onsuccess = () => ok(req.result)
        req.onerror = no
      })
    } catch {}
  for (const item of memory.values())
    if (!index || item[index] === value) data.push(item)
  return data
}
export function createLog(pilot, uid, get, save) {
  let active,
    syncJob,
    newest = Promise.resolve(),
    retry,
    delay = 6000
  function later(wait) {
    if (retry || offline || !enabled()) return
    retry = setTimeout(
      () => {
        retry = null
        sync()
      },
      Math.max(wait || 0, delay),
    )
    delay = Math.min(240000, delay * 2)
  }
  const enabled = () => get('sharingChoice25') === true && get('shareFlights13') === true
  const endpoint = '/api/log'
  const send = async (row) => {
    if (!row.pending || !enabled() || !navigator.onLine || offline) return
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(row),
        keepalive: true,
      })
      if (r.status === 404 || r.status === 405) offline = true
      if (r.ok && (await r.json()).saved) {
        row.pending = 0
        delay = 6000
        await storeRow(row)
      } else if (r.status === 400 || r.status === 413) {
        row.pending = 0
        row.rejected = true
        await storeRow(row)
      }
    } catch {}
    if (row.pending) later(65000)
  }
  function write(r) {
    r.pending = enabled() ? 1 : 0
    r.private = !enabled()
    const saveJob = storeRow({ ...r })
    const update = send({ ...r })
    newest = Promise.allSettled([saveJob, update])
    return newest
  }
  function begin(c, f) {
    const rec = flightRecord(c, f, uid(), pilot)
    let next = performance.now() + 18000,
      closed = false
    const report = (reason = '') => {
      if (closed) return
      const r = rec.snapshot(f, reason)
      if (r.outcome !== 'active') {
        closed = true
        f.logAttempt = r.attempt
        f.logScore = r.score
      }
      write(r)
    }
    report()
    active = () => report()
    return {
      sample() {
        rec.sample(f)
        if (f.done) report()
      },
      checkpoint() {
        if (performance.now() >= next) {
          report()
          next = performance.now() + 18000
        }
      },
      pause: () => report(),
      end: (reason) => {
        report(reason)
        active = null
      },
    }
  }
  async function sync() {
    if (syncJob) return syncJob
    if (!enabled() || !navigator.onLine) return
    offline = false
    syncJob = (async () => {
      const list = await rows('pending', 1)
      for (const r of list) {
        if (!enabled() || offline || r.pilot !== pilot) continue
        await send(r)
        if (r.pending) break
      }
    })()
    try {
      await syncJob
    } finally {
      syncJob = null
    }
  }
  window.addEventListener('online', sync)
  window.addEventListener('pagehide', () => active?.())
  window.setTimeout(sync, 1200)
  async function local(date) {
    const records = await (date ? rows('date', date) : rows())
    const out = records
      .filter((r) => r.pilot === pilot)
      .sort((a, b) => b.stamp - a.stamp)
    return out.map((r, i) => ({
      ...r,
      id: i + 1,
      outcome: sessionOutcome(r),
      stats: { auto: round(r.m.auto), sink: round(r.m.contact?.sink || 0) },
    }))
  }
  async function read(query) {
    if (!navigator.onLine) throw Error('Offline')
    await Promise.race([
      Promise.allSettled([newest, syncJob]),
      new Promise((ok) => setTimeout(ok, 1500)),
    ])
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 8500)
    try {
      const r = await fetch(endpoint + '?' + new URLSearchParams(query), {
        headers: query.view==='history'||enabled()||get('profile') ? { 'X-Arc-Pilot': pilot } : {},
        signal: controller.signal,
      })
      if (!r.ok) throw Error('Log unavailable')
      return await r.json()
    } finally {
      clearTimeout(timer)
    }
  }
  return {
    begin,
    local,
    read,
    sync,
    enabled,
    async erase(){
      if(!navigator.onLine) throw Error('Reconnect to remove shared data.')
      save('sharingChoice25', false)
      save('shareFlights13', false)
      await Promise.allSettled([newest,syncJob])
      const all=(await rows()).filter(row=>row.pilot===pilot)
      const receipts=new Set()
      // Published daily-only flights can have private telemetry.
      try{
        for(const key of Object.keys(localStorage))if(/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(key)){
          const list=get(key)
          if(Array.isArray(list))for(const b of list)if(b.pilot===pilot)receipts.add(b.attempt)
        }
      }catch{}
      for(const r of all)if(!r.private&&!r.rejected&&!r.pending)receipts.add(r.attempt)
      for(const r of all)if(!r.private)receipts.add(r.attempt)
      const ids=[...receipts].filter(s=>/^[0-9a-f]{32}$/.test(s))
      if(!ids.length)throw Error('No shared flight receipt found here. Use the original browser where you submitted a score.')
      let success=false
      for(let i=0;i<ids.length&&!success;i+=16){
        const r=await fetch('/api/erase',{method:'DELETE',headers:{'X-Arc-Pilot':pilot,'X-Arc-Erase':ids.slice(i,i+16).join(',')}})
        if(r.ok)success=(await r.json()).ok
        else if(r.status!==403)throw Error('The removal service is unavailable. Try again online.')
      }
      if(!success)throw Error('No matching shared records. Check that you are using the original device.')
      for(const r of all)if(r.pending||!r.private)await storeRow({...r,pending:0,private:true})
      return true
    },
    change(on) {
      save('sharingChoice25', on)
      save('shareFlights13', on)
      if (on) sync()
    },
  }
}
