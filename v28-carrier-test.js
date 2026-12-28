import test from 'node:test'
import assert from 'node:assert/strict'
import {naval,flyQualification} from './graphics/Carrier28.mjs'
import {dispatch,deckPractice,evaluate} from './public/missions.js'
import {carrierStart,carrierStep,carrierCue,deckLesson,qualificationReport} from './public/carrier.js'
import {drills27} from './graphics/timing27.mjs'

test('Direct bank training flies the complete Daylight approach at mission speed and authority',()=>{
  assert.throws(()=>deckPractice(naval[1],false,'direct'))
  const drill=deckPractice(naval[0],true,'direct')
  const full={...dispatch(naval[0],3,true),directBank:true}
  assert.ok(drill.deckDrill.realTime && drill.directBank && drill.practice && drill.pilotView)
  for(const [travel,width] of [[.2,7],[.5,8],[1,10],[0,0]]){
    const f=carrierStart(drill),g=carrierStart(full)
    assert.equal(g.gear,0)
    g.gear = 1 // compare against the lesson's preconfigured landing state
    assert.ok(f.directBank && f.t===0 && f.z===-3500 && !f.joined)
    assert.equal(deckLesson({...f,stall:true},drill),null)
    const phases=new Set()
    let x=0,pulse=0,wait=0
    for(let i=0;i<4500&&!f.done;i++){
      const action=deckLesson(f,drill)?.action || carrierCue(f)
      phases.add(action)
      if(!wait && action.includes('TAP')){
        x=action.includes('RIGHT')?travel:-travel
        pulse=width
        wait=70
      }
      const stick=pulse>0?x:0
      f.stickX=g.stickX=stick
      const input={x:stick,y:0,gear:1,throttle:f.z>=65?0:57}
      carrierStep(f,drill,input,1/60)
      carrierStep(g,full,input,1/60)
      pulse=Math.max(0,pulse-1)
      wait=Math.max(0,wait-1)
      if(i%60===0)assert.deepEqual(f,g)
    }
    assert.deepEqual(f,g)
    assert.equal(evaluate(drill,f),travel!==0)
    if(travel)for(const cue of ['TAP RIGHT →','CENTRE STICK','STEADY · 57%','HOLD · NO FLARE'])
      assert.ok(phases.has(cue),cue)
  }
})

test('Carrier qualifications use real-time controls and keep all nine starts separate from ranked missions',()=>{
  assert.equal(naval.length,3)
  for(const m of naval){
    const standard=dispatch(m,3,true)
    assert.equal(deckLesson(carrierStart(standard),standard),null)
    for(const stage of ['hook','foul','bolter']){
      const c=deckPractice(m,true,stage),first=carrierStart(c)
      assert.ok(c.deckDrill.qualification && c.deckDrill.realTime && c.practice)
      assert.equal(c.aircraft,3)
      assert.equal(first.hook,stage==='foul')
      assert.ok(first.joined && first.z<0 && !first.contact)
      first.hook=!first.hook
      first.h=0
      const retry=carrierStart(c)
      assert.equal(retry.hook,stage==='foul')
      assert.ok(retry.h>0)
    }
  }
})
test('Full speed release timing through 500 ms including the night storm final',()=>{
  const results=drills27()
  assert.equal(results.length,288)
  for(const row of results){
    assert.equal(row.pass,row.travel>0,JSON.stringify(row))
    assert.equal(row.low,1)
    assert.equal(row.cost,0)
  }
})
test('A real trap, a no-contact wave-off and a touch-and-go require separate outcomes',()=>{
  for(const m of naval)for(const stage of ['hook','foul','bolter']){
    const c=deckPractice(m,false,stage)
    for(const [delay,key,travel] of [[0,true,1],[300,false,.8],[500,true,1]]){
      const {f,report}=flyQualification(c,delay,key,travel)
      const label=JSON.stringify([m.name,stage,delay,key,report])
      assert.ok(evaluate(c,f) && report.ok,label)
      assert.equal(!!f.contact,stage!=='foul')
      assert.equal(!!f.wire,stage==='hook')
      assert.equal(f.coachRate,1)
      assert.ok(report.score>0 && report.score<=1000)
      assert.equal(report.score,report.rows.reduce((sum,row)=>sum+row[2],0))
      assert.equal(report.rows.reduce((sum,row)=>sum+row[1],0),1000)
      if(stage==='bolter')assert.ok(f.escaped28 && !f.hookAtContact)
    }
    for(const mode of ['idle',stage==='hook'?'late':'early']){
      const {f,report}=flyQualification(c,250,false,1,mode)
      assert.ok(f.done,[m.name,stage,mode].join(' '))
      assert.ok(!evaluate(c,f) && !report.ok && report.score===0)
    }
  }
})

test('Hook check traces a late release past the last wire even after water impact',()=>{
  for (const m of naval.slice(1)) {
    const c=deckPractice(m,false,'hook')
    const {f,report}=flyQualification(c,650)
    assert.ok(f.hookGate28 && f.hookAtContact && f.contact.td>95 && !report.ok)
    assert.equal(report.score,0)
    assert.ok(report.tip.includes(f.contact.td.toFixed(1)+' m'))
    assert.match(report.tip,/95 m catch limit/)
    assert.ok(report.tip.includes(f.pullReleaseMs+' ms'))
    assert.match(report.rows[1][3],/long/)
  }
})
test('Hook failure guidance distinguishes the first error from the eventual crash',()=>{
  const c=deckPractice(naval[2],false,'hook')
  const missed=flyQualification(c,650).f
  for (const [fields,detail] of [
    [{hookGate28:false},/up at 5 s/],
    [{hookAtContact:false},/raised the hook/],
    [{contact:undefined},/without touching down/],
    [{crash:'Ramp strike',contact:undefined},/stern too low/],
    [{crash:'Outside landing lane',x:-22},/Correct right/],
    [{crash:'Hard impact',contact:{...missed.contact,sink:1510}},/1510 ft/]
  ]) assert.match(qualificationReport(c,{...missed,...fields}).tip,detail)
})
