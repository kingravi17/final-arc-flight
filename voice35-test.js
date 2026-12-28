import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {distressSequence, approach35, sayRunway} from './public/mayday35.js'
import {clips35} from './public/clips35.js'
import {clipFor,captainFor,chooseCaptain,play35} from './public/voice35.js'

test('both captains have a distinct clip for every recorded pilot line and share the tower',()=>{
  const shell=readFileSync('public/sw.js','utf8'), end={}
  for(const [k,[file,t,u]] of Object.entries(clips35)){
    assert.ok(u>t && t>=(end[file]||0),k)
    end[file]=u
    assert.ok(shell.includes('/'+file+'.mp3'))
    assert.ok(statSync('public/'+file+'.mp3').size>u*5900)
    if(k.endsWith('Alt'))continue
    if(file==='tower35')assert.deepEqual(clipFor(k,0),clipFor(k,1))
    else assert.notEqual(clipFor(k,0)[0],clipFor(k,1)[0],k)
  }
  assert.equal(clipFor('pCheck',0)[0],'crewAlt35')
  assert.equal(clipFor('pCheck',1)[0],'crew35')
  assert.equal(Object.keys(end).length,5)
  assert.equal(clipFor('distress',0)[0],'pilotAlt35')
  assert.equal(clipFor('distress',1)[0],'pilot35')
})

test('captain choice survives a mission change without overriding an explicit selection',()=>{
  chooseCaptain(1)
  assert.equal(captainFor({sortie:{id:'glide'}}),1)
  assert.equal(captainFor({captain:0}),0)
  chooseCaptain(0)
  assert.equal(captainFor({}),0)
})

test('Mayday and clearance never wait for gear and rescue requires touchdown',()=>{
  const next=distressSequence({sortie:{id:'glide'}})
  for(const gear of [0,.4,1]){
    const seen=new Set(),f={h:120,gear}
    for(const expected of ['mayday','ack','steer','priority','readback']){
      const [id,[,words,key]]=next(f,seen)
      assert.equal(id,expected)
      assert.ok(clips35[key])
      if(id==='mayday')assert.match(words,/Both engines out/)
      if(id==='steer')assert.match(words,/one seven nine.*one eight/)
      if(id==='priority')assert.match(words,/All runways available/)
      seen.add(id)
    }
    assert.equal(next(f,seen),undefined)
    assert.equal(next({...f,h:50},new Set()),undefined)
    assert.equal(next({...f,contact:true},new Set()),undefined)
    f.ground=true
    assert.equal(next(f,seen)[0],'ground')
    seen.add('ground')
    assert.equal(next(f,seen),undefined)
    assert.equal(next({...f,brakePressure:.5},seen)[0],'braking')
    assert.equal(next({...f,done:true},seen),undefined)
  }
})

test('other airport headings do not reuse the Malé clearance recording',()=>{
  const a={rwy:'02L',hdg:23}
  assert.equal(sayRunway(a),'zero two left')
  const [,line,clip]=approach35(a)[3]
  assert.match(line,/zero two three.*zero two left/)
  assert.equal(clip,null)
  assert.equal(approach35({rwy:'18',hdg:180})[3][2],null)
})

test('engine failure follows the actual side only after liftoff and never on a rejected roll',()=>{
  const next=distressSequence({sortie:{id:'engine'}}), s=new Set()
  assert.equal(next({},s),undefined)
  const f={engineAt32:0,h:34}
  assert.equal(next({...f,rolling:true},s),undefined)
  assert.equal(next({...f,rejectAt32:0},s),undefined)
  assert.equal(next(f,s)[1][2],'left')
  assert.equal(next({...f,rightOut32:true},s)[1][2],'right')
  s.add('failedEngine')
  assert.equal(next(f,s)[1][2],'climb')
  assert.equal(next({...f,h:155},s),undefined)
})

test('cancelling before the audio download finishes cannot leak an old pilot into the next briefing',async t=>{
  let resolve
  const pending=new Promise(r=>{resolve=r})
  t.mock.method(globalThis,'fetch',async()=>pending)
  let started=false
  const ctx={state:'running',decodeAudioData:async()=>({duration:90}),createBufferSource(){started=true}}
  const line=play35(ctx,'distress',1)
  line.stop()
  resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(12)})
  await new Promise(r=>setImmediate(r))
  assert.equal(started,false)
  assert.equal(line.active,false)
})
