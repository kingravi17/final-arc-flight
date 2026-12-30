import * as T from './three.js'
import {terrainSource,sourceTier45} from './surface15.js'

// Per-aircraft finish. One map is shared by the shell, fittings and moving
// panels. The procedural PBR layers remain active if the download fails.
export function coat51(c,preset,materials,max=4096){
  if(c?.erosion42===false || !materials.length || typeof Image==='undefined')return
  const tier=sourceTier45()
  if(!tier)return
  let owners=materials.length,texture
  const sample={value:null},ready={value:0}
  const high=tier===2048&&['uhd','balanced'].includes(preset)&&max>=4096
  const sizes=high?[4096,2048,1024]:tier===1024||max<2048||preset==='eco'?[1024]:[2048,1024]
  ;(async()=>{
    for(const n of sizes){
      const image=await terrainSource(n===4096?'alloy51-4':n===1024?'alloy51-1':'alloy51')
      if(!owners)return
      if(!image||image.naturalWidth!==n||image.naturalHeight!==n)continue
      texture=new T.CanvasTexture(image)
      texture.name='Airframe • alloy and tread'
      texture.colorSpace=T.NoColorSpace
      texture.anisotropy=n===1024?2:4
      sample.value=texture
      ready.value=1
      return
    }
  })()
  for(const [material,role] of materials){
    const revoke=()=>{
      material.removeEventListener('dispose',revoke)
      if(!--owners){texture?.dispose();sample.value=null;ready.value=0}
    }
    material.addEventListener('dispose',revoke)
    const bind=s=>{s.uniforms.alloy51=sample;s.uniforms.hasAlloy51=ready}
    if(role==='fighter'){
      bind(material)
      material.fragmentShader=alloyField51+material.fragmentShader.replace(
        'float engineSide42=',`
        float material51=A.z>4.31&&abs(abs(A.x)-.904)<.73 ? 1. : A.y<.8 ? 2. : 0.;
        vec2 local51=abs(N.y)>.66?A.xz:vec2(A.z,A.y+.31*A.x);
        vec2 relief51=finish51(local51,material51);
        base*=1.+relief51.x*.74;
        float engineSide42=`)
        .replace('n=relief42(n,sheet42.b+', 'rough42=clamp(rough42+relief51.y,.13,.94); n=relief42(n,sheet42.b+relief51.x*.55+')
      continue
    }
    const prev=material.onBeforeCompile,key=material.customProgramCacheKey()
    material.customProgramCacheKey=()=>key+':panels51:'+role
    material.onBeforeCompile=function(s,r){
      prev.call(this,s,r)
      bind(s)
      const decl='varying vec3 local51,axis51;\n'
      s.vertexShader=decl+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nlocal51=position;axis51=normal;')
      s.fragmentShader=alloyField51+decl+s.fragmentShader.replace('#include <lights_physical_fragment>',`
        vec3 obj51=local51;
        vec2 st51=abs(axis51.y)>.58?obj51.xz:vec2(obj51.z,obj51.y+.08*obj51.x);
        float kind51=0.;
        ${role==='hull'?`if(obj51.y<6.02)st51=vec2(obj51.z,2.04*atan(obj51.y-4.,abs(obj51.x)+.0001));`:
          role==='structure'?`kind51=arcFinish.x>.87?2.:arcFinish.y>.54?3.:0.;
            vec2 fan51=vec2(abs(obj51.x)-5.78,obj51.y-1.96);
            if(abs(fan51.x)<1.52 && obj51.z<-.56 && obj51.z> -6.02 && obj51.y<3.34){
              st51=vec2(obj51.z,atan(fan51.y,fan51.x)*1.2);
              if(obj51.z> -2.26)kind51=1.;
            }
            if(kind51==2.)st51=obj51.zy;`:''}
        vec2 weather51=finish51(st51,kind51);
        float mask51=${role==='structure'?'smoothstep(.095,.23,arcFinish.x)*(1.-step(.01,arcFinish.z))':'1.'};
        diffuseColor.rgb*=1.+weather51.x*mask51;
        roughnessFactor=clamp(roughnessFactor+weather51.y*mask51,.066,.975);
        #include <lights_physical_fragment>`)
    }
  }
}

