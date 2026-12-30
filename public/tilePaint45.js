import {bounds44,contains44} from './twin44.js'
// A streamed tile is painted in runway metres, including the registration
// offset. An ImageBitmap arrives upright, with UV (0,0) at the NW corner.
import {layPhoto46} from './mapLayer46.js'
import {groundShadow47} from './shadow47.js'
import {drawLinks48} from './linkRoads48.js'
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const mix=(a,b,v)=>a+(b-a)*v
function hash(x,z,seed){
  let n=Math.imul(x,374761393)^Math.imul(z,668265263)^seed
  n=Math.imul(n^(n>>>13),1274126177)
  return ((n^(n>>>16))>>>0)/4294967296
}
function path(g,p,dx=0,dz=0,loop=true){
  if(!p||p.length<(loop?6:4))return
  g.moveTo(p[0]+dx,p[1]+dz)
  for(let i=2;i<p.length;i+=2)g.lineTo(p[i]+dx,p[i+1]+dz)
  if(loop)g.closePath()
}
function basis45(c,n){
  const [x,z,u,v,,,s,t]=c
  const a=u-x,b=v-z,h=s-x,k=t-z,det=a*k-h*b
  if(!Number.isFinite(det)||Math.abs(det)<1)return null
  const scale=n/det
  return {x,z,a,b,h,k,mpp:Math.sqrt(Math.abs(det))/n,
    matrix:[k*scale,-b*scale,-h*scale,a*scale,(h*z-k*x)*scale,(b*x-a*z)*scale]}
}
const palette={
  farmland:[[122,133,80],[178,148,98]],grass:[[100,129,75],[163,141,93]],
  forest:[[53,86,57],[95,101,62]],scrub:[[82,107,66],[145,125,85]],
  park:[[86,126,76],[121,133,77]],wetland:[[70,99,82],[97,110,81]],
  sand:[[194,182,145],[216,186,145]],quarry:[[135,129,113],[161,140,113]],
  residential:[[138,139,126],[166,150,130]],industrial:[[144,144,139],[166,158,143]],
  commercial:[[145,148,143],[160,152,137]],water:[[48,105,117],[61,110,113]]
}
function material(name){
  switch(name){
    case 'forest':case 'wood':case 'orchard':return 'forest'
    case 'farm':case 'farmland':return 'farmland'
    case 'school':case 'hospital':case 'retail':return 'commercial'
    case 'meadow':return 'grass'
    case 'construction':case 'bare_rock':return 'quarry'
    case 'basin':case 'reservoir':return 'water'
    default:return Object.hasOwn(palette,name)?name:null
  }
}
function pigment(name,dry){
  const [a,b]=palette[name]
  return a.map((v,i)=>Math.round(mix(v,b[i],dry)))
}
function tint(rgb,light,scale=1){
  return 'rgb('+rgb.map((v,i)=>clamp(Math.round(v*light[i]*scale),0,255)).join(',')+')'
}

