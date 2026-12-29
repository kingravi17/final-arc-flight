import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import * as T from './public/three.js'
import {highlands50,readRange50,horizonMesh50,ranges50} from './public/range50.js'
import {bind50,moveSun50,glaze50} from './public/finish50.js'
import {extendSurvey} from './public/diversion34.js'
import {airportLight37} from './public/daylight37.js'
import airports from './public/ports.js'
const make=(id='IXL')=>({a:airports.find(a=>a.id===id),time:'Day',date:'2026-12-29',vis:'Clear'})
const terrain=id=>new Uint16Array(readFileSync('public/range50-'+id+'.bin').buffer)
test('Mountain grids share a runway frame and fade to procedural terrain at the edge',()=>{
  assert.equal(ranges50.length,8)
  for(const id of ranges50){
    const grid=terrain(id)
    assert.equal(grid.length,321**2)
    const c=make(id)
    assert.equal(c.a.type,'mountains')
    const model=highlands50(grid,null),sea=-c.a.elev*.3048
    assert.ok(Math.abs(model(0,0,55,sea))<100)
    assert.equal(model(30721,0,55,sea),55)
    assert.ok(Math.abs(model(-30719,0,55,sea)-55)<.005)
    assert.equal(model(192,0,0,sea),grid[160*321+161]+sea)
    const extended=extendSurvey(c.a,()=>7,()=>2,model)
    assert.equal(extended.altitude(-1930,-7310),7)
    assert.ok(Math.abs(extended.altitude(192*67,0)-(grid[160*321+227]+sea))<1e-8)
  }
})
test('Visual highlands are bounded, absent on short-visibility flights and have no origin spikes',async()=>{
  const c=make(),scene=new T.Scene()
  assert.equal(await readRange50('IXL'),null)
  const extended=extendSurvey(c.a,()=>0,()=>0,highlands50(terrain('IXL')))
  c.geo={range50:true,...extended}
  const mesh=horizonMesh50(T,scene,c,()=>{},true)
  const geo=mesh.geometry
  assert.ok(geo.index.count<61000 && geo.index.count>20000)
  let high=0
  for(const p of geo.index.array){
    const v=geo.attributes.position
    assert.ok(Math.max(Math.abs(v.getX(p)),Math.abs(v.getZ(p)))>=7000)
    assert.ok(Number.isFinite(v.getY(p)))
    high=Math.max(high,v.getY(p))
  }
  assert.ok(high>1650)
  for(const type of [{vis:'Fog'},{time:'Night'},{carrier:true},{route:{}}])
    assert.equal(horizonMesh50(T,scene,{...c,...type},()=>{},true),undefined)
  assert.equal(scene.children.length,1)
})
test('Cloud shadows follow the exact sun ray, bank motion and receiver height, without sharing flight state',()=>{
  const c=make(),group=new T.Group()
  const light=new T.Vector3(...airportLight37(c).direction)
  const cloud=new T.Group()
  cloud.scale.set(1320,380,1240)
  cloud.position.set(12,800,425)
  group.add(cloud)
  const shaders=[c,c,make()].map(f=>{
    const s={fragmentShader:'void main(){}'}
    bind50(s,f,false)
    assert.doesNotMatch(s.fragmentShader,/uniform sampler/)
    return s.uniforms
  })
  assert.equal(shaders[0].casts50,shaders[1].casts50)
  moveSun50(c,group,light,.55)
  const b=shaders[0].casts50.value[0]
  assert.ok(Math.abs(b.x-(12-800*light.x/light.y))<.001)
  assert.ok(b.w>0 && b.w<.55)
  const z=b.y
  group.position.z=83
  moveSun50(c,group,light,.55)
  assert.equal(Math.round(b.y-z),83)
  assert.equal(shaders[2].casts50.value[0].w,0)
  const rebuilt=new T.Group(),newCloud=cloud.clone()
  newCloud.position.x+=500
  rebuilt.add(newCloud)
  const x=b.x
  moveSun50(c,rebuilt,light,.55)
  assert.equal(Math.round(b.x-x),500)
  rebuilt.remove(newCloud)
  moveSun50(c,rebuilt,light,.55)
  assert.equal(b.w,0)
})
test('Polymer coat reuses the flight environment, preserves the base shader and leaves glazing and lamps alone',()=>{
  const jet=new T.Group(),sky=new T.DataTexture()
  const mat=new T.MeshPhysicalMaterial(),glass=new T.MeshStandardMaterial()
  mat.name='Airfoil • pressure shell'
  const saved=glass.onBeforeCompile
  jet.add(new T.Mesh(undefined,mat),new T.Mesh(undefined,glass))
  glaze50(jet,make(),sky)
  const s={uniforms:{},fragmentShader:'#include <opaque_fragment>'}
  mat.onBeforeCompile(s)
  assert.equal(s.uniforms.skyFilm50.value,sky)
  assert.equal(glass.onBeforeCompile,saved)
  assert.equal(s.fragmentShader.split('#include <opaque_fragment>').length,2)
})
test('All texture tiers match both Cycles bake records and the same procedural source',()=>{
 const receipt=readFileSync('render50.json','utf8'),large=readFileSync('render50-4.json','utf8')
 const a=JSON.parse(receipt),b=JSON.parse(large)
 assert.deepEqual(a.source,b.source)
 assert.equal(a.source.gpu,true)
 assert.equal(a.source.device,'cuda:0')
 assert.match(a.source.cycles,/Cycles CUDA/)
 const source=readFileSync('surface50.py','utf8').replace(/\r\n/g,'\n')
 assert.equal(createHash('sha256').update(source).digest('hex'),a.source.source_sha256)
 for(const tier of ['-1','','-4'])for(const name of ['life50','land50']){
   const data=readFileSync('public/'+name+tier+'.webp')
   assert.ok((tier==='-4'?large:receipt).includes(createHash('sha256').update(data).digest('hex')))
   if(tier==='-4')assert.ok(data.length<4800000)
 }
})
test('Mobile texture pairs stay below 660 KB, desktop below 2.5 MB, no boot preloads',()=>{
  const sw=readFileSync('public/sw.js','utf8')
  for(const suffix of ['-1','']){
    let sum=0
    for(const family of ['land50','life50']){
      const file=family+suffix+'.webp'
      const bytes=readFileSync('public/'+file)
      assert.equal(bytes.toString('ascii',8,12),'WEBP')
      assert.ok(!sw.includes("'/"+file+"'"))
      sum+=bytes.length
    }
    assert.ok(sum< (suffix?660000:2500000))
  }
  for(const mod of ['range50','finish50','leh50','lehScene50','lehLots50','roof50'])
    assert.ok(sw.includes('/'+mod+'.js'))
})
import {materialTier50,sheetName50,load45} from './public/surface15.js'
import {frame45} from './public/tiles45.js'
import {wanted45,approachTiles50} from './public/stream45.js'
import {entry50} from './public/leh50.js'
import leh from './public/site-IXL.js'

