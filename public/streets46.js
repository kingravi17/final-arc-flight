import {routes46,vehicle46} from './traffic46.js'
import * as T from './three.js'
import {blockData46,cells46} from './blocks46.js'

// Reusable geometry with baked ambient and surface colour. The prototypes
// are single draws even when many balconies, roofs and trees are in view.
function prototype46(type){
  const v=[],tint=[],idx=[]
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
    panel([a,y,c],[b,y,c],[b,y,e],[a,y,e],color,.35)
  }
  function oval(x,y,z,w,h,d,leaf,n=7){
    const base=v.length/3
    for(let i=0;i<3;i++)for(let j=0;j<n;j++){
      const angle=j*Math.PI*2/n+.29*i
      const f=i===2?.44:i===0?.69:1
      const r=f*(.94+.132*Math.cos(j*89+i*19))
      point(x+w*r*Math.cos(angle),y+h*([.12,.48,.88][i]+.064*Math.sin(j*99+i)),z+d*r*Math.sin(angle),leaf,(.39+i*.37)*(.88+.21*Math.sin(j*117.93)))
    }
    const top=v.length/3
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
    slab(0,-.06,0,.082,.65,.082,[.125,.08,.052])
    oval(0,.24,0,.47,.76,.49,[.099,.19,.049],tall?5:7)
    if(!tall){
      oval(.25,.25,.03,.29,.56,.34,[.138,.218,.071],5)
      oval(-.19,.34,-.16,.33,.57,.28,[.065,.16,.041],5)
    }
  }else if(type==='avenue'||type==='bridge'){
    const over=type==='bridge'
    slab(0,over?-1.8:-.45,0,1,over?2.04:.69,1,[.132,.132,.127])
    for(const s of [-1,1]){
      slab(0,.23,.47*s,1,.16,.065,[.42,.404,.356])
      slab(0,.26,.385*s,1,0,.017,ivory,true)
      if(over){
        slab(0,.39,.49*s,1,.73,.02,steel)
        slab(s*.27,-6,0,.035,4.33,.27,[.235,.25,.243])
      }
    }
    for(let i=0;i<4;i++)slab((i-1.5)*.25,.27,0,.136,0,.02,[.86,.77,.49],true)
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
  }else if(type==='roofs'){
    slab(0,0,0,1,.26,1,steel)
    slab(-.2,.25,.02,.44,.61,.78,[.57,.57,.54])
    slab(.195,.25,.19,.28,.38,.39,ivory)
    slab(.195,.25,-.24,.28,.38,.39,ivory)
    for(const z of [-.24,.19])slab(.195,.64,z,.19,.014,.29,shadow,true)
    for(let j=0;j<4;j++)slab(-.2,.87,(j-1.5)*.16,.326,.014,.114,[.18,.22,.24],true)
  }else if(type==='panels'){
    for(let i=0;i<3;i++){
      const z=.31*(i-1)
      slab(0,.0,z,1,.24,.267,steel)
      panel([-.47,.61,z-.126],[-.47,.25,z+.126],[.47,.25,z+.126],[.47,.61,z-.126],[.066,.134,.23],1)
      for(let j=-2;j<=2;j++)slab(.18*j,.45,z,.018,.035,.22,ivory,true)
    }
  }else if(type==='gallery'){
    slab(0,0,-.48,1,.16,1,ivory)
    slab(0,.16,-.94,1,.58,.09,glass)
    slab(0,.74,-.94,1,.09,.12,ivory)
    slab(-.46,.16,-.43,.06,.67,.92,ivory)
    slab(.46,.16,-.43,.06,.67,.92,ivory)
  }else if(type==='piers'){
    slab(0,0,-.45,.64,1,.93,[.69,.68,.61])
    slab(.36,0,-.62,.19,1,.49,steel)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(v,3))
  g.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
