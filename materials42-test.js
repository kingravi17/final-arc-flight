import {groundFinish42} from './public/relief.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from './public/three.js'
import {shadowIndices42,shadowBudget42,surveyedDepth42} from './public/shadows42.js'
import {pixelBudget,meter} from './public/performance15.js'
import {textureTier42} from './public/material42.js'

test('Blender swatches and the hydraulic erosion field ship in UHD and mobile sizes',()=>{
  for(const name of ['paving','facade','erosion'])for(const n of [4096,1024]){
    const bytes=readFileSync('public/'+name+'42'+(n===1024?'-lite':'')+'.webp')
    assert.equal(bytes.toString('ascii',8,16),'WEBPVP8 ')
    assert.equal(bytes.readUInt16LE(26)&16383,n)
    assert.equal(bytes.readUInt16LE(28)&16383,n)
    assert.ok(bytes.length < (n===1024 ? 400000:5000000))
  }
})
test('surface choice respects data saver, touch, memory and graphics settings',()=>{
  assert.equal(textureTier42(1366,false,8,false,'auto'),4096)
  assert.equal(textureTier42(1366,true,8,false,'auto'),1024)
  assert.equal(textureTier42(390,true,8,false,'high'),4096)
  assert.equal(textureTier42(390,true,8,false,'cinema'),4096)
  assert.equal(textureTier42(1024,false,4,false,'high'),1024)
  assert.equal(textureTier42(1366,false,8,true,'cinema'),1024)
  assert.equal(textureTier42(1366,false,16,false,'eco'),1024)
})
test('UHD is opt-in and respects texture bounds and phone protection',()=>{
  assert.equal(meter('uhd').mode,'uhd')
  for(const [w,h] of [[1920,1080],[3840,2160],[5120,1440],[5400,3400],[1080,1920]]){
    const r=pixelBudget(w,h,1,1,false,'uhd',false)
    assert.equal(r.world,r.display)
    assert.ok(r.world*Math.max(w,h)<=3840&&r.world*Math.min(w,h)<=2160)
    if(w===1920)assert.equal(w*r.world,3840)
  }
  assert.ok(pixelBudget(390,844,3,1,false,'uhd',true).world<2)
})
const ranges=new Float32Array([
  -4,4,98,102,80,112,0,3, // tall enough to cast over the aircraft
  -4,4,98,102,0,10,3,3, // behind the projected light frustum
  -6,6,-4,4,0,4,6,3, // under wing
  -6,6,900,905,905,910,9,3 // beyond light depth
])
const source=new Uint32Array([0,1,2,0,2,3,3,4,5,6,7,8])
const sun=new T.Vector3(0,1,1).normalize(),right=new T.Vector3(1,0,0)
const vertical=new T.Vector3().crossVectors(sun,right)
test('oblique sunlight admits tall up-sun roofs, clips low distant buildings and never truncates a face',()=>{
  for(const n of [2,5,6,12]){
    const out=new Uint32Array(n)
    const used=shadowIndices42(ranges,source,out,new T.Vector3(),right,vertical,sun,8)
    assert.equal(used,n===2?0:n===5?3:6)
    assert.deepEqual(Array.from(out.slice(0,used)),[0,1,2,3,4,5].slice(0,used))
  }
})
test('mapped shadow caster shares the city position buffer and sleeps off course',()=>{
  assert.equal(shadowBudget42(true,false).resolution,768)
  assert.equal(shadowBudget42(false,true).resolution,2048)
  const scene=new T.Scene()
  const budget=shadowBudget42(true,false)
  assert.equal(surveyedDepth42(scene,budget,right,vertical,sun),null)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(27),3))
  g.setIndex(new T.BufferAttribute(source,1))
  g.userData.ranges42=ranges
  scene.add(new T.Mesh(g,new T.MeshBasicMaterial()))
  const cull=surveyedDepth42(scene,budget,right,vertical,sun)
  cull(true,new T.Vector3())
  const proxy=scene.children.at(-1)
  assert.ok(proxy.visible&&proxy.castShadow)
  assert.equal(proxy.geometry.attributes.position,g.attributes.position)
  assert.equal(proxy.material.colorWrite,false)
  cull(true,new T.Vector3(400,0,0))
  assert.equal(proxy.visible,false)
  cull(false,new T.Vector3())
  assert.equal(proxy.visible,false)
})

test('soil and runway erosion are opt-out, share one linear atlas and preserve paint and optics hooks',()=>{
  const atlas=new T.CanvasTexture({width:1024,height:1024})
  for(const runway of [false,true])for(const wet of [false,true]) {
    const mat=runway?new T.MeshStandardMaterial():new T.MeshLambertMaterial()
    const base=mat.onBeforeCompile=function(shader){
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','paint22;\n#include <opaque_fragment>')
    }
    const old=mat.customProgramCacheKey()
    assert.equal(groundFinish42({erosion42:false},mat,runway,()=>assert.fail('disabled atlas requested')),mat)
    assert.equal(mat.onBeforeCompile,base)
    groundFinish42({wet},mat,runway,()=>null)
    assert.equal(mat.customProgramCacheKey(),old)
    groundFinish42({wet},mat,runway,name=>{assert.equal(name,'erosion');return atlas})
    assert.notEqual(mat.customProgramCacheKey(),old)
    const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:
      ['color','roughnessmap','normal_fragment_maps','opaque'].map(i=>'#include <'+i+(i==='normal_fragment_maps'?'':'_fragment')+'>').join('\n')}
    mat.onBeforeCompile(shader)
    assert.equal(shader.uniforms.earth42.value,atlas)
    assert.equal(shader.uniforms.rainE42.value,+wet)
    assert.match(shader.vertexShader,/modelMatrix\*vec4\(transformed/)
    assert.equal(shader.fragmentShader.match(/texture2D\(earth42/g).length,1)
    assert.match(shader.fragmentShader,/paint22;\n#include <opaque_fragment>/)
    assert.match(shader.fragmentShader,/#include <roughnessmap_fragment>/)
    assert.match(shader.fragmentShader,/#include <normal_fragment_maps>/)
    assert.equal(shader.fragmentShader.includes('roughnessFactor='),runway)
  }
})
