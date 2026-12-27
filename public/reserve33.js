// A fictional, degraded-pressure landing. Assist maintains the approach trim.
// Wheel load, spoiler travel and reverse spool still determine the stopping distance.
import ports from './ports.js'
const {max,min,round,abs}=Math
const line=1600
export const reserveMission={
  id:'reserve', name:'Hydraulic loss', airport:'FNC', type:'Manual rollout',
  level:'Expert', duration:61, emergency:true, art:'op33-reserve.webp',
  objective:'Reduced wheel brakes. Arm backup spoilers, use reverse and stop before 1,600 m. Stow reverse near 60 kt.',
  plan:[
    'Gear and flaps are locked down. Tap SPLR (B) to arm backup spoilers before touchdown.',
    'Stay at 48% power. Briefly pull down at 25 ft, then release. After touchdown tap REV (V) and hold BRAKE or Space.',
    'At 60 kt tap REV again to stow it. Keep braking. Below 45 kt a safety cutoff trips if reverse is still on.',
  ],
  opts:{aircraft:1,time:'Day',target:line,head:4,wet:true},
}
export function reserveFlight(cockpit=false) {
  const m=reserveMission
  return {a:ports.find(p=>p.id===m.airport),practice:true,pilotView:cockpit,
    cross:0,offset:0,gust:0,vis:'Haze',objective:0,seed:33891,side:1,...m.opts,
    sortie:{...m,manualRollout:true,groundForce,progress,hud,
      initial:{z:-1040,h:69.95,flaps:1,gear:1,armed:false,revOn:false,spoiler:0},
      highlight(tape){
        const index=tape.findIndex(s=>s.ground)
        return index<0?null:{index,label:'Wheel contact'}
      },
      pause(c,f,keys){
        const caption=c.check32?'Manual rollout':reserveCue(f,keys)[1]
        return '<h3>'+caption+'</h3><p>'+m.objective+'</p><small>'+m.plan.join(' ')+'</small>'
      }
    }}
}
export function selectSystem(f,control) {
  if (f.done) return
  if (control==='spoiler') {
    if (!f.contact) f.armed=!f.armed
    else if(f.ground && !f.armed) f.armed=true
  }
  if(control==='reverse' && f.ground && (f.v>45 || f.revOn)){
    f.revOn=!f.revOn
    if(f.revOn) f.engage33??=f.t-f.touch
    else f.stow33=f.v
  }
}
function groundForce(f,dt,relative,profile){
  if(f.revOn && f.v<=45){
    f.revOn=false
    f.cutout33=true
  }
  // At speed, dumping lift transfers weight to the wheels. The remaining
  // brake circuit can apply only part of the normal wet-runway force.
  f.spoiler=min(1,f.spoiler+(f.armed?dt/1.25:0))
  f.reverse+=((f.revOn?1:0)-f.reverse)*(1-Math.exp(-dt*(f.revOn?1.35:2.4)))
  const dynamic=relative*relative
  const load=1-min(.81,dynamic*.00019)*(1-f.spoiler)
  return .24+dynamic*(.000052+.000135*f.spoiler)+
    9.80665*profile.brakes*.135*.59*load*f.brakePressure+
    f.reverse*1.2*min(1,f.v/62)
}
function progress(c,f,u,dt){
  if (f.crash || f.failed) return
  if (f.h<9 && u.y>.1 && !f.contact) f.pull33=(f.pull33||0)+dt*u.y
  if(!f.ground) return
  f.armedAt33??=f.armed
  if(u.brake)f.brakedAt33??=f.t-f.touch
  else if(f.brakedAt33!=null && f.v>1)f.brakeGap33=(f.brakeGap33||0)+dt
  f.brakeCue=true
  if(f.z>c.target){ f.failed='Stop line crossed'; f.done=true }
  else if(f.done && f.v===0) f.cleared26=true
}
export function reserveCue(f,keys){
  if(!f.ground){
    if(!f.armed)return ['HYD PRESS LOW',keys?'ARM SPLR · B':'TAP SPLR']
    const flare=f.h*3.28084<=25||f.pull33
    return ['BACKUP ARMED',f.bounce||f.pull33>=.36?'RELEASE STICK':flare?'PULL DOWN ↓':'PULL AT 25 FT']
  }
  const state=f.cutout33?'REV CUTOUT':f.revOn?'REV '+round(f.reverse*100)+'%':f.stow33?'REV STOWED':'WEAK BRAKES'
  if (!f.armed)return [state,keys?'DEPLOY SPLR · B':'TAP SPLR']
  if (!f.revOn && f.v>63 && !f.stow33) return [state,keys?'REVERSE · V':'TAP REV']
  if (f.revOn && f.v<=61) return [state,keys?'STOW REV · V':'STOW · TAP REV']
  return [state,keys?'HOLD SPACE':'HOLD BRAKE']
}
function hud(c,f,set,alert,keys){
  const [state,cue]=reserveCue(f,keys)
  set('airCourse',f.ground?'SPLR '+round(f.spoiler*100)+'% · REV '+round(f.reverse*100)+'%':'FNC · '+c.a.rwy+' · HYD LOW')
  set('airWind',f.ground?max(0,round(c.target-f.z))+' M LEFT':'BRAKE PRESS 59%')
  set('airPhase',state)
  set('airPrompt',alert || (c.check32?(f.ground?round(f.brakePressure*100)+'% BRK · '+round(f.v)+' KT':'GEAR / FLAPS DN'):cue))
}
export function reserveReport(c,f){
  const ok=!!(f.done&&f.cleared26&&!f.crash&&!f.failed),rows=[]
  const response=f.engage33
  function add(label,maxPts,loss,detail,tip){
    rows.push({label,detail,max:maxPts,score:round(maxPts*max(0,1-loss)),tip})
  }
  const overshoot=f.z>c.target
  const rolloutTip=f.brakedAt33==null || f.brakeGap33>.12 ?
    'Hold the wheel brakes continuously, even as you stow reverse.' :
    f.brakedAt33>.6 ? 'Braking started '+f.brakedAt33.toFixed(1)+' s after touchdown. Brake as the wheels settle.' :
    'Touchdown at '+round(f.contact?.td??0)+' m. Shorten the flare slightly to leave more runway for braking.'
  let tip=!f.contact?'Stay near 128 kt and pull briefly at 25 ft.':
    !f.armedAt33?'Arm SPLR before contact. Weight on the wheels helps the remaining brakes.':
    response==null?'Select REV after the wheels settle and hold the brake at the same time.':
    response>1.5?'Reverse came in '+response.toFixed(1)+' s late. Engage as soon as REV unlocks.':
    f.contact.td>530?'Your touchdown used '+round(f.contact.td)+' m. Shorten the flare to leave more runway.':
    rolloutTip
  if(overshoot && !ok)tip='Passed the line at '+round(f.v)+' kt. '+tip
  if(ok){
    add('Spoilers',200,f.armedAt33?0:1,f.armedAt33?'Armed':'Late','Arm SPLR before touchdown.')
    add('Reverse',300,min(1,max(0,(response??6)-.55)/3),response!=null?response.toFixed(2)+' s':'Unused','Engage reverse as the wheels settle.')
    add('Stow',250,f.cutout33||f.stow33==null?1:abs(round(f.stow33)-60)/16,f.cutout33?'Auto cut':f.stow33?round(f.stow33)+' kt':'Unused','Tap REV again around 60 kt to stow it.')
    add('Stop',250,max(0,f.z-1340)/260,round(c.target-f.z)+' m spare',rolloutTip)
    tip=rows.reduce((a,b)=>a.max-a.score>b.max-b.score?a:b).tip
  }
  const score=rows.reduce((s,row)=>s+row.score,0)
  return {ok,score,rows,tip:score===1000?'Full marks. You used both backups and stowed reverse on time.':tip}
}
