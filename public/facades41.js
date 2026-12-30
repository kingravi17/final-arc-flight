// Footprints and roof heights come from the survey. The extract contains no
// use classification. Infer a finish, never an address or a measured feature.
import {bind50,facade50,finish53} from './finish50.js'
import {detail47,sample47,roof47,wall47} from './material47.js'
import {shading48,roofs48,walls48} from './horizonLook48.js'
import {materialMap42} from './material42.js'
import {sheet45,incoming45,sheetName50} from './surface15.js'
import * as T from './three.js'
import {cityKit, parcelKey} from './district23.js'
import {airportLight37} from './daylight37.js'

// All streamed districts, terminals and the tower share the same decoded
// plate and GPU allocation. A negative mix selects the old offline layout.
// Decode may finish after takeoff. Ease in the new relief on the existing
// meshes, without a shader recompile, geometry swap or second sampler.
const layers52=new WeakMap()
export function bindPlates52(s,texture){
  if(!texture)return
  s.uniforms.fronts45={value:texture}
  s.uniforms.bake52=layers52.get(texture)
}
let current52
export function plates45(c){
  const requested=sheetName50(c,'facade52')
  const name=[requested,'facade52','facades45'].find(k=>sheet45(k)||incoming45(k))
  if(!name||((c?.hudson||c?.carrier)&&name==='facades45'))return null
  if(current52?.name===name)return current52.texture
  const img=sheet45(name),job=incoming45(name)
  const initial=img||document.createElement('canvas')
  if(!img)initial.width=initial.height=1
  const texture=new T.CanvasTexture(initial)
  texture.name=name
  texture.colorSpace=T.SRGBColorSpace
  const slot={name,texture}
  let gain=img?(name==='facades45'?-1:1):0, start
  layers52.set(texture,{get value(){
    if(start===undefined)return gain
    const t=Math.min(1,(performance.now()-start)/540)
    gain=t*t*(3-2*t)
    if(t>=1)start=undefined
    return gain
  }})
  // Dispose the high-resolution copy when switching to a lower preset.
  // Leave the decoded source in the existing terrain cache.
  current52?.texture.dispose()
  current52=slot
  if(!img){
    function install(image){
      if(current52!==slot)return
      if(!image){
        // A manifest with older cached art can still be played offline.
        if(slot.name!=='facades45'){
          const backup=sheet45('facades45'),pending=incoming45('facades45')
          if(backup||pending){
            texture.name=slot.name='facades45'
            if(backup)install(backup)
            else pending.then(install)
            return
          }
        }
        current52=null
        return
      }
      texture.dispose()
      texture.image=image
      texture.needsUpdate=true
      if(slot.name==='facades45')gain=-1
      else start=performance.now()
    }
    job.then(install)
  }
  return texture
}

export function plot41(id,x,z,area,high,ring,budget,urban=false){
  const kit=cityKit(id),seed=.001+.998*parcelKey(x,z,kit.seed)/4294967296
  const local=['alpine','brick','highland','limestone'].includes(kit.region)
  // Rendered types: stucco, office glass, light industrial, brick, tile house.
  const prism=(seed*19.811)%1
  // Preserve the local high-rise mix. A height cut alone turns an entire
  // business district into copies of a single blue curtain-wall office.
  const masonry=kit.region==='brick'||kit.region==='limestone'||id==='SFO'
  const glass=high>22?prism<(high>115?.92:masonry?.50:.67):high>11&&seed>.68
  const type=glass?1:high>22?(masonry&&prism>.89?3:0):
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
    (urban||Math.abs(x)<1150)&&area>=90&&high>=3.7&&seed>.09?
    (clear>17&&area>330?2:1):0
  return {style:type+seed,cs,sn,plant}
}

// A single, linear-light detail pass. Coordinates use physical roof metres or
// the *same* bay and floor counts as the modelled window recesses. The whole
// building gets a deterministic bay offset, never a camera-dependent crop.
// DOM images are flipped in Y by WebGL. The Blender quadrants are curtain
// wall / stucco over warehouse / roof. Old offline art has a separate layout.
export const bakedPlates52=`
#ifdef FA_PLATES45
uniform sampler2D fronts45;
#ifdef FA_BAKED53
const float bake52=1.;
#else
uniform float bake52;
#endif
bool valid45(){return bake52<0.;}
vec3 swatch45(vec2 uv,vec2 quadrant,float pixels){
  float side=float(textureSize(fronts45,0).x)*.5;
  float lod=clamp(log2(max(1.,pixels*side)),0.,max(0.,log2(side)-3.));
  float margin=.57*exp2(ceil(lod))/side;
  return textureLod(fronts45,(clamp(fract(uv),vec2(margin),vec2(1.-margin))+quadrant)*.5,lod).rgb;
}
vec3 imprint52(vec3 base,vec2 cells,vec2 size52,float stock,float seed,float night,float strength){
  bool roof=stock==3.,glass=stock==1.,cargo=stock==2.;
  vec2 rate=roof?vec2(1./(16.+4.*fract(seed*89.371))):vec2(1./6.,.25);
  vec2 footprint=size52*rate;
  float pixels=.61*max(footprint.x,footprint.y);
  float weight=bake52*strength*(1.-smoothstep(.05,.204,pixels));
  if(weight<.002)return base;
  vec2 shift=fract(seed*vec2(234.51,71.31));
  vec2 st=roof&&shift.y>.5?cells.yx:cells;
  if(shift.x>.5)st.x=-st.x;
  vec2 uv=st*rate+(roof?shift:floor(shift*vec2(6.,4.))*rate);
  if(roof){
    // Mirror the vent groups per tile, so long decks do not repeat
    // one alignment. Keep the mip footprint continuous at folds.
    vec2 tile=floor(uv);
    vec2 flip=step(vec2(.5),fract(tile*vec2(.618034,.414214)+shift));
    uv=mix(uv,-uv,flip);
  }
  vec2 corner=roof?vec2(1.,0.):glass?vec2(0.,1.):cargo?vec2(0.):vec2(1.);
  vec3 color=swatch45(uv,corner,pixels);
  // Preserve the underlying climate palette, local sun, reflected sky,
  // procedural shadows, shop lighting and emissive interiors. The Cycles
  // bake carries material colour, reveals, cast shadows and micro-contrast.
  float grey=dot(color,vec3(.2126,.7152,.0722));
  float mean=roof?.2356:glass?.2051:cargo?.2773:.3405;
  vec3 relief=clamp(mix(vec3(grey),color,glass?.55:.42)/mean,vec3(.22),vec3(2.21));
  float lit=night*smoothstep(.025,.21,max(base.r,max(base.g,base.b)));
  vec3 exposed=base*relief;
  // Maintain visible bevels in dark paint without a constant night glow.
  exposed+=max(vec3(0.),color-mean)*.126*(1.-night);
  return mix(base,exposed,weight*(1.-.78*lit));
}
// Same pitch as front41 and the analytic skyline filter. Keep loading
// bays clear below the lintel and leave the skirts buried under terrain.
vec3 cladding52(vec3 base,vec2 p,vec2 size52,vec2 span,float stock,float seed,float night,float strength){
  if(bake52<=0.||strength<=.001||span.x<=1.4||span.y<=1.5||p.y<0.||p.y>span.y)return base;
  float course=fract(seed*19.033);
  float gap=stock==1.?1.61+.81*course:stock==2.?7.25+2.6*course:3.2+1.41*course;
  float level=stock==1.?3.62+.61*course:3.+.35*course;
  vec2 rate=max(vec2(1.),floor(span/vec2(gap,level)+vec2(.5,.41)))/span;
  if(stock==2.)strength*=mix(.16,1.,smoothstep(3.7,5.4,p.y));
  return imprint52(base,p*rate,size52*rate,stock,seed,night,strength);
}
#else
const float bake52=0.;
#endif
`

