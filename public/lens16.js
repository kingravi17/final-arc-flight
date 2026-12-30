import * as T from './three.js'
import { solarVector } from './sky14.js'
import {plumeProjector42,refraction42} from './exhaust42.js'

// A low-resolution scattering and glare buffer followed by a single
// depth-aware camera pass. No history images are kept between flights.
const vertexShader = `
varying vec2 coord;
void main(){
 coord=uv; gl_Position=vec4(position.xy,0.,1.);
}`
const common = `
uniform sampler2D beauty, zbuffer;
uniform vec2 pixel;
uniform mat4 unproject;
uniform vec3 eye,solar;
uniform float dusk,dark,detail,storm;
varying vec2 coord;
vec3 pointAt(vec2 uv,float z){
 vec4 p=unproject*vec4(uv*2.-1.,z*2.-1.,1.);
 return p.xyz/p.w;
}
float arcLuma(vec3 color){return dot(color,vec3(.2126,.7152,.0722));}
float noise(vec2 pos){
 return fract(52.982*fract(dot(pos,vec2(.06711056,.00583715))));
}
`
const scatter =
  common +
  `
uniform sampler2D blanket;
uniform float density,seconds;
uniform vec2 breeze;
uniform float aperture;
vec3 bright(vec2 duv){
 vec3 rgb=texture2D(beauty,coord+duv).rgb;
 float exposure=max(max(rgb.r,rgb.g),rgb.b);
 // Keep saturation in the hot core. A high knee at night stops street
 // lamps and single-channel blue lights from bleeding into the runway.
 float radiation=mix(exposure,.66*arcLuma(rgb)+.34*exposure,dark);
 return min(rgb,vec3(2.4))*smoothstep(.60-.125*dark,.995,radiation);
}
float layer(vec3 p){
  // Slice through a periodically wrapped noise lattice using the ray
  // sample's true altitude. Wind advects the cloud bank in world space.
  vec2 base=p.xz-breeze*seconds;
  vec2 phase=vec2(p.y*.16,-p.y*.29);
  float humid=texture2D(blanket,(base+phase)*.000019).r;
  float wisps=texture2D(blanket,(base-phase*2.)*.000069).g;
  return .4+smoothstep(.29,.75,humid*.69+wisps*.31)*1.44;
}
void main(){
 vec2 s=pixel*aperture;
 vec3 glow=(bright(s)+bright(-s)+bright(vec2(s.x,-s.y))+bright(vec2(-s.x,s.y)))*.25;
 float z=texture2D(zbuffer,coord).r;
 vec3 towards=pointAt(coord,z)-eye;
 float range=min(length(towards),7800.);
 vec3 dir=normalize(towards);
 float offset=.14+.72*noise(floor(gl_FragCoord.xy));
 float mass=0.;
 int count=detail>.9?9:detail<.5?3:5;
 for(int i=0;i<9;i++){
    if(i>=count)break;
    float t=(float(i)+offset)/float(count);
    vec3 world=eye+dir*(t*range);
    float altitude=max(world.y,0.);
    float low=exp2(-altitude/(112.+storm*125.));
    float strat=exp2(-abs(altitude-238.)*.006);
    mass+=layer(world)*(.85*low+.32*strat);
 }
 float optical=mass*range*density/float(count);
 float diffuse=.74+.26*max(0.,dot(dir,solar));
 float amount=(1.-exp(-optical))*diffuse;
 gl_FragColor=vec4(min(glow,vec3(1.)),min(amount,.77));
}
`
// The glare convolution and the broad low-cloud footprint are linear.
// Run their full nine-tap kernel in the scatter buffer's own grid before
// interpolation to UHD. Depth, velocity and lens taps stay per output pixel.
const convolution52=`
uniform sampler2D air52;
uniform vec2 hazePixel;
uniform float detail,dark;
varying vec2 coord;
void main(){
 vec2 s=hazePixel*(1.65-.42*dark);
 vec4 small=texture2D(air52,coord);
 vec4 spread=texture2D(air52,coord+s)+texture2D(air52,coord-s)+texture2D(air52,coord+vec2(s.x,-s.y))+texture2D(air52,coord+vec2(-s.x,s.y));
 vec3 glare=small.rgb*.16+spread.rgb*.145;
 vec2 wide=hazePixel*3.25;
 if(detail>.5 && dark<.5)glare+=.065*(texture2D(air52,coord+vec2(wide.x,0.)).rgb+texture2D(air52,coord-vec2(wide.x,0.)).rgb+texture2D(air52,coord+vec2(0.,wide.y)).rgb+texture2D(air52,coord-vec2(0.,wide.y)).rgb);
 gl_FragColor=vec4(glare,small.a*.59+spread.a*.1025);
}
`
const finish =
  common + refraction42 +
  `
uniform sampler2D air;
uniform vec3 horizon, aircraft;
uniform vec2 hazePixel;
uniform float shutter,focus,lens,bloom;
uniform float groundDetail47;
uniform vec4 jetBounds52;
// Reconstruct the signed separation from depth. Opposite samples cancel
// planar slopes. Reject distant jumps where the sky meets the skyline.
float separation47(float here,float other,float radius){
 float d=(here-other)/max(1.-other,.000035)*radius;
 return clamp(d,-2.85,2.85)*(1.-smoothstep(4.6,17.,abs(d)));
}
uniform mat4 oldClip;
float edge(float n){return clamp(n,0.,1.);}
vec3 exterior(vec2 uv){return texture2D(beauty,clamp(uv,vec2(.001),vec2(.999))).rgb;}
void main(){
 float z=texture2D(zbuffer,coord).r;
 vec3 world=pointAt(coord,z);
 float range=length(world-eye);
 vec3 ray=(world-eye)/max(.0001,range);
 vec2 ripple42=vec2(0.);
 if(all(greaterThanEqual(coord,jetBounds52.xy))&&all(lessThanEqual(coord,jetBounds52.zw)))
    ripple42=hotAir42(coreL42,tipsL42,range)+hotAir42(coreR42,tipsR42,range);
 vec3 center=exterior(coord+ripple42);
 vec3 col=center;
 // Hardware derivatives identify colour boundaries without another read.
 // Retain all contour samples on the aircraft and on high quality modes.
 #ifndef FA_CONVOLVED52
 float localContrast=fwidth(arcLuma(center));
 #endif
 #ifndef FA_SURVEY53
 float falloff=smoothstep(0.,1.,abs(range-focus)/max(range,1.));
 float blur=lens*falloff;
 // Reproject opaque geometry into the preceding frame. A tight clipping
 // volume around the jet keeps the tracked subject crisp in a chase shot.
 vec2 velocity=vec2(0.);
 if(shutter>0.){
   vec4 old=oldClip*vec4(world,1.);
   velocity=(coord-old.xy/max(old.w,.01)*.5-.5)*shutter;
   velocity*=min(1.,7./max(.001,length(velocity/pixel)));
   velocity*=smoothstep(20.,27.,length(world-aircraft));
 }
 vec2 streak=velocity/pixel;
 if(dot(streak,streak)+blur*blur>.095){
   // Six aperture taps with a bilateral weight avoid streaks across a
   // foreground silhouette. Tilt offsets along the camera velocity.
   float total=2.;
   col*=total;
   vec2 petal=vec2(0.,1.);
   for(int i=0;i<6;i++){
     float a=(float(i)-2.5)/5.;
     vec2 tap=coord+a*velocity+petal*pixel*blur;
     float z2=texture2D(zbuffer,tap).r;
     float weight=1.-smoothstep(.012,.36,abs(z-z2)/max(1.-z,.0006));
     col+=exterior(tap)*weight;
     total+=weight;
     petal=mat2(.5,.86603,-.86603,.5)*petal;
   }
   col/=total;
 }
 #endif
 // A short filter along the contour keeps wing and fin diagonals clean.
 // The long-range background already has a depth-aware blur in Cinema.
 bool onJet=dot(world-aircraft,world-aircraft)<784.;
 #ifdef FA_CONVOLVED52
 if(onJet){
 #else
 if((detail<.9 && blur<.32 && (detail>.5 || localContrast>.026))||onJet){
 #endif
   vec3 l=exterior(coord-vec2(pixel.x,0.)),r=exterior(coord+vec2(pixel.x,0.));
   vec3 t=exterior(coord+vec2(0.,pixel.y)),b=exterior(coord-vec2(0.,pixel.y));
   vec2 slope=vec2(arcLuma(t-b),arcLuma(l-r));
   float span=max(abs(slope.x),abs(slope.y));
   if(!onJet&&range<1350.&&groundDetail47>.0){
     vec3 high47=center-.25*(l+r+t+b);
     col+=clamp(high47,-.041,.041)*(.82*groundDetail47);
   }
   if(onJet)col+=clamp(center-.25*(l+r+t+b),-.03,.03)*.32;
   if(span>.045){
     vec2 along=slope*(pixel*.71/span);
     vec3 edgePair=(exterior(coord-along)+exterior(coord+along))*.5;
     vec3 mean=.25*(l+r+t+b);
     float sub=smoothstep(.025,.23,abs(arcLuma(mean-center)));
     // Don't smear a bright distant beacon into adjacent dark pixels.
     float lamps=dark*smoothstep(220.,850.,range)*(.64+.25*smoothstep(.22,.56,span));
     col=mix(col,mix(edgePair,mean,.18*sub),smoothstep(.045,.32,span)*(.36+.4*sub)*(1.-lamps));
   }
 }
 // A four-sample contact pass shares the lens depth target. Omit it
 // when the frame budget is tight and keep it away from jet silhouettes.
 if(groundDetail47>.0&&!onJet&&range>28.&&range<660.&&dark<.5){
   vec2 stride47=pixel*clamp(940./range,1.6,8.4);
   vec2 along47=vec2(stride47.x,0.);
   vec2 across47=vec2(0.,stride47.y);
   float side47=separation47(z,texture2D(zbuffer,coord+along47).r,range)+
                separation47(z,texture2D(zbuffer,coord-along47).r,range);
   float rise47=separation47(z,texture2D(zbuffer,coord+across47).r,range)+
                separation47(z,texture2D(zbuffer,coord-across47).r,range);
   float cavity47=smoothstep(.19,3.18,max(0.,side47)+max(0.,rise47));
   float scale47=1.-smoothstep(465.,660.,range);
   // Warm sun bounce falls away faster than blue skylight in creases.
   col*=vec3(1.)-cavity47*scale47*groundDetail47*vec3(.352,.329,.285);
 }
 #ifdef FA_CONVOLVED52
 vec4 small=texture2D(air,coord);
 vec3 glare=small.rgb;
 float fog52=small.a;
 #else
 vec2 s=hazePixel*(1.65-.42*dark);
 vec4 small=texture2D(air,coord);
 vec4 spread=texture2D(air,coord+s)+texture2D(air,coord-s)+texture2D(air,coord+vec2(s.x,-s.y))+texture2D(air,coord+vec2(-s.x,s.y));
 vec3 glare=small.rgb*.16+spread.rgb*.145;
 vec2 wide=hazePixel*3.25;
 if(detail>.5 && dark<.5)glare+=.065*(texture2D(air,coord+vec2(wide.x,0.)).rgb+texture2D(air,coord-vec2(wide.x,0.)).rgb+texture2D(air,coord+vec2(0.,wide.y)).rgb+texture2D(air,coord-vec2(0.,wide.y)).rgb);
 float fog52=small.a*.59+spread.a*.1025;
 #endif
 float phase=pow(max(dot(ray,solar),0.),12.);
 float fog=clamp(fog52,0.,1.)*smoothstep(32.,420.,range);
 fog*=1.-.61*smoothstep(128.,790.,world.y);
 // Protect the visible sky and close geometry at depth discontinuities.
 fog*=mix(1.,.38,step(.999995,z));
 vec3 scattering=horizon*(.90+.31*phase)+vec3(1.,.495,.155)*phase*dusk*.28;
 // Fog should veil distant detail without flattening the visible
 // runway into the same grey value as the distant horizon.
 vec3 haze=mix(scattering,scattering*vec3(.66,.77,.90),dark);
 col=mix(col,haze,fog)+glare*bloom*(.4+.6*(1.-smoothstep(.58,1.,arcLuma(col))));
 // Gentle film shoulder, lifted blue shadows and warm highlights.
 float y=max(.0001,arcLuma(col));
 vec3 graded=mix(vec3(y),col,1.036-.05*storm);
 graded*=mix(vec3(.968,1.01,1.064),vec3(1.065,1.024,.975),smoothstep(.018,.68,y));
 graded*=1.+.09*dusk+.075*dark;
 graded=pow(max(graded,vec3(0.)),vec3(1.081-.066*dark))*1.065;
 vec3 excess=max(graded-.78,0.);
 graded=min(graded,vec3(.78))+.22*(1.-exp(-excess/.22));
 vec2 p=coord*2.-1.;
 graded*=1.-.096*pow(dot(p,p)*.5,1.65);
 gl_FragColor=vec4(max(graded,vec3(0.)),1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=(noise(gl_FragCoord.xy)-.5)/255.;
}
`
function cloudField() {
  const n = 128,
    data = new Uint8Array(n * n * 4)
  let seed = 91731
  for (let i = 0; i < n * n; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[4 * i] = seed >>> 24
    data[4 * i + 1] = (seed >> 12) & 255
    data[4 * i + 3] = 255
  }
  const map = new T.DataTexture(data, n, n)
  map.minFilter = map.magFilter = T.LinearFilter
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.needsUpdate = true
  return map
}
export function atmosphereDensity(vis, time, sector) {
  const scale =
    vis === 'Fog'
      ? 0.00029
      : vis === 'Storm'
        ? 0.000161
        : vis === 'Rain'
          ? 0.000106
          : vis === 'Haze'
            ? 0.000128
            : 0.000057
  return scale * (time === 'Night' ? 0.72 : 1) * (sector === 1 ? 0.58 : 1)
}

