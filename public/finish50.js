import * as T from './three.js'
import {bindNature53} from './nature53.js'
import {sheet45, load45,sheetName50} from './surface15.js'
import {airportLight37} from './daylight37.js'

// One texture for all city tiles in a flight. Heights and wave slopes
// stay in data space, only the pigmented quadrants are converted to linear.
let sheet,slot
export function prepareLife50(c) {
  const id=sheetName50(c,'life50')
  if(id!==slot){
    sheet?.dispose()
    sheet=null
    slot=id
  }
  if(c.erosion42===false||sheet)return
  const install=image=>{
    if(!image||id!==slot||sheet)return
    sheet=new T.CanvasTexture(image)
    sheet.name='Cycles 50 plaster, metal, foliage and water'
    sheet.colorSpace=T.NoColorSpace
  }
  const image=sheet45(id)
  if(image)install(image)
  else load45(id).then(install)
}
const frames=new WeakMap()
const decks50=new WeakMap()
function frame(c){
  if(frames.has(c))return frames.get(c)
  const sun=airportLight37(c)
  const params={sun50:{value:sun.direction},
    casts50:{value:Array.from({length:4},()=>new T.Vector4(0,0,0,0))},
    gain50:{value:c.erosion42===false?0:c.finish49==='coated'?1.4:c.finish49==='subtle' ? .53 : 1},
    day50:{value:c.time==='Night'?.06:c.vis==='Storm'?.24:c.vis==='Rain'?.36:c.vis==='Fog'?.31:1}}
  frames.set(c,params)
  return params
}

// Track four broad banks in world coordinates. Both the shaft of shade
// and its offset at a given elevation use the current shadow camera ray.
// Folding this into existing materials avoids an extra full-screen pass.
export function moveSun50(c,group,direction,cover) {
  const params=frame(c)
  const banks=group?.children?.length&&c.time!=='Night'&&c.erosion42!==false?group:null
  if(!banks){
    for(const v of params.casts50.value)v.set(0,0,0,0)
    return
  }
  let deck=decks50.get(group)
  if(!deck||deck.count!==group.children.length){
    deck={count:group.children.length,banks:group.children.filter(x=>x.scale.x>120)
      .sort((a,b)=>b.scale.x-a.scale.x).slice(0,4)}
    decks50.set(group,deck)
  }
  const s=1/Math.max(.08,direction.y)
  for(let i=0;i<4;i++){
    const b=deck.banks[i]
    if(!b||!b.visible){params.casts50.value[i].set(0,0,0,0);continue}
    const p=b.position,r=Math.max(180,b.scale.x*.58)
    const h=p.y+group.position.y
    params.casts50.value[i].set(p.x+group.position.x-h*direction.x*s,
      p.z+group.position.z-h*direction.z*s,1/r,
      Math.min(.51,cover*(.48+.42*Math.min(1,b.scale.y*4/b.scale.x))))
  }
}

