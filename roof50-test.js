import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from './public/three.js'
import {bake45} from './public/streetMesh45.js'
import {surface45} from './public/lattice45.js'
import {city38} from './public/scene38.js'
import {blockData46,cells46} from './public/blocks46.js'
import {frame45,tile45,boundsTile45} from './public/tiles45.js'
import {contains44,registration44} from './public/twin44.js'
import {metro45} from './public/metro45.js'
import {offsets45} from './public/metroOffsets45.js'
import {neighbourhood46} from './public/streets46.js'
import {furnish50} from './public/roof50.js'
const read=name=>readFileSync(new URL('./public/'+name,import.meta.url))
const keys=['roofs','panels','tanks','trellis']

async function tile(id,phone){
  const {default:airport}=await import('./public/site-'+id+'.js')
  const {source}=JSON.parse(read('twin44-'+id+'.json'))
  const geo={...airport,survey44:{registration:registration44(source)}}
  const frame=frame45(geo),ctr=metro45(geo),[dx,dz]=offsets45[id]
  const x=ctr.x+dx,z=ctr.z+dz-640
  const {x:tx,y:ty}=tile45(frame,x,z),key=tx+'-'+ty
  const bytes=gunzipSync(read('v45-'+key+'.bin'))
  const heights46=JSON.parse(read('height46-'+id+'.json')).tiles
  const corners=boundsTile45(frame,tx,ty),grid=surface45({altitude:()=>0},corners,true)
  const req={id,key,frame,tx,ty,grid,corners,runways:[],heights46,near:true,phone,relief48:true,
    strip:[-95,-160,95,-160,95,4400,-95,4400],options:{outer:true},
    fx:x,fz:z,dirX:0,dirZ:1,city47:true}
  const result=bake45(req,bytes)
  return {x,z,result}
}
function draw(phone,x,z,detail,quality=1){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(phone?55:41,phone?.462:1.6,4,15000)
  camera.position.set(x,128,-z+115)
  camera.lookAt(x,116,-z)
  camera.updateMatrixWorld()
  const c={geo:{altitude:()=>0,osm:{roads:[]}},a:{len:2400,country:'IN'},time:'Day'}
  const active=new Map([['seed',{detail}]])
  const town=neighbourhood46(c,scene,phone,active)
  const f={h:100,t:0}
  town.refresh(f,camera,quality,1)
  return {scene,v:town.instances,camera,active,town,f}
}

test('Furnish verified horizontal terraces without covering pitched or preoccupied roofs',()=>{
  const footprints=[]
  for(let i=0;i<120;i++){
    const p=[-12,-10,12,-10,12,10,-12,10].map((v,k)=>k%2?v+800:v+3200+i*30)
    footprints.push([480,i%3?11:36,p,1,0,0,{use:'residential',stream45:true,id:'b'+i}])
  }
  const {mesh,records}=city38({id:'HYD',altitude:()=>41,detail38:{buildings:footprints},
    focus47:[3500,700,0,1]},()=>true,{add(){}},()=>{})
  try{
    let count=0
    for(const row of records){
      const {plots}=blockData46([row],[],()=>41,null,[],null,true)
      if(!row[8]){
        if(row[5])assert.equal(plots.length,9)
        continue
      }
      count++
      const [x,z,h,r]=row[8]
      assert.equal(plots.length,18)
      assert.ok(Math.abs(plots[11]-h)<.001)
      assert.ok(h<=row[6]&&h>41&&r>1.9)
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8
        assert.ok(contains44(row[2],x+Math.cos(a)*r*.99,z+Math.sin(a)*r*.99))
      }
    }
    assert.ok(count>40)
  }finally{mesh.dispose()}
})

test('All rooftop assemblies have physical relief and remain inside their installation circle',()=>{
  const {v}=draw(true,0,0,cells46({trees:[],plots:[],roads:[]}))
  const record=[]
  const furnish=furnish50((...args)=>record.push(args),v,()=>1000,true)
  for(let j=0;j<128;j++){
    const seed=j/128,r=2+j%8
    furnish(0,0,19,.6,.8,r,22,seed)
    const [name,x,z,y,cs,sn,w,h,d]=record.at(-1)
    assert.ok(Math.hypot(x,z)+Math.hypot(w,d)/2<=r)
    assert.ok(Math.abs(Math.hypot(cs,sn)-1)<1e-6)
    assert.ok(y>18.9&&y<=19&&h>1&&h<3.5)
    assert.ok(keys.includes(name))
  }
  assert.equal(new Set(record.map(p=>p[0])).size,4)
  for(const name of keys){
    const shape=v[name].geometry,p=shape.attributes.position
    assert.ok(p.array.every(Number.isFinite))
    assert.ok(shape.attributes.normal.array.every(Number.isFinite))
    assert.ok(shape.index.count<=150*3)
    let tallest=0
    for(let k=0;k<p.count;k++){
      assert.ok(Math.abs(p.getX(k))<=.501&&Math.abs(p.getZ(k))<=.501,name)
      tallest=Math.max(tallest,p.getY(k))
    }
    assert.ok(tallest>=.68&&tallest<=1.01)
  }
})

test('HYD on a phone has varied, shadowed roofs in four bounded batches, with no stale draws',async()=>{
  const {x,z,result}=await tile('HYD',true)
  const {v,camera,active,town,f}=draw(true,x,z,cells46(result.blocks))
  let total=0,triangles=0
  for(const name of keys){
    const mesh=v[name]
    assert.ok(mesh.count>7&&mesh.count<=mesh.instanceMatrix.count)
    assert.ok(mesh.visible&&mesh.castShadow&&mesh.receiveShadow)
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    total+=mesh.count
    triangles+=mesh.count*mesh.geometry.index.count/3
  }
  assert.ok(total>100)
  assert.ok(triangles<=340*146)
  town.refresh(f,camera,.72,2)
  for(const k of keys)assert.equal(v[k].castShadow,false)
  active.clear()
  town.refresh(f,camera,1,3)
  for(const k of keys){assert.equal(v[k].visible,false);assert.equal(v[k].count,0)}
})

test('Dense phone and desktop districts share the original draw and triangle budgets',()=>{
  const plots=[]
  for(let j=0;j<8000;j++)plots.push((j%60-30)*3,200+Math.floor(j/60)*4,28,1,0,4,12,(j*71%999)/999,0)
  const detail=cells46({plots,roads:[],trees:[]})
  for(const phone of [true,false])for(const quality of [.72,.89,1]){
    const {v}=draw(phone,0,0,detail,quality)
    const fraction=phone?[.48,.7,1]:[.63,.84,1]
    const k=quality<.8?0:quality<.96?1:2
    const limit=Math.ceil((phone?340:760)*fraction[k])*146
    const triangles=keys.reduce((n,key)=>n+v[key].count*v[key].geometry.index.count/3,0)
    assert.ok(triangles<=limit)
    assert.ok(triangles>=limit*.8)
  }
})
