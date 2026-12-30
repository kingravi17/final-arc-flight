import * as T from './three.js'
import {district48,makeDistrict48,sphere52} from './district48.js'
import {arrival50,path50,survey54} from './leh50.js'
import {chart49,shadeChart49} from './currents49.js'
import {registerSteps52} from './relief48.js'
import {detail47,sample47} from './material47.js'
import {neighbourhood46} from './streets46.js'
import {blocks52,index52} from './blocks46.js'
import {frame45,tile45,boundsTile45} from './tiles45.js'
import {bounds44,contains44} from './twin44.js'
import {coverage45} from './coverage45.js'
import {obstacles} from './collision41.js'
import {shadowSlopes37} from './daylight37.js'
import {metroSurface45} from './metroSurface45.js'
import {surfaceSteps52} from './lattice45.js'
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
   const priority=(hereTile?-5000:0)+distance-.55*ahead
   next.push({key:name,tx:x,ty:y,corners,priority,near:hereTile||distance<1900})
 }
 return next.sort((a,b)=>a.priority-b.priority||a.key.localeCompare(b.key)).slice(0,phone?6:10)
}
// The valley entry lies on a tile boundary. Fill unused slots ahead of the
// turn before the pilot gets there. Never displace a current tile, make a
// connection to another origin, or request an extra tile on a metered link.
export function approachTiles50(current,frame,f,clip,phone,primeNear=false,curve=undefined){
 const budget=phone?6:10
 if(current.length>=budget||f.z>=(curve?curve.turn-110:-4810))return current
 // The initial view is 2660 runway metres from the bend. A shorter
 // look-ahead postpones the sixth tile until just after the first gate.
 const future=path50(Math.min(f.z+2700,curve?curve.turn+50:-4650),curve)
 if(Math.abs(f.x-path50(f.z,curve).x)>500)return current
 const list=wanted45(frame,{x:future.x,z:future.z,heading:future.angle*180/Math.PI},clip,phone,false)
 const needed=new Set(current.map(q=>q.key))
 // Build sections on the known turn at their final resolution just once.
 // Without this the same tile is fetched, baked and uploaded twice in
 // the first 20 seconds, replacing a live model during the approach.
 const queue=primeNear?current.map(tile=>
   !tile.near&&list.some(q=>q.key===tile.key&&q.near)?{...tile,near:true}:tile
 ):current.slice()
 for(const tile of list){
   if(!needed.has(tile.key))queue.push(tile)
   if(queue.length===budget)break
 }
 return queue
}
function model45(buffers){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(buffers.vertices,3))
 g.setAttribute('uv',new T.BufferAttribute(buffers.uv,2))
 if(buffers.normals)g.setAttribute('normal',new T.BufferAttribute(buffers.normals,3,buffers.normals instanceof Int16Array))
 if(buffers.metrics)g.setAttribute('metric41',new T.BufferAttribute(buffers.metrics,3))
 g.setIndex(new T.BufferAttribute(buffers.indices,1))
 if(buffers.sphere52)sphere52(g,buffers)
 else if(!buffers.sections)g.computeBoundingSphere()
 return g
}
let bounds46
function cityGroups46(data,material,depth52){
 if(!bounds46){
   const box=new T.BoxGeometry(1,1,1)
   box.computeBoundingSphere()
   bounds46=box.boundingSphere.clone()
   box.dispose()
 }
 const parent=new T.Group(),base=model45(data),v=data.sections
 for(let i=0;i<v.length;i+=6){
   const g=i===0?base:new T.BufferGeometry()
   if(i){
     g.setIndex(base.index)
     for(const [name,attr] of Object.entries(base.attributes))g.setAttribute(name,attr)
   }
   g.setDrawRange(v[i],v[i+1])
   g.boundingSphere=bounds46.clone()
   g.boundingSphere.center.set(v[i+2],v[i+3],v[i+4])
   g.boundingSphere.radius=v[i+5]
   const part=new T.Mesh(g,material)
   part.receiveShadow=true
   part.castShadow=true
   if(depth52){
     // The same front faces and transform write depth before any costly
     // facade shading. Reuse the exact draw range, even at district seams.
     const occluder=new T.Mesh(g,depth52)
     occluder.renderOrder=-15
     occluder.name='Facade depth'
     part.add(occluder)
   }
   parent.add(part)
 }
 return parent
}
function painted45(result,night,corners,sky,c){
 const texture=new T.CanvasTexture(result.bitmap)
 texture.flipY=false
 texture.colorSpace=T.SRGBColorSpace
 texture.anisotropy=2
 texture.needsUpdate=true
 const mat=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,
   // The painted ground already sits 9 cm above the terrain. A slope
   // bias of one pixel could lift it above the 24 cm road deck at a
   // shallow angle, particularly in landscape on a small phone.
   polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:-1,side:T.DoubleSide})
 mat.forceSinglePass=true
 const detail=night?null:detail47()
 if(detail)mat.defines={...mat.defines,FA_NEAR47:1}
 const mask49=sky&&chart49(result.water,corners)
 if(mask49){
   mat.defines={...mat.defines,FA_CHART49:1}
   mat.addEventListener('dispose',()=>mask49.dispose())
 }
 mat.onBeforeCompile=s=>{
   if(detail)s.uniforms.plates47={value:detail}
   const decl='varying vec2 plot47;\n'
   s.vertexShader=decl+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nplot47=position.xz;')
   s.fragmentShader=decl+sample47+s.fragmentShader.replace('#include <map_fragment>',`
    if(any(lessThan(vMapUv,vec2(0.))) || any(greaterThan(vMapUv,vec2(1.)))) discard;
    float range47=1./gl_FragCoord.w;
    if(range47>=4920.)discard;
    #include <map_fragment>
    diffuseColor.a*=1.-smoothstep(2270.,4920.,range47);
    #ifdef FA_NEAR47
      if(available47()){
        float brightness47=dot(diffuseColor.rgb,vec3(.21,.72,.07));
        diffuseColor.rgb*=1.-.54*smoothstep(.205,.63,brightness47)*smoothstep(.58,.95,diffuseColor.a);
        // Texture aggregate in metres. Keep the original photographed
        // features, shoreline and shadows, even at shallow viewing angles.
        vec2 p47=mat2(.072,.032,-.032,.072)*plot47;
        float spread47=max(length(dFdx(p47)),length(dFdy(p47)));
        if(range47<595.&&diffuseColor.a>.04){
          vec3 stone47=fetch47(p47,vec2(0.),spread47);
          float green47=diffuseColor.g-diffuseColor.r;
          float scale47=(1.-smoothstep(180.,595.,range47))*(1.-smoothstep(.021,.09,green47));
          float grit47=clamp((dot(stone47,vec3(.24,.59,.17))-.095)*4.2,-.23,.19);
          diffuseColor.rgb*=1.+grit47*scale47;
        }
      }
    #endif
   `)
 }
 if(mask49)shadeChart49(mat,sky,mask49,c)
 const roads=new T.Mesh(model45(result.street),mat)
 roads.name='Mapped streets '+result.key
 roads.renderOrder=-6
 return roads
}
function clear45(scene,entry){
 if(entry?.extra){scene.remove(entry.extra);entry.extra.geometry.dispose()}
 if(entry?.city){scene.remove(entry.city);for(const part of entry.city.children)part.geometry.dispose()}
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
       if(Math.max(from.x,to.x)<l-100||Math.min(from.x,to.x)>r+100||Math.max(from.z,to.z)<b-100||Math.min(from.z,to.z)>t+100)continue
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
export function run52(iterator,deadline){
 do{
   const step=iterator.next()
   if(step.done)return true
   if(step.value==='frame')return false
 }while(performance.now()<deadline)
 return false
}
export function streaming45(c,scene,preset,engine){
 const m=c.geo
 if(!m?.twin44||c.carrier||c.hudson||c.sector===1||typeof Worker==='undefined')return null
 const phone=preset==='eco'||matchMedia('(pointer:coarse)').matches||(navigator.deviceMemory||8)<=4
 const online=!!c.online45
 const frame=frame45(m),clip=polygon45(m),active=new Map(),bad=new Map()
 const lookAhead50=arrival50(c)&&!online&&!navigator.connection?.saveData
 const relief=district48(c,phone)
 const metro=scene.userData.metro45=metroSurface45(c,frame,relief.sheet)
 const runways=[[c.a.rwy,0,0,0,c.a.len,width44(c.a)],...m.others]
 const strip=corners45(-95,-160,95,c.a.len+100)
 const shadows=shadowSlopes37(c)
 const existing=[]
 for(const list of [m.osm.buildings,m.detail38.buildings])
   for(const row of list)if(!(row[3]?.id||row[6]?.id))existing.push(bounds44(row[2]))
 const material=scene.getObjectByName('Mapped city '+m.id)?.material
 const shared=material||mappedMaterial41(c,scene.environment)
 // At native 4K, hidden wall fragments cost more than resubmitting the
 // existing indices. Keep the single-pass path on small/tiled GPUs.
 const depth52=!phone&&preset==='uhd'?new T.MeshBasicMaterial({colorWrite:false,fog:false}):null
 const stats={count:0,roads:0,tiles:0,failed:0,infill:0,canopies:0}
 const collision=rollingIndex45(active)
 const town=neighbourhood46(c,scene,phone,active)
 let revision=0,previous=0,elapsed=0,frames=0,headroom=1,recover=0
 let worker,dead=false,job,pending=[],last,ready,timeout,warmTarget53=4
 const finish=()=>{ready?.();ready=null;clearTimeout(timeout)}
 function remove(key){
   const row=active.get(key)
   clear45(scene,row)
   active.delete(key);revision++
   stats.infill-=row.infill;stats.canopies-=row.canopies
   stats.count-=row.count;stats.roads-=row.roads;stats.tiles=active.size
 }
 function advance(f,force=false){
   if(dead||document.hidden||f.done&&!force)return
   const turn=Math.round((f.heading||0)/22)
   if(!force&&last&&Math.hypot(last.x-f.x,last.z-f.z)<270&&last.turn===turn)return
   last={x:f.x,z:f.z,turn,bearing:(f.heading||0)*Math.PI/180}
   metro.update(f)
   m.stream45=collision
   m.stats45=stats
   pending=wanted45(frame,f,clip,phone,online)
   if(lookAhead50){
     // Keep the near requests queued if the cursor moves while a
     // slow worker is still baking the initial approach.
     pending=approachTiles50(pending,frame,f,clip,phone,true,c.leh50==='survey'?survey54:undefined)
     if(force&&!inFlight)warmTarget53=pending.length
   }
   for(const key of active.keys())if(!pending.some(t=>t.key===key))remove(key)
   pump()
 }
 // A tile stays private until all colliders and visual resources are ready.
 // During the loading screen use timers, then share one CPU budget with
 // street instances inside the existing render tick. No extra animation loop.
 let task=null,timer=null,inFlight=false
 function activate(next){
   task=next
   wake()
 }
 function wake(){
   if(!inFlight&&!dead&&task&&timer===null&&!document.hidden)timer=setTimeout(()=>{
     timer=null
     if(!inFlight)advanceTask(performance.now()+4)
   },0)
 }
 function advanceTask(deadline){
   if(dead||!task||document.hidden)return
   const work=task
   let error,done
   try{
     if(!pending.some(t=>t.key===job.key)){
       work.task.return()
       done=true
     }else done=run52(work.task,deadline)
   }catch(e){error=e;done=true}
   if(!done){wake();return}
   task=null
   if(error){
     stats.failed++
     bad.set(job.key,Date.now()+30000)
     if(bad.size>48)bad.delete(bad.keys().next().value)
     console.warn('Unable to render map district',error)
   }
   if(!work.posted){
     job=null
     setTimeout(pump,inFlight?12:0)
   }
 }
 function receive({data:result}){
   const current=job
   if(!current||dead||result.key!==current.key||task){
     result.bitmap?.close?.()
     return
   }
   const work={task:install(result,current)}
   // A generator cancelled before its first next() cannot run finally.
   // Enter the cleanup scope now, then leave all CPU work to the scheduler.
   work.task.next()
   activate(work)
 }
 function* install(result,current){
   const row={}
   let committed=false
   try{
     yield
     if(result.error)throw Error(result.error)
     const index=obstacles()
     let ceiling=yield* index52(result,index)
     let infill=0,canopies=0
     if(result.district48){
       const d=result.district48
       ceiling=Math.max(ceiling,yield* registerSteps52(d,index))
       infill=d.metrics[0];canopies=d.metrics[1]
       row.extra=makeDistrict48(d,relief.material,result.key)
     }
     yield
     const count=(result.count52??result.obstacles.length)+infill
     const detail=blocks52(result)
     yield
     if(result.geometry){
       row.city=cityGroups46(result.geometry,shared,depth52)
       row.city.name='OpenStreetMap '+result.key
       row.city.receiveShadow=true
     }
     yield
     if(result.street&&result.bitmap)
       row.ground=painted45(result,c.time==='Night',current.corners,scene.userData.waterSky49,c)
     yield
     // A bitmap upload can be expensive on mobile. The renderer will
     // normally do this in the same draw as all the building buffers.
     // Stage forward tiles separately and include off-screen sections of
     // the planned bend before it scrolls into view. At startup the same
     // yield returns control to the loading screen between GPU uploads.
     const warm=lookAhead50||current.near||current.priority<2600
     if(row.ground&&warm&&typeof engine?.initTexture==='function'){
       // If the startup deadline expired during a worker job, isolate
       // large uploads from both CPU assembly and visible geometry.
       if(inFlight)yield 'frame'
       try{
         if(!engine.getContext?.()?.isContextLost?.())engine.initTexture(row.ground.material.map)
       }catch{
         // Embedded contexts can decline the early upload. Retry at draw.
         row.ground.material.map.needsUpdate=true
       }
       yield 'frame'
     }
     if(active.has(result.key))remove(result.key)
     if(row.city)scene.add(row.city)
     if(row.ground)scene.add(row.ground)
     if(row.extra)scene.add(row.extra)
     revision++
     active.set(result.key,{...row,index,infill,canopies,ceiling,count,detail,near:current.near,roads:result.roads,water:result.water,
        clip,strip,corners:current.corners,bounds:bounds44(current.corners),outer:current.outer})
     committed=true
     stats.infill+=infill;stats.canopies+=canopies
     stats.count+=count
     stats.roads+=result.roads
     stats.tiles=active.size
     if(stats.tiles>=warmTarget53)finish()
   }finally{
     if(!committed)clear45(scene,row)
     if(!row.ground)result.bitmap?.close?.()
   }
 }
 function pump(){
   if(dead||job||document.hidden)return
   job=pending.find(t=>(!active.has(t.key)||t.near&&!active.get(t.key).near)&&!(bad.get(t.key)>Date.now()))
   if(!job){finish();return}
   if(!worker){
     try{
       worker=new Worker(new URL('./cityWorker45.js',import.meta.url),{type:'module',name:'Final Arc map'})
       worker.onmessage=receive
       worker.onerror=()=>{stats.failed++;worker.terminate();dead=true;finish()}
     }catch{stats.failed++;dead=true;finish();return}
   }
   const work={}
   work.task=prepare(work)
   activate(work)
 }
 function* prepare(work){
   const {corners,near}=job
   const [l,b,r,t]=bounds44(corners)
   const route=!!c.route?.sample&&c.route.length>41000
   const limit=route?15360:7680
   const outer=job.outer=l>=limit||r<=-limit||b>=limit||t<=-limit
   const grid=yield* surfaceSteps52(m,corners,outer,route)
   const options={night:c.time==='Night',dusk:c.time==='Dusk'||c.time==='Dawn',phone,outer,photo:outer&&metro.beneath(corners),
    seed:c.a.len,shadowX:shadows.east,shadowZ:shadows.forward,
    dry:c.a.type==='desert'?1:['HYD','AMD','SAN','JAI','LAX','SFO'].includes(c.a.id)?.75:.25,
    size:phone?(near?768:512):(near?1536:1024)}
   const retained=existing.filter(o=>o[0]<=r&&o[2]>=l&&o[1]<=t&&o[3]>=b)
   const origin=metro.view?.origin
   const map46=origin&&Math.hypot((l+r)/2-origin[0],(b+t)/2-origin[1])<6800?metro.view:null
   if(map46&&near&&phone&&preset!=='eco')options.size=1024
   const bearing=last.bearing
   worker.postMessage({...job,precise53:!!depth52,packed52:true,relief48:preset!=='eco'&&(outer||!!c.city45),city47:!!c.city45,dirX:Math.sin(bearing),dirZ:Math.cos(bearing),online,id:m.id,frame,grid,clip,strip,runways,phone,map46,lite46:!!navigator.connection?.saveData,
     fx:last.x,fz:last.z,existing:retained,options},[grid.y.buffer])
   work.posted=true
 }
 function resume(){if(!document.hidden&&last){wake();pump()}}
 document.addEventListener('visibilitychange',resume)
 return {
   advance,stats,
   view46(f,camera,quality){
     // Adapt optional geometry before dropping the resolution of the
     // game. Use real frame time so fast-forward and replay stay stable.
     if(phone&&preset==='auto'){
       const now=performance.now(),dt=now-previous
       previous=now
       if(dt>0&&dt<100){
         elapsed+=dt
         if(++frames>=36){
           const mean=elapsed/frames
           if(mean>18.1)headroom=Math.max(.76,headroom-.12)
           recover=mean<17.15?recover+1:0
           if(recover>=6){headroom=Math.min(1,headroom+.12);recover=0}
           frames=elapsed=0
         }
       }
     }
     const detail=Math.min(quality,headroom)
     const deadline=performance.now()+(phone?.95:1.06)
     if(task)advanceTask(deadline-.39)
     town.refresh(f,camera,detail,revision,inFlight?deadline:Infinity)
     inFlight=true
     const close=(f.clearance??f.h)<410 && detail>.76 && c.time!=='Night'
     for(const row of active.values())if(row.city)for(const part of row.city.children){
       const {center,radius}=part.geometry.boundingSphere
       part.castShadow=close&&Math.hypot(f.x-center.x,f.z+center.z)<radius+610
     }
     // Keep every solid outline and its collider even under GPU pressure.
     // Only the optional, distant treetops can be trimmed in place.
     const foliage49=relief.fade49(detail)
     for(const row of active.values())if(row.extra){
       const {wallElements,allElements}=row.extra.userData
       const count=foliage49?allElements:wallElements
       if(row.extra.geometry.drawRange.count!==count)row.extra.geometry.setDrawRange(0,count)
     }
     const v=town.instances
     stats.trees=v.oak.count+v.duct.count
     stats.roads3D=v.avenue.count+v.bridge.count
     stats.cars=v.cars.count
     stats.rooftops=v.roofs.count+v.tanks.count+v.trellis.count+v.panels.count
   },
   async start(f){
     inFlight=false
     wake()
     town.prepare()
     // At the valley entry the city lies just outside the normal load
     // radius. Move its 1536 px texture upload ahead of the timed turn.
     if(c.city45)await metro.prepare(f)
     const mosaic=lookAhead50?metro.prepare(path50(-4700)):null
     advance(f,true)
     if(mosaic)await mosaic
     // job can be empty during the hand-off between two consecutive
     // districts. Use the pending list to distinguish that from completion.
     if((!c.city45&&!lookAhead50)||stats.tiles>=warmTarget53||dead||
        !pending.some(t=>!active.has(t.key)&&!(bad.get(t.key)>Date.now())))return
     return new Promise(resolve=>{ready=resolve;timeout=setTimeout(finish,lookAhead50?850:6700)})
   },
   dispose(){
     dead=true;finish()
     clearTimeout(timer);task?.task.return();task=null
     document.removeEventListener('visibilitychange',resume)
     worker?.terminate()
     metro.dispose()
     delete scene.userData.metro45
     for(const key of active.keys())remove(key)
     relief.dispose()
     depth52?.dispose()
     if(!material)shared.dispose()
     if(m.stream45===collision){delete m.stream45;delete m.stats45}
   }
 }
}
