import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {load45,materialTier50,sheetName50} from './public/surface15.js'
import {mappedMaterial41,plates45} from './public/facades41.js'
import {facade,controlTower} from './public/skyline.js'
import {hangarBays} from './public/landscape.js'
import {hudsonCity42} from './public/hudsonCity42.js'
import {Scene,SRGBColorSpace} from './public/three.js'

test('Cycles 52 source and two reduced tiers have the required dimensions and bounded transfer sizes',()=>{
  for(const [variant,side,cap] of [['-1',1024,300000],['',2048,975000],['-4',4096,3100000]]){
    const buffer=readFileSync('public/facade52'+variant+'.webp')
    assert.equal(buffer.toString('ascii',8,12),'WEBP')
    assert.equal(buffer.toString('ascii',12,16),'VP8 ')
    assert.equal(buffer.readUInt16LE(26)&16383,side)
    assert.equal(buffer.readUInt16LE(28)&16383,side)
    assert.ok(buffer.length<cap)
  }
})

function compile(material){
  const s={uniforms:{},vertexShader:'#include <begin_vertex>',
    fragmentShader:'#include <map_fragment>\n#include <color_fragment>'}
  material.onBeforeCompile(s)
  return s
}

test('Delayed decode, day, night, streamed city, airport hall and ATC tower share one GPU facade texture',async t=>{
  const requests=[]
  let time=20,resolve
  let fail=true
  const wait=new Promise(done=>{resolve=done})
  const overrides={
    performance:{now:()=>time},
    navigator:{deviceMemory:8},
    document:{createElement:()=>({getContext:()=>({fillRect(){},drawImage(){}})})},
    Image:class{
      set src(file){
        this.path=file
        requests.push(file)
        const n=file.endsWith('-1.webp')?1024:file.endsWith('-4.webp')?4096:2048
        this.width=this.naturalWidth=this.height=this.naturalHeight=n
      }
      async decode(){
        if(this.path.includes('facade52')){
          if(fail)throw Error('older offline cache')
          await wait
        }
      }
    }
  }
  for(const [key,value] of Object.entries(overrides)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key])
  }
  const c={a:{id:'HYD'},time:'Day'}
  assert.equal(plates45(c),null)
  const pending=load45('facade52').then(img=>img||load45('facades45'))
  const legacy=plates45(c)
  assert.equal(legacy.image.width,1)
  assert.equal(legacy.image.width,(compile(mappedMaterial41(c))).uniforms.fronts45.value.image.width)
  await pending
  assert.equal(legacy.name,'facades45')
  assert.equal(compile(mappedMaterial41(c)).uniforms.bake52.value,-1)

  fail=false
  const job=load45('facade52')
  const texture=plates45(c)
  assert.equal(texture.image.width,1)
  assert.equal(texture.colorSpace,SRGBColorSpace)
  const first=compile(mappedMaterial41(c))
  assert.equal(first.uniforms.bake52.value,0)
  resolve()
  const decoded=await job
  assert.equal(texture.image,decoded)
  time+=270
  assert.equal(first.uniforms.bake52.value,.5)
  time+=270
  assert.equal(first.uniforms.bake52.value,1)
  assert.equal(plates45({...c,carrier:true}),texture)
  assert.equal(plates45({...c,hudson:true}),texture)
  for(const time of ['Day','Dusk','Night']){
    const d={...c,time},night=time==='Night'
    const tower=controlTower(0,0,0,42,night,d.a.id,d)
    const bays=hangarBays(night,d.a.id,null,d)
    assert.ok(bays.add([0,0,0,44,40,44,40,0,0,0],1,9,0,23))
    const hangar=bays.mesh()
    assert.equal(tower.geometry.groups.length,0)
    assert.equal(hangar.geometry.groups.length,0)
    assert.ok(tower.geometry.attributes.uv.array.some(u=>u>3))
    assert.ok(tower.geometry.attributes.uv.array.some(u=>u<0))
    const terminal=facade(d,false)
    terminal.defines.FA_AIRPORT=1
    const mats=[mappedMaterial41(d),facade(d,false),facade(d,true),terminal,tower.material,hangar.material]
    for(const [i,m] of mats.entries()){
      const s=compile(m)
      assert.equal(s.uniforms.fronts45.value,texture)
      assert.equal(s.uniforms.bake52,first.uniforms.bake52)
      assert.equal(m.defines.FA_PLATES45,1)
      assert.equal((s.fragmentShader.match(/uniform sampler2D fronts45;/g)||[]).length,1)
      assert.equal((s.fragmentShader.match(/textureLod\(fronts45,/g)||[]).length,1)
      assert.match(s.fragmentShader,/if\(weight<.002\)return base/)
      assert.match(s.fragmentShader,/1.-.78\*lit/)
      assert.match(s.fragmentShader,[/finish=cladding52/,/diffuseColor.rgb=cladding52/,/diffuseColor.rgb=cladding52/,
        /wall=imprint52/,/imprint52\(diffuseColor.rgb,cab52/,/imprint52\(diffuseColor.rgb,plane52/][i])
      m.dispose()
    }
    tower.geometry.dispose()
    hangar.geometry.dispose()
  }
  let released=false
  texture.addEventListener('dispose',()=>{released=true})
  materialTier50(c,'uhd')
  await load45(sheetName50(c,'facade52'))
  assert.equal(plates45(c).image.width,4096)
  assert.ok(released)
  // The Hudson scene derives a local palette context. It should keep
  // the incoming mission's high-resolution cache key across the copy.
  c.hudson=true
  c.time='Dusk'
  const scene=new Scene()
  hudsonCity42(scene,c)
  const bank=scene.getObjectByName('Hudson slab')
  assert.ok(bank.isInstancedMesh)
  const shader=compile(bank.material)
  assert.equal(shader.uniforms.fronts45.value.image.width,4096)
  assert.match(shader.fragmentShader,/diffuseColor.rgb=cladding52/)
  scene.traverse(item=>{item.geometry?.dispose();item.material?.dispose()})
  materialTier50(c,'economy')
  assert.equal(plates45(c).image.width,2048)
  assert.equal(requests.filter(v=>v.includes('facade52-4')).length,1)
})
