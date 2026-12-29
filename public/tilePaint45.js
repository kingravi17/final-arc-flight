// A streamed tile is painted in runway metres, including the registration
// offset. An ImageBitmap arrives upright, with UV (0,0) at the NW corner.
import {layPhoto46} from './mapLayer46.js'
import {groundShadow47} from './shadow47.js'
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

// Small bands of paving follow the real facade rather than an axis-aligned
// lot. Only the outward edge receives a band, leaving mapped courts open.
function paving47(g,buildings,light,seed,photo){
  const colors=[[129,131,126],[183,171,148],[98,99,93],[116,123,90]]
  g.globalAlpha=photo?.37:.55
  for(let group=0;group<4;group++){
    let count=0
    g.fillStyle=tint(colors[group],light)
    g.beginPath()
    for(const [area,,p,,,,meta] of buildings){
      if(area<55||meta?.base>1.5)continue
      const value=hash(Math.round(p[0]),Math.round(p[1]),seed)
      if((value*4|0)!==group)continue
      let k=0,j=0,span=0,sign=0
      for(let i=0,u=p.length-2;i<p.length;u=i,i+=2){
        const x=p[i]-p[u],z=p[i+1]-p[u+1],r=x*x+z*z
        sign+=p[u]*p[i+1]-p[i]*p[u+1]
        if(r>span){k=u;j=i;span=r}
      }
      if(span<36)continue
      const scale=(sign>0?1:-1)*(3.8+3.6*(value*4-group))/Math.sqrt(span)
      const dx=(p[j+1]-p[k+1])*scale,dz=(p[k]-p[j])*scale
      g.moveTo(p[k],p[k+1]);g.lineTo(p[j],p[j+1])
      g.lineTo(p[j]+dx,p[j+1]+dz);g.lineTo(p[k]+dx,p[k+1]+dz)
      g.closePath()
      if(++count%64===0){g.fill();g.beginPath()}
    }
    g.fill()
  }
  g.globalAlpha=1
}

function fields(g,n,b,land,dry,light,seed,outer,photo){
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
      // Small paired highlights and shadows break up wide forest polygons.
      for(let j=0;j<2;j++){
        g.fillStyle=tint(rgb,light,j?1.32:.54)
        g.globalAlpha=photo?.25:.53
        g.beginPath()
        for(let i=0;i<2300;i++){
          const x=n*hash(i,17,seed),y=n*hash(i,9,seed)
          const w=1+hash(i,13,seed)*4
          g.rect(x-j,y-j,w,w)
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
function roads(g,rows,mpp,night,dusk,light,ortho){
  const groups=new Map()
  for(const [w,p] of rows){
    if(!Number.isFinite(w)||w<1||p.length<4)continue
    const key=Math.round(clamp(w,3,20))
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(p)
  }
  g.lineJoin='bevel';g.lineCap='butt'
  for(const w of [...groups.keys()].sort((a,b)=>a-b)){
    g.beginPath()
    for(const p of groups.get(w))path(g,p,0,0,false)
    // Mapped narrow tracks retain earthy margins, with kerb and shoulder
    // strips on wider roads. The centreline positions are unchanged.
    if(!ortho&&w>=4&&mpp<3.7){
      g.lineWidth=w+Math.max(w>=8?5.9:4.5,mpp*1.55)
      g.strokeStyle=tint(w>=6?[172,165,150]:[158,143,111],light)
      g.globalAlpha=w>=8?.78:.61;g.stroke()
    }
    g.lineWidth=w+Math.max(1.1,mpp*.72)
    g.strokeStyle=tint(w>=9?[74,75,70]:[87,86,78],light)
    g.globalAlpha=.84;g.stroke()
    g.lineWidth=w;g.globalAlpha=ortho?.62:.94
    g.strokeStyle=tint(w===3?[148,131,105]:w<=5?[128,123,115]:w<=9?[104,103,101]:[82,83,85],light)
    g.stroke()
    if(w>=8){
      g.strokeStyle=night?'#ffc783':dusk?'#ffd79c':'#e2dfd0'
      g.globalAlpha=night ? .78 : dusk ? .62 : .52
      g.lineWidth=Math.max(w>=12 ? .8 : .38,mpp*.38)
      if(w<12||night)g.setLineDash(night?[4,17]:[5,8])
      g.stroke()
      g.setLineDash([]);g.globalAlpha=1
    }
  }
  g.globalAlpha=1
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
  if(outer&&!ortho&&!night&&n>=768)paving47(g,buildings,light,seed,options.photo)
  fields(g,n,b,land,dry,light,seed,outer&&!ortho,options.photo||ortho)
  const trees=data.crowns46
  if(trees?.length){
    // Keep vegetation footprints as the detailed crowns leave view.
    // Their projected shadows are shared with the street light samples.
    for(let k=1;k<3;k++){
      g.fillStyle=tint(k===1?[43,65,33]:[97,116,61],light)
      g.globalAlpha=k===1?.73:.44
      g.beginPath()
      for(let i=0;i<trees.length;i+=9){
        const r=trees[i+5]*(k===2?.32:.57)
        const dx=k===2?-r*.35:0,dz=k===2?r*.37:0
        if(!Number.isFinite(dx+dz))continue
        const x=trees[i]+dx,z=trees[i+1]+dz
        g.moveTo(x+r,z);g.arc(x,z,r,0,Math.PI*2)
        if(!(i%576)){g.fill();g.beginPath()}
      }
      g.fill()
    }
    g.globalAlpha=1
  }
  roads(g,lanes,b.mpp,night,dusk,light,ortho)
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
