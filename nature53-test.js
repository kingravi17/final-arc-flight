import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {prepareNature53, bindNature53,warmNature53} from './public/nature53.js'
import {materialTier50, load45} from './public/surface15.js'
import {quarters46} from './public/quarters46.js'

test('The four source panels ship at native, normal and phone resolution with the GPU receipt',()=>{
  const receipt=JSON.parse(readFileSync('render53.json','utf8'))
  assert.ok(receipt.source.gpu)
  assert.match(receipt.source.cycles,/Cycles/)
  for(const [tag,n] of [['-1',1024],['',2048],['-4',4096]]){
    const b=readFileSync('public/nature53'+tag+'.webp')
    assert.equal(b.toString('ascii',8,12),'WEBP')
    assert.equal(b.readUInt16LE(26)&16383,n)
    assert.equal(b.readUInt16LE(28)&16383,n)
    assert.ok(JSON.stringify(receipt).includes(createHash('sha256').update(b).digest('hex')))
  }
})
test('Terrain, trees and facades share a single native sheet and survive an absent or disabled texture',async t=>{
  const requests=[]
  const previous=globalThis.Image
  t.after(()=>{if(previous)globalThis.Image=previous;else delete globalThis.Image})
  globalThis.Image=class{
    decode(){
      requests.push(this.src)
      this.naturalWidth=this.naturalHeight=this.src.endsWith('-4.webp')?4096:2048
      return Promise.resolve()
    }
  }
  const world={a:{id:'HYD'}}
  materialTier50(world,'uhd')
  const base={fragmentShader:'void main(){}'}
  bindNature53(base,world)
  assert.equal(base.uniforms.amount53.value,0)
  await Promise.all([load45('nature53-4'),load45('nature53-4')])
  prepareNature53(world)
  const other={fragmentShader:'void main(){}'}
  bindNature53(other,world)
  bindNature53(other,world)
  assert.equal(other.fragmentShader.match(/uniform sampler2D nature53/g).length,1)
  assert.equal(requests.filter(x=>x==='/nature53-4.webp').length,1)
  const texture=other.uniforms.nature53.value
  assert.equal(texture.image.naturalWidth,4096)
  assert.equal(base.uniforms.nature53.value,texture)
  assert.equal(other.uniforms.amount53.value,1)
  assert.equal(warmNature53({initTexture(){throw Error('WebView unavailable')}},world),false)
  let seen
  assert.equal(warmNature53({initTexture(t){seen=t}},world),true)
  assert.equal(seen,texture)
  assert.equal(warmNature53({initTexture(){}},{carrier:true}),false)
  let disposals=0
  texture.addEventListener('dispose',()=>disposals++)
  world.erosion42=false
  prepareNature53(world)
  assert.equal(disposals,1)
  assert.equal(base.uniforms.nature53.value,null)
  assert.equal(other.uniforms.amount53.value,0)
})
test('Native culling groups preserve all indexed triangles and complete building bounds',()=>{
  const n=2500, ranges=new Float32Array(n*8)
  const corners=[0,0,500,0,500,500,0,500]
  for(let i=0;i<n;i++){
    const x=10*(i%50),z=-10*Math.floor(i/50)
    ranges.set([x,x+8,z-4,z,-1,14,i*3,3],8*i)
  }
  for(const accurate of [true,false]){
    const data={indices:Uint32Array.from({length:n*3},(_,i)=>i)}
    quarters46(data,ranges,corners,accurate)
    assert.equal(data.sections.length,6*(accurate?25:9))
    const visited=new Set()
    for(let i=0;i<data.sections.length;i+=6){
      const [start,count,x,y,z,r]=data.sections.subarray(i,i+6)
      for(let j=start;j<start+count;j+=3){
        const t=data.indices[j]/3
        assert.ok(!visited.has(t));visited.add(t)
        assert.equal(data.indices[j+2],t*3+2)
        for(let k=0;k<8;k++){
          const p=t*8
          assert.ok(Math.hypot(ranges[p+(k&1)]-x,ranges[p+4+(k>>2)]-y,ranges[p+2+((k>>1)&1)]-z)<=r)
        }
      }
    }
    assert.equal(visited.size,n)
  }
})
