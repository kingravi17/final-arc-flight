import * as T from './three.js'
import {detail47,sample47} from './material47.js'
import {bind50,finish53} from './finish50.js'
import {finish49,plate49,sample49} from './surface49.js'
import {airportLight37} from './daylight37.js'

// Shadow samples are taken at both ends and the centre of the deck.
// One high bit on either endpoint encodes an actual junction, allowing the
// fragment shader to stop lane stripes and kerbs where roads intersect.
export function lightRoads47(ways,shade){
  const nodes=new Map(),key=(x,z)=>Math.round(x*1.25)*1048576+Math.round(z*1.25)
  const n=ways.length/9,values=new Uint8Array(n*3)
  const joints=new Float64Array(n*2)
  for(let r=0;r<n;r++){
    const i=r*9,dx=ways[i+3]*ways[i+5]*.5,dz=ways[i+4]*ways[i+5]*.5
    for(let j=0;j<2;j++){
      const sign=j*2-1,k=key(ways[i]+sign*dx,ways[i+1]+sign*dz)
      joints[2*r+j]=k
      nodes.set(k,(nodes.get(k)||0)+1)
    }
  }
  for(let r=0;r<n;r++){
    const i=r*9
    for(let j=0;j<3;j++){
      const along=(j-1)*ways[i+5]*.435
      const x=ways[i]+ways[i+3]*along,z=ways[i+1]+ways[i+4]*along
      const exposure=shade&&!ways[i+8]?Math.max(0,Math.min(1,shade(x,z))):0
      const junction=j!==1&&nodes.get(joints[2*r+j/2])>=3&&ways[i+5]>=14&&!ways[i+8]
      values[r*3+j]=(junction?128:0)+Math.round(127*exposure)
    }
  }
  return values
}

