import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from './public/three.js'
import {hudsonCity42} from './public/hudsonCity42.js'
import {hudsonBoats42} from './public/hudsonBoats42.js'

function build(time='Dusk',seed=42){
  const scene=new T.Scene()
  const update=hudsonCity42(scene,{seed,time,date:'2026-12-15',a:{id:'JFK',hdg:210}})
  const group=scene.getObjectByName('Hudson waterfront')
  return {scene,group,update,buildings:scene.userData.hudsonSkyline42}
}

test('Both river banks retain distinct profiles and the water renderer gets stable real-scale data',()=>{
  const {buildings}=build()
  assert.ok(buildings.length>3000)
  assert.deepEqual(build('Night',7493).buildings,buildings)
  assert.deepEqual(build('Day',123).buildings,buildings)
  for(const {x,z,w,d,h} of buildings){
    assert.ok(Number.isFinite(x+z+w+d+h))
    assert.ok(Math.abs(x)-w/2>650)
    assert.ok(w>0&&d>0&&h>0)
  }
  for(const side of [-1,1]){
    const bank=buildings.filter(b=>Math.sign(b.x)===side)
    for(let z=-8500;z<=4500;z+=500)assert.ok(bank.some(b=>Math.abs(b.z-z)<250))
    const top=Math.max(...bank.map(b=>b.h))
    assert.ok(side<0?top>=510:top>215&&top<320)
  }
  const east=buildings.filter(b=>b.x<0)
  assert.ok(east.some(b=>b.h===443&&b.z<0&&b.z>-1200))
  assert.ok(east.some(b=>b.h>500&&b.z<-5600))
  assert.ok(east.some(b=>b.h>410&&b.z>1000))
})

test('All rendered vessels match the shared collision list, outside the centre channel',()=>{
  const {scene,group}=build()
  assert.equal(scene.userData.hudsonBoats42,hudsonBoats42)
  const hulls=group.getObjectByName('Hudson hull'),m=new T.Matrix4()
  assert.equal(hulls.count,hudsonBoats42.length*2)
  for(const [i,{x,z,w,h,d}] of hudsonBoats42.entries()){
    assert.ok(Math.abs(x)-w*.51>300&&Math.abs(x)+w*.51<520)
    assert.ok(d>w&&w>0&&h>0)
    hulls.getMatrixAt(2*i,m)
    const centre=new T.Vector3().setFromMatrixPosition(m)
    assert.equal(centre.x,x)
    assert.equal(centre.z,z)
    const scale=new T.Vector3().setFromMatrixScale(m)
    assert.ok(Math.abs(scale.x-w)<.001&&Math.abs(scale.z-d)<.001)
  }
})

test('Bounded instancing, valid geometry and animation without per-frame geometry writes',()=>{
  const {group,update}=build()
  const m=new T.Matrix4()
  let triangles=0,lamps=0
  assert.ok(group.children.length<=38)
  for(const mesh of group.children){
    const geo=mesh.geometry
    for(const attr of Object.values(geo.attributes))assert.ok(attr.array.every(Number.isFinite))
    if(!mesh.isInstancedMesh){
      assert.ok(mesh.isPoints)
      assert.equal(geo.attributes.phase42.count,geo.attributes.position.count)
      lamps+=geo.attributes.position.count
      continue
    }
    const {position,normal}=geo.attributes
    assert.equal(normal.count,position.count)
    triangles+=mesh.count*(geo.index?.count??position.count)/3
    assert.ok(mesh.instanceColor.array.every(Number.isFinite))
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m)
      assert.ok(m.determinant()>0)
      const extent=Math.abs(m.elements[0])*.5+Math.abs(m.elements[8])*.5
      assert.ok(Math.abs(m.elements[12])-extent>300)
    }
  }
  assert.ok(lamps>200&&lamps<3000)
  assert.ok(triangles<115000)
  const shader={uniforms:{},vertexShader:'#include <project_vertex>\ngl_PointSize = size;',fragmentShader:'#include <opaque_fragment>'}
  group.getObjectByName('Hudson beacons').material.onBeforeCompile(shader)
  assert.ok(shader.uniforms.clock42)
  const versions=group.children.map(o=>o.instanceMatrix?.version)
  for(let i=0;i<120;i++)update({t:i/10})
  assert.equal(shader.uniforms.clock42.value,11.9)
  assert.deepEqual(group.children.map(o=>o.instanceMatrix?.version),versions)
})

test('The hull hits actual walls, harbour slips and towers, without an elevated invisible bank',()=>{
  const {update,buildings}=build(),hit=update.hit42
  const harbour=buildings.find(b=>b.h===541)
  assert.equal(hit(harbour.x,500,-harbour.z,0),true)
  assert.equal(hit(harbour.x,550,-harbour.z,0),false)
  assert.equal(hit(harbour.x,500,harbour.z,0),false)
  // Beside the antenna but above the broad podium.
  assert.equal(hit(-2023,405,990,0),false)
  assert.equal(hit(-2023,100,990,0),true)
  // The low ferry slips are at world Z -2980, upstream is open water.
  assert.equal(hit(605,2,2980,0),true)
  assert.equal(hit(605,45,2980,0),false)
  assert.equal(hit(605,2,-2980,0),false)
  assert.equal(hit(653,2,0,0),true)
  assert.equal(hit(653,70,0,0),false)
  assert.equal(hit(640,8,0,0),false)
  assert.equal(hit(640,8,0,35),true)
  assert.equal(hit(640,8,0,-35),false)
  for(let z=-4500;z<8500;z+=19){
    assert.equal(hit(0,0,z,44),false)
    assert.equal(hit(501,0,z,0),false)
    assert.equal(hit(-501,0,z,0),false)
    assert.equal(hit(650,220,z,0),false)
    assert.equal(hit(-650,220,z,0),false)
  }
})

test('The bank snapshot is independent of rendering metadata, and scene teardown releases it',()=>{
  const {scene,group,buildings,update}=build()
  const harbour=buildings.find(b=>b.h===541)
  const query=[harbour.x,330,-harbour.z,0]
  assert.equal(update.hit42(...query),true)
  harbour.x=0;harbour.h=0
  assert.equal(update.hit42(...query),true)
  group.getObjectByName('Hudson works').geometry.dispose()
  assert.equal(update.hit42(...query),false)
  assert.equal(update.hit42(653,0,0,0),false)
  scene.dispatchEvent({type:'dispose'})
  const next=build()
  assert.equal(next.update.hit42(...query),true)
  next.scene.dispatchEvent({type:'dispose'})
  assert.equal(next.update.hit42(...query),false)
})
