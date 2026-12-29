import * as T from './three.js'
import {mappedGround44} from './water44.js'
export {mappedGround44}

// The polygons are measured local metres. Only the crop treatment, rooftop
// hardware and lettering are illustrative. No external advertising is fetched.
// Land-use polygons are in runway-local metres. The georeferenced aerial
// provides colour where available. Elsewhere these palettes distinguish
// managed verge, cropland, woodland and exposed mineral surfaces.
// Positive values describe dry-season straw, negative values a wetter sward.
// These are illustrative climate defaults, never a substitute for imagery.
export function dryness44(a) {
  if(a.type==='desert'||['IXL','SAN'].includes(a.id))return 1
  if(['HYD','JAI','AMD'].includes(a.id))return .71
  if(['BLR','PNQ','DEL','LAX','CPT','SFO'].includes(a.id))return .44
  if(['GOI','COK','SIN','BKK','DPS','FNC','HKG','CCU','BOM','MAA'].includes(a.id))return -.58
  if(['ZRH','INN','SEA','LHR','CDG'].includes(a.id))return -.27
  return 0
}
const dry44={
  farm:['#90755c','#a37d57','#ae8d62','#665938','#9c7652','#68673e','#846148'],
  grass:['#97845c','#867652','#92815d','#978b64'], park:['#677342','#797849','#6e753d'],
  scrub:['#69583c','#746344','#655a3c'], soil:['#a27b5a','#956b4c','#ad8866'],
}
const wet44={
  farm:['#78814c','#606c40','#8f8757','#53713d','#89874f','#526642','#798454'],
  grass:['#61713f','#7d8750','#73804a','#667c42'],park:['#48623a','#45613e','#658049'],
  scrub:['#58633a','#56613f','#51623a'], soil:['#836c59','#796049','#948260']
}
function loop44(g,p,holes) {
  trace(g,p)
  for(const island of holes||[])if(island.length>=6)trace(g,island)
}

// Refine the existing class texture. No additional texture unit, frame pass
// or per-frame upload. Its image origin is the opposite of the colour map.
// Red is inland water, green crops, blue urban yards, alpha canopy.
const classes44={
  water:'rgba(255,0,0,.39)', farm:'rgba(0,255,0,.39)', grass:'rgba(0,95,0,.39)',
  wood:'#000', park:'rgba(0,50,0,.51)', scrub:'rgba(0,30,0,.44)',
  wetland:'rgba(33,62,0,.49)', sand:'rgba(0,0,0,.39)',soil:'rgba(0,0,0,.39)'
}
export function landRaster44(geo,coarse,runways){
  const fields=mappedGround44(geo)
  if(!fields.length)return coarse
  const map=document.createElement('canvas')
  const side=globalThis.matchMedia?.('(pointer:coarse)')?.matches?768:1536
  map.width=map.height=side
  const g=map.getContext('2d')
  if(!g)return coarse
  g.drawImage(coarse,0,0,side,side)
  g.setTransform(side/15360,0,0,side/15360,side/2,side/2)
  for(const [kind,p,,holes] of fields){
    if(!classes44[kind]||p.length<6)continue
    g.beginPath()
    loop44(g,p,holes)
    // Replace all four channels. A translucent source-over wash would retain
    // obsolete water or buildings, and turn grass into dense woodland.
    g.globalCompositeOperation='destination-out'
    g.fillStyle='#000'
    g.fill('evenodd')
    g.globalCompositeOperation='source-over'
    g.fillStyle=classes44[kind]
    g.fill('evenodd')
  }
  // Water from low-lying estuaries must never tint landing strips.
  for(const [,x,z,u,v,width] of runways||[]){
    g.beginPath()
    g.moveTo(x,z)
    g.lineTo(u,v)
    g.lineWidth=width+24
    g.globalCompositeOperation='destination-out'
    g.strokeStyle='#000'
    g.stroke()
    g.globalCompositeOperation='source-over'
    g.strokeStyle=classes44.soil
    g.stroke()
  }
  return map
}
const colours = {
  scrub:['#666548','#76744e','#646741'], soil:['#9e8769','#8e7b62','#b19980'],
  wetland:['#475e4a','#456051','#535f43'],
  farm:['#898757','#737b45','#99905c','#626f43','#b29a61','#607343','#807651'],
  grass:['#667842','#879259','#7b8651','#83945c'],
  park:['#5d7f47','#567542','#738a51'],
  wood:['#31583b','#435c37','#476644'],
  sand:['#c2ab84','#b99d75','#ccb68c','#bcaf96'],
  water:['#356975','#356270','#386b6e']
}
const seed=(x,z)=>(Math.imul(Math.round(x),73856093)^Math.imul(Math.round(z),19349663))>>>0
function trace(g,p) {
  g.moveTo(p[0],p[1])
  for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1])
  g.closePath()
}

