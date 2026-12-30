// Shared by the runway and building shaders. Only load during 3D play.
// Keep one copy per atlas across all scenes. Placeholder is a neutral texel.
import * as T from './three.js'
const materials=new Map()
export function textureTier42(width,touch,memory,saveData,quality){
  const high=quality==='high'||quality==='cinema'||quality==='uhd'||quality==='balanced'
  return saveData || quality==='eco' || (memory && memory<=4) ||
    (!high && (touch || width<900)) ? 1024 : 4096
}
function fetchTexture(item,name,tier){
  const image=new Image()
  image.decoding='async'
  const lite=tier<4096
  image.onload=()=>{
    if(image.naturalWidth!==tier || image.naturalHeight!==tier)return
    if(item.image.width>=tier)return
    item.dispose()
    item.image=image
    item.needsUpdate=true
  }
  image.onerror=()=>{if(!lite)fetchTexture(item,name,1024)}
  image.src='./'+name+'42'+(lite?'-lite':'')+'.webp'
}
let preference='auto'
export function materialQuality42(preset){
  if(preset===preference)return
  preference=preset
  for(const name of materials.keys())materialMap42(name)
}
export function materialMap42(name){
  if(typeof document==='undefined'||typeof Image==='undefined')return null
  if(!['facade','paving','riverNormals','splash','erosion','canopy'].includes(name))throw Error('Unknown surface')
  let texture=materials.get(name)
  const tier=textureTier42(globalThis.innerWidth||800,globalThis.matchMedia?.('(pointer:coarse)')?.matches,
    globalThis.navigator?.deviceMemory,globalThis.navigator?.connection?.saveData,preference)
  if(!texture){
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=2
    const g=canvas.getContext('2d')
    if(name!=='canopy'){
      g.fillStyle='#808080'
      g.fillRect(0,0,2,2)
    }
    texture=new T.CanvasTexture(canvas)
    texture.name=name+'42'
    if(name==='riverNormals'||name==='erosion')texture.wrapS=texture.wrapT=T.RepeatWrapping
    else if(name!=='splash')texture.colorSpace=T.SRGBColorSpace
    texture.anisotropy=4
    texture.needsUpdate=true
    materials.set(name,texture)
  }
  if(!(texture.userData.tier>=tier)){
    texture.userData.tier=tier
    fetchTexture(texture,name,tier)
  }
  return texture
}
