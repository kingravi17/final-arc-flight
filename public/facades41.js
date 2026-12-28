// Footprints and roof heights come from the survey. The extract contains no
// use classification. Infer a finish, never an address or a measured feature.
import * as T from './three.js'
import {cityKit, parcelKey} from './district23.js'
import {airportLight37} from './daylight37.js'

export function plot41(id,x,z,area,high,ring,budget){
  const kit=cityKit(id),seed=.001+.998*parcelKey(x,z,kit.seed)/4294967296
  const local=['alpine','brick','highland','limestone'].includes(kit.region)
  // Rendered types: stucco, office glass, light industrial, brick, tile house.
  const type=high>22||high>11&&seed>.68?1:
    area>680&&high<18&&seed>.16?2:
    area<220&&high<8&&seed<(local?.76:.20)?4:
    seed>(local?.39:.74)?3:0
  let max=0,cs=1,sn=0,inside=false,clear=Infinity
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length],u=b.x-a.x,v=b.y-a.y
    const length=u*u+v*v
    if(!length)continue
    if(length>max){max=length;cs=u/Math.sqrt(max);sn=v/Math.sqrt(max)}
    if((a.y>z)!==(b.y>z)&&x<a.x+(z-a.y)*u/v)inside=!inside
    const t=Math.max(0,Math.min(1,((x-a.x)*u+(z-a.y)*v)/length))
    clear=Math.min(clear,(a.x+t*u-x)**2+(a.y+t*v-z)**2)
  }
  // A disc containing all four corners must fit inside even a concave roof.
  // Drop just the deck. The parapet and plant stay at the original obstacle
  // height. The extra geometry costs ten triangles plus two per parapet.
  const plant=budget>=10+ring.length*2&&inside&&clear>5&&type!==4&&
    Math.abs(x)<1150&&area>=90&&high>=3.7&&seed>.09?
    (clear>17&&area>330?2:1):0
  return {style:type+seed,cs,sn,plant}
}

