import * as T from './three.js'
import {finish49,plate49,surfaceVars49,paving49,sample49} from './surface49.js'
import {materialMap42} from './material42.js'
import {wetReflection42, wetUniforms42} from './water42.js'

// Only the material atlas is downloaded. All light transport happens locally.
let tile
export function preparePavement() {
  if (tile) return tile
  if (typeof Image !== 'function') return Promise.resolve(null)
  const img = new Image()
  img.decoding = 'async'
  img.src =
    navigator.connection?.saveData ||
    navigator.deviceMemory <= 3 ||
    globalThis.matchMedia?.('(pointer: coarse)')?.matches
      ? '/asphalt1024.webp'
      : '/asphalt2048.webp'
  tile = img
    .decode()
    .then(() => img)
    .catch(() => {
      tile = null
      return null
    })
  return tile
}

export function hangarLight(scene, sky, c) {
  // Downsample the upper dome for specular IBL. Three prefilters it for
  // different roughnesses. A muted ground return keeps the belly in shade.
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  ctx.translate(512, 0)
  ctx.scale(-1, 1)
  const grad = ctx.createLinearGradient(0, 128, 0, 256)
  grad.addColorStop(0, c.time === 'Night' ? '#22283b' : '#777e81')
  grad.addColorStop(
    0.18,
    c.time === 'Night'
      ? '#141927'
      : c.a.type === 'desert'
        ? '#736350'
        : '#51554d',
  )
  grad.addColorStop(1, c.time === 'Night' ? '#0d0f1a' : '#30383f')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 256)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.mapping = T.EquirectangularReflectionMapping
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  function paint() {
    const src = sky.material.map.image
    ctx.drawImage(src, 0, 0, src.width, src.height * 0.5, 0, 0, 512, 128)
    texture.needsUpdate = true
  }
  paint()
  scene.environment = texture
  scene.environmentIntensity = 0.67
  return texture
}

