// Local scenarios share the normal 60 Hz flight model, cameras and input.
// Keep the scenario on the configuration. Mutable telemetry belongs to the jet
// so that a retry starts clean and an earlier replay frame remains unchanged.
import {mountBriefRadio} from './radio34.js'
import {
  goArounds, goAroundDispatch, goAroundProgress, goAroundCue, gearCue34,
  goAroundHud, goAroundScore, goAroundTip, goAroundFacts,
} from './goaround34.js'
import ports from './ports.js'
import {airframe} from './fleet.js'
import {
  emergencies as basicIncidents, emergencyCue, emergencyProgress, emergencyScore, emergencyStatus, emergencyTip,
} from './emergency32.js'

import {flapsCue,flapsFlight,flapsMission,flapsReport} from './flaps33.js'
import {reserveCue,reserveFlight,reserveMission,reserveReport} from './reserve33.js'
export const incidents=[...basicIncidents,flapsMission,reserveMission]
const emergencies=incidents
const ft=3.28084
const points=(weight,error,range)=>Math.round(weight*Math.max(0,1-Math.abs(error)/range))
const minutes=(s)=>Math.ceil(s)+' s'
const badge={Easy:'#81f4d7',Medium:'#ffd581',Hard:'#ffab86',Expert:'#ff9993'}
const zone={x:46,z:-1490,r:46,level:-Math.max(2,ports.find(p=>p.id==='SXM').elev*.3048)}
const profiles=[
  {
    id:'wave',name:'Runway closed',airport:'SIN',type:'Go-around',level:'Easy',duration:49,
    objective:'Cross the cyan ring, then climb back to 500 ft without touching down.',
    plan:['Lower the gear or press G. Bank right briefly and centre the stick on RELEASE.','Hold 48% through the ring. On GO AROUND slide to full power or hold W.','Let the jet climb above the runway. Follow any bank cues to stay centred.'],
    opts:{aircraft:1,time:'Night',offset:-28,gates:[{z:-1050,x:0,h:70.7,radius:22}]},
    initial:{z:-2300,h:136.2,gear:0},
  },
  {
    id:'drop',name:'Lifeline',airport:'SXM',type:'Air drop',level:'Medium',duration:41,
    objective:'Drop one life raft within 46 m of the rescue boat.',
    plan:['Bank right, then centre the stick on RELEASE or HOLD.','Make small corrections if the arrows return. Level the wings before release.','On DROP NOW, tap DROP or press Space once. Keep flying until splashdown.'],
    opts:{aircraft:2,time:'Day',cross:4,gust:.3,offset:-40},
    initial:{z:-3900,h:228},gearUp:true,drop:true,scene:rescueBoat,chase:raftCamera,
    highlight:tape=>marker(tape,s=>s.package26,'Release'),
  },
  {
    id:'turn',name:'Monsoon turn',airport:'COK',type:'Departure',level:'Medium',duration:43,
    objective:'At 500 ft, hold the departure heading and level the wings.',
    plan:['Set full power with W or the lever. At 148 kt pull down to lift off, then let go.','At 150 ft bank fully right. Centre the stick on LEVEL and let the turn finish.','Aim for +20° from runway heading. Finish within 10° of target with less than 12° bank.'],
    opts:{aircraft:2,time:'Dusk',wet:true,vis:'Rain',takeoff:true,cross:7,gust:1.4,seed:42},
  },
  {
    id:'scan',name:'Valley survey',airport:'INN',type:'Mapping',level:'Hard',duration:54,
    objective:'Scan three valley sites with the wings level and fly through each ring.',
    gearUp:true,
    plan:['Begin at 45% power. Bank right for about two seconds, then release.','Within 450 m of each ring, hold under 7° of bank for three seconds inside its corridor.','After each scan, wait for the ring to pass. Bank left for two seconds toward the next one.'],
    opts:{aircraft:1,time:'Dusk',gates:[
      {z:-3400,x:38,h:193,radius:29},
      {z:-2150,x:0,h:127,radius:29},
      {z:-900,x:-39,h:61,radius:29},
    ]},
  },
  {
    id:'glide',name:'Silent final',airport:'MLE',type:'Power loss',level:'Expert',duration:52,
    objective:'Glide over the lagoon and stop safely with both engines out.',
    plan:['Lower the gear or press G. Keep the stick centred. Thrust and reverse are unavailable.','At 50 ft pull down for about 1½ seconds, then release to avoid a stall.','Hold BRAKE or Space after touchdown. A bounce can put you back in the air.'],
    opts:{aircraft:0,time:'Day',target:1320},
    initial:{z:-1400,h:175,v:145,power:0,groundSpeed:145,gear:0},powerOut:true,trim:-2.1,
  },
  ...goArounds
]
const operations=[...profiles,...emergencies]

function marker(tape,match,label){
  const index=tape.findIndex(match)
  return index>=0?{index,label}:null
}

// Remove the gear drag term at this aircraft's reference speed. The
// assisted power lever delivers 1,980 N per point on the Arc 320.
function initialFor(m){
  if(!m.gearUp)return m.initial
  const profile=airframe(m.opts)
  const boost=profile.thrust/225000
  const wheelDrag=.5*1.225*(profile.ref*.514444)**2*profile.area*.019
  return {...m.initial,gear:0,power:48-wheelDrag/(1980*boost)}
}

