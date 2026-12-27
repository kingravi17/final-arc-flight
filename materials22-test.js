import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import * as T from './public/three.js'
import { airportAtlas22, meadow22, grassSurface } from './public/surface15.js'

test('Both dual-GPU bakes match the two shipped material files', () => {
  const m=JSON.parse(readFileSync('graphics/render22.json','utf8'))
  assert.equal(m.version,22)
  for(const [i,n] of ['airfields22.webp','meadow22.webp'].entries()){
    const f=m.files[n], data=readFileSync('public/'+n)
    assert.deepEqual(f.dimensions,[2048,2048])
    assert.equal(f.gpu,i%m.hardware.length)
    assert.equal(data.length,f.bytes)
    assert.equal(data.toString('ascii',8,12),'WEBP')
    assert.equal(createHash('sha256').update(data).digest('hex'),f.sha256)
  }
})
test('New airfield textures stay optional in the offline service worker', async()=>{
  const s=readFileSync('public/sw.js','utf8')
  const shell=s.slice(0,s.indexOf('self.addEventListener'))
  assert.ok(!/airfields22|meadow22/.test(shell))
  assert.ok(s.includes('(airfields|meadow)22'))
  assert.equal(await meadow22(),null)
  assert.equal(await airportAtlas22(),null)
})
test('A shared, retriable decode survives a stale in-flight mesh and frees scene textures on disposal',async()=>{
  const previous=globalThis.Image
  const fetches=[]
  let resolve
  const ready=new Promise(r=>{resolve=r})
  class LoadedImage{
    naturalWidth=2048
    naturalHeight=2048
    width=2048
    height=2048
    decode(){ fetches.push(this.src);return ready }
  }
  globalThis.Image=LoadedImage
  try{
    const soil=new T.CanvasTexture({}), retired=new T.MeshBasicMaterial(), current=new T.MeshBasicMaterial()
    const c={a:{id:'INN',type:'mountains'}}
    const a=grassSurface(retired,soil,c),b=grassSurface(current,soil,c)
    assert.equal(a.gain.value,0)
    retired.dispose()
    assert.equal(airportAtlas22(),airportAtlas22())
    assert.equal(meadow22(),meadow22())
    resolve()
    await Promise.all([airportAtlas22(),meadow22()])
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(a.sod.value,soil)
    assert.equal(a.gain.value,0)
    assert.equal(b.gain.value,1)
    assert.equal(b.packed.value,1)
    assert.equal(b.sod.value.image.src,'/meadow22.webp')
    assert.equal(b.sod.value.wrapS,T.RepeatWrapping)
    assert.equal(b.sod.value.wrapT,T.RepeatWrapping)
    assert.equal(b.sod.value.colorSpace,T.NoColorSpace)
    assert.deepEqual(fetches.sort(),['/airfields22.webp','/meadow22.webp'])
    let freed=false
    b.sod.value.addEventListener('dispose',()=>{freed=true})
    current.dispose()
    assert.ok(freed)
  }finally{globalThis.Image=previous}
})

test('Each handheld mip derives from its Kaggle source and together the pair is under 550 KB',()=>{
  const phone=JSON.parse(readFileSync('graphics/mips22.json','utf8'))
  const desktop=JSON.parse(readFileSync('graphics/render22.json','utf8')).files
  let bytes=0
  for(const name of ['airfields22','meadow22']){
    const small=name+'-1.webp', data=readFileSync('public/'+small), mip=phone[small]
    assert.deepEqual([mip.width,mip.height],[1024,1024])
    assert.equal(mip.source,desktop[name+'.webp'].sha256)
    assert.equal(createHash('sha256').update(data).digest('hex'),mip.sha256)
    bytes+=data.length
  }
  assert.ok(bytes<550000)
})
