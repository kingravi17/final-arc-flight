import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {hangar} from './public/dispatch.js'
import {practiceEvents} from './public/instruments.js'
import {tuneAxis,stickResponse} from './public/academy20.js'
import {carrierStart,carrierStep,carrierGrade,deckLesson,deckHeight} from './public/carrier.js'
import {start} from './public/flight.js'
import {deckPractice,dispatch,evaluate,missions} from './public/missions.js'
import {envelope25} from './public/aero25.js'
const decks = missions.filter(m=>m.options.carrier)
const stages=['final','line']

test('Bank and pitch calibration retain dead zone, symmetry, monotonicity and maximum travel',()=>{
  for(const feel of ['standard','direct','fine']){
    for(const strength of [50,75,100,125,150]){
      let previous=0
      for(let i=0;i<=100;i++){
        const x=stickResponse(i/100,feel)
        const value=tuneAxis(x,strength)
        assert.ok(value>=previous && value<=1)
        assert.ok(tuneAxis(-x,strength)===-value)
        if (strength===100) assert.equal(value,x)
        if (i<8)assert.equal(value,0)
        previous=value
      }
      assert.ok(previous>.9999)
    }
    assert.ok(tuneAxis(.3,50)<.3 && tuneAxis(.3,150)>.3)
  }
})

test('All six checkpoints preserve previous momentum, airspeed, trim and deck phase, then reset completely',()=>{
  assert.equal(decks.length*stages.length,6)
  assert.throws(()=>deckPractice(missions[0],true))
  assert.throws(()=>deckPractice(decks[0],false,'ranked'))
  for(const m of decks) for(const stage of stages){
    const c=deckPractice(m,true,stage)
    const f=start(c)
    const first=structuredClone(f)
    assert.ok(Math.abs(f.t-(stage==='final'?40:23))<1e-7)
    assert.ok(f.airspeed>130&&f.airspeed<158)
    assert.ok(f.vs<0&&f.h>0&&!f.ground&&!f.done&&f.hook&&f.vz>40)
    assert.equal(f.deck, deckHeight(f.t,f.z,c,f.x))
    f.hook=false
    carrierStep(f,c,{throttle:100,x:1},2)
    assert.deepEqual(start(c),first)
    const normal=start(dispatch(m,3,false))
    assert.equal(normal.t,0)
    assert.equal(normal.z,-3500)
    assert.equal(normal.joined,undefined)
    assert.equal(deckLesson(normal,c),null)
  }
})

function follow(c,delay=.2) {
  const f=carrierStart(c)
  let u={},next=0
  for(let i=0;i<70*60&&!f.done;i++){
    if(f.t>=next) {
      const advice=deckLesson(f,c)
      const move=advice?.label.startsWith('NOW')
      const x=move&&advice.action.includes('BANK')?(advice.action.includes('LEFT')?-1:1):0
      const y=move&&!x?1:0
      u={x,y,throttle:57}
      f.stickX=x; f.stickY=y
      next=f.t+delay-1e-5
    }
    carrierStep(f,c,u,1/60)
  }
  return f
}

test('All six drills are catchable using only the visible tutor at five sampling intervals',()=>{
  for(const m of decks)for(const stage of stages){
    const c=deckPractice(m,false,stage)
    for(const reaction of [.05,.10,.15,.20,.25]){
      const f=follow(c,reaction)
      assert.ok(evaluate(c,f),[m.name,stage,reaction,f.failed || f.crash].join(' '))
      assert.ok(carrierGrade(f).score>=700)
      assert.equal(deckLesson(f,c),null)
    }
  }
})

test('All six drills require pilot input, even when stable trim catches a wire',()=>{
  let catches=0
  for(const m of decks)for(const stage of stages) {
    const c=deckPractice(m,true,stage),f=carrierStart(c)
    for(let n=0;n<60*100 && !f.done;n++)carrierStep(f,c,{throttle:57,x:.001,y:.001},1/60)
    assert.ok(f.done)
    if(f.wire)catches++
    assert.equal(evaluate(c,f),false)
    assert.equal(f.bankWork,0)
    assert.equal(f.pullWork,0)
    const good=follow(c,.1)
    assert.ok(evaluate(c,good))
    assert.equal(evaluate(c,{...good,pullWork:0}),false)
    assert.equal(evaluate(c,{...good,bankWork:0}),stage!=='line')
    assert.ok(evaluate(dispatch(m,3,true),{...good,bankWork:0,pullWork:0}))
  }
  assert.ok(catches>0)
})