import {hudsonFlight,hudsonReport} from './hudson42.js'
export function sortieFlight(id,pilotView=false,seed){
  if(id==='hudson')return hudsonFlight(pilotView)
  if(id==='flaps')return flapsFlight(pilotView)
  if(id==='reserve')return reserveFlight(pilotView)
  const def=operations.find(m=>m.id===id)
  if(!def) throw new Error('Unknown flight operation')
  const a=ports.find(p=>p.id===def.airport)
  return {
    a,practice:true,seed:26593,offset:0,cross:0,head:0,gust:0,wet:false,
    objective:0,target:1500,side:1,vis:'Clear',pilotView,...def.opts,
    ...(def.goAround?goAroundDispatch(id,seed):{}),
    sortie:{...def,initial:initialFor(def),hud,pause,progress,
      highlight:def.highlight || (def.opts.gates?tape=>{
        // A failed departure can follow a successful last gate.
        const last=tape.at(-1)
        return last?.passed===def.opts.gates.length && last.failed
          ? {label:'Limit',index:tape.length-1} : null
      }:null)
    },
  }
}

const finish=(f,reason='')=>{
  if(reason) f.failed=reason
  else f.cleared26=true
  f.done=true
}

// The canopy decelerates relative to the moving air. This same closed-form
// motion drives the in-flight prediction, falling raft, final fix and replay.
function releaseState(f){
  const tau=1.42,vt=10.6
  const wind=(f.wind||0)*.514444, head=-(f.headwind||0)*.514444
  const x=f.x,z=f.z-7,h=f.h+1.5-zone.level
  let t=Math.max(.01,h/vt)
  for(let i=0;i<7;i++)t=Math.max(.01,(h+(f.vs+vt)*tau*(1-Math.exp(-t/tau)))/vt)
  return {x,z,h,wind,head,vt,tau,vx:f.vx||0,vz:f.vz??72,vs:f.vs,t,when:f.t}
}
function drift(p,age){
  const s=Math.min(age,p.t),blend=p.tau*(1-Math.exp(-s/p.tau))
  return {
    x:p.x + p.wind*s + (p.vx-p.wind)*blend,
    z:p.z + p.head*s + (p.vz-p.head)*blend,
    h:zone.level+(s>=p.t?0:Math.max(0,p.h-p.vt*s+(p.vs+p.vt)*blend))
  }
}
// Recompute the rescue envelope from the recorded release state.
export function validDrop34(p,seconds){
  if(!p||p.tau!==1.42||p.vt!==10.6||!(p.when>0&&p.h>0&&p.t>0&&p.t<80))return false
  const expected=(p.h+(p.vs+p.vt)*p.tau*(1-Math.exp(-p.t/p.tau)))/p.vt
  return Math.abs(p.when+p.t-seconds)<.05 && Math.abs(expected-p.t)<.05 &&
    Math.abs(p.wind)<22 && Math.abs(p.head)<22 && Math.abs(p.vs)<85 &&
    Math.hypot(p.vx,p.vz)<220 && aim({package26:p}).miss<=zone.r
}
function aim(f){
  const start=f.package26 || releaseState(f)
  const hit=drift(start,start.t)
  const delta=zone.z-hit.z,dx=zone.x-hit.x
  return {delta,dx,seconds:delta/Math.max(15,f.vz??72),miss:Math.hypot(delta,dx)}
}
// Estimate the remaining displacement while the wings return to level.
// A raft prediction already accounts for its own velocity after release,
// so it needs less lead than a gate crossing. This only guides the pilot.
function rollOutError(f,dx,lead){
  return dx-(f.vx||0)*lead-f.roll*.27
}
function updateBearing(f,dx,lead){
  const prev=f.bearing26
  // Latch the instruction long enough for the pilot to respond. Use
  // separate 8 m release and 14 m reacquisition bands to reject gusts.
  if(prev && f.t-f.bearingAt26<.42)return
  const error=rollOutError(f,dx,lead)
  let next
  if(prev==='right'||prev==='left'){
    const remaining=prev==='right'?error:-error
    next=remaining>8?prev:'release'
  }else if(Math.abs(error)>14)next=error>0?'right':'left'
  else next=prev==='release'&&Math.abs(f.roll)>8?'release':'hold'
  if(next!==prev){
    f.bearing26=next
    f.bearingAt26=f.t
  }
}
function bearingCue(f,dx,drop=false){
  const mode=f.bearing26??(dx>0?'right':'left')
  if(mode==='release')return 'RELEASE STICK'
  if(mode==='hold')return drop?'HOLD STEADY':'HOLD 48%'
  if(!drop)return mode==='right'?'BANK RIGHT →':'← BANK LEFT'
  return (mode==='right'?'RIGHT → ':'← LEFT ')+Math.round(Math.abs(rollOutError(f,dx,.9)))+' M'
}
function progress(c,f,u,dt){
  const id=c.sortie.id
  if(f.crash || f.failed || f.cleared26) return
  if(f.stall)f.hadStall26=true
  if(c.sortie.goAround)return goAroundProgress(c,f,u,dt)
  if(c.sortie.emergency){
    const reason=emergencyProgress(c,f,u,dt,updateBearing)
    if(reason!=null) finish(f,reason)
    return
  }
  if(id==='glide'){
    if(f.h<17 && !f.contact) f.pull26=(f.pull26||0)+Math.max(0,u.y||0)*dt
    if(f.done&&f.contact&&f.ground&&f.v===0)finish(f)
    return
  }
  if(id==='turn'){
    if(!f.done)return
    if(f.h<152.4 || f.hadStall26)return finish(f,'Unstable departure')
    if(Math.abs(f.heading-20)>10)return finish(f,'Outside departure track')
    if(Math.abs(f.roll)>=12)return finish(f,'Wings still banked')
    finish(f)
    return
  }
  if(f.ground || f.contact)return finish(f,'Touchdown not permitted')
  if(id==='drop'){
    if(u.brake&&!f.package26){
      // Keep the immutable release state in each replay frame. Positions
      // are evaluated at simulation time, including when seeking backwards.
      f.package26=releaseState(f)
      f.bank26=Math.abs(f.roll)
    }
    if(!f.package26){
      if(f.z>zone.z+zone.r)return finish(f,'Drop zone passed')
      const projection=aim(f)
      updateBearing(f,projection.dx,.9)
      f.brakeCue=projection.seconds<.35 && projection.seconds>-.45
      return
    }
    f.brakeCue=false
    if(f.t-f.package26.when>=f.package26.t){
      f.miss26=aim(f).miss
      return finish(f,f.miss26>zone.r?'Outside rescue zone':'')
    }
    return
  }
  const i=f.passed||0,g=c.gates[i]
  if(id==='wave')updateBearing(f,-f.x,2.7)
  if(g){
    const dx=f.x-g.x,dy=f.h-g.h
    f.err=-dx
    if(id==='scan'&&g.z-f.z<450&&Math.abs(f.roll)<7&&Math.abs(dx)<g.radius)
      f.scan26=(f.scan26||0)+dt
    if(f.z<g.z)return
    const distance=Math.hypot(dx,dy),scanned=id!=='scan'||(f.scan26||0)>=3
    const missed=distance>g.radius
    f.ringPasses=[...(f.ringPasses||[]),{dx,dy,distance,t:f.t,missed,scan:f.scan26||0,bank:Math.abs(f.roll)}]
    if(missed)return finish(f,'Missed ring '+(i+1))
    if(!scanned)return finish(f,'Scan '+(i+1)+' incomplete')
    f.ringOffsets=[...(f.ringOffsets||[]),distance]
    f.passed=i+1
    f.scan26=0
    if(id==='scan'&&f.passed===c.gates.length) return finish(f)
  }
  if(id==='wave' && f.passed){
    if(!f.configured34){
      if(f.gear<1-1e-8)return finish(f,'Gear not locked at ring')
      f.configured34=true
    }
    if(f.power>89&&f.respond26==null)f.respond26=f.t-f.ringPasses[0].t
    f.low26=Math.min(f.low26??f.h,f.h)
    if(f.z>2650)return finish(f,'Climb too late')
    if(f.h>=152.4 && f.vs>0 && f.z>=0){
      return finish(f,Math.abs(f.x)>35?'Off runway heading':
        f.hadStall26?'Unstable climb':f.respond26==null?'Go-around power required':'')
    }
  }
}

