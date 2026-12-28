// River ditching mission. Local metres, positive X right and forward -Z.
// One water mesh, one instanced spray draw. No extra scene render or readback.
import * as T from './three.js'
import {airportLight37} from './daylight37.js'
import {reflectedJet42} from './optics16.js'
import {materialMap42} from './material42.js'

const sat=x=>Math.max(0,Math.min(1,x))
const half=15000
const knot=.514444
const count=2592

// Four low-cost vertical projections, two per bank. Store roof height, bank
// distance, wall tint and lit-window seed. A reflected ray tests the near
// wall and then the taller distant skyline. The atlas is built once per map.
export function banks42(buildings){
  const width=4096
  const data=new Uint8Array(width*4*4)
  for(const b of buildings||[]){
    if(!(b.h>0&&b.d>0&&Math.abs(b.x)>500&&Math.abs(b.z)<half))continue
    const edge=Math.max(625,Math.abs(b.x)-.5*b.w)
    const row=(b.x>0?2:0)+(edge>=1100?1:0)
    const phase=Math.abs(Math.sin(.179*b.x-.426*b.z))
    const walls=b.d*.5+Math.min(b.w*.24,b.d*.33)
    const start=Math.max(0,Math.floor((b.z-walls+half)*width/(2*half)))
    const stop=Math.min(width,Math.ceil((b.z+walls+half)*width/(2*half)))
    const roof=Math.ceil(sat(b.h/600)*255)
    for(let i=start;i<stop;i++){
      const p=(row*width+i)*4
      if(data[p]>=roof)continue
      data[p]=roof
      data[p+1]=Math.round(255*sat(edge/3600))
      data[p+2]=Math.round(phase*255)
      data[p+3]=Math.round(255*Math.abs(Math.sin(.57*b.z)))
    }
  }
  const texture=new T.DataTexture(data,width,4)
  texture.magFilter=texture.minFilter=T.LinearFilter
  texture.needsUpdate=true
  texture.name='River skyline'
  return texture
}

const inputs=`
uniform vec4 season42, sun42, wave42, craft42, speed42, touch42, quality42;
`
const riverVertex=inputs+`
varying vec3 arcSurfacePoint, swell42;
void wave(inout vec3 s, vec2 point,vec2 direction,float k,float a,float w){
  float angle=dot(point,direction)*k-season42.x*w;
  s+=vec3(-direction*(a*k*cos(angle)),a*sin(angle));
}
void main(){
  vec2 r=vec2(position.x,-position.y);
  vec2 r2=r*r,r4=r2*r2,r8=r4*r4;
  vec2 centre=clamp(cameraPosition.xz,vec2(-12000.),vec2(12000.));
  vec2 grid=centre*(1.-abs(r)*r8)+r*(36.+489.*r2+14475.*r8);
  // Positive current transports the crests towards -Z. Components obey
  // omega² = g k. Crossed waves keep the light path from looking striped.
  vec2 point=grid+vec2(0.,season42.x*.61);
  swell42=vec3(0.);
  float resolution=quality42.x*(1.-smoothstep(27.,145.,length(grid-centre)));
  if(resolution>.01){
    wave(swell42,point,wave42.xy,.364,.115,1.890);
    wave(swell42,point,mat2(.834,.552,-.552,.834)*wave42.xy,.55,.069,2.323);
    wave(swell42,point,mat2(.390,-.921,.921,.390)*wave42.xy,.782,.027,2.770);
    swell42*=resolution*wave42.z;
  }
  arcSurfacePoint=vec3(grid.x,swell42.z,grid.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(arcSurfacePoint,1.);
}
`

