import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from './public/three.js'
import {water42} from './public/water42.js'
import {surfaceOptics} from './public/optics16.js'

const profile={span:1,length:1,color:0xaaaaaa}
const wet={wet:true,time:'Day',vis:'Rain',head:10,cross:12,
  a:{id:'DEL',hdg:90,type:'city',len:3550}}
const f={x:0,z:440,vx:0,vz:67,v:140,groundSpeed:131,t:51,touch:50,
  ground:true,gear:1,heading:0,wind:-11,headwind:10,contact:{sink:610}}
const camera=new T.PerspectiveCamera()
camera.position.set(1,18,-380)

test('Only rolling gear produces rain spray, including launch and bounce',()=>{
  const scene=new T.Scene()
  assert.equal(water42(scene,{...wet,wet:false}),undefined)
  const tick=water42(scene,wet)
  const mist=scene.getObjectByName('Runway wheel spray')
  assert.ok(mist.isInstancedMesh)
  assert.equal(mist.visible,false)
  for(const override of [{ground:false},{gear:.91},{impact:1},{crash:true},{parking:true},
    {groundSpeed:0},{ground:false,bounce:50.4}]){
    tick({...f,...override},camera,profile)
    assert.equal(mist.visible,false,JSON.stringify(override))
  }
  for(const override of [{},{ground:false,bounce:50.76},{ground:false,rolling:true}]){
    tick({...f,...override},camera,profile)
    assert.equal(mist.visible,true,JSON.stringify(override))
  }
  tick({...f,z:1700},camera,profile)
  assert.equal(mist.visible,false)
})

test('Wake follows wind, heading, gear dimensions, brake load and standing water',()=>{
  const scene=new T.Scene(),tick=water42(scene,wet),u=tick.uniforms
  tick({...f,heading:90,vx:65,vz:2},camera,profile)
  const flow=u.flow42.value,contact=u.contact42.value
  assert.deepEqual(flow.toArray(),[65,-2,-11*.514444,10*.514444])
  assert.ok(Math.abs(u.track42.value.w)<.001)
  assert.equal(u.track42.value.z,1)
  const base=contact.z
  tick({...f,brakePressure:1,water33:true,touch:50.88},camera,{span:1.26,length:1.42})
  assert.ok(contact.z>base && contact.y>.4)
  assert.ok(u.bogies42.value.x>3.5 && u.bogies42.value.y>20)
  tick({...f,groundSpeed:12,attitude:5},camera,profile)
  assert.equal(u.bogies42.value.z,0)
  assert.ok(contact.z<base && contact.y===0)
  tick(f,camera,profile)
  assert.equal(contact.z,base)
  assert.equal(u.scene42.value.x,f.t)
})

test('Quality and reduced motion cut spray count without allocating a new mesh',()=>{
  const scene=new T.Scene(),tick=water42(scene,wet),mist=scene.children[0]
  tick(f,camera,profile,1.2)
  const count=mist.count
  assert.ok(count<=1280)
  tick(f,camera,profile,.72)
  assert.ok(mist.count<=count/3)
  tick(f,camera,profile,1.2,true)
  assert.equal(tick.uniforms.scene42.value.y,0)
  assert.ok(mist.count<=count/3)
  tick(f,camera,profile,1.2)
  assert.equal(mist.count,count)
  assert.deepEqual(scene.children,[mist])
})

test('Low coastal swell reuses one grid, falls back at altitude and frees both grids',()=>{
  const scene=new T.Scene(),cam=camera.clone()
  const ocean=new T.Mesh(new T.PlaneGeometry(24000,24000),new T.MeshPhongMaterial())
  const high=ocean.geometry
  const c={...wet,wet:false,geo:{},a:{type:'island',id:'MLE',hdg:179}}
  assert.equal(water42(scene,{...c,geo:null},ocean),undefined)
  const tick=water42(scene,c,ocean)
  assert.equal(scene.children.length,0)
  tick(f,cam,profile)
  const low=ocean.geometry
  assert.ok(low.attributes.position.count>4000)
  assert.equal(tick.uniforms.sea42.value.w,1)
  cam.position.y=100
  tick(f,cam,profile)
  assert.ok(tick.uniforms.sea42.value.w<1 && tick.uniforms.sea42.value.w>0)
  cam.position.y=500
  tick(f,cam,profile)
  assert.equal(ocean.geometry,high)
  assert.equal(tick.uniforms.sea42.value.w,0)
  tick(f,camera,profile,.72)
  assert.equal(ocean.geometry,high)
  tick(f,camera,profile)
  assert.equal(ocean.geometry,low)
  let released=false
  high.addEventListener('dispose',()=>{released=true})
  ocean.material.dispose()
  assert.ok(released)
})

test('Runway shader receives a numeric blend uniform, and only wet fields run rain optics',()=>{
  for(const wetField of [true,false]){
    const c={...wet,wet:wetField}
    const surface=new T.Mesh(new T.PlaneGeometry(),new T.MeshStandardMaterial({map:new T.DataTexture()}))
    const terrain={surface,sky:{material:{map:new T.DataTexture()}},water42:water42(new T.Scene(),c)}
    surfaceOptics(terrain,new T.Group(),c,profile)
    const shader={vertexShader:'#include <project_vertex>',
      fragmentShader:'#include <roughnessmap_fragment>\n#include <opaque_fragment>',uniforms:{}}
    surface.material.onBeforeCompile(shader,{})
    assert.equal(shader.uniforms.arcMaterial.value,0)
    assert.equal(shader.fragmentShader.includes('stripLight42'),wetField)
    if(wetField){
      assert.equal(shader.uniforms.length42.value,c.a.len)
      assert.equal(shader.uniforms.scene42,terrain.water42.uniforms.scene42)
      assert.match(shader.fragmentShader,/rainTilt42/)
    }
    surface.material.dispose()
  }
})
