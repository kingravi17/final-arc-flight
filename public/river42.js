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

// Rasterise the waterfront once. Columns run along world Z; rows span
// -672..+672 m across the channel. Each row clips a ray against the actual
// box footprint. This projects towers, sloped sun shadows under raised
// piers, quay walls, individual piles and ferry silhouettes in one lookup.
// RGBA = sunlight blocked, ambient occlusion, breaking edge, dock light.
export function shoreline42(scene,sun,compact=false){
  const width=compact?2048:4096,height=width/16
  const data=new Uint8Array(width*height*4)
  const xm=height/1344,zm=width/20000
  const sx=-sun[0]/Math.max(.05,sun[1])
  const sz=-sun[2]/Math.max(.05,sun[1])
  function sweep(x,z,w,d,base,top,channel,level){
    const lx=channel===0?sx:0,lz=channel===0?sz:0
    const left=x-w*.5,right=x+w*.5
    const lo=left+Math.min(lx*base,lx*top)
    const hi=right+Math.max(lx*base,lx*top)
    if(lo>672||hi< -672)return
    const start=Math.max(0,Math.floor((lo+672)*xm))
    const end=Math.min(height,Math.ceil((hi+672)*xm))
    for(let row=start;row<end;row++){
      let a=base,b=top
      if(Math.abs(lx)>.00001){
        const u=row/xm-672,v=u+1/xm
        const t0=(u-right)/lx,t1=(v-left)/lx
        a=Math.max(a,Math.min(t0,t1))
        b=Math.min(b,Math.max(t0,t1))
      }
      const z0=z-d*.5+Math.min(lz*a,lz*b)
      const z1=z+d*.5+Math.max(lz*a,lz*b)
      const first=Math.max(0,Math.floor((z0+11000)*zm))
      const last=Math.min(width,Math.ceil((z1+11000)*zm))
      for(let i=first;i<last;i++){
        const p=(row*width+i)*4+channel
        if(level>data[p])data[p]=level
      }
    }
  }
  for(const b of scene.userData.hudsonSkyline42||[])
    sweep(b.x,b.z,b.w,b.d,Math.abs(b.x)<650?4:0,b.h,0,235)
  // Read these transforms after hudsonCity42 builds the instanced docks.
  // The piers do not share fixed spacing. Floating decks cast a shadow
  // above water, while only immersed piles disturb the surface.
  for(const name of ['Hudson works','Hudson tidal']){
    const works=scene.getObjectByName(name)
    if(!works?.isInstancedMesh)continue
    const m=works.instanceMatrix.array
    for(let n=0;n<works.count*16;n+=16){
      const x=m[n+12],y=m[n+13],z=m[n+14]
      const w=Math.abs(m[n])+Math.abs(m[n+8])
      if(Math.abs(x)-w*.5>675||w>1500)continue
      const d=Math.abs(m[n+2])+Math.abs(m[n+10])
      const h=Math.abs(m[n+5])
      const base=Math.max(0,y-.5*h),top=y+.5*h
      if(top<=0||h<.36)continue
      sweep(x,z,w,d,base,top,0,244)
      if(base<4){
        sweep(x,z,w+1,d+1,0,0,1,base>0?179:255)
        if(base===0&&d<300)sweep(x,z,w+4,d+4,0,0,2,228)
      }
    }
  }
  for(const b of scene.userData.hudsonBoats42||[]){
    sweep(b.x,b.z,b.w,b.d,0,b.h*.56,0,212)
    sweep(b.x,b.z,b.w+2,b.d+2,0,0,1,213)
    sweep(b.x,b.z,b.w+4,b.d+3,0,0,2,128)
  }
  const lamps=scene.getObjectByName('Hudson beacons')?.geometry?.attributes.position.array
  if(lamps)for(let i=0;i<lamps.length;i+=3){
    if(Math.abs(lamps[i])<650&&lamps[i+1]<9)
      sweep(lamps[i],lamps[i+2],4,5,0,0,3,255)
  }
  const texture=new T.DataTexture(data,width,height)
  texture.magFilter=texture.minFilter=T.LinearFilter
  texture.needsUpdate=true
  texture.name='Projected riverbank'
  return texture
}

