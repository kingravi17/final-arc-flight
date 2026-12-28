import test from 'node:test'
import assert from 'node:assert/strict'
import {day,start,step,clamp} from './public/flight.js'
import {sortieFlight,sortieCue} from './public/sorties26.js'
import {selectSystem} from './public/reserve33.js'
import {checkride,powerTarget} from './public/checkride27.js'
import {loadSite} from './public/geography.js'
import {scenarios,describe,makeRun} from './public/runs34.js'
import {checkLeg,surprise} from './public/emergencyExam32.js'
import {validRun} from './functions/runs34.js'

// Fly with normal inputs. No injection of position, score or success flags.
// Compare the serialized summary, not the live state, to the Worker validator.
async function exercise(c){
  const id=c.sortie.id
  c.geo=await loadSite(c.a)
  const f=start(c),queue=[]
  let goal=f.power,gear=f.gear,flaps=f.flaps,flare=Infinity
  if(id==='reserve')selectSystem(f,'spoiler')
  for(let i=0;i<60*145&&!f.done;i++){
    queue.push(id==='energy'?'':sortieCue(c,f)[1])
    const cmd=queue.length>18?queue.shift():''
    let x=cmd.includes('RIGHT')?1:cmd.includes('LEFT')?-1:0
    let y=cmd.includes('PULL DOWN')?1:0
    let brake=/HOLD BRAKE|HOLD SPACE|DROP NOW/.test(cmd)
    if(cmd.includes('GEAR DOWN'))gear=1
    if(cmd.includes('GEAR UP')||c.takeoff&&!f.rolling&&f.h>8)gear=0
    if(cmd.includes('FULL POWER'))goal=100
    if(cmd.includes('SET 30%'))goal=30
    if(cmd.includes('SET 45%'))goal=45
    if(cmd.includes('50%') && id==='flaps')flaps=.5
    if(id==='reserve'||id==='energy'){
      gear=1
      if(f.h<=7.62&&flare===Infinity)flare=i
      y=+(!f.contact&&(id==='energy'?i>=flare+14&&i<flare+68:i>=flare&&i<flare+23))
      if(id==='reserve'){
        if(f.ground&&f.t-f.touch>=.25&&f.engage33==null)selectSystem(f,'reverse')
        if(f.revOn&&f.v<=60)selectSystem(f,'reverse')
        brake=f.ground
      }else{
        goal=powerTarget(c,f)
        x=f.ground||f.h<=14?0:clamp(-(f.x+2.8*(f.vx||0)+.3*f.roll)*.035,-.75,.75)
        brake=f.ground&&f.z>=c.target-f.v*f.v*(c.wet?.066:.052)
      }
    }
    if(f.rejectAt32 && f.t-f.rejectAt32>.3) {
      goal=0
      brake=true
      y=0
    }
    if(f.ground)goal=0
    f.lever=goal
    f.stickX=x
    f.stickY=y
    step(f,c,{x,y,brake,gear,flaps,throttle:goal},1/60)
  }
  const run=makeRun(describe(c),c,f)
  return {f,run:JSON.parse(JSON.stringify({...run,receipt:'a'.repeat(32),scope:'anonymous'}))}
}

async function accepts(c){
  const {f,run}=await exercise(c)
  assert.equal(run.outcome,'success',f.crash||f.failed||run.id)
  assert.ok(run.score>0 && run.score<=1000)
  assert.ok(validRun(run),JSON.stringify(run))
  assert.ok(validRun({...run,scope:'stats'}))
  assert.equal(validRun({...run,score:run.score-1}),false)
  assert.equal(validRun({...run,scope:'named',country:'IN',name:'Aviator'}),false)
  assert.ok(validRun({...run,scope:'named',country:'IN',name:'Aviator',consent:true}))
  return run
}

for(const id of scenarios){
  test('The Worker accepts an honest '+id+' result, recomputes points and checks consent',async()=>{
    const run=await accepts(id==='energy'?checkride(day()):sortieFlight(id))
    assert.equal(run.id,id)
    if(id==='tower'||id==='reject'){
      assert.equal(validRun({...run,seed:run.seed-1}),false)
      assert.equal(validRun({...run,m:{...run.m,response34:12}}),false)
    }
    if(id==='glide')assert.ok(run.m.z>sortieFlight(id).target,'safe stop past the line')
  })
}

test('A standard check and seeded surprise checks use their own ids and score rules',async()=>{
  const exercises=new Set()
  for(const plan of [null,surprise(2333),surprise(4666),surprise(9332)]){
    for(let i=0;i<3;i++){
      const c=checkLeg(Array(i),false,plan)
      const run=await accepts(c)
      assert.equal(run.id,c.sortie.id+(plan?'-draw':'-check'))
      exercises.add(run.id+(run.m.rejectAt32?'-abort':''))
    }
  }
  assert.ok(exercises.has('engine-draw-abort') && exercises.has('engine-draw'))
})
