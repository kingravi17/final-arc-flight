// Rainwater and swell use the same metres, wind and simulation clock as the
// flight. Coordinates here are Three.js world coordinates, forward is -Z.
import * as T from './three.js'
import {airportLight37} from './daylight37.js'

const knot=.514444, sat=x=>Math.max(0,Math.min(1,x))
const windSpeed=(a,b)=>Math.hypot(a||0,b||0)
const particles=1248

// Uniform setup is separate from drawing, so pausing, seeking a replay and
// reusing a level on retry never rely on integrating a previous frame.
export function wheelWater42(f,c,profile,u,quality,reduced){
  const speed=Math.max(0,f.groundSpeed??f.v??0)*knot
  const spin=sat((speed-3)/38)
  const angle=(f.heading||0)*Math.PI/180
  const since=(at)=>at==null?99:Math.max(0,f.t-at)
  const contact=f.rolling?99:since(f.touch)
  const afterBounce=since(f.bounce)
  const pulse=Math.min(contact,afterBounce)
  const weight=Math.max(.2,Math.min(1,(f.contact?.sink||180)/760))
  const radius=f.water33?1.42:c.vis==='Storm'?1.2:c.vis==='Rain'?1:.76
  const pressure=spin*radius*(1+.23*(f.brakePressure||0))
  const burst=weight*sat(1-pulse/.48)
  const rolling=!!(f.ground||f.rolling)
  const visible=!!(c.wet&&spin>0&&(rolling||afterBounce<.41)&&
    (f.gear??1)>.92&&!f.crash&&!f.impact&&!f.parking)
  const cw=Math.cos(angle),sw=Math.sin(angle)
  u.track42.value.set(f.x,-f.z,sw,-cw)
  u.flow42.value.set(f.vx??speed*sw,-(f.vz??speed*cw),
    (f.wind??c.cross??0)*knot,(f.headwind??c.head??0)*knot)
  u.bogies42.value.set(2.86*profile.span,14.4*profile.length,
    sat((3.6-(f.attitude??0))*.4),Math.max(0,Math.min(2,pressure+burst)))
  u.contact42.value.set(rolling?contact:afterBounce,burst,visible?pressure:0,
    reduced?.45:quality<=.76?.67:1)
  return visible
}

function weatherUniforms(c){
  const gust=windSpeed(c.cross,c.head)
  const spread=Math.max(1,gust)
  const sea=(c.vis==='Storm'?1.1:c.vis==='Rain'?.72:.3)+Math.min(.93,gust/32)
  const [x,y,z]=airportLight37(c).direction
  const sun=c.vis==='Storm'?.04:c.vis==='Rain'?.14:c.vis==='Fog'?.06:
    c.time==='Night'?.13:c.vis==='Haze'?.42:1
  return {
    scene42:{value:new T.Vector4(0,1,c.time==='Night'?1:0,/Rain|Storm/.test(c.vis)?1:0)},
    solar42:{value:new T.Vector4(x,y,z,sun)},
    sea42:{value:new T.Vector4(gust<1?.8:(c.cross||0)/spread,gust<1?.6:(c.head||0)/spread,sea,0)},
    track42:{value:new T.Vector4()}, flow42:{value:new T.Vector4()},
    bogies42:{value:new T.Vector4()},contact42:{value:new T.Vector4()},
  }
}

