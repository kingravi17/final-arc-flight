import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from './public/three.js'
import {banks42,river42,wake42} from './public/river42.js'
import {airportLight37} from './public/daylight37.js'
import {hudsonFlight} from './public/hudson42.js'

const c=hudsonFlight()
const dry={x:75,z:-350,h:16,t:39,v:139,heading:4,gear:0,ground:false}
const landed={...dry,z:-227,h:0,t:42,v:95,ground:true,touch:40,
  contact:{speed:133,offset:70,td:-350}}

test('The reflection atlas separates near and distant facades on each bank',()=>{
  const wall=(x,h)=>({x,z:0,h,w:36,d:29})
  const atlas=banks42([wall(-710,87),wall(-810,45),wall(-1610,160),
    wall(700,249),wall(1200,420),wall(0,520)])
  const {data,width,height}=atlas.image
  assert.equal(height,4)
  assert.equal(width,4096)
  for(const [row,expected] of [87,160,249,420].entries()){
    assert.equal(data[4*(row*width+width/2)],Math.ceil(255*expected/600))
    assert.equal(data[4*(row*width+80)],0)
  }
  atlas.dispose()
})

test('An airborne pass or a seek before contact leaves no wake',()=>{
  const out=new T.Vector4()
  assert.deepEqual(wake42(dry,out).toArray(),[-1,0,0,0])
  assert.deepEqual(wake42({...landed,t:39},out).toArray(),[-1,0,0,0])
  const after=wake42(landed,out).clone()
  assert.equal(after.x,2)
  assert.ok(after.y>.7)
  assert.ok(Math.abs(after.z-Math.hypot(123,5))<.001)
  assert.equal(after.w,133*.514444)
  assert.equal(wake42({...landed,t:55,v:0},out).y,0)
  assert.ok(wake42(landed,out).equals(after))
})

test('Hudson water is opt-in and follows the actual sky, sun, wind and jet',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const jet=new T.Group()
  camera.position.set(74,21,368)
  jet.position.set(75,16.33,350)
  jet.rotation.y=-.09
  const sky=scene.userData.hudsonSky42=new T.DataTexture()
  assert.equal(river42(scene,{...c,hudson:false}),undefined)
  const update=river42(scene,c),u=update.uniforms
  update({...dry,wind:-14,headwind:8},camera,1.21,false,jet)
  assert.equal(scene.children.length,2)
  assert.equal(u.sky42.value,sky)
  assert.deepEqual(u.sun42.value.toArray().slice(0,3),airportLight37(c).direction)
  assert.equal(u.speed42.value.z,-14*.514444)
  assert.equal(u.speed42.value.w,8*.514444)
  assert.equal(u.craft42.value.y,350)
  assert.equal(u.arcTrace.value,1)
  const target=new T.Vector3(8,4,6)
  const hit=target.clone().applyMatrix4(jet.matrixWorld).applyMatrix4(u.arcToAircraft.value)
  assert.ok(hit.distanceTo(target)<1e-6)
  const spray=scene.getObjectByName('Ditching spray')
  assert.equal(spray.visible,false)
  update(landed,camera,1.21,false,jet)
  assert.ok(spray.visible)
  assert.equal(u.season42.value.x,42)
  update({...landed,t:53,v:0},camera,1.21,false,jet)
  assert.equal(spray.visible,false)
})

test('Eco, reduced motion and altitude reuse a coarse grid and release spare GPU resources',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),jet=new T.Group()
  const update=river42(scene,c),water=scene.getObjectByName('Hudson tide')
  const spray=scene.getObjectByName('Ditching spray')
  const dense=water.geometry
  update(landed,camera,1.2,false,jet)
  const count=spray.count
  update(landed,camera,.72,false,jet)
  const coarse=water.geometry
  assert.ok(coarse.attributes.position.count<dense.attributes.position.count/5)
  assert.equal(update.uniforms.arcTrace.value,0)
  assert.ok(spray.count<=count/4)
  update(landed,camera,1.2,true,jet)
  assert.equal(water.geometry,coarse)
  assert.equal(spray.count,count/4)
  camera.position.y=248
  update(dry,camera,1.2,false,jet)
  assert.equal(water.geometry,coarse)
  camera.position.y=40
  update(dry,camera,1.2,false,jet)
  assert.equal(water.geometry,dense)
  let spare=false,atlas=false
  coarse.addEventListener('dispose',()=>{spare=true})
  update.uniforms.banks42.value.addEventListener('dispose',()=>{atlas=true})
  water.material.dispose()
  assert.ok(spare&&atlas)
})
