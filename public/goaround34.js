// Fictional, assisted-flight exercises. The trigger is tied to a physical
// event or runway station, not a wall clock. The normal flight model owns
// ground contact, bounce, spool-up, ground roll, lift and stall throughout.
const {abs,min,max,round}=Math
const feet=3.28084
const met=gear=>gear>=1-1e-8
const climbHeight=152.4
const maximumDelay=6
const trackLimit=45

function highlight(tape){
  const index=tape.findIndex(frame=>frame.call34!=null)
  return index<0 ? null : {index,label:tape[index].contact?'Touch and go':'Tower call'}
}
export const goArounds=[
  {
    id:'reject',name:'Touch and go',airport:'MAA',type:'Runway drill',level:'Hard',duration:49,
    art:'cover-MAA-Day.webp',highlight,goAround:true,
    objective:'Touch down in the first 700 m, take off again and climb straight to 500 ft.',
    plan:[
      'Lower the gear or press G. Keep 48% power. At 25 ft, pull down briefly and release.',
      'Within six seconds of touchdown set full power or hold W. Leave the brakes off.',
      'At 136 kt pull down to lift off, then release. Hold runway heading within 45 m of centre.'
    ],
    opts:{aircraft:0,time:'Day',target:700},
    initial:{z:-1800,h:110.04,gear:0}
  },
  {
    id:'tower',name:'Late clearance',airport:'BOM',type:'Tower call',level:'Medium',duration:51,
    art:'cover-BOM-Dusk.webp',highlight,goAround:true,
    objective:'Wait for the tower, then climb straight to 500 ft without touching down.',
    plan:[
      'Lower the gear or press G. Keep 48% power and stay on the glide path.',
      'At GO AROUND set full power within six seconds or hold W. Pull down briefly to start climbing.',
      'Release the stick as the nose rises. Keep full power and stay within 45 m of centre.'
    ],
    opts:{aircraft:0,time:'Dusk'},
    initial:{z:-2700,h:157.2,gear:0}
  }
]

// A new UTC date changes the call position and winds for everyone together.
// The selected seed lives on the dispatch and survives a retry or a replay.
export function goAroundDispatch(id,seed=Math.floor(Date.now()/86400000)){
  const n=seed>>>0
  let state=Math.imul(n^(id==='tower'?0x7727:0x7119),2654435761)>>>0
  const draw=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
  return {
    seed:n,head:1+Math.floor(draw()*5),cross:(draw()<.5?-1:1)*(1+Math.floor(draw()*3)),gust:.28,
    // The latest normal call still leaves over 15 s before touchdown.
    callStation34:id==='tower'? -920-Math.floor(draw()*551):null,
  }
}
export function gearCue34(f,keys){
  if(met(f.gear)||f.contact||f.ground)return ''
  return f.selectedGear===1 || (f.selectedGear==null&&f.gear>0) ?
    'GEAR EXTENDING':keys?'GEAR DOWN · G':'TAP GEAR'
}

function complete(f,reason){
  if(reason)f.failed=reason
  else f.cleared26=true
  f.done=true
}