export const cast50=`
uniform vec3 sun50;
uniform vec4 casts50[4];
uniform float day50,gain50;
float penumbra50(vec2 xy,vec4 bank){
  vec2 p=(xy-bank.xy)*bank.z;
  float v=max(0.,1.-dot(p,p));
  return bank.w*v*v*(3.-2.*v);
}
vec3 cloud50(vec3 world){
  vec2 st=world.xz-sun50.xz*(world.y/max(.08,sun50.y));
  float c=penumbra50(st,casts50[0])+penumbra50(st,casts50[1])+
          penumbra50(st,casts50[2])+penumbra50(st,casts50[3]);
  return vec3(1.)-vec3(.92,.83,.69)*min(.53,c)*day50;
}
`
export const grain50=`
uniform sampler2D life50;
uniform float ready50;
vec3 panel50(vec2 tile,vec2 uv,float px) {
  float width=float(textureSize(life50,0).x)*.5;
  float lod=clamp(log2(max(1.,width*px*.71)),0.,max(0.,log2(max(1.,width))-3.));
  float border=.59*exp2(ceil(lod))/max(1.,width);
  vec2 sampleUV=.5*(tile+clamp(fract(uv),border,1.-border));
  return textureLod(life50,sampleUV,lod).rgb;
}
float mineral50(vec2 tile,vec2 uv,float span,float mean) {
  vec3 a=panel50(tile,uv,span);
  vec3 linear50=a*(a*(a*.305306+.682171)+.012523);
  return clamp(dot(linear50,vec3(.213,.715,.072))/mean-.999,-.66,.73);
}
vec3 currentNormal50(vec2 st, float pixel) {
  float weight=ready50*(1.-smoothstep(2.3,8.,pixel));
  if(weight<.001)return vec3(0.);
  vec3 d=panel50(vec2(1.,0.),st/103.,pixel/103.);
  return vec3((d.gb-.5)*.26,d.r)*weight;
}
`
export function bind50(shader,c,texture=true){
  if(!shader.uniforms)shader.uniforms={}
  Object.assign(shader.uniforms,frame(c))
  if(texture){
    prepareLife50(c)
    shader.uniforms.life50={get value(){return sheet||null}}
    shader.uniforms.ready50={get value(){return sheet&&c.erosion42!==false?1:0}}
  }
  shader.fragmentShader=cast50+(texture?grain50:'')+shader.fragmentShader
}

// Keep the colour of each local species, trunk and branch shadow. Relief
// fades back to the original cover when a cluster projects to a few pixels.
// The atlas stores lit colour, so remove its measured linear mean before
// applying the local sun. No second leaf layer, depth pass or alpha blend.
const foliageSource53=`
vec3 foliage53(vec3 base,vec2 at53,float pixel53,float pine53,float weight53) {
  float gain53=amount53*weight53*(1.-smoothstep(.075,.225,pixel53));
  if(gain53<=.002)return base;
  vec3 twig53=patch53(at53,vec2(pine53,1.),pixel53);
  float mean53=mix(.067,.049,pine53);
  float lum53=dot(twig53,vec3(.213,.715,.072));
  float leaf53=clamp((lum53-mean53)/(mean53+.017),-.76,1.32);
  vec3 tone53=clamp((twig53-lum53)*1.08,vec3(-.089),vec3(.083));
  return base*(1.+gain53*(vec3(leaf53)+tone53));
}
`

// Wall masks stay fixed to the building, including when a street tile
// retires and returns. Keep reflective glazing and luminous interiors clean.
const patinaSource53=`
vec3 patina53(vec3 base,vec2 position53,float metres53,float seed53,float weight53) {
  float gain53=amount53*weight53*(1.-smoothstep(.38,1.35,metres53));
  if(gain53<=.002)return base;
  vec2 lot53=fract(seed53*vec2(43.617,27.146));
  vec2 axes53=position53*vec2(lot53.x>.5?-1.:1.,1.);
  float scale53=1./(6.2+lot53.y*6.);
  vec3 relief53=patch53(axes53*scale53+lot53,vec2(1.,0.),metres53*scale53);
  float grey53=dot(relief53,vec3(.213,.715,.072));
  vec3 grain53=clamp((mix(vec3(grey53),relief53,.28)-.252)*3.25,vec3(-.68),vec3(.98));
  // Small differences in mineral staining survive the loss of mortar lines.
  vec3 oxide53=mix(vec3(-.047,.005,.048),vec3(.117,.008,-.102),lot53.x);
  return base*(1.+gain53*(grain53+oxide53));
}
`
export function finish53(s,c,leaves,walls){
  s.fragmentShader=(leaves?foliageSource53:'')+(walls?patinaSource53:'')+s.fragmentShader
  bindNature53(s,c)
}

