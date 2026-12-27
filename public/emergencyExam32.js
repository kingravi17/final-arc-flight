// Assessment mode deliberately uses the same airframes, limits and fault
// integrators as the practice flights. Only the coaching layer changes.
import {sortieFlight, sortieReport} from './sorties26.js'
import {emergencyStatus, emergencies} from './emergency32.js'
import {airframe} from './fleet.js'

export const stages = ['gear', 'engine', 'brakes']
const $ = s => document.querySelector(s)
const stageName = id => emergencies.find(m => m.id===id).name
const round = Math.round
export function checkLeg(previous = [], cockpit = false) {
  const stage = previous.length
  if (stage >= stages.length) throw new Error('Flight check already complete')
  const c = sortieFlight(stages[stage], cockpit)
  c.check32 = {previous:previous.slice(), restarted:false}
  const coached = c.sortie.hud
  c.sortie.hud = (c, f, set, alert, keys) => {
    // Keep heading, bank, engine and failure indications but remove the
    // step-by-step stick calls. The pilot still gets terrain/stall alerts.
    coached(c, f, set, alert, keys)
    const id = c.sortie.id
    const phase = id==='gear'
      ? f.gearJam32 ? 'GEAR JAM' : f.gear===1 ? 'GEAR LOCKED' : 'GEAR NOT DOWN'
      : id==='engine'
        ? f.rolling ? 'VR '+airframe(c).vr+' KT' : f.engineAt32 ? 'LEFT ENG OUT' : 'CLIMB · 500 FT'
        : f.grip32<1 ? 'WHEELS LOCKED' : f.ground ? 'SKID RISK '+round(f.slipRisk32*100)+'%' : 'ANTI-SKID OFF'
    const track = Math.abs(f.x)<.5 ? 'CENTRED' : round(Math.abs(f.x))+' M '+(f.x<0?'LEFT':'RIGHT')
    const metric = f.ground ? round(f.v)+' KT · '+round(f.brakePressure*100)+'% BRK' :
      f.rolling ? 'CHECK '+(stage+1)+' / 3' : track+' · '+round(f.roll)+'°'
    set('airPhase',phase)
    set('airWind',emergencyStatus(c,f))
    set('airPrompt',alert && !/GEAR/.test(alert) ? alert : metric)
  }
  c.sortie.pause = () => '<div class="pauseMeta">Emergency check · '+(stage+1)+' of 3</div><h3>'+c.sortie.name+'</h3><p>'+c.sortie.objective+'</p><p>Restarting a leg turns this run into practice.</p>'
  return c
}

export function checkOutcome(c,f) {
  const report=sortieReport(c,f)
  const legs=[...c.check32.previous, {score:report.score, failed:!report.ok, clean:report.ok&&!c.check32.restarted}]
  const full=legs.length===stages.length && report.ok
  const clean=full && legs.every(leg=>leg.clean)
  const points=legs.reduce((sum,leg)=>sum+leg.score,0)
  return {report, legs, full, clean, points}
}

export function examBoard(page, launch, get, save, replay, open) {
  const best=()=>Math.min(3000,Math.max(0,Number(get('emergency-check32'))||0))
  function tile(){
    return '<button id="check32" type="button"><span><strong>Emergency check</strong><small>Three aircraft · No steering prompts</small></span><b>'+(best()?'★ '+best():'Expert')+' →</b></button>'
  }
  function bind() { $('#check32').onclick=()=>brief(false,[]) }
  function strip(previous){
    const ended=previous.some(leg=>leg.failed)
    return '<ol class="legs32">'+stages.map((id,i)=>{
      const leg=previous[i]
      const state=leg ? (leg.failed?'failed':'flown') : !ended && i===previous.length ? 'current':''
      const label=leg ? (leg.failed?'Failed':leg.score+' pts') : ''
      return '<li class="'+state+'"><small>0'+(i+1)+'</small><b>'+stageName(id)+'</b><span>'+label+'</span></li>'
    }).join('')+'</ol>'
  }
  function brief(cockpit, previous){
    const c=checkLeg(previous,cockpit), mission=c.sortie, jet=airframe(c)
    const practice=previous.some(leg=>!leg.clean)
    page(`<section class="exam32">
      <div class="eyebrow32">${practice?'Practice · Restart used':'Emergency check'} · ${previous.length+1} of 3</div>
      <h2>${mission.name}</h2>${strip(previous)}
      <div class="scene32" style="background-image:linear-gradient(0deg,#051221,transparent 90%),url('op32-${mission.id}.webp')">
        <strong>${jet.name} · ${c.a.id}</strong><span>${c.a.city} · ${c.a.rwy} · ${c.time} · ${c.takeoff?'VR '+jet.vr:'VREF '+jet.ref}&nbsp;kt</span></div>
      <p>${mission.objective}</p>
      <p class="notes32">${practice?'You restarted a leg. Finish this run for practice or begin a new check to set a personal best.':'One failure ends the check. Clear all three without restarting to save a local best out of 3,000.'}</p>
      <div class="op26-go"><select aria-label="Camera" id="examSeat"><option>Chase</option><option>Cockpit</option></select><button id="startExam" class="primary">Fly leg ${previous.length+1} →</button></div>
      <button id="leaveExam">${previous.length?'End check':'Emergency flights'}</button>
    </section>`)
    $('#examSeat').selectedIndex=Number(cockpit)
    $('#startExam').onclick=()=>launch(checkLeg(previous,$('#examSeat').selectedIndex===1))
    $('#leaveExam').onclick=()=>open('emergency')
  }
  function result(c,f,tape){
    const {report,legs,points,clean,full}=checkOutcome(c,f)
    const record=clean&&points>best()
    if(record)save('emergency-check32',points)
    const advance=report.ok&&!full
    const title = !report.ok ? f.crash||f.failed||'Check failed' :
      full ? clean ? 'Check passed' : 'Practice complete' : 'Leg cleared'
    const mark = !report.ok ? 'Check ended' : !legs.every(l=>l.clean) ? 'Practice · Restart used' :
      record ? 'New personal best' : best() ? 'Best '+best() : 'Local score'
    page(`<section class="exam32 outcome">
      <div class="eyebrow32">Emergency check · ${c.sortie.name}</div><h2>${title}</h2>
      ${strip(legs)}
      <div class="op26-score"><strong>${points}</strong> / 3,000 <small>${mark}</small></div>
      <p>${report.tip}</p>
      ${report.rows.map(r=>'<div class="line"><span>'+r.label+' · '+r.detail+'</span><b>'+r.score+'/'+r.max+'</b></div>').join('')}
      <div class="op26-actions"><button id="nextExam" class="primary">${advance?'Next flight →':'New check'}</button>
      ${tape.length>10?'<button id="review">Replay</button>':''}<button id="practiceExam">Train this leg</button></div>
    </section>`)
    $('#nextExam').onclick=()=>brief(c.pilotView,advance?legs:[])
    $('#practiceExam').onclick=()=>open(c.sortie.id)
    if($('#review'))$('#review').onclick=()=>replay(c,tape)
  }
  return {tile,bind,result}
}
