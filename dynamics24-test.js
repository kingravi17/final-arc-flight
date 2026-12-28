import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import {
  carrierStart, carrierStep, carrierCue, carrierGrade, deckHeight, deckRoll,
} from './public/carrier.js'
import { dispatch, missions, progress } from './public/missions.js'
import { start, step } from './public/flight.js'
import { flightRecord } from './public/recorder.js'
import { journalAPI } from './functions/log.js'

const mission = key => dispatch(missions.find(m => m.options.operation === key),3,true)
const pilot = 'e'.repeat(32)
const day = mission('carrier'), dusk = mission('crosswind'), storm = mission('storm')
const profile = new Map([
  [day, [1,1,0,0]],
  [dusk, [-1,2,.6,.8]],
  [storm, [1,2.9,1.6,1.45]],
])
const dt = 1/60
const pass = c => (f,t) => {
  const [dir,first,second,pitch] = profile.get(c)
  return {
    throttle: 57, gear: 1,
    x: t<first ? dir : t>=28 && t<28+second ? -dir : 0,
    y: t>=44 && t<44+pitch ? 1 : 0,
  }
}

function run(c, control=pass(c), hz=60, attempt=1) {
  const f = start(c)
  const log = flightRecord(c,f,attempt.toString(16).padStart(32,'0'),pilot)
  const cues = new Set()
  for (let i=0; i<122*hz && !f.done; i++) {
    cues.add(carrierCue(f))
    step(f,c,control(f,i/hz),1/hz)
    progress(c,f)
    log.sample(f)
  }
  assert.ok(f.done)
  return {f,cues,row:log.snapshot(f)}
}

test('An approach correction remains distinct from sustained left and right turns',()=>{
  for(const dir of [-1,1]) {
    const f = carrierStart(day)
    let previous = f.heading, unwrapped = 0, t45=0, wrapCount=0
    for (let i=0;i<55*60;i++) {
      carrierStep(f,day,{x:dir,gear:1,throttle:90},dt)
      const change = f.heading-previous
      if(Math.abs(change)>180) wrapCount++
      const increment = dir*((change+540)%360-180)
      assert.ok(Math.abs(increment)<1)
      if(i>42*60) assert.ok(increment>0,'turn should continue through north')
      unwrapped += increment
      if(i===45*60) t45=unwrapped
      previous=f.heading
      assert.ok(Math.abs(f.roll)<=54)
      assert.ok(f.loadFactor<=2.6+1e-8 && f.loadFactor>=-.65-1e-8)
    }
    assert.equal(f.done,false)
    assert.ok(unwrapped>400 && wrapCount>=1 && unwrapped-t45>50)
    assert.ok(f.h>70)
    const half=carrierStart(day)
    carrierStep(half,day,{x:dir*.5,throttle:73},28)
    assert.ok(dir*half.heading>40 && dir*half.roll>21 && half.freeTurn)
  }
})

test('Roll input, reversal and release retain inertia. Pitch trades speed for height and requires power to sustain',()=>{
  const f = carrierStart(day)
  carrierStep(f,day,{x:1},.13)
  assert.ok(f.roll>0 && f.roll<10 && f.rollRate>0)
  const old=f.roll
  carrierStep(f,day,{x:-1},1/120)
  assert.ok(f.roll>old,'roll momentum should not reverse in one tick')
  carrierStep(f,day,{x:-1},.68)
  assert.ok(f.roll<0)
  carrierStep(f,day,{x:0},5)
  assert.ok(Math.abs(f.roll)<2)
  const straight=carrierStart(day), climb=carrierStart(day), powered=carrierStart(day)
  carrierStep(straight,day,{y:0,throttle:57},4)
  carrierStep(climb,day,{y:.68,throttle:57},4)
  carrierStep(powered,day,{y:.68,throttle:85},4)
  assert.ok(climb.h>straight.h+9 && climb.v<straight.v-3)
  assert.ok(powered.v>climb.v+8 && powered.energyHeight>climb.energyHeight)
  assert.equal(climb.stall,false)
})

test('Air brake travel, drag, engine spool and sideslip respond continuously to the pilot',()=>{
  const training=carrierStart(day)
  carrierStep(training,day,{brake:true},2)
  assert.equal(training.spoiler,0,'training uses wheel brakes only')
  const plain=carrierStart(storm), braking=carrierStart(storm)
  carrierStep(braking,storm,{brake:true},.2)
  assert.ok(braking.spoiler>0 && braking.spoiler<.5)
  carrierStep(braking,storm,{brake:true},1.8)
  carrierStep(plain,storm,{},2)
  assert.ok(braking.spoiler===1 && braking.dragBrake>10000)
  assert.ok(braking.v<plain.v-2)
  carrierStep(braking,storm,{brake:true,throttle:100},.12)
  assert.ok(braking.power>57 && braking.power<83 && braking.spoiler>.5)
  carrierStep(braking,storm,{brake:true,throttle:100},.45)
  assert.equal(braking.spoiler,0)
  const left=carrierStart(dusk),right=carrierStart(dusk)
  carrierStep(left,dusk,{rudder:-1},1.3)
  carrierStep(right,dusk,{rudder:1},1.3)
  assert.ok(left.slip<0 && right.slip>0 && left.x<right.x)
  assert.ok(right.heading-left.heading>7)
  carrierStep(right,dusk,{rudder:0},2)
  assert.ok(Math.abs(right.slip)<.1)
})

