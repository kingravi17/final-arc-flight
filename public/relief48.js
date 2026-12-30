// Additional full-height blocks from OSM polygons which did not fit in
// the detailed building batch. Work stays in the existing map worker.
// No invented city grid, overlapping sites, hollow courtyards or airfields.
import {actualHeight38} from './collision41.js'

const walls=[[.37,.33,.269],[.23,.245,.255],[.404,.356,.32],[.30,.227,.17],
  [.228,.26,.23],[.332,.294,.268],[.209,.228,.262],[.204,.245,.267]]
const salt=(x,z)=>{
 let h=Math.imul(Math.floor(x*7),1231547)^Math.imul(Math.floor(z*7),3789989)
 h=Math.imul(h^(h>>>15),0x45d9f3b)
 return (h^h>>>16)>>>0
}
export function limits48(phone,near){
 return phone ? (near?[880,470]:[630,380]) : (near?[1750,950]:[1200,740])
}

// The four crops below use geometric roof details in the Blender atlas.
// Coordinates run from the upper left of the image, as exported by Cycles.
const crops=[
 [.50,.50,.264,.204], [.166,.151,.19,.15],
 [1.50,.50,.284,.223],[.50,1.50,.396,.305]
]
export function relief48(input,candidates,height,safe,exclude){
 const {phone,near,options}=input
 const [limit,trees]=limits48(phone,near)
 const {shadowX=0,shadowZ=0,dusk,night}=options
 const sun=Math.hypot(shadowX,shadowZ)||1
 const sx=-shadowX/sun,sz=-shadowZ/sun
 const maxSides=limit*5,capacity=maxSides*5+trees*9
 const v=new Float32Array(capacity*3),uv=new Float32Array(capacity*2),colour=new Uint8Array(capacity*3)
 const ix=new Uint16Array(maxSides*9+trees*42)
 const solids=new Float32Array(maxSides*2+limit*7)
 let np=0,ni=0,nr=0,sides=0
 const rows=[],records=[]
 const r=night?.108:dusk?.995:1,g=night?.142:dusk?.704:1,b=night?.244:dusk?.531:1
 function vertex(x,y,z,a,t,tint,light){
   const i=np*3,j=np*2
   v[i]=x;v[i+1]=y;v[i+2]=-z
   uv[j]=a;uv[j+1]=t
   colour[i]=Math.min(255,r*tint[0]*light*255+.5)
   colour[i+1]=Math.min(255,g*tint[1]*light*255+.5)
   colour[i+2]=Math.min(255,b*tint[2]*light*255+.5)
   np++
 }
 function tri(a,b,c){ix[ni++]=a;ix[ni++]=b;ix[ni++]=c}
 // Bound both CPU time and geometry even on dense, untrusted vector tiles.
 const max=Math.min(candidates.length,limit*7)
 for(let pass=0;pass<2&&rows.length<limit;pass++){
  for(let i=0;i<max&&rows.length<limit;i++){
   // Keep some sources from all parts of each district instead of
   // concentrating the entire second batch on one more row of towers.
   const row=candidates[i], [area,h,p,,already,,meta]=row,n=p.length/2
   if(already||n<3||n>9||meta.base>0||meta.holes.length||
      sides+n>maxSides||area<25||area>6000||h>68)continue
   const seed=salt(p[0],p[1])
   if((seed%4===0?0:1)!==pass)continue
   let x=0,z=0,l=Infinity,f=Infinity,u=-Infinity,t=-Infinity
   let long=0,cs=1,sn=0,sign=0,bad=false
   for(let j=0,k=p.length-2;j<p.length;k=j,j+=2){
     const X=p[j],Z=p[j+1],next=(j+2)%p.length
     const dx=X-p[k],dz=Z-p[k+1],len=dx*dx+dz*dz
     const turn=dx*(p[next+1]-Z)-dz*(p[next]-X)
     // Convex rings have an exact triangle fan. Complex lots are
     // reserved for the primary tessellator, never filled with a box.
     if(len<.1||(sign&&sign*turn<0)||!safe(X,Z,31)){bad=true;break}
     if(turn)sign=Math.sign(turn)
     if(len>long){long=len;cs=dx/Math.sqrt(len);sn=dz/Math.sqrt(len)}
     l=Math.min(l,X);f=Math.min(f,Z);u=Math.max(u,X);t=Math.max(t,Z)
     x+=X;z+=Z
   }
   x/=n;z/=n
   if(bad||!sign||!Number.isFinite(x+z)||!safe(x,z,60)||exclude(x,z))continue
   // Retain the original protected approach corridor and low pass margins.
   if(Math.abs(x)<1200&&z>-6700&&z<6200)continue
   const y=height(x,z),rise=actualHeight38(area,h),top=y+rise
   if(!Number.isFinite(top)||rise<2)continue
   const low=y-Math.min(10,3+(u-l+t-f)*.05)
   const kind=meta.use==='industrial'||meta.use==='warehouse'||area>1260?3:
    rise>16||area>360?2:(seed%10<3?1:0)
   const crop=crops[kind],tint=walls[seed>>>26&7]
   let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity
   for(let j=0;j<p.length;j+=2){
     const X=p[j]-x,Z=p[j+1]-z,along=cs*X+sn*Z,across=cs*Z-sn*X
     left=Math.min(left,along);right=Math.max(right,along)
     back=Math.min(back,across);front=Math.max(front,across)
   }
   const tilt=rise<15&&kind<2&&(seed&8)?Math.min(rise*.18,1.7):0
   const base=np,shade=.58+(seed%39)*.011
   const roof=kind===1?[.91,.746,.60]:kind===2?[.76,.824,.87]:[.865,.836,.771]
   for(let j=0;j<p.length;j+=2){
     const X=p[j]-x,Z=p[j+1]-z
     const s=(cs*X+sn*Z-left)/(right-left),q=(cs*Z-sn*X-back)/(front-back)
     const a=.5*(crop[0]+((seed&16?s:1-s)-.5)*crop[2])
     const c=1.-.5*(crop[1]+((seed&32?q:1-q)-.5)*crop[3])
     vertex(p[j],top-tilt*q,p[j+1],a,c,roof,shade*(1-.09*q))
   }
   for(let j=2;j<n;j++){
     if(sign>0)tri(base,base+j-1,base+j)
     else tri(base,base+j,base+j-1)
   }
   for(let j=0;j<n;j++){
     const k=(j+1)%n,a=p[2*j],c=p[2*j+1],A=p[2*k],C=p[2*k+1]
     const dx=A-a,dz=C-c,len=Math.hypot(dx,dz)
     const light=(.47+.59*Math.max(0,sign*(dz*sx-dx*sz)/len))*(.83+(seed%23)*.012)
     const m=np,ya=v[3*(base+j)+1],yb=v[3*(base+k)+1]
     vertex(a,low,c,-1,low-y,tint,.48*light)
     vertex(A,low,C,-1-len,low-y,tint,.48*light)
     vertex(A,yb,C,-1-len,yb-y,tint,light)
     vertex(a,ya,c,-1,ya-y,tint,light)
     if(sign<0){tri(m,m+2,m+1);tri(m,m+3,m+2)}
     else {tri(m,m+1,m+2);tri(m,m+2,m+3)}
   }
   sides+=n
   // Ship one packed copy of the same ring for broad phase and contact.
   solids[nr++]=l;solids[nr++]=f;solids[nr++]=u;solids[nr++]=t
   solids[nr++]=top;solids[nr++]=low;solids[nr++]=n
   solids.set(p,nr);nr+=p.length
   rows.push([area,rise,p,row[3],0,0,meta])
   records.push([area,rise,p,true,meta,true,top,rise-tilt])
  }
 }
 const wallsEnd=ni
 return {rows,records,finish(sites){
   // Prioritise the same permanent roots even after the tile gains
   // thousands of infill candidates. Striding by total density previously
   // replaced every visible crown on promotion. Bucket by location hash
   // in the worker, with no sorting or per-tree objects.
   const head=new Uint32Array(512),next=new Uint32Array(sites.length/9)
   for(let i=0;i<sites.length;i+=9){
     if(sites[i+6]<3.2)continue
     const k=(salt(sites[i],sites[i+1])&255)+(sites[i+8]===2?256:0)
     next[i/9]=head[k]
     head[k]=i/9+1
   }
   let count=0,bucket=0
   while(count<trees){
     while(bucket<512&&!head[bucket])bucket++
     if(bucket===512)break
     const i=(head[bucket]-1)*9
     head[bucket]=next[i/9]
     const x=sites[i],z=sites[i+1],ground=sites[i+2],h=sites[i+6],d=sites[i+5]
     const w=d*(.54+.27*sites[i+7]),seed=salt(x,z),phase=sites[i+7]*Math.PI*2
     const tint=seed%4===1?[.43,.67,.37]:seed%4===2?[.59,.72,.44]:[.524,.67,.487]
     const k=np,tx=2.62+(seed%31)*.008,tz=.136+(seed%37)*.006
     vertex(x,ground+h,z,tx,tz,tint,1.27)
     for(let n=0;n<7;n++){
       const a=phase+.8975979*n,dx=Math.cos(a),dz=Math.sin(a)
       const q=(seed>>>(n*3)&7)*.04
       vertex(x+dx*w*(.8+q),ground+h*(.32+q),z+dz*w*(.8+q),tx+dx*.105,tz+dz*.105,tint,
         .52+.37*Math.max(0,dx*sx+dz*sz))
     }
     vertex(x,ground,z,tx,tz,tint,.18)
     for(let n=0;n<7;n++){
       const a=k+1+n,d=k+1+(n+1)%7
       tri(k,a,d);tri(k+8,d,a)
     }
     count++
   }
   if(!ni)return null
   return {vertices:v.slice(0,np*3),uv:uv.slice(0,np*2),colour:colour.slice(0,np*3),
     indices:ix.slice(0,ni),solid:solids.slice(0,nr),metrics:new Uint32Array([rows.length,count,wallsEnd])}
 }}
}

export function register48(data,index){
 const task=registerSteps52(data,index)
 for(;;){const r=task.next();if(r.done)return r.value}
}
export function* registerSteps52(data,index){
 let count=0
 const a=data.solid
 let ceiling=-Infinity
 for(let j=0;j<a.length;){
   const l=a[j++],b=a[j++],r=a[j++],t=a[j++],high=a[j++],low=a[j++],n=a[j++]
   index.add((l+r)/2,(b+t)/2,r-l+1,t-b+1,high,0,a.subarray(j,j+n*2),low)
   ceiling=Math.max(ceiling,high)
   j+=2*n
   if(!(++count&63))yield
 }
 return ceiling
}