// Near detail only. Masks are assigned in model space, so the texture
// remains attached when the camera moves or the district changes.
function surface46(type,lit){
  const mat=new T.MeshLambertMaterial({vertexColors:true})
  const tree=type==='oak'||type==='duct',lane=type==='avenue'||type==='bridge'
  const car=type==='cars'
  mat.customProgramCacheKey=()=>type+Number(lit)
  mat.onBeforeCompile=shader=>{
    const prefix='varying vec3 uvStreet;\nvarying vec4 lamp46;\n'
    shader.vertexShader=prefix+shader.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
      uvStreet=position;
      lamp46=vec4(0.,0.,0.,1.);
      ${car?`
        vColor.b=color.b*floor(instanceColor.b)/255.;
        lamp46.a=fract(instanceColor.b)*2.;
      `:''}
      if(color.r>1.01){
        vColor.rgb=color.g<.25?vec3(.8,.026,.01):vec3(.89,.81,.68);
        ${lit?'lamp46.rgb=color.g<.25?vec3(3.2,.025,.01):vec3(3.5,2.51,1.35);':''}
      }`)
    shader.fragmentShader=prefix+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      ${car?`if(lamp46.a<.999 && fract(dot(gl_FragCoord.xy,vec2(.75488,.56984)))>lamp46.a)discard;`:''}
      ${tree?`
        if(uvStreet.y>.235){
          vec3 cell46=fract(floor(uvStreet*17.)*vec3(.1031,.103,.0973));
          cell46+=dot(cell46,cell46.yzx+33.33);
          float crown46=fract((cell46.x+cell46.y)*cell46.z);
          float close46=1.-smoothstep(140.,485.,1./gl_FragCoord.w);
          float leaf46=sin(uvStreet.x*31.+uvStreet.y*23.)*cos(uvStreet.y*22.-uvStreet.z*21.);
          diffuseColor.rgb*=1.+(.27*leaf46+.74*(crown46-.5))*close46;
          if(crown46<.12*close46&&uvStreet.y>.46)discard;
        }`:''}
      ${lane?`
        float tracks46=abs(abs(uvStreet.z)-.207);
        float pavement46=smoothstep(.01,.032,abs(tracks46-.086));
        float mottling46=sin(uvStreet.x*48.+3.6*uvStreet.z)*sin(uvStreet.z*21.-uvStreet.x*14.);
        float edge46=smoothstep(.296,.401,abs(uvStreet.z));
        diffuseColor.rgb*=(.78+.22*pavement46+.063*mottling46)*(1.-.23*edge46);
        float repair46=1.-smoothstep(0.,.006,abs(fract(uvStreet.x*3.45+.4+.017*sin(uvStreet.z*19.))-.5));
        diffuseColor.rgb*=1.-.13*repair46;
        ${lit?`float glow46=max(0.,1.-dot(uvStreet.xz*vec2(4.,1.),uvStreet.xz*vec2(4.,1.)));
         diffuseColor.rgb+=vec3(.34,.212,.093)*glow46*glow46;`:''}`:''}`)
    .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=lamp46.rgb;')
  }
  return mat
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
export function neighbourhood46(c,scene,phone,active){
  const m=c.geo,night=c.time==='Night'
  const limits={oak:phone?320:1080,duct:phone?860:2200,avenue:phone?520:1200,bridge:84,
    cars:phone?54:130,roofs:phone?340:760,panels:phone?180:420,gallery:phone?370:930,piers:phone?450:1050}
  limits.lamps=phone?135:330
  const material=new T.MeshLambertMaterial({vertexColors:true})
  const instances={}
  const matrix=new T.Matrix4(),color=new T.Color()
  for(const [name,max] of Object.entries(limits)){
    const object=instances[name]=new T.InstancedMesh(prototype46(name),
      ['oak','duct','cars','avenue','bridge','lamps'].includes(name)?surface46(name,c.time!=='Day'):material,max)
    object.name='Street · '+name
    object.frustumCulled=false;object.count=0;object.visible=false
    object.receiveShadow=true
    object.userData.caster46=!night&&['oak','piers','roofs','gallery','cars','bridge','lamps'].includes(name)
    object.castShadow=false
    object.setColorAt(0,color)
    scene.add(object)
  }
  function put(key,x,z,y,cs,sn,w,h,d,r=1,g=r,b=r,slope=0){
    const mesh=instances[key]
    if(mesh.count>=limits[key])return
    const k=mesh.count++
    matrix.set(cs*w,0,sn*d,x, slope*w,h,0,y, -sn*w,0,cs*d,-z, 0,0,0,1)
    mesh.setMatrixAt(k,matrix)
    mesh.setColorAt(k,color.setRGB(r,g,b))
    return true
  }
  function send(key){
    const mesh=instances[key]
    mesh.visible=mesh.count>0
    if(mesh.visible){
      for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,mesh.count*attr.itemSize)
        attr.needsUpdate=true
      }
    }
  }
  const paint=[[1,.99,.96],[.06,.09,.14],[.53,.54,.55],[.41,.046,.024],[.18,.26,.36],[.19,.202,.211],[.92,.64,.09]]
  let eye,lastT=-100,lanes=[],tileRevision=-1,local,capacity=-1
  function traffic(f){
    instances.cars.count=0
    for(const lane of lanes)vehicle46(lane,f.t,paint,put)
    send('cars')
  }
  function refresh(f,camera,quality,revision){
    const e=camera.matrixWorld.elements
    const x=e[12],z=-e[14],fx=-e[8],fz=e[10]
    const pressure=quality<.8?0:quality<.96?1:2
    const fraction=phone?[.48,.7,1][pressure]:[.63,.84,1][pressure]
    const room=key=>Math.ceil(limits[key]*fraction)
    const shadows=quality>.85&&(f.clearance??f.h)<(phone?165:280)
    if(!eye||Math.hypot(x-eye.x,z-eye.z)>48||Math.abs(fx-eye.fx)+Math.abs(fz-eye.fz)>.21||
       Math.abs(f.t-lastT)>1.55||tileRevision!==revision||capacity!==pressure||eye.shadows!==shadows){
      lastT=f.t;eye={x,z,fx,fz,shadows};tileRevision=revision;capacity=pressure
      const radius=(phone?1270:1740)*[.59,.79,1][pressure]
      const candidates=[]
      function gather(set){
        if(!set)return
        for(const cell of set.cells.values()){
          if(!inView46(cell.x,cell.z,eye,radius+155,300))continue
          const side=(cell.x-x)*e[0]-(cell.z-z)*e[2]
          const front=(cell.x-x)*fx+(cell.z-z)*fz
          const margin=179+Math.abs(e[1])*240
          if(Math.abs(side)>(Math.max(0,front)+Math.max(50,f.clearance??f.h)*.58)/camera.projectionMatrix.elements[0]+margin)continue
          const dist=Math.hypot(cell.x-x,cell.z-z)
          candidates.push({cell,a:set.arrays,dist})
        }
      }
      for(const entry of active.values())gather(entry.detail)
      if(Math.max(Math.abs(x),Math.abs(z))<9500){
        if(!local){
          const site=blockData46(scene.userData.plots46||[],m.osm.roads,m.altitude,
            (x,z)=>Math.abs(x)<115&&z>-330&&z<c.a.len+180,[],m)
          site.trees=planted46(scene.userData.crowns46)
          delete scene.userData.crowns46
          local=cells46(site)
        }
        gather(local)
      }
      candidates.sort((a,b)=>a.dist-b.dist)
      for(const o of Object.values(instances)){
        o.count=0
        o.castShadow=shadows&&o.userData.caster46&&(!phone||o===instances.oak||o===instances.bridge||o===instances.roofs||o===instances.cars)
      }
      const segments=[]
      const lanesLimit=room('avenue'),treesLimit=room('duct'),largeTrees=room('oak')
      const carsLimit=room('cars'),lampsLimit=room('lamps')
      const roofLimit=room('roofs'),galleryLimit=room('gallery'),pierLimit=room('piers')
      for(const {cell,a,dist} of candidates){
        if(dist<radius){
          const trees=a.trees
          for(const i of cell.trees){
            if(trees[i+8]&&dist>radius*.51)break
            const s=trees[i+7],close=dist<radius*.48&&instances.oak.count<largeTrees
            put(close?'oak':'duct',trees[i],trees[i+1],trees[i+2],trees[i+3],trees[i+4],
              trees[i+5],trees[i+6],trees[i+5],.36+.64*s,.55+.48*s,.67+.28*s)
            if(instances.duct.count>=treesLimit)break
          }
          const roads=a.roads
          for(const i of cell.roads){
            if(instances.avenue.count>=lanesLimit&&!roads[i+8]||dist>radius*.72&&roads[i+6]<8)continue
            const bridge=roads[i+8]>0
            if(!put(bridge?'bridge':'avenue',roads[i],roads[i+1],roads[i+2],roads[i+3],roads[i+4],
              roads[i+5]+.58,1,roads[i+6],.94,.97,1,roads[i+7]))continue
            if(roads[i+5]>9&&roads[i+6]>5&&segments.length<carsLimit*6&&dist<900)segments.push([roads,i])
            if(instances.lamps.count<lampsLimit&&roads[i+5]>26&&roads[i+6]>=7&&dist<radius*.78){
              const edge=roads[i+6]*.458,cs=roads[i+3],sn=roads[i+4]
              put('lamps',roads[i]-sn*edge,roads[i+1]+cs*edge,roads[i+2],cs,sn,1,1,1)
            }
            if(instances.avenue.count>=lanesLimit)break
          }
        }
        const plots=a.plots
        for(const i of cell.plots){
          const X=plots[i],Z=plots[i+1],top=plots[i+2],cs=plots[i+3],sn=plots[i+4],
            width=plots[i+5],high=plots[i+6],seed=plots[i+7]
          if(!plots[i+8]){
            if(instances.roofs.count>=roofLimit)continue
            if(dist>radius*.7&&high<17)continue
            put(seed>.63?'panels':'roofs',X,Z,top-.06,cs,sn,width*1.26,Math.min(2.4,high*.14),width, .73+seed*.23)
          }else if(high>13&&width>8&&dist<radius*.72){
            const count=Math.min(7,Math.floor(width/4.5))
            if(high>42||seed>.61){
              for(let j=0;j<count&&instances.piers.count<pierLimit;j++){
                const run=(j+.5-count*.5)*width/count
                put('piers',X+cs*run,Z+sn*run,top-high,cs,sn,.54+seed*.48,high,.62,.82+.18*seed)
              }
            }else{
              const floors=Math.min(10,Math.floor(high/3.4))
              for(let k=1;k<floors&&instances.gallery.count<galleryLimit;k++){
                const run=(seed-.5)*.35*width
                put('gallery',X+cs*run,Z+sn*run,top-high+k*high/floors,cs,sn,Math.min(9.,width*.58),1.28,1.67)
              }
            }
          }
          if(instances.roofs.count>=roofLimit&&instances.piers.count>=pierLimit)break
        }
      }
      lanes=routes46(segments,carsLimit)
      for(const key of Object.keys(instances))if(key!=='cars')send(key)
    }
    traffic(f)
  }
  return {refresh,instances}
}
