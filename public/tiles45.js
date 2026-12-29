// Zoom-14 OpenFreeMap / OpenMapTiles data (© OpenStreetMap contributors).
// MVT parsing is intentionally local and synchronous so it can run in a module
// worker as well as the offline scenery generator. No third-party scripts.
const rad=Math.PI/180, N=2**14, metres=111319.4908
const utf8=new TextDecoder()
const invalid=()=>{throw new Error('Invalid or oversized vector tile')}
function tileIndex(x,y){
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=N||y>=N)invalid()
}
export function frame45(m){
  const {lat,lon,ang}=m
  if(![lat,lon,ang].every(Number.isFinite)||Math.abs(lat)>85.051129||Math.abs(lon)>180)invalid()
  const r=m.survey44?.registration||m.registration
  // grid = rotate(angle + registration) * EN - rotate(registration) * origin
  const theta=r?Math.atan2(r.sin,r.cos):0, cs=Math.cos(theta),sn=Math.sin(theta)
  const dx=r?r.x*cs-r.z*sn:0,dz=r?r.x*sn+r.z*cs:0
  if(!Number.isFinite(dx+dz))invalid()
  return {lat,lon,ang,dx,dz,cos:Math.cos(ang+theta),sin:Math.sin(ang+theta),
    east:metres*Math.cos(lat*rad),frame45:true}
}
const frameOf=m=>m.frame45===true?m:frame45(m)
export function tile45(m,x,z){
  const f=frameOf(m)
  const u=x+f.dx,v=z+f.dz
  const lon=f.lon+(u*f.cos+v*f.sin)/f.east
  const lat=Math.max(-85.0511287,Math.min(85.0511287,f.lat+(-u*f.sin+v*f.cos)/metres))
  const tx=Math.floor(N*(lon+180)/360),ty=Math.floor((1-Math.asinh(Math.tan(lat*rad))/Math.PI)*N/2)
  if(!Number.isFinite(tx+ty))invalid()
  return {x:(tx%N+N)%N,y:ty}
}
function projector(f,tx,ty,n){
  const difference=tx*360/N-180-f.lon
  const x0=f.east*(difference-360*Math.round(difference/360))
  const sx=f.east*360/N/n
  // Interpolate once per row on the tile grid. Adjacent tiles share the exact
  // same boundary, even at high latitudes or after runway registration.
  const north=y=>(Math.atan(Math.sinh(Math.PI*(1-2*(ty+y/n)/N)))/rad-f.lat)*metres
  const z0=north(0),z1=north(n)
  const curve=4*(north(n/2)-(z0+z1)/2)
  return p=>{
    for(let i=0;i<p.length;i+=2){
      const e=x0+p[i]*sx,t=p[i+1]/n,v=z0+(z1-z0)*t+curve*t*(1-t)
      p[i]=Math.round((e*f.cos-v*f.sin-f.dx)*100)/100
      p[i+1]=Math.round((e*f.sin+v*f.cos-f.dz)*100)/100
    }
    return p
  }
}
export function boundsTile45(frame,tx,ty){
  tileIndex(tx,ty)
  return projector(frameOf(frame),tx,ty,1)([0,0,1,0,1,1,0,1])
}

