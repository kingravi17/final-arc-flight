import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {finish49, horizon49, surfaceVars49} from './public/surface49.js'
import {airportLight37} from './public/daylight37.js'
import {district48} from './public/district48.js'
import {patchGrid} from './public/relief.js'
import {loadSite} from './public/geography.js'
import {fringeGrid} from './public/diversion34.js'
import airports from './public/ports.js'

test('both responsive surface packs match the Cycles receipt and are cached on demand',()=>{
  const sw=readFileSync('public/sw.js','utf8')
  const record=readFileSync('render49.json','utf8')
  for(const file of ['land49-1.webp','land49.webp']){
    const data=readFileSync('public/'+file)
    assert.ok(record.includes(createHash('sha256').update(data).digest('hex')))
    assert.ok(data.length<(file.includes('-1')?300000:1050000))
    assert.ok(!sw.includes('/'+file+"'"))
  }
  assert.match(sw,/close47\|land49/)
  assert.match(sw,/\/surface49\.js/)
})
test('finish settings respect Simple and missing textures regardless of preference',()=>{
  assert.equal(finish49({finish49:'coated',erosion42:false}),0)
  assert.ok(finish49({finish49:'subtle'}) < finish49({}))
  const c={time:'Day',finish49:'coated'},state={}
  const uniforms=surfaceVars49(c,state)
  assert.equal(uniforms.finish49.value,0)
  state.map={}
  assert.ok(uniforms.finish49.value>1)
  assert.equal(finish49({finish49:'invalid'}),1)
})
test('ridge occlusion follows the sun, with continuous values across mesh tiers',()=>{
  const c={time:'Dusk',geo:{}}
  const [sx,,sz]=airportLight37(c).direction
  let reads=0
  c.geo.altitude=(x,z)=>{reads++;return (x*sx-z*sz)>0?320:0}
  const s=horizon49(c)
  assert.equal(horizon49(c),s)
  assert.equal(reads,161*161)
  assert.ok(s(-192*sx,-192*sz)>.35)
  assert.equal(s(192*sx,192*sz),0)
  const sample=Object.assign((x,z)=>c.geo.altitude(x,-z),{shade49:s})
  const near=patchGrid(0,0,1920,20,true,sample,true)
  const far=patchGrid(0,0,1920,20,false,sample,true)
  for(let i=0;i<21;i++)for(let j=0;j<21;j++){
    const value=far.attributes.shade49.getX(i+j*21)
    assert.equal(value,near.attributes.shade49.getX(3*i+3*j*61))
    assert.ok(value>=0&&value<.70)
  }
  near.dispose()
  far.dispose()
  assert.equal(horizon49({...c,time:'Night'}),undefined)
})
test('mountain approaches cover the full far plane and keep the strip clear',async()=>{
  for(const a of airports.filter(x=>x.type==='mountains')){
    const geo=await loadSite(a)
    assert.ok(geo)
    for(let z=0;z<a.len;z+=50)assert.ok(Math.abs(geo.altitude(0,z))<.01)
    const grid=fringeGrid({a,geo})
    const f={x:0,z:-4300}
    for(let i=0;i<35 && grid.advance(f)===null;i++);
    let max=-Infinity
    for(let i=2;i<grid.positions.length;i+=3)max=Math.max(max,-grid.positions[i])
    assert.ok(max-f.z>=15000)
    if(a.id==='IXL'){
      const y=geo.altitude(0,6900)
      assert.ok(y>60 && y<=.033*(6900-a.len))
    }
  }
})
test('distant trees leave the draw range only after fading, including frame gaps',()=>{
  const d=district48({time:'Day'},true)
  assert.equal(d.fade49(1,0),true)
  assert.equal(d.fade49(.5,4000),true)
  for(let i=1;i<12;i++)d.fade49(.5,4000+i*65)
  assert.equal(d.fade49(.5,4800),false)
  assert.equal(d.fade49(1,4816),true)
  d.dispose()
})