test('Storm stalls persist while unloaded, with energy and height required for recovery',()=>{
  const f=carrierStart(storm)
  while(!f.stall && f.t<12) carrierStep(f,storm,{y:1},dt)
  assert.ok(f.stall && f.stalled && f.separation>.15)
  const stalledAt=f.t, height=f.h
  while(f.stall && f.t<stalledAt+6) carrierStep(f,storm,{y:-1,throttle:100},dt)
  assert.equal(f.stall,false)
  assert.ok(f.t>stalledAt+1)
  // Flight-path inertia keeps the aircraft sinking even after airflow
  // reattaches. Wait for the descent to slow before checking height loss.
  carrierStep(f,storm,{throttle:100},5)
  assert.ok(f.h<height-10)
})

test('Roll, pitch and heave move the same physical plane at both wheels and all four cables',()=>{
  let peak=0
  for(let t=0;t<=60;t+=.25){
    const l=deckHeight(t,78,storm,-8), r=deckHeight(t,78,storm,8)
    assert.ok(Math.abs((r-l)/16+Math.tan(deckRoll(t,storm)*Math.PI/180))<1e-8)
    assert.ok(Math.abs((l+r)/2-deckHeight(t,78,storm))<1e-8)
    const stem=deckHeight(t,300,storm),stern=deckHeight(t,0,storm)
    assert.ok(Math.abs((stem+stern)/2-deckHeight(t,150,storm))<1e-8)
    peak=Math.max(peak,Math.abs(l-r))
    assert.equal(deckRoll(t,day),0)
  }
  assert.ok(peak>.5)
  const s=carrierStart(storm)
  Object.assign(s,{gear:1,z:65,x:0,h:deckHeight(0,65,storm)+.001,roll:13.5})
  carrierStep(s,storm,{},dt)
  assert.equal(s.crash,'Wing strike')
})

test('Two harder approaches have reproducible gusts, require extra corrections and allow a third-wire trap',()=>{
  for(const c of [dusk,storm]) {
    const {f,row}=run(c)
    assert.equal(row.outcome,'success')
    assert.equal(f.wire,3)
    assert.ok(carrierGrade(f).score>930)
    assert.equal(f.h,deckHeight(f.t,f.z,c,f.x))
    assert.deepEqual(run(c,pass(c),120).f,f)
    const {f:drift}=run(c,(_,t)=>pass(day)(null,t))
    assert.equal(carrierGrade(drift).score,0)
    const {f:miss}=run(c,(s,t)=>{
      s.hook=false
      return pass(c)(s,t)
    })
    assert.ok(miss.bolter && !miss.wire)
    assert.equal(carrierGrade(miss).score,0)
  }
})

test('Storm cue response uses ordinary short inputs and runs at human reaction intervals',()=>{
  for(const c of [dusk,storm]) for(const axis of [.5,1]) {
    let next=0, u
    const {f,cues}=run(c,(s,t)=>{
      if(t>=next){
        next=t+.25
        const q=carrierCue(s)
        u={x:q==='NUDGE LEFT'?-axis:q==='NUDGE RIGHT'?axis:0,
          y:q.includes('PULL')?.38:q.includes('NOSE DOWN')?-.38:0, gear:1, throttle:57}
      }
      return u
    })
    assert.ok(cues.has('NUDGE LEFT') && cues.has('NUDGE RIGHT'))
    assert.ok(f.wire && !f.crash && f.done)
  }
})

test('The local flight journal validates ship motion and wire catches and separates competition scores',async t=>{
  const db = new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec(readFileSync('schema.sql','utf8'))
  const sql={exec:(q,...p)=>db.prepare(q).all(...p)}
  async function send(row, query='', expected=200) {
    const req=new Request('http://local/api/log?'+query,{
      method:row?'POST':'GET', headers:{'X-Arc-Pilot':pilot,'Content-Type':'application/json'},
      ...(row?{body:JSON.stringify(row)}:{}),
    })
    const res=await journalAPI(req,sql)
    const data=await res.json()
    assert.equal(res.status,expected,JSON.stringify(data).slice(0,160))
    return data
  }
  for(const c of [dusk,storm]){
    const index=c.mission.index
    const {f,row}=run(c,pass(c),60,index)
    const saved=await send({...row,score:1})
    assert.equal(saved.score,carrierGrade(f).score)
    const bad=(m,n)=>({...row,attempt:(index*10+n).toString(16).padStart(32,'0'),m:{...row.m,...m}})
    await send(bad({wire:1},1),'',400)
    await send(bad({wire:4},2),'',400)
    await send(bad({hook:false},3),'',400)
    await send(bad({h:row.m.h+.2},4),'',400)
    await send({...bad({},5),mission:day.mission.index},'',400)
    const board=await send(null,'view=rank&mission='+index+'&period=all')
    assert.equal(board.rows.length,1)
    assert.equal(board.rows[0].score,saved.score)
    const history=await send(null,'view=history&mission='+index)
    assert.equal(history.rows[0].stats.wire,3)
    assert.equal(history.totals.success,1)
  }
})

