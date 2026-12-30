// One sRGB sampler shared by the street batches and mapped buildings. A slow
// request leaves the earlier surface visible until the image is complete.
import * as T from './three.js'
import {sheet45,incoming45} from './surface15.js'

let shared
export function detail47(){
  const image=sheet45('close47'),pending=incoming45('close47')
  if(!image&&!pending)return null
  if(shared)return shared
  const initial=image||document.createElement('canvas')
  if(!image)initial.width=initial.height=1
  const texture=shared=new T.CanvasTexture(initial)
  texture.name='Close surfaces 47'
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=2
  if(!image)pending.then(img=>{
    if(!img){if(shared===texture)shared=null;return}
    texture.dispose()
    texture.image=img
    texture.needsUpdate=true
  })
  return texture
}
export const sample47=`
#ifdef FA_NEAR47
uniform sampler2D plates47;
bool available47(){return textureSize(plates47,0).x>=1024;}
vec3 fetch47(vec2 p,vec2 tile,float footprint){
  float resolution=float(textureSize(plates47,0).x)*.5;
  float lod=clamp(log2(max(1.,footprint*resolution)),0.,log2(resolution)-3.);
  float margin=max(2.,.68*exp2(ceil(lod)))/resolution;
  return textureLod(plates47,(clamp(fract(p),vec2(margin),vec2(1.-margin))+tile)*.5,lod).rgb;
}
#endif
`
// Blender UVs, stone aging and a small, direction-dependent reflection term.
// Keep rooftop HVAC frames and tall glass towers distinct from housing.
export const roof47=`
  float phase47=fract(79.34*seed);
  float az47=fract(seed*173.005);
  vec2 planks47=phase47>.55?p.yx:p;
  float close47=1.-smoothstep(.68,2.10,blur);
  if(type!=4.&&close47>.0){
    #ifdef FA_NEAR47
    // Keep a minority of glazed terraces to break up the service
    // decks. Skip this texture read entirely once the new plate is ready.
    float replace52=phase47>.79?0.:max(0.,bake52);
    if(replace52<1.&&available47()&&phase47>.36&&type!=2.){
      float span47=16.+18.*fract(seed*151.05);
      vec2 crop47=planks47/span47+vec2(az47,phase47);
      vec3 plate47=fetch47(crop47,vec2(1.,1.),blur*1.36/span47);
      vec3 hue47=mix(vec3(.82,.75,.69),vec3(1.28,1.33,1.36),az47);
      cap=mix(cap,plate47*hue47,(1.-replace52)*close47*(type==1.?.44:.72));
    }
    #endif
    // Painted roofs, roof terraces, oxidized metal, or weathered concrete.
    float patch47=sin(planks47.x*.29+phase47*13.)*sin(planks47.y*.41+az47*15.);
    vec3 tint47=az47<.126?vec3(.49,.8,1.26):az47<.275?vec3(1.16,.62,.37):
                az47<.602?vec3(1.36,1.32,1.22):vec3(.77,.79,.80);
    cap*=mix(vec3(1.),tint47*(1.+.09*patch47),close47*(type==1.?.37:.85));
    cap*=1.-.12*grid41(planks47.x/(2.9+phase47),.017,blur*.33)*close47;
  }
`
export const wall47=`
  float phase47=fract(79.34*seed);
  float az47=fract(173.005*seed);
  float width47=local41.z,height47=id41.x;
  float near47=1.-smoothstep(330.,1040.,length(eye41));
  if(type<5.&&near47>.0&&width47>1.8){
    vec2 extent47=vec2(width47,height47);
    vec2 n47=max(vec2(1.),floor(extent47/vec2(3.25+az47,3.14+.36*phase47)+.45));
    vec2 bays47=p*n47/extent47;
    float occupancy47=1.-smoothstep(.48,1.76,blur);
    // The seed controls both the wall assembly and which part of the
    // apartment block is visible. Storey lines align with the actual wall.
    #ifdef FA_NEAR47
    float replace52=phase47>.79?0.:max(0.,bake52);
    if(replace52<1.&&type!=2.&&type!=1.&&height47<39.&&available47()&&blur<1.76&&phase47>.22){
      vec2 offset47=floor(vec2(az47,fract(43.137*seed))*vec2(5.,4.));
      vec2 uv47=(bays47+offset47)/vec2(5.,4.);
      if(phase47>.63)uv47.x=-uv47.x;
      vec3 stucco47=fetch47(uv47,vec2(0.,1.),blur*.097);
      vec3 paint47=mix(vec3(.68)+.68*finish,vec3(.62)+finish*1.26,phase47);
      distant=mix(distant,stucco47*paint47*glow,(1.-replace52)*near47*occupancy47*(1.-.93*night41)*.79);
    }
    #endif
    if(type==1.){
      // Unify panes into multi-floor glass bands with discontinuous fins.
      float facing47=min(1.,abs(dot(normalize(eye41),face41)));
      vec3 sight47=reflect(normalize(eye41),face41);
      float reflection47=.086+.38*pow(1.-facing47,3.);
      vec3 horizon47=mix(vec3(.047,.076,.096),vec3(.36,.57,.81),smoothstep(-.28,.04,sight47.y));
      float slice47=grid41((bays47.x+az47)*.46,.06,.21*blur);
      float floor47=grid41(bays47.y,.14*phase47+.04,.28*blur);
      float metal47=max(floor47,slice47*.85)*occupancy47;
      float spire47=pow(max(0.,dot(sight47,sun41)),142.);
      vec3 mirror47=mix(horizon47,vec3(.8,.68,.41),smoothstep(.87,.93,az47)*.41);
      float panes47=(1.-metal47)*near47*(1.-night41);
      distant=mix(distant,mirror47,panes47*reflection47);
      distant+=vec3(1.,.85,.58)*spire47*panes47*.89;
      distant*=1.-.27*metal47*near47;
      if(height47>32.){
        // Light precast concrete, smoked bronze and blue curtain wall.
        // The reveal belongs to this building, independent of camera motion.
        float course47=grid41((p.y+.3)/(3.37+az47*.7),.197,.254*blur);
        float recess47=grid41(p.x/(3.06+phase47*1.1),.187,.243*blur);
        float matrix47=az47<.32?max(course47*.64,recess47):az47<.6?course47:recess47*.24;
        vec3 structure47=phase47<.27?vec3(.535,.412,.287):phase47<.54?vec3(.272,.286,.304):vec3(.62,.593,.52);
        distant=mix(distant,structure47*glow,near47*(matrix47*occupancy47*.77+.078));
        distant+=vec3(.026,.041,.053)*(1.-night41)*near47;
      }
    }else{
      vec3 lime47=az47<.12?vec3(.72,1.10,1.21):az47<.3?vec3(.78,1.02,.82):
        az47<.58?vec3(1.22,1.20,1.21):az47<.76?vec3(1.12,.74,.64):vec3(.82,.87,.95);
      float fascia47=1.-smoothstep(.19,.32+blur,abs(p.y-3.25));
      float pilaster47=grid41((p.x+.14)/(3.1+seed*5.),.036,.105*blur);
      float band47=phase47>.49?grid41(bays47.y,.076,.21*blur):pilaster47;
      distant*=mix(vec3(1.),lime47,near47*(1.-night41));
      distant*=1.-.30*band47*near47*occupancy47;
      if(height47>5.8&&az47>.53)
        distant=mix(distant,vec3(.12+.50*seed,.24,.15)*glow,.82*fascia47*near47*occupancy47);
    }
    // Narrow recess under the eave, and occlusion where the foot meets soil.
    float ledge47=1.-smoothstep(.12,1.+blur,height47-p.y);
    float foot47=1.-smoothstep(0.,2.5+blur,p.y);
    distant*=1.-near47*(.37*foot47+.26*ledge47)*(1.-night41*.9);
  }
`
