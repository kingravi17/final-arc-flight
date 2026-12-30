import test from 'node:test'
import assert from 'node:assert/strict'
import ports from './public/ports.js'
import {woodland} from './public/relief.js'
import {mappedMaterial41} from './public/facades41.js'
import {facade} from './public/skyline.js'
import {district48} from './public/district48.js'
import {streetMaterial47} from './public/streetLook47.js'
import {load45,materialTier50} from './public/surface15.js'
import {SRGBColorSpace} from './public/three.js'

const place=(id,time='Day')=>({a:ports.find(a=>a.id===id),date:'2026-12-29',time,vis:'Clear'})
function compile(material){
  const s={uniforms:{},
    vertexShader:'#include <uv_vertex>\n#include <color_vertex>\n#include <begin_vertex>',
    fragmentShader:'void main(){\n#include <map_fragment>\n#include <color_fragment>\n#include <alphatest_fragment>\n#include <emissivemap_fragment>\n}'}
  material.onBeforeCompile(s)
  return s
}
function temporary(t,name,value){
  const old=Object.getOwnPropertyDescriptor(globalThis,name)
  Object.defineProperty(globalThis,name,{value,configurable:true})
  t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else delete globalThis[name]})
}
function canvas(t){
  const ctx=new Proxy({},{get:()=>()=>{}})
  temporary(t,'document',{createElement:()=>({getContext:()=>ctx})})
}

test('Airport woodland uses a raised crown within the same silhouette and at most two draws',t=>{
  canvas(t)
  const plots=Array.from({length:120},(_,i)=>[i*10,30,128,9,14,9])
  for(const id of ['IXL','INN']){
    const kinds=new Set()
    let count=0
    woodland(place(id),plots,(rows,g,m)=>{
      count+=rows.length
      const {position,uv}=g.attributes
      assert.equal(position.count,24)
      assert.equal(uv.count,position.count)
      const s=compile(m)
      kinds.add(s.uniforms.evergreen53.value)
      for(let i=0;i<position.count;i++){
        assert.ok(Math.abs(position.getX(i))<=.5&&Math.abs(position.getY(i))<=.5&&Math.abs(position.getZ(i))<=.5)
        assert.ok(uv.getX(i)>.0&&uv.getX(i)<1&&uv.getY(i)>=0&&uv.getY(i)<=1)
      }
      for(let i=12;i<24;i+=3){
        assert.ok(position.getY(i+2)>position.getY(i))
        assert.ok(uv.getX(i)>.75&&uv.getX(i+2)>.75)
      }
      assert.equal(s.uniforms.amount53.value,0)
      assert.match(s.fragmentShader,/if\(amount53<1\.&&ready50/)
      assert.match(s.fragmentShader,/foliage53\(diffuseColor\.rgb,leaves50/)
      assert.equal(m.alphaTest,.295)
      g.dispose();m.map.dispose();m.dispose()
    })
    assert.equal(count,plots.length)
    assert.deepEqual([...kinds],id==='IXL'?[0]:[0,1])
  }
})

test('Near and medium trees anchor species to the root and retain complementary opacity',()=>{
  const c=place('HYD')
  const close=compile(streetMaterial47('oak',c))
  const far=compile(streetMaterial47('duct',c))
  assert.equal(close.vertexShader,far.vertexShader)
  assert.equal(close.fragmentShader,far.fragmentShader)
  assert.match(close.vertexShader,/rooted53=fract\(instanceMatrix\[3\]\.xz/)
  assert.ok(close.vertexShader.indexOf('species53=vec3(')<close.vertexShader.indexOf('float taper53='))
  assert.match(close.fragmentShader,/1\.-mask49:mask49/)
  const road=compile(streetMaterial47('avenue',c))
  assert.equal(road.uniforms.nature53,undefined)
})

test('Mapped buildings, terminal, riverfront, distant block and street trees share the native GPU sheet',async t=>{
  let loaded=0
  const c=place('HYD')
  temporary(t,'navigator',{deviceMemory:8})
  temporary(t,'Image',class {
    set src(file){
      const large=file.includes('nature53-4')
      if(large)loaded++
      this.width=this.height=this.naturalWidth=this.naturalHeight=large?4096:2048
    }
    async decode(){}
  })
  materialTier50(c,'uhd')
  const image=await load45('nature53-4')
  assert.ok(image)
  const block=district48(c)
  const shaders=[compile(mappedMaterial41(c)),compile(facade(c)),compile(facade({...place('JFK'),hudson:true},true,null,c)),
    compile(block.material),compile(streetMaterial47('oak',c)),compile(streetMaterial47('duct',c))]
  const sheet=shaders[0].uniforms.nature53.value
  for(const s of shaders){
    assert.equal(s.uniforms.nature53.value,sheet)
    assert.equal(s.uniforms.amount53.value,1)
    assert.equal(s.fragmentShader.match(/uniform sampler2D nature53;/g).length,1)
    assert.ok((s.fragmentShader.match(/uniform sampler2D /g)||[]).length<14)
  }
  for(const s of shaders.slice(0,4)){
    assert.ok(s.fragmentShader.indexOf('vec3 patch53(')<s.fragmentShader.indexOf('vec3 patina53('))
    assert.match(s.fragmentShader,/=patina53\(/)
  }
  const wall=shaders[1].fragmentShader
  assert.ok(wall.indexOf('vec2 pixel52=')>0&&wall.indexOf('vec2 pixel52=')<wall.indexOf('if(distance21>1150.'))
  assert.match(shaders[0].fragmentShader,/old53>\.001\?old53\*mineral50/)
  assert.equal(loaded,1)
  assert.equal(sheet.image,image)
  assert.equal(sheet.colorSpace,SRGBColorSpace)
  const disabled=compile(mappedMaterial41({...c,erosion42:false}))
  assert.equal(disabled.uniforms.amount53.value,0)
  block.dispose()
})