// Draw along each polygon's actual long axis. The high-frequency detail is
// provided by the same grass and soil samplers as the rest of the landscape.
export function paintFields37(g,fields,dry=0,photo=false) {
  if(!fields?.length)return
  g.save()
  g.globalCompositeOperation='source-atop'
  g.lineJoin='round'
  const colours44=dry>.25?dry44:dry<-.2?wet44:{}
  for(const [kind,p,,holes] of fields){
    const palette=colours44[kind]||colours[kind]
    if(!palette||p.length<6)continue
    const hash=seed(p[0],p[1])
    g.save()
    g.beginPath()
    loop44(g,p,holes)
    g.globalAlpha=photo?(kind==='water' ? .38 : kind==='farm' ? .25 : .17):.89
    g.fillStyle=palette[hash%palette.length]
    g.fill('evenodd')
    // Painted parcel outlines and uniform parallel stripes are especially
    // conspicuous in a cockpit view. Only tilled land receives low-contrast rows.
    if(kind==='farm'){
      g.clip('evenodd')
      let longest=0,angle=0
      for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
        const dx=p[i]-p[j], dz=p[i+1]-p[j+1], d=dx*dx+dz*dz
        if(d>longest){longest=d;angle=Math.atan2(dz,dx)}
      }
      const cs=Math.cos(angle),sn=Math.sin(angle)
      let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity
      for(let i=0;i<p.length;i+=2){
        const x=p[i]*cs+p[i+1]*sn, z=p[i+1]*cs-p[i]*sn
        l=Math.min(l,x); r=Math.max(r,x); b=Math.min(b,z); t=Math.max(t,z)
      }
      g.rotate(angle)
      const step=Math.max(15+hash%17,(t-b)/38)
      g.fillStyle='rgba(244,224,151,.107)'
      for(let y=b;y<t;y+=step)g.fillRect(l,y,r-l,step*.43)
      g.fillStyle='rgba(52,38,16,.153)'
      for(let y=b+step*.8;y<t;y+=step*3)g.fillRect(l,y,r-l,3.4)
    }
    g.restore()
  }
  g.restore()
}

// Mark parcels in the previously unused contact alpha. Roads, taxiways,
// shadows and aprons overwrite the flag with full opacity on top of the plot.
export function plotMask37(g,fields){
  if(!fields?.length)return
  g.save()
  g.beginPath()
  for(const [,p,,holes] of fields)if(p.length>=6)loop44(g,p,holes)
  g.globalCompositeOperation='destination-out'
  g.fillStyle='rgba(0,0,0,.6)'
  g.fill()
  g.restore()
}