export const facade50=`
  // Sun glints, parapet valleys and weather stain, all in measured metres.
  // Hand the existing plaster sample over to the new material. Preserve
  // the separate metal and glass surfaces plus their own reflectivity.
  float fade53=(type==1.||type>=5.||(top&&(type==2.||type==4.)))?0.:
                 1.-smoothstep(670.,1400.,distance48);
  float old53=1.-amount53*fade53;
  if(ready50>.5&&distance48<2280.){
    float sharp50=1.-smoothstep(.52,2.64,blur);
    float high50=1.-smoothstep(.14,1.3,blur);
    vec2 origin50=vec2(seed*13.42,fract(seed*111.1)*7.5);
    if(top){
      float metal50=float(type==4.||type==2.);
      vec2 axis50=(seed>.5?p.yx:p)+origin50;
      float grit50=old53>.001?old53*mineral50(vec2(metal50,1.),axis50/18.,blur/12.,mix(.45,.108,metal50)):0.;
      float seam50=abs(fract(axis50.x/1.12)-.5);
      float cap50=(1.-smoothstep(.009,.034+blur,seam50))*.033/(.04+blur);
      finish*=1.+sharp50*clamp(grit50*.61-.36*cap50,-.38,.36);
      vec3 r50=reflect(normalize(eye41),normalize(face41));
      float rim50=pow(max(0.,dot(r50,sun50)),42.);
      finish+=vec3(.25,.197,.135)*rim50*day50*metal50*gain50*(.84+.24*grit50);
    }else{
      float streak50=old53>.001?old53*mineral50(vec2(0.,1.),(p+origin50)/vec2(11.6,15.7),blur/9.,.45):0.;
      float foot50=1.-smoothstep(.03,2.43,p.y);
      float floor50=1.-smoothstep(.03,.31+blur,abs(fract((p.y+.1)/3.17)-.5)*3.);
      float bay50=fract(p.x/(type==1.?1.64:2.84));
      float glazing50=(1.-smoothstep(.225,.265+.27*blur,abs(bay50-.5)))*high50;
      float interior50=smoothstep(.11,.23,fract(p.y/3.17))*(1.-smoothstep(.69,.78,fract(p.y/3.17)));
      float glass50=interior50*glazing50*(1.-foot50);
      vec3 view50=normalize(eye41);
      vec3 n50=normalize(face41);
      vec3 reflected50=reflect(view50,n50);
      float angle50=pow(1.-clamp(abs(dot(view50,n50)),0.,1.),4.);
      float glare50=pow(max(0.,dot(reflected50,sun50)),119.);
      vec3 dome50=mix(vec3(.046,.059,.058),vec3(.29,.45,.64),smoothstep(-.38,.13,reflected50.y));
      finish*=1.+sharp50*clamp(.55*streak50-.32*foot50-.08*floor50,-.47,.29);
      float tint50=glass50*gain50*day50;
      finish=mix(finish,dome50*(.48+.35*angle50),tint50*(.17+.31*angle50));
      finish+=tint50*glare50*vec3(.83,.68,.44);
    }
  }
  finish*=cloud50(eye41+cameraPosition);
`

