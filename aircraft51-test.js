import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from './public/three.js'
import {airliner} from './public/airframe.js'
import {fleet} from './public/fleet.js'
import {fighterModel51,rig51} from './public/carrierView.js'
import {coat51} from './public/aircraft51.js'
import {fighterPBR42,fighterWidth42} from './public/fighterFinish42.js'

function geometryStats(model){
  let triangles=0,draws=0
  model.traverse(m=>{
    if(!m.geometry)return
    const g=m.geometry,n=g.attributes.position.count
    if(g.index)assert.ok(g.index.array.every(k=>k<n))
    for(const a of Object.values(g.attributes)){
      assert.ok(a.array.every(Number.isFinite))
      assert.equal(a.count,n)
    }
    draws++
    triangles+=(g.index?.count||n)/3
  })
  return {draws,triangles}
}
const xyz=(attr,i)=>new T.Vector3().fromBufferAttribute(attr,i)

test('Player models distinguish the regional T-tail, mainline and freight bogie inside the old triangle budget',()=>{
  for(const [i,role] of ['passenger','regional','cargo','hudson'].entries()){
    const model=airliner(fleet[i%3],{time:'Day',hudson:i===3},'balanced')
    assert.equal(model.userData.livery42,role)
    assert.equal(model.userData.skinWidth44,4096)
    const {draws,triangles}=geometryStats(model)
    assert.equal(draws,19)
    assert.ok(triangles<(i===2?22392:23592))
    const mesh=name=>model.children.find(m=>m.userData.surface44===name)
    const tail=mesh('elevator')
    assert.equal(tail.position.y>10,i===1)
    const gear=mesh('gear').geometry.attributes.position
    const contact=new Set()
    for(let k=0;k<gear.count;k++)if(Math.abs(gear.getY(k))<.0001&&gear.getZ(k)>-2)
      contact.add(gear.getZ(k).toFixed(2).replace('-0.00','0.00'))
    assert.equal(contact.size,i===2?2:1)
    const fans=model.children.filter(m=>m.material.name.includes('spinner'))
    assert.equal(fans.length,2)
    model.scale.set(fleet[i%3].span,1,fleet[i%3].length)
    for(const fan of [0,.78,1.57]){
      model.userData.update({t:1,gear:1,fan})
      model.updateMatrixWorld(true)
      const axis=fans[0].matrixWorld.elements
      assert.ok(Math.abs(Math.hypot(axis[0],axis[1])-Math.hypot(axis[4],axis[5]))<1e-6)
    }
  }
})

test('Retraction rotates intact wheels, with independent slats and engine reversers returning to rest',()=>{
  const m=airliner(fleet[0],{time:'Day'},'uhd')
  const mesh=id=>m.children.find(x=>x.userData.surface44===id)
  const points=mesh('static').geometry.attributes.position
  const gear=mesh('gear'),wheels=gear.geometry.attributes.position
  const rest=points.array.slice(),initial=wheels.array.slice()
  const ids=[]
  for(let k=0;k<wheels.count;k++)if(wheels.getX(k)>2.4&&wheels.getY(k)<1.29)ids.push(k)
  const diameter=()=>xyz(wheels,ids[0]).distanceTo(xyz(wheels,ids.at(-1)))
  const distance=diameter(),axle=xyz(wheels,ids[0])
  const step=(gear,flaps=0,reverse=0,fail=false)=>m.userData.update({t:1.2,gear,flaps,ground:!!reverse,
    engineAt32:fail?1:0,rightOut32:true,reverse})
  step(.5)
  assert.ok(Math.abs(distance-diameter())<1e-5)
  assert.ok(xyz(wheels,ids[0]).x<axle.x)
  assert.equal(gear.scale.y,1)
  step(0,1)
  assert.equal(gear.visible,false)
  let slats=0
  for(let i=0;i<points.count;i++)if(points.getZ(i)<rest[3*i+2]-.1)slats++
  assert.ok(slats>130)
  step(1,0,1,true)
  let left=0,right=0
  for(let i=0;i<points.count;i++)if(points.getZ(i)>rest[3*i+2]+.29){
    if(points.getX(i)<0)left++
    else right++
  }
  assert.ok(left>180)
  assert.equal(right,0)
  step(1)
  assert.ok(gear.visible)
  assert.deepEqual(wheels.array,initial)
  assert.deepEqual(points.array,rest)
})

test('Carrier control surfaces and the deck shadow use the same rigid pose. The parked template stays still',()=>{
  const model=fighterModel51(new T.Scene(),null,{time:'Day'})
  const {draws,triangles}=geometryStats(model.jet)
  assert.equal(draws,5)
  assert.ok(triangles<10046)
  const {body,hinges}=model
  assert.equal(hinges.length,14)
  const parked=body.geometry.attributes.position,rest=parked.array.slice()
  const update=rig51(body,hinges)
  const moving=body.geometry.attributes.position
  const reset={flaps:0,gear:1,stickX:0,stickY:0,spoiler:0,rudder:0}
  update(reset)
  const neutral=moving.array.slice()
  for(const [key,count] of Object.entries({flaps:4,gear:3,stickX:4,stickY:2,rudder:2,spoiler:1})){
    update({...reset,[key]:key==='gear'?0:1})
    let changed=0
    for(const {start,end} of hinges){
      const before=neutral.subarray(start*3,end*3),after=moving.array.subarray(start*3,end*3)
      if(before.every((x,j)=>x===after[j]))continue
      changed++
      const distance=p=>Math.hypot(p.at(-3)-p[0],p.at(-2)-p[1],p.at(-1)-p[2])
      assert.ok(Math.abs(distance(before)-distance(after))<1e-5)
    }
    assert.equal(changed,count,key)
    update(reset)
    assert.deepEqual(moving.array,neutral)
  }
  assert.deepEqual(parked.array,rest)
  assert.ok(moving.updateRanges.length<=hinges.length)
  assert.equal(fighterWidth42(420,true,8,4096,'balanced',false),4096)
})

test('One atlas per airframe, neutral fallback during decode, hit only lower tiers when offline, dispose once',async t=>{
  const original=globalThis.Image,files=[]
  t.after(()=>{globalThis.Image=original})
  globalThis.Image=class{
    async decode(){
      files.push(this.src)
      if(this.src.endsWith('-4.webp'))throw Error('missing')
      this.naturalWidth=this.naturalHeight=2048
    }
  }
  const c={time:'Day'}
  const body=new T.MeshStandardMaterial()
  const fighter=new T.ShaderMaterial({fragmentShader:fighterPBR42})
  coat51(c,'balanced',[[body,'hull'],[fighter,'fighter']])
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <lights_physical_fragment>'}
  body.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/finish51\(st51,kind51\)/)
  assert.match(fighter.fragmentShader,/finish51\(local51,material51\)/)
  assert.equal(shader.uniforms.hasAlloy51.value,0)
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(files,['/alloy51-4.webp','/alloy51.webp'])
  const map=shader.uniforms.alloy51.value
  assert.equal(fighter.uniforms.alloy51.value,map)
  assert.equal(fighter.uniforms.hasAlloy51.value,1)
  let disposals=0
  map.addEventListener('dispose',()=>disposals++)
  body.dispose()
  assert.equal(disposals,0)
  fighter.dispose()
  assert.equal(disposals,1)
  assert.equal(shader.uniforms.alloy51.value,null)
})
