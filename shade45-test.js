import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {load45,sheet45,incoming45} from './public/surface15.js'
import {mappedMaterial41,plates45} from './public/facades41.js'
import {facade} from './public/skyline.js'

function mock(touch,decode,extra={}){
  const files=[]
  const overrides={
    Image:class{
      set src(file){
        this.src45=file
        files.push(file)
        const side=file.endsWith('-1.webp')?1024:2048
        this.width=this.naturalWidth=this.height=this.naturalHeight=side
      }
      decode(){return decode(this)}
    },
    navigator:{deviceMemory:8,...extra},
    matchMedia:()=>({matches:touch}),
  }
  const saved=Object.entries(overrides).map(([k,v])=>{
    const prior=Object.getOwnPropertyDescriptor(globalThis,k)
    Object.defineProperty(globalThis,k,{configurable:true,value:v})
    return ()=>prior?Object.defineProperty(globalThis,k,prior):delete globalThis[k]
  })
  return {files,restore(){for(const reset of saved)reset()}}
}

test('The four game sheets match their physical atlas dimensions and transfer budgets',()=>{
  for(const name of ['ground45','facades45']){
    for(const side of [1024,2048]){
      const data=readFileSync('public/'+name+(side===1024?'-1':'')+'.webp')
      assert.equal(data.toString('ascii',8,12),'WEBP')
      const code=data.toString('ascii',12,16)
      let width,height
      if(code==='VP8 '){
        width=data.readUInt16LE(26)&16383
        height=data.readUInt16LE(28)&16383
      }else if(code==='VP8L'){
        const sizes=data.readUInt32LE(21)
        width=1+(sizes&16383)
        height=1+((sizes>>>14)&16383)
      }else{
        assert.equal(code,'VP8X')
        width=1+data.readUIntLE(24,3)
        height=1+data.readUIntLE(27,3)
      }
      assert.deepEqual([width,height],[side,side])
      assert.ok(data.length<(side===1024?550000:2600000))
    }
  }
})

test('A phone shares one texture request, retries a failed download and never requests the larger image',async()=>{
  const {files,restore}=mock(true,async img=>{
    if(img.src45.endsWith('ground45-1.webp')&&files.filter(file=>file===img.src45).length===1)throw Error('offline')
  })
  try{
    const m=await import('./public/surface15.js?touch45')
    assert.equal(files.filter(file=>file.includes('45')).length,0)
    const job=m.load45('ground45')
    assert.equal(job,m.load45('ground45'))
    assert.equal(await job,null)
    assert.equal(m.incoming45('ground45'),undefined)
    assert.equal((await m.load45('ground45')).width,1024)
    await m.load45('facades45')
    assert.deepEqual(files.filter(file=>file.includes('45')),['/ground45-1.webp','/ground45-1.webp','/facades45-1.webp'])
  }finally{restore()}
})

test('Data saver skips optional texture downloads, and an invalid UHD response cannot be uploaded',async()=>{
  const {files,restore}=mock(false,async img=>{if(img.src45==='/ground45.webp')img.naturalHeight=2},
    {connection:{saveData:true}})
  try{
    const m=await import('./public/surface15.js?connection45')
    assert.equal(await m.load45('ground45'),null)
    assert.ok(!files.some(file=>file.includes('45')))
    navigator.connection.saveData=false
    const img=await m.load45('ground45')
    assert.equal(img.width,1024)
    assert.ok(!files.includes('/facades45.webp'))
    assert.throws(()=>m.load45('../other-file'),/Unknown/)
  }finally{restore()}
})

test('A delayed decode upgrades the existing facade material and is shared across streamed districts',async()=>{
  let resolve
  const ready=new Promise(done=>{resolve=done})
  const {restore}=mock(false,()=>ready)
  const previous=globalThis.document
  let texture
  try{
    const c={a:{id:'HYD'},time:'Day'}
    const promise=load45('facades45')
    assert.equal(incoming45('facades45'),promise)
    globalThis.document={createElement:()=>({})}
    texture=plates45(c)
    assert.equal(texture.image.width,1)
    resolve()
    const img=await promise
    assert.equal(sheet45('facades45'),img)
    assert.equal(texture.image,img)
    assert.equal(texture.image.width,2048)
    assert.equal(plates45(c),texture)
    assert.equal(plates45({...c,carrier:true}),null)
  }finally{
    if(previous)globalThis.document=previous
    else delete globalThis.document
    restore()
  }
  const setup={a:{id:'HYD'},time:'Day'}
  for(const mat of [mappedMaterial41(setup),facade(setup,false)]){
    const s={uniforms:{},fragmentShader:'#include <color_fragment>',vertexShader:'#include <begin_vertex>'}
    mat.onBeforeCompile(s)
    assert.equal(s.uniforms.fronts45.value,texture)
    assert.equal(mat.defines.FA_PLATES45,1)
    assert.match(s.fragmentShader,/textureLod\(fronts45/)
    mat.dispose()
  }
})