const n=Math.round
const abs=Math.abs
function correction(dx,margin=9){return abs(dx)<=margin?'HOLD STEADY':dx>0?'BANK RIGHT →':'← BANK LEFT'}
function stripe(f,dx){
  const eta=Math.max(-38,Math.min(38,(f.vx||0)*2.7+f.roll*.31))
  if(abs(dx-eta)<10 || abs(dx)<9)return abs(f.roll)>3?'RELEASE STICK':'HOLD STEADY'
  return correction(dx-eta)
}
export function sortieCue(c,f,keyTips=true){
  if(c.hudson)return c.sortie.cue(f,keyTips)
  if(c.sortie.id==="flaps")return flapsCue(c,f,keyTips)
  if(c.sortie.id==="reserve")return reserveCue(f,keyTips)
  if(c.sortie.goAround)return goAroundCue(c,f,keyTips)
  if(c.sortie.emergency)return emergencyCue(c,f,keyTips)
  const id=c.sortie.id
  if(id==='glide'){
    if(f.ground)return ['WHEEL BRAKES',keyTips?'HOLD BRAKE · SPACE':'HOLD BRAKE']
    const gear=gearCue34(f,keyTips)
    if(gear)return ['NO POWER · GLIDE',gear]
    if(f.bounce)return ['BOUNCE','RELEASE STICK']
    if(f.h<15.24)return ['SINK · FLARE NOW',(f.pull26||0)>1.46?'RELEASE STICK':'PULL DOWN ↓']
    return ['NO POWER · GLIDE',f.h<26?'PULL AT 50 FT':'CENTRE STICK']
  }
  if(id==='turn'){
    const h=n(f.heading)
    const vr=airframe(c).vr
    if(f.rolling)return ['ROTATE AT '+vr+' KT',(f.lever??0)<95?(keyTips?'FULL POWER · W':'SLIDE THRUST UP'):f.v>=vr?'PULL DOWN ↓':'HOLD STRAIGHT']
    // Leave time to climb clear of the low-altitude bank limit as roll builds.
    return ['TURN '+(h>=0?'+':'')+h+'° / +20°',f.h*ft<150?'RELEASE STICK':h>28?'← CORRECT':h>=15||f.roll>10&&h>13?'LEVEL · RELEASE':'FULL RIGHT →']
  }
  if(id==='drop'){
    const h=aim(f)
    if(f.package26){
      const t=Math.max(0,f.package26.t+f.package26.when-f.t)
      return ['RAFT · '+t.toFixed(1)+' S','HOLD STEADY']
    }
    if(h.seconds<-.48)return ['LATE · '+n(-h.delta)+' M','DROP NOW']
    if(h.seconds<=.36)return [keyTips?'DROP · SPACE':'TAP DROP','DROP NOW']
    return ['DROP IN '+h.seconds.toFixed(1)+' S',h.seconds<2?'READY · DROP':
      bearingCue(f,h.dx,true)]
  }
  const i=f.passed||0,g=c.gates[i]
  if(id==='wave'){
    const bank=bearingCue(f,-f.x)
    if(g&&f.gear<1e-8)return ['FINAL · 48%',gearCue34(f,keyTips)]
    if(g)return ['RING · '+n(g.z-f.z)+' M',f.z>-1350&&bank==='HOLD 48%'?'READY · GO AROUND':bank]
    return ['GO AROUND · 500 FT',(f.lever??f.power)<95||f.power<89?(keyTips?'FULL POWER · W':'FULL POWER'):
      bank==='HOLD 48%'?'HOLD FULL POWER':bank]
  }
  if(g){
    const close=g.z-f.z<450
    const phase=close?'SCAN '+Math.floor(Math.min(1,(f.scan26||0)/3)*100)+'%':'SITE '+(i+1)+' · '+n(g.z-f.z)+' M'
    const x=g.x-f.x
    if(close&&abs(x)<=g.radius)return [phase,abs(f.roll)>6?'RELEASE STICK':'WINGS LEVEL']
    return [phase,stripe(f,x)]
  }
  return ['SURVEY','COMPLETE']
}
function hud(c,f,set,alert,keyTips=!globalThis.matchMedia?.('(pointer: coarse)').matches){
  const [phase,action]=sortieCue(c,f,keyTips)
  const id=c.sortie.id
  set('airPhase',phase)
  const heading = String((Math.round(c.a.hdg + f.heading) + 360) % 360).padStart(3,'0')
  const bank = Math.round(Math.abs(f.roll))
  set('airCourse',c.a.id+' · '+heading+'° · '+(bank ? (f.roll < 0 ? 'L ' : 'R ')+bank+'°' : 'LEVEL'))
  // A deliberate turn rolls out on the new heading. Short taps have
  // runway assist, which can briefly bank opposite the released stick.
  if (!alert && !f.stickX && bank >= 3 && !f.ground && !f.rolling && id==='wave')
    set('airWind', 'AUTO LEVEL')
  if(id==='turn') set('airWind','LEVEL AT 500 FT')
  if(id==='drop') set('airWind','WIND → 4 KT')
  if(c.sortie.goAround)goAroundHud(c,f,set)
  if(c.sortie.emergency)set('airWind',emergencyStatus(c,f))
  if(!alert || (id==='gear'||id==='wave'||id==='glide'||c.sortie.goAround) && alert==='GEAR NOT DOWN' ||
      id==='glide' && alert==='SINK RATE' && f.h<26)set('airPrompt',action)
}
function instructions(m,keys=!globalThis.matchMedia?.('(pointer:coarse)').matches){
  if(keys)return m.plan
  return m.plan.map(line=>line
    .replace('Bank right briefly and centre the stick on RELEASE.', 'Drag right for about 2 seconds. Let go on RELEASE. AUTO LEVEL settles the wings.')
    .replace(' or hold W.', '.')
    .replace(' or press Space once.', ' once.')
    .replace(' or press G.', '.')
    .replace(' or press 5','')
    .replace(' (B)','').replace(' (V)','')
    .replace('with W or the lever', 'with the thrust slider')
    .replace('BRAKE or Space', 'BRAKE'))
}
function pause(c,f,keys=!globalThis.matchMedia?.('(pointer:coarse)').matches){
  const m=c.sortie
  return `<div class="pauseMeta">${m.name} · ${airframe(c).name}</div><h3>${sortieCue(c,f,keys)[1]}</h3><p>${m.objective}</p><small>${instructions(m,keys).join(' ')}</small>`
}

