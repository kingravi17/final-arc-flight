import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {meter,pixelBudget} from './public/performance15.js'
import {materialTier50,sheetName50} from './public/surface15.js'
import {makeLens} from './public/lens16.js'

test('Adaptive 4K keeps exact presentation while GPU load reduces shading resolution',()=>{
  const clock=meter('balanced')
  let ms=0
  function sample(hz,n){ while(n-->0)clock.sample(ms+=1000/hz) }
  const size=()=>pixelBudget(3840,2160,1,clock.quality,false,clock.mode,false)
  const original=size()
  assert.equal(clock.mode,'balanced')
  assert.equal(original.display,1)
  assert.ok(original.world<1)
  sample(60,22)
  clock.sample(ms+=180)
  sample(60,6)
  assert.equal(size().world,original.world)
  sample(30,135)
  assert.ok(size().world<original.world)
  assert.equal(size().display,original.display)
  assert.equal(clock.fps,30)
  assert.ok(clock.quality>=.55)
  const slow=size()
  sample(60,380)
  assert.ok(size().world>slow.world)
  assert.equal(clock.fps,60)
  clock.select('uhd')
  sample(12,65)
  assert.deepEqual(size(),{display:1,world:1})
  assert.equal(clock.fps,12)
})
test('Adaptive presents within UHD bounds and respects portable device budgets',()=>{
  for(const [w,h] of [[1280,720],[2160,3840],[5120,1440],[2560,1600],[1366,768]]){
    const {display,world}=pixelBudget(w,h,2,1,true,'balanced',false)
    assert.ok(display>=world&&Math.max(w,h)*display<=3840.1&&Math.min(w,h)*display<=2160.1)
    assert.ok(world*world*w*h<=2073601)
  }
  for(const [w,h] of [[844,390],[375,812],[1024,768]]){
    const a=pixelBudget(w,h,3,1,true,'balanced',true)
    assert.deepEqual(a,pixelBudget(w,h,3,1,true,'auto',true))
    assert.ok(a.world*a.world*w*h<=600001)
  }
})
test('4K sources remain opt-in, independently of dynamic screen scale',()=>{
  const challenge={}
  for(const mode of ['balanced','auto','uhd','eco']){
    materialTier50(challenge,mode)
    assert.equal(sheetName50(challenge,'land50'),['balanced','uhd'].includes(mode)?'land50-4':'land50')
  }
})
test('Presentation targets reuse storage and dispose on size, depth or mission changes',()=>{
  let submitted=0,freed=0
  const renderer={extensions:{has:()=>false},render:()=>{submitted++}}
  const lens=makeLens(renderer)
  const a=lens.presentation(1280,720)
  const target=a.target
  assert.equal(lens.presentation(1280,720).target,target)
  a.present()
  assert.equal(submitted,1)
  target.addEventListener('dispose',()=>freed++)
  const deck=lens.presentation(1280,720,true).target
  assert.notEqual(deck,target)
  assert.ok(deck.depthBuffer)
  deck.addEventListener('dispose',()=>freed++)
  lens.presentation(960,540,true).target.addEventListener('dispose',()=>freed++)
  lens.release()
  assert.equal(freed,3)
})
test('Service worker includes module dependencies and caches the selected alloy sheet on demand',()=>{
  const worker=readFileSync('public/sw.js','utf8')
  for(const module of ['aircraft51','architecture51','geography51']) assert.ok(worker.includes("'/" + module + ".js'"))
  assert.doesNotMatch(worker,/'\/alloy51(-[14])?\.webp'/)
  assert.equal(worker.match(/\|alloy51\)/g)?.length,2)
  for(const tier of ['','-1','-4'])assert.equal(readFileSync('public/alloy51'+tier+'.webp').toString('ascii',8,12),'WEBP')
})