test('Practice cues yield to an immediate safety issue and never inject corrections',()=>{
  const c=deckPractice(decks[2],true)
  const f=carrierStart(c)
  assert.match(deckLesson(f,c).action,/PULL/)
  for(const flags of [{stall:true},{hook:false},{nearStall:true},{bolter:true},{airspeed:171},{vs:-10},{h:1},{freeTurn:true}])
    assert.equal(deckLesson({...f,...flags},c),null)
  while(!f.done){
    deckLesson(f,c)
    carrierStep(f,c,{x:0,y:0},1/60)
  }
  assert.ok(!evaluate(c,f))
  assert.equal(f.pulse,0)
  assert.equal(f.steer,0)
  assert.equal(carrierGrade(f).score,0)
})

// Match the benchmark's delayed input queue. Both the initial movement
// and the eventual release are delayed in real time, independently of
// practice time scaling. This function never reads internal pulse goals.
function delayedPractice(c,latency,travel,record=false) {
  const f=carrierStart(c), queue=[], tape=[]
  const lag=Math.round(.060*latency)
  let sawSlow=false
  for(let i=0;i<75*60 && !f.done;i++) {
    const cue=deckLesson(f,c)
    const action=cue?.label.startsWith('NOW') ? cue.action : ''
    const x=action.includes('LEFT')?-travel:action.includes('RIGHT')?travel:0
    queue.push({x,y:action.includes('DOWN')?travel:0})
    const input=queue.length>lag?queue.shift():{x:0,y:0}
    f.stickX=input.x
    f.stickY=input.y
    carrierStep(f,c,input,1/60)
    if(f.coachRate<.3)sawSlow=true
    if(record && (f.done || Math.round(f.practiceClock*60)%2===0))tape.push({...f})
  }
  return {f,tape,sawSlow}
}

test('Release guidance accepts 300 to 500 ms response at full and partial stick in all six drills',()=>{
  for(const m of decks)for(const stage of stages){
    const c=deckPractice(m,true,stage)
    for(const travel of [1,.7,.5])for(const latency of [300,400,500]){
      const {f,sawSlow}=delayedPractice(c,latency,travel)
      assert.ok(sawSlow)
      assert.ok(evaluate(c,f),[m.name,stage,travel,latency,f.crash||f.failed].join(' '))
      assert.ok(Math.abs(f.pullReleaseMs-latency)<=9)
      if(stage==='line')assert.ok(Math.abs(f.bankReleaseMs-latency)<=9)
      else assert.equal(f.bankReleaseMs,null)
      assert.ok(f.practiceClock-(f.t-f.joined)<2.2)
      assert.equal(f.coachRate,1)
    }
  }
})

test('Drill replay marks the cue before the measured release and clears both on restart',()=>{
  const c=deckPractice(decks[2],true,'line')
  const {f,tape}=delayedPractice(c,500,1,true)
  assert.ok(evaluate(c,f))
  const events=practiceEvents(tape)
  assert.deepEqual(events.map(e=>e.label),['Bank','Pull'])
  for(const e of events){
    assert.ok(e.startIndex<e.index)
    assert.ok(e.signal>f.joined && e.signal<f.t)
    assert.ok(e.latency>=490 && e.latency<=510)
    assert.equal(tape[e.index][e.key+'ReleaseMs'],null)
    assert.ok(tape[e.index].t>=e.signal)
    const observed=tape.findIndex(s=>s[e.key+'ReleaseMs']!=null)
    assert.ok(Math.abs(observed-e.index-15)<=1)
  }
  const reset=carrierStart(c)
  assert.equal(reset.practiceClock,0)
  assert.equal(reset.bankReleaseMs,null)
  assert.equal(reset.pullReleaseMs,null)
  assert.deepEqual(practiceEvents([reset]),[])
})

