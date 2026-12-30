import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from './public/three.js'
import {cells46,pack52,index52,blocks52} from './public/blocks46.js'
import {register48,registerSteps52} from './public/relief48.js'
import {surface45,surfaceSteps52} from './public/lattice45.js'
import {obstacles} from './public/collision41.js'
import {run52,streaming45} from './public/stream45.js'
import {neighbourhood46} from './public/streets46.js'

const square=(x,z,r)=>[x-r,z-r,x+r,z-r,x+r,z+r,x-r,z+r]
const wall=(x,z,top)=>[x,z,141,141,top,0,square(x,z,70),-10,[square(x,z,31)]]
function blocks(){
  const plots=[],roads=[],trees=[]
  for(let i=0;i<1400;i++){
    const x=i%35*13-217,z=100+11*Math.floor(i/35)
    plots.push(x,z,22,1,0,7,22,(i%11)/11,0)
    trees.push(x+1,z+1,1,1,0,5,10,(i%23)/23,0)
    if(i%5===0)roads.push(x,z,0,1,0,49,9,0,0)
  }
  return {plots:Float32Array.from(plots),trees:Float32Array.from(trees),roads:Float32Array.from(roads)}
}
function finish(g){
  let turns=0
  for(;;){
    const r=g.next()
    if(r.done)return [turns,r.value]
    turns++
  }
}
test('The worker transfers exact wall rings and courtyards, preserving order, heights and swept impacts',()=>{
  const raw={blocks:blocks(),obstacles:[]}
  const old=obstacles(),fresh=obstacles()
  for(let i=0;i<301;i++){
    const row=wall(i*200+.012345678,133.406891,12.27345+i)
    raw.obstacles.push(row)
    old.add(...row)
  }
  const baseline=cells46(raw.blocks)
  const before=raw.obstacles[0]
  pack52(raw)
  assert.equal(raw.obstacles,null)
  const transfer=Object.values(raw.pack52).map(a=>a.buffer)
  const result=structuredClone(raw,{transfer})
  assert.ok(transfer.every(v=>v.byteLength===0))
  const [turns,high]=finish(index52(result,fresh))
  assert.ok(turns>=4)
  assert.equal(high,312.27345)
  const [x,z]=before
  for(const u of [x,x+35,x+65,x+71,x+160]){
    assert.equal(old.roof(u,z),fresh.roof(u,z))
    const path=[{x:u,z,h:57},{x:u,z,h:-1},null]
    assert.deepEqual(fresh.sweep(...path),old.sweep(...path))
  }
  const detail=blocks52(result)
  assert.deepEqual([...detail.cells.keys()],[...baseline.cells.keys()])
  for(const [id,cell] of baseline.cells)for(const key of ['trees','roads','plots'])
    assert.deepEqual([...detail.cells.get(id)[key]],cell[key])
})
test('Terrain and infill preparation yield at bounded row counts with identical samples and collision heights',()=>{
  const m={altitude:(x,z)=>Math.cos(x*.01)*Math.sin(z*.03)*198.723}
  for(const outer of [true,false])for(const route of [true,false]){
    const args=[m,square(0,0,1290),outer,route]
    const [turns,grid]=finish(surfaceSteps52(...args))
    assert.ok(turns>=7)
    assert.deepEqual(grid,surface45(...args))
  }
  const raw=[]
  for(let i=0;i<250;i++)raw.push(i*200-50,4,i*200+50,104,28+i,-.1,4,...square(i*200,54,50))
  const data={solid:new Float32Array(raw)},base=obstacles(),next=obstacles()
  const high=register48(data,base)
  const [frames,top]=finish(registerSteps52(data,next))
  assert.equal(frames,3)
  assert.equal(top,high)
  for(let i=0;i<250;i++)assert.equal(next.roof(i*200,40),28+i)
  let rows=0
  const task=(function*(){rows++;yield;rows++;yield 'frame';rows++})()
  assert.equal(run52(task,0),false)
  assert.equal(rows,1)
  assert.equal(run52(task,Infinity),false)
  assert.equal(rows,2)
  assert.equal(run52(task,Infinity),true)
  assert.equal(rows,3)
})
test('Phone and desktop publish whole neighbourhoods without exposing partial draws or pausing cars',()=>{
  for(const phone of [false,true]){
    const camera=new T.PerspectiveCamera(55,phone?.7:1.7,.1,10000)
    const active=new Map([['city',{detail:cells46(blocks())}]])
    const c={geo:{altitude:()=>0,osm:{roads:[]}},time:'Day',a:{len:2500,country:'IN'}}
    const town=neighbourhood46(c,new T.Scene(),phone,active)
    const frame={t:1,h:120}
    camera.position.set(0,120,0)
    camera.updateMatrixWorld()
    town.refresh(frame,camera,1,1)
    const {roofs,cars}=town.instances
    const count=roofs.count,matrix=roofs.instanceMatrix.array.slice()
    assert.ok(count>0&&cars.count>0)
    const firstCar=cars.instanceMatrix.array.slice()
    camera.position.x=200
    camera.updateMatrixWorld()
    for(let j=0;j<5;j++){
      frame.t+=.016
      town.refresh(frame,camera,1,1,0)
      assert.equal(roofs.count,count)
      assert.deepEqual(roofs.instanceMatrix.array,matrix)
    }
    assert.ok(cars.instanceMatrix.array.some((x,i)=>x!==firstCar[i]))
    town.refresh(frame,camera,1,1,Number.MAX_VALUE)
    const reference=neighbourhood46(c,new T.Scene(),phone,active)
    reference.refresh(frame,camera,1,1)
    for(const k of ['roofs','panels','tanks','trellis','avenue','cars']){
      const left=town.instances[k],right=reference.instances[k]
      assert.equal(left.count,right.count,k)
      const n=left.count*16
      assert.deepEqual(left.instanceMatrix.array.subarray(0,n),right.instanceMatrix.array.subarray(0,n),k)
    }
    active.clear()
    town.refresh(frame,camera,1,2)
    for(const m of Object.values(town.instances))assert.equal(m.count,0)
  }
})
function sample(job,bitmap){
  const vertices=Float32Array.of(470,0,-470,500,20,-530,530,0,-470)
  const indices=Uint32Array.of(0,1,2),uv=Float32Array.of(0,0,.5,1,1,0)
  const normals=Float32Array.of(0,.8,.6,0,.8,.6,0,.8,.6)
  const geometry={vertices,indices,uv,normals,sections:Float32Array.of(0,3,500,10,-500,43)}
  const result={geometry,street:{vertices,indices,uv},key:job.key,obstacles:[wall(500,500,22)],
    blocks:blocks(),water:[],bitmap,roads:1}
  pack52(result)
  return result
}
test('Texture pre-upload, optional upload failure, stale jobs and disposal preserve atomic rendering and collision',async t=>{
  let worker
  function mock(name,value){
    const original=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>{if(original)Object.defineProperty(globalThis,name,original);else delete globalThis[name]})
  }
  mock('navigator',{deviceMemory:8})
  mock('document',new EventTarget())
  mock('matchMedia',()=>({matches:false}))
  mock('Worker',class {
    constructor(){worker=this}
    postMessage(job){this.job=job}
    terminate(){}
  })
  for(const mode of ['upload','fallback','missing','diversion','dispose']){
    const m={id:'TEST',lat:0,lon:0,ang:0,altitude:()=>0,survey44:{},
      twin44:{source:{extent:[-50,-50,50,50]}},others:[],osm:{roads:[],buildings:[]},detail38:{buildings:[]}}
    const c={a:{id:'TEST',len:2700,rwy:'09'},time:'Day',geo:m,online45:true}
    const scene=new T.Scene(),mapped=new T.Mesh()
    mapped.name='Mapped city TEST';scene.add(mapped)
    let warmed=0,released=0
    const engine=mode==='missing'?{}:{initTexture(){
      warmed++
      if(mode==='fallback')throw Error('Unavailable in this context')
    }}
    const d=streaming45(c,scene,mode==='upload'?'uhd':'auto',engine)
    const f={t:0,x:541,z:500,h:130,heading:0}
    const cam=new T.PerspectiveCamera(60,1.6,.1,9000)
    cam.position.set(f.x,f.h,-f.z);cam.updateMatrixWorld()
    const draw=()=>d.view46(f,cam,1)
    await d.start(f)
    for(let i=0;i<100&&!worker.job;i++)draw()
    const job=worker.job
    assert.ok(job.packed52)
    const city=()=>scene.getObjectByName('OpenStreetMap '+job.key)
    const hit=()=>m.stream45.sweep({...f,h:50},{...f,h:0},null)
    worker.onmessage({data:sample(job,{close(){released++}})})
    if(mode!=='missing'){
      for(let i=0;i<100&&!warmed;i++)draw()
      assert.equal(warmed,1)
      assert.equal(city(),undefined)
      assert.equal(hit(),undefined)
      assert.equal(d.stats.count,0)
    }
    if(mode==='diversion'){
      d.advance({...f,x:40000},true)
      draw()
      assert.equal(released,1)
      assert.equal(city(),undefined)
      assert.equal(hit(),undefined)
    }else if(mode!=='dispose'){
      for(let i=0;i<100&&!d.stats.tiles;i++)draw()
      assert.equal(d.stats.count,1)
      assert.ok(hit())
      const g=city().children[0].geometry
      const depth=city().getObjectByName('Facade depth')
      if(mode==='upload'){
        assert.equal(depth.geometry,g)
        assert.equal(depth.material.colorWrite,false)
        assert.equal(depth.material.depthWrite,true)
        assert.equal(depth.castShadow,false)
        assert.ok(depth.renderOrder<city().children[0].renderOrder)
      }else assert.equal(depth,undefined)
      assert.ok(g.index.array instanceof Uint16Array)
      assert.ok(g.attributes.normal.normalized)
      assert.ok(Math.abs(g.attributes.normal.getY(0)-.8)<.00002)
      const sphere=scene.getObjectByName('Mapped streets '+job.key).geometry.boundingSphere
      assert.ok(sphere.radius>30&&sphere.radius<45)
      assert.equal(released,0)
    }
    d.dispose()
    assert.equal(city(),undefined)
    assert.equal(released,1)
    assert.equal(m.stream45,undefined)
  }
})