// Narrow protobuf reader. A submessage can never consume bytes outside its
// own length. Invalid lengths, wire encodings or geometry counts abort this tile.
class Reader{
  constructor(bytes,view,pos=0,end=bytes.length){
    this.bytes=bytes; this.view=view; this.pos=pos; this.end=end
  }
  uint(){
    let value=0,scale=1
    for(let i=0;i<10&&this.pos<this.end;i++){
      const b=this.bytes[this.pos++]
      value+=(b&127)*scale
      if(b<128)return value
      scale*=128
    }
    invalid()
  }
  bytesEnd(){
    const end=this.uint()+this.pos
    if(end>this.end)invalid()
    return end
  }
  sub(){
    const end=this.bytesEnd(),r=new Reader(this.bytes,this.view,this.pos,end)
    this.pos=end
    return r
  }
  text(){
    const end=this.bytesEnd()
    const value=end-this.pos<=128?utf8.decode(this.bytes.subarray(this.pos,end)):''
    this.pos=end
    return value
  }
  skip(key){
    switch(key%8){
      case 0:this.uint();break
      case 1:this.pos+=8;break
      case 2:this.pos=this.bytesEnd();break
      case 5:this.pos+=4;break
      default:invalid()
    }
    if(!key||this.pos>this.end)invalid()
  }
}
const zig=n=>n%2?-(n+1)/2:n/2
function attribute(r){
  let value
  while(r.pos<r.end){
    const k=r.uint()
    if(k===10)value=r.text()
    else if(k===32||k===40)value=r.uint()
    else if(k===48)value=zig(r.uint())
    else if(k===56)value=!!r.uint()
    else{
      const pos=r.pos
      r.skip(k)
      if(k===21)value=r.view.getFloat32(pos,true)
      if(k===25)value=r.view.getFloat64(pos,true)
    }
  }
  return value
}
function area(p){
  let a=0
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2)a+=p[j]*p[i+1]-p[j+1]*p[i]
  return a/2
}
function bounds(p){
  let l=Infinity,b=Infinity,r=-Infinity,t=-Infinity
  for(let i=0;i<p.length;i+=2){
    l=Math.min(l,p[i]);r=Math.max(r,p[i]);b=Math.min(b,p[i+1]);t=Math.max(t,p[i+1])
  }
  return [l,b,r,t]
}
function push(p,x,y){
  if(!p.length||p[p.length-2]!==x||p[p.length-1]!==y)p.push(x,y)
}
function close(p){
  if(p.length&&p[0]===p.at(-2)&&p[1]===p.at(-1))p.length-=2
  return p
}
function clip(p,axis,edge,dir){
  const out=[]
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
    const a=p[j+axis]-edge,b=p[i+axis]-edge
    if((a*dir>=0)!==(b*dir>=0)){
      const u=a/(a-b)
      push(out,p[j]+(p[i]-p[j])*u,p[j+1]+(p[i+1]-p[j+1])*u)
    }
    if(b*dir>=0)push(out,p[i],p[i+1])
  }
  return close(out)
}
function cut(p,n,sides){
  if(sides&1)p=clip(p,0,0,1)
  if(sides&2)p=clip(p,1,0,1)
  if(sides&4)p=clip(p,0,n,-1)
  if(sides&8)p=clip(p,1,n,-1)
  return p
}
// Most buildings fit within the 64-unit OpenFreeMap tile buffer. Assign
// the complete outline to a single half-open tile, using its bbox centre.
// If both tiles trim a large hall, split exactly at the shared edge instead.
function edges(p,n,building){
  const [l,b,r,t]=bounds(p)
  if(r<=0||t<=0||l>=n||b>=n)return -1
  const pad=n/64
  let mask=0
  for(let i=0;i<2;i++){
    const lo=i?b:l,hi=i?t:r
    if(lo<0&&(!building||lo<=-pad&&hi>=pad))mask|=1<<i
    else if(lo+hi<0)return -1
    if(hi>n&&(!building||hi>=n+pad&&lo<=n-pad))mask|=4<<i
    else if(lo+hi>=n*2)return -1
  }
  return mask
}
function road(p,n,width,project,out,bridge){
  let path=[]
  const save=()=>{if(path.length>=4)out.push(bridge?[width,project(path),true]:[width,project(path)]);path=[]}
  for(let i=2;i<p.length;i+=2){
    const x=p[i-2],y=p[i-1],dx=p[i]-x,dy=p[i+1]-y
    if((!dx&&(x<0||x>=n))||(!dy&&(y<0||y>=n))){save();continue}
    let a=0,b=1
    if(dx){a=Math.max(a,((dx>0?0:n)-x)/dx);b=Math.min(b,((dx>0?n:0)-x)/dx)}
    if(dy){a=Math.max(a,((dy>0?0:n)-y)/dy);b=Math.min(b,((dy>0?n:0)-y)/dy)}
    if(b<=a){save();continue}
    if(a>0)save()
    push(path,x+dx*a,y+dy*a)
    push(path,x+dx*b,y+dy*b)
    if(b<1)save()
  }
  save()
}
const widths=new Map(Object.entries({motorway:15,trunk:13,primary:11,secondary:9,
  tertiary:8,minor:6,service:4,track:3,busway:5,residential:6,unclassified:6}))
const use=new Set(['commercial','office','school','hotel','industrial','warehouse','hospital','hangar','residential'])
const cover=new Set(['grass','sand','farmland','forest','wood','wetland','meadow','orchard',
  'scrub','park','quarry','construction','bare_rock','residential','commercial','industrial','retail','school','hospital'])
function landType(layer,tags){
  const k=tags.class
  if(layer==='water')return k==='swimming_pool'?null:'water'
  if(layer==='park')return k==='nature_reserve'||k==='national_park'?'park':null
  if(k==='grass'&&['park','garden','golf_course'].includes(tags.subclass))return 'park'
  if(k==='rock')return 'bare_rock'
  if(k==='pitch'||k==='cemetery')return 'grass'
  return cover.has(k)?k:null
}

function geometry(r,n,polygon,emit,budget){
  let x=0,y=0,p=null,outer=null,holes=[],ordinal=0
  const flush=()=>{
    if(!outer)return
    emit(outer,holes,ordinal++)
    outer=null;holes=[]
  }
  while(r.pos<r.end){
    const op=r.uint(),command=op%8,count=Math.floor(op/8)
    if(command===7){
      if(!polygon||count!==1||!p)invalid()
      close(p)
      const a=area(p)
      if(a>0){flush();outer=p}
      else if(a<0&&outer)holes.push(p)
      p=null
      continue
    }
    if(!count||count>(r.end-r.pos)/2||count>budget.points)invalid()
    budget.points-=count
    if(command===1){
      if(count!==1||p&&polygon)invalid()
      if(p?.length>=4)emit(p,[],ordinal++)
      p=[]
    }else if(command!==2||!p)invalid()
    for(let j=0;j<count;j++){
      x+=zig(r.uint());y+=zig(r.uint())
      if(x < -n || y < -n || x>2*n || y>2*n)invalid()
      push(p,x,y)
    }
  }
  if(p&&polygon)invalid()
  if(p?.length>=4)emit(p,[],ordinal++)
  flush()
}

