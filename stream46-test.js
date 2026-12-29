import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import * as T from './public/three.js'
import {blockData46,cells46} from './public/blocks46.js'
import {quarters46} from './public/quarters46.js'
import {routes46,vehicle46} from './public/traffic46.js'
import {neighbourhood46,planted46} from './public/streets46.js'
import {aerial46} from './public/aerial46.js'
import {groves46} from './public/groves46.js'
import {gearWarning,warning} from './public/alerts.js'
import {rollingIndex45} from './public/stream45.js'
import ports from './public/ports.js'

test('nearby road decks, crowns, balconies and lamps enter the view, turn away, and unload',()=>{
 const m={altitude:()=>0,osm:{roads:[]}}
 const c={a:{len:2500},geo:m,time:'Day'}
 const r=[[11,[-125,260,125,260]],[8,[-95,320,100,320],true]]
 const b=[[720,26,[0,400,24,400,24,430,0,430],true,{}]]
 const detail=cells46(blockData46(b,r,m.altitude,null,[-41,351,0,1,0,6,9,.45,0]))
 const active=new Map([['district',{detail}]])
 const camera=new T.PerspectiveCamera(50,.61,.1,10000)
 const scene=new T.Scene()
 const town=neighbourhood46(c,scene,true,active)
 const v=town.instances,f={t:1,h:140}
 camera.position.set(0,140,0)
 const draw=()=>{camera.updateMatrixWorld();town.refresh(f,camera,1,active.size)}
 draw()
 for(const k of ['avenue','bridge','oak','lamps'])assert.ok(v[k].visible&&v[k].count>0,k)
 assert.ok(v.gallery.count+v.piers.count+v.fins.count>0)
 assert.ok(v.roofs.count+v.panels.count+v.tanks.count+v.trellis.count>0)
 assert.equal(v.oak.castShadow,true)
 assert.equal(v.avenue.receiveShadow,true)
 const mtx=new T.Matrix4()
 v.bridge.getMatrixAt(0,mtx)
 assert.ok(mtx.elements[13]>1.8)
 const mesh=v.oak.geometry
 camera.rotation.y=Math.PI
 draw()
 assert.equal(v.oak.count,0)
 camera.rotation.y=0
 draw()
 assert.equal(v.oak.geometry,mesh)
 active.clear()
 draw()
 for(const k of Object.values(v)){assert.equal(k.visible,false);assert.equal(k.count,0)}
})

test('3D approach canopies use the same pivots and stay inside the original clearance envelope',()=>{
 const groups=[[[1,2,3,10,18,8,null,0]],[[6,7,2,5,9,6,null,.5]]]
 const trees=planted46(groups)
 assert.equal(trees.length,18)
 assert.deepEqual([...trees.slice(0,3)],[1,2,3])
 assert.ok(trees[5]<8&&trees[6]<18)
 assert.equal(trees[8],1)
})
test('traffic crosses connected street segments without jumping to a bridge or a parallel road',()=>{
 const {roads}=blockData46([],[[10,[0,0,200,0]],[10,[200,0,260,0],true]],()=>0)
 const lanes=routes46(Array.from({length:roads.length/9},(_,i)=>[roads,i*9]),10)
 assert.equal(lanes.length,2)
 assert.equal(lanes[0].length,200)
 const path=[]
 for(let j=0;j<100;j++)vehicle46(lanes[0],j*.1,[[1,1,1],[1,1,1],[1,1,1],[1,1,1],[1,1,1],[1,1,1],[1,1,1]],
   (key,x,z,y)=>path.push([x,z,y]))
 assert.ok(path.length>60)
 for(let i=1;i<path.length;i++){
   assert.ok(Math.abs(path[i-1][0]-path[i][0])<2)
   assert.equal(path[i][2],.285)
 }
})

test('independently culled city draws retain each index and cover every roof',()=>{
 const geometry={indices:new Uint32Array(993)}, ranges=[]
 for(let i=0;i<331;i++){
   const x=i%2*400,z=Math.floor(i/2)%2*400
   ranges.push(x,x+20,-z-20,-z,0,50,i*3,3)
   for(let k=0;k<3;k++)geometry.indices[i*3+k]=i*3+k
 }
 quarters46(geometry,ranges,[0,0,500,0,500,500,0,500])
 assert.equal(geometry.sections.length,24)
 assert.equal(new Set(geometry.indices).size,993)
 let count=0
 for(let j=0;j<geometry.sections.length;j+=6){
   assert.equal(count,geometry.sections[j]);count+=geometry.sections[j+1]
   assert.ok(geometry.sections[j+5]<60)
 }
 assert.equal(count,993)
})
test('terrain datum, city gear suppression and crossing a tile boundary during a warning lookahead',()=>{
 const c={city45:true,a:{len:3300},geo:{altitude:()=>-100}},f={gear:0,h:-10,clearance:90,vs:0,vx:70,vz:0,x:11000,z:0,roll:20}
 assert.equal(gearWarning(c,f),false)
 assert.equal(warning(c,f),'')
 assert.equal(gearWarning(c,{...f,vs:-2}),true)
 assert.equal(gearWarning(c,{...f,x:0,z:-1900}),true)
 assert.equal(gearWarning({...c,city45:false},f),true)
 const r={ceiling:120,bounds:[11200,-50,13000,50],index:{sweep:()=>({t:.51})}}
 c.geo.stream45=rollingIndex45(new Map([[1,r]]))
 assert.equal(warning(c,f),'OBSTACLE · PULL UP')
})
test('all cities have canopy and approach imagery, with ten verified orthophotos',()=>{
 const file=path=>readFileSync(new URL('./public/'+path,import.meta.url))
 const digest=key=>createHash('sha256').update(file(key)).digest('hex')
 const approaches=JSON.parse(file('approach46.json'))
 assert.equal(Object.keys(approaches).length,33)
 for(const {id} of ports){
   const grove=groves46[id]
   assert.equal(digest(grove.asset),grove.hash,id)
   const frame=approaches['approach46-'+id+'.webp']
   assert.ok(file(frame?.asset||'aerial38-'+id+'.webp').length>1024,id)
 }
 assert.equal(Object.keys(aerial46).length,10)
 for(const [id,a] of Object.entries(aerial46)){
   assert.equal(a.metresPerPixel,2,id)
   assert.equal(digest(a.asset),a.sha256,id)
 }
})