// The shared sampler is the same weather dome visible in flight. No extra
// render pass, reflection target, downloaded texture or time-based shimmer.
export const close41=`
#ifdef SKY41
uniform sampler2D sky41;
#endif
float edge41(vec2 p,vec2 b,float aa){
  vec2 d=abs(p)-b;
  return 1.-smoothstep(-aa,aa,max(d.x,d.y));
}
float grid41(float t,float w,float aa){
  return (1.-smoothstep(w-aa,w+aa,abs(fract(t+.5)-.5)))*(1.-smoothstep(.15,.42,aa));
}
vec3 glass41(vec3 reflected, float fresnel, float r, vec2 cell, vec2 p, float aa, float night){
  vec3 ray=normalize(reflected+vec3(.001,.018*(r-.5),0.));
  vec3 sky=vec3(.29,.48,.61)*(1.-.93*night);
  #ifdef SKY41
    vec2 dome41=vec2(fract(atan(ray.z,-ray.x)*.159155),.5+.31831*asin(clamp(ray.y,.033,.992)));
    sky=textureLod(sky41,dome41,1.45+aa*3.).rgb;
  #endif
  float block=faHash(floor(ray.xz*23.)+floor(cell.y*.11));
  float horizon=smoothstep(-.24,.08,ray.y-.16*block);
  vec3 outside=mix(vec3(.095,.152,.19)*(.54+.82*block)*(1.-night*.91),sky,.15+.85*horizon);
  // View-dependent recess under the lintel, projecting reveals, blinds and
  // a rear wall through a pane. Bay layout stays fixed as the camera banks.
  vec2 back=p+vec2(dot(ray.xz,vec2(.22,-.27)),ray.y*.47);
  float reveal=edge41(back,vec2(.49,.48),aa);
  float shade=smoothstep(.35-r*.48-aa,.35-r*.48+aa,back.y)*step(.54,r);
  float slit=grid41(back.y*18.,.095,aa*18.);
  vec3 room=mix(vec3(.019,.032,.043),vec3(.18,.145,.11),r)*(.35+.65*reveal);
  room*=1.-.39*edge41(back+vec2(.06,.24),vec2(.22,.073),aa);
  float lamp=step(.58,r)*night;
  room+=lamp*mix(vec3(.83,.44,.15),vec3(.49,.69,.8),step(.83,r))*(.64+.38*reveal);
  room=mix(room,vec3(.44,.42,.36)*(.84-.36*slit)*(1.-.79*night),shade*.67);
  float mirror=clamp(.32+.46*fresnel+.14*r-.21*lamp,.17,.89);
  return mix(room,outside*vec3(.71,.91,1.03),mirror);
}
vec3 front41(vec3 coat,vec2 p,float width,float height,float type,float seed,
             vec3 ray,float fresnel,float sun,float night,float blur){
  bool hall=type==7.;
  bool cargo=type==2.;
  bool office=type==1.||hall;
  float storeys=max(1.,floor(height/(office?3.97:3.14)+.41));
  vec2 span=vec2(width/max(1.,floor(width/(cargo?8.5:office?1.92:3.5+seed)+.5)),height/storeys);
  vec2 cell=p/span;
  vec2 q=fract(cell)-.5;
  float aa=clamp(blur/max(.7,min(span.x,span.y)),.006,.37);
  float r=faHash(floor(cell)+floor(744.*seed));
  float pier=grid41(cell.x,.024,aa);
  float slab=grid41(cell.y,.052,aa);
  float top=height-p.y;
  float glow=1.-.93*night;
  vec3 wall=coat*(.86+.13*seed);
  float opening=0.;
  if(cargo){
    float flute=grid41(p.x*2.7,.10,blur*2.7);
    float slats=grid41(p.y*4.6,.144,blur*4.6);
    float door=edge41(vec2(q.x,p.y/4.6-.5),vec2(.38,.49),aa)*step(5.7,height);
    wall*=1.-.17*flute-.19*pier;
    wall=mix(wall,vec3(.14,.17,.19)*glow*(1.-.36*slats),door);
    wall=mix(wall,vec3(.54,.23,.056)*glow,edge41(vec2(0.,top-.68),vec2(2.,.18),blur));
    opening=edge41(vec2(q.x,top-1.78),vec2(.41,.57),aa);
  }else{
    // Stairs and corridors, narrower louvres on the vertical service core.
    float core=step(13.,width)*step(5.5,height)*step(.74,fract(floor(cell.x)*.218+seed));
    vec2 size=office?vec2(.472,hall?.459:.395):vec2(.245+.104*seed,.266);
    size=mix(size,vec2(.108,.371),core);
    wall*=1.-.37*core;
    if(type==3.){
      float row=p.y*10.;
      float mortar=max(grid41(row,.062,blur*10.),grid41(p.x*3.6+.5*mod(floor(row),2.),.041,blur*3.6));
      wall=mix(wall,vec3(.45,.395,.318)*glow,.55*mortar);
    }else{
      wall*=1.-.09*grid41(cell.x*2.,.018,aa*2.)-.15*slab;
    }
    opening=edge41(q,size,aa)*step(1.32,width);
    float surround=edge41(q,size+vec2(.036,.033),aa);
    float sill=edge41(q+vec2(0.,size.y+.029),vec2(size.x+.045,.023),aa);
    wall*=1.-.62*surround;
    wall+=vec3(.26,.25,.225)*sill*glow;
    wall*=1.-.27*pier;
    wall*=1.-.28*(1.-smoothstep(.1,.35,.5-q.y));
  }
  if(opening>.005){
    float frame=grid41(q.x,.013,aa);
    float header=grid41(q.y-.184,.012,aa);
    vec3 pane=glass41(ray,fresnel,r,cell,q,aa,night);
    pane+=vec3(.76,.66,.44)*sun*(.23+.77*r);
    pane=mix(pane,vec3(.085,.105,.123)*glow,max(frame,header)*.85);
    wall=mix(wall,pane,opening);
  }
  wall*=.54+.46*smoothstep(-.3,1.57,p.y);
  if(!cargo && p.y<3.4 && width>3.6){
    float bay=floor(width/span.x*(.26+.42*seed));
    float x=p.x-(bay+.5)*span.x;
    float portal=edge41(vec2(x,p.y-1.25),vec2(.98,1.26),blur);
    float trim=edge41(vec2(x,p.y-1.33),vec2(1.09,1.35),blur);
    float sill=edge41(vec2(x,p.y-2.74),vec2(1.43,.1),blur);
    vec3 door=mix(vec3(.031,.057,.072),vec3(.217,.152,.081),seed)*glow;
    float lit=edge41(vec2(abs(x)-.45,p.y-1.45),vec2(.364,.67),blur);
    door=mix(door,vec3(.09,.18,.25)+vec3(.36,.17,.032)*night,lit);
    door+=vec3(.51)*edge41(vec2(abs(x)-.14,p.y-1.21),vec2(.043,.19),blur);
    wall=mix(wall,vec3(.19,.17,.14)*glow,trim);
    wall=mix(wall,door,portal);
    wall*=1.-.59*edge41(vec2(x-.09,p.y-2.46),vec2(1.38,.19),blur);
    wall=mix(wall,vec3(.73,.7,.64)*glow,sill);
  }
  wall*=.66+.34*smoothstep(.08,.7,top);
  return mix(wall,coat*1.15,1.-smoothstep(.085-blur,.15+blur,top));
}
`

