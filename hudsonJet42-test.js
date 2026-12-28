import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fleet } from './public/fleet.js'
import { airliner } from './public/airframe.js'
import { hudsonSize42,riverSkin42 } from './public/hudsonJet42.js'

test('Hudson uses a 4K-width skin on desktop and bounded texture memory on phones',()=>{
  assert.deepEqual(hudsonSize42(1080,false,8),[4096,1376])
  assert.deepEqual(hudsonSize42(390,true,8),[2048,688])
  assert.deepEqual(hudsonSize42(850,true,8),[2048,688])
  assert.deepEqual(hudsonSize42(600,false,4),[2048,688])
  assert.deepEqual(hudsonSize42(390,true,2),[1024,344])
  for(const size of [1024,2048,4096]){
    const titles=[], scales=[]
    let depth=0,fasteners=0
    const noop=()=>{}
    const ctx={
      fillText:t=>titles.push(t),scale:(x,y)=>scales.push([x,y]),
      save:()=>{depth++},restore:()=>{depth--},
      createLinearGradient:()=>({addColorStop:noop}),
      setLineDash:arr=>{if(arr.length)fasteners++},
      translate:noop,beginPath:noop,closePath:noop,rect:noop,roundRect:noop,
      fill:noop,stroke:noop,bezierCurveTo:noop,clip:noop,moveTo:noop,
      lineTo:noop,transform:noop,fillRect:noop,
    }
    riverSkin42(ctx,size,size*43/128)
    assert.equal(depth,0)
    assert.equal(titles.filter(t=>t==='FINAL ARC').length,2)
    assert.equal(titles.filter(t=>t==='EXIT').length,8)
    assert.ok(scales.some(([x])=>x<0),'starboard reads forward')
    assert.ok(fasteners>70)
  }
})

test('Hudson PBR finish is isolated to the mission and keeps the airliner draw budget',()=>{
  const profile={...fleet[0]}
  const make=hudson=>airliner(profile,{time:'Day',hudson})
  const base=make(false),river=make(true),again=make(false)
  const coatings=jet=>new Set(jet.children.map(m=>m.material))
  assert.deepEqual(profile,fleet[0])
  assert.equal(river.children.length,base.children.length)
  assert.equal(coatings(river).size,coatings(base).size)
  assert.equal(river.children.filter(m=>m.material.name.startsWith('River Pearl')).length,4)
  for(const m of coatings(again))assert.doesNotMatch(m.name,/River Pearl/)
  const materials=[...coatings(river)].filter(m=>m.name.includes('River Pearl'))
  assert.equal(materials.length,2)
  for(const material of materials){
    assert.ok(material.isMeshStandardMaterial)
    const shader={
      vertexShader:'#include <begin_vertex>\n#include <project_vertex>',
      fragmentShader:'#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <opaque_fragment>'
    }
    material.onBeforeCompile(shader)
    assert.match(shader.vertexShader,/station42=transformed/)
    assert.match(shader.fragmentShader,/totalSpecular/)
    assert.match(shader.fragmentShader,/roughnessFactor/)
    if(material.vertexColors)assert.match(shader.fragmentShader,/getIBLRadiance/)
    assert.match(shader.fragmentShader,/#include <opaque_fragment>/)
  }
  let triangles=0
  river.traverse(m=>{
    if(!m.isMesh)return
    const g=m.geometry
    triangles+=(g.index?.count??g.attributes.position.count)/3
    for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite))
  })
  assert.ok(triangles<24500,'fittings should stay in the original static mesh')
})

test('Hudson gear begins hidden and the original flap, roll, and gear animations stay operable',()=>{
  const jet=airliner(fleet[0],{time:'Dusk',hudson:true})
  const gear=jet.children.find(m=>!m.visible)
  assert.ok(gear)
  const frame={t:0,gear:0,flaps:0,stickX:0,stickY:0,fan:0}
  jet.userData.update(frame)
  assert.equal(gear.visible,false)
  const flap=jet.children.find(m=>m.userData.deflection===0)
  const aileron=jet.children.find(m=>m.userData.deflection===.16)
  const fans=jet.children.filter(m=>m.material.name.includes('spinner'))
  assert.equal(fans.length,2)
  assert.ok(flap&&aileron)
  jet.userData.update({...frame,gear:1,flaps:.65,stickX:.7,fan:1.25})
  assert.ok(fans.every(m=>m.rotation.z===1.25))
  assert.equal(gear.visible,true)
  assert.equal(gear.position.y,0)
  assert.equal(flap.userData.deflection,.65)
  assert.notEqual(aileron.userData.deflection,.16)
  jet.userData.update(frame)
  assert.equal(gear.visible,false)
})