// Reject generated city blocks on mapped fields, parks and water. Scan-fill
// into a temporary 20 m grid once instead of testing every tree against OSM.
export function fieldGuard37(fields){
  if(!fields?.length)return null
  const size=768,grid=new Uint8Array(size*size)
  const row=x=>Math.floor(x/20+384)
  const kinds=[null,...Object.keys(classes44)]
  for(const [name,p,,holes] of fields){
    const index=kinds.indexOf(name)
    const paths=[p,...(holes||[])]
    let min=Infinity,max=-Infinity
    for(let j=1;j<p.length;j+=2){min=Math.min(p[j],min);max=Math.max(p[j],max)}
    for(let i=Math.max(0,row(min));i<=Math.min(767,row(max));i++){
      const z=i*20-7670,edges=[]
      for(const path of paths)for(let u=0,v=path.length-2;u<path.length;v=u,u+=2){
        const a=path[u+1],b=path[v+1]
        if((a>z)!==(b>z))edges.push(path[u]+(path[v]-path[u])*(z-a)/(b-a))
      }
      edges.sort((a,b)=>a-b)
      for(let j=0;j+1<edges.length;j+=2){
        const a=Math.max(0,row(edges[j])), b=Math.min(size,row(edges[j+1])+1)
        if(b>a)grid.fill(index,i*size+a,i*size+b)
      }
    }
  }
  const occupied=(x,z,w,d)=>{
    const a=row(x),b=row(z)
    if(a<0||b<0||a>=size||b>=size)return false
    if(grid[b*size+a])return true
    if(w<=24&&d<=24)return false
    const edge=row(x-w*.4),end=row(x+w*.4)
    for(let j=Math.max(0,row(z-d*.4));j<=Math.min(767,row(z+d*.4));j++)
      for(let i=Math.max(0,edge);i<=Math.min(767,end);i++)
        if(grid[j*size+i])return true
    return false
  }
  occupied.kind=(x,z)=>{
    const i=row(x),j=row(z)
    return i>=0&&j>=0&&i<size&&j<size?kinds[grid[j*size+i]]:null
  }
  return occupied
}

// Mount a location-specific fascia on a long, runway-facing surveyed edge.
// The building itself retains its mapped perimeter and its original roof.
export function hallFace37(pts,floor,height){
  if(height<6.2)return
  let winding=0
  for(let i=0,j=pts.length-2;i<pts.length;j=i,i+=2)
    winding+=pts[j]*pts[i+1]-pts[i]*pts[j+1]
  if(!winding)return
  const sign=Math.sign(winding)
  let choice,quality=0
  for(let i=0,j=pts.length-2;i<pts.length;j=i,i+=2){
    const dx=pts[i]-pts[j], dz=pts[i+1]-pts[j+1],len=Math.hypot(dx,dz)
    if(len<36)continue
    const x=pts[j]+dx*.5,z=pts[j+1]+dz*.5
    const nx=sign*dz/len,nz=-sign*dx/len
    if(Math.abs(x)<130||Math.abs(x)>1120||x*nx>=0||Math.abs(nx)<.48)continue
    const score=Math.min(len,180)*(.66*Math.abs(nx)+.34*(1-nz))
    if(score<quality)continue
    const width=Math.min(28,len*.57,height*2.35)
    quality=score
    choice={x:x+nx*1.27,z:z+nz*1.27,nx,nz,width,height:width*.195,
      y:floor+height-width*.1-1.05,kind:'hall',floor}
  }
  return choice
}

function bearing(x,z,roads) {
  let nearest=240**2,angle=Math.PI
  for (const [,p] of roads) for(let i=2;i<p.length;i+=2){
    const dx=p[i]-p[i-2],dz=p[i+1]-p[i-1],n=dx*dx+dz*dz
    if(!n)continue
    const vx=x-p[i-2],vz=z-p[i-1]
    const t=Math.max(0,Math.min(1,(vx*dx+vz*dz)/n))
    const d=(vx-dx*t)**2+(vz-dz*t)**2
    if(d<nearest){angle=Math.atan2(dx,dz);nearest=d}
  }
  return angle
}

