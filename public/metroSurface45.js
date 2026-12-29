import * as T from './three.js'
import {ground48} from './district48.js'
import {imagery45} from './imagery45.js'
import {metro45} from './metro45.js'
import {load45} from './surface15.js'
import {modelTexture46} from './facades41.js'

// Return the affine transform from runway metres to the north-up satellite
// mosaic. Image textures use flipY so north increases along the V axis.
export function photoFrame45(m,frame,photo){
  const c=metro45(m)
  const k=Math.cos(photo.lat*Math.PI/180)/Math.cos(frame.lat*Math.PI/180)/photo.size
  return {
    origin:[c.x,c.z],
    east:[k*frame.cos,k*frame.sin],
    north:[-frame.sin/photo.size,frame.cos/photo.size]
  }
}
export function metroSurface45(c,frame,farAtlas48={value:null}){
  const m=c.geo,photo=imagery45[m.id]
  const view=photo&&photoFrame45(m,frame,photo)
  const {origin,east,north}=view||{origin:[0,0],east:[0,0],north:[0,0]}
  const tone=c.time==='Night'?[.044,.069,.135]:['Dusk','Dawn'].includes(c.time)?[.94,.60,.49]:[.90,.93,.98]
  const uniforms={
    farAtlas48,mosaic45:{value:null},mosaicWeight45:{value:0},soil45:{value:null},grainWeight45:{value:0},
    center45:{value:origin},east45:{value:east},north45:{value:north},tone45:{value:tone}
  }
  let dead=false,loading=false,ready
  function bind(name,weight,image){
    if(dead||!image)return
    const texture=new T.CanvasTexture(image)
    texture.colorSpace=T.SRGBColorSpace
    texture.anisotropy=2
    uniforms[name].value=texture
    uniforms[weight].value=1
  }
  function update(f){
    if(dead||loading||!photo||navigator.connection?.saveData||
        Math.hypot(f.x-origin[0],f.z-origin[1])>11500)return
    loading=true
    const image=new Image()
    image.decoding='async'
    ready=new Promise(resolve=>{
      image.onerror=()=>resolve()
      image.onload=()=>{
        if(image.naturalWidth===photo.pixels&&image.naturalHeight===photo.pixels)bind('mosaic45','mosaicWeight45',image)
        resolve()
      }
    })
    image.src='/'+photo.asset
    const film=modelTexture46()
    if(film){uniforms.soil45.value=film;uniforms.grainWeight45.value=2}
    else load45('ground45').then(img=>bind('soil45','grainWeight45',img))
  }
  function apply(mat){
    mat.customProgramCacheKey=()=> 'metro-ground-45'
    mat.onBeforeCompile=s=>{
      Object.assign(s.uniforms,uniforms)
      s.vertexShader='varying vec2 terrain45;\n'+s.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n terrain45=vec2(position.x,-position.z);')
      s.fragmentShader=`varying vec2 terrain45;
        uniform sampler2D mosaic45, soil45, farAtlas48;
        uniform float mosaicWeight45,grainWeight45;
        uniform vec2 center45,east45,north45;
        uniform vec3 tone45;
      `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec2 d45=terrain45-center45;
        vec2 st45=vec2(dot(d45,east45),dot(d45,north45));
        float edge45=max(abs(st45.x),abs(st45.y));
        float weight45=mosaicWeight45*(1.-smoothstep(.43,.50,edge45));
        if(weight45>0.){
          vec3 rgb45=texture2D(mosaic45,st45+.5).rgb*tone45;
          float luminance47=dot(rgb45,vec3(.21,.72,.07));
          rgb45*=1.-.43*smoothstep(.23,.66,luminance47);
          float close45=min(grainWeight45,1.)*(1.-smoothstep(280.,1500.,1./gl_FragCoord.w));
          if(close45>0.&&textureSize(soil45,0).x>500){
            vec2 p45=mat2(.9211,.3894,-.3894,.9211)*terrain45/75.;
            if(grainWeight45>1.)p45*=1.5625;
            vec2 cell45=.012+.476*fract(p45);
            float grass45=smoothstep(.005,.06,rgb45.g-rgb45.r);
            vec3 detail45=textureGrad(soil45,cell45+vec2(grainWeight45>1.?0.:.5*step(.45,grass45)),dFdx(p45)*.476,dFdy(p45)*.476).rgb;
            if(grainWeight45>1.){
              float greenery46=smoothstep(-.025,.028,rgb45.g-rgb45.r)*smoothstep(.005,.04,rgb45.g-rgb45.b);
              rgb45=mix(rgb45,detail45*vec3(.82,.88,.68),greenery46*close45*.54);
            }
            // Keep soil and open lots textured where low-resolution
            // imagery alone would give a single block of colour.
            float soilRelief47=dot(detail45,vec3(.25,.6,.15))-.2;
            rgb45*=1.+clamp(soilRelief47*1.51,-.245,.3)*close45;
          }
          ${ground48}
          diffuseColor.rgb=mix(diffuseColor.rgb,rgb45,weight45);
        }`)
    }
  }
  return {apply,update,view,
    prepare(f){update(f);return ready&&Promise.race([ready,new Promise(done=>setTimeout(done,1200))])},
    // Transparent map paint preserves the georegistered base while keeping
    // separate street markings, water, projected shadows and building contact.
    beneath(corners){
      if(!uniforms.mosaicWeight45.value)return false
      for(let i=0;i<8;i+=2){
        const x=corners[i]-origin[0],z=corners[i+1]-origin[1]
        if(Math.max(Math.abs(x*east[0]+z*east[1]),Math.abs(x*north[0]+z*north[1]))>.465)return false
      }
      return true
    },
    dispose(){dead=true;uniforms.mosaic45.value?.dispose();if(uniforms.grainWeight45.value===1)uniforms.soil45.value?.dispose()}
  }
}