// One reflected ray from each glistening surface point into aircraft space.
// Intersections use a cheap bounding sphere followed by the fuselage,
// swept wing profiles, stabilisers, nacelles and landing gear. Only the
// aircraft is traced. A miss returns the filtered light from the sky.
const tracing = `
 varying vec3 arcSurfacePoint;
 uniform mat4 arcToAircraft;
 uniform vec3 arcPaint;
 uniform float arcGear;
 uniform float arcTrace;
 uniform float arcDay;
 float rayEllipsoid(vec3 p,vec3 d,vec3 center,vec3 h) {
   vec3 o=(p-center)/h, v=d/h;
   float a=dot(v,v), b=dot(v,o), det=b*b-a*(dot(o,o)-1.);
   if(det<0. || b>=0.)return 1e5;
   return (-b-sqrt(det))/a;
 }
 float rayBox16(vec3 p,vec3 d,vec3 center,vec3 halfSize){
    vec3 o=p-center;
    vec3 inv=sign(d+1.e-7)/max(abs(d),vec3(.00001));
    vec3 mid=-o*inv, rad=halfSize*abs(inv);
    vec3 lo=mid-rad,hi=mid+rad;
    float entry=max(lo.x,max(lo.y,lo.z)),exitT=min(hi.x,min(hi.y,hi.z));
    return (entry>0. && entry<exitT)?entry:1.e5;
 }
 vec3 traceJet(vec3 w,vec3 ray,vec3 backdrop,float cover){
    if(arcTrace<.5||cover<.016||ray.y<=.001)return backdrop;
    vec3 p=(arcToAircraft*vec4(w,1.)).xyz;
    vec3 d=normalize(mat3(arcToAircraft)*ray);
    float along=-dot(p,d);
    vec3 separation=p+along*d;
    if(along< -22.||along>420.||dot(separation,separation)>620.)return backdrop;
    float t=min(rayBox16(p,d,vec3(0.,4.,-3.),vec3(1.76,1.79,12.5)),
                rayEllipsoid(p,d,vec3(0.,4.,-2.),vec3(2.11,2.09,18.)));
    vec3 paint=vec3(.078,.104,.124);
    vec3 wingP=p,wingD=d;
    float tail=rayBox16(p,d,vec3(0.,8.,14.),vec3(.32,4.2,2.));
    if(tail<t){paint=arcPaint*.2;t=tail;}
    for(int i=0;i<2;i++){
       float s=i==0?-1.:1.;
       float nacelle=rayEllipsoid(p,d,vec3(5.75*s,2.17,-4.),vec3(1.45,1.53,3.42));
       if(nacelle<t){paint=arcPaint*.31+vec3(.012);t=nacelle;}
       wingP.z=p.z-.41*s*p.x;wingD.z=d.z-.41*s*d.x;
       wingP.y=p.y-.126*s*p.x;wingD.y=d.y-.126*s*d.x;
       // Intersect the actual swept, tapered planform from airframe.js.
       float denom=d.y-.095*s*d.x;
       if(abs(denom)>.0001){
         float foil=(2.86+.095*s*p.x-p.y)/denom;
         float span=(p.x+foil*d.x)*s;
         float chord=p.z+foil*d.z+5.7-.565*span;
         if(foil>0.&&foil<t&&span>1.3&&span<17.5&&chord>0.&&chord<7.85-.373*span){
           paint=vec3(.046,.06,.076);
           t=foil;
         }
       }
       float stabilizer=rayBox16(wingP,wingD,vec3(s*3.4,4.65,12.54),vec3(3.42,.22,1.5));
       if(stabilizer<t){paint=vec3(.046,.06,.076);t=stabilizer;}
       if(arcGear>.8){
         float wheels=rayBox16(p,d,vec3(3.5*s,.95,.3),vec3(.56,1.08,1.08));
         if(wheels<t){paint=vec3(.018,.021,.027);t=wheels;}
       }
    }
    if(t>420.)return backdrop;
    return mix(backdrop,paint*arcDay,cover*(1.-smoothstep(106.,405.,t)));
 }
`

export {tracing as reflectedJet42}

const attach = (material, vars, kind, extra, body) => {
  const base = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + ':arc16-' + kind
  material.onBeforeCompile = function (shader, renderer) {
    base.call(this, shader, renderer)
    Object.assign(shader.uniforms, vars)
    shader.vertexShader =
      'varying vec3 arcSurfacePoint;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `arcSurfacePoint=(modelMatrix*vec4(transformed,1.)).xyz;
     #include <project_vertex>`,
      )
    shader.fragmentShader =
      tracing +
      extra +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        body + '\n#include <opaque_fragment>',
      )
  }
}

// Paving atlas is sRGB. Three decodes to linear light, where 50% grey
// is ~0.216. Keep world texel density independent of runway length and
// derive gradients before tiling so seams do not wash out at grazing angles.
const paving42=`
uniform sampler2D ground42;
vec3 patch42(vec2 metres, vec2 cell,vec2 dx,vec2 dy){
  vec2 at=fract(metres*.25);
  float guard=min(.18,.002+max(length(dx),length(dy))*.19);
  at=clamp(at,vec2(guard),vec2(1.-guard));
  return textureGrad(ground42,.5*(cell+at),dx*.125,dy*.125).rgb;
}
`

