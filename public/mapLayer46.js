import {aerial46} from './aerial46.js'
import {groves46} from './groves46.js'

// Only the worker holds decoded orthoimagery. Composite it onto the street
// layer before GPU upload, keeping the existing terrain sampler budget.
let local
async function bitmap46(row){
  if(!row||typeof createImageBitmap!=='function'||typeof OffscreenCanvas!=='function')return
  const ctl=new AbortController()
  const timeout=setTimeout(()=>ctl.abort(),4500)
  try{
    const r=await fetch(new URL('./'+row.asset,import.meta.url),
      {credentials:'omit',redirect:'error',signal:ctl.signal})
    if(!r.ok)return
    return await createImageBitmap(await r.blob())
  }catch{return}
  finally{clearTimeout(timeout)}
}
async function canopy46(id){
  const img=await bitmap46(groves46[id])
  if(!img)return
  try{
    const n=img.width
    const cn=new OffscreenCanvas(n,n),ctx=cn.getContext('2d',{willReadFrequently:true})
    ctx.drawImage(img,0,0)
    const data=ctx.getImageData(0,0,n,n)
    // Heights remain in the red channel, in sixths of a metre.
    return data
  }finally{img.close()}
}
async function photo46(id){
  const row=aerial46[id],img=await bitmap46(row)
  if(!img)return
  try{
    const n=img.width
    const canvas=new OffscreenCanvas(n,n),ctx=canvas.getContext('2d')
    ctx.drawImage(img,0,0)
    ctx.globalCompositeOperation='destination-in'
    for(const vertical of [false,true]){
      const edge=ctx.createLinearGradient(0,0,vertical?0:n,vertical?n:0)
      edge.addColorStop(0,'transparent');edge.addColorStop(.085,'black')
      edge.addColorStop(.915,'black');edge.addColorStop(1,'transparent')
      ctx.fillStyle=edge;ctx.fillRect(0,0,n,n)
    }
    return {canvas,size:row.size}
  }finally{img.close()}
}
export async function loadLayer46(job){
  if(!job.map46||job.lite46)return {}
  if(!local)local=Promise.all([canopy46(job.id).catch(()=>null),photo46(job.id).catch(()=>null)])
    .then(([canopy,ortho])=>({canopy,ortho}))
  return local
}
export function layPhoto46(ctx,n,options,corners){
  if(!options.ortho46||!options.map46)return
  const {canvas,size}=options.ortho46
  const {origin:[x,z],east,north}=options.map46
  const span=15360*canvas.width/size
  const u=i=>canvas.width*.5+((corners[i]-x)*east[0]+(corners[i+1]-z)*east[1])*span
  const v=i=>canvas.height*.5-((corners[i]-x)*north[0]+(corners[i+1]-z)*north[1])*span
  const X=u(0),Y=v(0),a=u(2)-X,b=v(2)-Y,c=u(6)-X,d=v(6)-Y
  const scale=n/(a*d-b*c)
  if(!Number.isFinite(scale))return
  ctx.save()
  ctx.setTransform(d*scale,-b*scale,-c*scale,a*scale,(Y*c-X*d)*scale,(b*X-a*Y)*scale)
  ctx.globalAlpha=options.dusk?.66:.96
  ctx.drawImage(canvas,0,0)
  ctx.restore()
}
