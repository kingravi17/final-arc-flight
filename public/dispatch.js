import { briefingDiagram, levelDescription, missionFocus, pilotCopy } from './academy20.js'
import { goldGoal, precision } from './medals.js'
import { missionBreakdown, missionTargets } from './records.js'
import { missions, dispatch, deckPractice, evaluate, zoneReport } from './missions.js'
import { carrierGrade, missingCorrection, deckMissions28, qualificationReport } from './carrier.js'
import { flightTip } from './coach.js'
import { fleet, airframe } from './fleet.js'
import { flareDrill, flareReport } from './flare17.js'
const $ = (s) => document.querySelector(s)
const paths = {
  Takeoff:
    'M3 29 H41 M5 20 L13 22 L37 5 Q44 3 40 10 L17 26 L9 26 Z M22 16 L12 9 L17 8 L29 11',
  Landing:
    'M3 29 H41 M6 5 L12 12 L37 20 Q44 25 37 25 L8 17 L3 6 Z M17 14 L26 6 L30 7 L24 17',
  Navigation: 'M21 3 L36 30 L21 23 L6 30 Z M21 3 V23',
}
export function flightCard(aircraft, perf) {
  const jet = fleet[aircraft] ?? fleet[0]
  const {vr,ref,mass} = perf || jet
  const notes = [
    'Balanced roll and thrust. Make small corrections on final.',
    'Quick roll response. Use short inputs and let the wings settle.',
    'Engines spool slowly. Set power early and leave room to stop.'
  ]
  return `<section class="fleet32" aria-label="Aircraft targets" aria-live="polite">
    <div><span>ROTATE</span><b>${Math.round(vr)} <small>kt</small></b></div>
    <div><span>APPROACH</span><b>${Math.round(ref)} <small>kt</small></b></div>
    <div><span>MASS</span><b>${+(mass/1000).toFixed(1)} <small>t</small></b></div>
    <p>${notes[aircraft] || notes[0]}</p></section>`
}
export function fleetOptions() {
  return fleet
    .map(
      (p, i) =>
        `<option value="${i}">${p.name} · ${p.role}</option>`,
    )
    .join('')
}
export function hangar(page, launch, get, save, replay, preload) {
  const gold = () => get('missionGold') || []
  const completed = () => get('completed6') || []
  const badge = (m) => `<span class="level ${m.level}">${m.level}</span>`
  const symbol = (m) =>
    `<svg aria-hidden="true" viewBox="0 0 44 34"><path d="${paths[m.type]}"/></svg>`
  const decks = missions.filter(m=>m.options.carrier)
  const deckByName = operation => decks.find(m=>m.options.operation===operation) || decks[0]
  const atSea = (m) => m.options.time === 'Night' ? 'Night storm' : m.options.time === 'Dusk' ? 'Crosswind' : 'Daylight'
  const lessonName = stage => stage==='direct'?'Direct bank':stage==='final' ? 'Short final' : 'Line up'
  const progressKey = (m,stage,real) => 'deckPractice25-'+m.index+'-'+stage+(real?'-real':'')
  const practiceBest = (m,stage,real) => Number(get(progressKey(m,stage,real))) || 0
  function practiceCount(real) {
    return decks.reduce((total,m)=>total+Number(!!practiceBest(m,'line',real))+Number(!!practiceBest(m,'final',real)),0)
  }
  function school(m,pilotView) {
    const box=document.createElement('dialog')
    box.id='school25'
    box.setAttribute('aria-labelledby','lessonTitle25')
    const lesson=(stage,seconds,tip)=>{
      const best=practiceBest(m,stage)
      return `<button data-lesson="${stage}"><span>${lessonName(stage)} <small>~${seconds} s</small></span><em>${tip}</em><b>${best ? '✓ Best '+best+' / 1,000' : 'Start drill'} →</b></button>`
    }
    const day=m.options.operation==='carrier'
    const duration=parseInt(levelDescription(m).duration)
    box.innerHTML=`<header><h2 id="lessonTitle25">Deck practice</h2><button aria-label="Close practice" type="button">×</button></header>
      <div class="lessonMeta25 pace26"><span>${atSea(m)} · ${practiceCount()} / 6 passed</span>
      <select id="drillPace26" aria-label="Practice speed"><option value="guide">Guided</option><option value="real">Full speed</option></select></div>
      <p>Move on <b>NOW</b>. <span id="paceTip26"></span> Catch a wire to pass.</p>
      <div class="tasks25">
      ${lesson('final',duration-40,day?'Time a short pull for wire 3.':'Join before the last gusts and control your descent.')}
      ${lesson('line',duration-23,day?'Bank right to line up, then pull briefly on final.':'Bank against the drift, then pull on final.')}
      </div>
      <small>Drills use Approach assist. Best scores stay on this device. Only full missions count for rankings and gold.</small>`
    document.body.append(box)
    const pace=box.querySelector('#drillPace26')
    pace.value=get('drillPace26')==='real'?'real':'guide'
    const explain=()=>{
      const full=pace.value==='real'
      box.querySelector('.pace26 span').textContent=atSea(m)+' · '+practiceCount(full)+' / 6 passed'
      for(const btn of box.querySelectorAll('[data-lesson]')){
        const best=practiceBest(m,btn.dataset.lesson,full)
        btn.querySelector('b').textContent=(best?'✓ Best '+best+' / 1,000':'Start drill')+' →'
      }
      box.querySelector('#paceTip26').textContent=full
      ? '1× cues lead the gust. Let go on RELEASE.'
      : 'Time slows as the bar fills. Let go on RELEASE.'
    }
    explain()
    pace.onchange=()=>{save('drillPace26',pace.value);explain()}
    box.querySelector('header button').onclick=()=>box.close()
    box.onclose=()=>box.remove()
    for(const btn of box.querySelectorAll('[data-lesson]'))btn.onclick=()=>{
      box.close()
      const practice=deckPractice(m,pilotView,btn.dataset.lesson)
      practice.deckDrill.realTime=pace.value==='real'
      launch(practice)
    }
    box.showModal()
  }
  // Local carrier qualifications have their own records. They cannot
  // overwrite a ranked full approach, a coached drill or the UTC landing.
  const assignments=Object.keys(deckMissions28)
  const tally28=()=>decks.reduce((n,m)=>n+assignments.filter(key=>practiceBest(m,key,true)>0).length,0)
  const durations28=[[27,29,31],[16,17,18],[12,13,13]]
  function qualify(condition='carrier',pilot=false,stage=null){
    const m=deckByName(condition)
    const i=decks.indexOf(m)
    stage=stage || assignments.find(k=>!practiceBest(m,k,true)) || 'hook'
    const j=assignments.indexOf(stage), exercise=deckMissions28[stage]
    const passed=practiceBest(m,stage,true)
    const requirements=['Hook down by 5 s · 145 kt','No contact · climb ≥65 ft','Touch down · climb ≥13 ft']
    const briefing=[
      'Tap HOOK or press J. Pull on NOW, release on cue and catch a wire.',
      'Hold 57% until WAVE OFF. Set full power within 2.5 s. Pull fully on cue, then release.',
      'Keep hook up. Set full power within 2.5 s of the call. Pull fully on BOLTER.'
    ]
    page(`<section class="q28" aria-labelledby="ql28">
      <div class="q28-top"><h2 id="ql28">Carrier flights</h2><b>${tally28()} / 9</b></div>
      <nav aria-label="Carrier conditions" class="q28-tabs">${decks.map(d=>`<button data-condition28="${d.options.operation}" aria-pressed="${d===m}" aria-label="${atSea(d)}">${d.options.operation==="crosswind"?"Dusk":atSea(d)}</button>`).join('')}</nav>
      <div class="q28-photo" style="background-image:linear-gradient(0deg,#081423ec,#08142300 90%),url('m${m.index}.webp')">
        <b>KESTREL F7 · CV7</b>
        <strong>${exercise.title}</strong>
        <span>${m.level} · ${Math.abs(m.options.cross)} kt ${m.options.cross>0?'→':'←'} · ${durations28[j][i]} s</span>
      </div>
      <div class="q28-choice">
        <nav class="q28-stages" aria-label="Choose a carrier qualification">${assignments.map((key,k)=>{
          const best=practiceBest(m,key,true)
          return `<button aria-pressed="${key===stage}" data-qual28="${key}"><b>${deckMissions28[key].title}</b><small>${best?'✓ '+best:'0'+(k+1)}</small></button>`
        }).join('')}</nav>
        <p class="q28-goal"><strong>${requirements[j]}</strong>${briefing[j]}</p>
        <div class="q28-fly"><select aria-label="View" id="view28"><option>Chase</option><option>Cockpit</option></select><button id="launch28" class="primary">Fly mission →</button></div>
        <small>1× · Approach assist · ${passed?'Local best '+passed:'Local scores'}</small>
        <button id="ranked28">Ranked landing &amp; practice →</button>
      </div>
    </section>`)
    const view=$('#view28')
    view.selectedIndex=pilot?1:0
    const cockpit=()=>view.selectedIndex===1
    for(const b of document.querySelectorAll('[data-condition28]'))
      b.onclick=()=>{qualify(b.dataset.condition28,cockpit(),stage);$('[data-condition28][aria-pressed=true]').focus({preventScroll:true})}
    for(const b of document.querySelectorAll('[data-qual28]'))
      b.onclick=()=>{qualify(condition,cockpit(),b.dataset.qual28);$('[data-qual28][aria-pressed=true]').focus({preventScroll:true})}
    $('#launch28').onclick=()=>launch(deckPractice(m,cockpit(),stage))
    $('#ranked28').onclick=()=>brief(m,false,{pilotView:cockpit()})
  }
  function qualifyResult(c,f,tape){
    const m=c.mission,drill=c.deckDrill,{stage}=drill
    const r=qualificationReport(c,f)
    const previous=practiceBest(m,stage,true)
    drill.attempts++
    f.logScore=r.score
    if(r.ok && r.score>previous)save(progressKey(m,stage,true),r.score)
    const title=deckMissions28[stage].title
    const ix=assignments.indexOf(stage)
    const next=ix===2?decks[(decks.indexOf(m)+1)%decks.length]:m
    const follow=assignments[(ix+1)%3]
    const summary=r.ok?(stage==='hook'?'Wire '+f.wire+' secured':stage==='foul'?'Deck cleared':'Bolter recovered'):f.crash||f.failed||'Check missed'
    page(`<section class="q28 q28-result outcome">
      <div class="q28-top"><h2>${title}</h2><b>${tally28()} / 9</b></div>
      <div class="q28-points"><small>${atSea(m)} · ${Math.round(f.t-f.joined)} s · Try ${drill.attempts}</small>
       <h3>${summary}</h3><b>${r.score} <small>/ 1,000</small></b>
       <small>${!r.ok?'Pass to score':r.score>previous?'New best':previous?'Best '+previous:'On this device'}</small></div>
      <div class="q28-rows">${r.rows.map(([name,max,pts,detail])=>`<div><b>${name}</b><small>${detail}</small><strong>${r.ok?pts+' / '+max:pts===max?'Met':'—'}</strong></div>`).join('')}</div>
      <div class="q28-actions">
       <button id="again" class="primary">Retry</button>
       <button id="other">${r.ok?'Next flight':'Missions'} →</button>
       ${tape.length>10?'<button id="review">Replay</button>':''}
      </div>
      <p>${r.tip}</p>
    </section>`)
    $('#again').onclick=()=>launch(c)
    $('#other').onclick=()=>qualify((r.ok?next:m).options.operation,c.pilotView,r.ok?follow:stage)
    if($('#review'))$('#review').onclick=()=>replay(c,tape)
  }
  function carrierBoard() {
    return `<section class="fleet24" aria-label="Carrier missions">
      <header><h2>Carrier landing</h2><span>${practiceCount(get('drillPace26')==='real') ? practiceCount(get('drillPace26')==='real')+' / 6 drills' : 'Kestrel F7'}</span></header>
      <div>${decks.map((m,i)=>`<button type="button" id="${i===0?'carrier23':m.options.operation+'24'}" data-sea="${m.options.operation}" aria-label="${m.name} · ${atSea(m)} · ${m.level}">
        <img src="m${m.index}.webp" alt="" width="330" height="150">
        <span>${atSea(m)}</span><small>${m.level} <b>↗</b></small></button>`).join('')}</div><button id="qualify28">Carrier qualifications <b>${tally28()} / 9 →</b></button></section>`
  }
  function card(m) {
    const info = levelDescription(m)
    const bestScore = get('flightBest34-' + m.index)
    const best = m.options.gates ? get('gates11-' + m.index) : null
    const record = Number.isFinite(best)
      ? `<span class="gateBest" title="Your lowest average distance from ring centre on this device">Best avg · ${best.toFixed(1)} m</span>`
      : ''
    return `<button class="mission" data-id="${m.index}"><img loading="lazy" alt="" src="m${m.index}.webp" width="660" height="300">${record}<span class="missionLine">${symbol(m)} ${m.type} ${badge(m)}</span><div class="leg20"><span>${m.a.city}</span><span>${info.duration}</span></div><b>${m.name}</b><span class="goal20">${m.goal}</span><div class="missionData20"><span>${info.constraint}</span><span>${m.options.vis || 'Clear'} · ${m.options.time || 'Day'}</span></div><small>${m.id}${m.options.carrier ? ' · Resolute' : m.options.to ? ' → ' + m.options.to : ' · RWY ' + m.a.rwy} <em>${bestScore ? bestScore+' · ' : ''}${gold().includes(m.index) ? '★ Gold' : completed().includes(m.index) ? '✓ Passed' : 'Briefing →'}</em></small></button>`
  }
  function zoneCard(m, f) {
    const z=m.options.zone
    if (!z) return ''
    const result=f && zoneReport({zone:z,target:m.options.target},f)
    const limits=[
      [ 'Touchdown', (z.aim-z.radius)+'–'+(z.aim+z.radius)+' m'],
      [ 'Centreline','±'+z.width+' m'],
      [ 'Sink rate','≤ '+z.sink+' ft/min'],
      [ 'Stop','±'+z.stop+' m']
    ]
    const dot = result ? 50+(f.contact.td-z.aim)/z.radius*26 : 50
    const pin = result ? '<i style="left:'+Math.max(2,Math.min(98,dot))+'%" aria-hidden="true"></i>' : ''
    return '<div class="aim19"><div><b>Precision landing</b><strong>Gold stripe · '+z.aim+' m</strong></div>'+
      '<div class="strip19" aria-hidden="true"><span></span>'+pin+'</div>'+
      limits.map(([key,limit],i)=>{
        const check=result?.checks[i]
        return '<div><span>'+key+'</span><small>'+limit+'</small>'+
          (check?'<b class="'+(check.pass?'good19':'miss19')+'">'+(check.pass?'✓ ':'× ')+check.value+'</b>':'')+'</div>'
      }).join('')+'</div>'
  }
  function board() {
    const next = missions.find(m=>!completed().includes(m.index)) || missions.find(m=>!gold().includes(m.index)) || missions[0]
    return `<section class="missions" id="missions"><div class="missionHead"><h2>Missions</h2><small>${completed().length} / ${missions.length} passed</small><button data-slide="-1" aria-label="Previous mission">‹</button><button data-slide="1" aria-label="Next mission">›</button></div><div class="filters">${['All', 'Takeoff', 'Landing', 'Navigation'].map((x, i) => `<button aria-pressed="${!i}" data-filter="${x}">${x}</button>`).join('')}</div><div class="sequence20"><button id="nextTask" data-next="${next.index}"><span>${completed().length===0?'Start here':completed().length===missions.length?'Fly again':'Continue'} · </span>${next.name} →</button><label><select id="level20" aria-label="Filter missions by difficulty"><option value="">All levels</option><option>Easy</option><option>Medium</option><option>Hard</option><option>Expert</option></select></label></div><div class="missionGrid" aria-label="Choose mission" role="region" tabindex="0">${missions.map(card).join('')}</div><div id="missionCount20" aria-live="polite"></div><button id="precision19">Precision landings <span>3 hard approaches →</span></button></section>`
  }
  function bind() {
    if($('#qualify28'))$('#qualify28').onclick=()=>qualify()
    for(const b of document.querySelectorAll('button[data-sea]'))
      b.onclick = () => brief(deckByName(b.dataset.sea))
    const next = $('#nextTask')
    next.onclick = () => brief(missions[Number(next.dataset.next)])
    const level = $('#level20')
    const jump = document.querySelector('#precision19')
    if (jump) jump.onclick = () => {
      level.value = ''
      const filter=$('[data-filter="Landing"]')
      filter.click()
      const first = $('.mission[data-id="9"]')
      first.focus({preventScroll:true})
      first.scrollIntoView({block:'nearest',inline:'start',behavior:'instant'})
    }
    $('#goMissions').onclick = () =>
      $('#missions').scrollIntoView({ block: 'start' })
    $('#firstLaunch20').onclick = () => brief(missions[0])
    const grid = $('.missionGrid')
    const visible = () => [...grid.querySelectorAll('.mission:not([hidden])')]
    const directions = [...document.querySelectorAll('[data-slide]')]
    const counter = $('#missionCount20')
    function applyFilters(fromLevel) {
      let category = $('.missions [data-filter][aria-pressed="true"]').dataset.filter
      const matches = m => (!level.value || level.value === m.level) && (category === 'All' || category === m.type)
      // Expert currently contains landings only. Widen the other filter
      // rather than leaving an empty carousel or making navigation fail.
      if (!missions.some(matches)) {
        if (fromLevel) category = 'All'
        else level.value = ''
      }
      for(const b of document.querySelectorAll('.missions [data-filter]'))
        b.setAttribute('aria-pressed',b.dataset.filter === category)
      for (const b of grid.querySelectorAll('.mission')) b.hidden = !matches(missions[b.dataset.id])
      grid.scrollLeft = 0
      const total = visible().length
      counter.textContent = total+' '+(total===1?'mission':'missions')+(level.value?' · '+level.value:'')+(category==='All'?'':' · '+category)
      const fits = grid.scrollWidth <= grid.clientWidth + 2
      for (const btn of directions) btn.disabled = fits
    }
    level.onchange = () => applyFilters(true)
    applyFilters(false)
    const observer = new ResizeObserver(() => {
      if (!grid.isConnected) { observer.disconnect(); return }
      const fits = grid.scrollWidth <= grid.clientWidth + 2
      for (const btn of directions) btn.disabled = fits
    })
    observer.observe(grid)
    function move(step) {
      const cards = [...grid.querySelectorAll('.mission:not([hidden])')]
      if (cards.length < 2) return
      const dx = cards[1].offsetLeft - cards[0].offsetLeft
      const max = grid.scrollWidth - grid.clientWidth
      const target =
        step > 0 && grid.scrollLeft >= max - 2
          ? 0
          : step < 0 && grid.scrollLeft <= 2
            ? max
            : grid.scrollLeft + dx * step
      grid.scrollTo({
        left: target,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'instant'
          : 'smooth',
      })
    }
    grid.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
      e.preventDefault()
      const step = e.key === 'ArrowRight' ? 1 : -1
      if (e.target === grid) return move(step)
      const cards = [...grid.querySelectorAll('.mission:not([hidden])')]
      cards[
        (cards.indexOf(e.target) + step + cards.length) % cards.length
      ].focus()
    }
    $('.missions').onclick = (e) => {
      const el = e.target.closest('button')
      if (!el) return
      if (el.dataset.slide) return move(+el.dataset.slide)
      if (el.dataset.filter) {
        for (const b of document.querySelectorAll('[data-filter]'))
          b.setAttribute('aria-pressed', b === el)
        applyFilters(false)
      } else if (el.matches('.mission[data-id]')) brief(missions[el.dataset.id])
    }
  }
  function returnToCard(m) {
    $('#home').click()
    const card = $('.mission[data-id="' + m.index + '"]')
    card.focus({ preventScroll: true })
    card.scrollIntoView({
      block: 'center',
      inline: 'center',
      behavior: 'instant',
    })
  }
  const instructions = text => pilotCopy(text, matchMedia('(pointer:coarse)').matches)
  function coach(message, heading) {
    message = instructions(message)
    const highlighted = message.replace(
      /\b(ROTATE|BRAKE NOW|BRAKE|GEAR|Space|W|G|S)\b|[←→↓]/g,
      '<strong>$&</strong>',
    )
    return (
      '<div class="coach"><small>' +
      heading +
      '</small>' +
      highlighted +
      '</div>'
    )
  }
  function brief(m, guided = false, selection) {
    if (!m.options.carrier) preload?.(m.a, m.options)
    const info = levelDescription(m)
    const photo = 'm' + m.index
    page(`<section class="sortie briefing${m.options.carrier ? ' navalBrief' : ''}"><div class="plan20">${m.options.carrier ? `<nav class="seaTabs24" aria-label="Carrier conditions">${decks.map(d=>`<button data-op="${d.options.operation}" type="button" aria-pressed="${d===m}">${atSea(d)}</button>`).join('')}</nav>` : ''}<div class="briefHero20" style="background-image:linear-gradient(0deg,#0a1423 0%,transparent 136%),url('${photo}.webp')"><div class="missionLine">${symbol(m)} ${m.type} · ${m.id} ${badge(m)}</div><h2>${m.name}</h2><div class="leg20"><span>${info.skill}</span> <span>~${info.duration}</span></div></div><div class="objective"><b>${m.goal}</b>${m.options.carrier ? `<span class="firstBank24">${m.options.offset < 0 ? "→ Bank right" : "← Bank left"} first, then release. Hold 145 kt.</span>` : ""}</div>${zoneCard(m) || briefingDiagram(m)}
 <p>${m.a.city} · ${m.options.carrier ? 'Resolute · 24 kt' : 'RWY ' + m.a.rwy} · ${m.options.time || 'Day'} · ${m.options.vis || 'Clear'}<br>Crosswind ${Math.abs(m.options.cross || 0)} kt ${m.options.cross ? (m.options.cross > 0 ? '→' : '←') : ''} · ${m.options.carrier ? 'Moving deck' : m.options.wet ? 'Wet runway' : 'Dry runway'}</p>
 ${coach((m.options.carrier?'Lower GEAR on final. Reduce thrust after the wire catches. ':m.type==='Landing'||m.options.to?'Lower GEAR on approach. After contact, bring thrust to zero. ':'')+m.tip + (m.options.gates ? ' Put the small flight path symbol inside the ring. Amber means correct now.' : ''), guided ? 'Guided landing · Follow the prompts' : 'Flight plan')}
 <div class="goldBadge"><b>★ Optional gold</b> <span></span></div>
 </div>
 <div class="choices20"><h3>Flight setup</h3><form id="missionPlan20"><label>Aircraft<select id="craft"${m.options.carrier ? ' disabled' : ''}>${m.options.carrier ? '<option>Kestrel F7 · Fighter</option>' : fleetOptions()}</select></label>${m.options.carrier ? '' : '<div id="missionAircraft"></div>'}<label>Camera<select id="seat"><option>Chase</option><option>Cockpit</option></select></label>
 ${m.index === 1 ? instructions('<button type="button" id="flareDrill"><span>Flare drill · 18 s · Unranked</span><small>Start centred at 48% power. At 25 ft, pull down or hold ↓ for ½ second, then release.</small></button>') : ''}</form>
 ${m.options.carrier?`<label class="bankSelect28">Roll control<select id="bankSelect28"><option value="assist">Approach assist</option><option value="direct">Direct bank</option></select></label><p class="bankHint28" id="bankHint28"></p>`:''}
 ${m.options.carrier?'<button type="button" id="direct28" style="width:100%;min-height:46px;margin:4px 0 10px;color:#93f5da;border:1px solid #39766f;background:#10323f">Train Direct bank · Daylight →</button>':''}
 <details class="scoringGuide"><summary>How to score 1,000 points</summary><p></p></details>
 ${m.options.carrier?'<button id="openQual28">Carrier qualifications · 9 flights →</button>':''}
 <p class="muted">Mission ranking · Best successful run counts</p><button id="list">All missions</button></div><div class="startDock20">${m.options.carrier ? '<button id="practice25" type="button">Practice</button>' : ''}<button form="missionPlan20" class="primary" id="startMission">Start mission →</button></div></section>`)
    if(m.options.carrier) {
      const select=$('#bankSelect28')
      select.value=selection?.deckDrill?.stage==='direct'?'direct':
        selection?.deckDrill || get('directBank28')===false?'assist':'direct'
      $('#direct28').onclick=()=>launch(deckPractice(decks[0],$('#seat').selectedIndex===1,'direct'))
      function explainBank(){
        const direct=select.value==='direct'
        if(m.options.operation==='carrier'){
          const tip=direct?
            'Tap right for about 0.1 s, centre the stick and wait for the wings to level. Check drift before tapping again. Use 57% thrust and keep the hook down. Descend through contact without a flare. If you miss, set full power and climb.':
            m.tip
          $('.plan20 .coach').outerHTML=coach(tip,'Flight plan')
        }
        $('#bankHint28').textContent=direct
          ? 'Tap for about 0.1 s to align. Release to level on the new heading. Train the full approach unranked below.'
          : m.options.operation==='storm'
            ? 'Nudge to intercept, then centre the stick. Assist gently banks back to line up. Add power before a sustained turn.'
            : 'Tap to line up. Hold to keep turning. Release a sustained turn to level on the new heading.'
      }
      select.onchange=()=>{save('directBank28',select.value==='direct');explainBank()}
      explainBank()
    }
    if(m.options.carrier) $('#openQual28').onclick=()=>qualify(m.options.operation,$('#seat').selectedIndex===1)
    if(m.options.carrier) $('#practice25').onclick=()=>school(m,$('#seat').selectedIndex===1)
    if(m.options.carrier) for(const b of document.querySelectorAll('button[data-op]')) {
      b.onclick = () => {
        if (b.dataset.op !== m.options.operation)
          brief(deckByName(b.dataset.op),false,{pilotView:$('#seat').selectedIndex === 1})
      }
    }
    if (m.options.carrier && m.options.operation !== 'carrier') {
      const extra = document.createElement('p')
      extra.className = 'manual24'
      extra.textContent = matchMedia('(pointer:coarse)').matches ?
        'Hold RUD left or right for fine alignment. Hold AIR BRK briefly to slow down. Release to retract.' :
        'Q / E · left / right rudder for fine alignment. Hold Space for the air brake. J toggles the hook.'
      $('.plan20 .coach').after(extra)
    }
    $('#craft').selectedIndex = m.options.carrier ? 0 : selection?.aircraft ?? (get('craft6') || 0)
    if (selection?.pilotView) $('#seat').selectedIndex = 1
    const targets = () => {
      if (!m.options.carrier) {
        const index = $('#craft').selectedIndex, jet = fleet[index] ?? fleet[0]
        $('#missionAircraft').innerHTML = flightCard(index)
        const diagram = $('.plan20 .briefMap20')
        if (diagram) diagram.outerHTML = briefingDiagram(m, index)
        const tip = m.tip.replaceAll('136 kt', jet.vr + ' kt').replaceAll('140 kt', jet.ref + ' kt')
        $('.plan20 .coach').outerHTML = coach(tip + (m.options.gates ? ' Put the small flight path symbol inside the ring. Amber means correct now.' : ''), guided ? 'Guided landing · Follow the prompts' : 'Flight plan')
      }
      $('.goldBadge span').textContent = instructions(goldGoal(m, $('#craft').selectedIndex))
      $('.scoringGuide p').textContent = missionTargets(
        m,
        $('#craft').selectedIndex,
      )
    }
    $('#craft').addEventListener('change', targets)
    targets()
    if ($('#flareDrill'))
      $('#flareDrill').onclick = () =>
        launch(
          flareDrill(
            m.a,
            $('#craft').selectedIndex,
            $('#seat').selectedIndex === 1,
          ),
        )
    $('form').onsubmit = (e) => {
      e.preventDefault()
      if (!m.options.carrier) save('craft6', $('#craft').selectedIndex)
      launch({
        ...dispatch(
          m,
          $('#craft').selectedIndex,
          $('#seat').selectedIndex === 1,
        ),
        directBank: !!m.options.carrier && $('#bankSelect28').value==='direct',
        guided: guided || m.index === 1,
      })
    }
    $('#list').onclick = () => returnToCard(m)
  }
  function flareResult(c, f, retry) {
    const session = c.flareDrill
    const { title, tip, sink, safe, soft } = flareReport(f,c.a)
    session.attempts++
    const eligible = safe && f.flareFeet != null
    const improved = eligible && session.best != null && sink < session.best
    if (eligible) session.best = Math.min(session.best ?? Infinity, sink)
    const pull =
      f.flareFeet == null
        ? 'No pull'
        : 'Pull at ' + f.flareFeet + ' ft · ' + f.flareSeconds.toFixed(2) + ' s'
    const best =
      session.best == null
        ? ''
        : '<br>' +
          (improved ? 'New best' : 'Session best') +
          ' · ' +
          session.best +
          ' ft/min'
    page(`<section class="sortie outcome">
      <div class="missionLine">${symbol(missions[1])} Flare drill · Unranked · #${session.attempts}</div>
      <h2>${title}</h2>
      <p>${airframe(c).name} · Goal ≤ 350 ft/min</p>
      <div id="itinerary"><b>${sink == null ? 'No touchdown' : sink + ' ft/min'}</b><br>${pull}${best}</div>
      ${coach(tip, soft ? 'Flight notes' : 'Next attempt')}
      <div class="actions"><button class="primary" id="again">Retry drill</button><button id="fullLanding">Guided landing</button></div>
    </section>`)
    const again = $('#again')
    again.onclick = retry
    again.focus({ preventScroll: true })
    $('#fullLanding').onclick = () => brief(missions[1], true, c)
  }
  function ringStats(c, f, ok) {
    const hits = f.ringPasses || []
    if (!hits.length) return ''
    const key = 'gates11-' + c.mission.index
    const mean = hits.reduce((sum, h) => sum + h.distance, 0) / hits.length
    const prior = get(key)
    const improved = ok && (prior == null || mean < prior)
    if (improved) save(key, mean)
    const best = improved ? mean : prior
    const record =
      best == null
        ? ''
        : `<strong>${improved ? 'New best' : 'Best'} · ${Number(best).toFixed(1)} m</strong>`
    const widest = hits.reduce((a, b) => (a.distance >= b.distance ? a : b))
    return `<div class="passes">${hits
      .map(({ dx, dy, distance, missed }, i) => {
        const radius = c.gates[i].radius
        const scale = 15 / Math.max(radius, distance * 0.86)
        const x = 20 + dx * scale,
          y = 20 - dy * scale
        const horizontal =
          Math.abs(dx) < 0.05
            ? 'Centred'
            : Math.abs(dx).toFixed(1) + ' m ' + (dx < 0 ? 'left' : 'right')
        const vertical =
          Math.abs(dy) < 0.05
            ? 'Level'
            : Math.abs(dy).toFixed(1) + ' m ' + (dy < 0 ? 'low' : 'high')
        return `<button type="button" class="crossing${hits[i] === widest ? ' focusGate' : ''}" data-gate="${i}" title="Replay gate ${i + 1}" aria-label="Replay gate ${i + 1}, ${distance.toFixed(1)} m from centre, ${horizontal}, ${vertical}"><small>▶ Gate ${i + 1}</small>
       <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="#102a37" stroke="currentColor" stroke-width="1.6"/><path d="M20 5v30M5 20h30" fill="none" stroke="#8cb5c8" stroke-width=".8" stroke-dasharray="2 2"/><circle cx="${x}" cy="${y}" r="3.1" fill="currentColor" stroke="#091624" stroke-width="1.1"/></svg>
       <strong>${distance.toFixed(1)} m</strong><span>${horizontal}<br>${vertical}</span></button>`
      })
      .join(
        '',
      )}</div><div class="gateBest">${ok ? 'Average ' + mean.toFixed(1) + ' m' : 'Outside ring'} ${record}</div>`
  }
  function carrierNotes(f, ok, c, award) {
    if(c.deckDrill?.stage==='direct'){
      if(ok)return 'Direct bank passed. The full mission uses the same handling and starts from the same position.'
      if(!f.contact && Math.abs(f.x)>13 && !f.stalled)
        return 'Missed '+(f.x<0?'left':'right')+' of the landing lane. Tap for about 0.1 s, centre the stick and let the wings settle before correcting again.'
    }
    if (ok && c.deckDrill && f.wire === 3)
      return 'Wire 3 caught. Try the full approach to compete for gold.'
    if(ok && f.wire===3 && !award?.ok) {
      const off=f.contact.offset
      if(Math.abs(off)>(c.operation==='storm'?1.5:2))
        return 'Wire 3. Nudge '+(off>0?'left':'right')+' earlier and release to stop the drift.'
      if(c.operation==='storm') return f.contact.speed<140
        ? 'Wire 3. Add a little power earlier to reach 140 kt for gold.'
        : 'Wire 3. Ease power earlier to stay below 150 kt for gold.'
      return 'Wire 3. Level the wings earlier for gold.'
    }
    if (ok) return f.wire === 3
      ? 'Gold pass. You met every precision target.'
      : 'Wire ' + f.wire + ' caught. ' + (f.wire < 3 ? 'Touch down later. Pull briefly on LOW and aim 70 m in.' : 'Touch down earlier. Ease down on HIGH and aim 70 m in.')
    if (!f.contact && (f.stall || f.crash === 'Stall'))
      return 'The jet stalled before touchdown. Unload the wing, add power and let airspeed rebuild before pulling up.'
    if (f.crash === 'Water impact' && !f.contact && f.z < 0)
      return 'You hit the sea ' + Math.round(-f.z) + ' m before the stern. Ease the nose up on LOW, release as the path settles and hold 145 kt.'
    if (f.crash === 'Wing strike') return 'Level the wings before crossing the stern. Use a short rudder input for the final alignment.'
    if (f.crash === 'Tail strike') return 'The nose was too high for the moving deck. Keep descending with the hook down and avoid a flare.'
    if (f.crash === 'Island strike') return 'You hit the tower. Stay in the lit landing lane to the left of the island.'
    if (f.crash === 'Excessive crab') return 'The nose was too far off the deck heading. Use short rudder inputs to align before touchdown.'
    if (f.crash === 'Hard impact') return 'Watch the sink rate and the rising deck. Ease the descent before the stern.'
    if (f.crash === 'Ramp strike') return 'You arrived below the stern. Correct the low path earlier and leave space for the deck to rise.'
    if (!f.hook && f.contact) return 'The hook was up. Lower it before deck contact using HOOK or J.'
    if (f.bolter) return 'You missed the wires. Keep power on for the escape. Next time hold the descent through contact without a flare.'
    if (Math.abs(f.x) > 10) return 'Line up earlier with short sideways inputs. Follow the offset arrow and allow the wings to level.'
    if (f.stall || f.v < 126) return 'Protect your airspeed. Ease the nose down and restore thrust before you get slow.'
    return 'Approach at 145 kt. Use small pitch corrections and keep descending to the wires. The arresting cable handles the stop.'
  }
  function result(c, f, tape) {
    if(c.deckDrill?.qualification)return qualifyResult(c,f,tape)
    const m = c.mission,
      ok = evaluate(c, f),
      td = f.contact
    const drill=c.deckDrill
    const missed = drill && f.wire && !f.crash && !f.failed && missingCorrection(c,f)
    let practiceInfo=''
    if(drill) {
      drill.attempts++
      f.logScore=ok?carrierGrade(f).score:0
      const before=practiceBest(m,drill.stage,drill.realTime)
      if (ok && f.logScore>before) save(progressKey(m,drill.stage,drill.realTime),f.logScore)
      const best=Math.max(before,f.logScore)
      practiceInfo=(drill.realTime?'Full speed':'Guided')+' · Unranked · Attempt '+drill.attempts+(best?' · '+(best>before?'New best ':'Best ')+best:'')
    }
    if (!drill && ok && !completed().includes(m.index))
      save('completed6', [...completed(), m.index])
    if (!drill && ok && f.logScore > (get('flightBest34-' + m.index) || 0)) save('flightBest34-' + m.index, f.logScore)
    const rows = ok ? missionBreakdown(c, f) : []
    const focus = missionFocus(rows)
    const focusCard = focus
      ? `<div class="nextTry22"><b><span>${focus.name}</span><strong>−${focus.lost} pts</strong></b>${focus.detail}</div>`
      : '<div class="nextTry22 perfect22">Full points in every category</div>'
    const award = ok ? precision(c, f, tape) : null
    if (!drill && award?.ok && !gold().includes(m.index))
      save('missionGold', [...gold(), m.index])
    const details = c.carrier
      ? (f.wire ? 'Caught wire ' + f.wire + ' of 4' : f.bolter ? 'Missed all four wires' : 'No wire caught') +
        (td && !ok ? '<br>Touchdown ' + td.td.toFixed(1) + ' m from stern · ' + td.speed.toFixed(1) + ' kt' : '') +
        (ok ? ' · '+Math.round(f.z - td.td)+' m stop' : '')
      : m.options.gates
      ? 'Gates cleared · ' + (f.passed || 0) + ' / 3' + ringStats(c, f, ok)
      : c.abort
        ? (f.groundSpeed < 0.5 ? 'Stop position' : 'Distance') +
          ' · ' +
          Math.round(f.z) +
          ' m'
        : c.takeoff
          ? 'Peak ' +
            Math.round((f.peak || 0) * 3.281) +
            ' ft · Drift ' +
            (f.drift || 0).toFixed(1) +
            ' m'
          : td
            ? 'Touchdown · ' +
              Math.round(td.sink) +
              ' fpm · ' +
              Math.abs(td.offset).toFixed(1) +
              ' m off centre' +
              (f.crash
                ? ''
                : '<br>Stopped ' +
                  Math.round(Math.abs(c.target - f.z)) +
                  ' m ' +
                  (f.z < c.target ? 'short of' : 'beyond') +
                  ' the line')
            : 'No touchdown'
    const reaction = drill && [['Bank',f.bankReleaseMs],['Pull',f.pullReleaseMs]]
      .filter(([,v])=>Number.isFinite(v) && v>=0)
      .map(([label,v])=>'<span>'+label+' <b>'+Math.round(v)+' ms</b></span>').join('')
    const reactionStrip = reaction ? '<div class="releaseReport26"><small>After RELEASE</small>'+reaction+'</div>' : ''
    const stepUp=drill && !drill.realTime && ok
    const heading=drill ? lessonName(drill.stage)+' · '+atSea(m) : m.name
    const duration=Math.round(f.t-(f.joined||0))
    const success=drill?'Drill passed':'Mission passed'
    const notes=missed ? missed+' on NOW, then release as the bar fills. Catch a wire to finish the drill.' : c.carrier ? carrierNotes(f,ok,c,award) : flightTip(c,f,tape)
    const progressInfo=drill ? practiceInfo : completed().length+'/'+missions.length+' passed'
    const status=f.stalled ? 'Stall recorded · ' : c.carrier ? '' : 'No stall · '
    page(`<section class="sortie outcome report20${c.carrier?' reportDeck25':''}${drill?' drillReview25':''}"><div class="reportStory20"><div class="missionLine">${symbol(m)} ${heading} ${drill?'<span class="level">Practice</span>':badge(m)}</div><h2>${ok ? success : missed ? 'Safe catch · Try again' : f.crash || f.failed || 'Objective missed'}</h2>
 ${ok ? `<div class="scoreTop22"><b>${drill?'Practice score':'Mission score'} <strong>${f.logScore} / 1,000</strong></b>${focusCard}</div>` : ''}
 ${c.carrier ? '' : '<p>'+m.goal+'</p>'}${zoneCard(m,f)}<div id="itinerary" class="${c.gates ? 'gatePanel' : ''}"><b>${airframe(c).name} · ${duration} s</b><br>${details}${c.gates ? '' : '<br>' + status + progressInfo}</div>
 ${coach(notes, ok ? 'Flight notes' : 'Next attempt')}${reactionStrip}</div>
 <div class="reportMetrics20">
 ${
   ok
     ? `<div class="earned"><h3>Score breakdown</h3>${rows
         .map(
           (r) =>
             `<div><span>${r.name}<small>${r.detail}</small></span><b>${r.earned} / ${r.max}</b></div>`,
         )
         .join('')}</div>`
     : missed ? '<p class="miss20">Wire '+f.wire+' caught. '+missed+' on cue to pass.</p>' : '<p class="miss20">Complete the mission to score points.</p>'
 }
 ${drill?.stage==='direct' ? '<div class="goldBadge"><b>Direct bank training</b> · Local score only</div>' : drill ? '<div class="goldBadge"><b>Practice only</b> · '+practiceCount(drill.realTime)+' / 6 drills passed on this device</div>' : award ? `<div class="goldBadge"><b>${award.ok ? '★ Gold earned' : '☆ Optional gold'}</b> ${award.detail}${award.ok || (c.carrier && f.wire===3) ? '' : '<br>' + instructions(goldGoal(m, c.aircraft))}</div>` : ''}
 </div><div class="actions"><button id="again">${drill?'Retry drill':'Try again'}</button>${c.carrier?'<button id="practice25">'+(stepUp?'Try 1×':'Practice')+'</button>':''}<button id="other">${drill?'Full mission':'All missions'}</button>${ok && !drill ? '<button id="next">Next mission</button>' : ''}${tape.length > 10 ? '<button id="review">Replay</button>' : ''}</div></section>`)
    $('#again').onclick = () => launch(c)
    if(c.carrier) $('#practice25').onclick=()=>{
      if(!stepUp)return school(m,c.pilotView)
      const normal=deckPractice(m,c.pilotView,drill.stage)
      normal.deckDrill.realTime=true
      save('drillPace26','real')
      launch(normal)
    }
    $('#other').onclick = () => drill ? brief(m,false,c) : returnToCard(m)
    if ($('#next'))
      $('#next').onclick = () =>
        brief(missions[(m.index + 1) % missions.length])
    for (const el of document.querySelectorAll('[data-gate]'))
      el.onclick = () =>
        replay({ ...c, replayGate: Number(el.dataset.gate) }, tape)
    if ($('#review')) $('#review').onclick = () => replay(c, tape)
  }
  return {
    board,
    bind,
    result,
    flareResult,
    lesson: () => brief(missions[1], true),
    carrierBoard,
    qualify,
    carrier: operation => brief(deckByName(operation)),
  }
}
