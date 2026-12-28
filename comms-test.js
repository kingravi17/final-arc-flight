import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { clearance, windCheck } from './public/comms.js'
import { dispatch, missions } from './public/missions.js'
import { start } from './public/flight.js'
import {lines36} from './public/lines36.js'
import {clipFor} from './public/voice35.js'
import {clips36} from './public/clips36.js'

test('All routine and special transmissions have real files with non-overlapping time ranges', () => {
  const prev={}, shell=readFileSync('public/sw.js','utf8')
  for (const [key,[file,start,end]] of Object.entries(clips36)) {
    assert.ok(start >= (prev[file] || 0) && end > start, key)
    assert.ok(statSync('public/' + file + '.mp3').size>5900*end,key)
    assert.ok(shell.includes('/'+file+'.mp3'),file)
    prev[file]=end
  }
  const routine=JSON.parse(readFileSync('public/comms.json','utf8').replace(/^\uFEFF/,''))
  assert.equal(Object.keys(routine).length,21)
  for(const key of Object.keys(routine))assert.ok(lines36[key],key)
  for(const [key,[role,text]] of Object.entries(lines36)){
    assert.ok(text.length>4)
    const m=clipFor(key,0), d=clipFor(key,1)
    assert.ok(m&&d,key)
    if(role==='Pilot'){
      assert.match(m[0],/^(mira36|crewAlt35)$/,key)
      assert.match(d[0],/^(dev36|crew35)$/,key)
    }else{
      assert.deepEqual(m,d)
      assert.match(m[0],/^atc36/)
    }
  }
})
test('Carrier calls follow hook and actual deck contact, without airport clearance',()=>{
  const cfg={carrier:true}, f={h:132,z:-1600,hook:true}
  assert.deepEqual(clearance(cfg,f),['deck','paddles','ball','rogerBall'])
  assert.deepEqual(clearance(cfg,{...f,circuit28:true}),['quiet'])
  assert.deepEqual(clearance(cfg,{...f,ground:true,wire:2,power:55}),['arrest','trap'])
  assert.deepEqual(clearance(cfg,{...f,ground:true,wire:2,power:0}),['arrest','trap','trapAck'])
  assert.deepEqual(clearance(cfg,{...f,bolter:true}),['missed','bolter','bolterAck'])
  assert.deepEqual(clearance(cfg,{...f,done:true}),['end'])
})
test('No device speech or legacy voice engines in active radio code',()=>{
  for (const file of ['comms.js','radio34.js','voice35.js','mayday35.js','lines36.js']){
    const source=readFileSync('public/'+file,'utf8')
    assert.doesNotMatch(source,/speechSynthesis|SpeechSynthesisUtterance|voiceschanged|pilot19|tower19/)
  }
})
test('Controlled departure, abort and enroute flight levels', () => {
  const c = dispatch(missions[0], 0, false),
    f = start(c)
  assert.deepEqual(clearance(c, f), ['takeoff', 'pReady', 'tGo', 'pGo'])
  assert.equal(clearance({ ...c, real: true }, f)[1], 'tLine')
  assert.deepEqual(clearance({ ...c, abort: true }, { ...f, abortNow: true }), [
    'abort',
    'pAbort',
    'tAbort',
  ])
  f.rolling = false
  c.route = { length: 140000, cruise: 10668 }
  c.sector = 1
  assert.equal(clearance(c, f)[1], 'tHandoff')
  c.route.length = 800000
  assert.equal(clearance(c, f)[1], 'tClimb')
  f.phase = 'DESCENT'
  assert.equal(clearance(c, f)[1], 'tDescend')
})
test('Landing clearance waits for alignment. Radio goes quiet on short final', () => {
  const c = dispatch(missions[1], 0, false),
    f = start(c)
  assert.equal(clearance(c, f)[1], 'tFinal')
  Object.assign(f, { z: -2000, h: 118, x: 165, heading: 0 })
  assert.ok(!clearance(c, f).includes('tLand'))
  f.x = 35
  assert.deepEqual(clearance(c, f), ['land', 'tLand', 'pLand'])
  f.h = 55
  assert.equal(clearance(c, f).length, 1)
  f.ground = true
  assert.equal(clearance(c, f)[1], 'tGround')
  f.done = true
  assert.equal(clearance(c, f).length, 1)
})
test('Wind check reports direction from which wind blows', () => {
  assert.equal(
    windCheck({ a: { hdg: 90 } }, { wind: 12, headwind: 0 }),
    '360° / 12 KT',
  )
  assert.equal(
    windCheck({ a: { hdg: 90 } }, { wind: -9, headwind: 0 }),
    '180° / 9 KT',
  )
  assert.equal(windCheck({ a: { hdg: 90 } }, { wind: 0, headwind: 0 }), 'CALM')
})