// Atlas is sampled in encoded space for pigment contrast only. Keep every
// mip footprint inside its own quadrant, including grazing-angle views.
const alloyField51=`
uniform sampler2D alloy51;
uniform float hasAlloy51;
vec2 finish51(vec2 p,float kind){
  if(hasAlloy51<.5)return vec2(0.);
  vec2 uv=p/(kind==0.?4.16:kind==1.?1.09:kind==2.?.59:1.76);
  float texels=.5*float(textureSize(alloy51,0).x);
  float footprint=max(length(dFdx(uv)),length(dFdy(uv)));
  float lod=clamp(log2(max(1.,footprint*texels*.72)),0.,max(0.,log2(texels)-3.));
  float pad=exp2(ceil(lod))*.68/texels;
  vec2 cell=vec2(mod(kind,2.),1.-floor(kind*.5));
  vec2 at=.5*(cell+clamp(fract(uv),pad,1.-pad));
  vec3 raw=textureLod(alloy51,at,lod).rgb;
  float centre=kind==0.?.863:kind==1.?.49:kind==2.?.183:.6274;
  float value=clamp((dot(raw,vec3(.21,.72,.07))-centre)*1.44,-.29,.19);
  float fade=1.-smoothstep(.095,.42,footprint);
  return vec2(value,-value*.46)*fade;
}
`

// Animate only the vertices owned by a particular actuator. Their immutable
// local rest coordinates make reversals, frame skips and replays reversible.
export function fold51(gear){
  const p=gear.geometry.attributes.position,n=gear.geometry.attributes.normal
  const ref=p.array.slice(),norm=n.array.slice()
  let previous=1
  return setting=>{
    setting=Math.min(1,Math.max(0,setting??1))
    gear.visible=setting>.035
    if(!gear.visible||setting===previous)return
    previous=setting
    const main=(1-setting)*1.55,cs=Math.cos(main),sn=Math.sin(main)
    const nose=Math.min(1,1.08*(1-setting))*1.47,a=Math.cos(nose),b=Math.sin(nose)
    const pos=p.array,normal=n.array
    for(let i=0;i<ref.length;i+=3){
      const x=ref[i],y=ref[i+1],z=ref[i+2]
      if(z< -8){
        pos[i+1]=2.51+a*(y-2.51)-b*(z+14.4)
        pos[i+2]=-14.4+b*(y-2.51)+a*(z+14.4)
        normal[i+1]=a*norm[i+1]-b*norm[i+2]
        normal[i+2]=b*norm[i+1]+a*norm[i+2]
      }else{
        const side=x<0?-1:1,pivot=side*2.86
        pos[i]=pivot+cs*(x-pivot)+side*sn*(y-2.69)
        pos[i+1]=2.69-side*sn*(x-pivot)+cs*(y-2.69)
        normal[i]=cs*norm[i]+side*sn*norm[i+1]
        normal[i+1]=-side*sn*norm[i]+cs*norm[i+1]
      }
    }
    if(setting===1){pos.set(ref);normal.set(norm)}
    p.needsUpdate=n.needsUpdate=true
  }
}

// Reuse a single rigid hinge for the canted tail and flaperons. Tuple
// coordinates are part-local. Elevator axis follows the swept spar.
export function stabilizer51(kit,s,T,skin,metal,white,panelCoat,jet,elevators){
  const regional=kit?.kind==='regional',freight=kit?.kind==='cargo'
  const span=regional?5.62:freight?7.34:6.9
  const centre=regional?10.82:freight?5.44:5
  const root=regional?13.86:freight?10.62:11
  const rise=regional?.52:freight?.78:.98
  const sweep=regional?2.68:freight?3.89:4.83
  const chord=regional?3.88:freight?5.09:4.73
  const point=(u,t,h=0)=>[s*span*u,centre+rise*u+h*(1-.56*u),
    root+sweep*u+t*chord*(1-.722*u)]
  const airfoil=[[0,0],[.062,.115],[.24,.155],[.69,.02],[.69,-.14],[.23,-.161],[.04,-.086],[0,0]]
  for(let j=1;j<airfoil.length;j++){
    const [a,y]=airfoil[j-1],[b,h]=airfoil[j]
    skin(j<3?metal:j>3?0x8493a4:white,point(0,a,y),point(1,a,y),point(1,b,h),point(0,b,h))
  }
  skin(metal,...airfoil.slice(0,-1).map(([t,h])=>point(1,t,h)))
  for(const [u,v,color] of [[.797,.828,kit?.aqua??metal],[.84,.959,kit?.navy??white],[.96,1,kit?.aqua??metal]]){
    for(const [[a,y],[b,h]] of [[airfoil[1],airfoil[2]],[airfoil[2],airfoil[3]]]){
      skin(color,point(u,a,y+.022),point(v,a,y+.022),point(v,b,h+.022),point(u,b,h+.022))
    }
  }
  for(const u of [.36,.622,.783])skin(0x6e8090,point(u,.24,.177),point(u+.007,.24,.177),
    point(u+.007,.68,.049),point(u,.68,.049))
  const base=point(0,.699,-.062),end=point(1,.699,-.062)
  const vertex=(u,t,y)=>point(u,t,y).map((x,j)=>x-base[j])
  const a=[[.698,-.01],[.766,.006],[.997,-.062],[1,-.088],[.777,-.134],[.698,-.114]]
  const points=[]
  for(let i=0;i<a.length;i++){
    const j=(i+1)%a.length
    for(const [u,k] of [[0,i],[1,i],[1,j],[0,i],[1,j],[0,j]])points.push(...vertex(u,...a[k]))
  }
  for(const u of [0,1])for(let i=2;i<a.length;i++)for(const k of [0,i-1,i])points.push(...vertex(u,...a[k]))
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.computeVertexNormals()
  const surface=new T.Mesh(g,panelCoat)
  surface.position.set(...base)
  surface.name=regional?'T-tail elevator':'Swept elevator'
  jet.add(surface)
  elevators.push([surface,new T.Vector3(...end).sub(surface.position).normalize().multiplyScalar(s)])
}

