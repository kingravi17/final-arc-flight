// Raster-only OSM detail. Keep the camera and frame loop out of this module.
// The tile worker calls this once before applying shared directional shadows.
const clamp01=x=>Math.max(0,Math.min(1,x))
const key=(x,z)=>Math.round(x*4)*16777216+Math.round(z*4)
function noise(x,z,seed){
  let h=Math.imul(x,374761393)^Math.imul(z,668265263)^seed
  h=Math.imul(h^(h>>>13),1274126177)
  return ((h^(h>>>16))>>>0)/4294967296
}

// An actual shared OSM vertex with three distinct approaches is a junction.
// Neither arbitrary screen-space crossings nor grade-separated spans qualify.
export function junctions48(rows){
  const nodes=new Map()
  function arm(x,z,bearing,w){
    const id=key(x,z),bit=1<<(bearing&31)
    const node=nodes.get(id)
    if(!node){
      nodes.set(id,{x,z,w,bits:bit,count:1})
      return
    }
    if(!(node.bits&bit)){node.count++;node.bits|=bit}
    if(w>node.w)node.w=w
  }
  for(const [w,p,bridge] of rows){
    if(bridge||!Number.isFinite(w)||w<4||!p||p.length%2)continue
    for(let i=2;i<p.length;i+=2){
      const x=p[i-2],z=p[i-1],u=p[i],v=p[i+1]
      const dx=u-x,dz=v-z
      if(!(dx*dx+dz*dz>.09))continue
      const bearing=Math.round(Math.atan2(dz,dx)*(16/Math.PI))
      arm(x,z,bearing,w);arm(u,v,bearing+16,w)
    }
  }
  for(const [id,node] of nodes)if(node.count<3)nodes.delete(id)
  return nodes
}

// Straight-alpha compositing also preserves the transparent airport overlay.
function over(a,i,r,g,b,opacity){
  const alpha=opacity*255,keep=a[i+3]*(1-opacity),sum=alpha+keep
  if(!sum)return
  const t=alpha/sum
  a[i]+=(r-a[i])*t
  a[i+1]+=(g-a[i+1])*t
  a[i+2]+=(b-a[i+2])*t
  a[i+3]=sum
}

function crowns(pixels,n,m,ppm,trees,options){
  if(!trees?.length)return
  const [a,b,c,d,e,f]=m
  const night=options.night,dusk=options.dusk,dry=options.dry||0
  const sx=options.shadowX||0,sz=options.shadowZ||0
  const dx=-(a*sx+c*sz),dy=-(b*sx+d*sz)
  const inverse=1/(Math.hypot(dx,dy)||1)
  const lx=dx*inverse,ly=dy*inverse
  for(let i=0;i<trees.length;i+=9){
    const x=trees[i],z=trees[i+1],s=trees[i+7]
    const u=x*a+z*c+e,v=x*b+z*d+f
    const r=Math.max(.78,trees[i+5]*ppm*.57+.16*clamp01(1-ppm)),ir=1/r
    const left=Math.max(0,Math.floor(u-r)),right=Math.min(n,Math.ceil(u+r))
    const top=Math.max(0,Math.floor(v-r)),bottom=Math.min(n,Math.ceil(v+r))
    // Keep the planted positions and vary the shade and outline of each
    // crown, with a subpixel fringe that survives distance filtering.
    const stretch=(s-.5)*.48,age=trees[i+6]*.29
    const red=(38+dry*14+s*19-age)*(night?.245:dusk?.96:1)
    const green=(76+24*s-age*1.6-dry*9)*(night?.26:dusk?.76:1)
    const blue=(40+16*s-age)*(night?.45:dusk?.73:1)
    for(let j=top;j<bottom;j++){
      const cy=(j+.5-v)*ir
      for(let k=left;k<right;k++){
        const cx=(k+.5-u)*ir
        const spread=r>2?(noise(k,j,(s*65536)|0)-.5)*.22:0
        const rr=cx*cx+cy*cy+cx*cy*stretch+spread
        const alpha=clamp01((1-rr)*r*.81+.34)
        if(!alpha)continue
        const tone=1.02-.30*rr+(cx*lx+cy*ly)*(night?.09:.47)+spread*.55
        const tip=clamp01(tone-1)*.54
        over(pixels,(k+n*j)*4,red*tone+tip*130,green*tone+tip*80,blue*tone,alpha*.89)
      }
    }
  }
}

