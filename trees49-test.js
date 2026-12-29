import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from './public/three.js'
import {cells46,treeSites46} from './public/blocks46.js'
import {neighbourhood46} from './public/streets46.js'
import {standFades49} from './public/relief.js'
import {limits48,relief48} from './public/relief48.js'

const sites=(phone,near)=>{
  const field={width:1,height:1,data:[83,0,0,255]}
  const map46={origin:[0,0],east:[.0001,0],north:[0,.0001]}
  const corners=[0,0,740,20,710,470,-30,450]
  return treeSites46({phone,near,map46,corners},field,(x,z)=>x*.1-z*.01,(x,z)=>z<25)
}

test('promoting a mapped tile preserves distant trunk locations, heights, rotations and tints',()=>{
  for(const phone of [true,false]){
    const near=sites(phone,true),far=sites(phone,false)
    assert.ok(far.length>1000&&near.length>far.length*2)
    assert.ok(near.length<far.length*2.9)
    const all=new Set()
    for(let i=0;i<near.length;i+=9)all.add(near.slice(i,i+9).join())
    for(let i=0;i<far.length;i+=9)assert.ok(all.has(far.slice(i,i+9).join()))
  }
})

test('the distant worker mesh retains its original sunlit crowns on near-tile replacement',()=>{
  for(const phone of [true,false]){
    const draw=near=>relief48({phone,near,options:{}},[],()=>0,()=>true,()=>false)
      .finish(sites(phone,near))
    const far=draw(false),near=draw(true)
    assert.equal(far.metrics[1],limits48(phone,false)[1])
    assert.ok(near.metrics[1]>far.metrics[1])
    for(const key of ['indices','vertices','colour','uv']){
      assert.deepEqual(near[key].slice(0,far[key].length),far[key])
    }
  }
})

function setup(t,phone,trees){
  let time=0
  t.mock.method(performance,'now',()=>time)
  const c={geo:{altitude:()=>0,osm:{roads:[]}},time:'Day',a:{id:'IXL',len:2700}}
  const active=new Map([['a',{detail:cells46({trees,roads:[],plots:[]})}]])
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(60,1.2,.1,14000)
  const town=neighbourhood46(c,scene,phone,active)
  const draw=(z,ms,quality=1)=>{
    time=ms
    cam.position.set(0,110,-z)
    cam.updateMatrixWorld()
    town.refresh({t:ms/1000,h:110},cam,quality,1)
  }
  const {oak,duct}=town.instances
  const coverage=mesh=>{
    const [edge,dir]=mesh.geometry.attributes.phase49.array
    const k=Math.min(1,Math.max(0,(time/560-edge)*Math.sign(dir)))
    return k*k*(3-2*k)
  }
  return {oak,duct,draw,coverage,scene}
}

test('individual trees in one cell cross the distance boundary separately; an aborted transition reverses in place',t=>{
  const {oak,duct,draw,coverage}=setup(t,true,[0,495,0,1,0,12,17,.5,0, 0,662,0,1,0,12,17,.5,0])
  draw(0,0)
  assert.equal(oak.count,1)
  assert.equal(duct.count,1)
  assert.equal(coverage(duct),1)
  draw(100,10)
  assert.equal(oak.count,2)
  assert.equal(duct.count,1)
  draw(100,290)
  assert.ok(Math.abs(coverage(duct)-.5)<1e-5)
  draw(0,290)
  assert.ok(Math.abs(coverage(duct)-.5)<1e-5)
  draw(0,900)
  assert.equal(coverage(duct),1)
  assert.equal(oak.count,1)
  assert.equal(duct.count,1)
})

test('the outer ring fades out rather than disappearing when adaptive quality drops on mobile',t=>{
  const {oak,duct,draw,coverage}=setup(t,true,[0,1170,0,1,0,7,11,.48,0])
  draw(0,0)
  assert.equal(duct.count,1)
  draw(0,1,.76)
  draw(0,281,.76)
  assert.ok(Math.abs(coverage(duct)-.5)<1e-5)
  assert.equal(oak.count,0)
  draw(0,590,.76)
  assert.equal(duct.count,0)
})

test('changing phone load does not reseed, reallocate, or grow visible batches beyond the transition budget',t=>{
  const trees=[]
  for(let j=0;j<100;j++)for(let i=0;i<36;i++)trees.push(i*8-144,j*9+180,0,1,0,7,9,j/100,0)
  const {oak,duct,draw,scene}=setup(t,true,trees)
  const original=scene.children.length
  const m=oak.instanceMatrix
  for(let j=0;j<40;j++){
    draw(j*75,100*j,[1,.78,.9][j%3])
    assert.equal(scene.children.length,original)
    assert.equal(oak.instanceMatrix,m)
    assert.ok(oak.count<=360&&duct.count<=968)
  }
  draw(4000,6300)
  assert.equal(oak.count+duct.count,0)
})

test('mountain forests and projected shadows fade together, reverse on a turn and release only owned buffers',()=>{
  const group=new T.Group()
  const a=new T.MeshBasicMaterial(),b=new T.MeshBasicMaterial({opacity:.48})
  const g=new T.BoxGeometry()
  const forest=new T.InstancedMesh(g,a,6),shadow=new T.InstancedMesh(g,b,6)
  group.add(forest)
  forest.add(shadow)
  const stream=standFades49(2,0)
  const released=[]
  for(const item of [a,b,g,forest,shadow])item.addEventListener('dispose',()=>released.push(item))
  stream.attach('valley',forest)
  assert.equal(forest.material.opacity,0)
  for(let n=1;n<=6;n++)stream.tick(n*50)
  const before=forest.material.opacity
  assert.ok(before>0&&before<1)
  assert.equal(shadow.material.opacity,before*.48)
  assert.equal(b.opacity,.48)
  stream.retire('valley')
  stream.tick(350)
  assert.ok(forest.material.opacity<before)
  assert.equal(stream.recall('valley'),forest)
  stream.tick(400)
  assert.equal(forest.material.opacity,before)
  stream.retire('valley')
  for(let n=9;n<=18;n++)stream.tick(n*50)
  assert.deepEqual(group.children,[])
  assert.deepEqual(released,[forest,shadow])
})
