import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync as read } from 'node:fs'
import { createHash } from 'node:crypto'
import * as T from './public/three.js'
import airports from './public/ports.js'
import { loadSite } from './public/geography.js'
import { taxiClearance } from './public/traffic.js'
import { parkedStands } from './public/stands18.js'
import { renderScale } from './public/performance15.js'
import { airside } from './public/airside18.js'
import { grassSurface, infield18 } from './public/surface15.js'

test('V18 city and airfield materials match the two GPU exports', () => {
  const metadata = JSON.parse(read('graphics/render18.json', 'utf8'))
  for (const name of ['fronts18.webp', 'infield18.webp']) {
    const pic = read('public/' + name)
    const info = metadata.files[name]
    assert.deepEqual(info.dimensions, [2048, 2048])
    assert.equal(pic.subarray(8, 12).toString(), 'WEBP')
    assert.equal(pic.length, info.bytes)
    assert.ok(metadata.hardware[info.gpu])
    assert.equal(createHash('sha256').update(pic).digest('hex'), info.sha256)
  }
})
test('The flight can start without the optional textures and retry a failed decode', async () => {
  assert.equal(await infield18(), null)
  const grit = new T.CanvasTexture({width:32,height:32})
  let requests = 0
  globalThis.Image = class {
    async decode() {
      assert.equal(this.src, '/infield18.webp')
      requests++
      if (requests === 1) throw Error('Offline')
    }
  }
  try {
    assert.equal(await infield18(), null)
    const a = new T.MeshLambertMaterial({map: grit})
    const b = new T.MeshLambertMaterial({map: grit})
    const first = grassSurface(a,grit,{a:airports[0]})
    const next = grassSurface(b,grit,{a:airports[1]})
    a.dispose()
    await infield18()
    assert.equal(requests,2)
    assert.equal(first.ready.value,0)
    assert.equal(first.field.value,grit)
    assert.equal(next.ready.value,1)
    assert.equal(next.field.value.wrapS, T.RepeatWrapping)
    b.dispose()
    grit.dispose()
  } finally {
    delete globalThis.Image
  }
})
test('All airfields have a safe windsock site, valid light and sign geometry on both traffic sides', async () => {
  let layouts = 0
  const texture = () => new T.CanvasTexture()
  for (const a of airports) {
    const geo = await loadSite(a)
    assert.ok(geo)
    for (const side of [-1,1]) {
      const scene = new T.Scene()
      scene.userData.apron = {side}
      const lamps=[], marks=[]
      const {mounts,sockSite} = airside({a,geo},scene,texture,lamps,marks)
      assert.ok(sockSite && Math.abs(sockSite[0]) > 25, a.id)
      assert.notEqual(geo.ground(...sockSite),7)
      assert.ok(lamps.length > 15 && mounts.length > 30)
      for (const batch of [mounts,marks,lamps])
        assert.ok(batch.every(row=>row.every(Number.isFinite)),a.id)
      assert.ok(scene.children.length <= 1)
      for (const obj of scene.children) {
        const p = obj.geometry.getAttribute('position')
        assert.ok(p.array.every(Number.isFinite))
        for(let i=0; i<p.count; i++) assert.ok(Math.abs(p.getX(i))>25,a.id)
        obj.geometry.dispose()
        obj.material.map.dispose()
        obj.material.dispose()
      }
      layouts++
    }
  }
  assert.ok(layouts >= 72)
})
test('Taxiway borders break at crossings and remain clear of parallel centre lines', () => {
  const gap = taxiClearance([[0,200,150,200],[45,110,45,500]])
  assert.equal(gap(50,200,0,1),0)
  assert.equal(gap(50,211,0,1),11)
  assert.ok(gap(50,350,0,1)>14)
  assert.ok(taxiClearance()(50,200,0,1)>14)
})

test('Mobile apron traffic is bounded, dry, and clear of the runway', async () => {
  const a = airports.find(a=>a.id==='HND')
  const geo = {...await loadSite(a), roof:()=>-Infinity}
  const brush = new Proxy({}, {get:()=>()=>{}})
  const scene = new T.Scene()
  const boxes = []
  globalThis.innerWidth=360
  try {
    parkedStands({a,geo},scene,(x,z,b)=>Math.abs(x)>b,boxes,brush)
    assert.equal(scene.children.length,2)
    const [jets,paint] = scene.children
    assert.ok(jets.count>0 && jets.count<=14)
    assert.equal(jets.count,paint.count)
    const positions=[]
    for (let j=0;j<jets.count;j++) {
      const p = jets.instanceMatrix.array.slice(16*j,16*j+16)
      assert.ok(p.every(Number.isFinite))
      assert.ok(Math.abs(p[12])>135)
      assert.notEqual(geo.ground(p[12],-p[14]),7)
      for(const [x,z] of positions)
        assert.ok(Math.hypot(p[12]-x,p[14]-z)>43.9)
      positions.push([p[12],p[14]])
    }
    for(const obj of scene.children){
      obj.geometry.dispose()
      obj.material.dispose()
    }
  } finally {
    delete globalThis.innerWidth
  }
})

test('Automatic scaling preserves native CSS detail on narrow flight decks', () => {
  for (const [w,h] of [[320,568],[568,320],[390,844],[844,390]]) {
    assert.equal(renderScale(w,h,1,.64,true),1)
    assert.ok(renderScale(w,h,2,.64,true)>=1)
    assert.equal(renderScale(w,h,1,.64,false),.64)
  }
  assert.equal(renderScale(1920,1080,2,.64,true),renderScale(1920,1080,2,.64,false))
})

import { standbyTime } from './public/dock.js'
test('The compact ENG clock follows elapsed flight seconds through hour rollover', () => {
  assert.equal(standbyTime(0), '00:00')
  assert.equal(standbyTime(59.99), '00:59')
  assert.equal(standbyTime(60), '01:00')
  assert.equal(standbyTime(3611.7), '1:00:11')
})