// One instanced draw for three wheel groups. Heavy drops share a ballistic
// arc. The lighter mist loses its launch velocity and is entrained by wind.
// Project the droplet velocity into the current camera for shutter streaks.
const sprayVertex=`
// The instance matrix packs the static per-drop seed and wheel selection.
uniform vec4 track42, flow42, bogies42, contact42, scene42;
varying vec4 puff42;
void main(){
  vec4 drop42=instanceMatrix[0];
  vec3 spray42=instanceMatrix[1].xyz;
  bool nose=spray42.x>.5;
  bool mist=spray42.y>.5;
  float side=drop42.w;
  float duty=contact42.w;
  float energy=bogies42.w;
  float speed=length(flow42.xy);
  float size=mist?1.05:.38;
  float cycle=(size+.39*drop42.x)*(.65+.35*duty);
  float age=fract(drop42.z+scene42.x/cycle)*cycle;
  float progress=age/cycle;
  float wing=nose?.23:bogies42.x+.31*spray42.z;
  vec2 forward=track42.zw, right=vec2(-forward.y,forward.x);
  vec2 wheel=track42.xy+right*(side*wing)+forward*(nose?bogies42.y:0.);
  float pull=mist?3.8:1.65;
  float drag=(1.-exp(-age*pull))/pull;
  float thrust=energy*(nose?.67:1.);
  vec2 launch=right*(side*(.9+drop42.x*5.3)*thrust)
      + forward*(speed*(.14+.16*drop42.y));
  // A particle began at an earlier contact point, while the aircraft moved
  // on. Momentum is lost to air resistance, then wind moves the spray.
  vec2 ground=wheel-flow42.xy*age+launch*drag+flow42.zw*(age-drag)*.85;
  float up=(1.1+4.1*drop42.y)*min(thrust,1.55);
  float rise=mist ? up*(.34*age+.6*drag) : up*age-4.905*age*age;
  float strength=contact42.z*(nose?.4*bogies42.z:1.)*(1.-progress);
  float jet=1.-smoothstep(0.,.45,progress);
  strength*=mist?.094+.123*jet:.74;
  strength*=1.+contact42.y*.8;
  strength*=mist?smoothstep(0.,.11,progress):smoothstep(0.,.12,rise);
  if(rise<0. || age>contact42.x || strength<.003){
    gl_Position=vec4(2.,2.,2.,1.);
    puff42=vec4(0.);
    return;
  }
  vec3 centre=vec3(ground.x,.34+rise,ground.y);
  vec4 eye=modelViewMatrix*vec4(centre,1.);
  vec2 v=launch*exp(-age*pull)+flow42.zw*(1.-exp(-age*pull));
  vec2 axis=normalize((mat3(viewMatrix)*vec3(v.x,up-9.81*age,v.y)).xy+vec2(.001));
  if(mist){
    vec2 wake42=(mat3(viewMatrix)*vec3(v.x-flow42.x,up,v.y-flow42.y)).xy;
    axis=normalize(wake42+vec2((drop42.x-.5)*22.,(drop42.y-.5)*12.)+.001);
  }
  float breadth=mist ? .31+age*(1.3+drop42.y*1.8):.017+.02*drop42.x;
  float length42=mist?breadth*(1.68+1.42*drop42.x):.071+.128*drop42.y;
  vec2 quad=position.xy;
  eye.xy+=(axis*quad.y*length42+vec2(axis.y,-axis.x)*quad.x*breadth)*duty;
  puff42=vec4(quad,strength,mist?1.:0.);
  gl_Position=projectionMatrix*eye;
}
`