export function boards37(geo,safe){
  const boards=[]
  for(const [x,z,normal,span,type] of geo.osm.boards37||[]){
    if(boards.length>=24)break
    if(!Number.isFinite(x+z)||Math.abs(x)>1900||Math.abs(z)>5100||
       Math.abs(x)<152||!safe(x,z,155)||geo.ground(x,z)===7)continue
    const kind=type==='billboard'?'billboard':'information'
    const ad=kind==='billboard',floor=geo.altitude(x,z)
    const width=ad?Math.min(17,Math.max(2,span||10)):Math.min(7,Math.max(1,span||2.6))
    const height=width*(ad?.365:.6)
    const angle=Number.isFinite(normal)?normal:bearing(x,z,geo.osm.roads)
    const nx=Math.sin(angle),nz=Math.cos(angle)
    // Protect the descent corridor even along the extended runway axis.
    if(Math.abs(x)<360&&z<0&&floor+height+10> -z*.035)continue
    if(boards.some(b=>Math.hypot(x-b.x,z-b.z)<(width+b.width)*.48))continue
    boards.push({x,z,nx,nz,width,height,floor,y:floor+(ad?4.4:1.12)+height*.5,kind})
  }
  return boards
}

function signAtlas(g,a) {
  const colors=['#183849','#293446','#153d46','#334452','#165f6b','#a4562b','#163d5b','#413933']
  for(let k=0;k<8;k++){
    g.save();g.translate((k%2)*256,Math.floor(k/2)*80)
    const bg=g.createLinearGradient(0,0,250,70)
    bg.addColorStop(0,colors[k]);bg.addColorStop(1,'#142831')
    g.fillStyle=bg;g.fillRect(0,0,256,80)
    g.fillStyle=k%2?'#f4bb52':'#9cdedc'
    g.fillRect(5,4,246,3);g.fillRect(5,73,246,2)
    g.fillStyle='#ecf3f5'
    g.textBaseline='middle'
    if(k===3){
      g.font='bold 38px sans-serif';g.fillText('i',22,41)
      g.fillRect(52,25,171,5);g.fillRect(52,39,146,4);g.fillRect(52,51,131,4)
    }else if(k>=4){
      // Abstract travel posters. A mapped advertising structure does not
      // imply that the real-world artwork or advertiser has been surveyed.
      const sky=g.createLinearGradient(0,6,0,74)
      sky.addColorStop(0,['#15364c','#644341','#244554','#624243'][k-4])
      sky.addColorStop(1,['#88bdc0','#ffb569','#74c6bd','#f38b62'][k-4])
      g.fillStyle=sky
      g.fillRect(2,6,252,68)
      const dusk=k%2,city=k>=6
      const horizon=city?61:51
      g.fillStyle=dusk?'#ffd58a':'#f3e7c8'
      g.beginPath();g.arc(city?172:205,37,dusk?19:13,0,Math.PI*2);g.fill()
      for(let row=0;row<2;row++){
        g.fillStyle=row?'#122e39':'rgba(61,89,99,.76)'
        for(let x=2;x<254;x+=city?9:1){
          const h=city ? (seed(x+row,a.len+row)%28)*Math.min(1,x/195)
            : 11*Math.sin((x+row*19)*.047)+7*Math.cos((x+87)*.022)
          const top=horizon-h+row*8
          g.fillRect(x,top,city?8.4:1,74-top)
          if(city&&dusk&&row){
            g.fillStyle='#f7cd92'
            for(let y=top+3;y<68;y+=4)g.fillRect(x+2,y,3.8,1.3)
            g.fillStyle='#122e39'
          }
        }
      }
      const wash=g.createLinearGradient(3,0,178,0)
      wash.addColorStop(0,'rgba(9,30,39,.96)')
      wash.addColorStop(1,'rgba(9,30,39,0)')
      g.fillStyle=wash;g.fillRect(1,6,186,68)
      g.fillStyle='#f8f6ee';g.font='bold 31px sans-serif'
      g.fillText(dusk?a.id:a.city,14,36,127)
      g.font='bold 11px sans-serif'
      g.fillStyle='#f6d7a8'
      g.fillText(dusk?a.city.toUpperCase():'EXPLORE  /  '+a.id,15,58,125)
    }else{
      g.font='bold 43px sans-serif';g.fillText(a.id,11,41,87)
      g.fillStyle='#adcbd3';g.fillRect(105,18,2,44)
      g.font='bold 25px sans-serif'
      g.fillStyle='#eff5f4';g.fillText([a.city.toUpperCase(),'AIR CARGO','SERVICES'][k],116,41,130)
    }
    g.restore()
  }
}

