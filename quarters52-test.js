import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from './public/three.js'
import {airportSections52,quarters46} from './public/quarters46.js'
import {shadowIndices42} from './public/shadows42.js'

function survey(count,n){
  const mesh=new T.BufferGeometry(),positions=[],indices=[],ranges=[]
  for(let i=0;i<count;i++){
    const x=i%n*400-900,z=Math.floor(i/n)%n*400-900,h=i%32+6
    const k=positions.length/3
    ranges.push(x,x+10,z,z+12,0,h,indices.length,6)
    positions.push(x,0,z,x+10,0,z,x+10,h,z+12,x,h,z+12)
    indices.push(k,k+1,k+2,k,k+2,k+3)
  }
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  mesh.setAttribute('metric41',new T.Float32BufferAttribute(positions,3))
  mesh.setIndex(new T.BufferAttribute(Uint32Array.from(indices),1))
  mesh.userData.ranges42=Float32Array.from(ranges)
  return mesh
}
function shadow(g){
  const indices=new Uint32Array(414)
  const count=shadowIndices42(g.userData.ranges42,g.index.array,indices,
    {x:300,y:30,z:-100},{x:1,z:0},{x:0,y:0,z:1},{x:0,y:1,z:0},50)
  assert.ok(count>0)
  return indices.slice(0,count)
}
test('Independent airport draws share every attribute and preserve every building, survey shadow and light metric',()=>{
  const mat=new T.MeshBasicMaterial()
  for(const [count,n] of [[1000,4],[3600,6],[10000,8]]){
    const g=survey(count,n),src=g.index.array.slice(),ranges=g.userData.ranges42
    const original=ranges.slice(),before=shadow(g)
    const parts=airportSections52(g,mat)
    assert.equal(parts.length,n*n)
    assert.equal(parts[0].geometry,g)
    assert.deepEqual(shadow(g),before)
    let cursor=0
    const covered=new Uint8Array(src.length)
    for(const part of parts){
      const geo=part.geometry,{start,count}=geo.drawRange
      assert.equal(part.material,mat)
      assert.equal(geo.index,g.index)
      assert.equal(geo.attributes.position,g.attributes.position)
      assert.equal(geo.attributes.metric41,g.attributes.metric41)
      assert.equal(start,cursor)
      cursor+=count
      const {center,radius}=geo.boundingSphere
      assert.ok(radius<100)
      const p=new T.Vector3()
      for(let i=start;i<cursor;i++){
        p.fromBufferAttribute(geo.attributes.position,g.index.array[i])
        assert.ok(center.distanceTo(p)<=radius)
      }
    }
    assert.equal(cursor,src.length)
    for(let i=0;i<ranges.length;i+=8){
      for(let k=0;k<8;k++)if(k!==6)assert.equal(ranges[i+k],original[i+k])
      for(let j=0;j<ranges[i+7];j++){
        const t=ranges[i+6]+j
        assert.equal(g.index.array[t],src[original[i+6]+j])
        covered[t]++
      }
    }
    assert.ok(covered.every(n=>n===1))
  }
})
test('Small airports and the streamed worker keep the original index and shadow range contract',()=>{
  const g=survey(999,4),src=g.index.array,ranges=g.userData.ranges42
  const prev=ranges.slice(),parts=airportSections52(g,new T.MeshBasicMaterial())
  assert.equal(parts.length,1)
  assert.equal(parts[0].geometry,g)
  assert.equal(g.index.array,src)
  assert.equal(g.drawRange.count,Infinity)
  const packet={indices:src}
  quarters46(packet,ranges,[-1000,-450,450,-450,450,1000,-1000,1000])
  assert.equal(packet.sections.length,54)
  assert.deepEqual(ranges,prev)
  assert.notEqual(packet.indices,src)
})
