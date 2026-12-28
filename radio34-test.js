import test from 'node:test'
import assert from 'node:assert/strict'
import {briefLines, missionEvent} from './public/radio34.js'
import {clipFor} from './public/voice35.js'
import {flightComms} from './public/comms.js'

const call = (id, f, check32 = false) =>
  missionEvent({sortie:{id},check32},Object.freeze(f))

test('Each special briefing is an exchange, including Mayday, traffic and rescue arrangements', () => {
  for(const id of ['glide','wave','tower','reject','drop','scan','turn','gear','engine','brakes','flaps','reserve']) {
    const lines=briefLines(id)
    assert.ok(lines.length>=3 && lines.length<=6, id)
    assert.ok(lines.some(([speaker])=>speaker==='Pilot'))
    assert.ok(lines.some(([speaker])=>speaker==='Tower'||speaker==='Control'))
    for(const [,text] of lines) assert.ok(text.length<=115)
  }
  const glide=briefLines('glide').map(([,text])=>text).join(' ')
  assert.match(glide,/Mayday, Mayday, Mayday.*Both engines out.*Unable to maintain altitude.*Mayday acknowledged.*heading one seven nine.*cleared to land.*All runways available.*traffic holding.*rescue/i)
  assert.deepEqual(briefLines('unknown'),[])
})

test('An airborne go-around needs an actual tower call. A planned touch and go needs settled wheels.', () => {
  const final = {gear:1, t:12, h:112, power:48, vs:-3.6}
  for(const id of ['reject','tower','wave']) {
    assert.equal(call(id,{...final,gear:0})[0],'gear')
    assert.doesNotMatch(call(id, final)[1][1], /go around|power now/i)
  }
  assert.equal(call('tower', {...final,t:34})[0],'traffic')
  assert.equal(call('wave',{...final,passed:1})[0],'go')
  assert.equal(call('tower',{...final,call34:12})[0],'go')
  assert.equal(call('tower',{...final,call34:12,response34:2,power:100,vs:-1})[0],'go')
  assert.equal(call('tower',{...final,call34:12,response34:2,power:100,vs:2})[0],'climb')
  assert.equal(call('reject',{...final,call34:12,rolling:true})[0],'touch')
  assert.equal(call('reject',{...final,call34:12,rolling:false,liftoff:true,vs:5,power:95})[0],'climb')
  assert.equal(call('reject',{...final,call34:12,done:true}),undefined)
  assert.equal(call('reject',{...final,call34:12,rolling:false}),undefined)
})

test('Emergency transmissions describe only detected faults and confirmed actions', () => {
  const f={gear:0,h:120,t:1}
  assert.equal(call('engine',{rolling:true,power:100}, true),undefined)
  assert.equal(call('engine',{rejectAt32:10})[0],'abort')
  assert.equal(call('engine',{rejectAt32:10,rejectDelay32:.8})[0],'stopping')
  assert.match(call('engine',{engineAt32:10,rightOut32:true})[1][1], /Right engine/)
  assert.match(call('engine',{engineAt32:10,rightOut32:false})[1][1], /Left engine/)
  assert.equal(call('glide',f)[0],'mayday')
  assert.equal(call('glide',{...f,gear:1})[0],'mayday')
  assert.equal(call('glide',{...f,h:17}),undefined)
  assert.equal(call('gear',{...f,gearJam32:true})[0],'jam')
  assert.equal(call('gear',{...f,reset32:true})[0],'reset')
  assert.equal(call('gear',{...f,gear:1})[0],'locked')
  assert.equal(call('flaps',{...f,flapJam33:true})[0],'flapsJammed')
  assert.equal(call('reserve',{ground:true,revOn:true,v:82})[0],'reverse')
  assert.equal(call('reserve',{ground:true,stow33:60,revOn:false})[0],'stow')
  assert.equal(call('brakes',{ground:true,grip32:.13})[0],'lock')
  assert.equal(call('scan',{passed:2})[0],'site2')
  assert.equal(call('drop',{package26:{}})[0],'released')
})