test('Empty sticks, full missions and prolonged holds never get permanent slow motion',()=>{
  const m=decks[0], c=deckPractice(m,true,'final')
  const idle=delayedPractice(c,500,0,true)
  assert.equal(idle.sawSlow,false)
  assert.ok(Math.abs(idle.f.practiceClock-idle.f.t+idle.f.joined)<1e-8)
  assert.deepEqual(practiceEvents(idle.tape),[])
  // A precise daylight tap still works for experienced players.
  const tap=carrierStart(c)
  carrierStep(tap,c,{},4)
  carrierStep(tap,c,{y:1},.1)
  carrierStep(tap,c,{},33)
  assert.ok(evaluate(c,tap))
  const f=carrierStart(c)
  carrierStep(f,c,{},4)
  carrierStep(f,c,{y:1},.25)
  assert.ok(f.coachRate<.3)
  assert.equal(f.pullReleaseMs,null)
  carrierStep(f,c,{y:1},2.4)
  assert.equal(f.coachRate,1)
  const full=dispatch(m,3,true)
  const normal=carrierStart(full)
  carrierStep(normal,full,{},44)
  carrierStep(normal,full,{y:1},.25)
  assert.ok(Math.abs(normal.t-44.25)<1e-8)
  assert.equal(normal.practiceClock,undefined)
  assert.equal(normal.coachRate,undefined)
})

test('A drill is logged without a competitive result and offers a clean full-mission start',()=>{
  const elements={},saved=new Map()
  let html,flight
  globalThis.document={
    querySelector:s=>elements[s]??={addEventListener(){},focus(){}},
    querySelectorAll:()=>[],
  }
  globalThis.matchMedia=()=>({matches:true})
  try{
    const ops=hangar(s=>html=s,c=>flight=c,key=>saved.get(key),(k,v)=>saved.set(k,v))
    const c=deckPractice(decks[0],true)
    ops.result(c,follow(c,.10),[])
    assert.match(html,/Drill passed/)
    assert.match(html,/Practice only/)
    assert.doesNotMatch(html,/Gold earned/)
    assert.deepEqual([...saved.keys()],['deckPractice25-12-final'])
    const best=saved.get('deckPractice25-12-final')
    assert.ok(best>900)
    elements['#again'].onclick()
    assert.equal(flight,c)
    ops.result(c,{...carrierStart(c),crash:'Water impact',done:true},[])
    assert.equal(c.deckDrill.attempts,2)
    assert.equal(saved.get('deckPractice25-12-final'),best)
    elements['#other'].onclick()
    elements.form.onsubmit({preventDefault(){}})
    assert.equal(flight.deckDrill,undefined)
    assert.equal(start(flight).t,0)
    assert.equal(flight.pilotView,true)
    assert.equal(flight.carrier,true)
    const full=deckPractice(decks[0],true)
    full.deckDrill.realTime=true
    ops.result(full,follow(full,.05),[])
    assert.equal(saved.get('deckPractice25-12-final'),best)
    assert.ok(saved.get('deckPractice25-12-final-real')>0)
    assert.match(readFileSync('public/controls.js','utf8'),/const recording = journal\?\.begin\(c, f\)/)
    assert.match(readFileSync('public/app.js','utf8'),/if \(c\.mission && !c\.deckDrill\)/)
  }finally{
    delete globalThis.document
    delete globalThis.matchMedia
  }
})

test('Dynamic stall envelope runs inside the jet integrator in a bank and with air brakes',()=>{
  const c=dispatch(decks[2],3,true)
  const f=carrierStart(c)
  const straight=envelope25(f)
  carrierStep(f,c,{x:.83,brake:true},.65)
  assert.ok(f.spoiler>.5 && f.roll>10)
  assert.ok(f.stallSpeed>straight.stallKt)
  assert.ok(Math.abs(envelope25(f).stallKt-f.stallSpeed)<1e-7)
  assert.ok(f.dragBrake>1000)
})


test('Guidance releases a stale high or low cue inside the on-path band', async()=>{
  const { carrierStart, carrierStep, carrierCue } = await import('./public/carrier.js')
  const { missions,dispatch } = await import('./public/missions.js')
  const c=dispatch(missions[14],3,true)
  for(const dir of [-1,1]){
    const f=carrierStart(c)
    f.pathCue=dir
    f.h+=dir*.9
    f.vs+=dir*2
    carrierStep(f,c,{throttle:57},1/60)
    assert.ok(Math.abs(f.glideError)<1.2)
    assert.equal(f.pathCue,0)
    assert.doesNotMatch(carrierCue(f),/^(HIGH|LOW) ·/)
  }
})

test('Real-time carrier rehearsal keeps the ranked clock through every cue',()=>{
  for(const m of decks)for(const stage of stages){
    const c=deckPractice(m,false,stage)
    c.deckDrill.realTime=true
    const f=follow(c,.05)
    assert.ok(evaluate(c,f))
    assert.equal(f.coachRate,1)
    assert.ok(Math.abs(f.practiceClock-(f.t-f.joined))<.03)
  }
})
