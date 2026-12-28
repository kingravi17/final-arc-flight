import {day} from './flight.js'
import {periods,validDay} from './records.js'
import {missions} from './missions.js'
import {scenarios,label,rates,edition,averageEligible} from './runs34.js'
import {rankable} from './ledger34.js'
import {codes} from './board.js'
const time=n=>Math.floor(n/60)+'m '+Math.floor(n%60)+'s'
const opt=(k,s,sel)=>'<option value="'+k+'" '+(k===sel?'selected':'')+'>'+s+'</option>'
const title={success:'Success',failure:'Failed objective',crash:'Crash',abandoned:'No result'}
const conditional=(ok)=>ok?'checked':''
// The same compact standings and explanatory copy serve today's recap,
// the mission archive and the device-only edition.
const amount=n=>Number(n).toLocaleString('en-US')
export function metric40(row,group,sort){
  if(group==='runs')return String(row.score)
  if(group==='country'&&sort==='total')return amount(row.total)
  return row.average<.05?'<0.1':Number(row.average).toFixed(1)
}
export function rankingTitle40(group,sort,local){
  if(group==='runs')return 'Top flights'
  if(group==='name')return 'Nickname averages'
  return (local?'Chosen flags':'Countries')+' · '+(sort==='total'?'Total points':'Average score')
}
export function rankingControls40(group,sort){
  const buttons=[['runs','Flights'],['name','By name'],['country','By country']]
  return `<div class="switch40" role="group" aria-label="Leaderboard grouping">${buttons.map(([id,t])=>
    `<button type="button" data-rank40="${id}" aria-pressed="${group===id}">${t}</button>`).join('')}</div>
    <label class="sort40" ${group==='country'?'':'hidden'}>Rank by
      <select data-sort40>${opt('total','Total points',sort)}${opt('average','Average score',sort)}</select></label>`
}
export function bindRankings40(root,onSelect){
  const sort=root.querySelector('[data-sort40]')
  const buttons=root.querySelectorAll('[data-rank40]')
  for(const el of buttons)el.onclick=()=>{
    const group=el.dataset.rank40
    if(el.getAttribute('aria-pressed')==='true')return
    for(const btn of buttons)btn.setAttribute('aria-pressed',String(btn===el))
    sort.parentElement.hidden=group!=='country'
    onSelect(group,sort.value)
  }
  sort.onchange=()=>onSelect('country',sort.value)
}
export function standings40(d,{group='runs',sort='total',flag,esc,nation,detail=false}){
  const country=group==='country',flights=group==='runs',byTotal=country&&sort==='total'
  const about=flights?'Only successful flights with positive scores earn a rank.':
    (country?(d.local?'Device totals use flags chosen for saved nicknames.':
      'Only opted-in scores count, grouped by approximate connection country at upload.'):
      (d.local?'Each saved nickname and flag pair counts separately.':'Shared scores with the same nickname and flag count toward one average.'))+
    ' Crashes count as zero.'
  const rows=d.rows.filter(r=>flights?r.score>0:r.average>0&&r.total>0&&r.attempts>0).slice(0,50)
  const empty=flights?'No positive scores in this selection.':country?'No country has a positive total here yet.':'No named scores with positive points here yet.'
  const result=rows.map((r,i)=>{
    const code=codes.includes(r.country)?r.country:''
    const heading=country?(code?nation(code):'Unknown'):r.name||'Anonymous'
    const display=(code?'<span class="flag40">'+flag(code)+'</span> ':'')+'<bdi>'+esc(heading)+'</bdi>'
    const small=flights?(detail?esc(label(r.id))+' · '+esc(r.date)+' · ':'')+time(r.seconds):
      amount(r.attempts)+(r.attempts===1?' flight':' flights')+' · '+
      (byTotal?'Avg '+esc(metric40(r,group,'average')):country?'Total '+amount(r.total):'Best '+amount(r.best))
    return `<li class="place40 ${i+1===d.rank&&flights?'mine40':''}"><b class="index40">${i+1}</b>
      <div><strong>${display}</strong><small>${small}</small></div>
      <b class="points40">${esc(metric40(r,group,sort))}</b></li>`
  }).join('')
  return `<section class="standings40"><h3>${rankingTitle40(group,sort,d.local)}</h3><p>${about}</p>
    ${rows.length?`<div class="key40"><span>Top 50</span><span>${flights?'Score':byTotal?'Total points':'Average'}</span></div>
    <ol aria-label="${rankingTitle40(group,sort,d.local)}">${result}</ol>`:'<p class="empty40">'+empty+'</p>'}</section>`
}
const countryNotice40='Include my score in country totals using the country Cloudflare estimates at upload. No GPS is used.'

