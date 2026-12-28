// Local daily proficiency flight. It uses the day's airport and winds.
// Commands are only read here. Flight physics and pilot inputs are unmodified.
import {mountBriefRadio} from './radio34.js'
import {daily,measure,clamp} from './flight.js'
const $=id=>document.getElementById(id)
const n=Math.round
const key=c=>'checkride27-'+c.date
export function checkride(date,pilotView=false){
  const c=daily(date),fast=c.seed%2===0, v=fast?148:132
  // At high elevation the same indicated speed brings higher true speed
  // at touchdown. Move only this practice stop line down the available strip.
  const altitude=Math.max(0,c.a.elev-2000)
  const target=Math.min(c.a.len-130,Math.max(1600,c.target)+(c.wet?150:0)+Math.round(altitude*.061/10)*10)
  return {...c,target,practice:true,pilotView,sortie:{
    id:'energy',name:'Daily checkride',fast,
    initial:{v,h:4850*.0524+(fast?4-altitude*.0007:16+Math.min(4,altitude*.0019)),groundSpeed:v-c.head},
    hud,pause,progress,highlight:tape=>{
      const i=tape.findIndex(f=>f.gate27)
      return i>0?{label:'Speed gate',index:i}:null
    }
  }}
}
// Cue the return to trim from accumulated lever travel. A slow slider
// takes longer to reach the commanded thrust than a direct touch.
export function powerTarget(c,f){
  if(f.recovered27 || f.gate27)return 48
  return c.sortie.fast?21:76
}
export function energyGate27(speed,error,corrected){
  // Score exactly what the instruments display, inclusive at both limits.
  const kt=n(speed*10)/10
  const metres=n(Math.abs(error))*Math.sign(error)
  return {speed:kt,error:metres,corrected,ok:corrected&&kt>=137&&kt<=143&&Math.abs(metres)<=12}
}
function progress(c,f,u,dt){
  if(!f.gate27 && !f.setPower27){
    const diff=Math.abs(n(u.throttle)-(c.sortie.fast?21:76))
    // One second of commanded power filters taps and slider crossings.
    f.holdPower27=diff<=5?(f.holdPower27||0)+dt:0
    if(f.holdPower27>=1-1e-7)f.setPower27=true
  }
  if(!f.recovered27){
    const sign=c.sortie.fast?-1:1
    const ratio=clamp(sign*(u.throttle-48)/(sign<0?27:28),-1,1.6)
    f.work27=(f.work27||0)+dt*ratio
    if(f.setPower27 && (f.work27>=3.55 || sign*(140-f.v)<0 || f.t>11))f.recovered27=true
  }
  if(!f.gate27 && f.z>=-3200){
    const speed=f.v, error=f.h-(300-f.z)*.0524
    f.gate27=energyGate27(speed,error,!!f.setPower27)
  }
  if(!f.ground && !f.contact && f.h<10)f.flare27=(f.flare27||0)+dt*Math.max(0,u.y||0)
}
function hud(c,f,set,alert,keys){
  if(f.done)return
  if(f.ground || f.contact){
    if(!alert)set('airPhase','STOP · ±100 M')
    return
  }
  const phase=f.gate27?(f.gate27.ok?(f.z>-2750?'TD ≤380 FPM':'✓ GATE · '+f.gate27.speed+' KT'):f.gate27.corrected?'GATE MISSED':'MISSED THRUST'):'GATE · '+n(-3200-f.z)+' M'
  set('airPhase',phase)
  if(alert)return
  const power=powerTarget(c,f)
  if(!f.gate27 && !f.setPower27 && power===48){
    const powerCue=c.sortie.fast?21:76
    set('airPrompt','SET '+powerCue+'% FIRST')
  }else if(!f.gate27 && power!==48) {
    const cue=power===21?'REDUCE':'ADD'
    const ready=Math.abs(n(f.lever??f.power)-power)<=5
    set('airPrompt',ready?'HOLD '+power+'%':(keys?(power===21?'S · ':'W · '):'')+cue+' TO '+power+'%')
  }else if(f.h<7.62){
    set('airPrompt',(f.flare27||0)<.78?'FLARE · PULL ↓':'RELEASE STICK')
  }else if(Math.abs((f.lever??f.power)-48)>3 && power===48){
    set('airPrompt','TRIM TO 48%')
  }else if(f.h<15){
    set('airPrompt','PULL AT 25 FT')
  }
}
function pause(c,f){
  return `<div class="pauseMeta">Daily checkride · ${c.a.id}</div><h3>${f.gate27?(f.gate27.ok?'Speed gate passed':'Speed gate missed'):'Stabilise at 140 kt'}</h3><p>First hold ${c.sortie.fast?21:76}% (±5) for at least 1 second, until the trim cue. At 3.2 km hold 137–143 kt within 12 m of the glide path. Flare at 25 ft for about one second. Touch down at ≤380 ft/min. Stop within 100 m of the line.</p>`
}
export function report27(c,f){
  const m=measure(f), gate=f.gate27
  const stop=n(Math.abs(m.stop-c.target))
  const safe=!!(!m.crash&&f.ground&&f.done&&f.v<.5&&f.contact)
  const smooth=!!f.contact&&n(m.sink)<=380, accurate=safe&&stop<=100
  const ok=!!(safe&&gate?.ok&&smooth&&accurate)
  const rows=[
    ['Speed gate',gate?.ok?300:0,300,gate?(!gate.corrected?'No thrust check · ':'')+(gate.speed.toFixed(1)+' kt · '+n(Math.abs(gate.error))+' m'+(gate.error>0?' high':gate.error<0?' low':'')):'Not reached'],
    ['Touchdown',smooth?300:0,300,m.sink!=null?n(m.sink)+' ft/min':'Not reached'],
    ['Stop line',accurate?300:0,300,safe?n(stop)+' m'+(stop?(m.stop>c.target?' long':' short'):''):'Not stopped'],
    ['Centreline',safe?n(100*clamp(1-Math.abs(m.offset)/15)):0,100,safe?Math.abs(m.offset).toFixed(1)+' m':'—'],
  ]
  const score=safe?rows.reduce((sum,r)=>sum+r[1],0):0
  const tip=m.crash==='Runway excursion'&&f.contact?
    (m.stop>c.a.len?'Ran past the runway end. Brake earlier and keep braking to a stop.':
    'Rolled off the '+(f.x<0?'left':'right')+' edge. Steer '+(f.x<0?'right':'left')+' gently after touchdown.'):
    m.crash?'Keep the runway centred and follow the glide lights.':
    !gate?.corrected?'Hold the throttle at '+(c.sortie.fast?21:76)+'% (±5) for at least 1 second, then trim on cue.':
    !gate?.ok?(gate && Math.abs(gate.speed-140)>3?'Use the first power cue sooner. Target 137–143 kt by 3.2 km.':'Keep two red and two white lights at the speed gate.'):
    !smooth?'At 25 ft pull down briefly to soften the landing. Target 380 ft/min or less.':
    !accurate?'Brake '+(m.stop>c.target?'earlier':'later')+' to stop within 100 m.':
    Math.abs(m.offset)>2?'Try a smaller final correction to improve centreline points.':'All three checks passed. Keep the wings level on your next approach.'
  return {score,rows,ok,tip}
}
export function dailyTest27(page,launch,get,save,replay,prepare){
  // V27.0.0 stored numeric partial scores too. Only show a star when
  // a pass is certain. The previous format required 900 points to pass.
  const best=c=>{
    const value=get(key(c))
    return typeof value==='number' ? (value>=900?value:0) : value?.passed||0
  }
  function tile(c){
    const mark=best(c)
    return `<button id="energy27"><span><strong>Daily checkride</strong><small>${c.a.id} · ${c.seed%2===0?'Fast':'Slow'} approach · Local</small></span><b>${mark?'★ '+mark:'Advanced'} ↗</b></button>`
  }
  function brief(c=checkride()){
    const hot=c.sortie.fast
    page(`<section class="op26-brief">
      <div class="op26-preview" style="background-image:linear-gradient(#07131828,#071927eb),url('cover-${c.a.id}-${c.time}.webp')">
        <div class="op26-top">Advanced · ${c.date}</div><h2>Daily checkride</h2>
        <p>Start at ${c.sortie.initial.v} kt. Pass three checks in the same landing.</p>
        <div class="op26-place">${c.a.city} · RWY ${c.a.rwy} · ${c.time} · ${Math.abs(c.cross)} kt crosswind</div>
      </div>
      <div class="op26-read"><div class="op26-head"><h3>${hot?'Fast entry':'Slow entry'}</h3><span>Three checks</span></div>
      <ol><li>Hold ${hot?'21%':'76%'} thrust (±5) for at least 1 s. Trim to 48% on cue. At 3.2 km hold 137–143 kt within 12 m of the glide path.</li>
      <li>Pull down at 25 ft for about a second. Land at ≤380 ft/min.</li>
      <li>Brake on cue. Stop within 100 m of the ${c.target} m line. Earn 100 points for centring.</li></ol>
      <div class="op26-go"><select id="energyView" aria-label="Starting view"><option>Chase</option><option>Cockpit</option></select>
      <button id="flyEnergy" class="primary">Fly checkride →</button></div>
      <div class="op26-foot"><small>${best(c)?'Local best '+best(c)+' / 1,000':'No local best yet'} · Resets at 00:00 UTC</small></div></div></section>`)
    mountBriefRadio(c,document.querySelector('.op26-read'))
    $('energyView').selectedIndex=c.pilotView?1:0
    $('flyEnergy').onclick=()=>launch(checkride(c.date,$('energyView').selectedIndex===1))
    prepare?.(c.a,c)
  }
  function result(c,f,tape){
    const {ok,score,rows,tip}=report27(c,f), prev=best(c)
    if(ok && score>prev)save(key(c),{passed:score})
    page(`<section class="op26-debrief outcome check27">
      <div class="op26-report"><div class="op26-head"><h3>Daily checkride</h3><span>${c.a.id}</span></div>
      <h2>${f.crash|| (ok?'Checkride passed':'Check missed')}</h2>
      <div class="op26-score"><strong>${score}</strong> / 1,000 <small>${prev?'Previous best '+prev:'Local only'}</small></div>
      <p>${tip}</p>${f.crash?'<small>Crash · zero points</small>':''}</div>
      <div class="op26-results">${rows.map(([name,p,max,detail])=>`<div><small>${name}</small><b>${f.crash?(p===max?'Met':'—'):(p+' / '+max)}</b><span>${detail}</span></div>`).join('')}</div>
      <div class="op26-actions"><button class="primary" id="again">Retry</button>${tape.length>10?'<button id="review">Replay</button>':''}<button id="other">Briefing</button></div></section>`)
    $('again').onclick=()=>launch(c)
    $('other').onclick=()=>brief(c)
    if($('review'))$('review').onclick=()=>replay(c,tape)
  }
  return {tile,brief,result}
}

