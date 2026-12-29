import test from 'node:test'
import assert from 'node:assert/strict'
import {mappedMaterial41} from './public/facades41.js'
import {roofs48,shading48,walls48} from './public/horizonLook48.js'
import {roof47,wall47} from './public/material47.js'

test('Mapped city LOD follows the near layers and reuses the sky with zero extra samplers',()=>{
  for(const time of ['Day','Dusk','Night'])for(const sky of [null,{}]){
    const material=mappedMaterial41({a:{id:'HYD'},time},sky)
    const shader={uniforms:{},vertexShader:'#include <begin_vertex>',
      fragmentShader:'void main(){\n#include <color_fragment>\n}'}
    material.onBeforeCompile(shader)
    const frag=shader.fragmentShader
    assert.equal(shader.uniforms.sky41?.value,sky??undefined)
    assert.equal(shader.uniforms.night41.value,time==='Day'?0:time==='Dusk'?.34:1)
    assert.ok(frag.indexOf(shading48)>=0&&frag.indexOf(shading48)<frag.indexOf('void main()'))
    for(const [near,far] of [[roof47,roofs48],[wall47,walls48]]){
      assert.ok(frag.includes(near)&&frag.indexOf(near)<frag.indexOf(far))
      assert.doesNotMatch(far,/uniform|sampler|dFdx|dFdy|discard|\bfor\s*\(/)
    }
    assert.match(walls48,/#ifdef SKY41[^#]*textureLod\(sky41,dome48,4.5\)[^#]*#endif/)
    assert.ok(frag.indexOf('vec2 pixel48=abs(dx48)+abs(dy48)')<frag.indexOf(roofs48))
    assert.ok(frag.includes('float range48=(1.-near41)*'))
    assert.ok(frag.includes('distant=mix(distant,facade48,range48)'))
    assert.ok(frag.includes('vec3 interior=room42('))
    material.dispose()
  }
})

// Numerical reference for stripe48. At grazing angles one horizontal pixel
// may span the entire facade while floors are still several pixels apart.
function stripe(t,fill,span){
  const clamp=n=>Math.max(0,Math.min(1,n))
  const integral=n=>Math.floor(n)*fill+Math.min(n-Math.floor(n),fill)
  const width=Math.max(.002,clamp(span))
  const x=t+.5*fill
  const value=clamp((integral(x+.5*width)-integral(x-.5*width))/width)
  const u=clamp((width-.52)/(.96-.52))
  return value+(fill-value)*u*u*(3-2*u)
}

test('Narrowing an oblique wall conserves mean coverage without erasing vertical contrast',()=>{
  assert.match(shading48,/floor\(a\)\*fill\+min\(fract\(a\),fill\)/)
  assert.match(shading48,/floor\(b\)\*fill\+min\(fract\(b\),fill\)/)
  assert.match(shading48,/smoothstep\(\.52,\.96,width\)/)
  assert.match(walls48,/size48\.x\);\s+float vertical48=.*size48\.y\)/)
  for(const fill of [.11,.18,.49,.73,.87]){
    for(const span of [0,.065,.23,.47,.65,.94,1,4,191]){
      let mean=0
      for(let i=0;i<2048;i++){
        const x=i/2048-4.28
        const value=stripe(x,fill,span)
        assert.ok(value>=0&&value<=1)
        if(span>=1)assert.ok(Math.abs(value-fill)<1e-8)
        mean+=value/2048
      }
      assert.ok(Math.abs(mean-fill)<.0001)
    }
  }
  const window=y=>stripe(.72,.87,6)*stripe(y,.66,.25)
  assert.ok(window(0)-window(.5)>.85)
})

test('Grouped night lighting retains a bounded average as a tower becomes subpixel',()=>{
  assert.match(walls48,/mix\(chance48,.*resolve48\)/)
  assert.match(walls48,/occupied48\*window48\*dark48\*base48/)
  for(const chance of [.17,.31,.45])for(const spine of [0,.145,.23,1])for(const terrace of [0,.116,.196,1]){
    const light=chance*(1-.82*spine-.67*terrace+.55*spine*terrace)*.87*.66*.59
    assert.ok(light>0&&light<.16)
  }
})