function readFeature(r,keys,values,layer,n,project,tag,out,budget){
  let type,shape,id
  const attrs=Object.create(null)
  while(r.pos<r.end){
    const key=r.uint()
    if(key===8)id=r.uint()
    else if(key===24)type=r.uint()
    else if(key===34)shape=r.sub()
    else if(key===18){
      const pairs=r.sub()
      while(pairs.pos<pairs.end){
        const a=pairs.uint(),b=pairs.uint()
        if(a>=keys.length||b>=values.length)invalid()
        attrs[keys[a]]=values[b]
      }
    }else r.skip(key)
  }
  if(!shape)return
  if(layer==='transportation'){
    const width=widths.get(attrs.class)
    if(type===2&&width&&attrs.brunnel!=='tunnel'&&attrs.brunnel!=='covered'){
      geometry(shape,n,false,p=>road(p,n,attrs.ramp?Math.min(width,6):width,project,out.roads,attrs.brunnel==='bridge'),budget)
    }
    return
  }
  const building=layer==='building',kind=building?'building':landType(layer,attrs)
  if(type!==3||!kind||attrs.hide_3d||attrs.location==='underground')return
  const h=+attrs.height||+attrs.render_height||0
  const base=+attrs.min_height||+attrs.render_min_height||0
  const colour=/^#[a-f0-9]{6}$/i.test(attrs.colour)?attrs.colour:null
  if(building&&(h<0||h>1000||base<0||base>=h&&base>0))return
  const useType=use.has(attrs.class)?attrs.class:'yes'
  geometry(shape,n,true,(ring,interiors,i)=>{
    const sides=edges(ring,n,building)
    if(sides<0||building&&(ring.length>2048||interiors.length>128))return
    const p=project(sides?cut(ring,n,sides):ring)
    let sqm=Math.abs(area(p))
    if(p.length<6||sqm<(building?12:5))return
    const holes=[]
    for(const hole of interiors){
      const q=project(sides?cut(hole,n,sides):hole)
      const a=Math.abs(area(q))
      if(q.length>=6&&a>.3){holes.push(q);sqm-=a}
    }
    if(sqm<(building?12:5))return
    // IDs belong to the tile snapshot. A record may contain thousands of
    // separate outer rings. Never present the tile key as an OSM object ID.
    const key=tag+'.'+(Number.isSafeInteger(id)?id:'na')+'.'+i
    if(building){
      const k=h?2:0
      out.buildings.push([Math.round(sqm*10)/10,h,p,k,0,0,
        {id:key,use:useType,k,base,colour,holes,stream45:true}])
    }else out.land.push([kind,p,key,holes])
  },budget)
}

const layers=new Set(['building','transportation','water','landcover','landuse','park'])
function layer45(r,f,tx,ty,out,budget){
  let name,n=4096
  const keys=[],values=[],features=[]
  while(r.pos<r.end){
    const key=r.uint()
    if(key===10){
      name=r.text()
      if(!layers.has(name))return
    }else if(key===40)n=r.uint()
    else if(key===18){
      if(--budget.features<0)invalid()
      features.push(r.sub())
    }else if(key===26)keys.push(r.text())
    else if(key===34)values.push(attribute(r.sub()))
    else r.skip(key)
    if(keys.length>8192||values.length>65536)invalid()
  }
  if(!layers.has(name))return
  if(n<256||n>65536)invalid()
  const project=projector(f,tx,ty,n)
  const prefix=tx+'.'+ty+'.'+name+'.'
  for(let i=0;i<features.length;i++){
    readFeature(features[i],keys,values,name,n,project,prefix+i,out,budget)
    if(out.buildings.length>40000||out.roads.length>30000||out.land.length>25000)invalid()
  }
}

export function decode45(buffer,frame,tx,ty){
  tileIndex(tx,ty)
  if(!(buffer instanceof ArrayBuffer||ArrayBuffer.isView(buffer))||buffer.byteLength>4194304)invalid()
  const bytes=ArrayBuffer.isView(buffer)?
    new Uint8Array(buffer.buffer,buffer.byteOffset,buffer.byteLength):new Uint8Array(buffer)
  const r=new Reader(bytes,new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength))
  const f=frameOf(frame),out={buildings:[],roads:[],land:[]},budget={features:85000,points:480000}
  let layerCount=0
  while(r.pos<r.end){
    const key=r.uint()
    if(key===26){
      if(++layerCount>128)invalid()
      layer45(r.sub(),f,tx,ty,out,budget)
    }else r.skip(key)
  }
  return out
}
