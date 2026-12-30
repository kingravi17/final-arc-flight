import {readFileSync} from 'node:fs'
import {loadSite} from './public/geography.js'
import ports from './public/ports.js'
import {frame45} from './public/tiles45.js'
import {path50,house50,entry50} from './public/leh50.js'
import {practiceAirport54,strip54} from './public/lehRunway54.js'
const prev={fetch:globalThis.fetch,document:globalThis.document}
globalThis.document={}
globalThis.fetch=async url=>new Response(readFileSync(url))
const a=practiceAirport54(ports.find(i=>i.id==='IXL')),m=await loadSite(a)
const f=frame45(m)

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {width44} from './public/runways44.js'
import {registration54} from './public/lehRunway54.js'
import {daily,start,step,clamp} from './public/flight.js'
import {surveyEntry54,survey54,advice50,arrival50} from './public/leh50.js'
const legacy=ports.find(i=>i.id==='IXL'),ranked=await loadSite(legacy)
assert.equal(await loadSite(a),m)
globalThis.fetch=prev.fetch
if(prev.document===undefined)delete globalThis.document
else globalThis.document=prev.document
function coords(frame,x,z){
  const u=x+frame.dx,v=z+frame.dz
  return [frame.lat+(-u*frame.sin+v*frame.cos)/111319.4908,
    frame.lon+(u*frame.cos+v*frame.sin)/frame.east]
}
function gap(p,q){return Math.hypot((p[0]-q[0])*111319.4908,(p[1]-q[1])*f.east)}
test('Both map ends match runway 07, without changing ranked flights or other sites',()=>{
  assert.equal(a.rwy,'07')
  assert.equal(a.hdg,69)
  assert.equal(a.len,2774)
  assert.equal(width44(a),45)
  assert.equal(m.practice07,true)
  assert.equal(legacy.rwy,'07L')
  assert.equal(legacy.len,2755)
  assert.notEqual(ranked,m)
  assert.equal(practiceAirport54(ports[0]),ports[0])
  assert.ok(gap(coords(f,0,0),strip54.near)<.1)
  assert.ok(gap(coords(f,0,a.len),strip54.far)<10)
  assert.ok(gap(coords(frame45(ranked),0,0),strip54.near)>170)
  const raw=JSON.parse(readFileSync('public/twin44-IXL.json'))
  assert.ok(registration54(raw.source,raw.lines).thresholdError<8)
  assert.equal(registration54(raw.source,raw.lines.filter(l=>l[3]!==strip54.way)),null)
  const p=raw.lines.find(l=>l[3]===strip54.way)[1]
  p[0]+=140
  assert.equal(registration54(raw.source,raw.lines),null)
})
test('Practice registration preserves ground lots in geographic coordinates',()=>{
  for(const lot of [[-222,-5487,120,0],[-1985,-3300,14,12,100,22]]){
    const rows=[lot]
    const [moved]=m.lehLots54(rows)
    assert.deepEqual(moved.slice(2,5),lot.slice(2,5))
    assert.ok(gap(coords(frame45(ranked),...lot),coords(f,...moved))<.001)
    assert.equal(m.lehLots54(rows)[0],moved)
    assert.notEqual(lot,moved)
  }
})
const base={...daily('2026-12-29'),practice:true,a,geo:m,leh50:'survey',hard:false,
 time:'Day',vis:'Clear',cross:0,head:0,gust:0,wet:false,target:1600}