// Use the spatial density of real structures to blend mineral yard tones
// into the base vegetation. No extra buildings, lanes or waterways are added.
function baseLayer(g,n,b,buildings,dry,light,seed){
  const size=n>=1024?192:128
  const micro=new OffscreenCanvas(size,size),ctx=micro.getContext('2d',{willReadFrequently:true})
  const image=ctx.createImageData(size,size),data=image.data
  const green=pigment('grass',dry),earth=pigment('farmland',dry),yard=pigment('residential',dry)
  const density=new Float32Array(32*32)
  const [a,bz,c,d,e,f]=b.matrix
  for(const [area,,p] of buildings){
    const u=Math.floor((p[0]*a+p[1]*c+e)*32/n),v=Math.floor((p[0]*bz+p[1]*d+f)*32/n)
    if(u>=0&&u<32&&v>=0&&v<32)density[u+32*v]+=Math.min(1,.17+area*.0007)
  }
  for(let j=0;j<density.length;j++)density[j]=Math.min(1,density[j])
  for(let row=0,i=0;row<size;row++){
    const v=(row+.5)/size
    for(let col=0;col<size;col++,i+=4){
      const u=(col+.5)/size
      const x=b.x+u*b.a+v*b.h,z=b.z+u*b.b+v*b.k
      const ix=Math.floor((x*.963-z*.268)/114)
      const iz=Math.floor((x*.268+z*.963)/79)
      const parcel=hash(ix,iz,seed)
      const block=hash(Math.floor(x/39),Math.floor(z/39),seed+2)
      const grain=hash(col,row,seed+3)
      const town=density[Math.floor(u*32)+Math.floor(v*32)*32]
      const intensity=.80+.16*parcel+.16*block+.14*grain
      for(let k=0;k<3;k++)data[i+k]=mix(mix(green[k],earth[k],parcel),yard[k],town*.88)*light[k]*intensity
      data[i+3]=255
    }
  }
  ctx.putImageData(image,0,0)
  g.drawImage(micro,0,0,n,n)
}
// World-anchored albedo grain. The stamp repeats after 435 m and stays
// fixed under the aircraft even when the worker upgrades a near tile.
let groundGrain
function substrate47(g,n,b,dry,light,seed,photo){
  const side=256
  if(!groundGrain||groundGrain.seed!==seed||groundGrain.dry!==dry||groundGrain.tone!==light[0]){
    const pixels=new Uint8ClampedArray(side*side*4)
    const pale=[193+18*dry,181+5*dry,152-13*dry],dark=[56+18*dry,69,50]
    for(let y=0,i=0;y<side;y++)for(let x=0;x<side;x++,i+=4){
      const v=hash(x,y,seed+12)
      const m=hash(Math.floor((x+y*.31)/5),Math.floor((y-x*.31)/3),seed+37)
      const s=hash(Math.floor((x-y*.48)/13),Math.floor((y+x*.48)/8),seed+65)
      const grain=.56*v+.28*m+.16*s,color=grain>.57?pale:dark
      for(let k=0;k<3;k++)pixels[i+k]=light[k]*color[k]
      pixels[i+3]=12+Math.abs(grain-.5)*96
    }
    groundGrain={pixels,packed:new Uint32Array(pixels.buffer),seed,dry,tone:light[0]}
  }
  // At this point a photo tile is entirely transparent. One packed write
  // per texel avoids an extra full-size raster and a repeated path fill.
  const img=photo?g.createImageData(n,n):g.getImageData(0,0,n,n)
  const {pixels,packed}=groundGrain,rgba=img.data,words=new Uint32Array(rgba.buffer)
  const scale=4096/1.7,stepX=Math.round(b.a*scale/n),stepZ=Math.round(b.b*scale/n)
  for(let j=0,i=0;j<n;j++){
    let x=Math.round((b.x+(j+.5)*b.h/n)*scale+stepX*.5)
    let z=Math.round((b.z+(j+.5)*b.k/n)*scale+stepZ*.5)
    for(let k=0;k<n;k++,i++,x+=stepX,z+=stepZ){
      const q=(x>>12&255)+(z>>12&255)*256
      if(photo){words[i]=packed[q];continue}
      const p=i*4,r=q*4,a=pixels[r+3]/180
      rgba[p]+=(pixels[r]-rgba[p])*a
      rgba[p+1]+=(pixels[r+1]-rgba[p+1])*a
      rgba[p+2]+=(pixels[r+2]-rgba[p+2])*a
    }
  }
  g.putImageData(img,0,0)
}

