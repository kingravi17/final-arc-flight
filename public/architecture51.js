// Airport-side fittings use registered roof edges and the same approach row
// coordinates as field14. Architectural sections and fixtures are illustrative.
import * as T from './three.js'
import {contains44} from './twin44.js'
import {airportLight37} from './daylight37.js'
import {cityKit} from './district23.js'

const steel=0xabb5b6,ink=0x33404a,glass=0x486d7d,sill=0xd9ddda,wheel=0x2b3035
const enamel=0xd96932,zinc=0x788991
const panel=0,windowPane=1,metal=2,lantern=3

// Distinct glass, powder-coat, metal and luminous surfaces packed into a
// single vertex-colour draw. Reuse the mission sun, with no reflection pass.
export function stationFinish51(c){
  const material=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  const sun=airportLight37(c)
  material.onBeforeCompile=s=>{
    s.uniforms.light51={value:new T.Vector3(...sun.direction)}
    s.uniforms.dusk51={value:c.time==='Night'?1:/Dusk|Dawn/.test(c.time)?.48:0}
    const decl='varying vec3 station51,normalStation51; varying float finishStation51;\n'
    s.vertexShader=decl+'attribute float typeStation51;\n'+s.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
        station51=(modelMatrix*vec4(position,1.)).xyz;
        normalStation51=mat3(modelMatrix)*normal;
        finishStation51=typeStation51;`)
    s.fragmentShader=decl+'uniform vec3 light51; uniform float dusk51;\n'+s.fragmentShader.replace(
      '#include <opaque_fragment>',`
      if(finishStation51>.5){
        if(finishStation51>2.5){
          outgoingLight+=diffuseColor.rgb*(.17+1.42*dusk51);
        }else{
          vec3 ray51=normalize(station51-cameraPosition);
          vec3 n51=normalize(normalStation51);
          vec3 reflected51=reflect(ray51,n51);
          float glass51=1.-step(1.5,finishStation51);
          float fresnel51=pow(1.-min(1.,abs(dot(ray51,n51))),4.);
          float glint51=pow(max(0.,dot(reflected51,light51)),mix(32.,79.,glass51));
          vec3 sky51=mix(vec3(.04,.053,.055),vec3(.261,.418,.571),
            smoothstep(-.22,.31,reflected51.y));
          sky51=mix(sky51,vec3(.025,.053,.089),dusk51);
          outgoingLight=mix(outgoingLight,sky51,glass51*(.22+.52*fresnel51));
          outgoingLight+=(1.-dusk51)*glint51*vec3(.77,.64,.48)*(.31+.58*glass51);
        }
      }
      #include <opaque_fragment>`)
  }
  return material
}
function batch51(){
  const pos=[],idx=[],rgb=[],type=[],palette=new Map()
  function quad(A,B,C,D,color,kind=panel,k=1){
    const i=type.length
    let tone=palette.get(color)
    if(!tone){tone=new T.Color(color);palette.set(color,tone)}
    for(const p of [A,B,C,D]){
      pos.push(p[0],p[1],-p[2])
      rgb.push(k*tone.r,k*tone.g,k*tone.b)
      type.push(kind)
    }
    idx.push(i,i+1,i+2,i,i+2,i+3)
  }
  function tools(p){
    function box(x,y,z,w,h,d,color,kind=panel){
      const u=x-w*.5,v=x+w*.5,l=z-d*.5,r=z+d*.5
      const a=p(u,y,l),b=p(v,y,l),c=p(v,y,r),e=p(u,y,r)
      const A=p(u,y+h,l),B=p(v,y+h,l),C=p(v,y+h,r),E=p(u,y+h,r)
      quad(A,B,C,E,color,kind)
      quad(a,b,B,A,color,kind,.89)
      quad(c,e,E,C,color,kind,.96)
      quad(b,c,C,B,color,kind,.88)
      quad(e,a,A,E,color,kind,.84)
      quad(a,e,c,b,color,kind,.54)
    }
    // Crossed webs remain visible from both the runway and tower camera.
    function strut(x,y,z,X,Y,Z,r,color){
      const a=p(x-r,y,z),b=p(x+r,y,z),c=p(X+r,Y,Z),d=p(X-r,Y,Z)
      if(y!==Y||z!==Z)quad(a,b,c,d,color,metal)
      if(y!==Y||x!==X)quad(p(x,y,z-r),p(x,y,z+r),p(X,Y,Z+r),p(X,Y,Z-r),color,metal,.92)
      if(y===Y)quad(p(x,y-r,z),p(x,y+r,z),p(X,Y+r,Z),p(X,Y-r,Z),color,metal,.84)
    }
    return {box,strut,quad}
  }
  function finish(scene,mat,name){
    if(!idx.length)return 0
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.setAttribute('typeStation51',new T.Float32BufferAttribute(type,1))
    g.setIndex(idx)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const mesh=new T.Mesh(g,mat)
    mesh.name=name
    mesh.receiveShadow=true
    scene.add(mesh)
    return idx.length/3
  }
  return {tools,finish,get triangles(){return idx.length/3}}
}