test('Mapped valley entry and tangent respect simulator reference points with smooth turn',()=>{
  assert.ok(arrival50(base))
  assert.ok(!arrival50({...base,practice:false}))
  const p=surveyEntry54
  assert.ok(gap(coords(f,p.x,p.z),[34+8.5/60,77+27.6/60])<.1)
  const dz=-3541.174-p.z, end=p.x+Math.tan(p.angle)*dz
  assert.ok(gap(coords(f,end,p.z+dz),[34+7.2/60,77+29.7/60])<.1)
  for(const z of [survey54.turn,survey54.final]){
    const a=path50(z-.01,survey54),b=path50(z+.01,survey54)
    assert.ok(Math.abs(a.angle-b.angle)<.0001)
    assert.ok(Math.abs(a.x-b.x)<.035)
  }
  for(let z=p.z;z< -2300;z+=4){
    const q=path50(z,survey54)
    assert.ok(q.h-m.altitude(q.x,z)>125)
  }
  assert.equal(advice50(base,start(base)).prompt,undefined)
})
for(const cross of [0,-9,9])test('Mapped valley with '+cross+' kt crosswind to full stop',()=>{
  const c={...base,cross},f=start(c),u={x:0,y:0,gear:1,flaps:1,throttle:48}
  assert.ok(Math.abs(Math.atan2(f.vx,f.vz)-surveyEntry54.angle)<1e-6)
  const phases=new Set()
  let max=0
  for(let i=0;i<60*150&&!f.done;i++){
    phases.add(advice50(c,f)?.phase)
    const r=path50(f.z,survey54)
    max=Math.max(max,Math.abs(f.x-r.x))
    const target=path50(f.z+Math.max(200,f.vz*4),survey54)
    const heading=Math.atan2(target.x-f.x,target.z-f.z)
    const bank=Math.atan(2*Math.hypot(f.vx,f.vz)*Math.sin(heading-Math.atan2(f.vx,f.vz))/(9.80665*4))*180/Math.PI
    u.x=clamp(bank/30,-1,1)
    if(f.h<5&&!f.ground){u.y=.30;u.throttle=0}
    if(f.z>340)u.brake=true
    step(f,c,u,1/60)
  }
  assert.ok(phases.has('VALLEY ENTRY')&&phases.has('LEFT TURN')&&phases.has('JOIN FINAL'))
  assert.ok(f.done&&f.ground&&!f.crash,f.crash||'landing incomplete')
  assert.ok(max<125,String(max))
  assert.ok(Math.abs(f.contact.offset)<10)
  assert.ok(f.z<a.len)
})

import * as T from './public/three.js'
import {pass54} from './public/peaks54.js'
import {createHash} from 'node:crypto'
test('Outer relief matches the high-resolution grid at all shared sample positions',()=>{
  const field=new Uint16Array(readFileSync('public/relief54-IXL.bin').buffer)
  assert.equal(m.peaks54?.length,252*286)
  assert.ok(!ranked.peaks54)
  let n=0
  for(let z=-7200;z<=7200;z+=800)for(let x=-7200;x<=7200;x+=800){
    const elevation=field[x/32+240+(z/32+240)*481]/10
    const ridge=m.peaks54[(x+14600)/200+(z+14000)/200*252]
    assert.ok(Math.abs(elevation-ridge)<.501)
    n++
  }
  assert.equal(n,361)
  for(const phone of [false,true]){
    const scene=new T.Scene()
    const mesh=pass54(T,scene,base,()=>{},phone)
    assert.equal(scene.children.length,1)
    const {position}=mesh.geometry.attributes
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(mesh.geometry.index.count/3 < (phone?16000:37000))
    mesh.geometry.dispose();mesh.material.dispose()
  }
})
test('Production Leh texture variants match a verified Cycles CUDA render',()=>{
  const proof=JSON.parse(readFileSync('render54.json','utf8'))
  assert.equal(proof.preview,false)
  assert.equal(proof.source.gpu,true)
  assert.match(proof.source.cycles,/Cycles CUDA/)
  assert.deepEqual(proof.outputs.map(f=>f.size).sort((a,b)=>a-b),[1024,2048,4096])
  for(const asset of proof.outputs){
    const data=readFileSync('public/'+asset.file)
    assert.equal(createHash('sha256').update(data).digest('hex'),asset.sha256)
  }
})
