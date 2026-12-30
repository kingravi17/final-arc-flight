import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import * as T from './public/three.js'
import {loadSite} from './public/geography.js'
import {horizon49} from './public/surface49.js'
import {load45} from './public/surface15.js'
import {geology,patchGrid} from './public/relief.js'
import {decodeRelief54,readRelief54,terrain54} from './public/ladakh54.js'
import {practiceAirport54} from './public/lehRunway54.js'
import {entry50, path50} from './public/leh50.js'
import airports from './public/ports.js'

const bytes=readFileSync('public/relief54-IXL.bin')
const grid=decodeRelief54(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
const leh=airports.find(x=>x.id==='IXL')
const daylight={a:leh,date:'2026-12-29',time:'Day',vis:'Clear'}
const stub=(t,key,value)=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,key)
  globalThis[key]=value
  t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
}

test('GLO-30 point data retain their source registration, datum and extent',()=>{
  const rec=JSON.parse(readFileSync('relief54.json'))
  const src=JSON.parse(readFileSync('public/twin44-IXL.json')).source
  assert.deepEqual(rec.origin,src.origin)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),rec.sha256)
  assert.equal(grid.length,481*481)
  assert.ok(bytes.length<465000)
  const h=terrain54(grid)
  // MSL checks on both sides of the runway detect mirroring and transposition.
  for(const [x,z,msl] of [[0,0,3225.1],[1536,-6144,3660.7],[-5632,2112,4084.6],
        [-7680,7680,4208.1],[7680,7680,3548]])assert.ok(Math.abs(h(x,z)-msl)<.01)
  assert.equal(h(9900,8800),h(7680,7680))
  assert.ok(Math.abs(h(16,16)-.25*(h(0,0)+h(32,0)+h(0,32)+h(32,32)))<.00001)
})

test('Missing, incomplete, out-of-range and non-Leh grids degrade safely',async t=>{
  let calls=0
  stub(t,'document',{})
  stub(t,'fetch',async()=>{ calls++;throw Error('offline') })
  assert.equal(await readRelief54('SFO'),null)
  assert.equal(calls,0)
  assert.equal(await readRelief54('IXL'),null)
  assert.equal(calls,1)
  assert.equal(decodeRelief54(new ArrayBuffer(12)),null)
  const damaged=grid.slice()
  damaged[1228]=0
  assert.equal(decodeRelief54(damaged.buffer),null)
})

test('Registered terrain drives the fine mesh, landing clearance and ridge shadow lookup',async t=>{
  stub(t,'document',{})
  stub(t,'fetch',async url=>new Response(readFileSync(url)))
  const a=practiceAirport54(leh)
  const geo=await loadSite(a)
  assert.ok(geo.relief54 && geo.range50 && geo.practice07)
  assert.ok(geo.survey44.registration.full)
  const r=geo.survey44.registration
  const source=terrain54(grid)
  const h=geo.altitude
  const actual=(x,z)=>source(x*r.cos+z*r.sin+r.x,-x*r.sin+z*r.cos+r.z)-a.elev*.3048
  for(let z=0;z<a.len;z+=32)assert.equal(Math.abs(h(0,z)),0)
  for(let z=entry50.z;z<0;z+=32){
    const p=path50(z)
    assert.ok(p.h-h(p.x,z)>12,'terrain intersects valley path at '+z)
  }
  const scene={...daylight,a,geo,time:'Dusk'}
  const lookup=horizon49(scene)
  assert.equal(lookup,horizon49(scene))
  const height=(x,z)=>h(x,-z)
  height.shade49=lookup
  const mesh=patchGrid(2880,4800,1920,20,true,height,true)
  const {position,shade49}=mesh.attributes
  assert.equal(position.count,61**2)
  let high=0
  for(let i=0;i<position.count;i++){
    if(i%61===0||i%61===60||i<61||i>=60*61)continue // shared coarse seam
    const x=position.getX(i),z=-position.getZ(i)
    assert.ok(Math.abs(position.getY(i)-actual(x,z))<.001)
    assert.ok(Math.abs(h(x,z)-position.getY(i))<.001)
    assert.ok(shade49.getX(i)>=0&&shade49.getX(i)<1)
    high=Math.max(high,shade49.getX(i))
  }
  assert.ok(high>.14)
  mesh.dispose()
})

test('Leh uses the local Cycles atlas in place of the ground meadow sampler only',async t=>{
  stub(t,'document',{createElement(){return {getContext:()=>({putImageData(){},fillRect(){}})}}})
  stub(t,'ImageData',class{})
  stub(t,'Image',class{
    constructor(){this.width=this.height=this.naturalWidth=this.naturalHeight=2048}
    async decode(){}
  })
  function build(a){
    const field=new T.MeshLambertMaterial({map:new T.DataTexture()})
    field.defines={FA_PHOTO38:1}
    const scene={...daylight,a,geo:{photo38:true}}
    geology(scene,field,()=>new T.DataTexture())
    const shader={uniforms:{},fragmentShader:'#include <color_fragment>\n#include <normal_fragment_maps>',vertexShader:'#include <begin_vertex>'}
    field.onBeforeCompile(shader)
    t.after(()=>field.dispose())
    return shader
  }
  const original=build(leh)
  assert.ok(original.uniforms.nature53&&!original.uniforms.ladakh54)
  await load45('ladakh54')
  const ready=build(leh)
  assert.equal(ready.uniforms.ladakh54.value.image.width,2048)
  assert.equal(ready.uniforms.nature53,undefined)
  assert.match(ready.fragmentShader,/surface49\(ladakh54/)
  assert.match(ready.fragmentShader,/material51\*=cloud50/)
  assert.match(ready.fragmentShader,/dFdx\(heightE42\)/)
  assert.doesNotMatch(ready.fragmentShader,/patch53\(/)
  const other=build(airports.find(x=>x.id==='INN'))
  assert.ok(other.uniforms.nature53&&!other.uniforms.ladakh54)
})