// Preserve both the natural gradient and the colour of the crown under the
// directional key, even when the phone drops to the simplified tree mesh.
const canopy47=`
  // Opposing ordered masks retain opaque depth, including during LOD
  // changes. Never introduce transparent overdraw/sorting on a phone.
  if(abs(lamp46.a)<1.){
    float mask49=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if((lamp46.a<0.?1.-mask49:mask49)>=abs(lamp46.a))discard;
  }
  if(cluster47.y<-.5){
    #ifdef FA_NEAR47
      if(!available47())discard;
      vec2 spray47=.01+.98*cluster47.xz;
      float mip47=max(length(dFdx(spray47)),length(dFdy(spray47)));
      vec3 leaves47=fetch47(spray47,vec2(1.,0.),mip47*.70);
      if(leaves47.g<.039 || length(spray47-.5)>.465)discard;
      diffuseColor.rgb=diffuseColor.rgb*.28+leaves47*vec3(.83,.87,.76);
    #else
      discard;
    #endif
  }else if(cluster47.y>.0){
    float nearLeaf=1.-smoothstep(255.,595.,1./gl_FragCoord.w);
    vec2 plantUV50=cluster47.xz*.62+vec2(.23,-.87)*cluster47.y;
    float spread50=length(fwidth(plantUV50));
    if(amount53<1.&&nearLeaf>.01){
      float leaf=sin(uvStreet.x*26.+uvStreet.y*27.)*cos(uvStreet.z*21.-uvStreet.y*11.);
      diffuseColor.rgb*=1.+.21*nearLeaf*leaf*(1.-amount53);
      if(ready50>.5){
        float pigment50=mineral50(vec2(0.),plantUV50,spread50,.127);
        diffuseColor.rgb*=1.+.68*nearLeaf*pigment50*(1.-amount53);
      }
    }
    #ifdef FA_NEAR47
      if(available47()&&nearLeaf>.01){
        vec2 st47=vec2(cluster47.x*.5,.35*cluster47.z-.72*(cluster47.y-.5));
        vec2 uv47=clamp(st47*.87+.5,.01,.99);
        vec3 tex47=fetch47(uv47,vec2(1.,0.),1.35*max(length(dFdx(uv47)),length(dFdy(uv47))));
        float green47=max(tex47.g,max(tex47.r,tex47.b));
        float edge47=smoothstep(.17,.43,length(st47));
        if(green47<.007*nearLeaf*edge47 && edge47>.1 && nearLeaf>.23)discard;
        float scatter47=clamp(green47*6.2,.23,1.92);
        vec3 leaves47=diffuseColor.rgb*scatter47+tex47*.31;
        diffuseColor.rgb=mix(diffuseColor.rgb,leaves47,nearLeaf*(.91-.54*amount53));
      }
    #endif
    diffuseColor.rgb=foliage53(diffuseColor.rgb,plantUV50+species53.xy,spread50,species53.z,
                                .88*(1.-smoothstep(510.,1120.,1./gl_FragCoord.w)));
  }
`
const asphalt47=`
  float width47=roadSize47.y;
  float across47=abs(uvStreet.z)*width47;
  float run47=(uvStreet.x+.5)*roadSize47.x;
  float end47=roadSize47.x-run47;
  float pix47=clamp(max(fwidth(across47),fwidth(run47)),.048,2.7);
  float front47=roadGap47.x>.5?run47:256.;
  float back47=roadGap47.y>.5?end47:256.;
  float junction47=min(front47,back47);
  float clear47=smoothstep(width47*.49,width47*.49+1.0,junction47);
  float shadow47=mix(roadShade47.y,(uvStreet.x<0.?roadShade47.x:roadShade47.z),abs(uvStreet.x)*2.);
  float lampPool47=0.;
  float track47=abs(abs(across47-width47*.212)-.77);
  float wheel47=1.-smoothstep(.058,.27+pix47,track47);
  vec3 duskReflect47=vec3(0.);
  float sunTerm47=max(0.,dot(normalize(cameraPosition-roadWorld47),reflect(-key47,vec3(0.,1.,0.))));
  if(uvStreet.y<.204){
    float course47=abs(fract(uvStreet.y*1.7)-.5);
    diffuseColor.rgb*=.59+.41*smoothstep(.012,.074+pix47*.38,course47);
  }else if(uvStreet.y>.295||abs(uvStreet.z)>.438){
    if(clear47<.45&&uvStreet.y>.22)discard;
    // A 40 cm kerb aliases into bright pinpoints from several hundred
    // metres up. Integrate the edge into its dusty shoulder as it shrinks.
    float kerb49=1.-smoothstep(.16,.67,pix47);
    diffuseColor.rgb=mix(vec3(.132,.126,.114),diffuseColor.rgb,kerb49);
    float joint47=abs(fract(.59*run47)-.5);
    diffuseColor.rgb*=.72+.23*smoothstep(.01,.025+pix47*.24,joint47);
    if(junction47>width47*.5&&junction47<width47*.5+2.2)
      diffuseColor.rgb*=vec3(1.2,.8,.33);
  }else if(uvStreet.y>.218){
    vec3 asphalt47=vec3(.088,.092,.096);
    #ifdef FA_NEAR47
      if(available47()){
        // Airport-relative metres keep the aggregate in place across adjoining
        // sections. Vary the patch scale with the width class of the road.
        vec2 texCoord47=roadWorld47.xz/(12.+width47*.38);
        vec3 stone47=fetch47(texCoord47,vec2(0.),pix47*.07);
        asphalt47=mix(asphalt47,clamp(stone47,vec3(.012),vec3(.26)),.81);
      }
    #endif
    if(paved50>.5&&pix47<1.23){
      vec2 roadUV50=mat2(.94,-.342,.342,.94)*roadWorld47.xz/29.;
      vec3 mix50=surface49(road50,vec2(0.,1.),roadUV50,pix47/29.);
      asphalt47=mix(asphalt47,mix50*vec3(1.03,1.05,1.07),.71*(1.-smoothstep(.34,1.23,pix47)));
    }
    float grit47=sin(roadWorld47.x*.43+roadWorld47.z*.17)*sin(roadWorld47.z*.39);
    float grime47=smoothstep(.305,.437,abs(uvStreet.z));
    asphalt47*=1.-.21*wheel47-.23*grime47+.026*grit47;
    // Painted markings use metres. Minor streets have no centre stripe.
    float stripe47=width47>10.?.112:.084;
    float middle47=width47>6.8?1.-smoothstep(stripe47,stripe47+pix47*.51,across47):0.;
    float dash47=1.-smoothstep(2.96,3.1+pix47,mod(run47+.9,8.));
    float shoulder47=width47>7.?1.-smoothstep(.064,.064+pix47*.5,abs(across47-width47*.385)):0.;
    float cross47=0.;
    if(width47>=6.&&junction47<width47*.5+2.55&&junction47>width47*.5+.25){
      float gap47=abs(fract(across47/.89)-.5);
      cross47=(1.-smoothstep(.21,.22+pix47*.33,gap47))*float(across47<width47*.39);
    }
    float pixelsAcross49=width47/max(.03,fwidth(uvStreet.z)*width47);
    float resolution47=(1.-smoothstep(.15,.98,pix47))*smoothstep(3.,9.,pixelsAcross49);
    float paint47=clear47*resolution47*max(max(shoulder47,middle47*dash47),cross47);
    vec3 markings47=mix(vec3(.58,.58,.52),vec3(.79,.598,.25),middle47*(1.-cross47));
    asphalt47=mix(asphalt47,markings47,paint47*(.78+.13*grit47));
    float patch47=wet47*clamp(.77+.34*grit47,0.,1.);
    vec3 dust49=mix(vec3(.139,.124,.098),vec3(.094,.089,.075),wet47);
    asphalt47=mix(asphalt47,dust49,grime47*(.19+.21*(1.-resolution47)));
    diffuseColor.rgb=asphalt47*(1.-.34*patch47);
    float shine47=(.065+.6*patch47)*pow(sunTerm47,26.)*(1.-shadow47);
    float fresnel49=pow(1.-clamp(abs(normalize(cameraPosition-roadWorld47).y),0.,1.),5.);
    float coat49=finishStreet49*mix(.055+.26*patch47,.42+.36*patch47,paint47)*(1.-shadow47);
    duskReflect47=vec3(1.,.88,.69)*(shine47+coat49*pow(sunTerm47,56.))
      +vec3(.092,.146,.19)*coat49*fresnel49;
    float lampX47=uvStreet.x*roadSize47.x;
    float lampZ47=(uvStreet.z+.29)*width47;
    lampPool47=exp(-.029*(lampX47*lampX47+lampZ47*lampZ47))*float(width47>=7.&&roadSize47.x>26.);
  }
  diffuseColor.rgb*=cloud50(roadWorld47)*(1.-.57*shadow47);
`
export function streetMaterial47(type,c,clock49={value:1}){
  const mat=new T.MeshLambertMaterial({vertexColors:true})
  const tree=type==='oak'||type==='duct',lane=type==='avenue'||type==='bridge'
  const road=lane&&plate49(c,mat)
  const car=type==='cars',lit=c.time!=='Day'
  const tex=(tree||lane)&&detail47()
  if(tex)mat.defines={...mat.defines,FA_NEAR47:1}
  // Both levels of tree and roadway geometry share one shader per family.
  mat.customProgramCacheKey=()=>['s47',tree?'leaf':lane?'pave':type,lit,!!tex].join('_')
  mat.onBeforeCompile=s=>{
    if(tree||lane)bind50(s,c,tree)
    if(tex)s.uniforms.plates47={value:tex}
    if(tree)s.uniforms.canopyTime49=clock49
    if(lane){
      s.uniforms.road50={get value(){return road?.map||null}}
      s.uniforms.paved50={get value(){return road?.map?1:0}}
      s.uniforms.key47={value:new T.Vector3(...airportLight37(c).direction)}
      s.uniforms.finishStreet49={value:finish49(c)*(c.time==='Night'?.10:1)}
      s.uniforms.wet47={value:c.wet?1:0}
    }
    const prefix='varying vec3 uvStreet; varying vec4 lamp46;\n'+(tree?'varying vec3 cluster47; varying vec3 species53;\n':'')+(lane?
      'varying vec3 roadShade47; varying vec2 roadGap47; varying vec3 roadWorld47; varying vec2 roadSize47;\n':'')
    s.vertexShader=(tree?'attribute vec3 crown47; attribute vec2 phase49; uniform float canopyTime49;\n':'')+prefix+s.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
      uvStreet=position;
      lamp46=vec4(0.,0.,0.,1.);
      ${tree?`
        cluster47=crown47;
        // Stable across swaps between full and medium tree geometry.
        vec2 rooted53=fract(instanceMatrix[3].xz*vec2(.31417,.19731));
        species53=vec3(rooted53,step(.81,rooted53.y));
        float opacity49=smoothstep(0.,1.,(canopyTime49-phase49.x)*sign(phase49.y));
        lamp46.a=abs(phase49.y)>1.5?-opacity49:opacity49;
      `:''}
      ${lane?`
        vColor.rgb=color.rgb;
        roadShade47=mod(instanceColor.rgb,128.)/127.;
        roadGap47=step(vec2(128.),instanceColor.rb);
        roadWorld47=(instanceMatrix*vec4(position,1.)).xyz;
        roadSize47=vec2(length(instanceMatrix[0].xz),length(instanceMatrix[2].xz));
      `:''}
      ${car?`
        vColor.b=color.b*floor(instanceColor.b)/255.;
        lamp46.a=fract(instanceColor.b)*2.;
      `:''}
      if(color.r>1.01){
        vColor.rgb=color.g<.25?vec3(.8,.026,.01):vec3(.89,.81,.68);
        ${lit?'lamp46.rgb=color.g<.25?vec3(3.2,.025,.01):vec3(3.5,2.51,1.35);':''}
      }`)
    if(tree)s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      // Offset the leader, vary the width of each tier and leave the trunk
      // anchored. Use the same seed as the tree tint, never gl_InstanceID.
      float seed49=fract(instanceColor.r*11.426);
      float branch49=fract(instanceColor.r*25.21);
      float top49=smoothstep(.18,.9,position.y);
      // Keep the spray attached to the same branch on a tapered crown.
      float taper53=mix(1.,1.-.47*top49*top49,species53.z);
      float side53=dot(position.xz,species53.xy-.5);
      transformed.xz*=(1.+(seed49-.5)*(.22-.35*top49))*taper53;
      transformed.xz+=top49*side53*vec2(.138,-.074);
      transformed.xz+=vec2(seed49-.5,branch49-.5)*(.19*top49);
      transformed.y+=.11*(branch49-.5)*position.x*top49;
    `)
    s.fragmentShader=prefix+(tex?sample47:'')+(lane?sample49+'uniform sampler2D road50;uniform float paved50;uniform float wet47,finishStreet49;uniform vec3 key47;\n':'')+
      s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        ${car?'if(lamp46.a<.999 && fract(dot(gl_FragCoord.xy,vec2(.75488,.56984)))>lamp46.a)discard;':''}
        ${tree?canopy47:lane?asphalt47:''}`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance+=lamp46.rgb;
        ${lane?'totalEmissiveRadiance+=duskReflect47;':''}
        ${lit&&lane?'totalEmissiveRadiance+=lampPool47*vec3(.18,.088,.024);':''}`)
    if(tree)finish53(s,c,true,false)
  }
  return mat
}
