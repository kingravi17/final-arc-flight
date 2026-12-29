import {pack39,asset39,fetchSurvey39} from './packs39.js'
// Additional local layers. Keep the flight engine and Node scoring code
// independent of WebGL and image decoders.
export const detailed38=['HYD','SFO','ZRH']
const dataURL=(id,prefix,ext)=>new URL('./'+prefix+'38-'+id+'.'+ext,import.meta.url).href
function texture38(id,prefix,src){
 if(typeof Image==='undefined')return null
 return new Promise(resolve=>{
   const image=new Image()
   let done=false
   function finish(value){if(!done){done=true;clearTimeout(timer);resolve(value)}}
   const timer=setTimeout(()=>finish(null),9000)
   image.onload=()=>finish(image)
   image.onerror=()=>finish(null)
   image.src=src||dataURL(id,prefix,'webp')
 })
}
export async function addSurvey38(m){
 const id=m.id
 const pack=typeof Image==='undefined'?null:pack39(id)
 const embedded=detailed38.includes(id)
 if(!pack&&!embedded){
   if(typeof Image!=='undefined'&&!globalThis.navigator?.connection?.saveData&&/^[A-Z]{3}$/.test(id)){
     m.photo38=await texture38(id,'approach',new URL('./approach46-'+id+'.webp',import.meta.url).href)
   }
   return m
 }

 const bundled=()=>import('./detail38-'+id+'.js').then(v=>v.default).catch(()=>null)
 let [extra,photo,inset]=await Promise.all([
  pack?fetchSurvey39(pack):bundled(),
  texture38(id,'aerial',pack&&asset39(pack,'ground.webp')),['SFO','ZRH'].includes(id)?texture38(id,'detail'):null])
 if(pack){
   if(extra&&photo)m.pack39=pack
   else if(embedded)[extra,photo]=await Promise.all([bundled(),texture38(id,'aerial')])
   else return m
 }
 m.photo38=photo
 m.inset38=inset
 if(extra?.id===id){
   m.detail38=extra
   m.osm={...m.osm}
   // Use complete mapped pavement if present. The physics runway is kept
   // unchanged, including its existing (approximate) threshold.
   for(const k of ['apron','taxi'])if(extra[k]?.length>m.osm[k].length)m.osm[k]=extra[k]
 }
 return m
}
export function composite38(g,n,m){
 if(!m.photo38)return
 g.save()
 g.globalCompositeOperation='source-atop'
 const r=m.survey44?.registration
 if(r){
   g.translate(n/2,n/2)
   g.rotate(-r.theta)
   g.translate(-n/2-r.x*n/15360,-n/2+r.z*n/15360)
 }
 g.globalAlpha=.93
 g.drawImage(m.photo38,0,0,n,n)
 if(m.inset38){
   const w=n*4096/15360
   g.globalAlpha=.96
   g.drawImage(m.inset38,(n-w)*.5,n*(.5-1200/15360)-w*.5,w,w)
 }
 g.restore()
}
export {actualHeight38} from './collision41.js'
