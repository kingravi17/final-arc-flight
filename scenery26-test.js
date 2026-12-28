import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {sortieFlight} from './public/sorties26.js'
import {villageEdges26,occupiedStreets26} from './public/skyline.js'
import {shoreMaterial26,keepInland26} from './public/relief.js'

test('Delhi and Mumbai street infill follows occupied land and leaves empty grass and water intact',()=>{
  const n=24,cover=new Uint8Array(n*n).fill(4)
  const mid=12*n+12,far=12*n+19
  cover[mid+1]=7
  const one=occupiedStreets26(cover,[[20,20]],n)
  assert.ok(one[mid]>one[mid-1]&&one[mid-1]>one[mid-2])
  assert.equal(one[mid+1],0)
  assert.equal(one[far],0)
  assert.equal(one[mid+2],0)
  const many=occupiedStreets26(cover,[[20,20],[17,16]],n)
  assert.equal(many[mid],255)
  assert.equal(many[far],0)
  assert.deepEqual(occupiedStreets26(cover,[],n),new Uint8Array(n*n))
  // A populated plot on the east edge must not bleed through to the west.
  const edge=occupiedStreets26(cover,[[460,20]],n)
  assert.equal(edge[13*n],0)
  assert.equal(cover[far],4)
})

test('V26 ground and day facade files match the actual GPU run, including phone sizes',()=>{
  const render=JSON.parse(readFileSync('graphics/render26.json','utf8').replace(/^\uFEFF/,''))
  assert.equal(render.version,26)
  assert.ok(render.hardware.length)
  const sw=readFileSync('public/sw.js','utf8')
  for (const name of ['ground26','walls26']) for(const half of [true,false]) {
    const file=name+(half?'-1':'')+'.webp'
    const item=render.files[file], bytes=readFileSync('public/'+file)
    const dim=half?1024:2048
    assert.deepEqual(item.dimensions,[dim,dim])
    assert.equal(bytes.length,item.bytes)
    assert.equal(bytes.toString('ascii',8,12),'WEBP')
    assert.equal(createHash('sha256').update(bytes).digest('hex'),item.sha256)
    assert.ok(item.average.every(n=>n>30 && n<225))
    assert.ok(render.hardware[item.gpu])
    assert.ok(sw.includes('(walls|ground)26'))
  }
})

test('Choose the mobile atlas once, reuse between retries and retain the night and offline fallbacks',async()=>{
 const loading=[]
 const missing=new Set()
 let touch=true
 globalThis.matchMedia=()=>({matches:touch})
 globalThis.Image=class {
   set src(url){loading.push(url);this.file=url;this.width=this.naturalWidth=this.naturalHeight=url.includes('-1.')?1024:2048}
   async decode(){if(missing.has(this.file))throw Error('offline')}
 }
 try{
   const {cityPlates24,scrub26}=await import('./public/surface15.js?phone26')
   assert.equal((await scrub26()).file,'/ground26-1.webp')
   const pair=await Promise.all([cityPlates24(false),cityPlates24(false)])
   assert.equal(pair[0].file,'/walls26-1.webp')
   assert.equal(pair[0],pair[1])
   assert.equal(loading.filter(n=>n==='/walls26-1.webp').length,1)
   assert.equal((await cityPlates24(true)).file,'/citynight24-1.webp')
   touch=false
   missing.add('/walls26.webp')
   missing.add('/ground26.webp')
   assert.equal((await cityPlates24(false)).file,'/cityday24.webp')
   assert.equal(await scrub26(),null)
   missing.clear()
   assert.equal((await scrub26()).file,'/ground26.webp')
   assert.equal((await cityPlates24(false)).file,'/walls26.webp')
 }finally{delete globalThis.Image;delete globalThis.matchMedia}
})

test('Access lanes extend beyond the surveyed town without row wrapping or filling the water',()=>{
  const n=24, cells=new Uint8Array(n*n)
  const centre=n*13+8
  cells[centre]=4
  cells[centre+1]=7
  cells[0]=4
  const mask=villageEdges26(cells,n)
  assert.equal(mask[centre],255)
  assert.equal(mask[centre+1],0)
  assert.equal(mask[n-1],0)
  assert.ok(mask[centre+2]>0)
  assert.equal(mask[centre+4],0)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    let count=0
    for(let u=Math.max(0,i-3);u<=Math.min(i+3,n-1);u++)
      for(let v=Math.max(0,j-3);v<=Math.min(j+3,n-1);v++)count+=cells[u+v*n]===4
    const k=cells[j*n+i]
    assert.equal(mask[j*n+i],k===7?0:k===4?255:Math.min(116,count*6))
  }
})

test('Coastal plant positions use the visible land contour and trees remain in stable order',()=>{
 const mask=new Float32Array(384**2)
 for(let j=0;j<384;j++)mask.fill(1,384*j+192,384*(j+1))
 const a=[21,120,4,12,12],b=[670,-240,8,22,15],c=[8000,1,0,5,9]
 const trees=[[-21,0,0,5,18],a,[4,0,3,6,14],b,c]
 keepInland26(trees,mask)
 assert.deepEqual(trees,[a,b,c])
 const mat=shoreMaterial26({value:7},-35,false)
 const s={uniforms:{},fragmentShader:'#include <color_fragment>',vertexShader:'#include <begin_vertex>'}
 mat.onBeforeCompile(s)
 assert.equal(s.uniforms.lagoon26.value,-35)
 assert.match(s.fragmentShader,/texture2D\(wrack26/)
 mat.dispose()
})

test('Special operations have offline briefings, cache updater links and the shared attempt journal',()=>{
 const update=readFileSync('public/refresh.html','utf8')
 const app=readFileSync('public/app.js','utf8')
 const cache=readFileSync('public/sw.js','utf8')
 for(const m of ['wave','turn','scan','drop','glide','tower','reject']) {
   assert.ok(update.includes("'"+m+"'"))
   const art=sortieFlight(m).sortie.art || 'op26-'+m+'.webp'
   assert.ok(readFileSync('public/'+art).length>3600,art)
   assert.ok(cache.includes('/'+art) || art==='op26-'+m+'.webp' && cache.includes("'"+m+"'"),art)
 }
 assert.ok(app.includes('express.open(location.hash.slice(1))'))
 assert.match(app,/\n\s*journal,\s*held,?\s*\)/)
 assert.match(readFileSync('public/controls.js','utf8'),/journal\?\.begin\(c, f\)/)
 for (const module of ['sorties26.css','sorties26.js','goaround34.js','radio34.js','ledger34.js','runs34.js']) {
   assert.ok(cache.includes('/'+module),module)
 }
})