const riverFragment=inputs+reflectedJet42+`
varying vec3 swell42;
uniform sampler2D sky42, banks42, waves42;
uniform vec3 haze42;
vec3 bankReflection42(vec3 p,vec3 d,vec3 sky){
  float rx=abs(d.x);
  if(rx<.035)return sky;
  float side=d.x>0.?1.:-1.;
  float row=d.x>0.?.625:.125;
  vec3 value=sky;
  for(int layer=1;layer>=0;layer--){
    float band=float(layer);
    float t=(mix(809.,1480.,band)-side*p.x)/rx;
    float z=p.z+d.z*t;
    vec4 wall=textureLod(banks42,vec2(.5+z/30000.,row+.25*band),0.);
    float height=wall.r*600.;
    float path=max(0.,wall.g*3600.-side*p.x)/rx;
    float y=abs(d.y)*path;
    float opacity=smoothstep(.0,4.,height)*(1.-smoothstep(height-3.,height+4.,y));
    opacity*=smoothstep(.035,.176,rx)*(1.-smoothstep(2200.,6700.,t));
    float lamp=smoothstep(.70,.94,fract(.275*y+.18*z+wall.a));
    vec3 colour=mix(vec3(.048,.078,.128),vec3(.169,.198,.243),wall.b);
    colour*=mix(1.,.23,season42.z);
    colour+=vec3(1.,.465,.139)*lamp*wall.a*(.06+.27*season42.y+.33*season42.z);
    value=mix(value,colour,.89*opacity);
  }
  return value;
}

void main(){
  vec3 point=arcSurfacePoint;
  vec3 fromEye=point-cameraPosition;
  float range42=max(.01,length(fromEye));
  vec3 ray=fromEye/range42;
  vec2 p=vec2(point.x,-point.z);
  vec2 dx=dFdx(p),dy=dFdy(p);
  float span=max(length(dx),length(dy));
  float resolved=1.-smoothstep(1.1,14.,span);
  float closeUp=1.-smoothstep(.22,1.9,span);
  vec2 wind=wave42.xy*vec2(1.,-1.);
  vec2 current=vec2(0.,season42.x*.61);
  vec2 met=p-current;
  vec2 longWave=textureGrad(waves42,met/194.,dx/194.,dy/194.).rg*2.-1.;
  vec2 q=(met-wind*season42.x*.73)/46.+.18*longWave;
  // The 4K normal sheet stores ±X, ±forward, encoded as [.0,1.].
  vec2 fine=textureGrad(waves42,q,dx/46.,dy/46.).rg*2.-1.;
  vec2 small=vec2(0.);
  if(quality42.y>.5&&resolved>.01){
    mat2 spin=mat2(.638,.77,-.77,.638);
    vec2 cap=spin*(met-wind*season42.x*.33)/12.6+.073*fine;
    small=(textureGrad(waves42,cap,spin*dx/12.6,spin*dy/12.6).rg*2.-1.)*spin;
  }
  vec2 tilt=fine*resolved+small*(.45*closeUp)+longWave*.51;
  float surfaceNoise=clamp(.5+dot(tilt,vec2(1.45,1.1)),0.,1.);
  // A small analytic ripple remains available before the texture decodes.
  vec2 micro=vec2(sin(dot(met,vec2(.61,-1.33))-.82*season42.x+6.5*longWave.x),
    cos(dot(met,vec2(1.72,.34))+1.8*season42.x+4.1*fine.y));
  vec2 slopes=swell42.xy+vec2(1.,-1.)*
    (tilt*wave42.w+.017*resolved*micro)*wave42.z;
  float foam=0.;
  float bow=0.;
  if(touch42.x>=0. && touch42.y>.001 && range42<820.){
    vec2 delta=point.xz-craft42.xy;
    float aft=-dot(delta,craft42.zw);
    float lateral=dot(delta,vec2(-craft42.w,craft42.z));
    float trail=max(0.,aft);
    float width=abs(lateral+1.24*longWave.x+small.x);
    float wakeWidth=5.4+trail*.175+1.3*surfaceNoise;
    float rim=width-wakeWidth;
    float gate=smoothstep(-16.,-3.,aft)*(1.-smoothstep(touch42.z,touch42.z+5.,aft));
    gate*=touch42.y*(1.-smoothstep(42.,318.,trail));
    float fringe=exp(-.29*abs(rim));
    float spray=1.-smoothstep(0.,3.7,abs(width-5.45));
    float core=1.-smoothstep(.4*wakeWidth,wakeWidth,width);
    float churn=smoothstep(.24,.81,surfaceNoise+.23*micro.y*resolved);
    bow=gate*(.76*core+.5*fringe);
    foam=gate*clamp(fringe*(.54+.68*churn)+core*(.39+.57*churn)+.56*spray,0.,1.);
    slopes+=gate*(fringe*.16*sin(1.38*rim)*vec2(sign(lateral),.18)+.17*core*micro);
  }
  vec3 N=normalize(vec3(slopes.x,1.,slopes.y));
  vec3 reflected=reflect(ray,N);
  float rise=clamp(abs(reflected.y),.007,.999);
  vec2 dome=vec2(fract(atan(reflected.z,-reflected.x)*.159155),.5+.31831*asin(rise));
  vec3 sky=textureLod(sky42,dome,2.43+1.8*(1.-resolved)).rgb;
  if(rise<.7&&range42<7200.)sky=bankReflection42(point,reflected,sky);
  float facing=clamp(abs(dot(N,ray)),0.,1.);
  float fresnel=.042+.73*pow(1.-facing,4.4);
  vec3 water=mix(vec3(.009,.062,.078),vec3(.019,.119,.137),surfaceNoise);
  water*=mix(1.,.21,season42.z)*(1.-.36*season42.y);
  float sparkle=clamp(dot(reflected,sun42.xyz),0.,1.);
  vec3 sunTint=mix(vec3(1.,.94,.82),vec3(1.,.48,.174),season42.y);
  sunTint=mix(sunTint,vec3(.53,.73,1.),season42.z);
  vec3 glint=sunTint*sun42.w*(.091*pow(sparkle,55.)+.65*pow(sparkle,604.)
    +3.4*resolved*pow(sparkle,2810.));
  vec3 colour=mix(water,sky,fresnel)+glint;
  if(arcTrace>.5&&range42<330.){
    float visibility=traceJet(point,sun42.xyz,vec3(1.),1.).g;
    colour*=1.-(1.-visibility)*.59*sun42.w;
    colour=traceJet(point,reflected,colour,.21+.60*fresnel);
  }
  float bankFoam=(1.-smoothstep(1.4,6.,abs(abs(point.x)-650.)))*
    smoothstep(.4,.92,surfaceNoise)*.6;
  vec3 foamTint=mix(vec3(.71,.84,.89),vec3(.79,.71,.66),season42.y);
  foamTint*=mix(1.,.27,season42.z)*(.73+.27*surfaceNoise);
  colour=mix(colour,foamTint,clamp(foam+bankFoam+.07*bow,0.,.98));
  float fog=1.-exp(-pow(range42*season42.w,2.));
  gl_FragColor=vec4(mix(colour,haze42,fog),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

// A particle's age, distance to the impact site and launch speed are all
// solved from simulated seconds. At the same timestep a paused or replayed
// landing yields the same moving wall of water.
const plumeVertex=inputs+`
varying vec4 spray42;
varying vec2 grain42;
void main(){
  vec4 rand=instanceMatrix[0];
  vec4 type=instanceMatrix[1];
  bool mist=type.x>.5;
  bool burst=type.y>.5;
  float side=type.z;
  float cycle=mist?1.04+.93*rand.w:.41+.87*rand.w;
  float elapsed=touch42.x;
  float age=burst?elapsed-.24*rand.z:fract(rand.z+elapsed/cycle)*cycle;
  float power=clamp((burst?touch42.w:length(speed42.xy))/58.,.0,1.35);
  if(age<0.||age>elapsed||age>cycle||power<.049){
    gl_Position=vec4(2.,2.,2.,1.);
    spray42=vec4(.0);
    grain42=vec2(.0);
    return;
  }
  float progress=age/cycle;
  vec2 front=craft42.zw,right=vec2(-front.y,front.x);
  bool nacelle=type.w>.5;
  float wing=nacelle?5.64:1.25;
  vec2 origin=craft42.xy+right*(wing*side)+front*(nacelle?4.4:rand.w*12.-3.);
  float drag=mist?1.21:.51;
  float slip=(1.-exp(-drag*age))/drag;
  float speed=length(speed42.xy);
  float launch=power*(burst?1.33:.93)*(.76+.24*touch42.y);
  float up=(2.7+rand.x*10.4)*launch;
  float outwards=(5.+rand.y*15.)*launch;
  float surge=burst?touch42.w:speed;
  float speedAtBirth=mix(speed,surge,.62);
  vec2 velocity=right*(side*outwards)+front*surge*(.11+.29*rand.w);
  // The forward-moving hull leaves droplets behind. Wind steers the slower
  // mist, whilst denser drops decelerate and fall back into the river.
  vec2 at=origin-front*(age*speedAtBirth)+velocity*slip+speed42.zw*(age-slip);
  float rise=.15+up*slip-(mist?1.54:4.905)*age*age;
  float visibility=(1.-smoothstep(.53,1.,progress))*min(1.,power);
  visibility*=smoothstep(.0,.08,age)*(mist?.18-.103*progress:.86);
  if(rise<.01||visibility<.003){
    gl_Position=vec4(2.,2.,2.,1.);
    spray42=vec4(.0);
    grain42=vec2(.0);
    return;
  }
  vec4 eye=viewMatrix*vec4(at.x,rise,at.y,1.);
  vec2 axis=normalize((mat3(viewMatrix)*vec3(velocity.x,up-age*9.81,velocity.y)).xy+.001);
  float radius=mist?.23+age*(1.32+rand.z*2.32):.022+.059*rand.y;
  float extent=mist?radius*(1.2+.6*rand.y):.08+.35*rand.x;
  vec2 uv=position.xy;
  eye.xy+=(axis*uv.y*extent+vec2(axis.y,-axis.x)*uv.x*radius)*quality42.z;
  grain42=rand.xy+uv*(.056+.11*progress);
  spray42=vec4(uv,visibility,mist?1.:0.);
  gl_Position=projectionMatrix*eye;
}
`

const plumeFragment=inputs+`
uniform sampler2D waves42;
varying vec4 spray42;
varying vec2 grain42;
void main(){
  float body=max(0.,1.-dot(spray42.xy,spray42.xy));
  float grain=texture2D(waves42,grain42).g;
  float weight=mix(body,body*body*clamp(.95+2.6*(grain-.5),.1,1.42),spray42.w);
  vec3 water=mix(vec3(.78,.91,.96),vec3(.86,.77,.705),season42.y);
  water*=mix(1.,.24,season42.z)*(.68+.62*grain);
  gl_FragColor=vec4(water,weight*spray42.z);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

function plume42(uniforms){
  const g=new T.PlaneGeometry(2,2)
  const material=new T.ShaderMaterial({
    vertexShader:plumeVertex,fragmentShader:plumeFragment,uniforms,
    transparent:true,depthWrite:false,
  })
  const mesh=new T.InstancedMesh(g,material,count)
  let seed=39234556
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  const buffer=mesh.instanceMatrix.array
  for(let i=0;i<count;i++){
    buffer.set([random(),random(),random(),random(),
      i%8<4?1:0,i%6<2?1:0,i%2?1:-1,i%10<6?1:0],i*16)
  }
  mesh.name='Ditching spray'
  mesh.visible=false
  mesh.frustumCulled=false
  mesh.renderOrder=4
  return mesh
}

// The landed aircraft keeps a fading, drifting trail even when it is
// almost stopped. Airborne passes and replays before contact leave no wake.
export function wake42(f,out){
  const age=f.ground&&Number.isFinite(f.touch)?f.t-f.touch:-1
  const initial=Math.max(0,f.contact?.speed??f.v??0)*knot
  const speed=Math.max(0,f.v||0)*knot
  if(!(age>=0))return out.set(-1,0,0,0)
  const travelled=Number.isFinite(f.contact?.td) && Number.isFinite(f.contact?.offset)
    ? Math.hypot(f.z-f.contact.td,f.x-f.contact.offset)
    : .5*age*(speed+initial)
  const distance=Math.min(340,travelled)
  const foam=sat((.7*speed+.3*initial)/37)*sat((14-age)/5)
  return out.set(age,foam,distance,initial)
}

export function river42(scene,c){
  if(!c.hudson)return
  const dense=globalThis.matchMedia?.('(pointer:coarse)')?.matches?78:116
  const high=new T.PlaneGeometry(2,2,dense,dense)
  const low=new T.PlaneGeometry(2,2,32,32)
  const sky=scene.userData.hudsonSky42
  const banks=banks42(scene.userData.hudsonSkyline42)
  const atlas=materialMap42('riverNormals')
  const dawn=c.time==='Dawn'||c.time==='Dusk'
  const night=c.time==='Night'
  const gust=Math.hypot(c.cross||0,c.head||0)
  const sun=airportLight37(c).direction
  const shade=night?.16:c.vis==='Storm'?.11:c.vis==='Rain'?.24:c.vis==='Fog'?.22:1
  const uniforms={
    season42:{value:new T.Vector4(0,dawn?1:0,night?1:0,scene.fog?.density||.000138)},
    sun42:{value:new T.Vector4(...sun,shade)},
    wave42:{value:new T.Vector4(gust>=1?(c.cross||0)/gust:.35,
      gust>=1?(c.head||0)/gust:-.937,.57+.98*sat(gust/26),.42)},
    quality42:{value:new T.Vector4()},
    craft42:{value:new T.Vector4()},speed42:{value:new T.Vector4()},
    touch42:{value:new T.Vector4(-1,0,0,0)},
    haze42:{value:scene.fog?.color??new T.Color(dawn?0xfac796:0xb5cde3)},
    sky42:{value:sky||null},banks42:{value:banks},waves42:{value:atlas},
    arcToAircraft:{value:new T.Matrix4()},arcPaint:{value:new T.Color(0x057f90)},
    arcGear:{value:0},arcTrace:{value:0},arcDay:{value:night?.125:dawn?.72:1},
  }
  const material=new T.ShaderMaterial({uniforms,vertexShader:riverVertex,fragmentShader:riverFragment})
  const mesh=new T.Mesh(high,material)
  mesh.name='Hudson tide'
  mesh.frustumCulled=false
  const spray=plume42(uniforms)
  scene.add(mesh,spray)
  material.addEventListener('dispose',()=>{
    banks.dispose()
    // releaseScene() owns the geometry currently in use and the sky texture.
    const spare=mesh.geometry===high?low:high
    spare.dispose()
  })
  function update(f,camera,quality=1,reduced=false,jet){
    const u=uniforms
    const scale=quality>.76 && !reduced
    const altitude=camera.position.y
    const detail=scale?sat((190-altitude)/132):0
    mesh.geometry=detail>0?high:low
    u.season42.value.x=f.t
    u.quality42.value.set(detail,scale?1:0,reduced?.61:1,0)
    const yaw=(f.heading||0)*Math.PI/180
    const vx=Math.sin(yaw),vz=-Math.cos(yaw)
    const speed=Math.max(0,f.v||0)*knot
    u.craft42.value.set(f.x,-f.z,vx,vz)
    u.speed42.value.set(speed*vx,speed*vz,(f.wind??c.cross??0)*knot,(f.headwind??c.head??0)*knot)
    const contact=wake42(f,u.touch42.value)
    spray.visible=contact.x>=0 && contact.y>.01 && (contact.x<2.3||speed>3)
    spray.count=scale?(quality>1?count:count*2/3):count/4
    u.arcTrace.value=jet&&scale&&!f.impact&&altitude<230?1:0
    if(u.arcTrace.value){
      jet.updateWorldMatrix(true,false)
      u.arcToAircraft.value.copy(jet.matrixWorld).invert()
      u.arcGear.value=f.gear??0
    }
  }
  update.uniforms=uniforms
  return update
}
