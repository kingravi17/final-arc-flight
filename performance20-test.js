import test from 'node:test'
import assert from 'node:assert/strict'
import { releaseScene, settleFrame } from './public/render.js'
import { patchRows, patchGrid, grove } from './public/relief.js'
import * as T from './public/three.js'

test('The 145 by 145 terminal tile yields after bounded sample batches without changing heights, shading or seams', () => {
  let count = 0
  const sample = (x,z) => {
    count++
    return Math.sin(x / 500) * Math.cos(z / 300) * 450
  }
  const args = [24000, -130000, 24000, 12, true, sample, false, 12]
  const rows = patchRows(...args)
  let result, calls = 0
  do {
    const start = count
    result = rows.next()
    assert.ok(count - start <= 400)
    calls++
  } while (!result.done)
  assert.ok(calls > 60)
  const mesh = patchGrid(...args)
  for (const key of ['normal','uv','position'])
    assert.deepEqual(result.value.attributes[key].array, mesh.attributes[key].array)
  assert.deepEqual(result.value.index.array, mesh.index.array)
  assert.deepEqual(result.value.boundingSphere, mesh.boundingSphere)
})

test('Streaming tree batches preserve orientation, scale, tint and bounds across repeated turns', () => {
  const tile = {x:2800,z:-1060}
  const geo = {altitude:(x,z)=>x*0.7-z*0.5, ground:()=>0}
  const crown = [new T.BoxGeometry(), new T.MeshBasicMaterial()]
  const trees = grove(tile,geo,crown,false)
  assert.equal(trees.count, 1024)
  const first = trees.instanceMatrix.array.slice()
  const matrix = new T.Matrix4(), point = new T.Vector3()
  for(let i=0;i<trees.count;i++) {
    trees.getMatrixAt(i,matrix)
    const a=matrix.elements
    assert.equal(a[15], 1)
    assert.ok(Math.abs(Math.hypot(a[0],a[2])/a[5]-.93)<1e-6)
    assert.ok(matrix.determinant()>0)
    assert.ok(trees.boundingSphere.containsPoint(point.setFromMatrixPosition(matrix)))
  }
  assert.equal(grove(tile,{...geo,ground:()=>7},crown,true),undefined)
  assert.deepEqual(first,grove(tile,geo,crown,false).instanceMatrix.array)
  assert.deepEqual(first,trees.instanceMatrix.array)
})

test('Flight preparation polls an unsignalled GPU fence without blocking and releases it once', async () => {
  const queue = []
  let flushed=0, freed=0, ready=false
  const gl={
    SYNC_GPU_COMMANDS_COMPLETE:1, TIMEOUT_EXPIRED:2,
    fenceSync:()=>({}), flush:()=>flushed++, isContextLost:()=>false,
    clientWaitSync:(sync,flags,timeout)=>{
      assert.equal(flags,0)
      assert.equal(timeout,0)
      return ready?3:2
    },
    deleteSync:()=>freed++,
  }
  const warm = settleFrame(gl,fn=>queue.push(fn))
  queue.shift()()
  assert.equal(freed,0)
  assert.equal(flushed,1)
  ready=true
  queue.shift()()
  await warm
  assert.equal(freed,1)
  assert.equal(queue.length,0)
  await settleFrame({},fn=>fn())
})

test('Sector teardown disposes shared aircraft and water resources just once', () => {
  let count=0
  const make = () => ({dispose(){count++}})
  const geometry=make(), map=make(), bumpMap=make()
  const material={...make(), map, bumpMap, userData:{}}
  const mesh={geometry,material}
  releaseScene({traverse:fn=>{
    fn(mesh)
    fn({geometry,material:[material, material],isInstancedMesh:true,...make()})
  }})
  assert.equal(count,5)
})

import { meter, pixelBudget, renderScale, frameSummary } from './public/performance15.js'
test('Mobile Auto saves world pixels while preserving the cockpit buffer under load', () => {
  for(const [w,h] of [[390,844],[844,390],[320,568],[768,1024],[1024,768]]){
    const normal = pixelBudget(w,h,3,1,true,'auto',true)
    const loaded = pixelBudget(w,h,3,.64,true,'auto',true)
    assert.ok(normal.world < normal.display)
    assert.ok(loaded.world < normal.world)
    assert.equal(normal.display,loaded.display)
    assert.ok(normal.world**2*w*h <= 680001)
    assert.ok(normal.display**2*w*h <= 1220001)
    assert.ok(normal.display >= 1)
    for(const preset of ['high','cinema','eco']){
      const quality=meter(preset).quality
      const scale=renderScale(w,h,3,quality,preset!=='eco')
      assert.deepEqual(pixelBudget(w,h,3,quality,true,preset,true),{display:scale,world:scale})
    }
    const scale=renderScale(w,h,3,1,true)
    assert.deepEqual(pixelBudget(w,h,3,1,true,'auto',false),{display:scale,world:scale})
  }
})
test('Frame summaries include all measured intervals, even long stalls',()=>{
  const x=Array(19).fill(10).concat(210)
  assert.deepEqual(frameSummary(x),{frames:20,fps:50,p95:10,worst:210,stalls:1})
  assert.equal(frameSummary([]),null)
  const sampler=meter('auto')
  for(let i=0;i<=90;i++)sampler.sample(i*1000/30)
  assert.equal(sampler.stats.fps,30)
  assert.equal(sampler.stats.frames,90)
  sampler.reset()
  assert.equal(sampler.stats,null)
})
test('A late callback and short catch-up at a stable 30 Hz do not blur the display', () => {
  const m = meter('auto')
  for(let i=0;i<182;i++)m.sample(i*1000/30+(i%30===25?3.5:0))
  assert.equal(m.quality,1)
  assert.equal(m.fps,30)
  let t=182*1000/30
  for(let i=0;i<90;i++)m.sample(t+=i%2===0?23:44)
  assert.ok(m.quality<1)
  for(let i=0;i<700;i++)m.sample(t+=1000/30)
  assert.equal(m.quality,1)
})

import { refreshDepth } from './public/light16.js'
test('Cockpit shadow reuse expires on time, movement, replay seek, and near-ground traffic',()=>{
  const frame={x:22,z:15,t:6}
  assert.ok(refreshDepth(null,6,22,15,145))
  assert.ok(!refreshDepth(frame,6.09,22,21,145))
  assert.ok(refreshDepth(frame,6.09,22,21,22))
  assert.ok(refreshDepth(frame,6.02,22,25,145))
  assert.ok(refreshDepth(frame,6.126,22,15,145))
  assert.ok(refreshDepth(frame,1,22,15,145))
  const q=pixelBudget(390,844,3,1,true,'auto',true)
  assert.equal(q.display,1.52)
  assert.ok(q.world>=1 && q.world**2*390*844<430000)
})