// The shared sampler is the same weather dome visible in flight. No extra
// render pass, reflection target, downloaded texture or time-based shimmer.
export const close41=`
#ifdef SKY41
uniform sampler2D sky41;
#endif
${bakedPlates52}
#ifdef FA_PLATES45
vec3 panes45(vec2 cells,float seed,float blur,float glazed){
  vec2 offset=floor(fract(seed*vec2(234.51,71.31))*vec2(6.,4.));
  return swatch45((cells+offset)/vec2(6.,4.),vec2(0.,glazed),blur*.138);
}
// Preserve regional paint, pitch, flashing, skylights and ventilation.
// Variations in seam reflectivity and grime continue beyond the near LOD.
vec3 roof45(vec3 cap,vec2 p,float type,float seed,float blur){
  float visibility=1.-smoothstep(.57,2.7,blur);
  if(visibility<.001||type==4.||!valid45())return cap;
  float panels=max(float(type==2.),step(.57,seed));
  float width=mix(12.2,18.6,fract(37.1*seed));
  vec2 uv=p/vec2(width,width*(1.12+.6*seed))+fract(seed*vec2(36.29,12.49));
  vec3 tex=swatch45(uv,vec2(1.,1.-panels),1.48*blur/width);
  float light=dot(tex,vec3(.21,.72,.07));
  float gain=clamp(.63+light*1.6,.5,1.48);
  return mix(cap,cap*gain+tex*.037,visibility*(.67+.22*panels));
}
#endif
float edge41(vec2 p,vec2 b,float aa){
  vec2 d=abs(p)-b;
  return 1.-smoothstep(-aa,aa,max(d.x,d.y));
}
float grid41(float t,float w,float aa){
  return (1.-smoothstep(w-aa,w+aa,abs(fract(t+.5)-.5)))*(1.-smoothstep(.15,.42,aa));
}

// One optional atlas, arranged in 4 m tiles. Choose LOD from the unwrapped
// metre grid so a wrapped coordinate never causes a lower-resolution flash.
// A half-texel inset on the selected mip keeps adjacent materials separate.
#ifdef FA_MATERIAL42
uniform sampler2D materials42;
#endif
vec3 surface42(vec3 color,vec2 p,vec2 tile,float blur,float amount){
  #ifdef FA_MATERIAL42
  float visible=1.-smoothstep(.085,.42,blur);
  if(visible>.001){
    float pixels=max(2.,float(textureSize(materials42,0).x)*.5);
    float lod=clamp(log2(max(1.,blur*pixels*.5)),0.,max(0.,log2(pixels)-4.));
    float inset=exp2(ceil(lod))*.51/pixels;
    vec2 st=clamp(fract(p*.25),vec2(inset),vec2(1.-inset));
    vec3 texel=textureLod(materials42,(st+tile)*.5,lod).rgb;
    color*=mix(vec3(1.),clamp(texel*4.672,vec3(.28),vec3(2.2)),visible*amount);
  }
  #endif
  return color;
}

// Room depth is simulated inside the original wall. Intersect a view ray
// with the ceiling, side walls, back and floor in one branch-free box test.
// Curtains and the nearer furniture plane move across the rear wall when
// the plane passes. The occupancy pattern stays anchored to the property.
vec3 room42(vec2 p,vec3 direction,float aspect,float r,float lamp,vec3 tint,float aa){
  vec3 origin=vec3(.5+p*vec2(.88,.83),0.);
  vec3 ray=direction/vec3(max(.32,aspect),1.,1.12+1.25*r);
  vec3 times=mix(origin,1.-origin,step(vec3(0.),ray))/max(abs(ray),vec3(.0001));
  float depth=min(min(times.x,times.y),times.z);
  vec3 hit=clamp(origin+depth*ray,0.,1.);
  float back=smoothstep(.94,1.,hit.z);
  float floorMask=1.-smoothstep(.0,.045,hit.y);
  float ceiling=smoothstep(.955,1.,hit.y);
  float side=clamp(1.-back-floorMask-ceiling,0.,1.);
  float shadow=.43+.57*smoothstep(.0,.23,min(hit.y,1.-hit.y));
  float day=.056+.106*r;
  vec3 light=mix(vec3(.73,.81,.91)*day,tint*(.34+.39*r),lamp);
  vec3 room=light*(.63+.24*back+.24*side*hit.x-.32*floorMask+.49*ceiling);
  float art=edge41(hit.xy-vec2(.28+.38*r,.58),vec2(.172,.125),aa)*back;
  float strip=edge41(hit.xz-.5,vec2(.29,.051),aa)*ceiling;
  room*=mix(shadow,.91,max(floorMask,ceiling))*(1.-.72*art);
  room+=strip*(.16+1.78*lamp)*tint;
  vec2 desk=origin.xy+ray.xy*(.37/max(.02,ray.z));
  float furnishing42=fract(31.73*r);
  float deskPlane=step(.37,hit.z)*step(.22,furnishing42);
  float couch=step(.65,furnishing42);
  float centre=.24+.51*fract(r*13.24);
  float top=edge41(desk-vec2(centre,.266),vec2(.347,.028),aa);
  float seat=edge41(desk-vec2(centre-.117,.197),vec2(.083+.24*couch,.159),aa);
  float panel=edge41(desk-vec2(centre+.09,.399),vec2(.104,.073),aa)*(1.-couch);
  room*=1.-(.82-.32*couch)*deskPlane*max(max(top,panel),seat);
  room+=panel*deskPlane*vec3(.047,.112,.17)*step(.56,r);
  return room;
}

vec3 glass41(vec3 reflected, float fresnel, float r, vec2 cell, vec2 p, float aa, float night,
             vec2 normal42, float aspect, float seed){
  vec3 ray=normalize(reflected+vec3(.001,.015*(r-.5),0.));
  float bearing=atan(ray.z,-ray.x)*.159155;
  vec3 sky=vec3(.29,.48,.61)*(1.-.93*night);
  #ifdef SKY41
    vec2 dome41=vec2(fract(bearing),.5+.31831*asin(clamp(ray.y,.009,.992)));
    sky=textureLod(sky41,dome41,1.19+aa*3.).rgb;
  #endif
  // Soft skyline reflection below the sky dome. Varying glass tint is
  // subtle across a whole bay, with a different exposure on each pane.
  float blockX=bearing*57.+seed*33.;
  float block=faHash(vec2(floor(blockX),floor(seed*800.)));
  float horizon=smoothstep(-.04-aa,.04+aa,ray.y-.129*block);
  float ground=1.-smoothstep(-.27,-.02,ray.y);
  vec3 lower=mix(vec3(.066,.088,.108)*(.4+1.1*block),vec3(.121,.129,.133),ground);
  float band=grid41(ray.y*43.,.11,aa*2.);
  lower*=1.-.34*band;
  vec3 outside=mix(lower*(1.-night*.92),sky,.055+.945*horizon);
  float suite=faHash(floor(cell*vec2(.33334,1.))+floor(142.*seed));
  float lamp=smoothstep(.47,.56,.4*suite+.6*r)*night;
  vec3 tint=mix(vec3(1.,.551,.247),vec3(.52,.755,1.),smoothstep(.48,.72,suite));
  vec3 room=mix(vec3(.027,.043,.062),tint*.57,lamp);
  vec2 N=normalize(normal42+vec2(.000001));
  vec3 view=vec3(dot(ray.xz,vec2(N.y,-N.x)),ray.y,max(.025,dot(ray.xz,N)));
  float detail=1.-smoothstep(.047,.16,aa);
  if(detail>.0){
    vec3 interior=room42(p,view,aspect,r,lamp,tint,aa);
    // Blind plane behind the pane with individual Venetian slats. Other
    // suites have side curtains, warm uplighting and bare corner glazing.
    vec2 blind=p+.053*view.xy/max(.23,view.z);
    float shade=smoothstep(.51-r*.53-aa,.51-r*.53+aa,blind.y)*step(.59,suite);
    float folds=grid41(blind.x*11.,.18,aa*11.);
    float curtain=smoothstep(.26+r*.17-aa,.26+r*.17+aa,abs(blind.x))*step(suite,.37);
    float slit=grid41(blind.y*19.,.125,aa*19.);
    interior=mix(interior,vec3(.25,.232,.21)*(.89-.37*folds)*(1.-.87*night+.73*lamp),curtain);
    interior=mix(interior,vec3(.41,.39,.35)*(.79-.36*slit)*(1.-.86*night+.81*lamp),shade*.9);
    room=mix(room,interior,detail);
  }
  float mirror=clamp(.33+.5*fresnel+.14*r-.21*lamp,.15,.94);
  vec3 glaze=mix(vec3(.71,.86,1.02),vec3(.88,.99,.935),seed);
  #ifdef FA_PLATES45
    // The atlas modulates the sky reflection. Preserve the illuminated
    // interior and real viewing-angle dependence as the camera moves.
    if(valid45()){
      vec3 panel45=panes45(cell,seed,aa*3.4,1.);
      outside*=clamp(vec3(.68)+panel45*1.55,vec3(.66),vec3(1.43));
    }
  #endif
  return mix(room,outside*glaze,mirror);
}

// Close surface pass above existing roof colour and hardware. Texture
// coordinates are anchored to the building's long axis, never to the eye.
vec2 skylightGrid45(float seed){
  // Keep distant louvers and close glazing on the same roof modules.
  return vec2(8.8+11.9*fract(342.1*seed),10.7+9.3*fract(814.9*seed));
}
vec3 coping42(vec3 cap,vec2 p,float type,float seed,float blur,float night){
  bool tile=type==4.,metal=type==2.;
  vec2 surface=tile?vec2(1.,1.):metal?vec2(0.,0.):vec2(0.,1.);
  cap=surface42(cap,p+vec2(seed*7.,seed*2.),surface,blur,.78);
  float focus=1.-smoothstep(.12,.43,blur);
  if(focus<.001)return cap;
  vec3 detail=cap;
  if(tile){
    float stepY=p.y*3.72;
    float overlap=grid41(stepY,.055,blur*3.72);
    float x=p.x*3.16+.5*mod(floor(stepY),2.);
    float barrel=.5+.5*cos(6.2831853*x);
    float slope=1.-.27*overlap-.17*barrel+.11*grid41(x-.36,.142,blur*3.16);
    detail*=mix(1.,slope,1.-smoothstep(.048,.131,blur));
  }else if(metal){
    float edge=grid41(p.x*1.25-.077,.038,blur*1.25);
    float seam=grid41(p.x*1.25,.064,blur*1.25);
    float rivets=grid41(p.y*1.61,.035,blur*1.61)*seam;
    detail*=1.-.29*seam+.27*edge-.47*rivets;
    vec2 scale=skylightGrid45(seed);
    vec2 frame=(fract(p/scale+.5+vec2(.5,.23))-.5)*scale;
    float shade=edge41(frame+vec2(.19,-.24),vec2(.93,3.77),.24+blur);
    float flashing=edge41(frame,vec2(.91,3.78),blur);
    float glass=edge41(frame,vec2(.78,3.62),blur);
    float bars=grid41(frame.y/1.2,.047,blur*.83);
    vec3 trim=vec3(.42,.465,.48);
    vec3 panes=mix(vec3(.067,.143,.187),trim,bars);
    panes+=vec3(.49,.27,.111)*night*step(.65,seed)*(1.-bars);
    detail=mix(detail*(1.-.53*shade),mix(trim,panes,glass),flashing);
  }else{
    vec2 grid=p/vec2(4.8,5.7);
    float seam=max(grid41(grid.x,.007,blur/4.8),grid41(grid.y,.007,blur/5.7));
    float grading=faHash(floor(grid)+floor(142.*seed));
    detail*=.942+.116*grading-.22*seam;
    vec2 drain=(fract(grid)-.075)*vec2(4.8,5.7);
    float ring=length(drain);
    float catchment=step(.74,grading);
    float socket=(1.-smoothstep(.089-blur,.115+blur,ring))*catchment;
    detail*=1.-.81*socket-.14*catchment*(1.-smoothstep(.07,.51,ring));
    float grate=grid41(drain.x*13.,.21,blur*13.);
    detail+=vec3(.11)*socket*grate;
  }
  return mix(cap,detail,focus);
}
vec3 front41(vec3 coat,vec2 p,float width,float height,float type,float seed,
             vec3 ray,float fresnel,float sun,float night,float blur,vec2 normal42){
  bool hall=type==7.;
  bool cargo=type==2.;
  bool office=type==1.||hall;
  float course=fract(seed*19.033);
  float storeys=max(1.,floor(height/(office?3.62+course*.61:3.+.35*course)+.41));
  float spacing=cargo?7.25+2.6*course:office?1.61+.81*course:3.2+1.41*course;
  vec2 span=vec2(width/max(1.,floor(width/spacing+.5)),height/storeys);
  vec2 cell=p/span;
  vec2 q=fract(cell)-.5;
  float aa=clamp(blur/max(.7,min(span.x,span.y)),.004,.37);
  float r=faHash(floor(cell)+floor(744.*seed));
  float pier=grid41(cell.x,.024,aa);
  float slab=grid41(cell.y,.052,aa);
  float top=height-p.y;
  float glow=1.-.93*night;
  vec2 tile=cargo?vec2(0.,0.):vec2(type==3.?1.:0.,type==3.?0.:1.);
  vec3 wall=surface42(coat,p+vec2(13.23*seed,0.),tile,blur,office?.26:.76);
  #ifdef FA_PLATES45
    if(!office&&type!=3.&&valid45()){
      vec3 stone45=swatch45(p/vec2(10.,8.)+seed,vec2(1.),blur*.16);
      wall*=clamp(vec3(.74)+stone45*1.25,vec3(.63),vec3(1.34));
    }
  #endif
  float fade=1.-smoothstep(.12,.45,blur);
  // Anchor finish variation to the concrete bays and edge drainage.
  float wet=faHash(vec2(floor(p.x*3.),floor(seed*443.)));
  float tracks=(wet-.5)*.18*fade*(1.-smoothstep(.11,3.,top));
  wall*=.86+.13*seed+tracks;
  float opening=0.;
  vec2 halfPane=vec2(.41,.56);
  vec2 aperture=q;
  float rail=0.;
  if(cargo){
    float flute=grid41(p.x*2.7,.10,blur*2.7);
    float slats=grid41(p.y*4.6,.144,blur*4.6);
    vec2 center=vec2(q.x,p.y/4.6-.5);
    float door=edge41(center,vec2(.38,.49),aa)*step(5.7,height);
    float seal=edge41(center,vec2(.396,.523),aa)*step(5.7,height);
    wall*=1.-.17*flute-.19*pier;
    wall*=1.-.69*seal;
    vec3 roller=mix(vec3(.123,.156,.176),vec3(.384,.411,.417),course);
    roller*=1.-.35*slats-.27*smoothstep(.28,.52,center.y);
    // Recessed loading bays, plinth and rain streaks break up long
    // industrial walls. The seed and bay never depend on the camera.
    float bay45=faHash(vec2(floor(cell.x),floor(293.*seed)));
    float open45=step(.77,bay45)*smoothstep(.2,.8,top/height);
    roller*=.74+.39*bay45;
    roller*=1.-open45*(1.-smoothstep(2.55,2.83,p.y))*.88;
    wall=mix(wall,roller*glow,door);
    wall*=.92+.15*bay45-.34*(1.-smoothstep(.2,1.3,p.y))
      -.21*grid41(cell.x,.036,aa)-.13*grid41((top-3.28)/3.35,.022,blur*.298);
    float drain45=(1.-smoothstep(.024+aa,.042+aa,abs(q.x-.455)))*step(.61,bay45);
    wall*=1.-drain45*.31-.34*step(.01,top)*(1.-smoothstep(.08,.58,top));
    vec3 band=mix(vec3(.57,.19,.047),vec3(.037,.155,.264),step(.6,course));
    wall=mix(wall,band*glow,edge41(vec2(0.,top-.68),vec2(2.,.18),blur));
    aperture=vec2(q.x,(1.93-top)*.76);
    halfPane=vec2(.41,.43);
  }else{
    float core=step(13.,width)*step(5.5,height)*step(.805,fract(floor(cell.x)*.218+seed));
    float ribbon=step(.63,course)*step(10.,width)*float(!office);
    vec2 size=office?vec2(.456+.033*course,hall?.459:.323+.098*seed):vec2(.225+.139*seed,.239+.08*course);
    size=mix(size,vec2(.439,.251),ribbon);
    halfPane=mix(size,vec2(.113,.382),core);
    float stepBack=office?.014:.046;
    // Layered sill, inset reveals, shadow below the cap and top coping.
    float shadow=edge41(q+vec2(.007,.039),halfPane+vec2(.038,stepBack+.028),aa*1.6);
    float lip=edge41(q,halfPane+vec2(.038,stepBack),aa);
    float surround=edge41(q,halfPane+vec2(.023,.021),aa);
    float sill=edge41(q+vec2(0.,halfPane.y+.029),vec2(halfPane.x+.045,.018),aa);
    wall*=1.-.35*core-.43*shadow;
    if(type==3.){
      float row=p.y*9.7;
      float mortar=max(grid41(row,.052,blur*9.7),grid41(p.x*3.93+.5*mod(floor(row),2.),.03,blur*3.93));
      wall=mix(wall,vec3(.492,.44,.376)*glow,.47*mortar);
    }else{
      wall*=1.-.086*grid41(cell.x*2.,.018,aa*2.)-.17*slab;
    }
    vec3 lintel=mix(coat*.65,vec3(.49,.47,.423)*glow,course);
    wall=mix(wall,lintel*(.69+.27*smoothstep(-.4,.4,q.y)),lip);
    wall*=1.-.74*surround;
    wall+=vec3(.37,.341,.296)*sill*glow;
    wall*=1.-.25*pier;
    wall*=1.-.18*(1.-smoothstep(.1,.35,.5-q.y));
    // Some apartment blocks have metal railings across low sills.
    float gallery=step(.68,fract(seed*7.13))*step(.1,cell.y-1.)*float(!office)*step(2.5,span.x);
    float fence=edge41(q+vec2(0.,.199),vec2(halfPane.x+.06,.118),aa);
    float bar=grid41(cell.x*22.,.084,aa*22.);
    rail=gallery*max(fence*bar,edge41(q+vec2(0.,.084),vec2(halfPane.x+.062,.012),aa));
  }
  opening=edge41(aperture,halfPane,aa)*step(1.32,width)*smoothstep(-.24,.02,p.y);
  if(opening>.005){
    vec2 size=halfPane*span;
    if(cargo)size.y=.57;
    float aspect=size.x/max(size.y,.1);
    float denom=max(.021,min(size.x,size.y));
    float paneAA=clamp(.53*blur/denom,.003,.34);
    vec2 paneCoord=aperture/(2.*halfPane);
    vec2 N=normalize(normal42+vec2(.000001));
    vec2 slope=vec2(dot(ray.xz,vec2(N.y,-N.x)),ray.y)/max(.22,dot(ray.xz,N));
    vec2 inset=paneCoord+clamp(slope*vec2(.5/max(.2,aspect),.5)*(office?.033:.1),vec2(-.38),vec2(.38));
    float reveal=edge41(inset,vec2(.494),paneAA);
    float header=1.-smoothstep(.006,.012+paneAA,abs(inset.y-.224));
    float bars=1.-smoothstep(.011,.016+paneAA,abs(inset.x));
    if(cargo||aspect>1.68)bars=grid41(inset.x*floor(aspect+.5),.018,paneAA*aspect);
    float divider=max(header*step(.27,course),bars*step(.58,aspect));
    vec3 pane=glass41(ray,fresnel,r,cell,inset,paneAA,night,N,aspect,seed);
    pane+=vec3(1.,.79,.54)*sun*(.38+.83*r);
    vec3 alloy=mix(vec3(.051,.07,.081),vec3(.247,.257,.246),course)*glow;
    float shadow=.47+.53*smoothstep(.0,.11,.5-inset.y);
    pane=mix(pane*shadow,alloy,divider*.91*fade);
    pane=mix(coat*(.28+.23*step(0.,aperture.y)),pane,reveal);
    wall=mix(wall,pane,opening);
  }
  wall=mix(wall,vec3(.073,.094,.102)*glow,rail);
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

// The four swatches are Cycles projections. Sample whole rows and
// columns, with texture LOD derived before wrapping at the sheet edge.
let film46
export function modelTexture46(){
  const image=sheet45('photo46'),job=incoming45('photo46')
  if(!image&&!job)return
  if(!film46){
    const map=new T.CanvasTexture(image||document.createElement('canvas'))
    map.colorSpace=T.SRGBColorSpace
    if(!image)map.image.width=map.image.height=1
    map.anisotropy=2
    film46=map
    if(!image)job.then(img=>{
      if(!img){if(film46===map)film46=null;return}
      map.dispose();map.image=img;map.needsUpdate=true
    })
  }
  return film46
}
// Local recess and gallery pass. Use the same measured extent as the
// interior shader. The light-facing edge of each bay stays on the sunward
// side regardless of map winding and follows dawn/dusk azimuth.
export const bays51=`
  if(!top&&type<5.&&distance48<970.&&blur<1.63&&local41.z>3.4&&id41.x>4.){
    float regional51=fract(seed*89.36);
    vec2 span51=vec2(local41.z,id41.x);
    vec2 unit51=type==1.?vec2(2.02,3.87):type==2.?vec2(9.5,5.):vec2(3.25+seed,3.14+.36*regional51);
    vec2 rate51=max(vec2(1.),floor(span51/unit51+.45))/span51;
    vec2 cell51=p*rate51;
    vec2 aa51=pixel48*rate51;
    float clear51=(1.-smoothstep(.14,.66,max(aa51.x,aa51.y)))*(1.-smoothstep(540.,970.,distance48));
    float y51=smoothstep(.0,3.6,p.y);
    float lip51=stripe48(cell51.y-.91,.128,aa51.y);
    float level51=stripe48(cell51.y-.055,.084,aa51.y);
    float bay51=stripe48(cell51.x-.5,type==1.?.84:.63,aa51.x);
    float blade51=stripe48(cell51.x,.078,aa51.x);
    float faceSun51=max(0.,dot(face41,sun41));
    float side51=dot(vec2(face41.z,-face41.x),sun41.xz);
    float oblique51=clamp(side51/(.37+faceSun51),-1.,1.);
    float reveal51=stripe48(cell51.x+.105*oblique51,.15*abs(oblique51)+.04,aa51.x);
    float shade51=max(.46*lip51,.38*reveal51)*y51;
    float spine51=stripe48((cell51.x+regional51)/4.,.177,aa51.x*.25);
    float setback51=smoothstep(.45,.58,regional51)*spine51*step(12.,span51.x);
    float corner51=1.-smoothstep(.18,.7+blur,min(p.x,span51.x-p.x));
    float daylight51=clear51*(1.-night41);
    vec3 edge51=mix(vec3(.57,.52,.42),vec3(.225,.236,.239),fract(seed*213.4));
    float ornament51=type==2.?.24:type==1.?.42:.76;
    finish*=1.-daylight51*(shade51*(.65+.48*faceSun51)+.28*setback51);
    float bands51=max(level51,(regional51<.31||type==1.)?blade51:corner51);
    finish=mix(finish,edge51*(.72+.39*faceSun51),bands51*ornament51*daylight51*y51);
    // Exposure rolls off towards the pavement. Recessed shop glazing and
    // independent door lights avoid a bright horizontal seam at night.
    float door51=(1.-smoothstep(2.52,3.06+blur,p.y))*bay51;
    float doorKind51=step(.53,fract(seed*56.7))*step(8.,span51.x);
    float sill51=1.-smoothstep(.068,.26+blur,abs(p.y-3.19));
    if(type!=2.&&doorKind51>.0){
      vec3 tint51=regional51<.34?vec3(.105,.202,.18):regional51<.7?vec3(.29,.098,.048):vec3(.105,.142,.193);
      float lit51=step(.46,faHash(vec2(floor(cell51.x),floor(seed*175.))));
      vec3 foyer51=mix(vec3(.046,.063,.079),vec3(.82,.495,.21),lit51*night41);
      finish=mix(finish,foyer51,door51*clear51*.81);
      finish=mix(finish,tint51*(1.-.69*night41),sill51*clear51*.93);
    }
    finish*=1.-.31*(1.-y51)*daylight51;
  }