export function mountSubmission(el,row,{journal,flag,nation,show,onRank}){
  if(!row||!el)return
  const zero=!rankable(row),local=journal.localOnly
  const ranked=()=>!zero&&row.rank>0
  const status=()=>row.delivery==='sent'?ranked()?'Public score · #'+row.rank:
    row.post?.scope==='named'?'Included in nickname averages · Unranked':'Included in anonymous totals':
    row.delivery==='pending'?'Saved here · Upload pending':row.delivery==='closed'?'Scoreboard closed · Saved here':
    row.delivery==='rejected'?'Saved here · Server validation failed':'Saved to My logbook'
  const message=()=>{
    el.innerHTML='<p role="status"></p><button type="button">View flight records</button>'
    el.querySelector('p').textContent=status()
    if(ranked())onRank?.('Daily rank #'+row.rank)
    el.querySelector('button').onclick=()=>show(row.delivery!=='sent',
      row.post?.name&&!ranked()?'name':row.post?.countryConsent&&!ranked()?'country':'runs')
  }
  if(!averageEligible(row)||(zero&&!(row.seconds>0))||row.delivery||row.date!==day()){
    message()
    if(row.delivery==='pending')Promise.resolve(journal.send(row)).then(message)
    return
  }
  el.innerHTML=`<details class="entry34"><summary>Saved privately · ${local?'Add a local nickname':zero?'Share this zero in averages':'Publish this score'}</summary>
    <form><p>${local?'Your nickname and flag stay on this device.':zero?
      'This flight scored zero and cannot earn a rank. You can include it in shared averages. No path is sent.':
      'Your score, mission, date and flight time will be public. Named scores also count in nickname averages. No path is sent.'}</p>
    <label class="opt34"><input type="checkbox" id="nameConsent"> ${local?'Save':'Publish'} my nickname and chosen flag with this score</label>
    <div id="namePanel34" hidden><label>${local?'Device nickname':'Public nickname'}<input maxlength="18" id="name" autocomplete="off" disabled></label>
    <label>Chosen flag<select id="country" disabled>${[...codes].sort((a,b)=>nation(a).localeCompare(nation(b))).map(k=>opt(k,flag(k)+' '+nation(k),'IN')).join('')}</select></label></div>
    ${zero?'<label class="opt34" hidden><input type="checkbox" id="averageConsent40"> Include this zero in my '+(local?'device':'public')+' nickname average.</label>':''}
    ${!local&&row.seconds>0?'<label class="opt34"><input type="checkbox" id="countryConsent40">'+countryNotice40+'</label>':''}
    <button class="primary"></button><p role="status"></p></form></details>`
  const $=s=>el.querySelector(s),check=$('#nameConsent'),button=$('button'),
    avg=$('#averageConsent40'),country=$('#countryConsent40')
  function update(){
    $('#namePanel34').hidden=$('#name').disabled=$('#country').disabled=!check.checked
    if(avg){
      avg.parentElement.hidden=!check.checked
      if(!check.checked)avg.checked=false
    }
    button.disabled=local&&!check.checked||zero&&(check.checked?!avg.checked:!country?.checked)
    button.textContent=local?'Save on this device':check.checked?'Publish with my name':
      zero?'Share anonymous zero':'Publish as Anonymous'
  }
  for(const input of [check,avg,country])if(input)input.onchange=update
  update()
  $('form').onsubmit=async e=>{
    e.preventDefault()
    const name=check.checked?$('#name').value.trim():''
    if(check.checked&&(!/^[\p{L}\d][\p{L}\p{M}\d ._'-]{0,17}$/u.test(name)||/^anonymous$/i.test(name))){
      $('[role=status]').textContent='Choose a nickname starting with a letter or digit. Use up to 18 characters.'
      return
    }
    button.disabled=true
    const ok=await journal.publish(row,name,check.checked?$('#country').value:'',check.checked,!!avg?.checked,!!country?.checked)
    if(ok)message()
    else{update();$('[role=status]').textContent='This flight is saved privately. Sharing is unavailable.'}
  }
}
export function mountRuns(host,tab,opts,{journal,esc,flag,nation,legacy,pilot,leaders,share}){
  const $=s=>host.querySelector(s),prefs=journal.prefs()
  let mission=typeof opts.mission==='number'?'flight-'+opts.mission:opts.mission||'',
    period=opts.period||(tab==='history'?'all':'day'),date=opts.date||day(),seed='',generation=0,unmount
  const device=journal.localOnly||tab==='history'
  let group=opts.group||'runs',sort=opts.sort||'total'
  host.innerHTML=`<section class="runs34">
    <div class="tag">Flight records · Manual gear · Series ${edition}</div><h2>My logbook</h2>
    <div class="actions"><button id="device34">My flights</button><button id="shared34">Rankings</button><button id="radar34">3D radar</button></div>
    <details class="prefs34" ${opts.settings?'open':''}><summary>Privacy &amp; sharing · <span id="mode34"></span></summary>
    <p>This browser saves every attempt, even restarts and crashes, with a rough game path. Clearing this site’s data removes your local history and deletion receipts. No account is required.</p>
    <label class="opt34"><input id="stats34" type="checkbox" ${conditional(prefs.stats)}> Include future attempts in anonymous totals</label>
    <p>Send a fresh receipt for each run, UTC time, mission and version, seed, aircraft, outcome, duration, score and checks. No nickname or device ID. Turn this off before flying to choose a nickname on a result.</p>
    <label class="opt34"><input id="list34" type="checkbox" ${conditional(prefs.board)}> List future ranked successes publicly as Anonymous</label>
    <label class="opt34"><input id="country40" type="checkbox" ${conditional(prefs.country===true)}> ${countryNotice40}</label>
    <p>Future eligible shared flights count toward that country's total and average. Crashes count as zero.</p>
    <label class="opt34"><input id="paths34" type="checkbox" ${conditional(prefs.paths)}> Show future simulated paths and results on public radar</label>
    <p>Changes apply to future flights and cancel unsent automatic shares when turned off. Previously sent results remain until removed. <a href="/privacy.html">Privacy details</a></p>
    <button id="erase34">Remove my shared flights</button>
    ${pilot?'<button id="legacy34">Remove pre-update shares</button>':''}
    <p role="status" id="privacy34"></p></details>
    <div class="filter34">
    <label>Source<select id="source34">${opt('device','Device',device?'device':'')}${opt('public','Shared',device?'':'public')}${pilot?opt('legacy','Local archive · v32 and earlier',''):''}</select></label>
    <label>Period<select id="period34">${Object.entries(periods).map(([k,v])=>opt(k,v,period)).join('')}</select></label>
    <label>UTC date<input type="date" id="date34" value="${date}" max="${day()}"></label>
    <label>Mission<select id="mission34"></select></label></div>
    <div id="switch40">${rankingControls40(group,sort)}</div>
    <div id="data34" aria-live="polite"></div>
    <button id="download34" hidden>Export selected local flights</button></section>`
  if(journal.localOnly){
    $('#shared34').hidden=true
    $('.prefs34').hidden=true
    $('#source34').querySelector('[value=public]').remove()
    $('.prefs34').after('Standalone edition · Flights and rankings stay on this device.')
  }
  const privacy=$('#privacy34'),source=$('#source34'),data=$('#data34')
  function updatePrefs(){
    const on=$('#stats34').checked
    for(const id of ['#paths34','#list34','#country40']){
      $(id).disabled=!on
      if(!on)$(id).checked=false
    }
    $('#mode34').textContent=on?'Anonymous totals':'Private'
  }
  updatePrefs()
  for(const input of host.querySelectorAll('.prefs34 input'))input.onchange=async()=>{
    updatePrefs()
    await journal.change({stats:$('#stats34').checked,paths:$('#paths34').checked,board:$('#list34').checked,country:$('#country40').checked})
    privacy.textContent='Preferences updated.'
  }
  for(const [key,handler] of [['#erase34',journal],['#legacy34',legacy]])if($(key))$(key).onclick=async()=>{
    if(!confirm('Remove these shared results using this browser’s receipts? Your local history stays here.'))return
    $(key).disabled=true
    try{
      if(handler===journal){$('#stats34').checked=false;updatePrefs()}
      await handler.erase()
      privacy.textContent='Shared records for these receipts removed.'
      refresh()
    }catch{privacy.textContent='Removal incomplete. Reconnect and retry before clearing this site.'}
    finally{$(key).disabled=false}
  }
  const select=$('#mission34')
  function catalog(extra=[]){
    const ids=[...new Set([...(mission?[mission]:[]),...missions.map(m=>'flight-'+m.index),...scenarios,...extra])]
    select.innerHTML=opt('','All missions',mission)+opt('daily','Daily series',mission)+ids.filter(k=>k!=='daily'&&/^[a-zA-Z0-9-]{1,48}$/.test(k)).map(k=>opt(k,esc(label(k)),mission)).join('')
  }
  catalog()
  $('#date34').onchange=e=>{if(validDay(e.target.value)){date=e.target.value;refresh()}}
  $('#period34').onchange=e=>{period=e.target.value;refresh()}
  select.onchange=()=>{mission=select.value;seed='';refresh()}
  source.onchange=refresh
  $('#shared34').onclick=()=>{source.value='public';tab='rank';refresh()}
  $('#device34').onclick=()=>{source.value='device';tab='history';refresh()}
  $('#radar34').onclick=()=>{tab='radar';refresh()}
  bindRankings40(host,(next,order)=>{group=next;sort=order;refresh()})
  async function refresh(){
    const n=++generation
    unmount?.();unmount=null
    const radar=tab==='radar',old=source.value==='legacy'
    $('#switch40').hidden=radar||old
    $('#period34').disabled=radar||old
    $('#period34').value=radar?'day':period
    select.disabled=old
    $('#date34').disabled=!radar&&period==='all'&&!old
    for(const [id,on] of [['#radar34',radar],['#shared34',!radar&&source.value==='public'],['#device34',!radar&&source.value==='device']])
      $(id).setAttribute('aria-pressed',String(on))
    $('#download34').hidden=true
    data.textContent='Loading flight records…'
    if(old){
      const rows=await legacy.local(date)
      if(n!==generation)return
      data.innerHTML='<h3>Earlier rules · '+date+'</h3>'+rows.map(r=>'<p>'+esc(r.airport)+' · '+esc(r.outcome)+' · '+time(r.seconds)+' · '+(r.score??'—')+'</p>').join('')
      if(!rows.length)data.append('No local archive flights for this date.')
      return
    }
    const query={mission,period:radar?'day':period,date,...(seed!==''?{seed}:{}),
      ...(radar?{view:'radar'}:group==='country'?{group,sort}:group==='name'?{group}:{})}
    const d=await journal.query(query,source.value==='device')
    if(n!==generation||!host.isConnected)return
    if(d.catalog)catalog(d.catalog)
    const info=d.local?source.value==='device'?'This device':'Shared board unavailable · Showing this device':'Shared flight totals'
    const heading='<p>'+info+(journal.temporary()?' · Storage restricted. Some runs are temporary.':'')+'</p>'+
      (seed!==''?'<button id="resetSeed34">Seed '+seed+' ×</button>':'')
    if(radar){
      const tracks=d.paths.filter(r=>r.path?.length>1).map(r=>({...r,points:r.path,mode:r.dest?'route':r.id.startsWith('flight-')?'mission':'practice',
        mission:+r.id.slice(7),outcome:r.outcome==='abandoned'?'aborted':r.outcome}))
      data.innerHTML=heading+'<h3>Flight radar · '+tracks.length+' paths</h3><div id="scope34"></div>'
      if(tracks.length){
        const {mountScope,comparisonKeys}=await import('./scope.js')
        if(n===generation&&host.isConnected)unmount=mountScope($('#scope34'),tracks,{keys:comparisonKeys(tracks)})
      }else data.append('Select another date or switch sources. Only explicitly shared paths appear publicly.')
    }else{
      const r=rates(d)
      const facts=[['Attempts',d.attempts],['Success',d.success],['Failed',d.failure],['Crashes',d.crash],['No result',d.abandoned],['Best',d.best>0?d.best:'—']]
      const log=d.attemptsList
      if(log?.length){
        const button=$('#download34')
        button.hidden=false
        button.onclick=()=>{
          const records=log.map(({receipt,post,delivery,rank,automatic,...flight})=>flight)
          const url=URL.createObjectURL(new Blob([JSON.stringify(records)],{type:'application/json'}))
          const a=document.createElement('a')
          a.href=url;a.download='Final-Arc-'+date+'.json';a.click()
          setTimeout(()=>URL.revokeObjectURL(url),6000)
        }
      }
      data.innerHTML=heading+'<div class="grid34">'+facts.map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('')+'</div>'+
      '<p>'+r.success+' success · '+r.failure+' failed including crashes · '+r.resolved+(r.resolved===1?' completed attempt.':' completed attempts.')+' Restarts and unfinished flights are excluded from rates. Total time '+time(d.seconds)+'.</p>'+
      standings40(d,{group,sort,flag,esc,nation,detail:true})+
      (log?'<h3>Latest flights</h3>'+log.slice(0,100).map(x=>'<div class="record34"><span>'+esc(label(x.id))+'<small>'+new Date(x.stamp).toISOString().slice(0,19).replace('T',' ')+' UTC · '+time(x.seconds)+' · '+title[x.outcome]+(x.delivery?' · '+esc(x.delivery):'')+(x.rank?' · #'+x.rank+' at submission':'')+'</small></span><strong>'+(x.score??'—')+'</strong></div>').join(''):'')+
      '<h3>Mission history</h3><p>Select a day and scenario to compare the same seed. Counts include every shared outcome on the public view.</p>'+
      d.history.slice(0,120).map((a,i)=>'<button class="history34" data-index="'+i+'">'+esc(label(a.id))+' · '+a.date+'<small>Seed '+a.seed+' · '+a.attempts+' attempts · '+rates(a).success+' success · '+time(a.seconds)+' · Best '+(a.best??'—')+'</small></button>').join('')
      for(const el of data.querySelectorAll('[data-index]'))el.onclick=()=>{
        const h=d.history[+el.dataset.index]
        mission=select.value=h.id;date=$('#date34').value=h.date;seed=h.seed;period='day'
        refresh();host.scrollIntoView()
      }
    }
    if($('#resetSeed34'))$('#resetSeed34').onclick=()=>{seed='';refresh()}
  }
  refresh()
  return ()=>{generation++;unmount?.()}
}
