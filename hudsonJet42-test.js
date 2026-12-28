import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fleet } from './public/fleet.js'
import { airliner } from './public/airframe.js'
import { MeshPhysicalMaterial, MeshStandardMaterial } from './public/three.js'
import { hudsonSize42,riverSkin42,pearl42,fleetPaint42,tailSkin42 } from './public/hudsonJet42.js'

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

test('Hudson keeps a dedicated finish while the whole fleet gets the same PBR draw budget',()=>{
  const profile={...fleet[0]}
  const make=hudson=>airliner(profile,{time:'Day',hudson})
  const base=make(false),river=make(true),again=make(false)
  const coatings=jet=>new Set(jet.children.map(m=>m.material))
  assert.deepEqual(profile,fleet[0])
  assert.equal(river.children.length,base.children.length)
  assert.ok([...coatings(base)].some(m=>m.isMeshPhysicalMaterial))
  const parked=airliner(profile)
  for(const m of coatings(parked))assert.ok(!m.isMeshPhysicalMaterial)
  for(const child of river.children){
    if(!child.material.isMeshStandardMaterial)continue
    assert.equal(child.castShadow,true)
    assert.equal(child.receiveShadow,true)
  }
  assert.equal(coatings(river).size,coatings(base).size)
  assert.equal(river.children.filter(m=>m.material.name.startsWith('River Pearl')).length,4)
  for(const m of coatings(again))assert.doesNotMatch(m.name,/River Pearl/)
  const materials=[...coatings(river)].filter(m=>m.name.includes('River Pearl'))
  assert.equal(materials.length,2)
  for(const material of materials){
    assert.ok(material.isMeshPhysicalMaterial)
    assert.ok(material.clearcoat > .25 && material.clearcoat < .85)
    assert.ok(material.clearcoatRoughness > .1 && material.clearcoatRoughness < .3)
    assert.ok(material.ior > 1.4 && material.ior < 1.6)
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

test('Low-capacity devices skip the second reflection and materials retain the engine shadow pass',()=>{
  const compile=(width)=>{
    const coat=width>=2048?new MeshPhysicalMaterial():new MeshStandardMaterial()
    pearl42(coat,true,width)
    const shader={
      vertexShader:'#include <project_vertex>',
      fragmentShader:[
        'normal_fragment_maps','clearcoat_normal_fragment_maps','lights_physical_fragment',
        'lights_fragment_begin','lights_fragment_maps','lights_fragment_end','aomap_fragment','opaque_fragment',
      ].map(k=>'#include <'+k+'>').join('\n')
    }
    coat.onBeforeCompile(shader)
    return {key:coat.customProgramCacheKey(),frag:shader.fragmentShader}
  }
  for(const width of [1024,2048,4096]){
    const {frag}=compile(width)
    assert.match(frag,/#include <lights_fragment_begin>/)
    assert.ok(frag.includes('reflectedLight.indirectDiffuse*=wingAO42'))
    assert.ok(frag.includes('material.clearcoat*=coatMask42'))
    assert.ok(!frag.includes('reflectedLight.directDiffuse*='))
    assert.equal(frag.includes('waterFresnel42'),width===4096)
  }
  assert.notEqual(compile(2048).key,compile(4096).key)
})

test('All three mission jets and Hudson have distinct 4K pressure shell and tail artwork',()=>{
  const names=new Set(),colours=new Set(),art=new Set()
  for(const [i,hudson] of [[0,false],[1,false],[2,false],[0,true]]){
    const profile=fleet[i],c={time:'Day',hudson}
    const kit=fleetPaint42(profile,c,'high',8,true,370)
    assert.deepEqual([kit.width,kit.height,kit.bodyHeight],[4096,2048,1376])
    names.add(kit.name)
    colours.add(kit.navy)
    const calls=[],titles=[],noop=()=>{}
    const g={
      fillText:t=>titles.push(t),scale:noop,save:noop,restore:noop,
      createLinearGradient:()=>({addColorStop:noop}),setLineDash:noop,
      translate:noop,beginPath:noop,closePath:noop,rect:noop,roundRect:noop,
      fill:noop,stroke:noop,bezierCurveTo:noop,clip:noop,moveTo:noop,arc:noop,
      lineTo:(x,y)=>calls.push([x,y]),transform:noop,fillRect:noop,
    }
    tailSkin42(g,kit)
    art.add(JSON.stringify(calls))
    riverSkin42(g,kit.width,kit.bodyHeight,kit)
    assert.equal(titles.filter(t=>t==='EXIT').length,i===2?2:8)
    assert.equal(titles.includes('MAIN DECK'),i===2)
    assert.equal(titles.includes('H U D S O N'),hudson)
    const jet=airliner(profile,c,'high')
    assert.equal(jet.userData.livery42,kit.kind)
    const shell=jet.children.find(m=>m.material.name.endsWith('pressure shell'))
    const {position,uv}=shell.geometry.attributes
    const areas=new Set()
    for(let n=0;n<position.count;n++){
      const u=uv.getX(n),v=uv.getY(n)
      assert.ok(u>=0&&u<=1&&v>=0&&v<=1)
      if(position.getY(n)>6.25) {
        assert.ok(v<21/64)
        areas.add(Math.floor(2*u))
      }
    }
    assert.deepEqual([...areas].sort(),[0,1])
    assert.equal(fleetPaint42(profile,c,'auto',8,true,370).width,2048)
    assert.equal(fleetPaint42(profile,c,'high',2,false,1400).width,1024)
    assert.equal(fleetPaint42(profile,c,'eco',8,false,1400).width,1024)
  }
  assert.equal(names.size,4)
  assert.equal(colours.size,4)
  assert.equal(art.size,4)
})
test('Only the failed engine spools down and a retry restores the two live fans',()=>{
  for(const rightOut32 of [false,true]){
    const jet=airliner(fleet[0],{time:'Day'})
    const fans=jet.children.filter(m=>m.material.name.includes('spinner'))
    const stopped=fans.find(f=>(f.position.x>0)===rightOut32)
    const live=fans.find(f=>f!==stopped)
    const frame={gear:0,t:3.5,engineAt32:3.5,rightOut32,power:100,fan:3.1,v:150,flaps:.5}
    jet.userData.update(frame)
    jet.userData.update({...frame,t:13.5,fan:.24})
    assert.ok(Math.abs(stopped.userData.omega42-1.95)<.01)
    assert.equal(live.rotation.z,.24)
    const angle=stopped.rotation.z
    jet.userData.update({...frame,t:13.5,fan:.24})
    assert.equal(stopped.rotation.z,angle)
    jet.userData.update({...frame,t:0,engineAt32:0,fan:.43})
    assert.ok(fans.every(f=>f.rotation.z===.43))
  }
})
