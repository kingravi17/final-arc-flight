// Assessment mode deliberately uses the same airframes, limits and fault
// integrators as the practice flights. Only the coaching layer changes.
import {sortieFlight, sortieReport, incidents, failureFacts} from './sorties26.js'
import {emergencyStatus} from './emergency32.js'
import {tractionReadout, waterScene} from './traction33.js'
import {airframe} from './fleet.js'
import {random} from './flight.js'

export const stages = ['gear', 'engine', 'brakes']
const $ = s => document.querySelector(s)
const stageName = id => incidents.find(m => m.id===id).name
const round = Math.round
// Keep the dispatch immutable through camera changes, retries and replays.
// New runs draw a different fault profile, independently of the ranked daily.
const pool=incidents.map(m=>m.id)
export function surprise(seed=Math.floor(Math.random()*0xffffffff),roster=pool) {
  const rng=random(seed), order=roster.slice()
  for (let i=order.length-1;i>0;i--) {
    const at=Math.floor(rng()*(i+1))
    ;[order[i],order[at]]=[order[at],order[i]]
  }
  order.length=3
  return {seed,order, jamPoint32:.32+.31*rng(), offset:rng()<.5?-19:19,
    failRight32:rng()<.5, rejectSpeed32:rng()<.4?96+Math.floor(rng()*19):0,
    // A later cut would let a neutral-stick climb leave the corridor
    // only after the score has already been recorded at 500 ft.
    failureFt32:78+Math.floor(rng()*41), slipRate32:.22+.072*rng(),
    time:rng()<.5?'Dusk':'Night'}
}
const label=plan=>plan?'Surprise check':'Emergency check'
function configure(c, plan) {
  const m=c.sortie, state=m.initial={...m.initial}
  if(m.id==='engine'){
    Object.assign(state,{decision32:true,failRight32:plan.failRight32,rejectSpeed32:plan.rejectSpeed32,failureFt32:plan.failureFt32})
    c.time=plan.time
    c.target=1320
    m.name='Takeoff decision'
    m.objective='On ABORT, idle and stop before 1,320 m. Otherwise rotate at 136 kt. Hold within ±24 m and level by 500 ft.'
    m.highlight=tape=>{
      const index=tape.findIndex(s=>s.rejectAt32 || s.engineAt32)
      return index<0?null:{index,label:tape[index].rejectAt32?'Abort':'Engine out'}
    }
  } else if(m.id==='gear') {
    state.jamPoint32=plan.jamPoint32
    c.offset=plan.offset
  } else if(m.id==='brakes') {
    m.scene=waterScene
    m.objective='Stop by 2,350 m. Release before standing water and reapply once clear and below 12% risk. Three seconds locked ruins the tyres.'
    state.surfaceSeed33=plan.seed
    state.slipRate32=plan.slipRate32
    c.time=plan.time
  }
}
export function checkLeg(previous = [], cockpit = false, plan=null) {
  const stage = previous.length
  if (stage >= stages.length) throw new Error('Flight check already complete')
  const c = sortieFlight((plan?.order || stages)[stage], cockpit)
  if(plan) configure(c,plan)
  c.check32 = {previous:previous.slice(), restarted:false, plan}
  const coached = c.sortie.hud
  c.sortie.hud = (c, f, set, alert, keys) => {
    // Keep heading, bank, engine and failure indications but remove the
    // step-by-step stick calls. The pilot still gets terrain/stall alerts.
    coached(c, f, set, alert, keys)
    const id = c.sortie.id
    if(id==='reserve') return
    if(id==='flaps'){
      const ft=Math.round((f.h-(300-f.z)*.0524)*3.28084)
      const path=Math.abs(ft)<3?'ON PATH':Math.abs(ft)+' FT '+(ft>0?'HIGH':'LOW')
      set('airPhase', f.ground?'ROLLOUT':f.flapJam33?'FLAP JAM':f.gate33?'FINAL · 150 KT':'GATE '+Math.max(0,round(-1000-f.z))+' M')
      set('airWind', f.ground?Math.max(0,round(c.target-f.z))+' M TO LINE':path)
      set('airPrompt', alert || (f.ground?round(100*f.brakePressure)+'% BRK':'FLAPS '+round(f.flaps*100)+'% · '+round(f.v)+' KT'))
      return
    }
    const phase = id==='gear'
      ? f.gearJam32 ? 'GEAR JAM' : f.gear===1 ? 'GEAR LOCKED' : 'GEAR NOT DOWN'
      : id==='engine'
        ? f.rejectAt32 ? 'RUNWAY BLOCKED' : f.rolling ? 'VR '+airframe(c).vr+' KT' : f.engineAt32 ? (f.rightOut32?'RIGHT ENG OUT':'LEFT ENG OUT') : 'CLIMB · 500 FT'
        : f.grip32<1 ? 'WHEELS LOCKED' : f.ground ? 'SKID RISK '+round(f.slipRisk32*100)+'%' : 'ANTI-SKID OFF'
    const track = Math.abs(f.x)<.5 ? 'CENTRED' : round(Math.abs(f.x))+' M '+(f.x<0?'LEFT':'RIGHT')
    const metric = tractionReadout(c,f) || (f.ground ? round(f.v)+' KT · '+round(f.brakePressure*100)+'% BRK' :
      f.rolling ? 'CHECK '+(stage+1)+' / 3' : track+' · '+round(f.roll)+'°')
    if (f.rejectAt32) set('airGs','STOP')
    set('airPhase',phase)
    set('airWind',emergencyStatus(c,f))
    set('airPrompt',f.rejectAt32 ? 'ABORT · IDLE + BRAKE' : alert && !/GEAR/.test(alert) ? alert : metric)
  }
  c.sortie.pause = () => '<div class="pauseMeta">'+label(plan)+' · '+(stage+1)+' of 3</div><h3>'+c.sortie.name+'</h3><p>'+c.sortie.objective+'</p><p>Restarting a leg turns this run into practice.</p>'
  return c
}

