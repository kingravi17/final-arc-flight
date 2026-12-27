import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync as read } from 'node:fs'
import { skyPreset, skyFor } from './public/sky14.js'
import { trackFlare, flareCue, flareReport } from './public/flare17.js'

test('Full domes, packed waves and cabin normals match the Kaggle render manifest', () => {
  const manifest = JSON.parse(read('graphics/render17.json','utf8'))
  for (const name of ['clear', 'amber', 'overcast', 'swell', 'grain']) {
    const file = name+'17.webp'
    const item = manifest.files[file]
    const data = read('public/'+file)
    assert.ok(manifest.hardware[item.gpu])
    assert.deepEqual(item.dimensions, name === 'swell' ? [1536,1536] : name === 'grain' ? [1024,1024] : [4096,1024])
    assert.equal(data.length,item.bytes)
    assert.equal(createHash('sha256').update(data).digest('hex'),item.sha256)
  }
})
test('Dusk and dawn use warm light, rain and storms select the cloud bank', async () => {
  for (const time of ['Dusk','Dawn']) assert.equal(skyPreset({time}), 'amber')
  for (const vis of ['Storm','Rain']) assert.equal(skyPreset({time:'Dusk',vis}), 'overcast')
  assert.equal(skyPreset({time:'Day',vis:'Clear'}), 'clear')
  assert.equal(await skyFor({time:'Day'}), false)
})
test('Request a single panorama per weather and gracefully fall back offline', async () => {
  const calls = []
  globalThis.Image = class {
    async decode() {
      calls.push(this.src)
      if (this.src.includes('amber')) throw new Error('offline')
    }
  }
  try {
    const c = { time:'Dusk' }
    assert.deepEqual(await Promise.all([skyFor(c),skyFor(c)]),[true,true])
    assert.deepEqual(calls,['/amber24.webp','/amber17.webp','/sky14.webp'])
    await skyFor(c)
    assert.equal(calls.length,3)
  } finally { delete globalThis.Image }
})
test('A minor correction does not replace the main flare in the debrief', () => {
  const f = { h:25*.3048,ground:true,contact:{sink:316} }
  assert.match(flareCue(f,true),/½ s/)
  for(let i=0;i<31;i++) trackFlare(f,.9,1/60)
  trackFlare(f,0,1/60)
  f.h = 2*.3048
  for(let i=0;i<5;i++) trackFlare(f,.12,1/60)
  assert.equal(f.flareFeet,25)
  assert.ok(f.flareSeconds > .5)
  assert.match(flareReport(f).tip,/met the target/)
})

