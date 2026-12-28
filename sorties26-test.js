import {test} from 'node:test'
import assert from 'node:assert/strict'
import {start,step} from './public/flight.js'
import {loadSite} from './public/geography.js'
import {sortieFlight,sortieCue,sortieReport,flightOps} from './public/sorties26.js'
import {replayMarker,replayMarkers} from './public/coach.js'
import {warning} from './public/alerts.js'
import {stickAxis} from './public/academy20.js'
import * as T from './public/three.js'

const ids=['wave','drop','turn','scan','glide']
const sites={}
for(const id of ids){
  sites[id]=await loadSite(sortieFlight(id).a)
  assert.ok(sites[id])
}
function flight(id,delay=.3,mode='fly',slider=false){
  const c=sortieFlight(id)
  c.geo=sites[id]
  const f=start(c),queue=[],tape=[],alarms=[]
  let lever=f.power
  for(let i=0;i<135*60&&!f.done;i++){
    // Queue the player's response to the visible cue. No endpoint injection.
    const [,cmd]=sortieCue(c,f)
    const active=mode!=='handsOff'
    const x=active && cmd.includes('RIGHT') ? 1 : active && cmd.includes('LEFT')?-1:0
    const y=active && cmd.includes('PULL DOWN')?1:0
    const brake=active && (f.ground || cmd==='DROP NOW' || mode==='earlyDrop')
    const thrust=active && (cmd.includes('FULL POWER')||id==='glide')
    queue.push({x,y,brake,thrust})
    const u=queue.length>delay*60?queue.shift():{x:0,y:0,brake:false}
    if((u.thrust&&mode!=='steerOnly')||mode==='powerOnly')lever=slider?100:Math.min(100,lever+.5)
    if(mode==='straight'||mode==='powerOnly')u.x=0
    u.throttle=lever
    f.lever=lever
    u.gear=c.takeoff&&f.h>8?0:active&&['glide','wave'].includes(id)&&f.t>=delay?1:f.gear
    u.flaps=f.flaps
    step(f,c,u,1/60)
    // A single 60 Hz alert can fall between the 10 Hz replay samples.
    if(id==='turn'||id==='glide'){
      const alert=warning(c,f)
      if(/BANK ANGLE|STALL/.test(alert))alarms.push({alert,t:f.t,h:f.h,bank:f.roll})
    }
    if(f.done||i%6===0)tape.push({...f})
  }
  if(id==='turn' && mode==='handsOff'){
    // Idle on the runway is no longer a timed failure.
    assert.ok(!f.done && f.rolling && f.h===0 && f.v<3 && f.power===0)
  }else assert.ok(f.done,id+' did not terminate')
  const report=sortieReport(c,f)
  assert.doesNotThrow(()=>replayMarker(c,tape))
  assert.doesNotThrow(()=>replayMarkers(c,tape))
  return {c,f,report,tape,alarms}
}
test('All five operations can be flown from the cues at 0, 300, 500 and 700 ms reaction delays',()=>{
  for(const id of ids){
    for(const latency of [0,.3,.5,.7]){
      const {c,f,report}=flight(id,latency,'fly',latency===.5)
      assert.equal(report.ok,true,[id,latency,f.crash||f.failed].join(' '))
      assert.ok(report.score>500&&report.score<=1000)
      assert.equal(report.rows.reduce((n,r)=>n+r.max,0),1000)
      assert.equal(c.mission,undefined)
      assert.equal(start(c).cleared26,undefined)
      assert.equal(start(c).package26,undefined)
    }
  }
})
test('No operation can clear hands-off, and a real crash takes priority over a completed objective',()=>{
  for(const id of ids){
    const {c,f,report}=flight(id,0,'handsOff')
    assert.equal(report.ok,false,id)
    assert.equal(report.score,0)
    assert.equal(sortieReport(c,{...f,cleared26:true,crash:'Water impact'}).score,0)
  }
  assert.throws(()=>sortieFlight('__proto__'))
})
test('The emergency glide has no powered thrust or reverse even at full lever and full brake',()=>{
  const {tape,f}=flight('glide')
  assert.ok(f.contact)
  assert.ok(tape.some(s=>s.lever===100 && s.brakePressure>.7))
  assert.ok(tape.every(s=>s.power===0&&s.reverse===0))
  assert.equal(f.v,0)
})
test('Overwater relief and survey flights keep gear stowed, with lower trim power and no false gear callout',()=>{
  for(const id of ['drop','scan']){
    const {c,f,tape}=flight(id)
    assert.ok(tape.some(s=>s.h<100))
    assert.ok(tape.every(s=>s.gear===0&&s.power<46&&s.power>42))
    assert.ok(tape.every(s=>warning(c,s)!=='GEAR NOT DOWN'))
    assert.equal(warning({...c,sortie:null},{...f,done:false,h:98,gear:0}),'GEAR NOT DOWN')
  }
})
test('Relief raft prediction, impact, camera and release marker survive replay and rewind',()=>{
  const {f,c,tape}=flight('drop')
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const animate=c.sortie.scene(T,scene,c)
  const frame=tape.find(s=>s.package26 && s.t>s.package26.when+3)
  const initial=tape[0]
  assert.equal(initial.package26,undefined)
  assert.equal(replayMarker(c,tape).label,'Release')
  assert.ok(f.miss26<15)
  const released=JSON.stringify(frame.package26)
  for(const s of [frame,f,initial,f,frame]){
    animate(s)
    c.sortie.chase(camera,s,.47,0,0)
    assert.ok(camera.position.toArray().every(Number.isFinite))
  }
  assert.equal(JSON.stringify(frame.package26),released)
  const early=flight('drop',.3,'earlyDrop')
  assert.ok(early.f.miss26>500)
  assert.equal(early.report.score,0)
})
test('Site exposure is required in addition to passing through a ring',()=>{
  const c=sortieFlight('scan')
  const f={...start(c),...c.gates[0],roll:23,scan26:2.92}
  c.sortie.progress(c,f,{},1/60)
  assert.equal(f.failed,'Scan 1 incomplete')
  assert.equal(sortieReport(c,f).score,0)
})
test('Local scores survive failed retries and stay separate from ranked progress',()=>{
  const prior=globalThis.document
  const dom={},saved=new Map()
  globalThis.document={querySelector:id=>dom[id]??={}}
  try{
    let html,restart
    const menu=flightOps(s=>html=s,c=>restart=c,k=>saved.get(k),(k,v)=>saved.set(k,v))
    assert.match(menu.home(),/0 \/ 7 cleared/)
    assert.equal(menu.open('unknown'),false)
    const first=flight('wave'),second=flight('wave',0,'handsOff')
    menu.result(first.c,first.f,first.tape)
    assert.match(html,/Operation cleared/)
    assert.match(menu.home(),/1 \/ 7 cleared/)
    dom['#again'].onclick()
    assert.equal(restart,first.c)
    menu.result(second.c,second.f,second.tape)
    assert.deepEqual([...saved],[['express34-wave',first.report.score]])
  }finally{globalThis.document=prior}
})