// Compose access courts and planting beds before the worker draws the road
// ribbons. Every pad follows an exterior wall, with no overhead road, bridge
// or building created from an inferred use. Keep native aerials intact.
export function yards51(g,buildings,roads,land,light,seed,photo,phone=false){
  const bin=46,key=(x,z)=>Math.floor(x/bin)+Math.floor(z/bin)*65536
  const network=new Map(),shore=[]
  for(const [kind,p] of land)if(kind==='water'||kind==='reservoir'||kind==='wetland')shore.push([p,...bounds44(p)])
  // Index only local carriageways. A road is looked up near each frontage
  // once, irrespective of the number of colour passes on the worker canvas.
  for(const [width,p] of roads){
    if(width<2)continue
    for(let j=2;j<p.length;j+=2){
      const x=p[j-2],z=p[j-1],u=p[j],v=p[j+1]
      const dx=u-x,dz=v-z,len=dx*dx+dz*dz
      if(len<1)continue
      const seg=[x,z,dx,dz,len,width*.5]
      const steps=Math.ceil(Math.sqrt(len)/(bin*.62))
      if(steps>150)continue
      let prev
      for(let i=0;i<=steps;i++){
        const k=key(x+dx*i/steps,z+dz*i/steps)
        if(k===prev)continue
        prev=k
        const row=network.get(k)
        if(row){if(row.length<30)row.push(seg)}
        else network.set(k,[seg])
      }
    }
  }
  const palette=[[137,140,136],[186,173,151],[98,105,115],[135,106,81],
    [81,108,63],[45,63,39],[203,199,182],[70,70,65],[220,211,183]]
  const layers=palette.map(()=>[])
  const limit=phone?820:1460
  let yards=0,serviced=0,planted=0
  for(const [area,h,p,,,,meta] of buildings){
    if(yards>=limit)break
    if(area<52||meta?.base>1.5||p.length<6||p.length>180)continue
    let winding=0,span=0,k=0,t=0
    for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
      const dx=p[i]-p[j],dz=p[i+1]-p[j+1],len=dx*dx+dz*dz
      winding+=p[j]*p[i+1]-p[i]*p[j+1]
      if(len>span){k=j;t=i;span=len}
    }
    if(!winding||span<39||span>92000)continue
    const w=Math.sqrt(span),cs=(p[t]-p[k])/w,sn=(p[t+1]-p[k+1])/w
    const x=p[k],z=p[k+1],u=(x+p[t])*.5,v=(z+p[t+1])*.5
    const nx=sn*Math.sign(winding),nz=-cs*Math.sign(winding)
    const value=hash(Math.round(u),Math.round(v),seed)
    // Keep every driveway on the near side of the kerb. With no nearby
    // road, use a modest enclosed court independent of the public network.
    let kerb=Infinity
    // The query centre is 9 m out. The four adjoining nearest bins cover
    // ±23 m, enough for the full kerb search without scanning a 3×3 area.
    const root=key(u+nx*9-bin*.5,v+nz*9-bin*.5)
    for(let j=0;j<2;j++)for(let i=0;i<2;i++){
      const near=network.get(root+i+j*65536)
      if(!near)continue
      for(let s=0;s<near.length;s++){
        const road=near[s]
        const a=u-road[0],b=v-road[1],f=clamp((a*road[2]+b*road[3])/road[4],0,1)
        const dx=f*road[2]-a,dz=f*road[3]-b
        const along=Math.abs(dx*cs+dz*sn),across=dx*nx+dz*nz
        if(across<=0||across>25||along>Math.min(8,across*.89))continue
        kerb=Math.min(kerb,across-road[5]-.7)
      }
    }
    const yard=kerb<19,industrial=area>480||['warehouse','industrial','retail'].includes(meta?.use)
    const depth=Math.min(kerb,yard?(industrial?14:10):3.8+value*3.1)
    if(depth<2.1)continue
    const X=u+depth*nx,Z=v+depth*nz
    if(contains44(p,X,Z))continue
    let flooded=false
    for(const [q,l,b,r,s] of shore){
      if(X<l-w||X>r+w||Z<b-w||Z>s+w)continue
      if(contains44(q,X,Z)||contains44(q,X+cs*w*.48,Z+sn*w*.48)||contains44(q,X-cs*w*.48,Z-sn*w*.48)){
        flooded=true;break
      }
    }
    if(flooded)continue
    function patch(layer,i,j,l,r){
      if(j<=i||r<=l)return
      layers[layer].push(x+i*cs+l*nx,z+i*sn+l*nz,x+j*cs+l*nx,z+j*sn+l*nz,
        x+j*cs+r*nx,z+j*sn+r*nz,x+i*cs+r*nx,z+i*sn+r*nz)
    }
    const leaf=!industrial&&h<40&&value<.62
    patch(industrial?2:value>.8?3:value>.45?0:1,.08,w-.08,0,depth)
    patch(7,0,w,0,Math.min(1.23,.27*depth))
    if(leaf){
      const size=Math.min(w*.38,7),d=depth-.32
      patch(4,.52,size,1.1,d)
      patch(5,.49,size,.52,1.32)
      if(value>.24)patch(4,w-size,w-.49,.91,d)
      if(w>12)patch(6,w*.47,w*.61,.14,depth)
      planted++
    }else if(industrial&&yard&&depth>5&&w>16){
      // Recessed service courts use lane markings aligned to the facade.
      const n=Math.min(7,Math.floor(w/4.6))
      for(let i=1;i<n;i++){
        const o=i*w/n
        patch(8,o-.33,o+.33,1.4,depth*.87)
      }
    }else if(value>.55){
      const b=.24+.53*hash(Math.trunc(x),Math.trunc(z),seed+177)
      patch(7,w*b-.43,w*b+.43,.52,depth)
    }
    if(yard){
      patch(6,.1,w-.1,depth-.64,depth)
      serviced++
    }
    yards++
  }
  // No per-house save/restore, texture transfer or extra render pass.
  for(let k=0;k<layers.length;k++){
    const p=layers[k]
    if(!p.length)continue
    g.fillStyle=tint(palette[k],light)
    g.globalAlpha=k===7?.48:k>5?.72:photo?.53:.72
    g.beginPath()
    for(let i=0;i<p.length;i+=8){
      g.moveTo(p[i],p[i+1]);g.lineTo(p[i+2],p[i+3])
      g.lineTo(p[i+4],p[i+5]);g.lineTo(p[i+6],p[i+7]);g.closePath()
      if((i&511)===504){g.fill();g.beginPath()}
    }
    g.fill()
  }
  g.globalAlpha=1
  return {yards,serviced,planted}
}