export function mappedMaterial41(c,sky){
  const kit=cityKit(c.a.id),night=c.time==='Night'
  const material=night?new T.MeshBasicMaterial():new T.MeshLambertMaterial()
  if(sky)material.defines={SKY41:1}
  material.onBeforeCompile=s=>{
    if(sky)s.uniforms.sky41={value:sky}
    s.uniforms.walls41={value:kit.walls.map(rgb=>new T.Color(rgb))}
    s.uniforms.roofs41={value:kit.roofs.map(rgb=>new T.Color(rgb))}
    s.uniforms.sun41={value:new T.Vector3(...airportLight37(c).direction)}
    s.uniforms.night41={value:night?1:/Dawn|Dusk/.test(c.time)?.34:0}
    const shared='varying vec3 local41;varying vec2 id41;varying vec3 face41;varying vec3 eye41;\n'
    s.vertexShader=shared+'attribute vec3 metric41;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      local41=metric41*.0625;
      id41=uv;
      face41=normal;
      eye41=position-cameraPosition;
    `)
    s.fragmentShader=shared+`
      uniform vec3 walls41[6];
      uniform vec3 roofs41[4];
      uniform vec3 sun41;
      uniform float night41;
      float faHash(vec2 p){
        vec3 t=fract(vec3(p.xyx)*vec3(.1031,.1099,.13787));
        t+=dot(t,t.yzx+19.19);
        return fract((t.x+t.y)*t.z);
      }
      ${close41}
      vec3 deck41(vec3 cap,vec2 p,float plant,float type,float seed,float aa){
        vec2 grid=type==4.?vec2(.37,.26):type==2.?vec2(.75,8.):vec2(3.4,4.6);
        float sx=grid41(p.x/grid.x,.032,aa/grid.x);
        float sy=grid41(p.y/grid.y,.021,aa/grid.y);
        float stain=faHash(floor(p/grid)+seed);
        cap*=1.-.19*sx-.25*sy+(.19*stain-.095)*(1.-smoothstep(.11,.72,aa));
        if(plant>0.){
          vec2 d=plant>1.5?vec2(3.,1.35):vec2(1.45,.8);
          cap*=1.-.58*edge41(p+vec2(.18,-.33),d+.23,aa+.36);
          cap*=1.-.21*edge41(p,d+.06,aa+.12);
          float pipes=edge41(vec2(abs(p.x)-.28,p.y-d.y-.37),vec2(.105,.39),aa);
          cap=mix(cap,vec3(.48,.52,.51),pipes);
        }
        return cap;
      }
      vec3 plant41(vec2 p,bool roof,bool solar,float aa){
        if(!roof){
          float slots=grid41(p.y*13.,.15,aa*13.);
          return vec3(.36,.395,.4)*(.74-.41*slots);
        }
        if(solar){
          float cells=max(grid41(p.x*1.35,.04,aa*1.35),grid41(p.y*1.45,.034,aa*1.45));
          return mix(vec3(.031,.062,.105),vec3(.45,.53,.59),cells);
        }
        float d=length(vec2(mod(p.x+.70,1.4)-.70,p.y));
        vec3 unit=mix(vec3(.049,.065,.076),vec3(.55,.59,.6),smoothstep(.49-aa,.55+aa,d));
        return unit+vec3(.16*grid41(d*9.,.088,aa*9.)+.22*(1.-smoothstep(.09,.16,d)));
      }
    `+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float type=floor(id41.y);
      float seed=fract(id41.y);
      bool top=face41.y>.5;
      vec2 p=local41.xy;
      float blur=clamp(.58*max(length(dFdx(p)),length(dFdy(p))),.006,3.);
      float near41=1.-smoothstep(172.,515.,length(eye41));
      float glow=1.-.93*night41;
      vec3 finish=walls41[int(floor(5.99*seed))];
      if(type==1.)finish=mix(vec3(.051,.103,.149),vec3(.193,.306,.337),seed);
      if(type==2.)finish=mix(vec3(.16,.221,.254),vec3(.58,.56,.51),seed);
      if(type==3.)finish=mix(vec3(.142,.062,.037),vec3(.435,.207,.123),seed);
      if(type>=5.){
        finish=plant41(p,top,type>5.5,blur)*glow;
      }else if(top){
        vec3 cap=roofs41[int(floor(3.99*fract(seed*18.62)))];
        if(type==4.)cap=mix(vec3(.136,.13,.113),vec3(.46,.125,.055),seed);
        if(type==2.)cap=mix(vec3(.187,.237,.259),vec3(.62,.614,.588),seed);
        if(near41>.0)cap=mix(cap,deck41(cap,p,local41.z,type,seed,blur),near41);
        finish=cap*glow;
      }else{
        vec2 district=p/vec2(type==1.?2.1:3.6,3.25);
        float fd=1.-smoothstep(.38,2.1,blur);
        float light=step(.73,faHash(floor(district)+floor(seed*73.)));
        float band=grid41(district.y-.49,.28,blur*.29)*grid41(district.x-.5,.29,blur*.29);
        vec3 distant=finish*glow*(.69+.18*seed-.37*band);
        distant+=vec3(.69,.416,.208)*night41*(.017+fd*band*light);
        if(near41>.0){
          vec3 eye=normalize(eye41),ray=reflect(eye,face41);
          float fresnel=pow(1.-clamp(abs(dot(eye,face41)),0.,1.),3.);
          float light41=pow(max(0.,dot(ray,sun41)),75.)*(1.-night41);
          vec3 close=front41(finish*glow,p,max(local41.z,.05),id41.x,type,seed,ray,fresnel,light41,night41,blur);
          distant=mix(distant,close,near41);
        }
        finish=distant;
      }
      diffuseColor.rgb=finish;
    `)
  }
  return material
}