test('The production worker returns a dense Hyderabad tile through the transferable protocol',async t=>{
  const {readFileSync}=await import('node:fs')
  const {boundsTile45,frame45}=await import('./public/tiles45.js')
  const {default:ports}=await import('./public/ports.js')
  const {loadSite}=await import('./public/geography.js')
  const a=ports.find(a=>a.id==='HYD'),geo=await loadSite(a)
  const frame=frame45(geo),tx=11761,ty=7388,key=tx+'-'+ty
  const corners=boundsTile45(frame,tx,ty)
  const grid=surface45(geo,corners,true)
  const job={frame,tx,ty,key,corners,grid,id:'HYD',near:true,city47:true,
    packed52:true,relief48:true,phone:false,strip:square(0,0,95),
    fx:(corners[0]+corners[4])/2,fz:(corners[1]+corners[5])/2,
    runways:[[a.rwy,0,0,0,a.len,50]],options:{outer:true}}
  let message
  const prev=globalThis.self,fetch=globalThis.fetch
  t.after(()=>{globalThis.fetch=fetch;if(prev===undefined)delete globalThis.self;else globalThis.self=prev})
  globalThis.fetch=async url=>{
    assert.equal(url.href,new URL('./public/v45-'+key+'.bin',import.meta.url).href)
    return new Response(readFileSync(url))
  }
  globalThis.self={postMessage(result,transfer){
    message=structuredClone(result,{transfer})
  }}
  await import('./public/cityWorker45.js')
  await self.onmessage({data:job})
  assert.equal(message.error,undefined)
  assert.equal(message.key,key)
  assert.equal(message.obstacles,null)
  assert.ok(message.count52>3000)
  assert.ok(message.district48.metrics[0]>1400)
  assert.ok(message.geometry.normals instanceof Int16Array)
  assert.ok(message.district48.sphere52[3]>0)
  const detail=blocks52(message)
  assert.ok(detail.cells.size>50)
  const index=obstacles()
  const [ticks,ceil]=finish(index52(message,index))
  assert.ok(ticks>40&&Number.isFinite(ceil))
})
