import {width44} from './public/runways44.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {daily,start,step,grade,measure} from './public/flight.js'
import {landingFocus,replayMarker,replayMarkers,flightReview} from './public/coach.js'

const c=daily('2026-12-26')
function approach(push, offset = 0){
  const f=start(c), tape=[]
  f.x += offset
  for(let i=0; i<120*60&&!f.done; i++){
    const x=0, y=i>=36 && i<36+push*60?-1:0
    f.stickX=x
    f.stickY=y
    step(f,c,{x,y,throttle:f.ground?0:48,gear:1,flaps:1,brake:f.ground&&f.z>650},1/60)
    if(i%2||f.done)tape.push({...f})
  }
  assert.equal(f.done,true)
  return tape
}
function checkLead(tape,marker) {
  const seconds=tape[marker.index].t-tape[marker.startIndex].t
  assert.ok(seconds >=2.49 && seconds<=2.54)
  assert.deepEqual(marker,replayMarker(c,tape))
  const list=replayMarkers(c,tape)
  assert.ok(list.some(m=>m.index===marker.index && m.label===marker.label))
  if(tape.at(-1).crash)assert.ok(list.some(m=>m.label==='Impact' && m.index===tape.length-1))
}
test('The 16 s Mumbai push identifies a left miss and earlier steering opportunity',()=>{
  // With wind taper on short final the same push now reaches the runway.
  // Offset the starting track to continue probing a genuine lateral miss.
  const tape=approach(16,-20-(width44(c.a)-50)/2), f=tape.at(-1)
  assert.equal(f.crash,'Off runway')
  const m=landingFocus(c,tape)
  assert.ok(f.x < -width44(c.a)/2)
  assert.equal(m.fact,Math.round(-f.x)+' m left')
  assert.equal(m.label,'Line up')
  assert.equal(m.action,'Bank right earlier.')
  assert.ok(tape[m.index].z < -2900)
  assert.match(flightReview(c,f,tape,m),/left of centre/)
  checkLead(tape,m)
})
test('A 20 s push marks the sustained low glide, without advising a change to an already on-target final speed',()=>{
  const tape=approach(20), f=tape.at(-1)
  const m=landingFocus(c,tape)
  assert.ok(f.z < -15 && f.z > -40)
  assert.equal(m.fact,Math.round(-f.z)+' m short')
  assert.equal(m.label,'Glide low')
  assert.equal(m.action,'Ease the push earlier.')
  assert.ok(tape[m.index].z < -4100)
  assert.match(m.detail,/4\.2 km out at 145 kt/)
  assert.doesNotMatch(flightReview(c,f,tape,m),/Hold 140|Recover 140|NaN|undefined/)
  checkLead(tape,m)
})
test('Successful daily approach retains its touchdown marker and score while reviewing',()=>{
  const tape=approach(0),f=tape.at(-1)
  const before=grade(c,measure(f))
  assert.ok(before.score>0)
  const m=landingFocus(c,tape)
  checkLead(tape,m)
  assert.ok(replayMarkers(c,tape).some(m=>m.label==='Touchdown'))
  assert.deepEqual(grade(c,measure(f)),before)
  assert.equal(landingFocus({...c,mission:{index:4}},tape),null)
  assert.equal(landingFocus({...c,sortie:{id:'glide'}},tape),null)
  assert.equal(landingFocus(c,[]),null)
})
test('A brief PAPI change and a recovered descent do not hide a later sustained error',()=>{
  const tape=Array.from({length:450},(_,i)=>{
    const z=-2150+i*4
    const low=i<9 || (i>=90&&i<130)||i>=300
    return {t:i/30,x:3,z,h:(300-z)*.0524-(low?15:0),v:low?121:140,vs:-3}
  })
  Object.assign(tape.at(-1),{done:true,crash:'Water impact',h:0})
  const m=landingFocus(c,tape)
  assert.equal(m.index,300)
  assert.equal(m.action,'Add power sooner.')
  checkLead(tape,m)
})

