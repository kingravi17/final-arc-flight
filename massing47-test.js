import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {bake45,selectBuildings45} from './public/streetMesh45.js'
import {surface45} from './public/lattice45.js'
import {massing47} from './public/massing47.js'
import {city38} from './public/scene38.js'
import {blockData46} from './public/blocks46.js'
import {frame45,tile45,decode45,boundsTile45} from './public/tiles45.js'
import {contains44,registration44,bounds44} from './public/twin44.js'
import {metro45} from './public/metro45.js'
import {offsets45} from './public/metroOffsets45.js'
import {applyHeights46} from './public/heights46.js'

const read=name=>readFileSync(new URL('./public/'+name,import.meta.url))
const ringArea=q=>q.reduce((a,[x,z],i)=>a+x*q[(i+1)%q.length][1]-z*q[(i+1)%q.length][0],0)/2
const site=(rows,extra={})=>city38({id:'HYD',detail38:{buildings:rows},altitude:()=>35,...extra},
    ()=>true,{add(){}},()=>{})
function audit(points,seed,high,style,share=1){
  const ring=points.map(([x,y])=>({x,y})),sign=ringArea(points),n=ring.length
  const x=ring.reduce((s,p)=>s+p.x,0)/n,z=ring.reduce((s,p)=>s+p.y,0)/n
  const geom={vertices:[],normals:[],indices:[],uv:[],metres:[],metric(...values){this.metres.push(...values)}}
  geom.metric=geom.metric.bind(geom)
  const profile=massing47(geom,ring,sign,x,z,35,31,Math.abs(sign),high,style+seed,{cs:1,sn:0},'HYD',1000,share)
  if(!profile)return
  const {vertices:v,normals,uv,indices,metres}=geom
  assert.ok(profile.wall>0&&profile.wall<=high)
  assert.equal(indices.length/3,3*n-2+profile.cost)
  assert.ok(v.length/3<=5*n+3*profile.cost)
  assert.equal(uv.length/2,v.length/3)
  assert.equal(v.length,metres.length)
  assert.ok(v.every(Number.isFinite)&&normals.every(Number.isFinite)&&metres.every(Number.isFinite))
  assert.equal(normals.length,v.length)
  let cap=0,top=-Infinity
  for(let i=0;i<v.length;i+=3){
    assert.ok(v[i+1]>=31&&v[i+1]<=35+high+1e-8)
    top=Math.max(top,v[i+1])
    if(normals[i+1]===0){
      assert.ok(metres[i+2]>0)
      assert.ok(Math.abs(metres[i+1]+35-v[i+1])<1e-8)
    }
    assert.equal(uv[i/3*2],high)
  }
  assert.equal(top,35+high)
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3
    const dx=v[b]-v[a],dy=v[b+1]-v[a+1],dz=v[b+2]-v[a+2]
    const rx=v[c]-v[a],ry=v[c+1]-v[a+1],rz=v[c+2]-v[a+2]
    const nx=dy*rz-dz*ry,ny=dz*rx-dx*rz,nz=dx*ry-dy*rx
    const length=Math.hypot(nx,ny,nz)
    assert.ok(length>1e-6,profile.kind+' has a collapsed face')
    assert.ok(ny>=-1e-6)
    cap+=ny*.5
    if(ny>1e-5)assert.ok(contains44(points.flat(),(v[a]+v[b]+v[c])/3,-(v[a+2]+v[b+2]+v[c+2])/3))
    for(const j of [a,b,c]){
      const dot=(nx*normals[j]+ny*normals[j+1]+nz*normals[j+2])/length
      assert.ok(Math.abs(dot-1)<1e-7,profile.kind+' normal mismatch')
    }
  }
  assert.ok(Math.abs(cap-Math.abs(sign))<.00001,profile.kind+' roof area mismatch')
  return profile.kind
}

test('Cutbacks, offset terraces, rims and ridges retain projected area, outward normals and world heights in both windings',()=>{
  const shape=[[-11,-7],[12,-6],[10,7],[-10,8]]
  const concave=[[-12,-8],[13,-8],[13,7],[3,4],[-12,8]]
  for(const flip of [false,true]){
    const q=flip?[...shape].reverse():shape
    const types=new Set()
    for(let i=1;i<65;i++){
      const seed=i/67
      for(const [height,style] of [[7,0],[12,0],[15,2],[74,1]])
        types.add(audit(q,seed,height,style))
      types.add(audit(q,seed,9,2,0))
      audit(flip?[...concave].reverse():concave,seed,74,1)
    }
    for(const type of ['parapet','setback','steps','terrace','tiers','ridge','mono','crown','monitor'])assert.ok(types.has(type),type)
  }
})