const inputs=`
uniform vec4 season42, sun42, wave42, craft42, speed42, touch42, quality42;
// Along-channel advection is faster in the deep fairway than at the
// quays. A bounded shear keeps the sheet coherent during replay seeks.
float channel49(float x){return 1.-smoothstep(421.,641.,abs(x));}
float downstream49(float x){
  float sheltered=1.-channel49(x);
  float t=season42.x;
  return .61*t-sheltered*18.*(1.-exp(-t*.023))+
    (.91+1.54*sheltered)*sin(.051*x-.156*t);
}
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
  vec2 point=grid+vec2(0.,downstream49(grid.x));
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
uniform sampler2D sky42, banks42, waves42, shore42;
uniform vec3 haze42;
// Schlick water Fresnel (n = 1.333), GGX normal distribution and
// height-correlated Smith masking. A finite solar disc and the projected
// pixel footprint bound very narrow highlights on distant unresolved water.
float dielectric42(float cosine){
  float f=1.-clamp(cosine,0.,1.);
  return .02037+.97963*f*f*f*f*f;
}
float solarLobe42(vec3 normal,vec3 eye,float roughness){
  float nl=max(0.,dot(normal,sun42.xyz));
  float nv=max(.025,dot(eye,normal));
  vec3 h=normalize(eye+sun42.xyz+vec3(.0,.00001,.0));
  float nh=clamp(dot(normal,h),0.,1.);
  float alpha=roughness*roughness;
  float a2=alpha*alpha+.000021;
  float den=(1.-nh*nh)+nh*nh*a2;
  float D=a2/(3.141593*den*den);
  float G=.5/max(.0001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
  float F=dielectric42(dot(eye,h));
  float energy=D*G*nl*F*(.031+.53*smoothstep(.13,.79,sun42.y));
  return 1.64*energy/(1.64+energy);
}
vec2 shorelineUV42(vec2 point){
  return (point+vec2(11000.,672.))/vec2(20000.,1344.);
}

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
  vec2 current=vec2(0.,downstream49(p.x));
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
  if(quality42.w<.5){
    // While the optional normal sheet decodes, break up the aligned
    // procedural ripples with deterministic slopes fixed to moving water.
    vec2 cell42=floor((met-wind*season42.x*.48)/max(.42,.9*span));
    vec3 hash=fract(cell42.xyx*vec3(.1091,.1193,.1379));
    hash+=dot(hash,hash.zyx+19.17);
    vec2 cap=fract((hash.xy+hash.yz)*hash.zx)-.5;
    longWave=.113*sin(met*.247+.6*cos(met.yx*.144));
    fine=.213*cap+.076*sin(met*1.53+4.14*longWave);
  }
  vec2 tilt=fine*resolved+small*(.45*closeUp)+longWave*.51;
  float surfaceNoise=clamp(.5+dot(tilt,vec2(1.45,1.1)),0.,1.);
  // A small analytic ripple remains available before the texture decodes.
  vec2 micro=vec2(sin(dot(met,vec2(.61,-1.33))-.82*season42.x+6.5*longWave.x),
    cos(dot(met,vec2(1.72,.34))+1.8*season42.x+4.1*fine.y));
  vec2 slopes=swell42.xy+vec2(1.,-1.)*
    (tilt*wave42.w+.017*resolved*micro)*wave42.z;
  vec3 current50=currentNormal50(met-wind*season42.x*.41,max(length(dx),length(dy)));
  slopes+=current50.xy*wave42.z;
  float foam=.038*current50.z;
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
  vec4 edge=textureLod(shore42,shorelineUV42(point.zx),0.);
  float wall=650.-abs(point.x);
  float depth49=clamp(channel49(point.x)+.066*longWave.x-.13*edge.g,0.,1.);
  float shear49=(1.-depth49)*depth49*4.;
  float streak49=smoothstep(.25,.81,.41+longWave.y+fine.x*.49)*shear49;
  float bank=1.-smoothstep(.34,6.7,wall);
  float daylight=1.-edge.r*sun42.w;
  float ambient=1.-.52*edge.g-.24*bank;
  // Sheltered patches between the docks are calmer. The wind lane moves
  // with the current. The wake agitates the short waves locally.
  float agitation=clamp(.27+dot(longWave,vec2(.76,-.41))+.39*length(small)+
    .54*bow+.17*edge.b-.21*edge.g+.23*wave42.z,0.,1.);
  float roughness=.107+.111*agitation+.139*(1.-resolved)+.036*(1.-closeUp)+.045*streak49;
  slopes*=(.73+.52*agitation)*(.73+.27*depth49+.28*streak49);
  vec3 N=normalize(vec3(slopes.x,1.,slopes.y));
  vec3 reflected=reflect(ray,N);
  float rise=clamp(abs(reflected.y),.007,.999);
  vec2 dome=vec2(fract(atan(reflected.z,-reflected.x)*.159155),.5+.31831*asin(rise));
  vec3 sky=textureLod(sky42,dome,1.59+4.6*roughness+1.2*(1.-resolved)).rgb;
  if(rise<.7&&range42<7200.)sky=bankReflection42(point,reflected,sky);
  float facing=clamp(abs(dot(N,ray)),0.,1.);
  float fresnel=dielectric42(facing)*(1.-.81*roughness);
  vec3 water=mix(vec3(.008,.051,.069),vec3(.026,.129,.145),surfaceNoise);
  // Silt brightens the shallows while the channel absorbs red.
  water=mix(water*vec3(.82,.93,1.),vec3(.086,.143,.112)*(1.+.35*longWave.x),.68*(1.-depth49));
  water*=mix(1.,.21,season42.z)*(1.-.32*season42.y)*(.63+.37*daylight);
  vec3 sunTint=mix(vec3(1.,.94,.82),vec3(1.,.57,.268),season42.y);
  sunTint=mix(sunTint,vec3(.53,.73,1.),season42.z);
  float visibility=(1.-edge.r)*sun42.w;
  float sparkle=solarLobe42(N,-ray,roughness);
  vec3 colour=mix(water,sky,fresnel)*ambient+sunTint*visibility*sparkle;
  if(quality42.y>.5 && abs(point.x)>284. && range42<1450.){
    // Reflected pier-end lamps use actual beacon sites at 5.5 metres.
    vec2 beacon=point.zx+reflected.zx*5.5/max(.07,rise);
    float bulb=textureLod(shore42,shorelineUV42(beacon),0.).a;
    vec3 tint=point.x>0.?vec3(.36,.86,.55):vec3(1.,.34,.095);
    colour+=tint*bulb*bulb*fresnel*(.075+.41*season42.y+.85*season42.z);
  }
  if(arcTrace>.5&&range42<330.){
    float jetShadow=traceJet(point,sun42.xyz,vec3(1.),1.).g;
    colour*=1.-(1.-jetShadow)*.59*visibility;
    colour=traceJet(point,reflected,colour,.21+.60*fresnel);
  }
  float runUp=.59+.25*micro.x+.31*longWave.y;
  float foamWidth=1.-smoothstep(.29,1.6+1.85*runUp,wall);
  float bankFoam=max(foamWidth*.51,edge.b*.72)*resolved*
    smoothstep(.34,.91,surfaceNoise+.19*micro.y);
  vec3 foamTint=mix(vec3(.71,.84,.89),vec3(.79,.71,.66),season42.y);
  foamTint*=mix(1.,.27,season42.z)*(.73+.27*surfaceNoise)*ambient*(.78+.22*daylight);
  float froth49=streak49*resolved*.21*smoothstep(.65,.94,surfaceNoise);
  colour=mix(colour,foamTint,clamp(foam+bankFoam+.07*bow+froth49,0.,.98));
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

import {bind50} from './finish50.js'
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
  const shoreline=shoreline42(scene,sun,dense<100||atlas?.userData?.tier===1024||globalThis.navigator?.deviceMemory<=4)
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
    shore42:{value:shoreline},
    sky42:{value:sky||null},banks42:{value:banks},waves42:{value:atlas},
    arcToAircraft:{value:new T.Matrix4()},arcPaint:{value:new T.Color(0x057f90)},
    arcGear:{value:0},arcTrace:{value:0},arcDay:{value:night?.125:dawn?.72:1},
  }
  const material=new T.ShaderMaterial({uniforms,vertexShader:riverVertex,fragmentShader:riverFragment})
  bind50(material,c)
  const mesh=new T.Mesh(high,material)
  mesh.name='Hudson tide'
  mesh.frustumCulled=false
  const spray=plume42(uniforms)
  scene.add(mesh,spray)
  material.addEventListener('dispose',()=>{
    banks.dispose()
    shoreline.dispose()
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
    u.quality42.value.set(detail,scale?1:0,reduced?.61:1,atlas?.image?.width>2?1:0)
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