function shadow51(g,x,z,w,d,a,h,light){
  if(!g||Math.abs(x)>2570||z>3100)return
  const c=Math.cos(a),s=Math.sin(a)
  const u=h*(light.east*c+light.forward*s),v=h*(light.forward*c-light.east*s)
  const i=w*.5*(u<0?-1:1),j=d*.5*(v<0?-1:1)
  g.save()
  g.translate(x,z)
  g.rotate(a)
  g.beginPath()
  for(const [l,r] of [[-i,-j],[i,-j],[i+u,-j+v],[i+u,j+v],[-i+u,j+v],[-i,j]])g.lineTo(l,r)
  g.closePath()
  g.fillStyle='#008600'
  g.fill()
  g.restore()
}

function passage51(tools,p,x,station,d,level,tint){
  const {box,strut,quad}=tools
  // Telescoping pedestrian bridge, suspended services and the wheeled cab.
  box(x,level-.52,d*.5,3.61,.53,d,ink)
  box(x,level+2.54,d*.5,3.85,.33,d,sill,metal)
  box(x,level+.03,d*.5,3.46,.54,d,steel)
  box(x,level+2.38,d*.5,3.66,.16,d,tint)
  const count=Math.max(3,Math.round(d/2.8))
  for(const side of [-1,1]){
    const u=x+side*1.7
    for(let i=0;i<count;i++){
      const a=i*d/count,b=(i+1)*d/count
      quad(p(u,level+.57,a),p(u,level+.57,b),p(u,level+2.38,b),p(u,level+2.38,a),
        i%3?glass:0x557982,windowPane)
      strut(u,level+.54,a,u,level+2.4,a,.086,steel)
      strut(u,level+.56,a,u,level+2.39,b,.065,sill)
    }
    box(u,level-.68,d*.5,.17,.19,d,zinc)
  }
  box(x,level-.73,2.3,4.06,3.88,3.8,steel)
  box(x,level-.49,d-1.3,4.37,.43,4.45,zinc)
  box(x,level+2.69,d-1.3,4.61,.39,4.66,sill,metal)
  box(x,level,d-1.3,4.06,2.71,3.84,ink)
  box(x,level+.84,d-1.29,4.17,1.62,3.9,glass,windowPane)
  for(let k=0;k<5;k++)
    box(x,level-.14,d+.48+k*.27,3.45+(k%2)*.2,2.91,.28,k%2?0x47505b:wheel)
  box(x,level+.1,d+1.91,3.28,2.56,.1,0x1b2129)
  box(x,level+2.6,d+.93,3.93,.1,.07,0xffdc9d,lantern)
  for(const side of [-1,1]){
    const u=x+side*1.23
    box(u,.43,d-2,.48,level-.64,.55,zinc)
    box(u,.75,d-2,.66,1.93,.67,enamel)
    for(const dz of [-.52,.52])box(u,.09,d-2+dz,.67,.69,.65,wheel)
  }
  box(x,.41,d-2,3.69,.23,1.21,steel)
  // Gate identification tab. Airfield name boards are handled by ground37.
  box(x+1.36,level+2.52,d-.31,.89,.78,1.18,tint)
  if(station%2)box(x-1.43,level+3.08,d-1,1.24,.47,1.65,zinc)
}

