// A streamed tile is painted in runway metres, including the registration
// offset. An ImageBitmap arrives upright, with UV (0,0) at the NW corner.
import {layPhoto46} from './mapLayer46.js'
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
    g.globalAlpha=water?(photo?.12:1):.78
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
        g.globalAlpha=.53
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
      g.globalAlpha=water ? (photo?.13:.29) : .38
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
function roads(g,rows,mpp,night,dusk,light){
  const groups=new Map()
  for(const [w,p] of rows){
    if(!Number.isFinite(w)||w<1||p.length<4)continue
    const key=Math.round(clamp(w,3,20))
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(p)
  }
  g.lineJoin='round';g.lineCap='round'
  for(const w of [...groups.keys()].sort((a,b)=>a-b)){
    g.beginPath()
    for(const p of groups.get(w))path(g,p,0,0,false)
    g.lineWidth=w+Math.max(1.1,mpp*.72)
    g.strokeStyle=tint(w>=9?[74,75,70]:[87,86,78],light)
    g.globalAlpha=.84;g.stroke()
    g.lineWidth=w;g.globalAlpha=1
    g.strokeStyle=tint(w<=5?[128,123,115]:w<=9?[108,106,103]:[88,89,88],light)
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
}

function shadows(g,buildings,mpp,night,dusk,sx,sz){
  if(!buildings.length)return
  // Keep coverage batches short. Rasterising a single nonzero path with
  // many thousands of overlapping hulls can monopolise the map worker.
  g.fillStyle='#172436'
  g.beginPath()
  if(!night&&Math.abs(sx)+Math.abs(sz)>.001){
    let count=0
    g.globalAlpha=dusk ? .39 : .34
    for(const [area,h,p,,,,meta] of buildings){
      if(count++%16===0){g.fill();g.beginPath()}
      const height=h||Math.min(20,Math.max(3.8,Math.sqrt(area)*.29))
      const dx=sx*height,dz=sz*height
      if(Math.abs(dx)+Math.abs(dz)<mpp*.5)continue
      const low=meta?.base||0
      // Exterior rings have a negative signed area in the local x/z frame.
      // Extrude only the silhouette facing the projected shadow. A single
      // nonzero fill prevents nested roofs from darkening the same pixel twice.
      function extrude(poly){
        path(g,poly,dx,dz)
        for(let i=0,j=poly.length-2;i<poly.length;j=i,i+=2){
          const x=poly[j],z=poly[j+1],u=poly[i],v=poly[i+1]
          if((u-x)*dz-(v-z)*dx<=0)continue
          g.moveTo(x+low*sx,z+low*sz)
          g.lineTo(x+dx,z+dz);g.lineTo(u+dx,v+dz)
          g.lineTo(u+low*sx,v+low*sz);g.closePath()
        }
      }
      extrude(p)
      for(const hole of meta?.holes||[])extrude(hole)
    }
    g.fill()
  }
  g.beginPath()
  let count=0
  g.lineJoin='bevel'
  g.strokeStyle='#1b2023'
  g.lineWidth=Math.max(2.1,mpp*1.2)
  function contact(){g.globalAlpha=.29;g.stroke();g.globalAlpha=.47;g.fill()}
  for(const [,,p,,,,meta] of buildings){
    if(count++%16===0){contact();g.beginPath()}
    if(meta?.base>1.5)continue
    path(g,p)
    for(const q of meta?.holes||[])path(g,q)
  }
  contact()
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
  if(!night)layPhoto46(g,n,options,corners)
  g.setTransform(...b.matrix)
  fields(g,n,b,land,dry,light,seed,outer&&!options.photo,options.photo)
  const trees=data.crowns46
  if(trees?.length){
    // Ground contact, crown shadows and vegetation persist after 3D trees leave
    // the high detail zone. Draw in small batches before painting the roads.
    for(let k=night?1:0;k<3;k++){
      g.fillStyle=k===0?'#0f1a1e':tint(k===1?[43,65,33]:[97,116,61],light)
      g.globalAlpha=k===0?.38:k===1?.85:.55
      g.beginPath()
      for(let i=0;i<trees.length;i+=9){
        const h=trees[i+6],r=trees[i+5]*(k===2?.32:.57)
        const dx=k===0?options.shadowX*h:k===2?-r*.35:0
        const dz=k===0?options.shadowZ*h:k===2?r*.37:0
        if(!Number.isFinite(dx+dz))continue
        const x=trees[i]+dx,z=trees[i+1]+dz
        g.moveTo(x+r,z);g.arc(x,z,r,0,Math.PI*2)
        if(!(i%576)){g.fill();g.beginPath()}
      }
      g.fill()
    }
    g.globalAlpha=1
  }
  roads(g,lanes,b.mpp,night,dusk,light)
  shadows(g,buildings,b.mpp,night,dusk,clamp(+options.shadowX||0,-6,6),clamp(+options.shadowZ||0,-6,6))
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