test('Each briefing line is recorded for the selected captain or a shared controller',()=>{
  for(const id of ['energy','glide','wave','tower','reject','drop','scan','turn','gear','engine','brakes','flaps','reserve']){
    for(const [role,text,key] of briefLines(id)){
      assert.ok(clipFor(key,0)&&clipFor(key,1),id+' '+text)
      assert.equal(clipFor(key,0)[0]!==clipFor(key,1)[0], role==='Pilot',id+' '+key)
    }
  }
})

function radioFixture(t, options={}) {
  const prefs = new Map(Object.entries(options))
  let strip, clock = 100
  function stub(name,value) {
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>old ? Object.defineProperty(globalThis,name,old) : delete globalThis[name])
  }
  stub('document',{hidden:false,createElement:()=>({
    children:[],classList:{toggle(){}},setAttribute(){},append(...items){this.children.push(...items)},
    remove(){this.removed=true},
  })})
  stub('localStorage',{getItem:key=>prefs.get(key)})
  stub('performance',{now:()=>clock})
  // Stall the download so this synchronous test can check cancellation
  // even before the first sample is available to Web Audio.
  stub('fetch',()=>new Promise(()=>{}))
  const game = {querySelector:()=>({after:c=>{strip=c}})}
  const radio = flightComms({a:{id:'BOM'},sortie:{id:'tower'}},game)
  return {radio,strip,tick(f,warning='',audio=true){
    clock+=450
    radio.tick(audio?{state:'running',currentTime:clock/1000,decodeAudioData(){}}:null, {t:clock/1000,...f}, warning,1)
  }}
}
test('Radio never blocks steering. Calls interrupt an obsolete line and yield to safety warnings.', t=>{
  const a=radioFixture(t)
  a.tick({gear:0})
  a.tick({gear:0})
  assert.equal(a.radio.speaking,true)
  assert.equal(a.strip.children[0].textContent,'Mira')
  const go={gear:1,call34:1.4,vs:-2}
  a.tick(go)
  assert.equal(a.radio.speaking,true)
  assert.match(a.strip.children[1].textContent,/Go around/)
  assert.equal(a.strip.children[0].textContent,'Tower')
  a.radio.readback()
  assert.equal(a.radio.speaking,false)
  a.tick(go)
  assert.equal(a.strip.hidden,true)
  a.tick({...go,response34:.6,vs:3})
  assert.equal(a.radio.speaking,true)
  a.tick({...go,response34:.6,vs:3},'STALL')
  assert.equal(a.radio.speaking,false)
  assert.equal(a.strip.hidden,true)
  a.radio.destroy()
  assert.equal(a.strip.removed,true)
})
test('Critical call captions are immediate even when the voice channel is occupied', t=>{
  const a=radioFixture(t)
  const go={gear:1,call34:1.4}
  a.tick(go,'SINK RATE')
  assert.match(a.strip.children[1].textContent,/Go around/)
  assert.equal(a.radio.speaking,false)
  a.tick(go)
  assert.equal(a.radio.speaking,true)
  a.tick({done:true})
  assert.equal(a.radio.speaking,false)
  assert.equal(a.strip.hidden,true)
})
test('Muted flight voices retain visual captions, even without an audio context', t=>{
  const a=radioFixture(t,{'arc-missionVoice':'off'})
  a.tick({gear:0})
  assert.equal(a.radio.speaking,false)
  assert.equal(a.strip.hidden,false)
  a.tick({gear:1,call34:1},'',false)
  assert.match(a.strip.children[1].textContent,/Go around/)
})
test('Radio off produces no optional transmissions or captions', t=>{
  const a=radioFixture(t,{'arc-atc':'off'})
  a.tick({gear:1,call34:1})
  assert.equal(a.radio.speaking,false)
  assert.equal(a.strip.hidden,true)
})
