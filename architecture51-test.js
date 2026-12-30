import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from './public/three.js'
import {loadSite} from './public/geography.js'
import ports from './public/ports.js'
import {station51,frontage51,stationFinish51} from './public/architecture51.js'
import {massing47} from './public/massing47.js'
import {hallFace37} from './public/ground37.js'
import {obstacles,runwayClearance,terminalHeight} from './public/collision41.js'
import {yards51} from './public/tilePaint45.js'
import {bays51} from './public/facades41.js'

function inspect(scene,stats){
  assert.ok(stats.stations>0&&stats.stations<=30)
  assert.ok(stats.halls<=17&&stats.docks<=9&&stats.triangles<14500)
  assert.ok(stats.draws<=2&&stats.draws===scene.children.length)
  const materials=new Set()
  let sum=0
  for(const mesh of scene.children){
    materials.add(mesh.material)
    const {attributes:a,index}=mesh.geometry
    for(const k of ['position','normal','typeStation51','color']){
      assert.ok(a[k].array.every(Number.isFinite))
      assert.equal(a[k].count,a.position.count)
    }
    assert.ok(Number.isFinite(mesh.geometry.boundingSphere.radius))
    assert.ok(index.array.every(x=>x<a.position.count))
    sum+=index.count/3
  }
  assert.equal(sum,stats.triangles)
  assert.equal(materials.size,1)
}
function synthetic(wet=false,taxi=false){
  const a=ports.find(a=>a.id==='BOM'),scene=new T.Scene(),structures=obstacles()
  const geo={altitude:(x,z)=>wet&&z<0?-14:0,ground:(x,z)=>wet&&z<0?7:5,
    osm:{apron:[[207,100,301,100,301,800,207,800]],taxi:taxi?[[282,80,282,900]]:[]}}
  const c={a,geo,time:'Day',date:'2026-12-30'}
  const safe=runwayClearance([[a.rwy,0,0,0,a.len,50]])
  const p=[300,305,340,305,340,445,300,445]
  const hall=hallFace37(p,0,12)
  hall.span51=frontage51(p,hall);hall.eave=12
  const stats=station51(c,scene,[hall],{safe,structures,occupied(){}})
  return {scene,stats,structures}
}
test('Approach lights gain deep foundations and never create an invisible flight obstruction',()=>{
  const sea=synthetic(true),land=synthetic()
  for(const {scene,stats,structures} of [sea,land]){
    inspect(scene,stats)
    for(let z=-908;z<2900;z+=19)assert.equal(structures.roof(0,z),-Infinity)
  }
  assert.equal(sea.stats.trestles,30)
  assert.equal(land.stats.trestles,0)
  assert.ok(sea.stats.triangles>land.stats.triangles)
})
test('Boarding bridges attach to clear apron edges, avoid taxi centrelines and have collision volumes',()=>{
  const clear=synthetic(),blocked=synthetic(false,true)
  assert.equal(clear.stats.halls,1)
  assert.equal(clear.stats.docks,1)
  assert.equal(blocked.stats.docks,0)
  let high=-Infinity
  for(let x=277;x<292;x++)for(let z=308;z<444;z++)high=Math.max(high,clear.structures.roof(x,z))
  assert.ok(high>6)
})
test('All airport surveys fit the bounded two-draw station pass with no duplicate airport material',async()=>{
  const old={document:globalThis.document,fetch:globalThis.fetch}
  const survey=[]
  try{
    globalThis.document={}
    globalThis.fetch=async url=>new Response(readFileSync(url))
    for(const a of ports){
      const m=await loadSite(a)
      const safe=runwayClearance([[a.rwy,0,0,0,a.len,50],...(m.others||[])])
      const structures=obstacles(),scene=new T.Scene(),halls=[]
      for(const [area,h,pts] of m.osm.buildings){
        if(area<1250)continue
        let x=0,z=0,n=0
        for(let i=0;i<pts.length;i+=2){x+=pts[i];z+=pts[i+1];n++}
        x/=n;z/=n
        if(z< -180||z>a.len+180)continue
        const y=m.altitude(x,z),e=terminalHeight(area,h)
        const hall=hallFace37(pts,y,e)
        if(hall&&safe(hall.x,hall.z,120))halls.push({...hall,eave:e,span51:frontage51(pts,hall)})
        structures.add(x,z,1,1,y+e,0,pts,y-4)
      }
      const stats=station51({a,geo:m,time:'Day',date:'2026-12-30'},scene,halls,{safe,structures,occupied(){}})
      inspect(scene,stats)
      survey.push(stats)
    }
  }finally{
    globalThis.fetch=old.fetch
    if(old.document===undefined)delete globalThis.document
    else globalThis.document=old.document
  }
  assert.ok(survey.filter(b=>b.halls).length>=32)
  assert.ok(survey.filter(b=>b.docks).length>=12)
})
test('Day and night surfaces include reflected light, service lamps and antialiased gallery edges',()=>{
  for(const time of ['Day','Night']){
    const mat=stationFinish51({a:ports[0],time,date:'2026-12-30'})
    const s={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'}
    mat.onBeforeCompile(s)
    assert.equal(s.uniforms.dusk51.value,time==='Day'?0:1)
    assert.ok(s.uniforms.light51.value.toArray().every(Number.isFinite))
    assert.match(s.fragmentShader,/reflected51/)
    assert.match(s.vertexShader,/typeStation51/)
    assert.doesNotMatch(s.fragmentShader,/sampler/)
    mat.dispose()
  }
  assert.match(bays51,/stripe48/)
  assert.doesNotMatch(bays51,/sampler|texture\(/)
})
test('Sawtooth halls, notched apartment blocks and glass lanterns stay within surveyed bounds',()=>{
  const kinds=new Set()
  for(const [style,h] of [[0,13],[1,66],[2,12]])for(let k=1;k<=80;k++){
    const ring=[[-22,-13],[22,-13],[22,13],[-22,13]].map(([x,y])=>({x,y}))
    const mesh={vertices:[],normals:[],indices:[],uv:[],metric(){}}
    const profile=massing47(mesh,ring,1,0,0,5,2,1144,h,style+k/81,{cs:1,sn:0},'HYD',500,1)
    if(!profile)continue
    kinds.add(profile.kind)
    assert.equal(mesh.indices.length/3,10+profile.cost)
    for(let i=0;i<mesh.vertices.length;i+=3){
      const [x,y,z]=mesh.vertices.slice(i,i+3)
      assert.ok(Math.abs(x)<=22&&Math.abs(z)<=13&&y>=2&&y<=h+5)
    }
  }
  for(const k of ['saw','wing','lantern'])assert.ok(kinds.has(k))
})
test('A worker court stays out of mapped water and an elevated floor, and stops at a roadside kerb',()=>{
  const pts=[],g={beginPath(){},moveTo(x,z){pts.push([x,z])},lineTo(x,z){pts.push([x,z])},closePath(){},fill(){}}
  const p=[0,0,35,0,30,13,0,12]
  const draw=(water=[],meta={})=>yards51(g,[[320,8,p,0,0,0,meta]],[[6,[-5,-12,40,-12]]],
    water,[1,1,1],36,true,true)
  assert.equal(draw().serviced,1)
  assert.ok(pts.every(([x,z])=>z<=0&&z>-9&&x>=0&&x<=35))
  assert.equal(draw([['water',[-10,-16,42,-16,42,-6,-10,-6]]]).yards,0)
  assert.equal(draw([],{base:3}).yards,0)
})
