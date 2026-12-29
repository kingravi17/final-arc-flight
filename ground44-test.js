import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ports from './public/ports.js'
import { mappedGround44, landRaster44, dryness44, fieldGuard37, paintFields37 } from './public/ground37.js'
import {plantTrees} from './public/relief.js'

const square=(x,z,r)=>[x-r,z-r,x+r,z-r,x+r,z+r,x-r,z+r]
const sample=()=>({
  twin44:{source:{extent:[-500,-500,500,500]},land:[
    ['meadow',square(100,0,42),'w1',[]],
    ['reservoir',square(0,0,360),'r2',[square(-100,0,70)]],
    ['residential',square(10,-100,65),'r3',[]],
  ]},
  osm:{fields37:[['wood',square(0,0,94)],['wood',square(1800,0,110)]]}
})
test('Surveyed land tracks nested features, holes and untouched outer parcels',()=>{
  const geo=sample(), fields=mappedGround44(geo)
  assert.equal(fields,mappedGround44(geo))
  assert.deepEqual(fields.map(r=>r[0]),['water','wood','grass'])
  assert.deepEqual(geo.twin44.land.map(r=>r[0]),['meadow','reservoir','residential'])
  const guard=fieldGuard37(fields)
  assert.equal(guard.kind(0,250),'water')
  assert.equal(guard.kind(100,0),'grass')
  assert.equal(guard.kind(-100,0),null)
  assert.equal(guard(-100,0,12,12),false)
  assert.equal(guard.kind(1800,0),'wood')
  assert.equal(guard.kind(-8000,0),null)
  assert.equal(mappedGround44({osm:geo.osm}),geo.osm.fields37)
})

test('Colour and classification use the same polygon holes and runway clearance',()=>{
  const geo=sample(),ops=[]
  const ctx=new Proxy({}, {get:(obj,key)=>obj[key]??((...args)=>ops.push([key,...args]))})
  const old=globalThis.document,query=globalThis.matchMedia
  try{
    globalThis.document={createElement:()=>({getContext:()=>ctx})}
    const original={}
    const runway=[['09R',0,0,0,4260,60]]
    assert.equal(landRaster44({osm:{}},original,runway),original)
    for(const touch of [true,false]){
      globalThis.matchMedia=()=>({matches:touch})
      const map=landRaster44(geo,original,runway)
      assert.equal(map.width,touch?768:1536)
      assert.equal(map.height,map.width)
      assert.equal(ctx.lineWidth,84)
      assert.deepEqual(ops.at(-2),['stroke'])
      assert.deepEqual(ops.at(-1),['stroke'])
      const transform=ops.find(o=>o[0]==='setTransform')
      assert.equal(transform[1],map.width/15360)
      assert.equal(transform[4],map.width/15360)
      assert.equal(ops.filter(o=>o[0]==='fill'&&o[1]==='evenodd').length,6)
      ops.length=0
    }
    paintFields37(ctx,mappedGround44(geo),.71,true)
    assert.equal(ops.filter(o=>o[0]==='closePath').length,4)
    assert.equal(ops.filter(o=>o[0]==='fill'&&o[1]==='evenodd').length,3)
    assert.equal(ops.filter(o=>o[0]==='stroke').length,0)
  }finally{
    if(old===undefined)delete globalThis.document
    else globalThis.document=old
    if(query===undefined)delete globalThis.matchMedia
    else globalThis.matchMedia=query
  }
})

test('Vegetation placements avoid mapped water and open airport grass',()=>{
  const geo={altitude:()=>0,ground:()=>0,survey44:{inAirport:()=>true,inScope:()=>true}}
  const c={a:ports.find(a=>a.id==='HYD'),geo}
  const trees=[]
  const guard={kind:(x,z)=>x>900?'wood':x<0?'water':'grass'}
  plantTrees(c,trees,()=>true,()=>false,()=>null,guard)
  assert.ok(trees.length>100&&trees.length<=4800)
  for(const [x] of trees)assert.ok(x>900)
})

test('All airport data layers support bounded terrain lookup and climate fallbacks',()=>{
  const profiles=new Map()
  let natural=0,water=0
  for(const a of ports){
    const d=JSON.parse(readFileSync(new URL('./public/twin44-'+a.id+'.json',import.meta.url),'utf8'))
    const features=mappedGround44({twin44:d})
    const mask=fieldGuard37(features)
    assert.ok(!features.length||mask)
    profiles.set(a.id,dryness44(a))
    for(const [kind,p,id,holes] of features){
      assert.ok(p.length>=6&&p.length%2===0&&id)
      assert.ok(holes.every(q=>q.length>=6&&q.length%2===0))
      natural++
      if(kind==='water')water++
    }
  }
  assert.ok(natural>500&&water>10)
  assert.ok(profiles.get('HYD')>profiles.get('COK'))
  assert.ok(profiles.get('DXB')>profiles.get('HYD'))
})

import {loadSite} from './public/geography.js'
import {merge44} from './public/twin44.js'
import {mappedWater44} from './public/water44.js'
import {daily,start,step} from './public/flight.js'

test('HYD lake w1187680987 impacts at DEM height on both legacy land and water cells',async()=>{
  const a=ports.find(a=>a.id==='HYD')
  const twin=JSON.parse(readFileSync(new URL('./public/twin44-HYD.json',import.meta.url),'utf8'))
  const geo=merge44({...await loadSite(a)},twin)
  const c={...daily('2026-12-26'),a,geo,cross:0,head:0,gust:0,aircraft:0}
  for(const [z,kind] of [[-920,2],[-980,7]]){
    const x=-1500
    assert.equal(geo.ground(x,z),kind)
    assert.equal(mappedWater44(geo,a,x,z),true)
    for(const delta of [3,-.1]){
      const f=Object.assign(start(c),{x,z,h:geo.altitude(x,z)+delta})
      step(f,c,{x:0,y:0,throttle:48},1/60)
      if(delta>0)assert.ok(!f.done&&!f.crash)
      else{
        assert.equal(f.crash,'Water impact')
        assert.equal(f.h,geo.altitude(f.x,f.z))
      }
    }
    assert.equal(geo.ground(x,z),kind)
  }
})

test('Mapped impact preserves nested dry fields, islands, runway shoulders and ocean fallback',()=>{
  const a=ports.find(a=>a.id==='HYD')
  const geo={...sample(),others:[['08',-300,120,-100,320,44]]}
  assert.equal(mappedWater44(geo,a,160,230),true)
  assert.equal(mappedWater44(geo,a,100,0),false)
  assert.equal(mappedWater44(geo,a,-100,0),undefined)
  assert.equal(mappedWater44(geo,a,0,130),false)
  assert.equal(mappedWater44(geo,a,36,130),false)
  assert.equal(mappedWater44(geo,a,-200,220),false)
  assert.equal(mappedWater44(geo,a,800,430),undefined)
  const c={...daily('2026-12-26'),a:{...a,type:'coast',elev:100},geo:{...geo,ground:()=>7,altitude:()=>22}}
  const f=Object.assign(start(c),{x:800,z:430,h:-31})
  step(f,c,{x:0,y:0,throttle:48},1/60)
  assert.equal(f.crash,'Water impact')
  assert.equal(f.h,-c.a.elev*.3048)
})
