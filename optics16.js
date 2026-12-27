import * as T from './three.js'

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
      ? './asphalt1024.webp'
      : './asphalt2048.webp'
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
       float foil=rayBox16(wingP,wingD,vec3(s*9.,2.72,-2.7),vec3(9.1,.25,1.98));
       float stabilizer=rayBox16(wingP,wingD,vec3(s*3.4,4.65,12.54),vec3(3.42,.22,1.5));
       if(min(foil,stabilizer)<t){paint=vec3(.046,.06,.076);t=min(foil,stabilizer);}
       if(arcGear>.8){
         float wheels=rayBox16(p,d,vec3(3.5*s,.95,.3),vec3(.56,1.08,1.08));
         if(wheels<t){paint=vec3(.018,.021,.027);t=wheels;}
       }
    }
    if(t>420.)return backdrop;
    return mix(backdrop,paint*arcDay,cover*(1.-smoothstep(106.,405.,t)));
 }
`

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

export function surfaceOptics(terrain, jet, c, profile) {
  const inv = new T.Matrix4()
  const vars = {
    arcToAircraft: { value: inv },
    arcPaint: { value: new T.Color(profile.color) },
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
        arcPavement: { value: packed },
        arcMaterial: { value: strength },
        arcDome: { value: terrain.sky.material.map },
      },
      'tarmac' + Number(c.wet),
      'uniform sampler2D arcPavement,arcDome;uniform float arcMaterial;\n',
      c.wet
        ? `
     vec3 viewRay=normalize(arcSurfacePoint-cameraPosition);
     float grazing=1.-abs(viewRay.y);

     // Rays in the horizontal plane. Pool depth controls reflected energy.
     vec2 skyUv=vec2(fract(atan(viewRay.z,-viewRay.x)*.159155),.5+.31831*asin(clamp(abs(viewRay.y),.012,.996)));
     vec3 skyLight=textureLod(arcDome,skyUv,2.7).rgb;
     float pond=smoothstep(.27,.67,asphaltTex.g);
     float mirror=.11+pow(grazing,3.)*.84;
     vec3 bounce=traceJet(arcSurfacePoint,vec3(viewRay.x,abs(viewRay.y),viewRay.z),skyLight,.92);
     outgoingLight=mix(outgoingLight,bounce,(.23+pond*.69)*mirror);
     float edgeLamp=pow(max(0.,1.-abs(abs(vMapUv.x-.5)-.466)*59.),3.);
     float flare=pow(fract(vMapUv.y*1.96667+course*.65),5.);
     outgoingLight+=edgeLamp*flare*(pond*.75+.25)*vec3(.94,.85,.69);`
        : '',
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
       diffuseColor.rgb*=clamp(.996+.74*(asphaltTex.r-.5)+.14*(asphaltTex.b-.5),.67,1.32);
       roughnessFactor=clamp(roughnessFactor+ (asphaltTex.b-.5)*.25 - ${c.wet ? '.27' : '.03'}*asphaltTex.g,.105,.98);
     `,
      )
    }
  }
  if (c.sector !== 1 && terrain.ocean) {
    attach(
      terrain.ocean.material,
      vars,
      'water',
      '',
      `
      vec3 seaRay=normalize(arcSurfacePoint-cameraPosition);

      outgoingLight=traceJet(arcSurfacePoint,vec3(seaRay.x,abs(seaRay.y),seaRay.z),outgoingLight,.3+.48*pow(1.-abs(seaRay.y),4.));`,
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
