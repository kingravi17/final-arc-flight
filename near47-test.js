import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from './public/three.js'
import {lightRoads47} from './public/streetLook47.js'
import {blockData46,cells46} from './public/blocks46.js'
import {neighbourhood46} from './public/streets46.js'
import {routes46,vehicle46} from './public/traffic46.js'
import {daily,start} from './public/flight.js'
import ports from './public/ports.js'
import {loadSite} from './public/geography.js'
import {merge44} from './public/twin44.js'
import {frame45,decode45} from './public/tiles45.js'
import {wanted45} from './public/stream45.js'
import {surface45} from './public/lattice45.js'
import {bake45} from './public/streetMesh45.js'
const read=file=>readFileSync(new URL('./public/'+file,import.meta.url))

test('the HYD low pass retains homes past 2 km, and landmarks on either side, on a phone',async()=>{
 const a=ports.find(p=>p.id==='HYD'),geo=await loadSite(a)
 if(!geo.twin44)merge44(geo,JSON.parse(read('twin44-HYD.json')))
 const c={...daily('2026-12-28'),a,geo,practice:true,city45:true,cityPass46:true,aircraft:0,hard:false,cross:0,head:0,gust:0}
 const f=start(c),frame=frame45(geo)
 const heights46=JSON.parse(read('height46-HYD.json')).tiles
 const inside=(x,z)=>z>=f.z+2000&&z<f.z+2250&&Math.abs(f.x-x)<=250
 let coverage=0,source=0,side=0
 for(const t of wanted45(frame,f,null,true)){
   if(!t.near)continue
   const bytes=gunzipSync(read('v45-'+t.key+'.bin'))
   const input={...t,frame,heights46,id:a.id,city47:true,grid:surface45(geo,t.corners,true),
     phone:true,fx:f.x,fz:f.z,dirX:0,dirZ:1,strip:[-95,-100,95,-100,95,4500,-95,4500],
     runways:[[a.rwy,0,0,0,a.len,50]],options:{outer:true,phone:true}}
   const data=decode45(bytes,frame,t.tx,t.ty)
   for(const [,,p] of data.buildings)source+=Number(inside(p[0],p[1]))
   const result=bake45(input,bytes)
   assert.ok(result.obstacles.length<=1550)
   for(const [,,,,,,p] of result.obstacles){
     coverage+=Number(inside(p[0],p[1]))
     if(t.key==='11762-7388'&&Math.abs(f.x-p[0])>380)side++
   }
 }
 assert.ok(source>=150)
 assert.ok(coverage>source*.67,'retained '+coverage+' of '+source)
 assert.ok(side>=40,'coverage for camera turns '+side)
})

test('a hillside has raised road edges and shadows, and traffic follows its bank',()=>{
 const h=(x,z)=>.055*x-.09*z
 const layers=blockData46([],[[9,[0,185,100,185]]],h)
 layers.roadLight=lightRoads47(layers.roads,x=>x/100)
 assert.equal(layers.roadLight.length,6)
 assert.ok(layers.roadLight[0]<layers.roadLight[2])
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,1,.1,1e4)
 camera.position.set(0,100,0);camera.updateMatrixWorld()
 const m={altitude:h,osm:{roads:[]}}
 const town=neighbourhood46({geo:m,time:'Day',a:{len:2500}},scene,true,new Map([[1,{detail:cells46(layers)}]]))
 town.refresh({t:2,h:100},camera,1,1)
 const road=town.instances.avenue
 assert.equal(road.count,2)
 const matrix=new T.Matrix4()
 road.getMatrixAt(0,matrix)
 for(const edge of [-.5,.5]){
   const p=new T.Vector3(0,.24,edge).applyMatrix4(matrix)
   assert.ok(Math.abs(p.y-h(p.x,-p.z)-.24)<.0001)
 }
 const lines=routes46([[layers.roads,0,layers.crossSlope[0]],[layers.roads,9,layers.crossSlope[1]]],1)
 let seen=0
 for(let t=0;t<12;t+=.25)vehicle46(lines[0],t,[[.2,.3,.4]],(_,x,z,y)=>{
   assert.ok(Math.abs(y-h(x,z)-.285)<.0001)
   seen++
 })
 assert.ok(seen>20)
})

test('pavement spans terrain crests without lifting flat streets or changing bridges',()=>{
 const hill=(x,z)=>Math.max(0,.76-Math.abs(x-10)*.076)+.04*z
 const street=bridge=>blockData46([],[[9,[0,185,40,185],bridge]],hill)
 const {roads:r,crossSlope:s}=street(false)
 for(let x=0;x<=40;x+=2)for(const side of [-4.5,0,4.5]){
   const surface=r[2]+.24+(x-20)*r[7]+side*s[0]
   assert.ok(surface>hill(x,185-side)+.09)
 }
 assert.ok(Math.abs(street(true).roads[2]-hill(0,185)-1.85)<.001)
 const ridge=(x,z)=>4-Math.abs(x-20)*.2-.19*z
 const bed=blockData46([],[[9,[0,185,40,185]]],ridge)
 assert.equal(bed.roads.length,18)
 for(let i=0;i<bed.roads.length;i+=9){
   const [x,z,y,,,span,w,grade]=bed.roads.subarray(i,i+9)
   for(const t of [-.5,0,.5])for(const k of [-w*.5,w*.5]){
     const surface=y+t*span*grade+bed.crossSlope[i/9]*k
     assert.ok(Math.abs(surface-ridge(x+t*span,z-k))<.0001)
   }
 }
})

test('intersection flags stay separate from projected daylight and do not cross a flyover',()=>{
 const rows=[[9,[-45,0,0,0,45,0]],[9,[0,0,0,40]]]
 const flat=()=>0
 const ways=blockData46([],rows,flat).roads
 const flags=lightRoads47(ways,()=>.5)
 assert.deepEqual([...flags],[64,64,192,192,64,64,192,64,64])
 const bridge=blockData46([],[[10,[0,0,40,0],true]],flat).roads
 assert.deepEqual([...lightRoads47(bridge,()=>1)],[0,0,0])
})

test('close tree volumes have finite local foliage coordinates, and do not create a mesh per plant',()=>{
 const scene=new T.Scene()
 const town=neighbourhood46({geo:{},time:'Night',a:{len:2000}},scene,true,new Map())
 for(const species of ['oak','duct']){
   const mesh=town.instances[species],attrs=mesh.geometry.attributes
   assert.equal(attrs.crown47.count,attrs.position.count)
   assert.ok(attrs.crown47.array.every(Number.isFinite))
   assert.ok(mesh.geometry.index.count>60)
   assert.equal(mesh.castShadow,false)
 }
 assert.ok(scene.children.length<18)
})