// Conservative projected plume envelope. Reuse the maximum physical
// radius at the shallowest depth to include the entire swept segment.
export function plumeBounds52(out,a,b,c,d,ratio){
  out.set(1,1,0,0)
  if(a.w>0) includePlume52(out,a,b,ratio)
  if(c.w>0) includePlume52(out,c,d,ratio)
  return out
}
function includePlume52(out,a,b,ratio){
  const r=b.w*2.30/Math.max(1,Math.min(a.z,b.z))
  out.x=Math.min(out.x,Math.min(a.x,b.x)-r*ratio)
  out.y=Math.min(out.y,Math.min(a.y,b.y)-r)
  out.z=Math.max(out.z,Math.max(a.x,b.x)+r*ratio)
  out.w=Math.max(out.w,Math.max(a.y,b.y)+r)
}

export function makeLens(renderer) {
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const scene = new T.Scene()
  const media =
    typeof matchMedia === 'function'
      ? matchMedia('(prefers-reduced-motion: reduce)')
      : null
  const touch = typeof matchMedia === 'function' ?
    matchMedia('(pointer: coarse), (max-width: 760px)') : null
  const v = (value) => ({ value })
  const uniforms = {
    beauty: v(null),
    air: v(null),
    zbuffer: v(null),
    detail: v(1),
    aperture: v(1),
    jetBounds52:v(new T.Vector4()),
    coreL42:v(new T.Vector4()),tipsL42:v(new T.Vector4()),
    coreR42:v(new T.Vector4()),tipsR42:v(new T.Vector4()),
    eye: v(new T.Vector3()),
    aircraft: v(new T.Vector3()),
    solar: v(new T.Vector3()),
    horizon: v(new T.Color()),
    dusk: v(0),
    dark: v(0),
    storm: v(0),
    density: v(0.0001),
    seconds: v(0),
    bloom: v(0.13),
    blanket: v(cloudField()),
    breeze: v(new T.Vector2()),
    oldClip: v(new T.Matrix4()),
    unproject: v(new T.Matrix4()),
    pixel: v(new T.Vector2()),
    hazePixel: v(new T.Vector2()),
    shutter: v(0),
    groundDetail47: v(0),
    focus: v(100),
    lens: v(1),
  }
  const stage = (fragmentShader) =>
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      blending: T.NoBlending,
      toneMapped: false,
    })
  const haze = stage(scatter),
    cameraFX = stage(finish),
    convolution = stage(convolution52),
    nativeFX = stage('#define FA_CONVOLVED52 1\n'+finish),
    surveyFX = stage('#define FA_CONVOLVED52 1\n#define FA_SURVEY53 1\n'+finish)
  convolution.uniforms={air52:v(null),hazePixel:uniforms.hazePixel,
    detail:uniforms.detail,dark:uniforms.dark}
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), haze)
  quad.frustumCulled = false
  scene.add(quad)
  const clip = new T.Matrix4()
  const project42=plumeProjector42()
  // The colour and depth filters run at the world's sampling rate.
  // One bilinear sample with a softened cubic footprint then presents to
  // the display. No previous frame to ghost, no blur applied to instruments.
  const display = stage(`
    uniform sampler2D frame51;
    uniform vec2 texel51;
    varying vec2 coord;
    void main(){
      vec2 at = coord / texel51 - .5;
      vec2 s = fract(at);
      vec2 edge = s * (1. - s) * (2. * s - 1.);
      gl_FragColor = texture2D(frame51, coord + .57 * edge * texel51);
      #include <colorspace_fragment>
    }`)
  display.uniforms = {frame51:v(null),texel51:v(new T.Vector2())}
  // Every pass on this quad overwrites the target with no blending,
  // discard or depth test. The world and cockpit own their depth clears.
  function cover52(){
    const previous=renderer.autoClear
    renderer.autoClear=false
    try { renderer.render(scene,camera) }
    finally { renderer.autoClear=previous }
  }
  const screen = {
    target:null,
    present(){
      quad.material = display
      cover52()
    },
  }
  function presentation(w,h,depthBuffer=false){
    const prev=screen.target
    if(prev && prev.width===w && prev.height===h && prev.depthBuffer===depthBuffer) return screen
    prev?.dispose()
    screen.target=new T.WebGLRenderTarget(w,h,{depthBuffer,colorSpace:T.SRGBColorSpace})
    display.uniforms.frame51.value=screen.target.texture
    display.uniforms.texel51.value.set(1/w,1/h)
    return screen
  }
  let beauty,
    air,
    halo,
    lastT,
    lastView,
    lastCamera,
    failed = false,
    lastMode = ''
  function release() {
    screen.target?.dispose()
    screen.target=display.uniforms.frame51.value=null
    beauty?.dispose()
    air?.dispose()
    halo?.dispose()
    beauty = air = halo = null
    lastCamera = null
  }
  const float = renderer.extensions.has('EXT_color_buffer_float')
  const canFilter = renderer.extensions.has('OES_texture_float_linear')
  function targets(w, h, cinema, native=false) {
    const hdr = cinema && float && canFilter
    const samples = cinema && w * h <= 2600000
      ? Math.min(!touch?.matches && w * h <= 1200000 ? 4 : 2, renderer.capabilities.maxSamples)
      : 0
    const key = [w, h, cinema, samples, native].join('/')
    if (lastMode === key && beauty) return
    release()
    const res = cinema ? 3 : 4
    beauty = new T.WebGLRenderTarget(w, h, {
      type: hdr ? T.HalfFloatType : T.UnsignedByteType,
      colorSpace: hdr ? T.LinearSRGBColorSpace : T.SRGBColorSpace,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType),
      samples,
    })
    air = new T.WebGLRenderTarget(Math.ceil(w / res), Math.ceil(h / res), {
      depthBuffer: false,
    })
    uniforms.pixel.value.set(1 / w, 1 / h)
    uniforms.hazePixel.value.set(1 / air.width, 1 / air.height)
    uniforms.aperture.value = res * 0.3
    uniforms.beauty.value = beauty.texture
    uniforms.zbuffer.value = beauty.depthTexture
    if (hdr && native) halo = new T.WebGLRenderTarget(air.width,air.height,{
      type:T.HalfFloatType,depthBuffer:false,
    })
    convolution.uniforms.air52.value=air.texture
    uniforms.air.value = halo?.texture || air.texture
    lastMode = key
  }
  function precompile(level, preset) {
    const pending = []
    try {
      if (preset !== 'eco') {
        targets(4, 4, preset === 'cinema' || preset === 'high' || preset === 'uhd',preset==='uhd')
        if (preset === 'balanced') {
          quad.material = display
          pending.push(renderer.compileAsync(scene,camera))
          renderer.setRenderTarget(presentation(4,4).target)
        }
        quad.material = halo?(level.survey53?surveyFX:nativeFX):cameraFX
        pending.push(renderer.compileAsync(scene, camera))
        if(halo){
          quad.material=convolution
          renderer.setRenderTarget(halo)
          pending.push(renderer.compileAsync(scene,camera))
        }
        quad.material = haze
        renderer.setRenderTarget(air)
        pending.push(renderer.compileAsync(scene, camera))
        renderer.setRenderTarget(beauty)
      }
      pending.push(renderer.compileAsync(level.scene, level.camera))
      return pending
    } finally {
      renderer.setRenderTarget(null)
    }
  }
  function render(level, c, f, view, hero, quality, preset, w, h) {
    const cam = level.camera
    if (failed || preset === 'eco') {
      if (beauty) release()
      renderer.render(level.scene, cam)
      return 'direct'
    }
    try {
      const cinema =
        preset === 'cinema' || preset === 'high' || preset === 'uhd' || (hero && view === 0)
      targets(w, h, cinema, preset==='uhd')
      const u = uniforms
      u.dark.value = +(c.time === 'Night')
      u.dusk.value = +/Dawn|Dusk/.test(c.time)
      u.storm.value = +/Storm|Rain/.test(c.vis)
      // The handheld Auto pass uses three scattering steps, one glare
      // radius, and applies contour smoothing only on visible edges.
      const handheld = !cinema && touch?.matches
      u.detail.value = cinema ? 1 : quality < 0.7 ? 0.32 : handheld ? 0.45 : 0.65
      u.density.value = atmosphereDensity(c.vis, c.time, c.sector)*(c.geo?.range50 && c.vis==='Clear' ? .68 : 1)
      u.seconds.value = f.t || 0
      u.breeze.value.set((c.cross || 0) * 0.51444, (c.head || 0) * 0.51444)
      u.horizon.value.copy(level.scene.fog?.color || level.scene.background)
      u.eye.value.copy(cam.position)
      u.aircraft.value.copy(level.jet.position)
      u.solar.value.fromArray(solarVector(c))
      u.bloom.value =
        (u.dark.value ? 0.245 : u.dusk.value ? 0.29 : 0.145) * (cinema ? 1.1 : 1)
      clip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      u.unproject.value.copy(clip).invert()
      u.focus.value = Math.max(cam.position.distanceTo(level.jet.position), 8)
      const dt = f.t - lastT
      const smooth =
        cam === lastCamera && view === lastView && dt > 0 && dt < 0.13
      // Avoid the 12 extra reprojection taps during fast banks on a phone.
      const stable = view === 1 || media?.matches || handheld || preset === 'balanced'
      u.groundDetail47.value=!hero&&c.geo?.twin44&&c.sector!==1&&quality>=.86?(handheld?.93:1):0
      const survey47=c.city45&&preset!=='cinema'
      u.shutter.value =
        !stable && !survey47 && smooth && !hero && !f.impact && quality > 0.7
          ? Math.min(0.75, 0.00833 / dt)
          : 0
      u.lens.value =
        stable || survey47 || quality < 0.7 || c.sector === 1
          ? 0
          : (view === 2
              ? 1.48
              : hero
                ? 0.77
                : preset === 'cinema'
                  ? 1.05
                  : cinema
                    ? 0.67
                    : 0.34) *
            Math.min(1.25, h / 770) *
            (c.time === 'Day' && view !== 2 ? 0.54 : 1)
      renderer.setRenderTarget(beauty)
      // Leave visibility headroom for integrated low cloud. Three mixes
      // the legacy exponential fog in linear light in our scene buffer.
      const fog = level.scene.fog,
        previous = fog?.density
      if (fog && c.sector !== 1)
        fog.density *= c.vis === 'Fog' ? 0.89 : u.storm.value ? 0.71 : 0.83
      // An opaque, camera-centred dome covers every sky pixel. Keep
      // the world depth clear but don't write the background twice.
      const clear53=renderer.autoClearColor
      const dome53=level.terrain?.sky
      if(dome53?.visible && dome53.parent===level.scene &&
         !dome53.material.transparent && dome53.position.equals(cam.position) &&
         cam.far>dome53.geometry.parameters.radius)
        renderer.autoClearColor=false
      try {
        renderer.render(level.scene, cam)
      } finally {
        renderer.autoClearColor=clear53
        if (fog) fog.density = previous
      }
      u.coreL42.value.w=u.coreR42.value.w=0
      if(view!==1 && !media?.matches && c.erosion42!==false && quality>.6 &&
         !c.carrier && !hero && level.jet.visible && level.jet.matrixWorld){
        project42(level.jet,cam,clip,c,f,-1,u.coreL42.value,u.tipsL42.value)
        project42(level.jet,cam,clip,c,f, 1,u.coreR42.value,u.tipsR42.value)
      }
      plumeBounds52(u.jetBounds52.value,u.coreL42.value,u.tipsL42.value,u.coreR42.value,u.tipsR42.value,h/w)
      quad.material = haze
      renderer.setRenderTarget(air)
      cover52()
      if (halo) {
        quad.material = convolution
        renderer.setRenderTarget(halo)
        cover52()
      }
      quad.material = halo?(level.survey53?surveyFX:nativeFX):cameraFX
      const screen51 = preset === 'balanced' ? presentation(w,h) : null
      renderer.setRenderTarget(screen51?.target??null)
      cover52()
      if(screen51){
        renderer.setRenderTarget(null)
        screen51.present()
      }
      u.oldClip.value.copy(clip)
      lastT = f.t
      lastView = view
      lastCamera = cam
      return 'lens'
    } catch (err) {
      failed = true
      console.warn('Using direct render path', err)
      renderer.setRenderTarget(null)
      release()
      renderer.render(level.scene, cam)
      return 'direct'
    }
  }
  return { render, release, precompile, presentation }
}