test('Lifeline requires lateral correction even with a well timed release',()=>{
  for(const d of [.2,.3,.35,.4,.5]){
    const {f,report}=flight('drop',d,'straight')
    assert.ok(f.miss26>46)
    assert.equal(report.ok,false)
  }
})
test('Lifeline keeps touch steering readable through the gust and the final correction',()=>{
  // Replicate the 320 × 568 flight. Wait 600 ms, observe at 100 ms intervals,
  // move to 92% or 8% of the stick width and tap DROP 300 ms into its window.
  for(const delay of [0,12,21]){
    const c=sortieFlight('drop')
    c.geo=sites.drop
    const f=start(c),orders=[],changes=[]
    let x=0,tapAt=Infinity
    for(let tick=0;tick<60*60&&!f.done;tick++){
      if(tick>=36&&tick%6===0&&tapAt===Infinity){
        const ui={}
        c.sortie.hud(c,Object.freeze({...f}),(k,v)=>{ui[k]=v},'',false)
        const cue=ui.airPrompt
        const dir=cue.includes('RIGHT')?1:cue.includes('LEFT')?-1:0
        const kind=dir||cue
        if(changes.at(-1)?.kind!==kind)changes.push({tick,kind})
        orders.push({at:tick+delay,dir})
        if(cue==='DROP NOW'){
          assert.equal(ui.airPhase,'TAP DROP')
          tapAt=tick+18
        }
      }
      if(orders[0]?.at===tick)x=stickAxis(orders.shift().dir*.42*2.6)
      step(f,c,{x,y:0,gear:f.gear,flaps:f.flaps,throttle:f.power,brake:tick===tapAt},1/60)
    }
    assert.equal(changes[0].kind,1)
    assert.ok(changes.some(item=>item.kind==='RELEASE STICK'))
    assert.ok(changes.some(item=>item.kind==='HOLD STEADY'))
    for(let i=1;i<changes.length;i++){
      assert.ok(changes[i].tick-changes[i-1].tick>=18,JSON.stringify({delay,changes}))
    }
    assert.ok(sortieReport(c,f).ok)
    assert.ok(f.miss26<15)
  }
})
test('Runway closed requires alignment and power, with both throttle inputs through 700 ms',()=>{
  const c=sortieFlight('wave')
  assert.ok(start(c).x < c.gates[0].x-c.gates[0].radius)
  const noClimb=flight('wave',.3,'steerOnly')
  assert.equal(noClimb.f.passed,1)
  assert.equal(noClimb.report.score,0)
  for(const slider of [false,true]){
    for(const mode of ['straight','powerOnly']){
      const straight=flight('wave',0,mode,slider)
      assert.equal(straight.report.score,0)
      assert.ok(straight.f.ringPasses[0].missed)
    }
    for(let ticks=0;ticks<=42;ticks++){
      const {f,report}=flight('wave',ticks/60,'fly',slider)
      assert.ok(report.ok&&report.score>500,'slider='+slider+' delay='+ticks)
      assert.ok(f.passed===1&&f.h>=152.4&&f.respond26>0)
    }
  }
})
test('The Lifeline release window switches between touch and keyboard guidance',()=>{
  const {c,tape}=flight('drop')
  const frame=tape.find(s=>s.brakeCue&&!s.package26)
  assert.ok(frame)
  for(const keyTips of [false,true,false]){
    const text={}
    c.sortie.hud(c,frame,(key,value)=>{text[key]=value},'',keyTips)
    assert.equal(text.airPhase,keyTips?'DROP · SPACE':'TAP DROP')
    assert.equal(text.airPrompt,'DROP NOW')
  }
})
test('Following climb and flare guidance avoids conflicting bank and stall alarms',()=>{
  for(const id of ['turn','glide'])for(const d of [0,.3,.5,.7]){
    const {alarms}=flight(id,d)
    assert.deepEqual(alarms,[],id+' '+d)
  }
})
test('Kochi turn is clear of low-altitude alerts at every 60 Hz reaction delay through 700 ms',()=>{
  for(const slider of [false,true])for(let delay=0;delay<=42;delay++){
    const {report,alarms}=flight('turn',delay/60,'fly',slider)
    assert.deepEqual(alarms,[],'slider='+slider+' delay='+delay)
    assert.ok(report.ok&&report.score>500)
  }
})