function fields(g,n,b,land,dry,light,seed,outer,photo,options){
  const groups=new Map()
  for(const row of land){
    const name=material(row[0])
    if(!name||!outer&&name!=='water')continue
    if(!groups.has(name))groups.set(name,[])
    groups.get(name).push(row)
  }
  for(const name of ['residential','commercial','industrial','quarry','sand','farmland','grass','scrub','park','wetland','forest','water']){
    const list=groups.get(name)
    if(!list)continue
    const rgb=pigment(name,dry),water=name==='water'
    // Satellite imagery already contains the water. A heavy blue fill and
    // outlines on tile-clipped polygons create straight lines across rivers.
    const built=name==='residential'||name==='commercial'||name==='industrial'
    g.globalAlpha=water?(photo?.12:1):photo?(built?.12:.39):built?.6:.72
    g.beginPath()
    for(const [,ring,,holes] of list){
      path(g,ring)
      for(const inner of holes||[])path(g,inner)
    }
    g.fillStyle=tint(rgb,light)
    g.fill()
    g.globalAlpha=1
    if(water&&!photo){
      g.strokeStyle=tint([115,153,143],light)
      g.lineWidth=b.mpp*1.2;g.globalAlpha=.5
      g.stroke();g.globalAlpha=1
    }
    if(!water&&name!=='forest'&&name!=='farmland')continue
    g.save()
    g.clip()
    g.resetTransform()
    if(name==='forest'){
      // Outside the measured canopy crop, keep small groups of foliage
      // inside actual woodland polygons. Vary the groups by tile, with the
      // same solar azimuth as nearby trees and building shadows.
      const localSeed=seed^Math.imul(Math.round(b.x),3817)^Math.imul(Math.round(b.z),5393)
      const sx=options.shadowX||0,sz=options.shadowZ||0
      const dx=b.matrix[0]*sx+b.matrix[2]*sz,dy=b.matrix[1]*sx+b.matrix[3]*sz
      const k=.64/(Math.hypot(dx,dy)||1)
      const count=n<640?1250:2100
      for(let j=0;j<(options.night?1:2);j++){
        g.fillStyle=tint(rgb,light,j?1.37:.53)
        g.globalAlpha=photo?.27:.49
        g.beginPath()
        for(let i=0;i<count;i++){
          const r=clamp((3.1+hash(i,13,localSeed)*6)/b.mpp,.74,5.6)
          const x=n*hash(i,17,localSeed)-j*dx*k*r,y=n*hash(i,9,localSeed)-j*dy*k*r
          const w=r*(j?.71:1.1),h=r*(.64+hash(i,6,localSeed)*.39)
          g.moveTo(x-w,y)
          g.lineTo(x-w*.23,y-h);g.lineTo(x+w*.86,y-h*.48)
          g.lineTo(x+w*.75,y+h*.7);g.lineTo(x-w*.43,y+h)
          g.closePath()
          if((i&127)===127){g.fill();g.beginPath()}
        }
        g.fill()
      }
    }else{
      g.lineWidth=1
      g.strokeStyle=tint(rgb,light,water?1.25:.76)
      g.globalAlpha=water ? (photo?.13:.29) : photo?.19:.38
      g.beginPath()
      if(water){
        for(let i=0;i<1600;i++){
          const x=n*hash(i,3,seed),y=n*hash(i,23,seed)
          g.moveTo(x,y);g.lineTo(x+1+hash(i,53,seed)*8,y-.4)
        }
      }else{
        for(let i=-n;i<2*n;i+=3){
          g.moveTo(0,i);g.lineTo(n,i+n*.39)
        }
      }
      g.stroke()
    }
    g.restore()
  }
}

