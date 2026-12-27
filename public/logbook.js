import {
  byCode,
  bounds,
  validDay,
  periods,
  outcomes,
  formatFlight,
  modes,
  summarize,
  iso,
} from './records.js'
import { day } from './flight.js'
import { missions } from './missions.js'
import { mountScope, comparisonKeys } from './scope.js'
import { fleet } from './fleet.js'
const num = (x) => (x == null ? '—' : Math.round(x).toLocaleString('en-US'))
const duration = (t) =>
  t >= 3600
    ? Math.floor(t / 3600) + 'h ' + (Math.floor(t / 60) % 60) + 'm'
    : t >= 60
      ? Math.floor(t / 60) + 'm ' + Math.floor(t % 60) + 's'
      : Math.round(t) + 's'
const option = (v, k, selected) =>
  `<option value="${v}" ${v === selected ? 'selected' : ''}>${k}</option>`
function match(r, mode, mission) {
  return (!mode || r.mode === mode) && (mission < 0 || mission === r.mission)
}
function localSummary(rows) {
  const agg = new Map()
  for (const r of rows) {
    const key = r.mode + r.mission
    if (!agg.has(key)) agg.set(key, [])
    agg.get(key).push(r)
  }
  return {
    totals: { ...summarize(rows), pilots: rows.length ? 1 : 0 },
    breakdown: [...agg.values()].map((a) => ({
      mode: a[0].mode,
      mission: a[0].mission,
      ...summarize(a),
    })),
    rows,
  }
}
function name(r) {
  return r.mission < 0 ? modes[r.mode] : missions[r.mission]?.name || 'Mission'
}
function cards(items) {
  return (
    '<div class="logStats">' +
    items
      .map(
        ([k, v, style]) =>
          `<div class="${style || ''}"><small>${k}</small><strong>${v}</strong></div>`,
      )
      .join('') +
    '</div>'
  )
}
function saveFile(file, content) {
  const a = document.createElement('a'),
    url = URL.createObjectURL(
      new Blob([JSON.stringify(content, null, 2)], {
        type: 'application/json',
      }),
    )
  a.download = file
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 6000)
}
function localRanks(rows, date, period, mission, get, pilot) {
  const [from, to] = bounds(period, date)
  let list = []
  if (mission >= 0)
    list = rows.filter(
      (r) =>
        r.date >= from &&
        r.date <= to &&
        r.mission === mission &&
        r.outcome === 'success',
    )
  else {
    const keys = new Set(rows.map((r) => r.date))
    try {
      for (const k of Object.keys(localStorage)) if (validDay(k)) keys.add(k)
    } catch {}
    for (const d of keys)
      if (d >= from && d <= to) {
        const entry = (get(d) || [])
          .filter((x) => x.pilot === pilot)
          .sort((a, b) => b.score - a.score)[0]
        if (entry) list.push({ ...entry, date: d })
      }
  }
  const n = list.length
  const score =
    mission >= 0
      ? list.reduce((m, r) => Math.max(m, r.score), 0)
      : list.reduce((m, r) => m + r.score, 0)
  return {
    from,
    to,
    rank: n ? 1 : 0,
    pilots: n ? 1 : 0,
    rows: n
      ? [
          {
            pos: 1,
            mine: 1,
            name: 'Your device',
            days: new Set(list.map((x) => x.date)).size,
            score,
          },
        ]
      : [],
  }
}
export function mountLog(
  host,
  tab,
  opts,
  { journal, esc, flag, share, leaders, home, pilot, get },
) {
  const $ = (s) => host.querySelector(s)
  let date = opts.date || day(),
    period = opts.period || 'day',
    mission = opts.mission ?? -1,
    mode = '',
    device = tab === 'history' && !journal.enabled(),
    version = 0,
    remove = () => {}
  function stop() {
    version++
    remove()
    remove = () => {}
  }
  function open(t) {
    tab = t
    mode = ''
    mission = -1
    date = day()
    period = 'day'
    device = tab === 'history' && !journal.enabled()
    draw()
  }
  function draw() {
    stop()
    const ticket = version
    const rank = tab === 'rank',
      mine = tab === 'history'
    const title = rank ? 'Rankings' : mine ? 'My logbook' : 'Flight radar'
    const showDate = !mine && (!rank || period !== 'all')
    host.innerHTML = `<section class="logFrame"><div class="logHead"><div><small>FINAL ARC &nbsp; / &nbsp; ${rank ? 'COMPETITION' : mine ? 'PILOT HISTORY' : 'DAILY REPORT'}</small><h2>${title}</h2></div>
   <div class="logTabs">${[
     ['radar', 'Flight radar'],
     ['rank', 'Rankings'],
     ['history', 'My logbook'],
   ]
     .map(
       ([k, v]) =>
         `<button data-tab="${k}" aria-pressed="${k === tab}">${v}</button>`,
     )
     .join('')}</div></div>
   ${
     rank
       ? `<div class="logPeriods">${Object.entries(periods)
           .map(
             ([k, v]) =>
               `<button data-period="${k}" aria-pressed="${period === k}">${v}</button>`,
           )
           .join('')}</div>`
       : ''
   }
   <div class="logTools">
   ${showDate ? `<div class="utcDate"><button id="prevDay" aria-label="Previous period">‹</button><input type="date" id="dayPick" aria-label="UTC date" min="2000-01-01" max="${day()}" value="${date}"><button id="nextDay" aria-label="Next period" ${bounds(rank ? period : 'day', date)[1] >= day() ? 'disabled' : ''}>›</button></div>` : ''}
   ${
     rank
       ? ''
       : `<select aria-label="Flight mode" id="logMode">${option('', 'All flights', mode)}${Object.entries(
           modes,
         )
           .map(([k, v]) => option(k, v, mode))
           .join('')}</select>`
   }
   ${rank || mode === 'mission' ? `<select id="logMission" aria-label="Competition">${option(-1, rank ? 'Daily challenge' : 'All missions', mission)}${missions.map((m) => option(m.index, m.name, mission)).join('')}</select>` : ''}
   <button id="logRefresh" aria-label="Refresh data" title="Refresh data">↻</button></div>
   <div class="logConnection"><span id="logInfo" role="status">Loading flight records…</span><button id="logSource">${device ? 'View shared' : 'View local'}</button></div>
   ${
     mine
       ? `<details id="settings" ${opts.settings ? 'open' : ''}><summary>Recording &amp; privacy</summary>
    <p>This device keeps a log of each attempt. Sharing is optional. Turning it on sends a device ID, outcomes, scores and simulated paths to the game server. Other players can see paths on radar and a generated callsign in rankings. Daily score submission is separate.</p>
    <p>Saved paths use simulated positions, never GPS. Your history belongs to this browser. Clearing site data removes local history and your access to the same pilot ID. Cloud records already shared remain stored.</p>
    <label><input id="sharePaths" type="checkbox" ${journal.enabled() ? 'checked' : ''}> Share future flight paths and scores</label>
    <p>Turning sharing off pauses pending uploads. Turning it back on also sends previously queued flights. Attempts made while off stay private.</p><p><a href="/privacy.html">Privacy notice</a> · <a href="/support.html">Get help</a></p>
 <details class="erasePanel25"><summary>Remove my shared data</summary><p>Remove all published scores, rankings and paths for this browser from the server. Sharing turns off. Your local log stays on this device. Close other game tabs first. Removal cannot be undone.</p>
 <label><input type="checkbox" id="confirmErase25"> I want to remove my shared records</label><button type="button" id="erase25" disabled>Remove from server</button><p id="eraseMessage25" role="status"></p></details></details>`
       : ''
   }
    <div id="logContent"></div></section>`
    host
      .querySelectorAll('[data-tab]')
      .forEach((b) => (b.onclick = () => open(b.dataset.tab)))
    host.querySelectorAll('[data-period]').forEach(
      (b) =>
        (b.onclick = () => {
          period = b.dataset.period
          draw()
        }),
    )
    if (showDate) {
      $('#dayPick').onchange = (e) => {
        if (validDay(e.target.value)) {
          date = e.target.value
          draw()
        }
      }
      for (const n of [-1, 1])
        $(n < 0 ? '#prevDay' : '#nextDay').onclick = () => {
          const [a, b] = bounds(rank ? period : 'day', date)
          const next = iso(Date.parse(n < 0 ? a : b) + n * 86400000)
          if (validDay(next)) {
            date = next
            draw()
          }
        }
    }
    if (!rank)
      $('#logMode').onchange = (e) => {
        mode = e.target.value
        mission = -1
        draw()
      }
    if ($('#logMission'))
      $('#logMission').onchange = (e) => {
        mission = Number(e.target.value)
        draw()
      }
    if(mine){
      const erase=$('#erase25'), confirm=$('#confirmErase25'), msg=$('#eraseMessage25')
      confirm.onchange=()=>{erase.disabled=!confirm.checked}
      erase.onclick=async()=>{
        if(erase.disabled||!confirm.checked)return
        erase.disabled=confirm.disabled=$('#sharePaths').disabled=true
        msg.textContent='Checking your saved receipts…'
        try{
          await journal.erase()
          opts.settings=true
          device=true
          draw()
          const result=$('#settings')
          if(result){
            const success=document.createElement('p')
            success.setAttribute('role','status')
            success.textContent='Shared records removed. New flights stay on this device.'
            result.querySelector('summary').after(success)
          }
        }catch(e){
          msg.textContent=e.message
          confirm.disabled=false
          confirm.checked=false
          $('#sharePaths').disabled=false
          $('#sharePaths').checked=journal.enabled()
        }
      }
    }
    if (mine)
      $('#sharePaths').onchange = (e) => {
        journal.change(e.target.checked)
        opts.settings = true
        device = !e.target.checked
        draw()
      }
    $('#logRefresh').onclick = () => {
      journal.sync()
      draw()
    }
    $('#logSource').onclick = () => {
      device = !device
      draw()
    }
    load(ticket).catch((err) => {
      if (ticket === version) {
        console.warn(err)
        $('#logInfo').textContent =
          'Could not open records. Try again or switch to local.'
      }
    })
  }
  async function load(ticket) {
    const mine = tab === 'history',
      rank = tab === 'rank'
    const query = { view: tab, date, period }
    if (mode) query.mode = mode
    if (mission >= 0) query.mission = mission
    let data,
      local = device
    if (!local) {
      try {
        data = await journal.read(query)
      } catch {
        local = true
      }
    }
    if (local) {
      const rows = (await journal.local(mine || rank ? null : date)).filter(
        (r) => match(r, mode, mission),
      )
      data = rank
        ? localRanks(rows, date, period, mission, get, pilot)
        : localSummary(rows)
    }
    if (ticket !== version) return
    const info = $('#logInfo'),
      content = $('#logContent')
    info.textContent =
      (local
        ? device
          ? 'This browser'
          : 'Offline · This browser'
        : mine
          ? 'Your synced flights'
          : 'Shared worldwide') +
      ' · ' +
      (rank
        ? period === 'all'
          ? 'All dates'
          : data.from === data.to
            ? date + ' UTC'
            : data.from + ' – ' + data.to + ' UTC'
        : mine
          ? 'All dates'
          : date + ' UTC')
    if (local && !device) $('#logSource').textContent = 'Retry online'
    if (local && !device) $('#logSource').onclick = draw
    if (rank) {
      const best = data.rows[0]?.score
      const rule =
        mission < 0
          ? 'Your best published score each UTC day counts once. Weeks start on Monday. Months follow the UTC calendar.'
          : 'Best successful run per pilot, out of 1,000. Mission scores reward ' +
            (missions[mission].options.carrier ? 'wire selection, centring, touchdown, sink and airspeed.' : missions[mission].options.gates
              ? 'passing close to ring centres.'
              : missions[mission].options.abort
                ? 'short stopping distance and centreline control.'
                : missions[mission].type === 'Takeoff'
                  ? 'centreline control and efficient liftoff.'
                  : 'a smooth, centred touchdown near the aiming blocks and stopping on the line.')
      content.innerHTML =
        cards([
          ['Your rank', data.rank ? '#' + data.rank : '—', 'good'],
          ['Pilots', num(data.pilots)],
          ['Top score', num(best), 'hot'],
        ]) +
        `<p>${rule}</p>
    <h3>Top 50 · ${mission < 0 ? 'Daily challenge' : missions[mission].name}</h3>
    <div class="logList">${data.rows.map((r) => `<div class="leaderLine ${r.mine ? 'mine' : ''}"><b>#${r.pos}</b><span>${r.country ? flag(r.country) + ' ' : ''}${esc(r.name)}${r.mine ? ' · You' : ''}</span><small>${r.days}d</small><strong>${num(r.score)}</strong></div>`).join('') || '<p>No eligible scores for this period.</p>'}</div>
    <button class="logWide" id="toDaily">Today’s posted scores →</button>`
      $('#toDaily').onclick = () => leaders(0)
      return
    }
    const t = data.totals
    content.innerHTML =
      cards([
        ['Attempts', num(t.attempts)],
        ['Success', num(t.success), 'good'],
        ['Failed', num(t.failure), 'warn'],
        ['Abandoned', num(t.aborted)],
        ['In flight', num(t.active)],
        ['Best score', num(t.best), 'hot'],
      ]) +
      (mine
        ? cards([
            ['Career points', num(t.points), 'good'],
            ['Flight time', duration(t.seconds)],
            ['Days flown', num(t.days)],
          ])
        : '') +
      `<div class="logSub"><span>${mine ? 'All recorded scores add to your career points. Rankings use separate rules.' : num(t.pilots) + (t.pilots === 1 ? ' pilot · ' : ' pilots · ') + (t.success + t.failure ? Math.round((100 * t.success) / (t.failure + t.success)) + '% success on completed flights' : 'No completed flights')}</span>
    <select id="filterStatus" aria-label="Show paths by outcome">${option('', 'Every outcome', '')}${Object.entries(
      outcomes,
    )
      .map(([k, v]) => option(k, v, ''))
      .join('')}</select></div>
    <div id="radarView"></div><p id="pathCount"></p>
    <div class="logOptions"><button id="getMore" hidden>Load remaining paths</button><button id="exportLog">Export flight data</button><button id="summary">Share summary</button></div>
    <div class="logLower"><section><h3>Breakdown</h3><div class="logList">${data.breakdown.map((r) => `<button class="logBreak" data-filtermode="${r.mode}" data-filtermission="${r.mission}"><span>${name(r)}<small>${r.success} successful · ${r.failure} failed</small></span><strong>${num(r.attempts)} ›</strong></button>`).join('') || '<p>No flights recorded.</p>'}</div>
    <p>Attempts include restarts and exits. Inactive flights are marked abandoned after five minutes and can resume later. Legacy scores have no path.</p>
    <button id="compete" class="logWide">View rankings →</button></section>
    <section><h3>${mine ? 'Flight history' : 'Recorded flights'}</h3><div class="logList" id="logFlights"></div></section></div>`
    const all = data.rows
    let selected = null
    function paint() {
      remove()
      const outcome = $('#filterStatus').value
      const subset = all.filter((r) => !outcome || r.outcome === outcome)
      const show = selected ? [selected] : subset.filter((r) => r.points.length)
      const view = $('#radarView')
      view.replaceChildren()
      const keys = mine ? comparisonKeys(show) : null
      const flightButtons = new Map()
      remove = mountScope(view, show, {
        keys,
        onFocus(key) {
          for (const [identity, button] of flightButtons)
            button.setAttribute('aria-pressed', String(identity === key))
        },
      })
      $('#pathCount').textContent =
        (selected
          ? 'One flight selected · Tap it again for all paths'
          : num(show.length) +
            ' paths shown · ' +
            num(all.length) +
            ' of ' +
            num(t.attempts) +
            ' flights loaded') +
        ' · Aligned to the runway. Paths are approximate.'
      $('#getMore').hidden = !data.next
      const log = $('#logFlights')
      let cap = 0
      log.innerHTML = ''
      const next = () => {
        log.querySelector('.showMore')?.remove()
        for (const r of subset.slice(cap, cap + 40)) {
          const el = document.createElement('button')
          el.disabled = !r.points.length
          el.className = 'logFlight ' + r.outcome
          el.setAttribute('aria-pressed', r === selected)
          el.innerHTML = `<span>${esc(formatFlight(r))}<small>${mine ? r.date + ' · ' : ''}${r.craft === 3 ? 'Kestrel F7' : fleet[r.craft]?.name || ''} · ${duration(r.seconds)}${r.reason ? ' · ' + esc(r.reason) : ''}${r.pending ? ' · Pending sync' : r.rejected ? ' · Device only' : ''}</small></span><b>${outcomes[r.outcome]}<small>${r.score == null ? '—' : num(r.score) + ' pts'}</small></b>`
          const key = keys?.get(r)
          if (key) {
            const badge = document.createElement('i')
            badge.className = 'scFlightKey'
            badge.style.setProperty('--ink', key.color)
            badge.textContent = key.number
            el.prepend(badge)
            flightButtons.set(key, el)
          }
          el.onclick = () => {
            if (key) {
              view.querySelector(`[data-flight="${key.number - 1}"]`).click()
            } else {
              selected = selected === r ? null : r
              paint()
            }
            view.scrollIntoView({ block: 'center' })
          }
          log.append(el)
        }
        cap += 40
        if (cap < subset.length) {
          const b = document.createElement('button')
          b.className = 'showMore'
          b.textContent = 'More flights'
          b.onclick = next
          log.append(b)
        }
        if (!subset.length) log.innerHTML = '<p>No flights in this view.</p>'
      }
      next()
    }
    $('#filterStatus').onchange = () => {
      selected = null
      paint()
    }
    content.querySelectorAll('[data-filtermode]').forEach(
      (b) =>
        (b.onclick = () => {
          mode = b.dataset.filtermode
          mission = Number(b.dataset.filtermission)
          draw()
        }),
    )
    $('#compete').onclick = () => {
      tab = 'rank'
      period = mine ? 'all' : 'day'
      mode = ''
      draw()
      scrollTo(0, 0)
    }
    $('#summary').onclick = () =>
      share(
        `Final Arc · ${mine ? 'My career' : date + ' UTC'} · ${mission >= 0 ? missions[mission].name : modes[mode] || 'All flights'}${local ? ' · Local' : ''}\n${t.attempts} attempts · ${t.success} successful · ${t.failure} failed · ${t.aborted} abandoned · ${t.active} in flight · best ${num(t.best)}`,
      )
    let loading
    function fetchAll() {
      if (loading) return loading
      loading = (async () => {
        while (data.next != null && ticket === version) {
          const page = await journal.read({ ...query, before: data.next })
          if (ticket !== version) return
          all.push(...page.rows)
          data.next = page.next
          $('#pathCount').textContent =
            'Loading flights · ' + all.length + ' / ' + t.attempts
        }
        if (ticket === version) paint()
      })().finally(() => (loading = null))
      return loading
    }
    const issue = () => {
      if (ticket === version)
        $('#pathCount').textContent =
          'Connection interrupted. Retry loading the remaining paths.'
    }
    $('#getMore').onclick = () => fetchAll().catch(issue)
    $('#exportLog').onclick = async () => {
      try {
        if (data.next) await fetchAll()
        if (ticket !== version) return
        const flights = all.map(
          ({
            id,
            date,
            mode,
            mission,
            airport,
            dest,
            outcome,
            score,
            seconds,
            craft,
            points,
            reason,
          }) => ({
            id,
            date,
            mode,
            mission,
            airport,
            dest,
            outcome,
            score,
            seconds,
            craft,
            points,
            reason,
          }),
        )
        saveFile('FinalArc-' + (mine ? 'career' : date) + '.json', {
          source: local ? 'local' : 'shared',
          filters: query,
          totals: t,
          breakdown: data.breakdown,
          axes: ['seconds', 'lateral_m', 'along_runway_m', 'above_runway_m'],
          flights,
        })
      } catch {
        issue()
      }
    }
    paint()
    if (data.next && t.attempts <= 1800) fetchAll().catch(issue)
  }
  draw()
  return stop
}