// Paint masks preserve uncoated aluminium and window glass. The engine
// environment is prefiltered, so use the actual sky dome for the sharper
// second lobe of the protective polymer rather than a second reflection pass.
export function glaze50(jet,c,sky){
  if(!sky||c.erosion42===false)return
  const seen=new Set()
  jet.traverse(o=>{
    const mat=o.material
    if(!mat||seen.has(mat)||!mat.isMeshStandardMaterial||
      !/pressure shell|airfoil and alloy/.test(mat.name))return
    seen.add(mat)
    const base=mat.onBeforeCompile,tag=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>tag+':coat50'
    mat.onBeforeCompile=function(s,r){
      base.call(this,s,r)
      bind50(s,c,false)
      s.uniforms.skyFilm50={value:sky}
      s.fragmentShader='uniform sampler2D skyFilm50;\n'+s.fragmentShader.replace(
        '#include <opaque_fragment>',`
        vec3 viewN50=normalize(vViewPosition);
        vec3 ray50=reflect(-viewN50,normal);
        vec3 worldR50=inverseTransformDirection(ray50,viewMatrix);
        float edge50=1.-clamp(dot(viewN50,normal),0.,1.);
        float fresnel50=.036+.32*pow(edge50,4.);
        float frost50=clamp(roughnessFactor,.16,.68);
        vec2 filmUV50=vec2(fract(atan(worldR50.z,-worldR50.x)*.159155),
          .5+.31831*asin(clamp(abs(worldR50.y),.027,.999)));
        vec3 dome50=textureLod(skyFilm50,filmUV50,1.+frost50*4.9).rgb;
        float horizon50=smoothstep(-.07,.09,worldR50.y);
        vec3 earth50=mix(vec3(.055,.061,.068),vec3(.125,.096,.071),day50);
        vec3 body50=mix(earth50,dome50,horizon50);
        float film50=clamp(gain50*(.38+.62*pearlMask42)*(1.-frost50),0.,1.);
        outgoingLight=mix(outgoingLight,body50,film50*fresnel50);
        // Broad glancing light across the flanks. Only existing direct
        // illumination can drive the highlight in cloud or aircraft shadow.
        float sunSpot50=pow(max(0.,dot(worldR50,sun50)),mix(143.,25.,frost50));
        vec3 litFilm50=reflectedLight.directDiffuse+reflectedLight.directSpecular;
        outgoingLight+=min(vec3(1.),litFilm50)*sunSpot50*film50*vec3(.83,.74,.61);
        outgoingLight*=1.-film50*.136*(1.-horizon50);
        #include <opaque_fragment>`)
    }
  })
}