function failureTip(c,f){
  if(f.crash==='Stall'||f.hadStall26)return 'Release the pull earlier. Keep airspeed above the stall warning.'
  if(c.sortie.goAround)return goAroundTip(c,f)
  if((f.crash==='Gear up'&&c.sortie.id==='glide')||f.failed==='Gear not locked at ring')
    return 'Lower the gear at the start of final approach. Wait five seconds for the wheels to lock.'
  if(c.sortie.emergency)return emergencyTip(c,f)
  if(c.sortie.drop){
    if(!f.package26)return 'Tap DROP when the timer reaches zero.'
    const {dx,delta}=aim(f)
    if(abs(dx)>abs(delta))return 'The raft drifted '+n(abs(dx))+' m '+(dx>0?'left':'right')+'. Bank '+(dx>0?'right':'left')+' earlier.'
    return 'Release '+(delta>0?'later':'earlier')+'. The raft landed '+n(abs(delta))+' m '+(delta>0?'short of':'beyond')+' the boat.'
  }
  if(c.sortie.id==='turn')return f.rolling?'At '+airframe(c).vr+' kt pull back and keep the wings level.':
    (f.heading<10?'Hold full right bank longer.':'Release the turn earlier.')+' Aim for +20° when you pass 500 ft.'
  if(c.sortie.id==='glide')return f.crash==='Runway excursion'?'Hold BRAKE as soon as the wheels settle. There is no reverse thrust.':
    'At 50 ft pull down for about 1½ seconds. Release before stall risk appears.'
  const ring=f.ringPasses?.at(-1)
  if(ring?.missed)return abs(ring.dx)>abs(ring.dy)?'Correct '+(ring.dx>0?'left':'right')+' earlier. You missed centre by '+n(abs(ring.dx))+' m sideways.':'The jet was '+n(abs(ring.dy))+' m '+(ring.dy>0?'high':'low')+'. Hold the starting power and keep pitch neutral.'
  if(c.sortie.id==='scan')return 'Finish the bank before the last 450 m. Hold the wings level inside the scan corridor.'
  return 'Bank right to line up, then centre the stick on RELEASE. Set full power as soon as you cross the ring.'
}