// Cross-sections use the physical class width supplied by the vector decoder.
// An integrated pixel fringe keeps narrow streets and their shoulders legible
// when the phone's distant tile spans over four metres per texel.
function section(w,ppm,night,dusk,ortho){
  const track=w===3,major=w>=8,express=w>=13
  // Integrate the dark kerb into the subpixel outer lane. The correction
  // disappears at close range and never moves a street centre.
  const half=Math.max(.45,w*ppm*.5+Math.max(0,.36-.46*ppm)*(track?.42:1))
  const verge=Math.max(major?.84:.58,(track?.9:major?2.8:1.9)*ppm)
  const radius=half+verge+.5
  const rgb=track?[147,126,97]:w<6?[119,117,109]:w<8?[97,98,95]:
    express?[72,76,80]:[82,85,86]
  const edge=track?[136,119,85]:w<6?[157,145,118]:
    express?[135,136,126]:[180,171,152]
  const light=night?[.23,.275,.37]:dusk?[.96,.78,.68]:[1,1,1]
  const table=new Float32Array(Math.ceil(radius*16+1)*6)
  for(let q=0;q<table.length/6;q++){
    const dist=(q+.5)/16
    const body=clamp01(half-dist+.5)
    const curb=clamp01(1-Math.abs(dist-half)*1.65)
    const fade=clamp01(radius-dist)
    const wear=clamp01(1-Math.abs(dist-half*.54)*2.8)
    const side=major?clamp01(1-Math.abs(dist-half*.85)*2)*Math.min(.42,.43*ppm):0
    const index=q*6
    for(let j=0;j<3;j++){
      const surface=rgb[j]*(1-.095*wear-.27*curb)
      const raw=edge[j]*(1-body)+surface*body+side*131
      const reflected=night&&major?(j===0?10:j===1?7:3):0
      table[index+j]=raw*light[j]+reflected
    }
    table[index+3]=fade*(ortho?.28+.43*body:.62+.36*body)
    table[index+4]=Math.round(10+fade*20+body*62+(major?9:0)+w)
    table[index+5]=major?clamp01(.76-dist)*Math.min(.82,.29+ppm*.66):0
  }
  return {half,radius,table,major,express}
}

function illuminate(a,n,x,y,radius,cool,night,strength){
  const left=Math.max(0,Math.floor(x-radius)),right=Math.min(n,Math.ceil(x+radius))
  const from=Math.max(0,Math.floor(y-radius)),to=Math.min(n,Math.ceil(y+radius))
  const rs=1/(radius*radius)
  for(let j=from;j<to;j++)for(let k=left;k<right;k++){
    const dx=k+.5-x,dy=j+.5-y,d2=dx*dx+dy*dy
    const fade=1-d2*rs
    if(fade<=0)continue
    const core=clamp01(1.18-d2*.89)
    const energy=clamp01((.31*fade*fade+core*.66)*strength)*(night?1:.61)
    over(a,(j*n+k)*4,cool?171+67*core:255,cool?204+30*core:156+64*core,cool?244:60+94*core,energy)
  }
}