const sprayFragment=`
varying vec4 puff42;
uniform vec4 scene42;
void main(){
  vec2 uv=puff42.xy;
  float envelope=max(0.,1.-dot(uv,uv));
  float fog=puff42.w;
  float gain=mix(envelope,envelope*envelope*envelope,fog);
  vec3 wet=mix(vec3(.81,.89,.98),vec3(.55,.66,.77),fog);
  wet*=mix(1.,mix(.31,.16,fog),scene42.z);
  gl_FragColor=vec4(wet,clamp(gain*puff42.z,0.,.85));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

function wheelSpray(scene,u){
  let seed=702197
  const draw=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const g=new T.BufferGeometry(),n=particles
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  g.setIndex([0,1,2,0,2,3])
  const a=new Float32Array(n*16)
  for(let i=0;i<n;i++){
    a.set([draw(),draw(),draw(),(i%2)*2-1],i*16)
    a.set([(i%12)<2?1:0,Math.floor(i/2)%4<=1?1:0,Math.floor(i/2)%3===1?-1:1],i*16+4)
    a[i*16+10]=a[i*16+15]=1
  }
  const spray=new T.InstancedMesh(g,new T.ShaderMaterial({
    uniforms:u,vertexShader:sprayVertex,fragmentShader:sprayFragment,depthWrite:false,
    transparent:true,blending:T.NormalBlending
  }),n)
  spray.instanceMatrix.array.set(a)
  spray.name='Runway wheel spray'
  spray.frustumCulled=false
  spray.visible=false
  spray.renderOrder=3
  scene.add(spray)
  return spray
}

// The geometry expands from a <3 metre grid centred on the viewer, out to
// the original 24 km chart boundaries. The wave phase stays in world space.
// Angular frequency follows deep water dispersion, omega² = g * wave number.
const waveVertex=`
uniform vec4 sea42, scene42;
varying vec3 crest42;
void swell42(inout vec3 accum,vec2 p,vec2 d,float k,float w,float h,float phase){
  float a=dot(p,d)*k-scene42.x*w+phase;
  accum+=vec3(-d*(h*k*cos(a)),h*sin(a));
}
`
const waveTransform=`
    vec2 grid42=vec2(position.x,-position.y)/12000.;
    vec2 g2=grid42*grid42,g4=g2*g2,g8=g4*g4;
    vec2 centre42=clamp(cameraPosition.xz,vec2(-9900.),vec2(9900.));
    vec2 p42=centre42*(1.-abs(grid42)*g8)+grid42*(112.+658.*g2+11230.*g8);
    transformed.xy=vec2(p42.x,-p42.y);
    crest42=vec3(0.);
    float resolved42=sea42.w*(1.-smoothstep(48.,157.,length(p42-centre42)));
    if(resolved42>.001){
      vec2 dir42=sea42.xy;
      swell42(crest42,p42,dir42,.223,1.479,.32,.31);
      swell42(crest42,p42,mat2(.83,.558,-.558,.83)*dir42,.367,1.897,.165,1.53);
      swell42(crest42,p42,mat2(.63,-.777,.777,.63)*dir42,.51,2.237,.078,4.71);
      crest42*=sea42.z*resolved42;
      transformed.z+=crest42.z;
    }`

const fineSea=`
    vec2 capillary42=vec2(0.);
    float fine42=sea42.w*(1.-smoothstep(.12,1.3,footprint));
    if(fine42>.005){
      vec2 uv42=crosswind*(waterPoint49/36.)-sea42.xy*scene42.x*.018;
      vec3 tiny42=textureGrad(map,uv42,crosswind*waterDx/36.,crosswind*waterDy/36.).rgb;
      capillary42=(mix(tiny42.gb,tiny42.rg,packedSea)-.5)*crosswind*(.141+.197*rough49)*fine42;
    }
    vec3 textureSwell50=currentNormal50(waterPoint49-sea42.xy*scene42.x*.46,footprint);
    tilt+=crest42.xy+capillary42+textureSwell50.xy*min(1.27,sea42.z);
    vec3 N=normalize(vec3(tilt.x,1.,tilt.y));`

const sunTrack=`
    // Discrete glints only where the reflected ray meets the sun or moon.
    mirrored42=mirrored;
    float sharp42=clamp(.14+.86*detail,0.,1.);
    vec3 light42=mix(vec3(1.,.57,.3),vec3(1.,.96,.87),smoothstep(.08,.69,solar42.y));
    light42=mix(light42,vec3(.56,.78,1.),scene42.z);
    float lobe42=glint49(mirrored,solar42.xyz,rough49,sharp42);
    float crestFoam42=smoothstep(.26,.55,crest42.z-.74*dot(tilt,sea42.xy));
    float white42=max(crestFoam42,textureSwell50.z*.64)*smoothstep(.025,.31,cap+.003)*.64;
    waterColor=mix(waterColor*(1.+.24*crest42.z),vec3(.73,.87,.93)*seaLight,white42);
    waterColor+=light42*lobe42*solar42.w*(.64+.36*sharp42);
    outgoingLight=waterColor;`

import {bind50} from './finish50.js'
function coastal42(ocean,u,c){
  const mat=ocean.material
  const prior=mat.onBeforeCompile, key=mat.customProgramCacheKey()
  const base=ocean.geometry
  const n=globalThis.matchMedia?.('(pointer:coarse)').matches?64:96
  const dense=new T.PlaneGeometry(24000,24000,n,n)
  // The renderer disposes the active geometry at shutdown. The alternate
  // grid must also be released even if a restart occurred at high altitude.
  mat.addEventListener('dispose',()=>{(ocean.geometry===dense?base:dense).dispose()})
  mat.customProgramCacheKey=()=>key+':coastal42'
  mat.onBeforeCompile=function(shader,renderer){
    prior.call(this,shader,renderer)
    Object.assign(shader.uniforms,u)
    bind50(shader,c)
    shader.vertexShader=waveVertex+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n'+waveTransform)
      .replace('toWave=(modelMatrix*vec4(position,1.)','toWave=(modelMatrix*vec4(transformed,1.)')
      .replace('waveSpace=vec2(position.x,-position.y','waveSpace=vec2(transformed.x,-transformed.y')
    shader.fragmentShader='varying vec3 crest42; vec3 mirrored42; uniform vec4 solar42,sea42,scene42;\n'+shader.fragmentShader
      .replace('vec3 N=normalize(vec3(tilt.x,1.,tilt.y));',fineSea)
      .replace('outgoingLight=waterColor;',sunTrack)
  }
  // Three uses a single program for both grids. Unresolved swells cost
  // two triangles above the airfield, as in the original water sheet.
  return amount=>{ocean.geometry=amount>0?dense:base}
}

export function water42(scene,c,ocean){
  const coast=!!(ocean&&(c.geo||ocean.userData.coast49)&&['coast','island'].includes(c.a.type))
  if(!c.wet&&!coast)return
  const u=weatherUniforms(c)
  const spray=c.wet&&wheelSpray(scene,u)
  const oceanDetail=coast&&coastal42(ocean,u,c)
  function update(f,camera,profile,quality=1,reduced=false,hero=false){
    u.scene42.value.x=f.t??0
    u.scene42.value.y=reduced?0:quality>.76&&!hero?1:0
    if(spray){
      const active=wheelWater42(f,c,profile,u,quality,reduced)
      spray.visible=active&&camera.position.distanceToSquared(ground.set(f.x,0,-f.z))<350000
      spray.count=reduced||quality<=.76?particles/3:hero||quality<=1?particles*2/3:particles
    }
    if(oceanDetail){
      const altitude=camera.position.y-ocean.position.y
      const fade=sat((175-altitude)/128)
      const amount=quality>.76?fade*fade*(3-2*fade):0
      u.sea42.value.w=amount
      oceanDetail(amount)
    }
  }
  const ground=new T.Vector3()
  update.coast=coast
  update.uniforms=u
  return update
}

// Reflect each recessed lamp in the plane of its own puddle. Its reflection
// moves with the viewer. Stretched lobes break up at rough aggregate and
// rain rings. Spacing and colours follow the actual rows in field14.js.
export const wetUniforms42=`
uniform vec4 scene42,track42,flow42,bogies42,contact42;
uniform float length42;
vec2 rainTilt42(vec2 p,float tick,float span){
  vec2 cell=floor(p);
  vec3 state=fract(cell.xyx*vec3(.0931,.1073,.0899));
  state+=dot(state,state.yzx+24.27);
  vec3 shift=fract((state.zyx+state.yyz)*state.xxy);
  vec2 offset=fract(p)-(.23+.54*shift.xy);
  float r=length(offset);
  float age=fract(tick*1.63+shift.z);
  float wave=r-.234*age;
  float window42=1.-smoothstep(.012,.035+span,abs(wave));
  return offset/max(.002,r)*window42*(1.-age)*sin(wave*140.);
}
vec3 stripLight42(vec2 p,vec3 reflected,vec2 px,float lane){
  float centre=lane==.55?1.:0.;
  float gap=mix(46.,15.,centre),h=mix(.40,.11,centre);
  vec2 q=p+reflected.xz*h/max(.019,reflected.y);
  float station=floor(-q.y/gap+.5)*gap;
  if(station<centre*15. || station>length42-7.*centre)return vec3(0.);
  vec2 d=vec2(q.x-lane,q.y+station);
  vec2 axis=normalize(reflected.xz+vec2(.0001));
  float wide=dot(vec2(-axis.y,axis.x),d);
  float along=dot(d,axis);
  float smoothness=1.-smoothstep(.05,.48,reflected.y);
  vec2 limit=mix(vec2(.15,.32),vec2(.48,9.),smoothness)*mix(1.,.42,centre);
  vec2 size=max(limit,.7*px);
  vec2 scaled=vec2(wide,along)/size;
  float a=dot(scaled,scaled);
  float lobe=1./(1.+a*1.6);
  vec3 colour=vec3(.98,.81,.54);
  if(centre>.5){
    colour=(length42-station<300. || (length42-station<900.&&mod(station,30.)<1.)) ?
      vec3(1.,.041,.017) : vec3(1.,.953,.782);
  }else if(length42-station<560.)colour=vec3(1.,.42,.084);
  float coverage=limit.x*limit.y/(size.x*size.y);
  return colour*lobe*(.57+lobe)*coverage*(1.-.35*centre);
}
`

export const wetReflection42=`
  vec3 sight42=arcSurfacePoint-cameraPosition;
  vec3 ray42=normalize(sight42);
  float range42=length(sight42);
  vec2 edge42=arcSurfacePoint.xz;
  vec2 px42=fwidth(edge42);
  float span42=max(px42.x,px42.y);
  // The low-frequency sheen follows drainage; wheel tracks briefly clear it.
  float water42=smoothstep(.12,.87,asphaltTex.g*.85+asphaltTex.b*.15);
  vec2 trail42=edge42-track42.xy;
  float behind42=-dot(trail42,track42.zw);
  float across42=dot(trail42,vec2(-track42.w,track42.z));
  float ruts42=1.-smoothstep(.21,.59+.53*px42.x,abs(abs(across42)-bogies42.x));
  float tail42=smoothstep(0.,.77,behind42)*(1.-smoothstep(8.,45.,behind42));
  water42*=1.-.91*tail42*ruts42*min(1.,contact42.z);
  float glitter42=1.-smoothstep(.09,.76,span42);
  vec2 wave42=vec2(.0);
  if(glitter42>.002){
    wave42=(asphaltTex.rb-.5)*vec2(.064,.031)*(1.-.54*water42);
    if(scene42.w>.5 && scene42.y>.5 && span42<.085){
      vec2 ripple=rainTilt42(edge42*2.23,scene42.x,span42);
      wave42+=ripple*(.058*water42)*(1.-smoothstep(.018,.085,span42));
    }
  }
  vec3 rippleN42=normalize(vec3(glitter42*wave42.x,1.,glitter42*wave42.y));
  vec3 bounced42=reflect(ray42,rippleN42);
  bounced42.y=max(.009,abs(bounced42.y));
  vec2 sky42=vec2(fract(atan(bounced42.z,-bounced42.x)*.159155),
    .5+.31831*asin(clamp(bounced42.y,.019,.994)));
  float fresnel42=.021+.979*pow(1.-clamp(dot(-ray42,rippleN42),0.,1.),5.);
  float mirror42=(.17+.66*water42)*(.175+.825*fresnel42);
  vec3 reflected42=textureLod(arcDome,sky42,3.6-1.86*water42).rgb;
  reflected42=traceJet(arcSurfacePoint,bounced42,reflected42,.9);
  outgoingLight=mix(outgoingLight,reflected42,mirror42*(1.-.67*scene42.z)*
    (1.-.71*smoothstep(96.,715.,range42)));
  if(range42<490.){
    vec3 streak42=stripLight42(edge42,bounced42,px42,edge42.x>0.?25.36:-25.36);
    streak42+=stripLight42(edge42,bounced42,px42,.55);
    float brightness42=mix(.19,.84,scene42.z)*(.25+water42*.96);
    outgoingLight+=brightness42*streak42*(1.-smoothstep(140.,490.,range42));
  }
`
