import {streetMaterial47} from './streetLook47.js'
import {roof50,furnish50} from './roof50.js'
import {detailMesh47} from './detailMesh47.js'
import {routesSteps52,vehicle46} from './traffic46.js'
import * as T from './three.js'
import {blockData46,cells46} from './blocks46.js'

// Reusable geometry with baked ambient and surface colour. The prototypes
// are single draws even when many balconies, roofs and trees are in view.
function prototype46(type){
  const v=[],tint=[],idx=[],crown=[]
  function point(x,y,z,rgb,k=1){v.push(x,y,z);tint.push(rgb[0]*k,rgb[1]*k,rgb[2]*k)}
  function panel(a,b,c,d,color,k){
    const s=v.length/3
    for(const p of [a,b,c,d])point(...p,color,k)
    idx.push(s,s+1,s+2,s,s+2,s+3)
  }
  const ivory=[.74,.71,.63],shadow=[.034,.043,.055],glass=[.075,.17,.23],steel=[.32,.35,.37]
  function slab(x,y,z,w,h,d,color,cap=false){
    const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,f=y+h
    panel([a,f,c],[a,f,e],[b,f,e],[b,f,c],color,1)
    if(cap)return
    panel([a,y,e],[b,y,e],[b,f,e],[a,f,e],color,.84)
    panel([b,y,c],[a,y,c],[a,f,c],[b,f,c],color,.84)
    panel([a,y,c],[a,y,e],[a,f,e],[a,f,c],color,.74)
    panel([b,y,e],[b,y,c],[b,f,c],[b,f,e],color,.74)
    if(!['roofs','panels','tanks'].includes(type))panel([a,y,c],[b,y,c],[b,y,e],[a,y,e],color,.35)
  }
  // Spend the old box trunk's twelve triangles on tapered, branching
  // wood. Embedded ends need no caps. The distant trunk uses just six.
  function trunk50(near){
    const bark=[.108,.07,.042],sap=[.155,.107,.064]
    function tip(x,y,z,r,j){
      const a=.19+j*Math.PI*2/3
      return [x+Math.cos(a)*r,y,z+Math.sin(a)*r]
    }
    for(let j=0;j<3;j++){
      const b=k=>tip(0,-.06,0,.048,k),t=k=>tip(.027,.57,-.013,.023,k)
      panel(b(j),t(j),t(j+1),b(j+1),bark,.69+j*.14)
    }
    if(!near)return
    for(const side of [-1,1]){
      const base=v.length/3
      for(let j=0;j<3;j++)point(...tip(.012,.228+.043*side,-.005,.028,j),bark,.79)
      point(side*.243,.527,.126*side,sap)
      for(let j=0;j<3;j++)idx.push(base+j,base+3,base+(j+1)%3)
    }
  }
  function oval(x,y,z,w,h,d,leaf,n=7){
    const base=v.length/3
    // Each branch cluster has its own leaf coordinates. Their different
    // axes avoid projecting the same circular texture over the whole tree.
    while(crown.length<base*3)crown.push(0,0,0)
    for(let i=0;i<3;i++)for(let j=0;j<n;j++){
      const angle=j*Math.PI*2/n+.31*i+base*.473
      // A broad, irregular upper whorl keeps a distant crown from
      // reading as a point. Offset each lobe towards its own leader.
      const f=i===2?.68:i===0?.64:1
      const r=f*(.946+.186*Math.cos(j*89+i*19+base))
      const up=[.11,.52,.83][i]+.104*Math.sin(j*99+i+base*.51)
      const drift=.12*up*Math.cos(base+4)
      point(x+w*(r*Math.cos(angle)+drift),y+h*up,z+d*(r*Math.sin(angle)-drift),
        leaf,(.35+i*.395)*(.88+.23*Math.sin(j*117.93+base)))
    }
    const top=v.length/3
    for(let k=base;k<top;k++)crown.push((v[k*3]-x)/w,(v[k*3+1]-y)/h,(v[k*3+2]-z)/d)
    crown.push(0,1,0,0,0,0)
    point(x,y+h,z,leaf,1.32)
    point(x,y,z,leaf,.22)
    for(let j=0;j<n;j++){
      const a=base+j,b=base+(j+1)%n
      for(let i=0;i<2;i++){
        const u=a+n*i,w=b+n*i
        idx.push(u,u+n,w,w,u+n,w+n)
      }
      idx.push(top,b+2*n,a+2*n,top+1,a,b)
    }
  }
  if(type==='oak'||type==='duct'){
    const tall=type==='duct'
    trunk50(!tall)
    oval(.019,tall?.27:.315,-.01,tall?.493:.389,tall?.73:.685,tall?.45:.367,
      [.132,.194,.065],tall?5:6)
    if(!tall){
      oval(.245,.282,.118,.293,.496,.30,[.171,.232,.074],5)
      oval(-.206,.283,-.139,.347,.559,.316,[.075,.142,.058],5)
      oval(-.141,.31,.227,.285,.591,.299,[.144,.188,.049],4)
      oval(.199,.342,-.165,.279,.462,.282,[.116,.175,.059],4)
      // Tilt small sprays out from the solid branches. Leaves are alpha-cut
      // in one shared draw. A missing leaf bake leaves only the solid crown.
      for(let i=0;i<8;i++){
        const theta=i*2.4,dx=Math.sin(theta),dz=Math.cos(theta)
        const y=.38+.37*(.5+.5*Math.sin(i*8.13)),reach=.57-(y-.37)*.383
        const tip=(s,t)=>[dx*(reach-.317*t)+dz*s,y+t*.187,dz*(reach-.317*t)-dx*s]
        panel(tip(-.184,0),tip(.184,0),tip(.184,1),tip(-.184,1),[.14,.21,.069],1)
        crown.push(0,-1,0,1,-1,0,1,-1,1,0,-1,1)
      }
    }
  }else if(type==='avenue'||type==='bridge'){
    const over=type==='bridge'
    // Paint lane dividers in material space. Adjacent stretches share the
    // underlying metre grid, and small roads omit the centre stripes.
    slab(0,over?-1.8:-.45,0,1,over?2.04:.69,1,[.132,.132,.127],!over)
    for(const s of [-1,1]){
      const apron=[.365,.345,.312]
      slab(0,.23,.47*s,1,.16,.065,apron,true)
      const z=.438*s,a=.5*s
      panel([-a,.228,z],[-a,.39,z],[a,.39,z],[a,.228,z],apron,.61)
      if(!over){
        // Stone retaining walls on steep cuts. Terrain hides the buried
        // portion. Close the ends as well so a bank never floats in space.
        const stone=[.18,.163,.138]
        panel([a,-7,a],[a,.39,a],[-a,.39,a],[-a,-7,a],stone,.75)
        panel([a,-7,-a],[a,.238,-a],[a,.238,a],[a,-7,a],stone,.68)
      }
      if(over){
        slab(0,.39,.49*s,1,.73,.02,steel)
        slab(s*.27,-6,0,.035,4.33,.27,[.235,.25,.243])
      }
    }
  }else if(type==='lamps'){
    slab(0,.21,0,.146,6.65,.146,steel)
    slab(0,6.75,.82,.16,.15,1.74,steel)
    slab(0,6.61,1.51,.64,.21,.93,[3,1,.55])
  }else if(type==='cars'){
    slab(0,.09,0,1,.48,1,[.85,.85,.82])
    slab(-.064,.56,0,.56,.28,.91,glass)
    slab(-.07,.83,0,.46,.065,.82,[.86,.86,.82])
    for(const s of [-1,1]){
      slab(.50,.29,.345*s,.013,.13,.21,[3,1,.79])
      slab(-.50,.265,.35*s,.019,.17,.18,[2,.034,.02])
      for(const j of [-1,1])slab(.31*j,0,s*.481,.135,.3,.09,shadow)
    }
  }else if(type==='roofs'||type==='panels'||type==='tanks'||type==='trellis'){
    roof50(type,slab,panel,(a,b,c,rgb)=>{
      const k=v.length/3
      for(const p of [a,b,c])point(...p,rgb)
      idx.push(k,k+1,k+2)
    })
  }else if(type==='gallery'){
    slab(0,0,-.48,1,.16,1,ivory)
    slab(0,.16,-.94,1,.58,.09,glass)
    slab(0,.74,-.94,1,.09,.12,ivory)
    slab(-.46,.16,-.43,.06,.67,.92,ivory)
    slab(.46,.16,-.43,.06,.67,.92,ivory)
  }else if(type==='piers'){
    slab(0,0,-.45,.64,1,.93,[.69,.68,.61])
    slab(.36,0,-.62,.19,1,.49,steel)
  }else detailMesh47(type,slab,panel)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(v,3))
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  if(crown.length)g.setAttribute('crown47',new T.Float32BufferAttribute(crown,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
export function inView46(x,z,eye,radius,behind=170){
  const dx=x-eye.x,dz=z-eye.z
  return dx*dx+dz*dz<=radius*radius && dx*eye.fx+dz*eye.fz>=-behind
}
// A continuous volume inside each alpha-cut leaf silhouette casts and
// receives light as the camera moves. Preserve the original planting heights.
export function planted46(groups=[]){
  let n=0
  for(const g of groups)n+=g.length
  const out=new Float32Array(9*n)
  let p=0
  for(const group of groups)for(const [x,z,y,w,h,d,,angle=0] of group){
    out[p++]=x;out[p++]=z;out[p++]=y
    out[p++]=Math.cos(angle);out[p++]=Math.sin(angle)
    out[p++]=Math.min(w,d)*.84;out[p++]=h*.935
    out[p++]=.5+.46*Math.sin(x*2.71+z*.246)
    out[p++]=1
  }
  return out
}
// Tree locations survive both a worker's tile promotion and sorting the
// 224 m cells again after a turn. Spend a bounded 12.5% reserve on briefly
// overlapping outgoing silhouettes. No per-tree work between spatial updates.
function foliage49(instances,clock,put){
  const levels=['oak','duct'],layers=[new Map(),new Map()]
  let revision=0,expires=Infinity
  for(const key of levels){
    const mesh=instances[key]
    // The compact Three build exposes InstancedBufferAttribute via the mesh.
    const Attribute=mesh.instanceMatrix.constructor
    mesh.phase49=new Float32Array(mesh.instanceMatrix.count*2)
    mesh.geometry.setAttribute('phase49',new Attribute(new Float32Array(mesh.instanceMatrix.count*2),2))
  }
  function accept(level,trees,i){
    const id=Math.round(trees[i]*8)*33554432+Math.round(trees[i+1]*8)
    const layer=layers[level]
    let t=layer.get(id)
    if(t?.seen===revision)return
    if(!t){
      t={edge:clock.value-(revision===1?1:0),sign:1}
      layer.set(id,t)
    }else if(t.sign<0){
      // Reverse a partial dissolve at its current coverage.
      t.edge=clock.value-Math.max(0,t.edge-clock.value)
      t.sign=1
    }
    t.source=trees;t.i=i;t.seen=revision
    write(level,t)
  }
  function write(level,t){
    const key=levels[level],mesh=instances[key],a=t.source,i=t.i
    const s=a[i+7],w=a[i+5],broad=a[i+8]===1 ? .97 : 1.04+.12*s
    const k=mesh.count*2,p=mesh.phase49
    p[k]=t.edge
    // A complementary screen-door mask for the two LODs preserves coverage.
    p[k+1]=(level+1)*t.sign
    // Independent warm and cool stands. Preserve the same tree tint,
    // footprint and registered height across both levels of detail.
    const hue=(s*17.73)%1
    put(key,a[i],a[i+1],a[i+2],a[i+3],a[i+4],w*broad,a[i+6],w*(1.13-.11*s),
        .51+.49*s+.22*hue,.59+.37*s,.93-.43*hue)
  }
  function* retire(eye,radius,loaded){
    let i=0
    expires=Infinity
    for(let level=0;level<2;level++){
      const mesh=instances[levels[level]],layer=layers[level]
      for(const [id,t] of layer){
        if(!(++i&127))yield
        if(t.seen===revision)continue
        if(t.sign>0){
          t.edge=clock.value+Math.min(1,clock.value-t.edge)
          t.sign=-1
        }
        if(t.edge<=clock.value||mesh.count>=mesh.instanceMatrix.count||
           (!loaded&&t.source[t.i+8]!==1)||
           !inView46(t.source[t.i],t.source[t.i+1],eye,radius+220,160)){
          layer.delete(id)
          continue
        }
        write(level,t)
        expires=Math.min(expires,t.edge)
      }
    }
  }
  return {accept,retire,begin(){revision++},expired:()=>clock.value>=expires}
}
export function neighbourhood46(c,scene,phone,active){
  const m=c.geo,night=c.time==='Night'
  const limits={oak:phone?320:1080,duct:phone?860:2200,avenue:phone?520:1200,bridge:84,
    cars:phone?54:130,roofs:phone?340:760,panels:phone?180:420,gallery:phone?370:930,piers:phone?450:1050}
  limits.lamps=phone?114:330
  limits.tanks=phone?96:230
  limits.trellis=phone?44:120
  limits.awning=phone?88:260
  limits.fins=phone?77:160
  const material=new T.MeshLambertMaterial({vertexColors:true})
  const instances={},live={},clock={value:0},origin49=performance.now()
  const color=new T.Color()
  for(const [name,max] of Object.entries(limits)){
    const foliage=name==='oak'||name==='duct'
    const object=live[name]=new T.InstancedMesh(prototype46(name),
      ['oak','duct','cars','avenue','bridge','lamps'].includes(name)?streetMaterial47(name,c,clock):material,foliage?Math.ceil(max*1.125):max)
    object.name='Street · '+name
    object.frustumCulled=false;object.count=0;object.visible=false
    object.receiveShadow=true
    object.userData.caster46=!night&&['oak','piers','roofs','panels','gallery','cars','bridge','lamps','fins','tanks','trellis','awning'].includes(name)
    object.castShadow=false
    object.setColorAt(0,color)
    instances[name]=name==='cars'?object:{
      geometry:object.geometry,userData:object.userData,count:0,
      instanceMatrix:object.instanceMatrix.clone(),instanceColor:object.instanceColor.clone(),
    }
    scene.add(object)
  }
  // Build into CPU staging arrays. Keep the displayed matrices, colours
  // and counts untouched until the last slice. Cars still update every
  // render on the previous complete route set while its replacement bakes.
  function put(key,x,z,y,cs,sn,w,h,d,r=1,g=r,b=r,slope=0,across=0){
    const mesh=instances[key]
    if(mesh.count>=mesh.instanceMatrix.count)return
    const k=mesh.count++,i=k*16,p=mesh.instanceMatrix.array
    p[i]=cs*w;p[i+1]=slope*w;p[i+2]=-sn*w;p[i+3]=0
    p[i+4]=0;p[i+5]=h;p[i+6]=0;p[i+7]=0
    p[i+8]=sn*d;p[i+9]=across*d;p[i+10]=cs*d;p[i+11]=0
    p[i+12]=x;p[i+13]=y;p[i+14]=-z;p[i+15]=1
    const rgb=mesh.instanceColor.array
    rgb[k*3]=r;rgb[k*3+1]=g;rgb[k*3+2]=b
    return true
  }
  function send(key){
    const mesh=live[key],next=instances[key]
    mesh.count=next.count
    mesh.castShadow=next.castShadow
    mesh.visible=mesh.count>0
    if(!mesh.visible)return
    function publish(attr,src){
      const n=mesh.count*attr.itemSize
      if(src!==attr.array)attr.array.set(src.subarray(0,n))
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,n)
      attr.needsUpdate=true
    }
    if(next.phase49)publish(mesh.geometry.attributes.phase49,next.phase49)
    publish(mesh.instanceMatrix,next.instanceMatrix.array)
    publish(mesh.instanceColor,next.instanceColor.array)
  }
  const paint=[[1,.99,.96],[.06,.09,.14],[.53,.54,.55],[.41,.046,.024],[.18,.26,.36],[.19,.202,.211],[.92,.64,.09]]
  const vegetation=foliage49(instances,clock,put)
  let eye,lastT=-100,lanes=[],tileRevision=-1,local,capacity=-1
  function traffic(f){
    instances.cars.count=0
    for(const lane of lanes)vehicle46(lane,f.t,paint,put)
    send('cars')
  }
  let assembling
  function prepare(){
    if(local)return
    const site=blockData46(scene.userData.plots46||[],m.osm.roads,m.altitude,
      (x,z)=>Math.abs(x)<115&&z>-330&&z<c.a.len+180,[],m,true)
    site.trees=planted46(scene.userData.crowns46)
    delete scene.userData.crowns46
    local=cells46(site)
  }
  function refresh(f,camera,quality,revision,deadline=Infinity){
    clock.value=(performance.now()-origin49)/560
    const e=camera.matrixWorld.elements
    const x=e[12],z=-e[14],fx=-e[8],fz=e[10]
    const pressure=quality<.8?0:quality<.96?1:2
    const height=f.clearance??f.h
    const shadows=quality>.85&&height<(phone?165:280)
    const moved=eye&&Math.hypot(x-eye.x,z-eye.z)
    const turned=eye&&Math.abs(fx-eye.fx)+Math.abs(fz-eye.fz)
    // A swap of districts invalidates only work in progress. Discard
    // outdated detail on large jumps, but never starve a banking turn.
    if(assembling&&(revision!==tileRevision||moved>620||deadline===Infinity)){
      assembling.return()
      assembling=null
      eye=null
    }
    if(!assembling&&(!eye||vegetation.expired()||moved>48||turned>.21||
       Math.abs(f.t-lastT)>1.55||tileRevision!==revision||capacity!==pressure||eye.shadows!==shadows)){
      lastT=f.t;eye={x,z,fx,fz,shadows};tileRevision=revision;capacity=pressure
      assembling=build(e.slice(),camera.projectionMatrix.elements[0],height,pressure,quality)
    }
    if(assembling){
      do{
        if(assembling.next().done){assembling=null;break}
      }while(performance.now()<deadline)
    }
    traffic(f)
  }
  function* build(e,projection,height,pressure,quality){
      const {x,z,fx,fz,shadows}=eye
      const fraction=phone?[.48,.7,1][pressure]:[.63,.84,1][pressure]
      const room=key=>Math.ceil(limits[key]*fraction)
      let rows=0
      const fullRadius=phone?1270:1740,radius=fullRadius*[.59,.79,1][pressure]
      const candidates=[]
      function* gather(set){
        if(!set)return
        for(const cell of set.cells.values()){
          if(!(++rows&127))yield
          if(!inView46(cell.x,cell.z,eye,radius+155,300))continue
          const side=(cell.x-x)*e[0]-(cell.z-z)*e[2]
          const front=(cell.x-x)*fx+(cell.z-z)*fz
          const margin=179+Math.abs(e[1])*240
          if(Math.abs(side)>(Math.max(0,front)+Math.max(50,height)*.58)/projection+margin)continue
          const dist=Math.hypot(cell.x-x,cell.z-z)
          candidates.push({cell,a:set.arrays,dist})
        }
      }
      for(const entry of active.values())yield* gather(entry.detail)
      if(Math.max(Math.abs(x),Math.abs(z))<9500){
        prepare()
        yield* gather(local)
      }
      candidates.sort((a,b)=>a.dist-b.dist)
      for(const o of Object.values(instances)){
        o.count=0
        o.castShadow=shadows&&o.userData.caster46&&(!phone||o===instances.oak||o===instances.bridge||o===instances.roofs||o===instances.cars||
          quality>.95&&(o===instances.panels||o===instances.tanks||o===instances.trellis))
      }
      const segments=[]
      const lanesLimit=room('avenue'),treesLimit=room('duct'),largeTrees=room('oak')
      const carsLimit=room('cars'),lampsLimit=room('lamps')
      const galleryLimit=room('gallery'),pierLimit=room('piers')
      const furnish=furnish50(put,instances,room,c.a.country==='IN')
      const shops47=room('awning'),fins47=room('fins')
      vegetation.begin()
      for(const {cell,a,dist} of candidates){
        const trees=a.trees
        if(instances.oak.count<largeTrees||instances.duct.count<treesLimit)
          for(const i of cell.trees){
            if(!(++rows&63))yield
            const dx=trees[i]-x,dz=trees[i+1]-z,range2=dx*dx+dz*dz
            // Jitter the individual handoff radii, never the roots. Existing
            // approach trees have cutout branches at all ranges.
            const scale=radius*(.934+.132*trees[i+7]),r2=scale*scale
            if(range2>r2*(trees[i+8]===1 ? .29 : 1))continue
            // Spend the close budget on visible crowns first. A guard
            // band covers banking, shadows and the half-second dissolve.
            const dy=trees[i+2]+.56*trees[i+6]-e[13],forward=dx*fx+dz*fz-dy*e[9]
            if(forward< -95||Math.abs(dx*e[0]+dy*e[1]-dz*e[2])>
              Math.max(0,forward)/projection+135)continue
            const close=range2<r2*.23&&instances.oak.count<largeTrees
            if(!close&&instances.duct.count>=treesLimit)continue
            vegetation.accept(close?0:1,trees,i)
            if(instances.oak.count>=largeTrees&&instances.duct.count>=treesLimit)break
          }
        if(dist<radius){
          const roads=a.roads
          for(const i of cell.roads){
            if(!(++rows&63))yield
            if(instances.avenue.count>=lanesLimit&&!roads[i+8]||dist>radius*.72&&roads[i+6]<8)continue
            const bridge=roads[i+8]>0
            const light=a.roadLight,k=i/3,across=a.crossSlope?.[i/9]||0
            if(!put(bridge?'bridge':'avenue',roads[i],roads[i+1],roads[i+2],roads[i+3],roads[i+4],
              roads[i+5]+.58,1,roads[i+6],light?.[k]||0,light?.[k+1]||0,light?.[k+2]||0,roads[i+7],across))continue
            if(roads[i+5]>9&&roads[i+6]>5&&segments.length<carsLimit*6&&dist<900)segments.push([roads,i,across])
            if(instances.lamps.count<lampsLimit&&roads[i+5]>26&&roads[i+6]>=7&&dist<radius*.78){
              const edge=roads[i+6]*.458,cs=roads[i+3],sn=roads[i+4]
              put('lamps',roads[i]-sn*edge,roads[i+1]+cs*edge,roads[i+2]-across*edge,cs,sn,1,1,1)
            }
            if(instances.avenue.count>=lanesLimit)break
          }
        }
        const plots=a.plots
        for(const i of cell.plots){
            if(!(++rows&63))yield
          const X=plots[i],Z=plots[i+1],top=plots[i+2],cs=plots[i+3],sn=plots[i+4],
            width=plots[i+5],high=plots[i+6],seed=plots[i+7]
          if(!plots[i+8]){
            if(dist>radius*.7&&high<17)continue
            // Cull individual roofs near the camera. A partially visible
            // 224 m cell can otherwise exhaust the budget behind the plane.
            const dx=X-x,dz=Z-z,dy=top-e[13],forward=dx*fx+dz*fz-dy*e[9]
            if(forward< -45||Math.abs(dx*e[0]-dz*e[2]+dy*e[1])>
              Math.max(0,forward)/projection+70)continue
            furnish(X,Z,top,cs,sn,width,high,seed)
          }else if(high>5&&width>6.5&&dist<radius*.7){
            if(seed>.53&&high<22&&dist<radius*.48&&instances.awning.count<shops47){
              const size=Math.min(9.8,width*(.41+.29*seed)),v=(seed-.75)*width*.74
              const color=seed>.91?[.14,.42,.71]:seed>.77?[.58,.15,.086]:seed>.62?[.063,.41,.28]:[.74,.45,.138]
              put('awning',X+cs*v,Z+sn*v,top-high+.13,cs,sn,size,3.55,1.96,...color)
            }
            if(high<8)continue
            const count=Math.min(7,Math.floor(width/4.5))
            if(high>21&&seed<.58&&instances.fins.count<fins47){
              const spacing=width/Math.max(1,Math.floor(width/(5.5+seed*5.)))
              for(let u=spacing*.5;u<width&&instances.fins.count<fins47;u+=spacing){
                const d=u-width*.5
                put('fins',X+cs*d,Z+sn*d,top-high+.25,cs,sn,spacing*.83,high-.29,1.07,.83+seed*.16)
              }
            }else if(high>42||seed>.67){
              for(let j=0;j<count&&instances.piers.count<pierLimit;j++){
                const run=(j+.5-count*.5)*width/count
                put('piers',X+cs*run,Z+sn*run,top-high,cs,sn,.54+seed*.48,high,.62,.82+.18*seed)
              }
            }else{
              const floors=Math.min(10,Math.floor(high/3.18))
              for(let k=1;k<floors&&instances.gallery.count<galleryLimit;k++){
                const run=(seed-.5)*.47*width+(seed>.32&&k%2?.085*width:0)
                put('gallery',X+cs*run,Z+sn*run,top-high+k*high/floors,cs,sn,Math.min(9.,width*(.33+.31*seed)),1.28,1.13+.77*seed)
              }
            }
          }
        }
      }
      // Let the outgoing ring finish its fade even if Auto just cut range.
      yield* vegetation.retire(eye,fullRadius,active.size>0)
      lanes=yield* routesSteps52(segments,carsLimit)
      for(const key of Object.keys(instances))if(key!=='cars')send(key)
  }
  return {refresh,prepare,instances:live}
}