// Leading-edge droop and thrust-reverser translating sleeves share the
// static body mesh. Only the contiguous moving ranges are uploaded.
export function actuators51(g,parts){
  const zones=[],p=g.attributes.position
  let offset=0
  for(const part of parts){
    const count=part.attributes.position.count*3
    const kind=part.userData.motion51
    if(kind){
      let k=zones.at(-1)
      if(!k||k.kind!==kind||k.end!==offset)zones.push(k={kind,start:offset,last:0})
      k.end=offset+count
    }
    offset+=count
  }
  for(const k of zones)k.rest=p.array.slice(k.start,k.end)
  return f=>{
    for(const k of zones){
      const side=k.kind===1?1:-1
      const dead=f.fuelOut||f.engineOut||f.engineAt32&&((side===1)===!!f.rightOut32)
      const amount=k.kind===0?0:k.kind===2?Math.min(1,(f.flaps??0)*1.27):
        f.ground&&!dead?Math.min(1,Math.max(0,f.reverse||0)):0
      if(k.last===amount)continue
      k.last=amount
      const dy=k.kind===2?-.132*amount:0,dz=(k.kind===2?-.186:.324)*amount
      for(let i=k.start,j=0;i<k.end;i+=3,j+=3){
        p.array[i+1]=k.rest[j+1]+dy
        p.array[i+2]=k.rest[j+2]+dz
      }
      if(!p.updateRanges.some(r=>r.start===k.start))p.addUpdateRange(k.start,k.end-k.start)
      p.needsUpdate=true
    }
  }
}

// Fixed bypass vanes, a recessed cascade, split nacelle cheeks and the
// translating sleeve. The center of each nozzle stays clear for the core.
export function nacelle51(ex,kit,skin,mark){
  const s=Math.sign(ex),n=24
  const at=(j,r,z)=>[ex+Math.cos(j*Math.PI*2/n)*r,1.96+Math.sin(j*Math.PI*2/n)*r,z]
  for(let j=0;j<n;j++){
    skin(j%2?0x273844:0x37454e,at(j,.795,-2.062),at(j+.22,1.09,-2.061),
      at(j+.37,1.064,-1.995),at(j+.19,.818,-1.993))
    skin(0x526575,at(j,1.078,-2.061),at(j+1,1.078,-2.061),
      at(j+1,1.046,-2.009),at(j,1.046,-2.009))
  }
  // Aft scallops break up the round lip. Their short retaining straps
  // meet the next section in the normal position of the sliding cowl.
  for(let j=0;j<24;j+=2){
    skin(j%4?0x747f8b:0x8999a8,at(j,1.143,-2.102),at(j+2,1.143,-2.102),
      at(j+1,1.061,kit.kind==='cargo'?-1.854:-1.95))
  }
  for(let j=0;j<n;j++){
    skin(0x202832,at(j,1.436,-4.247),at(j+1,1.436,-4.247),at(j+1,1.427,-3.81),at(j,1.427,-3.81))
    skin(0x84919a,at(j,1.446,-4.247),at(j+.116,1.446,-4.247),at(j+.116,1.439,-3.82),at(j,1.439,-3.82))
  }
  mark(s,()=>{
    for(let j=0;j<n;j++){
      const a=at(j,1.454,-4.239),b=at(j+1,1.454,-4.239)
      skin(kit.navy,a,b,at(j+1,1.442,-3.782),at(j,1.442,-3.782))
      skin(0xaeb9c1,a,b,at(j+1,1.455,-4.194),at(j,1.455,-4.194))
      skin(kit.aqua,at(j,1.447,-3.98),at(j+1,1.447,-3.98),
        at(j+1,1.445,-3.902),at(j,1.445,-3.902))
    }
  })
}