export function paint45(data,corners,options={}){
  if(typeof OffscreenCanvas==='undefined'||!OffscreenCanvas.prototype.transferToImageBitmap)return null
  const {night=false,dusk=false,phone=false,outer=false}=options
  const n=clamp(Math.round(Number(options.size)||(phone?512:1024)),128,2048)
  const b=basis45(corners,n)
  if(!b)return null
  const canvas=new OffscreenCanvas(n,n),g=canvas.getContext('2d',{alpha:true,willReadFrequently:true})
  if(!g)return null
  const {buildings=[],roads:lanes=[],land=[]}=data
  const seed=options.seed|0,dry=clamp(+options.dry||0,0,1)
  const light=night?[.24,.30,.40]:dusk?[.93,.78,.68]:[1,1,1]
  if(outer&&!options.photo)baseLayer(g,n,b,buildings,dry,light,seed)
  const ortho=!night&&!!options.ortho46&&!!options.map46
  // 10 m satellite mosaics need close detail. Preserve native 2 m aerial
  // photographs and never paint over the higher-resolution airfield layer.
  if(outer&&!night&&n>=640)substrate47(g,n,b,dry,light,seed,options.photo)
  if(!night)layPhoto46(g,n,options,corners)
  g.setTransform(...b.matrix)
  if(!ortho&&n>=768&&buildings.length)yards51(g,buildings,lanes,land,light,seed,options.photo,phone)
  fields(g,n,b,land,dry,light,seed,outer&&!ortho,options.photo||ortho,options)
  const trees=data.crowns46
  if(lanes.length||trees?.length){
    const street=g.getImageData(0,0,n,n)
    drawLinks48(street,b,lanes,trees,options,ortho)
    g.putImageData(street,0,0)
  }
  groundShadow47(g,buildings,trees,options,corners)
  if(data.exclusion45?.length||data.strip45?.length){
    g.globalCompositeOperation='destination-out'
    g.fillStyle='#000'
    for(const ring of [data.exclusion45,data.strip45])if(ring?.length>=6){
      g.beginPath()
      path(g,ring)
      g.fill()
    }
  }
  return canvas.transferToImageBitmap()
}