test('Valley approach uses only spare slots, avoids duplicate requests and leaves diversions alone',()=>{
 const f={x:entry50.x,z:entry50.z,heading:33},frame=frame45(leh)
 for(const phone of [true,false]){
   const list=wanted45(frame,f,null,phone)
   const expanded=approachTiles50(list,frame,f,null,phone)
   assert.deepEqual(expanded.slice(0,list.length),list)
   assert.equal(new Set(expanded.map(a=>a.key)).size,expanded.length)
   assert.ok(expanded.length>(list.length||0))
   assert.ok(expanded.length<=(phone?6:10))
   assert.equal(approachTiles50(list,frame,{...f,x:3030},null,phone),list)
 }
})
test('A missing native map falls back to normal. Only desktop UHD requests the large image',async t=>{
 const c=make(),log=[]
 assert.equal(sheetName50(c,'life50'),'life50')
 materialTier50(c,'uhd')
 assert.equal(sheetName50(c,'life50'),'life50-4')
 const previous=globalThis.Image
 const touch=globalThis.matchMedia
 t.after(()=>{globalThis.Image=previous;globalThis.matchMedia=touch})
 globalThis.Image=class {
   async decode(){
     log.push(this.src)
     if(this.src.endsWith('-4.webp'))throw Error('Offline')
     this.naturalWidth=this.naturalHeight=2048
   }
 }
 assert.equal((await load45('life50-4')).naturalWidth,2048)
 assert.deepEqual(log,['/life50-4.webp','/life50.webp'])
 materialTier50(c,'auto')
 assert.equal(sheetName50(c,'life50'),'life50')
 globalThis.matchMedia=()=>({matches:true})
 materialTier50(c,'uhd')
 assert.equal(sheetName50(c,'life50'),'life50')
})

