import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from './public/three.js'
import ports from './public/ports.js'
import {loadSite} from './public/geography.js'
import {merge44} from './public/twin44.js'
import {surface45} from './public/lattice45.js'
import {streets,compactStreet53} from './public/streetMesh45.js'
import {frame45,boundsTile45} from './public/tiles45.js'
import {entry50,path50} from './public/leh50.js'
import {streaming45,approachTiles50,wanted45} from './public/stream45.js'
import {hudFields53} from './public/assist.js'

const airport=ports.find(a=>a.id==='IXL')
const site=async()=>merge44(await loadSite(airport),
  JSON.parse(readFileSync(new URL('./public/twin44-IXL.json',import.meta.url))))

test('Valley entry prepares both near districts before flight and covers every section until the bend',async()=>{
  const m=await site(),frame=frame45(m)
  const [l,b,r,t]=m.twin44.source.extent, clip=[l,b,r,b,r,t,l,t]
  const reg=m.survey44.registration
  for(let i=0;i<8&&reg;i+=2){
    const x=clip[i]-reg.x,z=clip[i+1]-reg.z
    clip[i]=x*reg.cos-z*reg.sin
    clip[i+1]=z*reg.cos+x*reg.sin
  }
  for(const phone of [true,false]){
    const initial={...entry50,heading:33}
    const now=wanted45(frame,initial,clip,phone)
    const original=structuredClone(now)
    const plan=approachTiles50(now,frame,initial,clip,phone,true)
    assert.deepEqual(now,original)
    assert.equal(plan.length,phone?6:8)
    assert.equal(plan.filter(q=>q.near).length,2)
    assert.deepEqual(plan.slice(0,now.length).map(q=>q.key),now.map(q=>q.key))
    const loaded=new Map(plan.map(q=>[q.key,q]))
    assert.equal(loaded.size,plan.length)
    for(let z=initial.z;z<=-4700;z+=47){
      const f={...path50(z),heading:33}
      const required=approachTiles50(wanted45(frame,f,clip,phone),frame,f,clip,phone)
      for(const q of required)assert.ok(loaded.has(q.key)&&(!q.near||loaded.get(q.key).near),q.key)
    }
    assert.equal(approachTiles50(now,frame,{...initial,x:5000},clip,phone,true),now)
  }
})

test('Preflight stages the full bend within the existing district cap. Data saver and diversion retain normal loading',async t=>{
  const m=await site()
  const c={a:airport,time:'Day',practice:true,leh50:'guided',geo:m}
  const frame=frame45(m)
  const start={...entry50,heading:33,t:0}
  const jobs=[],warm=[],closed=[],deferred=[]
  let withhold=false
  function mock(name,value){
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name])
  }
  const connection={saveData:false}
  mock('navigator',{connection,deviceMemory:4})
  mock('document',new EventTarget())
  mock('matchMedia',()=>({matches:true}))
  mock('Image',class {set src(v){queueMicrotask(()=>this.onerror?.())}})
  mock('Worker',class {
    postMessage(job){
      jobs.push(job)
      const deliver=withhold?fn=>deferred.push(fn):queueMicrotask
      deliver(()=>this.onmessage({data:{key:job.key,roads:0,water:[],obstacles:[],
        street:{vertices:Float32Array.of(1,2,3,4,5,6,7,8,9),indices:Uint16Array.of(0,1,2),
          uv:Float32Array.of(0,0,.5,.5,1,1)},
        bitmap:{key:job.key,close(){closed.push(job.key)}}}}))
    }
    terminate(){}
  })
  function setup(){
    const scene=new T.Scene(),mapped=new T.Mesh()
    mapped.name='Mapped city '+m.id
    scene.add(mapped)
    return streaming45(c,scene,'auto',{initTexture(tex){warm.push(tex.image.key)}})
  }
  const d=setup()
  try{
    await d.start(start)
    assert.equal(d.stats.failed,0)
    assert.equal(d.stats.tiles,6)
    assert.equal(jobs.length,6)
    assert.deepEqual(warm,jobs.map(j=>j.key))
    assert.equal(jobs.filter(j=>j.near).length,2)
    for(let z=entry50.z;z<-4700;z+=90)d.advance({...path50(z),heading:33})
    assert.equal(d.stats.tiles,6)
    assert.equal(closed.length,0)
    assert.equal(jobs.length,6)
    d.advance({...start,x:65000},true)
    assert.equal(d.stats.tiles,0)
    assert.equal(closed.length,6)
  }finally{d.dispose()}
  withhold=true
  // Emulate a stalled worker without sleeping for the real timeout.
  const nativeTimer=globalThis.setTimeout
  let trigger
  mock('setTimeout',(fn,ms,...args)=>{
    if(ms===850){trigger=fn;return}
    return nativeTimer(fn,ms,...args)
  })
  const late=setup(),camera=new T.PerspectiveCamera(60,1,.1,9000)
  const frameTick=()=>late.view46(start,camera,1)
  try{
    const wait=late.start(start)
    for(let i=0;i<120&&!trigger;i++)await new Promise(r=>nativeTimer(r,1))
    assert.equal(typeof trigger,'function')
    trigger()
    await wait
    assert.equal(late.stats.tiles,0)
    frameTick() // prepareFlight draws the starting pose once before motion.
    late.advance({...path50(entry50.z+400),heading:33})
    for(let k=0;k<6;k++){
      for(let i=0;i<100&&!deferred.length;i++){
        frameTick()
        await new Promise(r=>nativeTimer(r,2))
      }
      assert.equal(deferred.length,1)
      deferred.shift()()
      frameTick()
      assert.equal(warm.length,6+k,'upload executed during assembly')
      for(let i=0;i<120&&warm.length===6+k;i++)frameTick()
      assert.equal(warm.length,7+k)
      assert.equal(late.stats.tiles,k,'tile published during GPU upload')
      frameTick()
      assert.equal(late.stats.tiles,k+1)
    }
    assert.equal(jobs.slice(6).filter(j=>j.near).length,2)
    assert.equal(late.stats.failed,0)
  }finally{late.dispose()}
  connection.saveData=true
  const lite=setup()
  try{
    await lite.start(start)
    assert.equal(lite.stats.tiles,0)
    const cam=new T.PerspectiveCamera(60,1,.1,9000)
    for(let k=0;k<100&&jobs.length===12;k++)lite.view46(start,cam,1)
    assert.ok(jobs[12].lite46)
    assert.equal(jobs[12].key,wanted45(frame,start,null,true)[0].key)
    assert.equal(jobs[12].near,false)
  }finally{lite.dispose()}
})