// Sweep overhang profiles along the actual runway-facing edge. Regional
// variations combine a curved aluminium barrel, a tensioned fabric canopy,
// a butterfly section and a faceted wing with a suspended glazing strip.
function canopy51(tools,p,width,h,style,tint,night,structures){
  const {box,strut,quad}=tools
  const top=h-.37,reach=style===2?5.8:5.1
  const row=Math.max(3,Math.min(12,Math.round(width/(style===1?10:14))))
  const step=width/row
  const rib=(i,t)=>p(step*(i-row*.5),top+.26+(
    style===0?Math.sin(t*Math.PI)*1.57:
    style===1?(.61-.4*(i%2))*t+1.64*Math.abs(t-.5):
    style===2?1.44*Math.abs(t*2-1):1.24*t
  ),-.46+(reach+.46)*t)
  for(let i=0;i<row;i++){
    const l=(i-row*.5)*step,r=l+step
    for(let k=0;k<4;k++){
      const a=k*.25,b=a+.25
      const sky=k===1&&(style===3||i%4===1)
      quad(rib(i,a),rib(i+1,a),rib(i+1,b),rib(i,b),sky?glass:
        (i%3===1?0xd3d4ca:0xe6e4da),sky?windowPane:metal)
    }
    const A=rib(i,1),B=rib(i+1,1)
    const lip=pt=>[pt[0],pt[1]-.42,pt[2]]
    quad(A,B,lip(B),lip(A),i%4===0?tint:steel,metal)
    // Glazed clerestory behind the blades, with a shaded reveal under it.
    if(h>9&&Math.abs(l+step*.5)>16){
      const low=top-3.53
      quad(p(l,low,1.12),p(r,low,1.12),p(r,top-.3,1.12),p(l,top-.3,1.12),
        night&&i%3===1?0xa57d46:glass,windowPane)
      box(l+step*.5,low-.2,1.14,step,.23,.82,zinc)
      for(let k=1;k<=3;k++){
        const u=l+k*step*.25
        strut(u,low,1.25,u,top-.24,1.25,.11,sill)
      }
    }
    if(i%2===1||i===0){
      const u=l+.22
      strut(u,-.41,2.82,u,top-2.3,2.82,.25,zinc)
      for(const s of [-1,1])strut(u,top-2.35,2.82,u+s*step*.31,top,reach-.43,.14,steel)
      box(u,-.35,2.82,.92,1.15,.96,0x948a7d)
      const [x,y,z]=p(u,0,2.82)
      structures.add(x,z,.68,.68,y+top-1.8,0,null,y-.4)
    }
    if(night||i%3===1)box(l+step*.5,top-.41,reach-.67,step*.72,.09,.14,0xffddaa,lantern)
  }
}

// Electrical steelwork follows the existing simulator light stations.
// Keep the same low frangible clearances. Over tidal water and deep ravines
// the old short posts need foundations to prevent a row floating in space.
function approach51(m,batch,contacts,light,stats){
  let previous=false
  for(let z=-900;z<0;z+=30){
    const floor=m.altitude(0,z)
    if(!Number.isFinite(floor)||floor>1.09){previous=false;continue}
    const wet=m.ground(0,z)===7
    const base=wet?Math.min(-3.3,floor-.42):floor-.42
    const span=z===-150||z===-300?14.35:2.45
    const p=(u,h,k)=>[u,h,z+k]
    const {box,strut}=batch.tools(p)
    box(0,1.045,0,span*2,.18,.57,zinc)
    for(const s of [-1,1]){
      strut(0,.31,0,s*2,1.1,0,.062,sill)
      if(span>3)for(let j=0;j<2;j++){
        strut(s*j*6,.22,0,s*(j+1)*6,1.09,0,.074,enamel)
        strut(s*j*6,1.09,0,s*(j+1)*6,.22,0,.074,steel)
      }
    }
    if(wet||base< -5){
      const depth=.85-base
      const n=Math.max(1,Math.min(5,Math.ceil(depth/5)))
      for(const s of [-1,1]){
        box(s*1.27,base,0,.38,depth,.47,zinc)
        for(let k=0;k<n;k++){
          const lo=base+k*depth/n
          strut(s*1.27,lo,0,-s*1.27,lo+depth/n,0,.11,k%2?zinc:enamel)
        }
      }
      box(0,.72,0,4.42,.22,1.15,steel,metal)
      if(wet&&previous){
        box(1.45,.24,-15,1.31,.21,30,zinc,metal)
        for(const x of [.88,2.02])strut(x,.49,-30,x,.49,0,.06,steel)
      }
      stats.trestles++
    }else{
      box(0,base,0,.92,.58,1.06,0x928776)
      if(span>3)box(-3.68,base,1.13,.89,.92,.83,0x9b9d93)
    }
    if(!wet)shadow51(contacts,0,z,2*span,.72,0,1.43-floor,light)
    previous=wet
    stats.stations++
  }
}

// Find the supporting surveyed edge instead of assuming that a building's
// bounding box is a usable apron. A concave terminal can have many wings.
export function frontage51(pts,face){
  const {x,z,nx,nz}=face
  for(let i=0,j=pts.length-2;i<pts.length;j=i,i+=2){
    if(Math.abs(.5*(pts[j]+pts[i])+1.27*nx-x)>.05||
       Math.abs(.5*(pts[j+1]+pts[i+1])+1.27*nz-z)>.05)continue
    const length=Math.hypot(pts[j]-pts[i],pts[j+1]-pts[i+1])
    if(length>34)return Math.min(158,length-3)
  }
  return 0
}

