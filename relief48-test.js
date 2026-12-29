import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {frame45,tile45,boundsTile45,decode45} from './public/tiles45.js'
import {bake45,selectBuildings45} from './public/streetMesh45.js'
import {metro45} from './public/metro45.js'
import {offsets45} from './public/metroOffsets45.js'
import {registration44} from './public/twin44.js'
import {fleet} from './public/fleet.js'
import {obstacles} from './public/collision41.js'
import {limits48,register48,relief48} from './public/relief48.js'
import {surface45} from './public/lattice45.js'
import {district48,makeDistrict48} from './public/district48.js'
const read=file=>readFileSync(new URL('./public/'+file,import.meta.url))
const offset=(p,x=9000)=>p.map((v,i)=>i%2?v:v+x)
const building=(points,extra={})=>[160,13,points,2,0,0,{base:0,holes:[],use:'yes',...extra}]
const opts={phone:true,near:false,options:{shadowX:-1,shadowZ:.2}}
const enable=()=>true,skip=()=>false
const make=(records,options=opts)=>relief48(options,records,()=>15,enable,skip)
const rect=offset([0,0,15,0,15,10,0,10])
function scan(d){
 assert.ok(d.vertices.every(Number.isFinite)&&d.uv.every(Number.isFinite))
 assert.equal(d.vertices.length,d.colour.length)
 assert.equal(d.vertices.length/3,d.uv.length/2)
 assert.ok(d.indices.every(k=>3*k<d.vertices.length))
 assert.equal(d.indices.length,d.metrics[2]+d.metrics[1]*42)
 assert.equal(d.indices.length%3,0)
}
test('both windings render toward the street, with a conservative solid envelope at the same position',()=>{
 for(const q of [rect,offset([0,0,0,10,15,10,15,0])]){
   const d=make([building(q)]).finish([])
   scan(d)
   const a=d.vertices,ix=d.indices
   let roof=0,wall=0
   for(let i=0;i<ix.length;i+=3){
     const m=ix[i]*3,n=ix[i+1]*3,k=ix[i+2]*3
     const u=a[n]-a[m],v=a[n+1]-a[m+1],w=a[n+2]-a[m+2]
     const x=a[k]-a[m],y=a[k+1]-a[m+1],z=a[k+2]-a[m+2]
     if(i<6){assert.ok(w*x-u*z>0);roof++}
     else{assert.ok((a[m]-9007.5)*(v*z-w*y)+(a[m+2]+5)*(u*y-v*x)>0);wall++}
   }
   assert.equal(roof,2);assert.equal(wall,8)
   const index=obstacles()
   assert.equal(register48(d,index),28)
   assert.equal(index.roof(9007,5),28)
   assert.equal(index.roof(8999,5),-Infinity)
   const f={x:9007,z:-40,h:19,pitch:0,roll:0,heading:0,gear:0}
   assert.ok(index.sweep(f,{...f,z:45},fleet[0]))
   assert.ok(!index.sweep({...f,h:101},{...f,z:45,h:101},fleet[0]))
 }
})
test('preserve courtyards, overhangs, notches, safety margins and protected airport areas',()=>{
 const rows=[building(rect,{base:4}),building(rect,{holes:[[1,2,3,4,5,6]]}),
   building(offset([0,0,16,0,16,8,8,4,0,8])),building(offset([0,0,15,0,15,10,0,10],100))]
 assert.equal(make(rows).finish([]),null)
 assert.equal(relief48(opts,[building(rect)],()=>1,skip,skip).finish([]),null)
 assert.equal(relief48(opts,[building(rect)],()=>1,enable,enable).finish([]),null)
})
test('the canopy and wall batches cannot overflow 16-bit indices at full occupancy',()=>{
 const entries=Array.from({length:3000},(_,i)=>building(offset([0,0,12,0,14,6,7,14,0,10],5000+i*17)))
 const trees=Array.from({length:2100},(_,i)=>[4000+i*15,48,1,1,0,5,8,i%10*.1,0]).flat()
 for(const phone of [true,false])for(const near of [true,false]){
   const [limit,crowns]=limits48(phone,near)
   const d=make(entries,{phone,near,options:{dusk:true}}).finish(trees)
   scan(d)
   assert.equal(d.metrics[0],limit);assert.equal(d.metrics[1],crowns)
   const {material,dispose}=district48({time:'Day'})
   const mesh=makeDistrict48(d,material,'test')
   assert.equal(mesh.geometry.index.count,d.indices.length)
   assert.ok(mesh.geometry.attributes.position.count<65535)
   assert.equal(mesh.geometry.groups.length,0)
   mesh.geometry.dispose();dispose()
 }
})
test('the footprint which exhausts a tile side budget is still eligible for the light layer',()=>{
 const huge=building(Array.from({length:2250},(_,i)=>[9150+25*Math.cos(i/358),25*Math.sin(i/358)]).flat())
 const rows=[huge,huge,building(rect)]
 const next=[]
 const chosen=selectBuildings45({buildings:rows},{...opts,fx:0,fz:0,strip:[]},next)
 assert.equal(chosen.length,2)
 assert.deepEqual(next,[rows[2]])
})
test('36 launch districts preserve the main geometry and source every extra footprint from the map',async()=>{
 let count=0,added=0
 for(const id of Object.keys(offsets45)){
   const {default:airport}=await import('./public/site-'+id+'.js')
   const {source}=JSON.parse(read('twin44-'+id+'.json'))
   const geo={...airport,survey44:{registration:registration44(source)}}
   const frame=frame45(geo),ctr=metro45(geo),[dx,dz]=offsets45[id]
   const x=ctr.x+dx,z=ctr.z+dz-640
   const {x:tx,y:ty}=tile45(frame,x,z),key=tx+'-'+ty
   const data=gunzipSync(read('v45-'+key+'.bin'))
   const heights46=JSON.parse(read('height46-'+id+'.json')).tiles
   const corners=boundsTile45(frame,tx,ty),grid=surface45({altitude:()=>0},corners,true)
   const request={id,key,frame,tx,ty,grid,corners,runways:[],heights46,near:true,phone:true,
     strip:[-95,-160,95,-160,95,4400,-95,4400],options:{outer:true},
     fx:x,fz:z,dirX:0,dirZ:1,city47:true}
   const before=bake45(request,data),after=bake45({...request,relief48:true},data)
   assert.deepEqual(after.geometry.indices,before.geometry.indices)
   assert.equal(after.obstacles.length,before.obstacles.length)
   const d=after.district48
   if(d){
     scan(d)
     const candidates=new Set(decode45(data,frame,tx,ty).buildings.map(r=>Float32Array.from(r[2]).join(',')))
     const index=obstacles()
     let n=0
     register48(d,{add(x,z,w,h,y,angle,poly,low){
       assert.ok(candidates.has(poly.join(',')))
       index.add(x,z,w,h,y,angle,poly,low);n++
     }})
     assert.equal(n,d.metrics[0])
     assert.ok(n<=limits48(true,true)[0])
     added+=n
   }
   count++
 }
 assert.equal(count,36)
 assert.ok(added>4500)
})
