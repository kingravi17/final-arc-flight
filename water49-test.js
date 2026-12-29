import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from './public/three.js'
import {advanceTide49,tide49,chart49,shadeChart49} from './public/currents49.js'
import {seaReflection,geology,oceanMap} from './public/relief.js'
import {water42} from './public/water42.js'

const c={time:'Dawn',date:'2026-12-27',vis:'Clear',head:8,cross:-11,a:{id:'MLE',type:'island',hdg:179,elev:7}}
const shader=()=>({uniforms:{},vertexShader:'#include <begin_vertex>',
  fragmentShader:'#include <color_fragment>\n#include <opaque_fragment>'})

test('Currents are wind-driven, deterministic on replay seek, and isolated per sky',()=>{
  const a=new T.DataTexture(),b=new T.DataTexture()
  const calm=tide49(a,{...c,head:0,cross:0})
  const gale=tide49(b,{...c,time:'Night',vis:'Storm'})
  assert.ok(calm.tide49.value[3]<gale.tide49.value[3])
  assert.ok(calm.light49.value[3]>gale.light49.value[3])
  assert.equal(tide49(a,c),calm)
  advanceTide49(a,14)
  const first=[...calm.tide49.value]
  advanceTide49(a,2700)
  advanceTide49(a,14)
  assert.deepEqual(calm.tide49.value,first)
  assert.equal(gale.tide49.value[2],0)
  assert.equal(first[2],14)
  advanceTide49(a,NaN)
  assert.equal(calm.tide49.value[2],0)
})

test('Cruise, charted banks and offline islands use one clock and no new ocean samplers',t=>{
  const sky=new T.DataTexture(),state=tide49(sky,c)
  for(const key of ['Image','document','ImageData']){
    const old=globalThis[key]
    t.after(()=>{if(old===undefined)delete globalThis[key];else globalThis[key]=old})
  }
  globalThis.Image=class{async decode(){throw Error('offline')}}
  globalThis.ImageData=class{}
  globalThis.document={createElement(){return {getContext:()=>({putImageData(){}})}}}
  const cruise=shader()
  seaReflection(cruise,sky,false,false)
  const material=new T.MeshLambertMaterial({map:new T.DataTexture()})
  material.userData.riverSky=sky
  geology({...c,erosion42:false},material,()=>new T.DataTexture())
  const river=shader()
  material.onBeforeCompile(river)
  const ocean=new T.Mesh(new T.PlaneGeometry(24000,24000),new T.MeshPhongMaterial({map:oceanMap(sky)}))
  ocean.userData.coast49=true
  ocean.material.onBeforeCompile=s=>seaReflection(s,sky,true,false)
  const tick=water42(new T.Scene(),c,ocean)
  assert.ok(tick.coast)
  const local=shader()
  ocean.material.onBeforeCompile(local)
  advanceTide49(sky,31)
  for(const s of [local,cruise,river]){
    assert.equal(s.uniforms.tide49,state.tide49)
    assert.equal(s.uniforms.tide49.value[2],31)
    assert.equal(s.fragmentShader.match(/uniform vec4 tide49;/g)?.length,1)
    assert.match(s.fragmentShader,/glint49\((mirrored|reflected)/)
    assert.doesNotMatch(s.fragmentShader,/\bseaFlow\b/)
    assert.equal(s.uniforms.arcSwell,undefined)
  }
  assert.match(local.fragmentShader,/waterPoint49\/36\./)
  assert.match(river.fragmentShader,/flowPt49=current49\(st\)/)
  material.dispose()
  ocean.material.map.dispose()
  ocean.material.dispose()
})

test('Streamed water skips dry tiles, preserves islands and shares shoreline UV orientation',t=>{
  const prior=globalThis.OffscreenCanvas
  t.after(()=>{if(prior===undefined)delete globalThis.OffscreenCanvas;else globalThis.OffscreenCanvas=prior})
  const steps=[]
  globalThis.OffscreenCanvas=class{
    getContext(){return {setTransform(...args){steps.push(args)},moveTo(x,z){steps.push([x,z])},
      beginPath(){},lineTo(){},closePath(){},fill(rule){steps.push(rule)}}}
  }
  const tile=[0,0,0,100,-100,100,-100,0]
  assert.equal(chart49([],tile),undefined)
  const mask=chart49([[tile,[[-9,7,-9,9,-7,9]]]],tile)
  assert.equal(mask.flipY,false)
  assert.deepEqual(steps.slice(1),[[0,0],[-9,7],'evenodd'])
  assert.equal(steps[0][2],1.28)
  const mat=new T.MeshBasicMaterial(),sky=new T.DataTexture(),s=shader()
  shadeChart49(mat,sky,mask)
  mat.onBeforeCompile(s)
  assert.equal(s.uniforms.chart49.value,mask)
  assert.equal(s.uniforms.sky49.value,sky)
  assert.match(s.fragmentShader,/current49\(plot47\)/)
  mask.dispose()
})