// A byte of temporary depth per texel lets roadbeds win against shoulders at
// intersections. Bridges retain their own deck and never get zebra crossings.
function lanes(a,n,m,ppm,rows,options,ortho){
  if(!rows.length)return
  const {night,dusk,seed}=options
  const [A,B,C,D,E,F]=m
  const depth=new Uint8Array(n*n),profiles=[]
  const nodes=junctions48(rows)
  const lamps=[],lit=night||dusk
  const limit=options.phone?650:1400
  for(const row of rows){
    const width=row[0],p=row[1],bridge=row[2]===true
    if(!Number.isFinite(width)||width<1||!p||p.length<4||p.length%2)continue
    const w=Math.min(20,Math.max(3,Math.round(width)))
    const profile=profiles[w]||(profiles[w]=section(w,ppm,night,dusk,ortho))
    const {half,radius,table,major,express}=profile
    const seedValue=noise(Math.round(p[0]),Math.round(p[1]),seed|0)
    const tint=(seedValue-.5)*(night?4:major?11:19)
    let u=p[0]*A+p[1]*C+E,v=p[0]*B+p[1]*D+F
    let travel=0
    const spacing=express?34:major?46:117
    const hasLights=lit&&(major||w>=6&&seedValue<.47)
    let lampAt=spacing*seedValue,lampIndex=0
    for(let i=2;i<p.length;i+=2){
      const x=u,y=v
      u=p[i]*A+p[i+1]*C+E;v=p[i]*B+p[i+1]*D+F
      const dx=u-x,dy=v-y,len=Math.sqrt(dx*dx+dy*dy)
      if(!(len>.001)||!Number.isFinite(len))continue
      const ax=dx/len,ay=dy/len,metres=len/ppm
      const start=bridge?null:nodes.get(key(p[i-2],p[i-1]))
      const end=bridge?null:nodes.get(key(p[i],p[i+1]))
      const clearFrom=start?(start.w*.5+1.4)*ppm:0
      const clearTo=end?len-(end.w*.5+1.4)*ppm:len
      const left=Math.max(0,Math.floor(Math.min(x,u)-radius))
      const right=Math.min(n,Math.ceil(Math.max(x,u)+radius))
      const top=Math.max(0,Math.floor(Math.min(y,v)-radius))
      const bottom=Math.min(n,Math.ceil(Math.max(y,v)+radius))
      const slope=ay?ax/ay:0,reach=ay?radius/Math.abs(ay):n
      for(let j=top;j<bottom;j++){
        // Clip each scanline against the infinite strip first. A long
        // diagonal street costs roughly the same as a horizontal one.
        const centre=x+(j+.5-y)*slope
        const from=ay?Math.max(left,Math.floor(centre-reach)):left
        const to=ay?Math.min(right,Math.ceil(centre+reach)):right
        let along=(from+.5-x)*ax+(j+.5-y)*ay
        let across=(j+.5-y)*ax-(from+.5-x)*ay
        for(let k=from;k<to;k++,along+=ax,across-=ay){
          const tail=along<0?-along:along>len?along-len:0
          const dist=tail?Math.sqrt(tail*tail+across*across):Math.abs(across)
          if(dist>=radius)continue
          const index=j*n+k,t=(dist*16|0)*6,rank=table[t+4]+(bridge?124:0)
          if(rank<=depth[index])continue
          depth[index]=rank
          const grain=(noise(k,j,seed|0)-.5)*(night?3:9)
          let r=table[t]+tint+grain,g=table[t+1]+tint+grain,b=table[t+2]+tint+grain
          const line=table[t+5]
          if(line&&along>clearFrom&&along<clearTo){
            // Preserve mean stripe coverage when a dash is less than a pixel.
            const dash=(travel+along/ppm)%10<4?1:0
            const stripe=express?1:.4+(dash-.4)*clamp01((ppm-.20)*3.8)
            const amount=line*(night?.26:dusk?.62:1)*stripe
            r+=(express?143:129)*amount
            g+=(express?122:127)*amount
            b+=(express?77:113)*amount
          }
          // Selected arterial junctions get pale stopping bars, leaving
          // the connected intersection clear of centre paint.
          if(major&&!night&&ppm>.34&&dist<half*.85&&
            (start&&start.w>=8&&along>=clearFrom&&along<clearFrom+.85||
             end&&end.w>=8&&along<=clearTo&&along>clearTo-.85)){
            r+=67;g+=63;b+=54
          }
          over(a,index*4,r,g,b,table[t+3])
        }
      }
      if(hasLights){
        while(lampAt<travel+metres&&lamps.length<limit*4){
          const local=(lampAt-travel)*ppm
          const sign=express?1:(lampIndex++&1)?1:-1
          if(local>clearFrom&&local<clearTo){
            const offset=(half+ppm*.9)*sign
            lamps.push(x+ax*local-ay*offset,y+ay*local+ax*offset,major?1:.7,seedValue>.78)
          }
          lampAt+=spacing
        }
      }
      travel+=metres
    }
  }
  if(!lit)return
  const radius=Math.max(2.6,ppm*9.4)
  for(let i=0;i<lamps.length;i+=4)
    illuminate(a,n,lamps[i],lamps[i+1],radius,lamps[i+3],night,lamps[i+2])
  // Local pools at real shared nodes remain readable after mip reduction.
  for(const {x,z,w,count} of nodes.values()){
    if(w<8&&count<4||w<6||noise(Math.round(x),Math.round(z),seed|0)>(w>=9?.82:.38))continue
    illuminate(a,n,A*x+C*z+E,B*x+D*z+F,radius*1.25,false,night,1.09)
  }
}

export function drawLinks48(image,frame,roads,trees,options={},ortho=false){
  const {data,width:n,height}=image
  if(n!==height||!(frame.mpp>0)||!Number.isFinite(frame.mpp))return
  const ppm=1/frame.mpp
  crowns(data,n,frame.matrix,ppm,trees,options)
  lanes(data,n,frame.matrix,ppm,roads,options,ortho)
}
