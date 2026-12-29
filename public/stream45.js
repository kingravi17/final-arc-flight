import * as T from './three.js'
import {frame45,tile45,boundsTile45} from './tiles45.js'
import {bounds44,contains44} from './twin44.js'
import {coverage45} from './coverage45.js'
import {obstacles} from './collision41.js'
import {shadowSlopes37} from './daylight37.js'
import {metroSurface45} from './metroSurface45.js'
import {surface45} from './lattice45.js'
import {mappedMaterial41} from './facades41.js'
import {width44} from './runways44.js'

const key45=(x,y)=>x+'-'+y
function corners45(x0,z0,x1,z1){return [x0,z0,x1,z0,x1,z1,x0,z1]}
function polygon45(m){
 if(!m.twin44)return null
 const p=corners45(...m.twin44.source.extent),r=m.survey44.registration
 if(r)for(let i=0;i<p.length;i+=2){
   const x=p[i]-r.x,z=p[i+1]-r.z
   p[i]=x*r.cos-z*r.sin;p[i+1]=z*r.cos+x*r.sin
 }
 return p
}
export function wanted45(frame,f,clip,phone,online=false){
 const angle=(f.heading||0)*Math.PI/180,dx=Math.sin(angle),dz=Math.cos(angle)
 const here=tile45(frame,f.x,f.z),next=[]
 for(let x=here.x-2;x<=here.x+2;x++)for(let y=here.y-2;y<=here.y+2;y++){
   const name=key45(x,y)
   if(x<0||x>16383||y<0||y>16383||(!online&&!coverage45.has(name)))continue
   const corners=boundsTile45(frame,x,y)
   if(clip&&[0,2,4,6].every(i=>contains44(clip,corners[i],corners[i+1])))continue
   const u=(corners[0]+corners[4])/2-f.x,v=(corners[1]+corners[5])/2-f.z
   const distance=Math.hypot(u,v),ahead=u*dx+v*dz
   const hereTile=x===here.x&&y===here.y
   if(distance>(phone?3900:5100))continue
   const priority=(hereTile?-5000:0)+distance-.34*ahead
   next.push({key:name,tx:x,ty:y,corners,priority,near:hereTile||distance<1900})
 }
 return next.sort((a,b)=>a.priority-b.priority||a.key.localeCompare(b.key)).slice(0,phone?6:10)
}
function model45(buffers){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(buffers.vertices,3))
 g.setAttribute('uv',new T.BufferAttribute(buffers.uv,2))
 if(buffers.normals)g.setAttribute('normal',new T.BufferAttribute(buffers.normals,3))
 if(buffers.metrics)g.setAttribute('metric41',new T.BufferAttribute(buffers.metrics,3))
 g.setIndex(new T.BufferAttribute(buffers.indices,1))
 g.computeBoundingSphere()
 return g
}
function painted45(result){
 const texture=new T.CanvasTexture(result.bitmap)
 texture.flipY=false
 texture.colorSpace=T.SRGBColorSpace
 texture.anisotropy=2
 texture.needsUpdate=true
 const mat=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,
   polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,side:T.DoubleSide})
 mat.forceSinglePass=true
 mat.onBeforeCompile=s=>{
   s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',
    'if(any(lessThan(vMapUv,vec2(0.))) || any(greaterThan(vMapUv,vec2(1.)))) discard;\n#include <map_fragment>\ndiffuseColor.a*=1.-smoothstep(1550.,3360.,1./gl_FragCoord.w);')
 }
 const roads=new T.Mesh(model45(result.street),mat)
 roads.name='Mapped streets '+result.key
 roads.renderOrder=-6
 return roads
}
function clear45(scene,entry){
 if(entry?.city){scene.remove(entry.city);entry.city.geometry.dispose()}
 if(entry?.ground){
   const m=entry.ground.material
   scene.remove(entry.ground)
   entry.ground.geometry.dispose()
   m.map.image?.close?.()
   m.map.dispose();m.dispose()
 }
}
// Combine the rolling set of solid meshes with the permanent airfield grid.
// A tile leaves both the physics and draw lists on the same frame.
export function rollingIndex45(active){
 return {
   sweep(from,to,profile){
     let first
     for(const entry of active.values()){
       if(from.h>entry.ceiling+32&&to.h>entry.ceiling+32)continue
       const [l,b,r,t]=entry.bounds
       if(from.x<l-100||from.x>r+100||from.z<b-100||from.z>t+100)continue
       const hit=entry.index.sweep(from,to,profile)
       if(hit&&(!first||hit.t<first.t))first=hit
     }
     return first
   },
   water(x,z){
     for(const entry of active.values()){
       if(!contains44(entry.corners,x,z)||entry.clip&&contains44(entry.clip,x,z)||entry.strip&&contains44(entry.strip,x,z))continue
       if(entry.water.some(([p,holes])=>contains44(p,x,z)&&!holes?.some(h=>contains44(h,x,z))))return true
       if(entry.outer)return false
     }
   },
 }
}
export function streaming45(c,scene,preset){
 const m=c.geo
 if(!m?.twin44||c.carrier||c.hudson||c.sector===1||typeof Worker==='undefined')return null
 const phone=preset==='eco'||matchMedia('(pointer:coarse)').matches||(navigator.deviceMemory||8)<=4
 const online=!!c.online45
 const frame=frame45(m),clip=polygon45(m),active=new Map(),bad=new Map()
 const metro=scene.userData.metro45=metroSurface45(c,frame)
 const runways=[[c.a.rwy,0,0,0,c.a.len,width44(c.a)],...m.others]
 const strip=corners45(-95,-160,95,c.a.len+100)
 const shadows=shadowSlopes37(c)
 const existing=[]
 for(const list of [m.osm.buildings,m.detail38.buildings])
   for(const row of list)if(!(row[3]?.id||row[6]?.id))existing.push(bounds44(row[2]))
 const material=scene.getObjectByName('Mapped city '+m.id)?.material
 const shared=material||mappedMaterial41(c,scene.environment)
 const stats={count:0,roads:0,tiles:0,failed:0}
 const collision=rollingIndex45(active)
 let worker,dead=false,job,pending=[],last,ready,timeout
 const finish=()=>{ready?.();ready=null;clearTimeout(timeout)}
 function remove(key){
   const row=active.get(key)
   clear45(scene,row)
   active.delete(key)
   stats.count-=row.count;stats.roads-=row.roads;stats.tiles=active.size
 }
 function advance(f,force=false){
   if(dead||document.hidden||f.done&&!force)return
   const turn=Math.round((f.heading||0)/22)
   if(!force&&last&&Math.hypot(last.x-f.x,last.z-f.z)<270&&last.turn===turn)return
   last={x:f.x,z:f.z,turn}
   metro.update(f)
   m.stream45=collision
   m.stats45=stats
   pending=wanted45(frame,f,clip,phone,online)
   for(const key of active.keys())if(!pending.some(t=>t.key===key))remove(key)
   pump()
 }
 function receive({data:result}){
   const current=job
   job=null
   if(!current||dead||result.key!==current.key||!pending.some(t=>t.key===result.key)){
     result.bitmap?.close?.()
   }else if(result.error){
     bad.set(result.key,Date.now()+30000)
     if(bad.size>48)bad.delete(bad.keys().next().value)
     stats.failed++
   }else try{
     const index=obstacles()
     let ceiling=-Infinity
     for(const params of result.obstacles){index.add(...params);ceiling=Math.max(ceiling,params[4])}
     const city=result.geometry?new T.Mesh(model45(result.geometry),shared):null
     if(city){
       city.name='OpenStreetMap '+result.key
       city.receiveShadow=true
       scene.add(city)
     }
     const ground=result.street&&result.bitmap?painted45(result):null
     if(ground)scene.add(ground)
     const count=result.obstacles.length
     active.set(result.key,{index,city,ground,ceiling,count,roads:result.roads,water:result.water,
        clip,strip,corners:current.corners,bounds:bounds44(current.corners),outer:current.outer})
     stats.count+=count
     stats.roads+=result.roads
     stats.tiles=active.size
     if(stats.tiles>=3)finish()
   }catch(error){
     result.bitmap?.close?.()
     stats.failed++
     bad.set(result.key,Date.now()+30000)
     console.warn('Unable to render map district',error)
   }
   if(!dead)setTimeout(pump,12)
 }
 function pump(){
   if(dead||job||document.hidden)return
   job=pending.find(t=>!active.has(t.key)&&!(bad.get(t.key)>Date.now()))
   if(!job){finish();return}
   if(!worker){
     try{
       worker=new Worker(new URL('./cityWorker45.js',import.meta.url),{type:'module',name:'Final Arc map'})
       worker.onmessage=receive
       worker.onerror=()=>{stats.failed++;worker.terminate();dead=true;finish()}
     }catch{stats.failed++;dead=true;finish();return}
   }
   const {corners,near}=job
   const [l,b,r,t]=bounds44(corners)
   const route=!!c.route?.sample&&c.route.length>41000
   const limit=route?15360:7680
   const outer=job.outer=l>=limit||r<=-limit||b>=limit||t<=-limit
   const grid=surface45(m,corners,outer,route)
   const options={night:c.time==='Night',dusk:c.time==='Dusk'||c.time==='Dawn',phone,outer,photo:outer&&metro.beneath(corners),
    seed:c.a.len,shadowX:shadows.east,shadowZ:shadows.forward,
    dry:c.a.type==='desert'?1:['HYD','AMD','SAN','JAI','LAX','SFO'].includes(c.a.id)?.75:.25,
    size:phone?(near?768:512):(near?1536:1024)}
   const retained=existing.filter(o=>o[0]<=r&&o[2]>=l&&o[1]<=t&&o[3]>=b)
   worker.postMessage({...job,online,id:m.id,frame,grid,clip,strip,runways,phone,
     fx:last.x,fz:last.z,existing:retained,options},[grid.y.buffer])
 }
 function resume(){if(!document.hidden&&last)pump()}
 document.addEventListener('visibilitychange',resume)
 return {
   advance,stats,
   async start(f){
     if(c.city45)await metro.prepare(f)
     advance(f,true)
     if(!c.city45||stats.tiles>=3||!job)return
     return new Promise(resolve=>{ready=resolve;timeout=setTimeout(finish,3600)})
   },
   dispose(){
     dead=true;finish()
     document.removeEventListener('visibilitychange',resume)
     worker?.terminate()
     metro.dispose()
     delete scene.userData.metro45
     for(const key of active.keys())remove(key)
     if(!material)shared.dispose()
     if(m.stream45===collision){delete m.stream45;delete m.stats45}
   }
 }
}