// Failed checks have zero points. Keep the actual readings alongside the limits.
export function failureFacts(c,f){
  const {id}=c.sortie, rows=c.sortie.goAround?goAroundFacts(c,f):[]
  if(id==='brakes' && f.firstLock33!=null){
    rows.push('First lock at '+Math.round(f.firstLock33)+' kt',
      'Locked '+f.skid32.toFixed(1)+' s · Limit 3.0 s')
  }
  if(id==='flaps' && f.gateSpeed33!=null){
    rows.push('Gate '+f.gateSpeed33.toFixed(1)+' kt · Target 146–154',
      'Path '+(f.gateError33>0?'+':'')+f.gateError33.toFixed(1)+' ft · Limit ±30 ft')
  }
  if(id==='reserve' && f.contact){
    rows.push('Touchdown at '+Math.round(f.contact.td)+' m',
      (f.armedAt33?'Spoilers armed':'Spoilers late or off')+' · '+
      (f.engage33==null?'No reverse':'Reverse at '+f.engage33.toFixed(1)+' s'))
  }
  if(id==='gear'){
    rows.push('Gear '+Math.round(f.gear*100)+'% · Lock by 200 ft',
      'Offset '+Math.abs(f.contact?.offset??f.x).toFixed(1)+' m · Limit 16 m')
  }
  if(id==='engine'){
    if(f.failed==='Early abort') rows.push('Aborted at '+Math.round(f.v)+' kt · No abort call')
    else if(f.rejectAt32){
      const reaction=f.rejectDelay32==null?'Idle and brake not coordinated':'Response '+f.rejectDelay32.toFixed(2)+' s'
      rows.push('Abort call at '+Math.round(f.rejectSpeed32)+' kt · '+reaction)
    }else if(f.engineAt32){
      // Failures are detected on the first frame across the limit. One
      // decimal place can make that excess look like a compliant flight.
      const rounded=f.drift32.toFixed(2)
      const drift=f.drift32>24 && rounded==='24.00'?'over 24':rounded
      rows.push('Peak drift '+drift+' m · Limit 24 m',
        'Bank '+Math.abs(f.roll).toFixed(1)+'° · Below 12° at 500 ft')
    }
  }
  if((f.ground || (f.rolling && f.rejectAt32)) && f.z>=c.target)rows.push('Crossed '+c.target+' m at '+Math.round(f.v)+' kt')
  return rows.length?'<div class="flightFacts33"><span>'+rows.join('</span><span>')+'</span></div>':''
}

export function sortieReport(c,f){
  if(c.hudson)return hudsonReport(f)
  if (c.sortie.id==='flaps')return flapsReport(c,f)
  if (c.sortie.id==='reserve')return reserveReport(c,f)
  const ok=!!(f.done&&f.cleared26&&!f.crash&&!f.failed)
  const rows=[]
  function add(label,max,error,range,detail,tip){
    rows.push({label,max,score:points(max,error,range),detail,tip})
  }
  const id=c.sortie.id
  if(ok){
    if(c.sortie.goAround)goAroundScore(c,f,add)
    else if(c.sortie.emergency)emergencyScore(c,f,add)
    else if(id==='wave'){
      const g=f.ringPasses[0]
      const side=(x,y=0)=>Math.max(abs(x),abs(y))<.05?'centred':
        abs(y)>abs(x)?(y>0?'high':'low'):(x>0?'right':'left')
      add('Entry',350,g.distance,34,g.distance.toFixed(1)+' m · '+side(g.dx,g.dy),'Hold 48% and centre the jet in the ring.')
      add('Power',400,Math.max(0,f.respond26-2.6),9,f.respond26.toFixed(1)+' s to 89%','Start increasing thrust as the jet crosses the ring.')
      add('Track',250,f.x,60,abs(f.x).toFixed(1)+' m · '+side(f.x),'Level the wings early to stay over the runway.')
    }else if(id==='turn'){
      add('Heading',500,f.heading-20,16,f.heading.toFixed(1)+'° / +20°',f.heading>20?'Centre the stick as soon as LEVEL appears.':'Hold right until LEVEL, then let go.')
      add('Bank',300,f.roll,18,abs(f.roll).toFixed(1)+'° at 500 ft','Release and let the wings settle before 500 ft.')
      add('Liftoff',200,Math.max(0,f.liftoff-1050),650,n(f.liftoff)+' m from start','Rotate promptly at '+airframe(c).vr+' kt to use less runway.')
    }else if(id==='drop'){
      const {dx,delta}=aim(f)
      add('Release',400,delta,65,n(abs(delta))+' m '+(delta>0?'short':'long'),'Release a little '+(delta>0?'later.':'earlier.'))
      add('Drift',400,dx,65,n(abs(dx))+' m '+(dx>0?'left':'right'),'Aim a little farther '+(dx>0?'right.':'left.'))
      add('Stability',200,f.bank26,28,f.bank26.toFixed(1)+'° bank','Level the wings earlier for a clean release.')
    }else if(id==='scan'){
      f.ringPasses.forEach((g,i)=>add('Site '+(i+1),i===2?340:330,g.distance+g.bank,50,g.distance.toFixed(1)+' m · '+g.scan.toFixed(1)+' s','Aim nearer the middle of ring '+(i+1)+'.'))
    }else{
      const t=f.contact
      add('Sink',450,Math.max(0,t.sink-350),1050,n(t.sink)+' ft/min','Begin the pull near 50 ft to soften touchdown.')
      add('Landing',300,t.td-450,650,n(t.td)+' m / 450 m','Keep the glide steady until the flare.')
      add('Braking',250,Math.max(0,f.z-1260),1200,n(f.z)+' m stop','Hold full brake as soon as the wheels settle.')
    }
  }
  const score=rows.reduce((sum,r)=>sum+r.score,0)
  const worst=[...rows].sort((a,b)=>b.max-b.score-(a.max-a.score))[0]
  const tip=!ok?failureTip(c,f):score===1000?'Perfect score. Try the next operation.':worst.tip
  return {ok,rows,score,tip}
}