// Tapered fixed fairings, movable slat panels and a continuous wingtip
// marking that wraps around the aft edge, visible from directly behind.
export function aero51(kit,s,at,skin,mark){
  const cargo=kit.kind==='cargo',regional=kit.kind==='regional'
  for(const [a,b] of [[2.08,4.89],[6.39,8.99],[9.04,11.81],[11.86,14.53],[14.58,17.31]]){
    for(const t of [.1,.82]){
      const x=a+(b-a)*t
      skin(0x454d58,at(x,0,-.122),at(x+.09,0,-.122),at(x+.09,0,-.252),at(x,0,-.252))
    }
    mark(2,()=>{
      const profile=[[0,-.132],[.009,-.048],[.025,.001],[.062,.031],[.088,.034],[.088,-.031],[.04,-.131],[0,-.132]]
      for(let i=1;i<profile.length;i++){
        const k=profile[i-1],j=profile[i]
        skin(i<3?0x8598aa:i<5?0xc7d0db:0x44535e,at(a,...k),at(b,...k),at(b,...j),at(a,...j))
      }
      for(const x of [a,b])skin(0x6e8191,...profile.slice(0,-1).map(p=>at(x,...p)))
    })
  }
  // Flush serrated backing and inspection walk bounded by the spars.
  const upper=(x,t)=>at(x,t,.036-.020*t)
  for(const x of [2.91,6.43,11.49,12.69]){
    const width=x>10?.05:.075
    skin(0x516475,upper(x,.128),upper(x+width,.128),upper(x+width,.438),upper(x,.438))
  }
  const band=(x0,x1,a,b,color)=>skin(color,upper(x0,a),upper(x1,a),upper(x1-.25,b),upper(x0-.25,b))
  // Side-by-side paint sections avoid the flicker of coplanar decals.
  band(13.3,13.46,.094,.61,0x94a8b9)
  band(13.46,13.69,.094,.61,kit.pearl)
  band(13.69,14.43,.094,.61,kit.aqua)
  band(14.43,15.65,.094,.61,kit.navy)
  // Blended split-tip on the mainline jet, a small ventral fence on the
  // regional wing and an extended swept point on the freighter.
  const outer=(x,y,z)=>[s*x,y,z]
  if(cargo){
    const tip=outer(18.39,6.83,6.4)
    skin(kit.navy,at(17.4,.52),tip,outer(18.37,6.78,7.32),at(17.4,.94,-.159))
    skin(kit.aqua,tip,outer(18.37,6.78,7.32),outer(18.29,6.53,7.16))
    // Reinforced flap bracket on the longer freighter tip.
    const a=17.115,b=17.215
    for(const x of [a,b])
      skin(0x667380,at(x,.56,-.16),at(x,.71,-.16),at(x,.744,-.394),at(x,.672,-.337))
    skin(0x97a5b4,at(a,.672,-.337),at(b,.672,-.337),at(b,.744,-.394),at(a,.744,-.394))
    skin(0x667380,at(a,.71,-.16),at(b,.71,-.16),at(b,.744,-.394),at(a,.744,-.394))
  }else{
    const tip=outer(regional?17.87:18.31,regional?3.59:3.12,regional?5.14:5.74)
    const aft=[tip[0],tip[1]+.02,tip[2]+.441]
    const a=at(17.35,.067,-.14),b=at(17.41,.925,-.18)
    for(const offset of [-.034,.034]){
      const shift=q=>[q[0]+offset,q[1],q[2]]
      skin(kit.navy,shift(a),shift(tip),shift(aft),shift(b))
      const st=(u,v)=>u.map((x,i)=>x+(v[i]-x)*.71+(i===0?offset*1.26:0))
      skin(kit.aqua,st(a,tip),shift(tip),shift(aft),st(b,aft))
    }
    // Close the ventral fin.
    const edge=(a,b,col)=>{
      const p=(q,w)=>[q[0]+w*.034,q[1],q[2]]
      skin(col,p(a,1),p(a,-1),p(b,-1),p(b,1))
    }
    edge(a,tip,0x8598aa)
    edge(tip,aft,kit.aqua)
    edge(aft,b,kit.navy)
    edge(b,a,kit.navy)
  }
}