`

export function mappedMaterial41(c,sky){
  const kit=cityKit(c.a.id),night=c.time==='Night'
  const material=night?new T.MeshBasicMaterial():new T.MeshLambertMaterial()
  if(sky)material.defines={SKY41:1}
  const atlas=materialMap42('facade')
  if(atlas)material.defines={...material.defines,FA_MATERIAL42:1}
  const close=detail47()
  if(close)material.defines={...material.defines,FA_NEAR47:1}
  const front46=modelTexture46()
  if(front46)material.defines={...material.defines,FA_PHOTO46:1}
  const fronts45=plates45(c)
  if(fronts45)material.defines={...material.defines,FA_PLATES45:1}
  // With a complete Cycles sheet the old window atlas is never selected.
  // Give the compiler that invariant before it allocates registers. A
  // pending sheet still uses the live fade and the offline fallback path.
  if(fronts45&&layers52.get(fronts45)?.value===1)
    material.defines={...material.defines,FA_BAKED53:1}
  if(c.time==='Day')material.defines={...material.defines,FA_DAY53:1}
  material.onBeforeCompile=s=>{
    bind50(s,c)
    if(sky)s.uniforms.sky41={value:sky}
    if(atlas)s.uniforms.materials42={value:atlas}
    if(close)s.uniforms.plates47={value:close}
    if(front46)s.uniforms.detail46={value:front46}
    bindPlates52(s,fronts45)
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
      eye41=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
    `)
    s.fragmentShader=shared+`
      #ifdef FA_PHOTO46
      uniform sampler2D detail46;
      vec3 baked46(vec2 uv,vec2 quadrant,float span){
        float n=float(textureSize(detail46,0).x)*.5;
        float lod=clamp(log2(max(1.,n*span)),0.,max(0.,log2(n)-3.));
        float pad=.6*exp2(ceil(lod))/n;
        return textureLod(detail46,(clamp(fract(uv),vec2(pad),vec2(1.-pad))+quadrant)*.5,lod).rgb;
      }
      #endif
      ${sample47}
      uniform vec3 walls41[6];
      uniform vec3 roofs41[4];
      uniform vec3 sun41;
      #ifdef FA_DAY53
      const float night41=0.;
      #else
      uniform float night41;
      #endif
      float faHash(vec2 p){
        vec3 t=fract(vec3(p.xyx)*vec3(.1031,.1099,.13787));
        t+=dot(t,t.yzx+19.19);
        return fract((t.x+t.y)*t.z);
      }
      ${close41}
      ${shading48}
      vec3 deck41(vec3 cap,vec2 p,float plant,float aa){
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
      vec2 dx48=dFdx(p),dy48=dFdy(p);
      vec2 pixel48=abs(dx48)+abs(dy48);
      float blur=clamp(.58*max(length(dx48),length(dy48)),.006,3.);
      float distance48=length(eye41);
      float near41=1.-smoothstep(172.,515.,distance48);
      float glow=1.-.93*night41;
      vec3 finish=walls41[int(floor(5.99*seed))];
      if(type==1.)finish=mix(vec3(.051,.103,.149),vec3(.193,.306,.337),seed);
      if(type==2.)finish=mix(vec3(.16,.221,.254),vec3(.58,.56,.51),seed);
      if(type==3.)finish=mix(vec3(.142,.062,.037),vec3(.435,.207,.123),seed);
      if(type>=5.){
        finish=plant41(p,top,type>5.5,blur)*glow;
      }else if(top){
        vec3 cap=roofs41[int(floor(3.99*fract(seed*18.62)))];
        if(type==1.&&id41.x>17.){
          // Pale service roofs and plant enclosures. Align the mixed
          // membrane and walkway bands to the longest edge of each plot.
          float roofTone45=fract(seed*29.703);
          float bays45=7.+6.*roofTone45;
          float shade45=grid41(p.x/bays45,.105,blur/bays45);
          float walk45=grid41((p.y+3.*seed)/12.,.046,blur/12.);
          float hvac45=shade45*grid41(p.y/9.5,.22,blur/9.5);
          cap=mix(vec3(.095,.119,.124),vec3(.47,.435,.366),roofTone45);
          cap*=1.-.48*hvac45+.29*walk45;
        }
        if(type==4.)cap=mix(vec3(.136,.13,.113),vec3(.46,.125,.055),seed);
        if(type==2.)cap=mix(vec3(.187,.237,.259),vec3(.62,.614,.588),seed);
        if(near41>.0){
          vec3 detail=deck41(cap,p,local41.z,blur);
          cap=mix(cap,coping42(detail,p,type,seed,blur,night41),near41);
        }
        #ifdef FA_PLATES45
          cap=roof45(cap,p,type,seed,blur);
          if(type==2.&&(valid45()||bake52>0.)){
            // Wide panels retain a readable change in pitch after the
            // sub-metre seams and raised skylights have left the near LOD.
            float span45=mix(13.,24.,fract(seed*42.19));
            float run45=p.y/span45+.5;
            float edge45=blur/span45;
            float slope45=smoothstep(.5-edge45,.5+edge45,fract(run45));
            float drain45=grid41(run45,.018,edge45);
            float ridge45=grid41(run45-.5,.014,edge45);
            float gain45=mix(.88,1.095,slope45)+.1*ridge45-.36*drain45;
            vec2 scale45=skylightGrid45(seed);
            float panel45=grid41(p.x/scale45.x,1./scale45.x,blur/scale45.x);
            float vents45=grid41(p.y/scale45.y+.23,3.78/scale45.y,blur/scale45.y);
            float skylight45=panel45*vents45*(1.-near41*(1.-smoothstep(.12,.43,blur)));
            cap*=mix(1.,gain45,1.-smoothstep(.087,.26,edge45));
            cap=mix(cap,vec3(.062,.122,.151),.64*skylight45);
          }
        #endif
        #ifdef FA_PHOTO46
          bool plant46=type==1.||type==2.||fract(seed*7.443)<.21;
          #ifdef FA_NEAR47
            if(type!=2.&&available47()&&fract(seed*79.34)>.36)plant46=false;
          #endif
          if(bake52<1.&&plant46&&type!=4.&&blur<2.75&&textureSize(detail46,0).x>500){
            vec2 roofUV46=(p+vec2(fract(seed*91.),fract(seed*47.))*10.)/(19.+10.*seed);
            vec3 tile46=baked46(roofUV46,vec2(1.,0.),blur*.061);
            float mask46=(1.-max(0.,bake52))*(1.-smoothstep(.61,2.75,blur))*(type==2.?.32:.66);
            cap=mix(cap,tile46*(cap*1.55+vec3(.49)),mask46);
          }
        #endif
        ${roof47}
        ${roofs48}
        finish=cap*glow;
      }else{
        float range48=(1.-near41)*smoothstep(220.,785.,distance48);
        vec2 district=p/vec2(type==1.?2.1:3.6,3.25);
        float fd=1.-smoothstep(.38,2.1,blur);
        float masonry45=1.-smoothstep(820.,2980.,distance48);
        float light=step(.73,faHash(floor(district)+floor(seed*73.)));
        float band=grid41(district.y-.49,.28,blur*.29)*grid41(district.x-.5,.29,blur*.29);
        vec3 distant=finish*glow*(.69+.18*seed-.37*band*(1.-range48));
        #ifdef FA_PLATES45
          // Project whole windows at a scale consistent with the close
          // procedural interiors. Short or blind walls retain their cladding.
          if(masonry45>.001&&near41<1.&&local41.z>1.4&&valid45()){
            bool office45=type==1.;
            float course45=fract(seed*19.033);
            float gap45=office45?1.61+.81*course45:3.2+1.41*course45;
            float floors45=max(1.,floor(id41.x/(office45?3.62+.61*course45:3.+.35*course45)+.41));
            vec2 lattice45=p*vec2(max(1.,floor(local41.z/gap45+.5)),floors45)/max(vec2(.1),vec2(local41.z,id41.x));
            vec3 cladding45=type==2. ? swatch45(p*.073+seed,vec2(1.),blur*.12):
              panes45(lattice45,seed,blur,float(office45));
            vec3 tinted45=cladding45*(vec3(.52)+finish*1.2);
            float baseShadow45=.67+.33*smoothstep(.1,3.4,p.y);
            distant=mix(distant,tinted45*glow,masonry45*(office45?.74:type==2.?.37:.54))*baseShadow45;
            float soffit45=smoothstep(id41.x-1.25-blur,id41.x-.13+blur,p.y);
            distant*=1.-.29*soffit45;
            // Keep loading bays on the long, industrial elevations legible
            // after fine window lines and roof hardware blend into the mip.
            if(type==2.&&local41.z>12.&&id41.x>4.8){
              float count45=max(1.,floor(local41.z/(7.25+2.6*course45)+.5));
              vec2 bay45=vec2(fract(p.x*count45/local41.z)-.5,p.y/4.6-.5);
              float doors45=edge41(bay45,vec2(.366,.49),.14*blur);
              float lintel45=edge41(vec2(bay45.x,id41.x-.85-p.y),vec2(.51,.42),blur);
              vec3 stripe45=mix(vec3(.42,.15,.061),vec3(.042,.165,.211),step(.6,course45));
              distant=mix(distant,stripe45*glow,.78*lintel45*masonry45);
              float rib45=grid41(p.x*count45/local41.z,.031,.14*blur);
              distant*=1.-(.56*doors45+.26*rib45)*masonry45;
            }
          }
        #endif
        distant+=vec3(.69,.416,.208)*night41*(.017+fd*band*light*(1.-range48));
        if(near41>.0){
          vec3 eye=normalize(eye41),ray=reflect(eye,face41);
          float fresnel=pow(1.-clamp(abs(dot(eye,face41)),0.,1.),3.);
          float light41=pow(max(0.,dot(ray,sun41)),75.)*(1.-night41);
          vec3 close=front41(finish*glow,p,max(local41.z,.05),id41.x,type,seed,ray,fresnel,light41,night41,blur,face41.xz);
          distant=mix(distant,close,near41);
        }
        // Keep the character of each tower beyond the fine window LOD.
        // Metre coordinates preserve floor alignment across all elevations.
        if(type==1.&&id41.x>17.&&local41.z>1.45){
          float id45=fract(seed*51.731);
          float bay45=fract(seed*37.413);
          float story45=id41.x/max(2.,floor(id41.x/(3.33+.87*bay45)+.5));
          float width45=local41.z/max(1.,floor(local41.z/(5.2+4.3*bay45)+.5));
          float tier45=grid41(p.y/story45,.092,blur/story45);
          float pier45=grid41(p.x/width45,.079,blur/width45);
          float reveal45=grid41(p.x/width45-.12,.041,blur/width45);
          float height45=clamp(p.y/id41.x,0.,1.);
          float face45a=abs(dot(normalize(eye41),face41));
          float sky45=(1.-face45a)*(1.-face45a);
          float scale45=1.-smoothstep(.8,2.85,blur);
          float floor45=1.-smoothstep(.46,1.65,blur);
          float crown45=smoothstep(id41.x-4.5-blur,id41.x-3.2+blur,p.y);
          float plant45=grid41(p.y/(story45*12.)-.11,.044,blur/(story45*12.));
          vec3 stone45=mix(vec3(.32,.28,.245),vec3(.67,.692,.68),bay45);
          // Warm stone piers, green ribbon glazing, cool vertical fins,
          // dark bronze mullions, and blue-grey curtain wall with plant bands.
          vec3 glazing45=id45<.2?vec3(1.23,.98,.82):id45<.4?vec3(.57,1.10,.92):
            id45<.6?vec3(.82,1.04,1.23):id45<.8?vec3(.93,.65,.48):vec3(.66,.75,.84);
          float ribs45=id45<.2?max(pier45,grid41(p.x/width45,.155,blur/width45)):
            id45<.4?.07*pier45:id45<.6?pier45:id45<.8?.39*pier45:.12*pier45;
          float trim45=id45<.2?.63:id45<.4?.93:id45<.6?.22:id45<.8?.48:.23;
          float frame45=max(ribs45*scale45,tier45*trim45*floor45);
          vec3 glass45=distant*glazing45*(.76+.42*height45);
          glass45+=glow*(.055+.22*sky45)*vec3(.54,.76,.96)*height45;
          glass45*=1.-.24*reveal45*scale45-.38*plant45*scale45;
          glass45=mix(glass45,glow*stone45,.86*frame45);
          glass45=mix(glass45,glow*stone45*.77,crown45*(.27+.64*bay45));
          distant=mix(distant,glass45,.95-.59*near41);
        }
        #ifdef FA_PHOTO46
          if(bake52<1.&&type!=2.&&local41.z>2.8&&blur<2.4&&textureSize(detail46,0).x>500){
            bool office46=type==1.&&(id41.x>46.||seed>.18);
            vec2 size46=vec2(local41.z,id41.x);
            vec2 spacing46=office46?vec2(3.6,4.):vec2(3.2,3.2);
            vec2 bays46=max(vec2(1.),floor(size46/spacing46+.49));
            vec2 uv46=p*bays46/max(size46,vec2(.1));
            uv46=(uv46+vec2(floor(seed*6.),floor(fract(seed*87.)*4.)))/vec2(6.,4.);
            vec3 pane46=baked46(uv46,office46?vec2(0.,1.):vec2(1.),blur*.089);
            vec3 tint46=office46?vec3(.48)+finish*1.35:vec3(.45)+.96*finish;
            float coverage46=(1.-max(0.,bake52))*(1.-smoothstep(.43,2.4,blur))*(.62-.2*near41);
            distant=mix(distant,pane46*tint46*glow,coverage46*(1.-.88*night41));
          }
        #endif
        // Keep the crown separate from the filtered windows.
        if(night41>.001 && type!=2. && id41.x>53. && local41.z>2.){
          float lights46=fract(seed*39.117);
          vec3 tint46=mix(vec3(1.,.57,.24),vec3(.51,.78,1.),smoothstep(.33,.8,lights46));
          if(lights46>.54){
            float lip46=1.-smoothstep(.45,1.+blur,abs(id41.x-1.35-p.y));
            distant+=tint46*lip46*night41*.53/(1.+.36*blur);
          }
        }
        ${wall47}
        ${walls48}
        finish=distant;
      }
      ${facade50}
      ${bays51}
      #ifdef FA_PLATES45
      if(bake52>0.&&type<5.&&distance48<3020.){
        float range52=1.-smoothstep(1420.,3020.,distance48);
        #ifdef FA_NEAR47
          // Retain an alternate near-field service deck or residential
          // elevation on selected lots rather than layering two window grids.
          bool local52=top?type!=2.:type!=1.&&type!=2.&&id41.x<39.;
          if(local52&&fract(seed*79.34)>.79&&available47())
            range52*=smoothstep(330.,1040.,distance48);
        #endif
        if(top){
          // Painted pitched roofs retain their tile or slate detail.
          if(type!=4.)finish=imprint52(finish,p,pixel48,3.,seed,night41,range52*(type==2.?.85:.71));
        }else{
          float strength52=type==1.?.74:type==3.?.51:.83;
          finish=cladding52(finish,p,pixel48,vec2(local41.z,id41.x),type>2.?0.:type,
                            seed,night41,strength52*range52);
        }
      }
      #endif
      // Keep the magnified patch and stain detail on opaque masonry. On
      // painted service roofs, vary the weathering without obscuring vents.
      if(fade53>.001){
        float face53=top?.66:(.42+.41*(1.-smoothstep(.48,3.41,p.y)));
        finish=patina53(finish,p,blur,seed,face53*fade53*(1.-.89*night41));
      }
      diffuseColor.rgb=finish;
    `)
    finish53(s,c,false,true)
  }
  return material
}