export function goAroundProgress(c,f,u,dt){
  const touch=c.sortie.id==='reject'
  if(f.call34==null){
    if(touch){
      if(f.h*feet<=25 && !f.contact)f.flare34=(f.flare34||0)+max(0,u.y)*dt
      if(f.z>c.target&&!f.ground)return complete(f,!met(f.gear)?'Gear not locked on final':
        (f.power>72?'Power before contact':'Touchdown zone passed'))
      if(!f.ground)return
      if(f.contact.td>c.target)return complete(f,'Long touchdown')
      // Transfer to the shared takeoff integrator only after the main wheels
      // have settled. Preserve position, velocity, gear, throttle and pitch.
      f.ground=false
      f.rolling=true
    }else{
      if(f.contact)return complete(f,'Contact before clearance')
      if(f.z<c.callStation34)return
      if(!met(f.gear))return complete(f,'Gear not locked at call')
      f.path34=f.h-(300-f.z)*.0524
      if(abs(f.path34)>22 || abs(f.x)>35 || f.vs>=0)return complete(f,'Unstable before call')
    }
    if(f.power>72||u.throttle>78)return complete(f,touch?'Power before contact':'Power before call')
    f.call34=f.t
    f.callHeight34=f.h
    f.callSpeed34=f.v
    f.low34=f.h
  }
  f.low34=min(f.low34,f.h)
  f.track34=max(f.track34||0,abs(f.x))
  if(!touch && f.contact)return complete(f,'Touchdown after call')
  if(f.response34==null){
    const elapsed=f.t-f.call34
    if(elapsed>maximumDelay+1e-8)return complete(f,'Power response missed')
    if(u.throttle>=90)f.response34=min(maximumDelay,elapsed)
  }
  if(f.rolling){
    if(f.brakePressure>.78)return complete(f,'Braked on touch and go')
    if(f.z>c.a.len-450 || f.v>172)return complete(f,'Rotation missed')
    return
  }
  if(touch && !f.liftoff)return complete(f,'No second departure')
  if(f.response34!=null && u.y>.15)f.pull34=(f.pull34||0)+u.y*dt
  if(!touch && f.vs>0 && f.pull34>=.2)f.arrest34??=f.t-f.call34
  if(f.h>=climbHeight && f.vs>0){
    if(f.response34==null || f.power<80)return complete(f,'Climb power lost')
    if(!touch && !f.arrest34)return complete(f,'Pitch input missed')
    if(f.hadStall26)return complete(f,'Unstable climb')
    if(abs(f.roll)>12 || abs(f.heading)>12 || f.track34>trackLimit)
      return complete(f,'Outside climb corridor')
    return complete(f)
  }
}

export function goAroundCue(c,f,keys){
  const touch=c.sortie.id==='reject'
  if(f.call34==null){
    const gear=gearCue34(f,keys)
    if(gear)return ['FINAL · 140 KT',gear]
    if(!touch)return ['AWAIT TOWER','HOLD 48%']
    if(f.bounce)return ['BOUNCE','RELEASE STICK']
    if(f.h*feet<=25||f.flare34)return ['TOUCH AND GO',f.flare34>=.24?'RELEASE STICK':'PULL DOWN ↓']
    return ['TOUCH AND GO','PULL AT 25 FT']
  }
  const phase=f.rolling?'TOUCH AND GO':'GO AROUND · 500 FT'
  if((f.lever??f.power)<90)return [phase,keys?'FULL POWER · W':'FULL POWER']
  if(f.rolling)return ['ROTATE AT 136 KT',f.v>=136?'PULL DOWN ↓':'HOLD FULL POWER']
  if(!touch && !f.arrest34 && !(f.pull34>=.46))return [phase,'PULL DOWN ↓']
  return [phase,(f.stickY??0)>.1 || f.t-(touch?f.offTime:f.call34+f.response34)<1.8?'RELEASE STICK':'HOLD FULL POWER']
}