function clearDock(m,structures,safe,p,at,d,y){
  const [x,,z]=p(at,0,d-.2)
  if(!safe(x,z,126)||!m.osm.apron?.some(poly=>contains44(poly,x,z)))return false
  for(let k=4;k<=d+2;k+=2){
    for(const s of [-2.46,0,2.46]){
      const [u,,v]=p(at+s,0,k)
      if(!safe(u,v,120)||m.ground(u,v)===7||Math.abs(m.altitude(u,v)-y)>.7||
        structures.roof(u,v)>y+.48)return false
    }
  }
  // A real taxi centreline can intersect an open ramp polygon. Keep a
  // clear strip for moving aircraft even where the painted apron continues.
  for(const line of m.osm.taxi||[]){
    for(let k=2;k<line.length;k+=2){
      const dx=line[k]-line[k-2],dz=line[k+1]-line[k-1]
      const u=x-line[k-2],v=z-line[k-1]
      const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz||1)))
      if((u-t*dx)**2+(v-t*dz)**2<18**2)return false
    }
  }
  return true
}

export function station51(c,scene,halls,{safe,structures,occupied,contact}){
  if(c.overflight||c.carrier||c.hudson||!c.geo)return
  const m=c.geo,kit=cityKit(c.a.id),light=airportLight37(c),dark=c.time==='Night'
  const approach=batch51(),concourse=batch51()
  const info={halls:0,docks:0,trestles:0,stations:0,draws:0,triangles:0}
  const stats=[]
  if(contact){contact.save();contact.globalCompositeOperation='lighter'}
  // Prefer the buildings actually visible while crossing the threshold.
  for(const hall of halls.slice().sort((a,b)=>a.z+.42*Math.abs(a.x)-b.z-.42*Math.abs(b.x))){
    if(concourse.triangles>9700||info.halls>=17)break
    const {x,z,nx,nz,floor:y,eave:h,span51:w}=hall
    if(!w||h<6.2||Math.abs(x)>995||!safe(x,z,135)||m.ground(x,z)===7)continue
    const angle=Math.atan2(nx,-nz)
    const p=(u,v,k)=>[x-nz*u+nx*(k-1.27),y+v,z+nx*u+nz*(k-1.27)]
    // Narrow terminal concavities, taxiways and nearby buildings take
    // priority. No invented piers off the end of a surveyed building.
    let good=true
    for(let i=-2;i<=2;i++){
      const [u,,v]=p(i*w*.25,0,5)
      if(!safe(u,v,121)||m.ground(u,v)===7||structures.roof(u,v)>y+.71||
        Math.abs(m.altitude(u,v)-y)>2.6)good=false
    }
    if(!good||stats.some(b=>Math.hypot(x-b.x,z-b.z)<(w+b.w)*.49+6))continue
    const key=(Math.imul(Math.round(x*4),31189)^Math.imul(Math.round(z*5),13397)^kit.seed)>>>0
    const tint=[kit.accent,0xdb9a4c,0x287986,0x355969,0x944933][key%5]
    const d=12+(key%8),at=(key&8?-1:1)*Math.min(w*.31,36)
    const dock=w>=52&&h>=7&&info.docks<9&&clearDock(m,structures,safe,p,at,d,y)
    const tools=concourse.tools(p)
    canopy51(tools,p,w,h,key%4,tint,dark,structures)
    const [X,,Z]=p(0,0,2.71)
    occupied(X,Z,w,5.8,angle,true)
    structures.add(X,Z,w,5.8,y+h+1.52,angle,null,y+h-1)
    shadow51(contact,X,Z,w,5.8,angle,h,light)
    stats.push({x,z,w})
    info.halls++
    if(!dock)continue
    const level=Math.min(4.82,h*.48)
    passage51(tools,p,at,key,d,level,tint)
    const [U,,V]=p(at,0,(d+2)*.5)
    structures.add(U,V,4.44,d+2,y+level+3.18,angle,null,y+level-.79)
    const [wheelX,,wheelZ]=p(at,0,d-2)
    structures.add(wheelX,wheelZ,3.8,1.85,y+level,angle,null,y-.21)
    shadow51(contact,U,V,4.36,d+2,angle,level+3,light)
    occupied(U,V,4.6,d+2,angle,true)
    info.docks++
  }
  approach51(m,approach,contact,light,info)
  if(contact)contact.restore()
  if(approach.triangles||concourse.triangles){
    const mat=stationFinish51(c)
    for(const [batch,name] of [[approach,'Approach trestles'],[concourse,'Airside concourse']]){
      if(!batch.triangles)continue
      info.triangles+=batch.finish(scene,mat,name)
      info.draws++
    }
  }
  scene.userData.station51=info
  return info
}
