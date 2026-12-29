import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {daily,start,step} from './public/flight.js'
import ports from './public/ports.js'
import {loadSite} from './public/geography.js'
import {merge44} from './public/twin44.js'
import {tile45,frame45} from './public/tiles45.js'
import {coverage45} from './public/coverage45.js'
import {imagery45} from './public/imagery45.js'
import {centres45,metro45} from './public/metro45.js'
import {photoFrame45} from './public/metroSurface45.js'
import {surface45} from './public/lattice45.js'
import {bake45} from './public/streetMesh45.js'
import {rollingIndex45,wanted45} from './public/stream45.js'
import {obstacles} from './public/collision41.js'

const file=name=>readFileSync(new URL('./public/'+name,import.meta.url))
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
async function city(a){
  const geo=await loadSite(a)
  if(!geo.twin44)merge44(geo,JSON.parse(file('twin44-'+a.id+'.json')))
  return {...daily('2026-12-28'),a,geo,practice:true,city45:true,aircraft:0,time:'Day',vis:'Clear',wet:false,hard:false,cross:0,head:0,gust:0}
}
test('All city starts are in flight above packaged map data, default starts stay on final',async()=>{
  assert.equal(ports.length,36)
  for(const a of ports){
    const c=await city(a),f=start(c),frame=frame45(c.geo),p=imagery45[a.id]
    assert.equal(start({...c,practice:false}).z,-4550)
    assert.equal(start({...c,city45:false}).z,-4550)
    assert.ok(f.clearance>=295&&f.gear===0&&f.flaps===0&&f.power>0,a.id)
    const shot=photoFrame45(c.geo,frame,p)
    const ctr=metro45(c.geo)
    assert.deepEqual(shot.origin,[ctr.x,ctr.z])
    assert.deepEqual([p.lat,p.lon],centres45[a.id])
    assert.ok(Math.abs((shot.north[0]*-frame.sin+shot.north[1]*frame.cos)*p.size-1)<1e-6)
    assert.ok(p.coverage>.99&&p.clearFraction>.97&&p.metresPerPixel===10)
    assert.equal(digest(file(p.asset)),p.sha256)
    const visible=wanted45(frame,f,null,true)
    assert.ok(visible.length>0&&visible.length<=6)
    assert.ok(wanted45(frame,f,null,false).length<=10)
    for(let j=0;j<=100;j++){
      const {x,y}=tile45(frame,f.x*j/100,(f.z+4550)*j/100-4550)
      assert.ok(coverage45.has(x+'-'+y),a.id+' near '+j+'%')
    }
  }
})
test('Hyderabad city start holds cruise without yoke input and flies over the mapped area',async()=>{
  const c=await city(ports.find(p=>p.id==='HYD'))
  const f=start(c),{z,h,power}=f
  for(let i=0;i<600;i++)step(f,c,{x:0,y:0,throttle:power,gear:0,flaps:0},1/60)
  assert.ok(!f.done&&!f.stall&&f.clearance>250&&f.z>z+780)
  assert.ok(Math.abs(f.h-h)<8,'cruise altitude change '+(f.h-h))
})
test('Hyderabad district uses real triangles, roof impacts and a bounded phone mesh',async()=>{
  const c=await city(ports.find(p=>p.id==='HYD')),f=start(c),frame=frame45(c.geo)
  const tile=wanted45(frame,f,null,true)[0]
  const grid=surface45(c.geo,tile.corners,true)
  const data=gunzipSync(file('v45-'+tile.key+'.bin'))
  const batch=bake45({...tile,grid,id:c.a.id,frame,strip:[-95,-100,95,-100,95,4500,-95,4500],
    phone:true,fx:f.x,fz:f.z,runways:[[c.a.rwy,0,0,0,c.a.len,50]],options:{outer:true}},data)
  assert.ok(batch.roads>10&&batch.obstacles.length>100&&batch.obstacles.length<=1550)
  const g=batch.geometry
  assert.ok(g.vertices.every(Number.isFinite)&&g.indices.every(i=>i<g.vertices.length/3))
  assert.ok(g.normals.some((n,i)=>i%3===1&&n>.01&&n<.999),'pitched roof planes')
  const index=obstacles()
  for(const params of batch.obstacles)index.add(...params)
  const [x,z,,,top]=batch.obstacles.find(o=>o[6]?.length===8&&o[4]-o[7]>6)
  const active=new Map([[tile.key,{index,ceiling:2000,bounds:[x-20,z-20,x+20,z+20]}]])
  const district=rollingIndex45(active)
  const from={x,z,h:top+30},to={x,z,h:top-1}
  assert.ok(district.sweep(from,to,null))
  active.clear()
  assert.equal(district.sweep(from,to,null),undefined)
})
test('Streamed water respects the airport mask and islands',()=>{
  const square=d=>[-d,-d,d,-d,d,d,-d,d]
  const active=new Map([['sample',{corners:square(100),clip:square(5),water:[[square(60),[square(10)]]],outer:true}]])
  const district=rollingIndex45(active)
  assert.equal(district.water(0,0),undefined)
  assert.equal(district.water(8,0),false)
  assert.equal(district.water(25,0),true)
  assert.equal(district.water(70,0),false)
  assert.equal(district.water(125,0),undefined)
})
test('Bundled districts and the mobile Kaggle materials are intact',()=>{
  assert.equal(coverage45.size,950)
  for(const key of coverage45)assert.ok(gunzipSync(file('v45-'+key+'.bin')).length>2)
  assert.equal(digest(file('ground45-1.webp')),'75059c56c949e2a001e9c52e2db97a3a15dddd621f5dce9b654b6fb127dbf54c')
  assert.equal(digest(file('facades45-1.webp')),'1b449ec83a0ec8d59810ac0258dcb22e1fd3a4cc090e800fee33a22425fdf9c6')
})
