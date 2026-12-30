// This is a preflight view only. Pixel coordinates use the same inverse
// transform as the 1536 px, 10 m/px approach mosaic and the flight terrain.
import {valleyStart54,house50,path50,survey54,guided50} from './leh50.js'
import {strip54} from './lehRunway54.js'
import {loadSite} from './geography.js'

export async function valleyMap54(panel,airport,entry){
  const canvas=panel.querySelector('canvas')
  const context=canvas.getContext('2d')
  const caption=panel.querySelector('small')
  if(!context)return
  const photo=new Image()
  photo.src='./approach46-IXL.webp'
  const [site]=await Promise.all([loadSite(airport),photo.decode().catch(()=>null)])
  if(!panel.isConnected||!panel.open||panel.dataset.entry!==entry)return
  const reg=site?.survey44?.registration, atlas=site?.practice07&&photo.naturalWidth===1536
  caption.textContent=atlas?'Game route on modified Copernicus Sentinel imagery · 2026':'Game route · satellite view unavailable'
  const ctx=context,step=24
  const point=(x,z)=>[(z+7900)/step,146+x/step]
  canvas.width=1440
  canvas.height=630
  ctx.scale(3,3)
  ctx.fillStyle='#122734'
  ctx.fillRect(0,0,480,210)
  if(atlas){
    ctx.save()
    ctx.translate(...point(0,0))
    ctx.transform(reg.sin/step,reg.cos/step,reg.cos/step,-reg.sin/step,0,0)
    ctx.scale(1,-1)
    ctx.drawImage(photo,-7680-reg.x,reg.z-7680,15360,15360)
    ctx.restore()
    ctx.fillStyle='rgba(3,15,25,.32)'
    ctx.fillRect(0,0,480,210)
  }
  const line=(pts,color,width)=>{
    ctx.strokeStyle=color
    ctx.lineWidth=width
    ctx.beginPath()
    for(const p of pts)ctx.lineTo(...p)
    ctx.stroke()
  }
  function label(str,x,y,tint='#fff'){
    ctx.font='bold 17px system-ui,sans-serif'
    ctx.fillStyle='#071925'
    ctx.beginPath()
    ctx.roundRect(x-6,y-20,ctx.measureText(str).width+12,27,5)
    ctx.fill()
    ctx.fillStyle=tint
    ctx.fillText(str,x,y)
  }
  const entry50=valleyStart54({leh50:entry}),curve=entry==='survey'?survey54:guided50
  const arc=[]
  for(let z=entry50.z;z<0;z+=35)arc.push(point(path50(z,curve).x,z))
  const threshold=point(0,0),end=point(0,strip54.length)
  arc.push(threshold)
  ctx.lineJoin='round'
  line(arc,'#152531',8)
  line(arc,'#79f8e5',4)
  line([threshold,end],'#12202b',13)
  line([threshold,end],'#fff',2)
  for(const [x,y] of [arc[0],point(path50(curve.turn,curve).x,curve.turn),threshold]){
    ctx.beginPath()
    ctx.arc(x,y,5,0,2*Math.PI)
    ctx.fillStyle='#071925'
    ctx.fill()
    ctx.strokeStyle='#fff'
    ctx.lineWidth=2
    ctx.stroke()
  }
  if(entry==='survey')label('Entry',112,28)
  else label('Entry',17,39)
  label('Left turn',entry==='survey'?122:106,192,'#ffde8f')
  label('RWY 07',325,123)
  if(entry!=='survey'){
    const [x,y]=point(house50.x,house50.z)
    line([[x,y-4],[x,y-36],[x+14,y-46]],'#ffb083',2)
    ctx.fillStyle='#ff593f'
    ctx.strokeStyle='#fff'
    ctx.lineWidth=2
    ctx.beginPath()
    ctx.moveTo(x,y-10)
    ctx.lineTo(x+9,y)
    ctx.lineTo(x,y+10)
    ctx.lineTo(x-9,y)
    ctx.closePath()
    ctx.fill();ctx.stroke()
    label('Red roof',x+17,y-43,'#ffb99d')
  }
  canvas.hidden=false
}
