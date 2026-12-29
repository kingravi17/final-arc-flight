import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from './public/three.js'
import {loadSite} from './public/geography.js'
import ports from './public/ports.js'
import {obstacles,runwayClearance} from './public/collision41.js'
import {shadowSlopes37} from './public/daylight37.js'
import {entry50,house50,path50} from './public/leh50.js'
import {cue50,lehScene50,drainage50} from './public/lehScene50.js'
import {homes50,orchard50} from './public/lehLots50.js'

const a=ports.find(i=>i.id==='IXL')
const {fetch,document}=globalThis
let geo
try {
  globalThis.document={}
  globalThis.fetch=async url=>new Response(readFileSync(url))
  geo=await loadSite(a)
} finally {
  globalThis.fetch=fetch
  if(document===undefined)delete globalThis.document
  else globalThis.document=document
}
const base={a,geo,time:'Day',vis:'Clear',date:'2026-12-29'}
const safe=runwayClearance([[a.rwy,0,0,0,a.len,50],...(geo.others||[])])
const {x,z}=cue50

function build(opts={},occupied=()=>false){
  const scene=new T.Scene(),structures=obstacles()
  const surface={defines:{ARC_AIRFIELD:1},onBeforeCompile(){}}
  const stats=lehScene50({...base,...opts},scene,{safe,occupied,structures,surface})
  return {stats,scene,structures,surface}
}
test('IXL valley survey adds homes and orchard rows on dry land outside the airport',()=>{
  assert.ok(geo.survey44?.registration)
  assert.ok(homes50.length>260 && orchard50.length>550)
  for(const [u,v] of [...homes50,...orchard50]){
    assert.ok(safe(u,v,145))
    assert.notEqual(geo.ground(u,v),7)
  }
  for(const [lo,hi] of [[-7200,-4900],[-4900,-3400],[-3400,-1600],[-1600,-500]]){
    for(const set of [homes50,orchard50])assert.ok(set.some(([,v])=>v>=lo&&v<hi))
  }
})
test('The IXL roof matches the flying cue, catches a low pass and leaves the intended approach clear',()=>{
  assert.deepEqual({x,z},house50)
  const {structures,stats}=build({practice:true,leh50:'guided'})
  assert.ok(stats.landmark)
  const ridge=geo.altitude(x,z)+cue50.ridge
  assert.equal(structures.roof(x,z),ridge)
  assert.ok(structures.sweep({x,z:z-30,h:ridge-5},{x,z:z+30,h:ridge-5},null))
  for(let v=entry50.z;v< -20;v+=20){
    assert.ok(!structures.sweep(path50(v),path50(v+20),null))
  }
  const [u,v,w,d,h]=homes50[0]
  assert.ok(structures.roof(u,v)>=geo.altitude(u,v)+h*.1-.01)
  assert.ok(!Number.isFinite(structures.roof(0,400)))
})
test('The unassisted valley is built in one pass with typed, lit and bounded geometry',()=>{
  const {stats,scene}=build()
  assert.ok(stats.homes===homes50.length&&stats.trees>650&&stats.landmark)
  assert.ok(stats.batches<=7&&stats.triangles<50000)
  const materials=new Set(),types=new Set()
  for(const mesh of scene.children){
    assert.ok(mesh.receiveShadow && mesh.material.userData.leh50)
    materials.add(mesh.material)
    const g=mesh.geometry,{position,normal,color,surfaceType50}=g.attributes
    assert.ok(Number.isFinite(g.boundingSphere.radius))
    for(const attr of [normal,color,surfaceType50]){
      assert.equal(attr.count,position.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    for(const type of surfaceType50.array)types.add(type)
    for(const index of g.index.array)assert.ok(index<position.count)
  }
  assert.equal(materials.size,1)
  for(const t of [1,2,3,5,6,7,8,9])assert.ok(types.has(t))
  const night=build({time:'Night',leh50:'visual'})
  assert.deepEqual(night.stats,stats)
  assert.deepEqual(night.scene.children[0].geometry.attributes.position.array,scene.children[0].geometry.attributes.position.array)
})
test('Live reservations win, the turn aid stays in place and no other airport is changed',()=>{
  const {stats}=build({},()=>true)
  assert.ok(stats.landmark&&stats.homes===0&&stats.trees===0&&stats.lodges===0)
  for(const opts of [{a:{id:'DEL'}},{carrier:true},{hudson:true}]){
    const {scene,stats}=build(opts)
    assert.equal(stats,undefined)
    assert.equal(scene.children.length,0)
  }
})
test('Leh turn has linked illustrative settlements and a field pass reusing terrain samples',()=>{
  const {surface,stats,structures}=build()
  assert.ok(stats.lodges>=12&&stats.trees>=800)
  assert.equal(surface.defines.ARC_AIRFIELD,1)
  assert.equal(surface.defines.FA_IXL_TERRACES50,1)
  const shader={fragmentShader:'surface*=cloud50(arcSurface.xyz);'}
  surface.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/fieldAlbedo37/)
  assert.match(shader.fragmentShader,/cloud50\(arcSurface.xyz\)/)
  assert.doesNotMatch(shader.fragmentShader,/sampler|texture2D/)
  for(let u=-180;u<=180;u+=35)for(let v=-600;v<a.len+120;v+=50)
    assert.equal(structures.roof(u,v),-Infinity)
})
test('Leh two-layer gravel verges follow the same rounded sunlit track across the terrain and contact maps',()=>{
  function painter(){
    const strokes=[],shadows=[]
    let path=[]
    const ctx={canvas:{width:2048,height:2048},save(){},restore(){},translate(){},rotate(){},
      beginPath(){path=[]},moveTo(...a){path.push(a)},lineTo(...a){path.push(a)},
      quadraticCurveTo(...a){path.push(a)},ellipse(){},closePath(){},fillRect(){},setTransform(){},
      stroke(){strokes.push({path,width:this.lineWidth,color:this.strokeStyle})},
      fill(){if(this.fillStyle==='#00a900')shadows.push(path)}}
    return {ctx,strokes,shadows}
  }
  const ground=painter(),contact=painter()
  lehScene50(base,new T.Scene(),{safe,occupied:()=>false,structures:obstacles(),
    ground:ground.ctx,contact:contact.ctx})
  const curves=map=>map.strokes.filter(o=>o.color.startsWith('#')&&o.path.some(p=>p.length===4))
  const lane=curves(ground),overlay=curves(contact)
  assert.equal(lane.length,6)
  assert.equal(overlay.length,6)
  for(let i=0;i<lane.length;i++){
    assert.deepEqual(lane[i].path,overlay[i].path)
    assert.ok(lane[i].path.flat().every(Number.isFinite))
    if(i%2===0)assert.ok(lane[i].width>lane[i+1].width&&overlay[i].width>overlay[i+1].width)
  }
  const fans=ground.strokes.filter(o=>o.color.startsWith('rgba('))
  assert.ok(fans.length>80)
  assert.ok(fans.every(o=>o.path.flat().every(Number.isFinite)))
  assert.ok(ground.strokes.indexOf(fans.at(-1))<ground.strokes.indexOf(lane[0]))
  const first=contact.shadows[0]
  assert.equal(first.length,6)
  const {east,forward}=shadowSlopes37(base)
  const angle=cue50.angle
  const along=(first[2][0]-first[1][0])*Math.cos(angle)-(first[2][1]-first[1][1])*Math.sin(angle)
  const across=(first[2][0]-first[1][0])*Math.sin(angle)+(first[2][1]-first[1][1])*Math.cos(angle)
  assert.ok(Math.abs(along-11.8*east)<.001&&Math.abs(across-11.8*forward)<.001)
})
test('IXL arid fan channels descend the registered DEM and remain separate from the river, runway and physics',()=>{
  const lines=drainage50(geo)
  assert.equal(drainage50(geo),lines)
  assert.ok(lines.length>=30&&lines.length<=84)
  assert.ok(lines.some(q=>q.depth===2))
  const traces=new Set(lines.filter(q=>q.depth===0).flatMap(q=>q.points.map(p=>p.join(','))))
  let entry=0,branches=0
  for(const {points,depth,scale} of lines){
    if(depth===1&&traces.has(points[0].join(',')))branches++
    let previous=Infinity
    assert.ok(points.length<=60&&scale>0&&scale<=1.4)
    for(const [u,v] of points){
      const y=geo.altitude(u,v)
      assert.equal(geo.ground(u,v),5)
      assert.ok(v< -2600 && safe(u,v,200))
      assert.ok(y<previous)
      previous=y
      if(u>=-1500&&u<=-600&&v>=-7300&&v<=-4500)entry++
    }
  }
  assert.ok(entry>180&&branches>10)
  const flat={...geo,altitude:()=>15}
  assert.deepEqual(drainage50(flat),[])
  const wet={...geo,ground:()=>7}
  assert.deepEqual(drainage50(wet),[])
})