// Add texture to the actual 3D paint and shoulders, so their altitude, width
// and spacing are still defined by the runway model, not a texture stamp.
export function finishPaving42(material,paint=false,c={}){
  const atlas=materialMap42('paving')
  if(!atlas)return material
  const base=material.onBeforeCompile
  const key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+(paint?':paint42':':concrete42')
  material.onBeforeCompile=function(shader,renderer){
    base.call(this,shader,renderer)
    shader.uniforms.ground42={value:atlas}
    const solar=surfaceVars49(c,null)
    shader.uniforms.keyCoat49=solar.sunDir49
    shader.uniforms.film49={value:finish49(c)*solar.sunPower49.value*(c.wet?1.22:1)}
    shader.vertexShader='varying vec2 feet42;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',
      `vec4 pos42=vec4(transformed,1.);
       #ifdef USE_INSTANCING
         pos42=instanceMatrix*pos42;
       #endif
       feet42=(modelMatrix*pos42).xz;
       #include <project_vertex>`)
    shader.fragmentShader=paving42+'uniform vec3 keyCoat49;uniform float film49;varying vec2 feet42;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       vec2 dx42=dFdx(feet42),dy42=dFdy(feet42);
       float fade42=1.-smoothstep(.05,.45,max(length(dx42),length(dy42)));
       vec3 viewCoat49=normalize(cameraPosition-vec3(feet42.x,.24,feet42.y));
       float graze49=pow(clamp(1.-viewCoat49.y,0.,1.),5.);
       float key49=pow(max(0.,dot(viewCoat49,reflect(-keyCoat49,vec3(0.,1.,0.)))),64.);
       float coated49=film49*(.3+.7*fade42);
       ${paint?`diffuseColor.rgb*=1.-coated49*(.18-.11*graze49);
       diffuseColor.rgb+=vec3(1.,.92,.77)*key49*.34*coated49;`:
       `diffuseColor.rgb+=coated49*(vec3(.045,.064,.087)*graze49+vec3(.131,.105,.073)*key49);`}
       if(fade42>.001){
         vec3 pavement42=patch42(feet42,vec2(${paint?'1.':'0.'},0.),dx42,dy42);
         vec3 grain42=clamp((pavement42-.216)*${paint?'1.76':'2.26'},vec3(-.62),vec3(.27));
         diffuseColor.rgb*=1.+fade42*grain42;
       }`)
  }
  return material
}

const tarmac42=`
       vec2 xy42=arcSurfacePoint.xz;
       vec2 dx42=dFdx(xy42),dy42=dFdy(xy42);
       float fade42=1.-smoothstep(.07,.52,max(length(dx42),length(dy42)));
       if(fade42>.001){
         vec3 grain42=patch42(xy42,vec2(0.,1.),dx42,dy42);
         vec2 rotated42=mat2(.76,-.65,.65,.76)*xy42;
         mat2 rotate42=mat2(.76,-.65,.65,.76);
         vec3 cut42=patch42(rotated42,vec2(1.,1.),rotate42*dx42,rotate42*dy42);
         vec3 tarmac42=mix(grain42,cut42,.32+.38*asphaltTex.b);
         vec3 grainAlbedo42=clamp((tarmac42-.216)*2.1,vec3(-.48),vec3(.34));
         diffuseColor.rgb*=1.+fade42*grainAlbedo42;
         roughnessFactor=clamp(roughnessFactor-grainAlbedo42.g*.145*fade42,.085,.98);
       }
`

export function surfaceOptics(terrain, jet, c, profile) {
  const inv = new T.Matrix4()
  const vars = {
    arcToAircraft: { value: inv },
    arcPaint: { value: new T.Color(c.hudson ? 0x10bfc2 : profile.color) },
    arcGear: { value: 1 },
    arcTrace: { value: 1 },
    arcDay: {
      value:
        c.time === 'Night'
          ? 0.095
          : ['Dawn', 'Dusk'].includes(c.time)
            ? 0.6
            : 1,
    },
  }
  if (terrain.surface) {
    const mat = terrain.surface.material
    const paving=materialMap42('paving')
    const stone49=plate49(c,mat)
    const wet=!!(c.wet&&terrain.water42)
    const packed = new T.CanvasTexture(mat.map.image)
    packed.wrapS = packed.wrapT = T.RepeatWrapping
    packed.anisotropy = 4
    const strength = { value: 0 }
    let active = true
    mat.addEventListener('dispose', () => {
      active = false
      packed.dispose()
    })
    preparePavement().then((image) => {
      if (active && image) {
        packed.dispose()
        packed.image = image
        packed.needsUpdate = true
        strength.value = 1
      }
    })
    attach(
      mat,
      {
        ...vars,
        ...(paving?{ground42:{value:paving}}:{}),
        ...(wet?{...terrain.water42.uniforms,length42:{value:c.a.len}}:{}),
        ...surfaceVars49(c,stone49),
        grainMap49:{get value(){return stone49?.map||packed}},
        arcPavement: { value: packed },
        arcMaterial: strength,
        arcDome: { value: terrain.sky.material.map },
      },
      'tarmac' + Number(wet) + ':' + Number(!!paving),
      sample49+'uniform sampler2D grainMap49,arcPavement,arcDome;uniform float arcMaterial;\n'+
        (paving?paving42:'')+(wet?wetUniforms42:''),
      wet?wetReflection42:'',
    )
    const base = mat.onBeforeCompile
    mat.onBeforeCompile = function (shader, renderer) {
      base.call(this, shader, renderer)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
       #include <roughnessmap_fragment>
       vec2 tarmacUV=arcSurfacePoint.xz/26.;
       vec3 asphaltTex=mix(vec3(.5),texture2D(arcPavement,tarmacUV,-.35).rgb,arcMaterial);
       ${wet?`
       // Break up the 26 m repeat with the broader runoff gradient.
       vec2 slope42=mat2(.882,-.471,.471,.882)*arcSurfacePoint.xz;
       float drainage42=texture2D(arcPavement,slope42*vec2(.019,.034)).g;
       asphaltTex.g=mix(asphaltTex.g,drainage42,.46*arcMaterial);
       `:''}
       diffuseColor.rgb*=clamp(.996+.74*(asphaltTex.r-.5)+.14*(asphaltTex.b-.5),.67,1.32);
       roughnessFactor=clamp(roughnessFactor+ (asphaltTex.b-.5)*.25 - ${c.wet ? '.27' : '.03'}*asphaltTex.g,.105,.98);
       ${paving?tarmac42:''}
       ${paving49}
     `,
      )
    }
  }
  if (c.sector !== 1 && terrain.ocean) {
    attach(
      terrain.ocean.material,
      vars,
      terrain.water42?.coast?'coastal42':'water',
      '',
      `
      vec3 seaRay=normalize(arcSurfacePoint-cameraPosition);
      vec3 mirrorDir42=vec3(seaRay.x,abs(seaRay.y),seaRay.z);

      ${terrain.water42?.coast?`
      mirrorDir42=normalize(mix(mirrorDir42,mirrored42,.78*sea42.w));
      // Intersect the aircraft along the sunlight ray. This is evaluated
      // after shading the water since seaReflection replaces the Phong pass.
      if(arcTrace>.5 && solar42.w>.025 && sea42.w>.01 &&
        dot(arcSurfacePoint-cameraPosition,arcSurfacePoint-cameraPosition)<250000.){
        vec3 vis42=traceJet(arcSurfacePoint,solar42.xyz,vec3(1.),1.);
        float shadow42=(1.-vis42.g)*(.57*solar42.w*sea42.w);
        outgoingLight*=1.-shadow42;
      }`:''}
      outgoingLight=traceJet(arcSurfacePoint,mirrorDir42,outgoingLight,.3+.48*pow(1.-abs(seaRay.y),4.));`,
    )
  }
  return (f, enabled) => {
    vars.arcTrace.value = enabled && !f.impact ? 1 : 0
    if (!vars.arcTrace.value || (!c.wet && !terrain.ocean)) return
    // Only the aircraft root transform is needed for the reflection ray.
    // The main render pass updates the hundreds of child meshes once.
    jet.updateWorldMatrix(true, false)
    inv.copy(jet.matrixWorld).invert()
    vars.arcGear.value = f.gear ?? 1
  }
}
