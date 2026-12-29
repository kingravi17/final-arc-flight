import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {frame45,tile45,boundsTile45,decode45} from './public/tiles45.js'
import {paint45} from './public/tilePaint45.js'

const enc=new TextEncoder()
function n(v){
  const bytes=[]
  while(v>=128){bytes.push(v%128+128);v=Math.floor(v/128)}
  bytes.push(v)
  return bytes
}
const text=v=>[...enc.encode(v)]
const bytes=(k,v)=>[...n(k*8+2),...n(v.length),...v]
const value=(k,v)=>[...n(k*8),...n(v)]
const property=v=>bytes(4,typeof v==='string'?bytes(1,text(v)):value(5,v))
const zig=v=>n(v<0?-v*2-1:v*2)
function geom(rings,closed=true){
  let u=0,v=0
  const data=[]
  for(const ring of rings){
    data.push(9)
    for(let i=0;i<ring.length;i+=2){
      if(i===2)data.push(...n(((ring.length/2-1)*8)+2))
      data.push(...zig(ring[i]-u),...zig(ring[i+1]-v))
      u=ring[i];v=ring[i+1]
    }
    if(closed)data.push(15)
  }
  return data
}
function layer(name,tags,g,type=3){
  const props=Object.entries(tags)
  return bytes(3,[...bytes(1,text(name)),...value(15,2),...value(5,4096),
    ...bytes(2,[...value(1,100),...bytes(2,props.flatMap((_,i)=>[i,i])),
      ...value(3,type),...bytes(4,g)]),
    ...props.flatMap(([k])=>bytes(3,text(k))),...props.flatMap(([,v])=>property(v))])
}
const rect=(x,y,w,d)=>[x,y,x+w,y,x+w,y+d,x,y+d]
const ring=(a,b,c,d)=>[a,b,a,b+d,a+c,b+d,a+c,b]
const house=(r,props={render_height:27,render_min_height:5})=>layer('building',props,geom(r))
const origin=frame45({lat:0,lon:0,ang:0})
const decode=(a,x=8192)=>decode45(Uint8Array.from(a),origin,x,8192)

test('Zoom 14 tile bounds, airport registration and projection agree in both hemispheres',()=>{
  for(const lat of [-33.9,17.23,51,70]){
    const m={lat,lon:78.4,ang:1.48,survey44:{registration:{x:34,z:90,sin:Math.sin(.03),cos:Math.cos(.03)}}}
    const f=structuredClone(frame45(m))
    const id=tile45(m,0,0)
    assert.deepEqual(id,tile45(f,0,0))
    const a=boundsTile45(f,id.x,id.y),b=boundsTile45(f,id.x+1,id.y)
    assert.deepEqual(a.slice(2,6),[...b.slice(0,2),...b.slice(-2)])
    assert.deepEqual(tile45(f,(a[0]+a[4])/2,(a[1]+a[5])/2),id)
    const expectedX=Math.floor((m.lon+34/111319.4908*Math.cos(m.ang)/Math.cos(lat*Math.PI/180)+
      90/111319.4908*Math.sin(m.ang)/Math.cos(lat*Math.PI/180)+180)*16384/360)
    assert.equal(id.x,expectedX)
  }
})

test('One grouped building feature can yield several rings and a separate courtyard',()=>{
  const data=decode(house([rect(100,120,100,100),ring(120,140,50,50),rect(300,300,100,100)]))
  assert.equal(data.buildings.length,2)
  const [a,b]=data.buildings
  assert.equal(a[6].holes.length,1)
  assert.equal(b[6].holes.length,0)
  assert.ok(Math.abs(a[0]/b[0]-.75)<.001)
  assert.equal(a[1],27)
  assert.equal(a[6].base,5)
  assert.notEqual(a[6].id,b[6].id)
  assert.equal(decode(house([rect(30,30,50,50)],{hide_3d:1})).buildings.length,0)
})

test('Tile overlap owns normal buildings once and cuts huge clipped halls along shared edge',()=>{
  const left=decode(house([rect(4096-22,100,54,100)]))
  const right=decode(house([rect(-22,100,54,100)]),8193)
  assert.equal(left.buildings.length,0)
  assert.equal(right.buildings.length,1)
  const [a]=decode(house([rect(4096-200,100,264,100)])).buildings
  const [b]=decode(house([rect(-64,100,264,100)]),8193).buildings
  assert.equal(Math.max(...a[2].filter((_,i)=>!(i%2))),Math.min(...b[2].filter((_,i)=>!(i%2))))
})

test('Water and roads clip to tile bounds, honour islands and omit tunnels',()=>{
  const line=geom([[-20,200,4190,200]],false)
  const data=decode([...layer('transportation',{class:'motorway'},line,2),
    ...layer('transportation',{class:'minor',brunnel:'tunnel'},line,2),
    ...layer('water',{class:'lake'},geom([rect(-64,0,4224,400),ring(200,40,80,80)]))])
  const corners=boundsTile45(origin,8192,8192)
  assert.equal(data.roads.length,1)
  assert.equal(data.roads[0][1][0],corners[0])
  assert.equal(data.roads[0][1][2],corners[2])
  assert.equal(data.land.length,1)
  assert.equal(data.land[0][0],'water')
  assert.equal(data.land[0][3].length,1)
})
test('Worker decoder rejects oversized payloads, broken varints and pathological commands',()=>{
  assert.throws(()=>decode45(new Uint8Array(4194305),origin,1,1))
  assert.throws(()=>decode([26,250,6,3]))
  assert.throws(()=>decode([128,128,128]))
  assert.throws(()=>decode(layer('building',{},[9,0,0,...n(2**28+7)])))
  assert.throws(()=>decode(layer('building',{},[9,0,0,...n(2**28+2)])))
  assert.throws(()=>boundsTile45(origin,-1,2))
  assert.deepEqual(decode([]),{buildings:[],roads:[],land:[]})
  if(typeof OffscreenCanvas==='undefined')assert.equal(paint45({},[]),null)
})
for(const [id,x,y] of [['HYD',11762,7388],['JFK',4823,6160],['SIN',12918,8133]]){
 const url=new URL('./public/v45-'+x+'-'+y+'.bin',import.meta.url)
 if(!existsSync(url))continue
 test(id+' bundled city tile has valid, distinct mapped building shells',async()=>{
   const {default:site}=await import('./public/site-'+id+'.js')
   const raw=gunzipSync(readFileSync(url))
   const d=decode45(raw,frame45(site),x,y)
   assert.ok(d.buildings.length>500&&d.roads.length>100&&d.land.length>0)
   assert.ok(d.buildings.every(([a,h,p])=>a>=12&&Number.isFinite(h)&&p.length>=6&&p.every(Number.isFinite)))
   assert.equal(new Set(d.buildings.map(row=>row[6].id)).size,d.buildings.length)
   assert.ok(d.buildings.some(r=>r[6].holes.length))
 })
}