// Smoothly hand over the external chase camera once the raft separates.
// No real-time easing state, so replay, pause and seeking give the same view.
function raftCamera(camera,f,aspect,orbit=0,lift=0){
  if(!f.package26)return
  const p=f.package26,t=Math.max(0,f.t-p.when)
  const q=drift(p,t),a=orbit-.72
  const k=Math.min(1,t/.82),mix=k*k*(3-2*k)
  const d=Math.max(33,26/Math.max(.4,aspect))
  const pull=Math.min(1,t/3)
  const near=1-Math.min(1,(q.h-zone.level)/85)
  const midX=q.x+(zone.x-q.x)*near*.35
  const midZ=q.z+(zone.z-q.z)*near*.35
  const back=d+near*Math.min(45,Math.hypot(zone.x-q.x,zone.z-q.z))*.67
  const v=camera.position
  const distance=Math.hypot(v.x-f.x,v.z+f.z)
  v.x+=(midX+back*Math.sin(a*pull)-v.x)*mix
  v.y+=(q.h+15+back*(.23+lift+.23*near)-v.y)*mix
  v.z+=(-midZ+back*Math.cos(a*pull)-v.z)*mix
  const height=f.h+4.33+distance*(aspect<1?.123:.096)
  camera.lookAt(f.x+(midX-f.x)*mix,height+(q.h+6-height)*mix,-f.z+(f.z-midZ)*mix)
}

function rescueBoat(T,scene){
  const boat=new T.Group(), parcel=new T.Group(), canopy=new T.Group()
  scene.add(boat,parcel)
  parcel.add(canopy)
  const mint=new T.MeshBasicMaterial({color:0x63ffde,fog:false})
  const orange=new T.MeshLambertMaterial({color:0xff6822,side:T.DoubleSide})
  const white=new T.MeshLambertMaterial({color:0xfff8e6,side:T.DoubleSide})
  const steel=new T.MeshLambertMaterial({color:0x2c4352})
  function mesh(group,geom,mat,x=0,y=0,z=0){
    const obj=new T.Mesh(geom,mat)
    obj.position.set(x,y,z)
    group.add(obj)
    return obj
  }
  function box(group,mat,w,h,l,x,y,z){
    return mesh(group,new T.BoxGeometry(w,h,l),mat,x,y,z)
  }
  mesh(scene,new T.TorusGeometry(zone.r,1.6,5,64),mint,zone.x,zone.level+1.5,-zone.z).rotation.x=Math.PI/2
  // Two opposed strokes mark the fixed sea coordinate even in a steep view.
  for (const side of [-1,1]) {
    box(scene,mint,2.5,28,2.5,zone.x+side*zone.r,zone.level+14,-zone.z)
    box(scene,mint,9,2,2.5,zone.x+side*(zone.r-3),zone.level+27,-zone.z)
  }
  boat.position.set(zone.x,zone.level+.8,-zone.z)
  boat.rotation.y=.8
  mesh(boat,new T.CylinderGeometry(4,3,2.8,8),steel).scale.z=2.6
  mesh(boat,new T.CylinderGeometry(4.12,3.8,.72,8),orange,0,.94).scale.z=2.6
  box(boat,white,5,2.8,8,0,2.5,1)
  box(boat,steel,5.2,.92,8.3,0,3.5,1)
  box(boat,white,5.6,.42,9,0,4.15,1)
  box(boat,orange,.33,6,.33,0,6,1.8)
  box(boat,white,3,.38,.48,0,8,1.8)
  mesh(boat,new T.SphereGeometry(.54,8,5),mint,0,9.4,1.8)
  box(parcel,orange,2.4,1.2,2.3,0,0,0)
  box(parcel,white,2.41,.28,2.31,0,0,0)
  box(parcel,white,.36,1.22,2.33,0,0,0)
  // Striped canopy and four angled suspension lines move as one on replay.
  const pi=Math.PI
  for(let i=0;i<8;i++){
    const wedge=mesh(canopy,new T.SphereGeometry(6.5,4,6,i*pi/4,pi/4,0,pi/2),i%2?white:orange,0,9,0)
    wedge.scale.y=.68
  }
  for(let i=0;i<4;i++){
    const cable=mesh(canopy,new T.CylinderGeometry(.045,.045,10.7,3),white,0,4.7,0)
    const angle=(i+.5)*pi/2
    const dir=new T.Vector3(Math.cos(angle),0,Math.sin(angle))
    cable.position.addScaledVector(dir,3.3)
    cable.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.multiplyScalar(.6).setY(.8))
  }
  return f=>{
    boat.rotation.z=.045*Math.sin(f.t*1.6)
    boat.position.y=zone.level+.9+.26*Math.cos(f.t*1.42)
    parcel.visible=!!f.package26
    if(!parcel.visible)return
    const p=f.package26,age=Math.max(0,f.t-p.when)
    const pos=drift(p,age)
    parcel.position.set(pos.x,pos.h+.72,-pos.z)
    parcel.rotation.z=.12*Math.sin(age*2)
    canopy.scale.setScalar(Math.min(1,age/.86))
    canopy.visible=age<p.t
  }
}

