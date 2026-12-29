import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs'
import ports from './public/ports.js'
import {daily,start,step,measure,clamp,grade} from './public/flight.js'
import {loadSite} from './public/geography.js'
import {city38} from './public/scene38.js'
import {merge44,aligned44} from './public/twin44.js'
import {runways44,width44} from './public/runways44.js'
import {runwayClearance,obstacles,terminalHeight} from './public/collision41.js'
import {pixelBudget} from './public/performance15.js'

const data=id=>JSON.parse(readFileSync(new URL('./public/twin44-'+id+'.json',import.meta.url)))
test('Every airport has a source match and builds an indexed survey with finite vertices',async()=>{
 const details=process.env.ARC_BUILDINGS44
 if(details)writeFileSync(details,'site,row_0based,source_id,layer,game_height_m,gameplay_filter\n')
 const report=['airport,source_outlines,city_rendered,airfield_clearance_pass,tower,excluded_by_game,registration,width_m,osm_ref,source_review']
 assert.equal(ports.length,36)
 assert.deepEqual(Object.keys(runways44).sort(),ports.map(a=>a.id).sort())
 let total=0
 for(const a of ports){
   const id=a.id, r=runways44[id], d=data(id),m=await loadSite(a)
   const raw=JSON.stringify(d.source)
   assert.equal(r.ref,a.rwy,id)
   assert.equal(r.length,a.len,id)
   assert.ok(width44(a)>=18&&width44(a)<=90,id)
   assert.ok(aligned44(m,d),id)
   assert.equal(d.source.audit.outlines,d.buildings.length,id)
   const selected=new Set(),built=details?new Map():null
   merge44(m,d,row=>selected.add(row))
   assert.equal(selected.size,d.buildings.length,id)
   assert.equal(JSON.stringify(d.source),raw)
   const safe=runwayClearance([[a.rwy,0,0,0,a.len,r.width],...m.others])
   const city=city38(m,safe,{add(){}},()=>{})
   let count=0
   if(city){
     count=city.records.filter(row=>row[4]?.id).length
     if(built)for(const [,h,p,,meta] of city.records)if(meta?.id)built.set(p,['city',h.toFixed(1)])
     assert.ok(city.mesh.attributes.position.array.every(Number.isFinite),id)
     assert.ok(city.mesh.index.array.every(i=>i<city.mesh.attributes.position.count),id)
     city.mesh.dispose()
   }
   const airfield=m.osm.buildings.filter(([area,h,p,meta])=>{
     if(!meta?.id)return false
     let x=0,z=0
     for(let i=0;i<p.length;i+=2){x+=p[i];z+=p[i+1]}
     const accepted=safe(2*x/p.length,2*z/p.length,75)
     if(accepted&&built)built.set(p,['airfield',terminalHeight(area,h).toFixed(1)])
     return accepted
   }).length
   const {registration:reg,tower}=m.survey44
   const align=d.source.alignment
   if(reg){
     for(const [u,v] of [align.start,align.end])assert.ok(Math.abs((u-reg.x)*reg.cos-(v-reg.z)*reg.sin)<.1,id)
     for(const z of [0,a.len/2,a.len])assert.ok(Math.abs(m.altitude(0,z))<=.001,id)
   }
   const excluded=selected.size-count-airfield-Number(!!tower)
   assert.ok(excluded>=0,id)
   if(built){
     if(tower)built.set(tower.p,['tower',''])
     assert.equal(selected.size-built.size,excluded,id)
     const csv=m.twin44.buildings.map(([area,,p,,src],i)=>{
       const [layer,h]=built.get(p)||['excluded','']
       const reason=layer!=='excluded'?'':area<12?'small footprint':'clearance or geometry'
       return [id,i,src,layer,h,reason].join(',')
     }).join('\n')
     appendFileSync(details,csv+'\n')
   }
   total+=selected.size
   report.push([id,selected.size,count,airfield,Number(!!tower),excluded,reg?(reg.full?'axis+ends':'axis'):'native',r.width,align?.ref,align?.uncertain?'check':''].join(','))
   if(id==='HYD'){
     assert.equal(width44(a),60)
     assert.equal(tower.id,'r3671846')
     assert.equal(m.survey44.bridges.length,46)
     assert.ok(m.osm.buildings.some(([,,,meta])=>meta?.id==='r13609059'))
     const [,x,z,u,v]=m.others.find(([ref])=>ref==='09L')
     assert.ok(Math.abs(Math.hypot(x-u,z-v)-3707)<12)
   }
   if(id==='COK')assert.ok(reg.full)
   if(id==='JAI')assert.equal(reg,null)
 }
 if(process.env.ARC_AUDIT44)writeFileSync(process.env.ARC_AUDIT44,report.join('\n')+'\n')
 assert.ok(total>130000)
})
test('Hyderabad normal approach clears the mapped terrain, lands and scores',async()=>{
 const a=ports.find(p=>p.id==='HYD')
 const c={...daily('2026-12-29'),a,geo:merge44(await loadSite(a),data(a.id)),practice:true}
 const f=start(c)
 for(let i=0;i<9000&&!f.done;i++)step(f,c,{
   x:f.ground?0:clamp(-f.x*.035-(f.yaw+c.cross*.075)*.19,-1,1),
   y:f.h>12?clamp(((300-f.z)*.0524-f.h)*.025,-.18,.18):0,
   throttle:f.ground?0:48,gear:1,flaps:1,brake:true
 },1/60)
 assert.ok(f.done)
 const record=measure(f)
 assert.equal(record.crash,'')
 assert.ok(record.td>0&&record.stop>record.td&&record.stop<a.len)
 assert.ok(grade(c,record).score>0)
})
test('Wrong origin and stale runway surveys cannot override the base map',async()=>{
 const d=data('HYD'),m=await loadSite(ports.find(a=>a.id==='HYD'))
 assert.ok(!aligned44(m,{...d,source:{...d.source,origin:[0,0,0]}}))
 assert.ok(!aligned44(m,{...d,source:{...d.source,runway:'09L'}}))
 assert.ok(!aligned44(m,{...d,id:'SIN'}))
})
test('Open courtyard removes the collision roof but leaves the perimeter intact',()=>{
 const index=obstacles()
 index.add(0,0,40,40,20,0,[-20,-20,20,-20,20,20,-20,20],0,[[-12,-12,12,-12,12,12,-12,12]])
 assert.equal(index.roof(0,0),-Infinity)
 assert.equal(index.roof(18,0),20)
})
test('Explicit UHD reaches 3840x2160 on desktop while auto on a small phone stays bounded',()=>{
 const budget=pixelBudget(1440,810,1,1,false,'uhd',false)
 assert.equal(budget.world*1440,3840)
 assert.equal(budget.world*810,2160)
 const phone=pixelBudget(390,844,3,1,false,'auto',true)
 assert.ok(phone.world**2*390*844<=600001)
})