test('HUD coalesces intermediate guidance without losing emergency priority or PAPI mode changes',()=>{
  let writes=0,html=0
  function field(id){return {id,
    set textContent(value){writes++;this.firstChild={nodeType:3,data:String(value)}},
    set innerHTML(value){html++;this.firstChild={nodeType:1,html:value}}
  }}
  const phase=field('airPhase'),prompt=field('airPrompt')
  const set=hudFields53([phase,prompt])
  for(let i=0;i<300;i++){
    set('airPhase','<i></i> GLIDE',true)
    set('airPrompt','ALIGN')
    set('airPhase','VALLEY ENTRY')
    set('airPrompt','FOLLOW THE RINGS')
    set.flush()
  }
  assert.equal(writes,2)
  assert.equal(html,0)
  assert.equal(phase.firstChild.data,'VALLEY ENTRY')
  const previous=prompt.firstChild
  set('airPhase','<i></i> GLIDE',true)
  set('airPrompt','FOLLOW THE RINGS')
  set('airPrompt','PULL UP')
  set.flush()
  assert.equal(phase.firstChild.nodeType,1)
  assert.equal(prompt.firstChild,previous)
  assert.equal(prompt.firstChild.data,'PULL UP')
  set('airPhase','<i></i> GLIDE',false)
  set.flush()
  assert.equal(phase.firstChild.nodeType,3)
  assert.equal(phase.firstChild.data,'<i></i> GLIDE')
  assert.equal(html,1)
})

test('Street clipping preserves crossing faces and identical vertex attributes even at a district seam',()=>{
  // One face crosses the tile with all vertices outside. A second misses
  // it completely. The third just touches its rightmost texel.
  const uv=Float32Array.of(-2,-2,3,-1,.5,2, -1,.3,-2,.5,-1,.9, 1,.1,1.2,.5,1,.9)
  const v=Float32Array.from({length:27},(_,i)=>i*.713)
  const i=Uint16Array.from({length:9},(_,k)=>k)
  const result=compactStreet53(v.slice(),uv.slice(),i.slice())
  assert.deepEqual(result.indices,Uint16Array.of(0,1,2,3,4,5))
  assert.deepEqual(result.vertices,Float32Array.of(...v.slice(0,9),...v.slice(18)))
  assert.deepEqual(result.uv,Float32Array.of(...uv.slice(0,6),...uv.slice(12)))
})

test('Actual registered approach cells keep every on-map triangle, winding and altitude',async()=>{
  const m=await site(),frame=frame45(m)
  const corners=boundsTile45(frame,11718,6538)
  for(const outer of [true,false]){
    const grid=surface45(m,corners,outer)
    const mesh=streets(grid,corners)
    const {i,j,step,w,d,y}=grid
    const [x,z,u,v,,,s,t]=corners
    const det=(u-x)*(t-z)-(v-z)*(s-x)
    const ref=new Float32Array(w*d*2)
    const original=[]
    for(let k=0;k<w*d;k++){
      const X=(i+k%w)*step,Z=(j+Math.floor(k/w))*step
      ref[k*2]=((X-x)*(t-z)-(Z-z)*(s-x))/det
      ref[k*2+1]=((Z-z)*(u-x)-(X-x)*(v-z))/det
      if(k%w===w-1||k>=w*(d-1))continue
      const b=k+w
      if(outer)original.push(k,k+1,b,b,k+1,b+1)
      else original.push(k,k+1,b+1,k,b+1,b)
    }
    assert.ok(mesh.indices.length<original.length*.85)
    let count=0
    for(let k=0;k<original.length;k+=3){
      const a=original[k]*2,b=original[k+1]*2,c=original[k+2]*2
      let outside=false
      for(let j=0;j<2;j++){
        if(Math.max(ref[a+j],ref[b+j],ref[c+j])< -1/1024||
           Math.min(ref[a+j],ref[b+j],ref[c+j])>1+1/1024)outside=true
      }
      if(outside)continue
      for(let j=0;j<3;j++){
        const index=mesh.indices[count++],old=original[k+j]
        assert.equal(mesh.uv[index*2],ref[old*2])
        assert.equal(mesh.uv[index*2+1],ref[old*2+1])
        assert.equal(mesh.vertices[index*3+1],Math.fround(y[old]+.09))
        assert.equal(mesh.vertices[index*3],(i+old%w)*step)
        assert.equal(mesh.vertices[index*3+2],-(grid.j+Math.floor(old/w))*step)
      }
    }
    assert.equal(count,mesh.indices.length)
  }
})
