import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { missions } from './public/missions.js'
import { stickResponse, keyResponse, briefingDiagram, levelDescription } from './public/academy20.js'
test('Each stick profile is symmetric, monotonic and keeps full roll and pitch available',()=>{
  for(const mode of ['fine','standard','direct']){
    let former=0
    for(let i=0;i<=150;i++){
      const val=stickResponse(i/100,mode)
      assert.ok(val>=former && val<=1)
      assert.ok(stickResponse(-i/100,mode)===-val)
      if(i<=7) assert.equal(val,0)
      if(i>=100) assert.ok(val>.9999)
      former=val
    }
  }
  assert.ok(stickResponse(.4,'fine')<stickResponse(.4))
  assert.ok(stickResponse(.4)<stickResponse(.4,'direct'))
  for(const sign of [-1,0,1]){
    assert.equal(keyResponse(sign,true),.38*sign)
    assert.equal(keyResponse(sign,false),sign)
  }
})
test('All mission summaries have a time and skill and use their own gate and landing limits',()=>{
  for(const m of missions){
    const d=levelDescription(m)
    assert.ok(d.duration && d.skill && d.constraint)
    const guide=briefingDiagram(m)
    assert.doesNotMatch(guide,/undefined|NaN/)
    if(m.options.zone){
      assert.equal(guide,'')
      assert.ok(d.constraint.includes('±'+m.options.zone.width+' m'))
    }else assert.ok(guide.includes('briefMap20'))
    if(m.options.gates){
      assert.equal(guide.match(/<circle/g)?.length,3)
      assert.ok(guide.includes(m.options.gates[0].radius+' m'))
    }
  }
})
test('Kaggle maps are byte-identical to the signed-in GPU run',()=>{
  const m=JSON.parse(readFileSync('graphics/render20.json'))
  assert.deepEqual(Object.keys(m.files).sort(),['rooftops20.webp','woodland20.webp'])
  for(const [name,file] of Object.entries(m.files)){
    const data=readFileSync('public/'+name)
    assert.equal(createHash('sha256').update(data).digest('hex'),file.sha256)
    assert.equal(data.length,file.bytes)
  }
})
test('Offline install includes control trainer, apron vehicles, UI fonts, app and flight scripts',()=>{
  const cache=readFileSync('public/sw.js','utf8')
  for (const name of ['academy20.js','ramp20.js','launch20.css','inter.woff2','space-grotesk.woff2','app.js','controls.js']){
    assert.ok(cache.includes("'/"+name+"'"))
    assert.ok(readFileSync('public/'+name).length>0)
  }
})

import { climbReadout } from './public/medals.js'
test('Climb separates a missed peak limit from current pitch and keeps gust direction visible', () => {
  const f = {attitude:10.4, pitch:3, peakPitch:18.3}
  assert.deepEqual(climbReadout(f, 'WIND CALM'),
    {lost:true, phase:'PEAK 18.3° > 14°', secondary:'PITCH 10.4°'})
  assert.equal(climbReadout(f, 'WIND → 21 KT').secondary, 'PITCH 10.4° · → 21')
  assert.deepEqual(climbReadout({...f, peakPitch:14.04}, 'WIND CALM'),
    {lost:false, phase:'PITCH 10.4° / 14°', secondary:'WIND CALM'})
  assert.ok(climbReadout({...f, peakPitch:14.06}, 'WIND CALM').lost)
})

import { pilotCopy, missionFocus } from './public/academy20.js'
import { goldGoal } from './public/medals.js'
test('Touch briefings, including the optional gold hint, teach touch controls',()=>{
  for(const m of missions){
    for(const t of [m.tip, goldGoal(m)]) {
      assert.equal(pilotCopy(t,false),t)
      assert.doesNotMatch(pilotCopy(t,true),/\b(W|S|G|Space)\b|hold ↓|press G/)
    }
  }
  assert.match(pilotCopy(goldGoal(missions[0]),true),/throttle slider/)
})
test('First screen explains the largest lost component regardless of its scoring order',()=>{
  const items=[{name:'Tracking',earned:300,max:300},{name:'Liftoff',earned:280,max:280},
    {name:'Alignment',earned:180,max:180},{name:'Speed at 500 ft',earned:0,max:120,detail:'184 kt'},
    {name:'Peak pitch',earned:120,max:120}]
  assert.deepEqual(missionFocus(items),{name:'Speed at 500 ft',detail:'184 kt',lost:120})
  assert.equal(items[0].name,'Tracking')
  assert.equal(missionFocus(items.slice(0,3)),null)
  assert.equal(missionFocus([{...items[0],earned:130},...items]).name,'Tracking')
})
