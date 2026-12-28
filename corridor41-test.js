import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cityTile, corridorIndex} from './public/corridor41.js'
import {obstacles} from './public/collision41.js'
import {airframe} from './public/fleet.js'
import {daily,start} from './public/flight.js'
import {warning} from './public/alerts.js'
import {enroute} from './public/enroute.js'

const flight=daily('2026-12-29')
const profile=airframe(flight)
const at=(z,h=75,x=29)=>({z,h,x,roll:0,attitude:0,heading:0,gear:0})
test('Full flight uses the rendered tile bounds and releases them on a tile swap',()=>{
  const walls=cityTile(2)
  walls.add(29,50,-300000,125,17,30,Math.PI/2)
  const cells=new Map([['A',{walls}]]),roof=corridorIndex(cells,[])
  assert.equal(roof(29,295000),175)
  assert.equal(roof(29+13,295000),175)
  assert.equal(roof(29,295000-13),-Infinity)
  const fly=h=>roof.sweep(at(294900,h),at(295100,h),profile)
  assert(fly(75))
  assert.equal(fly(180),undefined)
  cells.get('A').walls=null
  assert.equal(fly(75),undefined)
  cells.clear()
  assert.equal(roof(29,295000),-Infinity)
})
test('A loaded destination survey offsets both altitude and distance in cruise',()=>{
  const map=obstacles()
  map.add(29,-7100,60,75,15,0,null,-8)
  const location={a:{elev:1000},origin:400000,roof:map.roof}
  const roof=corridorIndex(new Map(),[location])
  assert.equal(roof(29,387900),319.8)
  const hit=roof.sweep(at(387800,306),at(388000,306),profile)
  assert.equal(hit.z,387862.5)
  assert(hit.h>304.8&&hit.h<=319.8)
  location.roof=null
  assert.equal(roof(29,387900),-Infinity)
})
test('A low enroute aircraft strikes the first obstruction at speed and stops at contact',()=>{
  const walls=cityTile(2)
  walls.add(29,0,-300046,92,80,2,0)
  walls.add(29,0,-300036,92,80,2,0)
  const geo={altitude:()=>0,ground:()=>4,roof:corridorIndex(new Map([['A',{walls}]]),[])}
  const c={...flight,geo,route:{from:flight.a,to:flight.a,length:600000,cruise:10700},sector:1}
  const f={...start(flight),...at(295000),s:300000,d:300000,vs:0,v:246,vz:127,vx:0,t:34}
  for(let i=0;i<60&&!f.done;i++)enroute(f,c,{x:0,y:0,throttle:45},.02)
  assert(f.done)
  assert.equal(f.crash,'Obstacle impact')
  assert(f.s>300000&&f.s<300020)
  assert.equal(f.s,f.z+5000)
  assert.equal(f.d+f.s,600000)
  assert.equal(f.buildingHit.z,295035)
})

test('A small wing hazard between the old two-second samples warns before impact',()=>{
  const walls=cityTile(1)
  walls.add(45,50,-300075,105,5,.25,0)
  const geo={altitude:()=>0,roof:corridorIndex(new Map([['A',{walls}]]),[])}
  const f={...at(295000,87),s:300000,d:300000,vs:-1,vz:75,vx:0,clearance:87,gear:1}
  const copy={...f}
  for(const sector of [1,2]){
    const c={...flight,sector,geo}
    assert.equal(warning(c,f),'OBSTACLE · PULL UP')
    assert.equal(warning(c,{...f,h:191}),'')
    assert.equal(warning(c,{...f,vx:-50}),'')
    assert.deepEqual(f,copy)
  }
})