const glyphs={
  reject:'M3 7L15 23H23L38 5M28 5H38V15M1 29H41M16 26V29M23 26V29',
  tower:'M12 30H30M16 30V18H26V30M14 18L9 10H33L28 18M21 2V10M17 6Q13 5 14 2M25 6Q29 5 28 2',
  reserve:'M4 27H38M9 24L33 12L31 5L6 18ZM16 27V20M31 28V14',
  flaps:'M3 16L25 9V17L3 21ZM28 17L38 24L36 28L25 20ZM30 6V12L37 10',
  wave:'M3 7L14 16Q23 24 29 15L37 4M27 6L37 4L39 14M3 25H39',
  drop:'M3 13a18 12 0 0 1 36 0H3ZM4 13L17 24M38 13L25 24M16 13L19 24M26 13L23 24M16 24H26V31H16Z',
  turn:'M5 29V19Q5 5 19 5H36M29 1L36 5L29 11M17 23L24 15L29 21L34 17L40 27H15Z',
  scan:'M3 10V3H11M30 3H39V10M3 21V28H11M30 28H39V21M8 23L18 9L24 16L28 12L35 23M2 18H40',
  glide:'M1 7L10 6L25 14L38 17L34 21L17 15L13 21L10 20L10 13L3 11ZM17 28H39',
  gear:'M3 5H39M9 5L21 15L33 5M21 5V23M15 19H11V28H16V19ZM26 19H31V28H26ZM16 23H26M5 32H37',
  engine:'M34 17A13 13 0 1 1 8 17A13 13 0 1 1 34 17ZM24 17A3 3 0 1 1 18 17A3 3 0 1 1 24 17ZM21 14Q22 8 27 6M24 17Q30 18 32 23M21 20Q20 26 15 28M18 17Q12 16 10 11M4 4L38 30',
  brakes:'M33 17A12 12 0 1 1 9 17A12 12 0 1 1 33 17ZM9 5Q-1 17 9 29M33 5Q43 17 33 29M21 10V18M21 23V24',
}
const art=m=>m.art||'op26-'+m.id+'.webp'
const glyph=m=>`<svg aria-hidden="true" viewBox="0 0 42 34" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="${glyphs[m.id]}"/></svg>`
function map26(m){
  const paths={
    reject:'M8 10L95 55H149L246 7',
    tower:'M8 9L95 40Q121 50 148 39L246 8',
    reserve:'M8 12L98 49Q118 59 140 59H244',
    flaps:'M8 12L75 18L167 54Q183 59 196 59H246',
    drop:'M8 14h154m0 0q33 0 40 18t3 30',
    wave:'M8 12l102 38q13 4 24 0L251 6',
    turn:'M28 57h95q22 0 43-8l82-39',
    scan:'M8 41q12-1 36-19t49-4l54 16l61 15q26 3 43-12',
    glide:'M8 7L161 55Q170 59 184 59H239',
    gear:'M8 8L163 54Q180 59 192 59H244',
    engine:'M8 58H72Q94 58 110 53L248 9',
    brakes:'M8 15L87 52Q102 59 120 59H246'
  }
  const marks={reject:[[95,55],[149,55],[236,12]],tower:[[121,45],[236,12]],reserve:[[43,25],[116,55],[170,59],[217,59]],flaps:[[76,18],[128,39],[178,57]],drop:[[205,62]],wave:[[103,48]],turn:[[143,55]],scan:[[65,14],[145,33],[216,50]],glide:[[166,57]],
    gear:[[28,14],[69,26],[174,57]],engine:[[110,53],[149,41],[246,10]],brakes:[[100,57],[136,59],[169,59],[196,59],[246,59]]}
  return `<svg class="op26-map" viewBox="0 0 260 70" aria-hidden="true">
  <path d="M3 15H257M3 35H257M3 55H257M45 3V67M110 3V67M175 3V67M240 3V67" stroke="#dbfff71d"/>
  <path d="${paths[m.id]}" fill="none" stroke="#fdfffc" stroke-width="2.5" stroke-dasharray="6 4"/>
  ${marks[m.id].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="5.5" fill="#062536" stroke="#6bf9dc" stroke-width="3"/>`).join('')}
  </svg>`
}

function dropMap(f){
  if(!f.package26)return ''
  const {dx,delta}=aim(f),miss=aim(f).miss
  const k=47/Math.max(53,miss),ring=zone.r*k
  const x=60-k*dx,y=60+k*delta
  return `<div class="op26-target"><svg viewBox="0 0 120 120" aria-label="Splash location relative to the boat"><circle cx="60" cy="60" r="${ring}" fill="#83f5de24" stroke="#83f5de" stroke-width="1.5"/><path d="M7 60H113M60 7V113" stroke="#cffef960" stroke-dasharray="3 3"/><circle cx="60" cy="60" r="2" fill="white"/><circle cx="${x}" cy="${y}" r="4" stroke="white" stroke-width="1.5" fill="#ff7324"/></svg><span>${n(miss)} m from boat<small>Rescue radius 46 m</small></span></div>`
}

export function flightOps(page,launch,get,save,replay,prepare,checkFlight){
  const $=s=>document.querySelector(s)
  // Retain previous scores separately when the required inputs change.
  const key=(m,seed=Math.floor(Date.now()/86400000))=>(['wave','glide'].includes(m.id)||m.goAround?'express34-':'express26-')+m.id+(m.goAround?'-'+seed:'')
  const best=(m,seed)=>Math.max(0,Math.min(1000,Number(get(key(m,seed)))||0))
  const done=(group=profiles)=>group.filter(m=>best(m)>0).length
  const emergencyCount=()=>done(emergencies)
  const groupFor=m=>m.emergency?emergencies:profiles
  function incidentCard(m){
    const value=best(m)
    const a=ports.find(p=>p.id===m.airport)
    return `<button id="op26-${m.id}" class="incident32" style="--tone:${badge[m.level]}">
      <span class="incident32-image">
        <img alt="" width="920" height="530" src="${art(m)}">
        <span>${glyph(m)}${m.airport}</span>
      </span>
      <span class="incident32-body">
        <span class="incident32-meta">${m.type} · ${m.duration} s</span>
        <strong>${m.name}</strong>
        <span>${a.city} · ${airframe(m.opts).name}</span>
        <span class="incident32-goal">${m.objective}</span>
        <span class="incident32-foot"><b>${value?'✓ Best '+value:m.level}</b><span>Brief →</span></span>
      </span>
    </button>`
  }
  function emergencyBoard(cockpit=false){
    const total=emergencies.reduce((sum,m)=>sum+best(m),0)
    page(`<section class="emergency32 ops33" aria-labelledby="emergency32-title">
      <div class="op26-head"><h2 id="emergency32-title">Emergency flights</h2><span>Practice ${emergencyCount()}/${emergencies.length}</span></div>
      <div class="incident32-grid">${emergencies.map(incidentCard).join('')}</div>
      <div class="incident32-total"><span>Practice bests · Local</span><b>${total.toLocaleString('en')} / 5,000</b></div>
      ${checkFlight?.tile() || ''}
    </section>`)
    for(const m of emergencies)$('#op26-'+m.id).onclick=()=>brief(m,cockpit)
    checkFlight?.bind()
  }
  function tile(m){
    const value=best(m)
    return `<button id="op26-${m.id}" aria-label="${m.name} · ${m.type} · ${m.level}" class="op26-tile" style="--tone:${badge[m.level]}">
      <img loading="lazy" width="400" height="235" alt="" src="${art(m)}">
      <span class="op26-mark">${glyph(m)}<b>${m.airport} · ${m.duration}s</b></span>
      <strong>${m.name}</strong>
      <span class="op26-line">${m.type}<small>${value?'★ '+value:m.level}</small></span>
    </button>`
  }
  function home(extra=''){
    return `<section class="op26-board" aria-labelledby="op26-title"><div class="op26-head"><h2 id="op26-title">Special operations</h2><span>${done()} / ${profiles.length} cleared</span></div>
    <div class="op26-grid">${[1,5,6,0,2,3,4].map(i=>tile(profiles[i])).join('')}</div>${extra}</section>`
  }
  function bind(){
    for(const m of profiles)$('#op26-'+m.id).onclick=()=>brief(m)
  }
  function brief(m,cockpit=false){
    const c=sortieFlight(m.id,cockpit)
    const value=best(m)
    const group=groupFor(m),i=group.indexOf(m)
    page(`<section class="op26-brief${m.emergency?' incident32-brief':''}">
      <div class="op26-preview" style="background-image:linear-gradient(180deg,#06132330 0%,#06132395 42%,#071728fa 96%),url('${art(m)}')">
        <div class="op26-top">${glyph(m)}${m.type}<span style="color:${badge[m.level]}">${m.level}</span></div>
        <h2>${m.name}</h2>
        <p>${m.objective}</p>${map26(m)}
        <div class="op26-place">${c.a.city} · RWY ${c.a.rwy} · ${m.opts.time}</div>
      </div>
      <div class="op26-read">
        <div class="op26-head"><h3>${airframe(c).name}</h3><span>${m.emergency&&value?'Best '+value+' · ':''}~${minutes(m.duration)}</span></div>
        <ol>${instructions(m).map(x=>`<li>${x}</li>`).join('')}</ol>
        <div class="op26-go">
          <select aria-label="Starting view" id="op26View"><option>Chase</option><option>Cockpit</option></select>
          <button class="primary" id="launch26">Fly operation →</button>
        </div>
        <div class="op26-foot">
          <button aria-label="Previous operation" id="prevOp26">←</button>
          ${m.emergency?'<button id="cases32">All emergencies</button>':
            `<small>${value?'Local best '+value+' / 1,000':'No local best yet'}</small>`}
          <button aria-label="Next operation" id="nextOp26">→</button>
        </div>
      </div>
    </section>`)
    mountBriefRadio(c,$('.op26-read'))
    $('#op26View').selectedIndex=cockpit?1:0
    $('#launch26').onclick=()=>launch(sortieFlight(m.id,$('#op26View').selectedIndex===1,c.seed))
    if(m.emergency)$('#cases32').onclick=()=>emergencyBoard($('#op26View').selectedIndex===1)
    const browse=d=>brief(group[(i+d+group.length)%group.length],$('#op26View').selectedIndex===1)
    $('#prevOp26').onclick=()=>browse(-1)
    $('#nextOp26').onclick=()=>browse(1)
    prepare?.(c.a,c)
  }
  function result(c,f,tape){
    const m=c.sortie, old=best(m,c.seed), summary=sortieReport(c,f)
    const {ok,score,rows,tip}=summary
    if(ok&&score>old)save(key(m,c.seed),score)
    const group=groupFor(m)
    const next=group[(group.findIndex(p=>p.id===m.id)+1)%group.length]
    const labels=ok?rows.map(r=>`<div><small>${r.label}</small><b>${r.score} / ${r.max}</b><span>${r.detail}</span></div>`).join(''):''
    page(`<section class="op26-debrief outcome">
    <div class="op26-report">
      <div class="op26-head"><h3>${m.name}</h3><span>${f.t.toFixed(1)} s</span></div>
      <h2>${ok?'Operation cleared':f.crash || f.failed || 'Target missed'}</h2>
      <div class="op26-score"><strong>${score}</strong> / 1,000 <small>${score>old?'New local best':old?'Local best '+old:'No local best yet'}</small></div>
      ${m.drop && f.miss26!=null?dropMap(f):''}
      <p>${tip}</p>
      ${m.emergency?`<button id="cases32">All emergencies · ${done(group)} / ${group.length}</button>`:
        `<small>${done(group)} / ${group.length} cleared · Local bests</small>`}
    </div>
    <div class="op26-results">${ok?labels:failureFacts(c,f)||`<p>${m.objective}</p>`}</div>
    <div class="op26-actions">
      <button id="again" class="primary">Retry</button>
      ${tape.length>10?'<button id="review">Replay</button>':''}
      <button id="other">${ok?(m.emergency?'Next flight →':'Next op →'):'Brief'}</button>
    </div></section>`)
    $('#again').onclick=()=>launch(c)
    if(m.emergency)$('#cases32').onclick=()=>emergencyBoard(c.pilotView)
    $('#other').onclick=()=>brief(ok?next:m,c.pilotView)
    if($('#review'))$('#review').onclick=()=>replay(c,tape)
  }
  return {home,bind,result,emergencyCount,open:id=>{
    if(id==='emergency'){ emergencyBoard(); return true }
    const op=operations.find(m=>m.id===id)
    if(!op)return false
    brief(op)
    return true
  }}
}