test('Decorations stop at full-width walls and stay off occupied roofs. Podium bases, courtyards and notches remain clear',()=>{
  const points=[-15,-12,15,-12,15,12,-15,12]
  const meta={use:'office',stream45:true,id:'office'}
  const entries=Array.from({length:18},(_,i)=>[720,90,points.map((x,k)=>k%2?x:x+i*58),1,0,0,meta])
  const contacts=[]
  const {records,mesh}=city38({id:'SIN',altitude:()=>35,detail38:{buildings:entries}},
    ()=>true,{add(...args){contacts.push(args)}},()=>{})
  assert.ok(mesh.userData.massing47.tiers>1)
  for(let i=0;i<records.length;i++){
    const row=records[i]
    assert.equal(row[4],meta)
    assert.equal(contacts[i][6],entries[i][2])
    assert.equal(contacts[i][4],125)
    if(row[7]===row[1])continue
    const {plots}=blockData46([row],[],()=>35)
    assert.equal(row[5],true)
    assert.equal(plots.length,9)
    assert.ok(Math.abs(plots[2]-35-row[7])<1e-4)
    assert.ok(Math.abs(plots[6]-row[7])<1e-4)
  }
  mesh.dispose()
  const courtyard=[-5,-5,5,-5,5,5,-5,5]
  const notch=[-20,-10,20,-10,20,15,7,15,7,-6,-7,-6,-7,15,-20,15]
  const fallback=site([[620,81,points,1,0,0,{...meta,holes:[courtyard]}],
    [706,22,notch,1,0,0,{...meta}],[720,46,points.map((x,k)=>k%2?x:x+1060),1,0,0,{...meta,base:12}]])
  assert.deepEqual(fallback.mesh.userData.massing47,{})
  assert.equal(fallback.records.length,3)
  fallback.mesh.dispose()
})

test('City passes use a bounded single mesh and retain small foreground buildings on both device tiers',async()=>{
  for(const id of Object.keys(offsets45)){
    const {default:airport}=await import('./public/site-'+id+'.js')
    const {source}=JSON.parse(read('twin44-'+id+'.json'))
    const geo={...airport,survey44:{registration:registration44(source)}}
    const frame=frame45(geo),ctr=metro45(geo),[dx,dz]=offsets45[id]
    const x=ctr.x+dx,z=ctr.z+dz-640
    const {x:tx,y:ty}=tile45(frame,x,z),key=tx+'-'+ty
    const bytes=gunzipSync(read('v45-'+key+'.bin'))
    const data=decode45(bytes,frame,tx,ty)
    const heights46=JSON.parse(read('height46-'+id+'.json')).tiles
    applyHeights46(data,heights46,key)
    const corners=boundsTile45(frame,tx,ty),grid=surface45({altitude:()=>0},corners,true)
    for(const phone of [true,false]){
      // Use the actual tile selection and the same camera direction as
      // city practice. Rebuild the selected rows with statistics intact.
      const req={id,key,frame,tx,ty,grid,corners,runways:[],heights46,near:true,phone,
        strip:[-95,-160,95,-160,95,4400,-95,4400],options:{outer:true},
        fx:x,fz:z,dirX:0,dirZ:1,city47:true}
      const result=bake45(req,bytes)
      // Identical rings can have multiple floors, bases, and heights.
      // Preserve the selected source parts and their original order.
      const rows=selectBuildings45(data,req)
      const budget=phone?5400:10800
      const {mesh,records}=site(rows,{id,detailBudget45:budget,altitude:()=>0,focus47:[x,z,0,1]})
      const info=mesh.userData
      assert.equal(mesh.attributes.position.array.length,result.geometry.vertices.length)
      assert.equal(mesh.index.count,result.geometry.indices.length)
      assert.equal(records.length,result.obstacles.length)
      assert.ok(mesh.attributes.position.array.every(Number.isFinite),id)
      const count=Object.values(info.massing47).reduce((x,y)=>x+y,0)
      assert.ok(count>=records.length*.12,id+' insufficient shape variety')
      assert.ok(Object.keys(info.massing47).length>=4,id)
      assert.ok(info.detailTriangles<=budget+2*info.hippedRoofs)
      assert.ok(info.hippedRoofs<=400)
      assert.equal(mesh.groups.length,0)
      assert.ok(mesh.index.array.every(i=>i<mesh.attributes.position.count))
      assert.equal(info.ranges42.at(-2)+info.ranges42.at(-1),mesh.index.count)
      if(id==='HYD'){
        let near=0,varied=0
        for(const [area,h,p,,,,,wall] of records){
          const [l,b,r,t]=bounds44(p),dx=(l+r)*.5-x,dz=(b+t)*.5-z
          if(dz<=0||Math.abs(dx)>250||Math.hypot(dx,dz)>800||area>=250||h>=15)continue
          near++
          if(wall<h-.05)varied++
        }
        assert.ok(near>100&&varied>near*.5,'small homes with raised or recessed upper floors')
      }
      mesh.dispose()
    }
  }
})
