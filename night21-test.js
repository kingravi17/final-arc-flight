import test from 'node:test'
import assert from 'node:assert/strict'
import { lampData } from './public/environment.js'
import { airfieldLights } from './public/field14.js'
import { makeLens } from './public/lens16.js'
import * as T from './public/three.js'

test('Night runway stays distinct from blue taxiway markers and distant road traffic', () => {
  const lamps = [
    [18, 2, .55, 0x33ff9b],
    [158, 39, .5, 0x2683fe],
    [302, 67, 4.4, 0xffc77d],
    [-110, -112, 1.3, 0xffedbc],
    [0, 1800, .65, 0xff17bc],
  ]
  airfieldLights(3465, lamps, [])
  const original = structuredClone(lamps)
  const {sites, colours, sizes} = lampData(lamps, true)
  assert.deepEqual(lamps, original)
  assert.equal(sites.length, 3 * lamps.length)
  assert.equal(sizes.length, sites.length)
  assert.equal(colours.length, sites.length)
  assert.deepEqual(sites, lampData(lamps, false).sites)
  assert.equal(lampData(lamps, false).sizes, null)
  assert.deepEqual(colours, lampData(lamps, true).colours)
  assert.ok(colours[1]>colours[0] && colours[1]>colours[2])
  assert.ok(colours[5]>colours[3] && colours[5]>colours[4])
  for (let i=0; i<sizes.length; i+=3) {
    const [near, far, flux] = sizes.subarray(i,i+3)
    assert.ok(near >= far && far >= 1)
    assert.ok(flux > 0 && flux <= 1)
    if (i === 0 || i >= 12) {
      assert.ok(flux > sizes[5] && flux > sizes[8] && flux > sizes[11])
    }
  }
})

test('Clear daylight resolves the runway edges at range without bright centre lights or changes to other colours', () => {
  const lamps = [
    [24, 2, .55, 0x33ff9b], [50, 7, .3, 0x2586ff],
    [44, 10, 3, 0xffc77d], [122, 70, .65, 0xffedbc],
  ]
  airfieldLights(3200,lamps,[])
  const day=lampData(lamps,false,true)
  const hazy=lampData(lamps,false)
  assert.equal(hazy.rows,null)
  assert.deepEqual(day.sites,hazy.sites)
  assert.deepEqual(day.colours,hazy.colours)
  const threshold=day.sizes[2]
  const centre=lamps.findIndex(([,z,y])=>z===15 && y===.36)
  const edge=lamps.findIndex(([x,z])=>Math.abs(x)>25 && z===46)
  assert.ok(edge>0 && centre>0)
  assert.ok(threshold >= day.sizes[edge*3+2])
  assert.ok(day.sizes[edge*3+2]>4*day.sizes[centre*3+2])
  for(let n=1;n<=3;n++){
    assert.equal(day.rows[n*2],0)
    assert.equal(day.sizes[n*3+2],1)
  }
  // Twilight and heavy weather retain their original fixed-size lighting.
  assert.equal(hazy.sizes,null)
  assert.deepEqual(lampData(lamps,true,true),lampData(lamps,true))
})

test('Lamp spacing follows the physical rows, independent of threshold orientation and obstacle colours', () => {
  const lamps = [
    [20,2,.55,0x33ff9b], [-20,3478,.6,0xff2525],
    [12,1700,.65,0xff17bc], [710,540,397,0xff3223],
    [2,102,1,0x2586ff],
  ]
  airfieldLights(3478, lamps, [])
  const {rows, sizes} = lampData(lamps, true)
  assert.equal(rows.length, 2*lamps.length)
  assert.equal(lampData(lamps,false).rows, null)
  assert.ok(Math.abs(rows[0]+2.4)<1e-5)
  assert.equal(rows[2],rows[0])
  assert.equal(rows[4],-4)
  assert.equal(rows[6],0)
  assert.equal(rows[8],0)
  let edgeFlux, centreFlux
  for (let k=5;k<lamps.length;k++) {
    const [x,z,y] = lamps[k]
    const pitch=rows[k*2], gain=rows[k*2+1], power=sizes[k*3+2]
    assert.ok(gain>0 && gain<3)
    if (z<0) {
      assert.equal(pitch, y>1 && z%150===0 && z>=-300 ? -2 : 10)
    } else if (Math.abs(x)>20) {
      assert.equal(pitch,46)
      edgeFlux=gain*power
    } else {
      assert.equal(pitch,15)
      centreFlux=gain*power
    }
  }
  // The central row has 3x as many emitters, so an equal per-lamp
  // brightness would obscure the two strips of pavement on either side.
  assert.ok(centreFlux>0 && edgeFlux>3*centreFlux)
})

test('Handheld Auto keeps scattering and a sharp focus, Cinema keeps depth of field, Eco bypasses the lens', () => {
  const previous = globalThis.matchMedia
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0x0b1133,0.00041)
  const level = {scene, jet:new T.Object3D(), camera:new T.PerspectiveCamera()}
  let controls, samples, handheld=true
  const fake = {
    capabilities:{maxSamples:4}, extensions:{has:()=>false}, setRenderTarget(target){ if(target?.depthTexture) samples=target.samples },
    render(stage) {
      if (stage !== scene) controls=stage.children[0].material.uniforms
    }
  }
  try {
    globalThis.matchMedia = query => ({get matches(){return handheld && query.includes('coarse')}})
    const lens = makeLens(fake)
    const draw = (mode,t) => lens.render(level,{time:'Night',vis:'Clear'},{t},0,false,1,mode,820,340)
    assert.equal(draw('auto',0), 'lens')
    assert.equal(draw('auto',.02), 'lens')
    assert.equal(samples,0)
    assert.equal(controls.shutter.value,0)
    assert.equal(controls.lens.value,0)
    assert.ok(controls.detail.value<.5 && controls.density.value>0)
    assert.ok(controls.bloom.value>0 && controls.bloom.value<.4)
    assert.equal(draw('cinema',.04), 'lens')
    assert.equal(draw('cinema',.055), 'lens')
    assert.equal(samples,2)
    handheld=false
    assert.equal(draw('high',.057), 'lens')
    assert.equal(draw('high',.058), 'lens')
    assert.equal(samples,4)
    assert.equal(controls.detail.value,1)
    assert.ok(controls.lens.value>0 && controls.shutter.value>0)
    assert.equal(draw('eco',.06), 'direct')
    assert.equal(scene.fog.density,.00041)
    lens.release()
  } finally {
    if(previous===undefined) delete globalThis.matchMedia
    else globalThis.matchMedia = previous
  }
})