// Grouped village geometry is one draw per district, with a per-face
// material class. Local roofs use an oxidised, sealed steel finish.
export function dressVillage50(scene,c){
  const done=new Set()
  scene.traverse(o=>{
    const m=o.material
    if(!m?.userData?.leh50||done.has(m)||!o.geometry?.attributes.surfaceType50)return
    done.add(m)
    const old=m.onBeforeCompile, key=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>key+':Ladakh54'
    m.onBeforeCompile=function(s,r){
      old.call(this,s,r)
      bind50(s,c)
      const decl='varying float localType50;varying vec3 localPos50,localN50;varying vec4 lot54;\n'
      s.vertexShader='attribute float surfaceType50;attribute vec4 detail54;\n'+decl+s.vertexShader.replace(
        '#include <begin_vertex>',`#include <begin_vertex>
          localType50=surfaceType50;
          lot54=detail54;
          localPos50=(modelMatrix*vec4(position,1.)).xyz;
          localN50=mat3(modelMatrix)*normal;`)
      s.fragmentShader=decl+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 face50=normalize(localN50);
        vec3 ray50=normalize(localPos50-cameraPosition);
        vec3 reflection50=reflect(ray50,face50);
        float fresnel50=pow(1.-clamp(abs(dot(face50,ray50)),0.,1.),4.);
        vec2 axis50=abs(face50.y)>.52?localPos50.xz:
          vec2(abs(face50.x)>abs(face50.z)?localPos50.z:localPos50.x,localPos50.y);
        float span50=length(fwidth(axis50));
        float tex50=0.;
        if(ready50>.5&&span50<3.&&localType50<9.5&&(localType50!=3.||amount53<1.)){
          vec2 tile50=localType50==3.?vec2(0.):vec2(float(localType50==2.),1.);
          float length50=localType50==3.?5.8:localType50==2.?17.:11.;
          tex50=mineral50(tile50,axis50/length50,span50/length50,localType50==3.?.127:localType50==2.?.108:.45);
          tex50*=1.-smoothstep(.34,3.,span50);
        }
        vec3 warm50=vec3(.89,.71,.46);
        if(localType50>9.5){
          // Wall height and panel coordinates remain stable relative to
          // the foundation on terraces at different elevations. Low-pass
          // the window detail before it can flicker at longer distances.
          float top54=lot54.w*.1;
          float id54=fract(lot54.z*.2981+lot54.w*.3713);
          vec3 lime54=patina53(diffuseColor.rgb,axis50,span50,id54,.76);
          float aa54=clamp(.28*span50,.025,.79);
          if(localType50<10.5){
            float y54=lot54.y*.1-3.5;
            float storey54=top54/max(1.,floor(top54*.288+.5));
            vec2 uv54=vec2(lot54.x*(lot54.z/255.),(top54-y54)/storey54);
            vec2 r54=abs(fract(uv54)-vec2(.5,.48))*vec2(3.4,storey54);
            vec2 e54=r54-vec2(.78+id54*.27,.74);
            float edge54=max(e54.x,e54.y);
            float trim54=1.-smoothstep(.16-aa54,.16+aa54,edge54);
            float light54=1.-smoothstep(-aa54,aa54,edge54);
            float mullion54=smoothstep(.058-aa54,.058+aa54,r54.x);
            float detail54a=(1.-smoothstep(.95,3.6,span50))*smoothstep(.06,.37,y54);
            vec3 surround54=lime54*vec3(.136,.091,.078);
            vec3 glass54=mix(vec3(.029,.035,.039),vec3(.22,.31,.36),fresnel50);
            float lit54=step(.63,fract(dot(floor(uv54),vec2(.377,.713))+id54));
            glass54+=warm50*(lit54*smoothstep(.74,.98,1.-day50)*1.24+
              day50*pow(max(dot(reflection50,sun50),0.),87.));
            float fascia54=1.-smoothstep(.37-aa54,.37+aa54,top54-y54);
            vec3 base54=lime54*(.61+.39*smoothstep(.09,.83,y54));
            vec3 pane54=mix(surround54,glass54,light54*mullion54);
            base54=mix(base54,pane54,trim54*detail54a);
            diffuseColor.rgb=mix(base54,surround54*vec3(2.3,1.21,1.),fascia54);
          }else{
            vec2 rim54=min(lot54.xy,255.-lot54.xy)*(lot54.zw/255.);
            float d54=min(rim54.x,rim54.y);
            float lip54=1.-smoothstep(.36-aa54,.36+aa54,d54);
            float shade54=.57+.43*smoothstep(.34,.89,d54);
            diffuseColor.rgb=mix(lime54*shade54,lime54*1.58,lip54);
          }
        }else if(localType50==3.){
          float level54=lot54.w/255.;
          vec2 foliageUV54=axis50/4.75;
          vec3 canopy54=diffuseColor.rgb*(.64+.51*smoothstep(.06,.92,level54));
          canopy54*=1.+tex50*.72*(1.-amount53);
          diffuseColor.rgb=foliage53(canopy54,foliageUV54,span50/4.75,0.,.93);
          diffuseColor.rgb+=vec3(.089,.111,.028)*day50*level54*pow(max(dot(ray50,sun50),0.),4.);
        }else if(localType50==5.){
          vec3 tint50=mix(vec3(.043,.059,.058),vec3(.37,.53,.65),smoothstep(-.51,.03,reflection50.y));
          diffuseColor.rgb=mix(diffuseColor.rgb,tint50,.28+.53*fresnel50);
          diffuseColor.rgb+=warm50*pow(max(0.,dot(reflection50,sun50)),69.)*day50;
        }else if(localType50==2.||localType50==9.){
          float rib50=sin(dot(axis50,vec2(24.,.14)))*(1.-smoothstep(.045,.21,span50));
          diffuseColor.rgb*=1.+.51*tex50+.087*rib50;
          diffuseColor.rgb+=gain50*day50*(vec3(.091,.13,.171)*fresnel50+
             warm50*.43*pow(max(dot(reflection50,sun50),0.),34.));
        }else{
          diffuseColor.rgb*=1.+tex50*.55;
        }
        diffuseColor.rgb*=cloud50(localPos50);`)
      finish53(s,c,true,true)
    }
  })
}

