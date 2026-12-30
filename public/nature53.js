import * as T from './three.js'
import {sheet45, incoming45, sheetName50, sourceTier45} from './surface15.js'

// Shared by the ground, tree stands and buildings. Only the flight loader
// initiates a download. A missed image leaves the underlying surface intact.
let slot, texture, readyAt, pending
export function prepareNature53(c){
  const id=c&&c.erosion42!==false&&sourceTier45()?sheetName50(c,'nature53'):null
  if(slot!==id){
    texture?.dispose()
    pending=texture=null
    slot=id
  }
  if(!id||texture)return
  const install=(img,late)=>{
    if(!img||slot!==id||texture)return
    texture=new T.CanvasTexture(img)
    texture.name='Cycles · crown, conifer, pasture, masonry'
    texture.colorSpace=T.SRGBColorSpace
    readyAt=late?performance.now():-Infinity
  }
  const image=sheet45(id)
  if(image)install(image,false)
  else {
    const waiting=incoming45(id)
    if(waiting&&pending!==waiting){
      pending=waiting
      waiting.then(img=>install(img,true))
    }
  }
}
// Upload during the preflight draw, even if all crowns and walls are
// behind the pilot at the initial heading. Three deduplicates by texture.
export function warmNature53(renderer,c){
  if(c?.carrier||c?.erosion42===false||!renderer?.initTexture)return false
  prepareNature53(c)
  if(!texture)return false
  try{
    if(renderer.getContext?.()?.isContextLost?.())return false
    renderer.initTexture(texture)
    return true
  }catch{
    texture.needsUpdate=true
    return false
  }
}
export const surface53=`
uniform sampler2D nature53;
uniform float amount53;
vec3 patch53(vec2 uv,vec2 quadrant,float footprint){
  float side=max(1.,.5*float(textureSize(nature53,0).x));
  float lod=clamp(log2(max(1.,side*footprint)),0.,max(0.,log2(side)-3.));
  float edge=.62*exp2(ceil(lod))/side;
  vec2 pos=clamp(fract(uv),vec2(edge),vec2(1.-edge));
  return textureLod(nature53,.5*(quadrant+pos),lod).rgb;
}
`
export function bindNature53(s,c){
  if(c?.a)prepareNature53(c)
  s.uniforms??={}
  if(s.uniforms.nature53)return
  s.uniforms.nature53={get value(){return texture||null}}
  s.uniforms.amount53={get value(){
    if(!texture||c?.erosion42===false)return 0
    if(readyAt===-Infinity)return 1
    const a=Math.min(1,Math.max(0,(performance.now()-readyAt)/550))
    if(a===1)readyAt=-Infinity
    return a*a*(3-2*a)
  }}
  s.fragmentShader=surface53+s.fragmentShader
}
