import {test} from 'node:test'
import assert from 'node:assert/strict'
import {flyoverCamera,flyoverPose,flyoverLength} from './public/flyover38.js'
import {track} from './public/traffic.js'
import {daily} from './public/flight.js'
import {loadSite} from './public/geography.js'
import ports from './public/ports.js'
import {sceneKey} from './public/render.js'
import {busyClip38,watchOutlook38} from './public/outlook38.js'

test('A new scenery pack invalidates a warm same-airport level exactly once',()=>{
  const c=daily('2026-12-29')
  const key=id=>sceneKey({...c,geo:id?{pack39:{id}}:{}})
  assert.notEqual(key(),key('a'))
  assert.notEqual(key('a'),key('b'))
  assert.equal(key('b'),key('b'))
})

test('Outlook refresh protects clips that are still playing, seeking or paused mid-flight',()=>{
  assert.equal(busyClip38(null),false)
  assert.equal(busyClip38({paused:true,currentTime:0}),false)
  assert.equal(busyClip38({paused:false,currentTime:0}),true)
  assert.equal(busyClip38({paused:true,currentTime:4}),true)
  assert.equal(busyClip38({paused:true,seeking:true,currentTime:0}),true)
  assert.equal(busyClip38({ended:true,currentTime:10}),false)
  assert.equal(busyClip38({error:true,currentTime:3}),false)
})

test('Only changed forecast cards refresh and active clips wait for the end',async()=>{
  const old=globalThis.document,root=new EventTarget(),updated=[]
  const player={paused:false,currentTime:2}
  const cards=['bundled','bundled','same'].map((revision,i)=>({
    dataset:{revision},querySelector:()=>i===0?player:null,matches:()=>false,
    contains:()=>false,replaceWith(card){cards[i]=card;updated.push(i)}
  }))
  const fresh=cards.map((card,i)=>({...card,dataset:{revision:i===2?'same':'new'}}))
  root.isConnected=true
  root.querySelectorAll=()=>cards
  const close=watchOutlook38(root)
  try{
    globalThis.document={createElement:()=>({content:{querySelectorAll:()=>fresh}})}
    root.dispatchEvent(new Event('outlook38'))
    assert.deepEqual(updated,[1])
    player.ended=true
    root.dispatchEvent(new Event('ended'))
    await Promise.resolve()
    assert.deepEqual(updated,[1,0])
  }finally{
    close()
    if(old===undefined)delete globalThis.document
    else globalThis.document=old
  }
})

test('All airports can pan, pass a building and follow traffic in camera 9',async()=>{
  for(const a of ports){
    const c={a,geo:await loadSite(a)}
    assert.ok(c.geo,a.id)
    const shots=new Set()
    let last
    for(let i=0;i<flyoverLength*24;i++){
      const pose=flyoverPose(c,i/24)
      shots.add(pose.shot)
      assert.ok([...pose.eye,...pose.aim].every(Number.isFinite),a.id)
      assert.ok(pose.eye[1]>0)
      if(last?.shot===pose.shot)assert.ok(Math.hypot(...pose.eye.map((v,j)=>v-last.eye[j]))<7,a.id)
      if(pose.shot==='flare'){
        const plane=track(pose.clock-6)
        assert.ok(plane.z>0&&plane.z<c.a.len)
        assert.equal(plane.z+2,pose.aim[2])
        assert.ok(pose.eye[2]<plane.z)
      }
      last=pose
    }
    assert.deepEqual([...shots],['approach','terminal','flare'])
    assert.deepEqual(flyoverPose(c,0),flyoverPose(c,flyoverLength))
  }
})
test('The three featured dates follow the same runway-relative motion on phones and desktop',async()=>{
  for(const [date,id] of [['2026-12-29','HYD'],['2026-12-30','SFO'],['2026-12-31','ZRH']]){
    const c=daily(date)
    c.geo=await loadSite(c.a)
    assert.equal(c.a.id,id)
    for(const t of [0,3.25,5,6.5,8.85,9.96]){
      const view=flyoverPose(c,t)
      for(const aspect of [9/20,4/3,16/9,20/9]){
        let eye,aim
        const camera={position:{set:(x,y,z)=>{eye=[x,y,-z]}},lookAt:(x,y,z)=>{aim=[x,y,-z]}}
        flyoverCamera(camera,view,aspect)
        if(view.shot==='flare'&&aspect<.85)assert.ok(eye[2]<view.eye[2])
        else assert.deepEqual(eye,view.eye)
        assert.deepEqual(aim,view.aim)
        assert.ok(camera.fov>=view.fov&&camera.fov<=65)
        assert.ok(camera.near>=1)
      }
    }
  }
})

test('Parked aircraft share a single contact batch with solar offsets and no frame updates',async()=>{
  const {parkedStands}=await import('./public/stands18.js')
  const {shadowSlopes37}=await import('./public/daylight37.js')
  const {Scene}=await import('./public/three.js')
  const c=daily('2026-12-29')
  c.geo={...await loadSite(c.a),roof:()=>-Infinity}
  const scene=new Scene(),brush=new Proxy({},{
    get:(_,name)=>name==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}
  })
  const old=globalThis.document
  try{
    globalThis.document={createElement:()=>({getContext:()=>brush})}
    parkedStands(c,scene,(x,z,b)=>Math.abs(x)>b,[],brush)
    const jets=scene.getObjectByName('Parked jets')
    const batch=scene.getObjectByName('Stand contact and projected shadows')
    assert.ok(jets&&batch)
    assert.equal(jets.children.length,1)
    assert.equal(batch.material.depthWrite,false)
    const points=batch.geometry.attributes.position
    assert.equal(points.count,jets.count*50)
    const {east,forward}=shadowSlopes37(c)
    for(let i=0;i<jets.count;i++){
      const k=50*i+12
      const dx=points.getX(k+25)-points.getX(k),dz=points.getZ(k)-points.getZ(k+25)
      assert.ok(Math.abs(dx*forward-dz*east)<.001)
      assert.ok(dx*east+dz*forward>0)
    }
  }finally{
    if(old===undefined)delete globalThis.document
    else globalThis.document=old
    scene.traverse(o=>{o.material?.map?.dispose();o.material?.dispose();o.geometry?.dispose()})
  }
})