export function addSigns37(c,scene,texture,boxes,structures,halls,boards){
  const signs=boards.slice(),mounted=[]
  halls.sort((a,b)=>Math.abs(a.x)-Math.abs(b.x))
  for(const hall of halls){
    if(mounted.length>=7)break
    if(mounted.some(p=>Math.hypot(p.x-hall.x,p.z-hall.z)<145))continue
    mounted.push(hall)
  }
  signs.push(...mounted)
  if(!signs.length)return
  const points=[],uv=[],indices=[]
  for(const p of signs){
    const {x,z,nx,nz,width:w,height:h,y,floor,kind}=p
    const turn=Math.atan2(nx,-nz), side=kind==='hall'
    const tile=side?(p===mounted[0]?0:seed(x,z)%3):kind==='information'?3:4+seed(x,z)%4
    const panel=(u,v,t,dx,dy,dz,tone)=>boxes.push([
      x-u*nz+t*nx,z+u*nx+t*nz,v,dx,dy,dz,tone,turn])
    if(!side){
      for(const s of [-1,1])panel(s*w*.29,floor-.7,0,.23,y-h*.5-floor+.75,.33,0x555d60)
      if(kind==='billboard'){
        panel(0,y-h*.5-.23,0,w*.96,.23,.59,0x30383f)
        for(const s of [-1,1])panel(s*w*.29,floor-.20,0,.7,.58,.74,0x807e76)
      }
      structures.add(x,z,w,.52,y+h*.5+.1,turn)
    } else {
      // Louvered head, lintel and brackets use the shared solid batch.
      panel(0,y+h*.5+.12,.13,w+.94,.19,1.47,0x788384)
      for(let i=0;i<3;i++)panel(0,y-h*.5-.18-.2*i,0,w+.24,.1,.48,0x475962)
      for(const i of [-.38,0,.38])panel(i*w,y-h*.5,-.75,.17,h,1.5,0x303d41)
    }
    panel(0,y-h*.5-.09,0,w+.19,h+.18,.4,0x283136)
    const face=direction=>{
      const j=points.length/3
      for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        points.push(x+direction*(-nz*w*u*.5+nx*.254),y+v*h*.5,
          -z-direction*(nx*w*u*.5+nz*.254))
        uv.push((tile%2+(u>0?.987:.013))*.5,
          1-(Math.floor(tile/2)+(v>0?.035:.965))*.25)
      }
      indices.push(j,j+1,j+2,j,j+2,j+3)
    }
    face(1)
    if(!side)face(-1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const map=texture(512,320,g=>signAtlas(g,c.a))
  const material=c.time==='Night'?new T.MeshBasicMaterial({map,color:0xbacacc}):new T.MeshLambertMaterial({map})
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Airport signs'
  mesh.userData.surveyed=boards.length
  mesh.userData.illustrative=mounted.length
  scene.add(mesh)
}

// Keep each car on the actual road bearing and in the existing solid batch.
// Consume only the original random draw so later city placement stays stable.
export function roadVehicle37(boxes,x,z,floor,angle,draw,detail){
  const key=seed(x,z),van=key%6===0
  const paint=draw>.5?[0xf4f3ed,0xc4c9c9,0xd9cab4,0xd8dfdf][key%4]:
    [0x59768a,0x353637,0x7c423d,0x687475][key%4]
  const height=van?2.08:1.42,length=van?5.3:4.47
  boxes.push([x,z,floor+.09,1.94,detail?height*.54:height,length,paint,angle])
  if(!detail)return
  const cabin=length*(van?.82:.59)
  boxes.push([x,z,floor+.09+height*.54,1.74,height*.38,cabin,0x364651,angle],
    [x,z,floor+.09+height*.92,1.64,height*.08,cabin*.86,paint,angle])
}