export function goAroundHud(c,f,set){
  if(f.rolling)set('airWind',round(c.a.len-f.z)+' M LEFT')
  else if(f.call34!=null){
    set('airWind',round(abs(f.x))+' M '+(f.x<0?'LEFT':'RIGHT')+' / 45 M')
    set('airGs','CLIMB')
  }else if(c.sortie.id==='reject')set('airWind','FIRST 700 M')
  else set('airWind',c.head+' KT HEADWIND')
}
export function goAroundScore(c,f,add){
  const touch=c.sortie.id==='reject'
  const response=f.response34
  if(touch)add('Touchdown',350,max(0,abs(f.contact.td-415)-75)+max(0,f.contact.sink-350)*.35,310,
    round(f.contact.td)+' m · '+round(f.contact.sink)+' ft/min','Make a short pull at 25 ft. Let the wheels settle before increasing power.')
  else add('Recovery',350,max(0,f.callHeight34-f.low34-16),28,
    round((f.callHeight34-f.low34)*feet)+' ft lost','Pull briefly as you set full power. Release as the nose rises.')
  add('Thrust',350,max(0,response-2.6),maximumDelay-2.6,response.toFixed(2)+' s to 90%',
    touch?'As soon as the wheels settle, set full thrust.':'Set full thrust as soon as GO AROUND appears.')
  add('Track',300,max(0,f.track34-5)+max(0,abs(f.roll)-2),55,round(f.track34)+' m peak drift','Use short corrections, then release to level the wings.')
}
export function goAroundTip(c,f){
  const touch=c.sortie.id==='reject'
  if(f.crash==='Gear up'||f.failed?.startsWith('Gear not locked'))return 'Lower the gear on final. It takes five seconds to lock.'
  if(f.failed==='Outside climb corridor')return 'Stay within 45 m of centre. At 500 ft, keep bank and heading error under 12°.'
  if(f.failed==='Climb power lost')return 'Keep full power through 500 ft.'
  if(touch){
    if(f.failed==='Power before contact')return 'Keep the approach at 48%. Wait for the wheels to settle before adding power.'
    if(f.failed==='Braked on touch and go')return 'Leave the wheel brakes off. Use full thrust for the second takeoff.'
    if(f.failed==='Rotation missed')return 'At full power and 136 kt, pull down to lift off. Release the stick as soon as the wheels leave the ground.'
    if(f.call34!=null)return 'Apply full thrust within six seconds of touchdown. Pull down at 136 kt, then release.'
    return 'Touch down in the first 700 m. Make a brief pull at 25 ft and release.'
  }
  if(f.call34==null)return 'Stay on the glide path at 48% power. Wait for the tower to call GO AROUND.'
  return 'When the tower calls GO AROUND, set full power within six seconds and pull down briefly to arrest the descent.'
}
export function goAroundFacts(c,f){
  const rows=[]
  if(f.contact) rows.push('Touchdown at '+round(f.contact.td)+' m')
  if(f.call34!=null)rows.push((c.sortie.id==='reject'?'Wheel contact':'Tower call')+' at '+round(f.callSpeed34)+' kt',
    f.response34==null?'Thrust below 90%':f.response34.toFixed(2)+' s to 90% thrust')
  if(f.liftoff)rows.push('Liftoff at '+round(f.liftoff)+' m')
  if(f.failed==='Outside climb corridor')rows.push(Math.ceil(f.track34)+' m peak drift · '+Math.ceil(abs(f.roll))+'° bank · '+Math.ceil(abs(f.heading))+'° off course')
  return rows
}

// Shared by the Worker and regression tests. Only the score-bearing summary
// is required. Position limits deliberately allow out-and-back diversions.
const between=(value,lo,hi)=>Number.isFinite(value)&&value>=lo&&value<=hi
export function validGoAround(c,f){
  const id=c?.sortie?.id
  if(!f || (id!=='tower'&&id!=='reject') || f.ground!==false ||
     !between(f.t,20,86400)||!between(f.h,climbHeight,climbHeight+2)||
     !between(f.gear,0,1)||!between(f.roll,-12,12)||!between(f.heading,-12,12)||
     !between(f.power,80,100)||!between(f.v,95,290)||!between(f.x,-trackLimit,trackLimit)||
     !between(f.track34,abs(f.x),trackLimit)||!between(f.response34,0,maximumDelay)||
     !between(f.call34,10,f.t-f.response34-3)||!between(f.callSpeed34,95,215))return false
  const elapsed=f.t-f.call34
  if(id==='tower'){
    const at=c.callStation34
    const path=(300-at)*.0524
    return between(at,-1470,-920)&&f.contact==null&&f.liftoff==null&&
      between(f.callHeight34,path-22.3,path+22.3)&&between(f.low34,0,f.callHeight34)&&
      between(f.arrest34,f.response34,elapsed)&&between(f.z,at-155*elapsed,at+155*elapsed)
  }
  const m=f.contact
  return !!m&&f.low34===0&&f.callHeight34===0&&f.arrest34==null&&
    between(m.td,0,700)&&between(m.offset,-25,25)&&between(m.bank,0,15)&&
    between(m.sink,0,1050)&&between(m.speed,95,215)&&
    between(f.liftoff,m.td,c.a.len-440)&&between(f.z,f.liftoff-155*elapsed,m.td+155*elapsed)
}
