import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from './public/three.js'
import {makeLens,plumeBounds52} from './public/lens16.js'
import {meter,pixelBudget} from './public/performance15.js'

test('Exhaust rejection includes the complete projected jet even on a bank and in portrait',()=>{
  const out=new T.Vector4(),zero=new T.Vector4(0,0,0,0)
  plumeBounds52(out,zero,zero,zero,zero,1)
  assert.ok(out.x>out.z&&out.y>out.w)
  for(const ratio of [9/16,16/9,844/390]){
    for(const flip of [false,true]){
      const a=new T.Vector4(.4,.47,flip?38:12,.93)
      const b=new T.Vector4(.17,.21,flip?12:38,2.1)
      const c=new T.Vector4(.7,.4,26,.56)
      const d=new T.Vector4(.62,.82,32,1.53)
      plumeBounds52(out,a,b,c,d,ratio)
      for(const [p,q] of [[a,b],[c,d]]){
        for(let i=0;i<=100;i++){
          const t=i/100
          const r=q.w*(.82+1.47*t)/Math.max(1,p.z+t*(q.z-p.z))
          const x=p.x+t*(q.x-p.x),y=p.y+t*(q.y-p.y)
          assert.ok(out.x<=x-r*ratio&&out.y<=y-r&&out.z>=x+r*ratio&&out.w>=y+r)
        }
      }
    }
  }
})
test('Native 4K preserves depth, HDR, effects and scene resolution under load',()=>{
  const driver=meter('uhd')
  for(let i=1;i<400;i++)driver.sample(i*1000/16)
  const budget=pixelBudget(3840,2160,1,driver.quality,false,driver.mode,false)
  assert.equal(budget.world,1)
  assert.equal(budget.display,1)
  let current
  const seen=[]
  const lens=makeLens({
    capabilities:{maxSamples:4},
    extensions:{has:()=>true},
    setRenderTarget(t){current=t},
    compileAsync(scene){
      const mat=scene.children?.[0]?.material
      seen.push({mat,current})
    }
  })
  lens.precompile({scene:{},camera:{}},'uhd')
  assert.equal(current,null)
  assert.equal(seen.length,4)
  assert.match(seen[0].mat.fragmentShader,/FA_CONVOLVED52/)
  assert.match(seen[0].mat.fragmentShader,/for\(int i=0;i<6;i\+\+\)/)
  assert.equal(seen[1].current.texture.type,T.HalfFloatType)
  assert.ok(seen[2].current.texture)
  assert.equal(seen[3].current.texture.type,T.HalfFloatType)
  assert.ok(seen[3].current.depthTexture)
  let disposed=0
  for(const {current:t} of seen)if(t)t.addEventListener('dispose',()=>disposed++)
  lens.release()
  assert.equal(disposed,3)
})
test('Optional GPU features fall back without losing the main colour and depth pass',()=>{
  const passes=[]
  let current=null
  const lens=makeLens({extensions:{has:()=>false},capabilities:{maxSamples:1},
    setRenderTarget(t){current=t},compileAsync(){passes.push(current)}})
  lens.precompile({scene:{},camera:{}},'uhd')
  assert.equal(passes.length,3)
  assert.equal(passes[2].texture.type,T.UnsignedByteType)
  assert.ok(passes[2].depthTexture)
  lens.release()
})
test('A single on-demand facade tier is cacheable and omitted from the install manifest',()=>{
  const sw=readFileSync('public/sw.js','utf8')
  assert.match(sw,/facade52\(-1\|-4\)\?/)
  assert.doesNotMatch(sw,/'\/facade52(-1|-4)?\.webp'/)
})