export function checkOutcome(c,f) {
  const report=sortieReport(c,f)
  const branch=c.sortie.id==='engine' ? f.rejectAt32?'Abort':f.engineAt32?(f.rightOut32?'R engine':'L engine'):'Decision' : stageName(c.sortie.id)
  const legs=[...c.check32.previous, {branch,score:report.score, failed:!report.ok, clean:report.ok&&!c.check32.restarted}]
  const full=legs.length===stages.length && report.ok
  const clean=full && legs.every(leg=>leg.clean)
  const points=legs.reduce((sum,leg)=>sum+leg.score,0)
  return {report, legs, full, clean, points}
}

export function examBoard(page, launch, get, save, replay, open) {
  const key=plan=>plan?'surprise-check32':'emergency-check32'
  const best=plan=>Math.min(3000,Math.max(0,Number(get(key(plan)))||0))
  // Keep a small local record for head-to-head challenges with identical faults.
  function records(){
    const saved=get('draws33')
    return Array.isArray(saved)?saved.filter(row=>Array.isArray(row)&&Number.isInteger(row[0])&&Number.isInteger(row[1])&&row[1]>0&&row[1]<=3000).slice(0,40):[]
  }
  function matchedBest(plan){
    return records().find(row=>row[0]===plan.seed)?.[1]||0
  }
  function copyLink(plan){
    const btn=$('#share33')
    btn.onclick=async()=>{
      const link='https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev/#draw-'+plan.seed.toString(36)
      try{await navigator.clipboard.writeText(link);btn.textContent='Link copied'}
      catch{
        const field=document.createElement('input')
        field.readOnly=true
        field.value=link
        field.setAttribute('aria-label','Challenge link')
        btn.replaceWith(field)
        field.select()
      }
    }
  }
  function tile(){
    return '<div class="examPicker32"><button id="check32" type="button"><span><strong>Emergency check</strong><small>Three aircraft · No steering prompts</small></span><b>'+(best()?'★ '+best():'Expert')+' →</b></button>'+
      '<button id="surprise32" type="button"><span><strong>Surprise check</strong><small>Three of five · Variable faults</small></span><b>'+(best(true)?'★ '+best(true):'Master')+' →</b></button></div>'
  }
  function bind() {
    $('#check32').onclick=()=>brief(false,[])
    $('#surprise32').onclick=()=>brief(false,[],surprise())
  }
  function strip(previous,plan){
    const ended=previous.some(leg=>leg.failed)
    return '<ol class="legs32">'+(plan?.order||stages).map((id,i)=>{
      const leg=previous[i]
      const state=leg ? (leg.failed?'failed':'flown') : !ended && i===previous.length ? 'current':''
      const name=leg?.branch || (plan && !leg && (ended || i>previous.length) ? 'Unknown' :
        plan && id==='engine' ? 'Decision' : stageName(id))
      const label=leg ? (leg.failed?'Failed':leg.score+' pts') : ''
      return '<li class="'+state+'"><small>0'+(i+1)+'</small><b>'+name+'</b><span>'+label+'</span></li>'
    }).join('')+'</ol>'
  }
  function brief(cockpit, previous, plan=null){
    const c=checkLeg(previous,cockpit,plan), mission=c.sortie, jet=airframe(c)
    const practice=previous.some(leg=>!leg.clean)
    page(`<section class="exam32">
      <div class="eyebrow32">${practice?'Practice · Restart used':label(plan)} · ${previous.length+1} of 3</div>
      <h2>${mission.name}</h2>${strip(previous,plan)}
      <div class="scene32" style="background-image:linear-gradient(0deg,#051221,transparent 90%),url('${mission.art}')">
        <strong>${jet.name} · ${c.a.id}</strong><span>${c.a.city} · ${c.a.rwy} · ${c.time} · ${c.takeoff?'VR '+jet.vr:mission.id==='flaps'?'APP '+mission.initial.speedBug:'VREF '+jet.ref}&nbsp;kt</span></div>
      <p>${mission.objective}</p>
      <p class="notes32">${practice?'You restarted a leg. Finish this run for practice or begin a new check to set a personal best.':plan?'Three of five flights. Faults and grip vary. No steering prompts. Clear all three without restarting to set a record.':'One failure ends the check. Clear all three without restarting to save a local best out of 3,000.'}</p>
      <div class="op26-go"><select aria-label="Camera" id="examSeat"><option>Chase</option><option>Cockpit</option></select><button id="startExam" class="primary">Fly leg ${previous.length+1} →</button></div>
      ${plan&&!previous.length?'<div class="draw33"><span>Draw '+plan.seed.toString(36).toUpperCase()+(matchedBest(plan)?' · Best '+matchedBest(plan):'')+'</span><button id="share33">Copy challenge</button></div>':''}
      <button id="leaveExam">${previous.length?'End check':'Emergency flights'}</button>
    </section>`)
    if(plan&&!previous.length)copyLink(plan)
    $('#examSeat').selectedIndex=Number(cockpit)
    $('#startExam').onclick=()=>launch(checkLeg(previous,$('#examSeat').selectedIndex===1,plan))
    $('#leaveExam').onclick=()=>open('emergency')
  }
  function result(c,f,tape){
    const {report,legs,points,clean,full}=checkOutcome(c,f)
    const {plan}=c.check32
    const record=clean&&points>best(plan)
    if(record)save(key(plan),points)
    // An aborted departure and a single-engine climb are separate categories.
    const category='set33-'+legs.map(leg=>leg.branch).sort().join('-')
    const prior=Number(get(category))||0
    if(plan&&clean&&points>prior)save(category,points)
    const exact=plan?matchedBest(plan):0
    if(plan&&clean&&points>exact){
      save('draws33',[[plan.seed,points],...records().filter(row=>row[0]!==plan.seed)].slice(0,40))
    }
    const matched=plan && (full||!report.ok) ? '<p class="notes32">Same draw · '+(Math.max(exact,clean?points:0)||'No clean run')+
      (full?'<br>Best for this combination · '+(Math.max(prior,clean?points:0)||'No clean run'):'')+'</p>':''
    const advance=report.ok&&!full
    const title = !report.ok ? f.crash||f.failed||'Check failed' :
      full ? clean ? 'Check passed' : 'Practice complete' : 'Leg cleared'
    const mark = !report.ok ? 'Check ended' : !legs.every(l=>l.clean) ? 'Practice · Restart used' :
      plan&&full ? points>exact?'New draw best':'Draw best '+exact :
      record ? 'New personal best' : best(plan) ? 'Best '+best(plan) : 'Local score'
    page(`<section class="exam32 outcome">
      <div class="eyebrow32">${plan?'Draw '+plan.seed.toString(36).toUpperCase():label(plan)} · ${c.sortie.name}</div><h2>${title}</h2>
      ${strip(legs,plan)}
      <div class="op26-score"><strong>${points}</strong> / 3,000 <small>${mark}</small></div>
      ${matched}${report.ok?'':failureFacts(c,f)}<p>${report.tip}</p>
      ${report.rows.map(r=>'<div class="line"><span>'+r.label+' · '+r.detail+'</span><b>'+r.score+'/'+r.max+'</b></div>').join('')}
      <div class="op26-actions"><button id="nextExam" class="primary">${advance?'Next flight →':'New check'}</button>
      ${plan&&!advance?'<button id="same33">Repeat draw</button><button id="share33">Copy challenge</button>':''}
      ${tape.length>10?'<button id="review">Replay</button>':''}<button id="practiceExam">Practise basics</button></div>
    </section>`)
    $('#nextExam').onclick=()=>brief(c.pilotView,advance?legs:[],advance?plan:plan?surprise():null)
    $('#practiceExam').onclick=()=>open(c.sortie.id)
    if(plan&&!advance){
      $('#same33').onclick=()=>brief(c.pilotView,[],plan)
      copyLink(plan)
    }
    if($('#review'))$('#review').onclick=()=>replay(c,tape)
  }
  function openDraw(hash){
    if(!/^#draw-[0-9a-z]{1,7}$/.test(hash))return false
    const seed=parseInt(hash.slice(6),36)
    if(seed>0xffffffff)return false
    brief(false,[],surprise(seed))
    return true
  }
  return {tile,bind,result,openDraw}
}
