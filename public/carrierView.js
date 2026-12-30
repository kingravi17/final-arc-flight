// Deck coordinates are metres relative to the stern. Positive Z in the
// flight model is bow-wards (negative WebGL Z); Y=0 is the mean deck.
import * as T from './three.js'
import {coat51} from './aircraft51.js'
import {bindPlates52,bakedPlates52,plates45} from './facades41.js'
import {bind50} from './finish50.js'
import {finish49} from './surface49.js'
import {advanceTide49,tide49,flow49,glint49} from './currents49.js'
import {fighterMap42,fighterPower42,turbine42,navalPBR42,fighterPBR42,shipPBR42} from './fighterFinish42.js'
import {materialMap42} from './material42.js'
import { trackTower } from './diversion34.js'
import {
  deckRoll,
  deckHeight,
  deckOutline,
  wires,
  shipKnots,
} from './carrier.js'
import { hasSky, skyFor, skyPainter, solarVector } from './sky14.js'
import {cloudField42} from './clouds42.js'
import {cloudCover37,drift37} from './daylight37.js'
import { stormFlash } from './jetAudio24.js'
import { impactFX } from './impact.js'

const PI = Math.PI,
  rad = PI / 180,
  rate = shipKnots * 0.514444
function rng() {
  let s = 948273
  return () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296
}
function canvas(w, h, paint) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  if (paint) paint(cv.getContext('2d'), w, h)
  const tex = new T.CanvasTexture(cv)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}
function mesh(group, geometry, material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geometry, material)
  m.position.set(x, y, z)
  group.add(m)
  return m
}
function batch(group, unlit = false, airframe = false) {
  // Pack the small solid parts into one vertex-colour draw. Analytic smooth
  // normals survive on cylinders and ellipsoids, with flat normals on plates.
  const p = [],
    n = [],
    c = [],
    idx = [],
    color = new T.Color(),
    unit = new T.Vector3(0, 1, 0)
  function push(g, hex) {
    color.setHex(hex)
    const a = g.attributes,
      base = p.length / 3
    for (let i = 0; i < a.position.count; i++) {
      p.push(a.position.getX(i), a.position.getY(i), a.position.getZ(i))
      n.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i))
      c.push(color.r, color.g, color.b)
    }
    if (g.index)
      for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base)
    else for (let i = 0; i < a.position.count; i++) idx.push(base + i)
    g.dispose()
  }
  function quad(a, b, d, e, hex) {
    const geo = new T.BufferGeometry()
    geo.setAttribute(
      'position',
      new T.Float32BufferAttribute([...a, ...b, ...d, ...e], 3),
    )
    geo.setIndex([0, 1, 2, 0, 2, 3])
    geo.computeVertexNormals()
    push(geo, hex)
  }
  function box(x, y, z, w, h, l, col, rot = 0) {
    push(new T.BoxGeometry(w, h, l).rotateY(rot).translate(x, y, z), col)
  }
  function oval(x, y, z, w, h, l, col) {
    const low=airframe&&Math.max(w,h,l)<.6
    push(new T.SphereGeometry(1, low?10:16, low?6:9).scale(w, h, l).translate(x, y, z), col)
  }
  function rod(a, b, r, col, r2 = r, k = 8) {
    const vec = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const g = new T.CylinderGeometry(r2, r, vec.length(), k, 1, airframe&&r<.044)
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(unit, vec.normalize()),
    )
    push(
      g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2),
      col,
    )
  }
  function finish() {
    const g = new T.BufferGeometry()
    for (const [name, values] of [
      ['position', p],
      ['normal', n],
      ['color', c],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(values, 3))
    g.setIndex(idx)
    return mesh(
      group,
      g,
      unlit
        ? new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
        : new T.MeshPhongMaterial({
            vertexColors: true,
            side: T.DoubleSide,
            specular: 0x181f25,
            shininess: 26,
          }),
    )
  }
  return { quad, box, oval, rod, push, finish, count: () => p.length / 3 }
}
// All texture UVs are in airframe space. The small tiled grayscale map is
// generated on mission entry, with millimetre-scale joints and wider access
// panels. Mips integrate the fasteners into the finish on distant airframes.
function maintenanceSkin() {
  const roll = rng()
  const plate = canvas(640, 640, (g, w, h) => {
    g.fillStyle = '#9a9a9a'
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 160) {
      let x = 0
      while (x < w) {
        const width = Math.min(w - x, 80 * (1 + Math.floor(roll() * 3)))
        const v = 134 + Math.round(32 * roll())
        g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
        g.fillRect(x, y, width, 160)
        g.strokeStyle = '#444'
        g.lineWidth = 2
        g.strokeRect(x + 0.5, y + 0.5, width, 160)
        g.strokeStyle = '#b8b8b8'
        g.lineWidth = 1
        g.strokeRect(x + 2.5, y + 2.5, width - 5, 155)
        g.fillStyle = '#626262'
        for (let i = 8; i < width; i += 10) g.fillRect(x + i, y + 5, 2, 2)
        for (let i = 8; i < 160; i += 10) g.fillRect(x + 5, y + i, 2, 2)
        if (roll() < 0.42 && width >= 160) {
          g.strokeStyle = '#636363'
          g.lineWidth = 1.7
          g.strokeRect(x + 29, y + 41, 61, 42)
          for (let j = 0; j < 6; j++) g.fillRect(x + 34, y + 47 + j * 5, 34, 2)
          g.fillRect(x + 102, y + 108, 16, 4)
        }
        x += width
      }
    }
    for (let i = 0; i < 1230; i++) {
      g.fillStyle = roll() > 0.5 ? '#00000010' : '#ffffff12'
      g.fillRect(w * roll(), h * roll(), 0.5 + roll() * 2, 2 + roll() * 30)
    }
    const pixels = g.getImageData(0, 0, w, h),
      d = pixels.data
    for (let i = 0; i < d.length; i += 4)
      d[i] = d[i + 1] = d[i + 2] = d[i] + (roll() - 0.5) * 25
    g.putImageData(pixels, 0, 0)
  })
  plate.wrapS = plate.wrapT = T.RepeatWrapping
  plate.colorSpace = T.NoColorSpace
  plate.anisotropy = 2
  return plate
}

// A small light-space depth image of the actual moving fighter. Cache it
// relative to the jet so translating at 145 knots doesn't invalidate it.
// The sun view is also used on the aircraft itself, e.g. the fins shade the
// engines and cast shadows on the deck or waves at the correct pitch.
function fighterOcclusion(engine, jet, body, canopy, light) {
  const shadow = new T.WebGLRenderTarget(512, 512, {
    depthBuffer: true,
    stencilBuffer: false,
  })
  shadow.depthTexture = new T.DepthTexture(512, 512, T.UnsignedIntType)
  shadow.depthTexture.minFilter = shadow.depthTexture.magFilter =
    T.NearestFilter
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-11, 11, 11, -11, 0.1, 48)
  const matte = new T.MeshBasicMaterial({
    side: T.DoubleSide,
    colorWrite: false,
  })
  mesh(scene, body.geometry, matte)
  const glass = mesh(scene, canopy.geometry, matte)
  glass.position.copy(canopy.position)
  glass.scale.copy(canopy.scale)
  const inverse = new T.Matrix4(),
    toLight = new T.Matrix4(),
    worldToLight = new T.Matrix4()
  const local = new T.Vector3(),
    last = new T.Vector3(),
    centre = new T.Vector3(0, 2, -2.35)
  let geometryVersion = -1,
    clock = -1,
    ready = false
  const uniforms = {
    depthPass: { value: shadow.depthTexture },
    lightMatrix: { value: worldToLight },
  }
  function refresh(t, seat) {
    jet.updateMatrixWorld(true)
    inverse.copy(jet.matrixWorld).invert()
    local.copy(light).transformDirection(inverse)
    if (
      !ready ||
      (Math.abs(t - clock) > 0.045 &&
        (geometryVersion !== body.geometry.attributes.position.version ||
          last.dot(local) < 0.99996 ||
          (Math.abs(t - clock) > 1 && last.dot(local) < 0.999999)))
    ) {
      cam.position.copy(centre).addScaledVector(local, 22)
      cam.lookAt(centre)
      cam.updateMatrixWorld()
      toLight.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      const target = engine.getRenderTarget(),
        clear = engine.autoClear
      try {
        engine.autoClear = true
        engine.setRenderTarget(shadow)
        engine.render(scene, cam)
      } finally {
        engine.setRenderTarget(target)
        engine.autoClear = clear
      }
      clock = t
      geometryVersion = body.geometry.attributes.position.version
      ready = true
      last.copy(local)
    }
    worldToLight.multiplyMatrices(toLight, inverse)
  }
  return {
    uniforms,
    refresh,
    dispose() {
      matte.dispose()
      shadow.dispose()
    },
  }
}
const shadowCode = `
 uniform sampler2D depthPass;
 uniform mat4 lightMatrix;
 float fighterShade(vec3 world,float bias,float radius){
   vec3 samplePos=(lightMatrix*vec4(world,1.)).xyz*.5+.5;
   if(any(greaterThan(abs(samplePos.xy-.5),vec2(.496))) || samplePos.z<.15)return 0.;
   vec2 r=vec2(radius/512.);
   float h=samplePos.z-bias;
   return .25*(
      step(texture2D(depthPass,samplePos.xy+r).r,h)+step(texture2D(depthPass,samplePos.xy-r).r,h)
      +step(texture2D(depthPass,samplePos.xy+vec2(r.x,-r.y)).r,h)
      +step(texture2D(depthPass,samplePos.xy+vec2(-r.x,r.y)).r,h));
 }
`
const commonMetal = `
 uniform float dark,amber,wet,flash,clock,thrust,mist,coat49;
 uniform sampler2D environment,finish,deckMap,weather; uniform vec3 recovery;
 uniform vec3 sunDir,horizon,sunlit42; uniform vec2 axis42;
 varying vec3 P,N,A;
 vec3 skyLookup(vec3 r,float blur){
  float angle=atan(r.z,-r.x)/6.2831853;
  vec2 uv=vec2(fract(angle),.5+asin(clamp(abs(r.y),0.,.999))*.31831);
  vec3 env=texture2D(environment,uv,blur).rgb;
  return mix(env*vec3(.12,.22,.28),env,smoothstep(-.17,.07,r.y));
 }
 vec3 keyTint(){
   return mix(mix(vec3(1.16,1.06,.91),vec3(1.53,.76,.36),amber),vec3(.24,.36,.56)+flash*.9,dark);
 }
 float litGGX(vec3 n,vec3 l,vec3 v,float rough){
   float a=rough*rough;
   float nh=clamp(dot(n,normalize(v+l)),0.,1.);
   float d=nh*nh*(a*a-1.)+1.;
   return min(.86,a*a*.012/max(.00001,d*d));
 }
 vec3 air(vec3 col){
   float h=length(P-cameraPosition)*mist;
   return mix(col,horizon,1.-exp(-h*h));
 }
`
function navalFinish(body, canopy, deck, ocean, occlusion, c, structure, cap, preset) {
  const advanced=c.erosion42!==false
  const paint=advanced?fighterMap42(cap,preset):null
  const plate = maintenanceSkin()
  const uniforms = {
    ...occlusion.uniforms,
    engines42:{value:new T.Vector2()},
    axis42:{value:new T.Vector2()},
    jetPaint42:{value:paint},
    coat49:{value:finish49(c)},
    salt42:{value:advanced?materialMap42('erosion'):null},
    dark: { value: c.time === 'Night' ? 1 : 0 },
    amber: { value: /Dusk|Dawn/.test(c.time) ? 1 : 0 },
    wet: { value: c.wet || c.vis === 'Storm' ? 1 : 0 },
    clock: { value: 0 },
    flash: ocean.flash,
    sunlit42: ocean.sunlit42,
    thrust: { value: 0 },
    sunDir: { value: ocean.light },
    environment: { value: ocean.dome },
    finish: { value: plate },
    horizon: { value: ocean.fog.color },
    mist: { value: ocean.fog.density },
    deckMap: { value: deck.material.map },
    recovery: { value: new T.Vector3() },
    weather: { value: ocean.wave },
  }
  const meshVS = `
   varying vec3 A,P,N,C;
   varying vec2 panel;
   uniform vec2 engines42;
   void main(){
     A=position;
     vec3 q=position;
     #ifdef MOVING
       C=color;
       // Exhaust petals open at idle and under reheat. Keep parked jets static.
       if(length(modelMatrix[0].xyz)>.97&&q.z>4.64&&q.y<2.51){
         vec2 centre42=vec2(sign(q.x)*.904,1.83);
         vec2 rim42=q.xy-centre42;
         if(dot(rim42,rim42)<.46){
           float p42=max(0.,q.x<0.?engines42.x:engines42.y);
           float aperture42=.051*(1.-smoothstep(.04,.64,p42))-.058+.102*smoothstep(.88,1.,p42);
           q.xy+=rim42*aperture42*smoothstep(4.69,5.19,q.z);
         }
       }
       // Stabilators, rudders and wing panels use rigid hinges in
       // fighterRig. The same deformed mesh now casts their shadows.
       panel=mix(position.xz,vec2(position.y*1.11,position.z),step(.69,abs(normal.x)))*.197;
     #else
       panel=uv;
       C=vec3(1.);
     #endif
     P=(modelMatrix*vec4(q,1.)).xyz;
     N=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
     gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
   }`
  const material = (name, frag, moving = false) =>
    new T.ShaderMaterial({
      name,
      uniforms,
      side: T.DoubleSide,
      vertexColors: moving,
      defines: {...(moving?{MOVING:1}:{}),...(advanced?{SURFACE42:1}:{})},
      vertexShader: meshVS,
      fragmentShader:
        commonMetal +
        navalPBR42 +
        shadowCode +
        `
     varying vec3 C;
     varying vec2 panel;
     void main(){
       vec3 V=normalize(cameraPosition-P);
       vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
       vec3 R=reflect(-V,n);
       float facing=max(0.,dot(n,V));
       float fresnel=pow(1.-facing,5.);
       float nl=max(0.,dot(n,sunDir));
       // Direct light falls away under a moving bank. Keep the ambient
       // sky, deck lights and navigation lights independent of it.
       vec3 key=keyTint()*mix(sunlit42.x,sunlit42.y,smoothstep(4.,70.,P.y));
       vec3 rgb=vec3(0.);
       float opacity=1.;
    ` +
        frag +
        `
       gl_FragColor=vec4(air(rgb),opacity);
       #include <colorspace_fragment>
     }
    `,
    })
  body.material = material(
    'Naval composite and alloy',
    `
   ${fighterPBR42}
   rgb+=key*litGGX(n,sunDir,V,.216)*nl*.097*coat49;
   // A muted, sealed finish remains diffuse at normal incidence.
   float panel50=clamp((A.y+.39)*1.8,0.,1.);
   vec3 horizon50=skyLookup(R,3.52);
   rgb=mix(rgb,horizon50,coat49*(.017+.094*fresnel)*(.38+.62*panel50));
   rgb+=key*pow(max(0.,dot(R,sunDir)),93.)*nl*coat49*.18;
  `,
    true,
  )
  coat51(c,preset,[[body.material,'fighter']],cap)
  // Parked models keep the original low-cost materials.
  canopy.material = material(
    'Reflective visor',
    `
   opacity=min(.95,.54+fresnel*.62);
   vec3 glass=mix(vec3(.017,.031,.044),vec3(.011,.019,.031),dark);
   vec3 coating=mix(vec3(.69,.92,.99),vec3(.99,.71,.51),smoothstep(.38,.81,facing));
   rgb=glass+coating*skyLookup(R,1.2)*(.28+.56*fresnel)
      +key*litGGX(n,sunDir,V,.19)*nl;
  `,
  )
  canopy.material.transparent = true
  canopy.material.side = 0 // FrontSide is absent from the compact Three.js build.
  // The bridge and hull share the deck lighting. Salt streaks on the
  // paint become visible up close and glass reflects the actual sky.
  structure.material.dispose()
  structure.material = material(
    'Island and hull',
    `
   vec2 joint=vec2(A.x+A.z,A.y);
   vec2 uv=joint*vec2(.093,.056);
   float wear=texture2D(finish,uv).r-.57;
   float salt=texture2D(weather,uv*vec2(.92,.12)).b-.5;
   float shade=.68+.32*smoothstep(.0,4.,abs(A.y));
   vec3 fill=mix(vec3(.46,.56,.67),vec3(.112,.161,.231)+.55*flash,dark);
   fill*=mix(vec3(1.),vec3(1.04,.78,.68),amber);
   float rim=pow(1.-facing,3.);
   rgb=C*(fill+key*nl*.87)*shade*(1.+wear*.60+salt*.27);
   rgb+=.014*rim*(1.-dark*.71);
   ${shipPBR42}
   // Bridge glass faces aft or athwartship. Project the recessed
   // panes against the physical mullions on each navigation platform.
   #ifdef FA_PLATES45
   float side52=step(abs(n.z),abs(n.x));
   float level52=A.y<11.?8.61:A.y<17.?13.81:A.y<22.?19.81:25.81;
   vec2 first52=A.y<11.?vec2(22.,-163.5):A.y<17.?vec2(22.,-157.5):
       A.y<22.?vec2(24.,-153.):vec2(26.,-152.5);
   vec2 plane52=(A.xz-first52)/vec2(2.1,2.13);
   vec2 panes52=vec2(mix(plane52.x,plane52.y,side52),.49+(A.y-level52)*.39);
   vec2 delta52=fwidth(panes52);
   #endif
   if(distance(C,vec3(.01521,.04092,.06480))<.008){
     vec3 pane=skyLookup(R,1.78);
     rgb+=pane*(.15+.33*rim)*(.77+.23*cos(floor(A.z*.49)));
     #ifdef FA_PLATES45
     rgb=imprint52(rgb,panes52,delta52,1.,.772,dark,.74);
     float glint52=pow(max(0.,dot(R,sunDir)),146.);
     rgb+=key*glint52*nl*(.22+.26*rim);
     #endif
   }
  `,
    true,
  )
  const bridge52=advanced?plates45(c):null
  if(bridge52){
    const island=structure.material
    island.defines.FA_PLATES45=1
    island.fragmentShader=bakedPlates52+island.fragmentShader
    bindPlates52(island,bridge52)
  }
  deck.material.dispose()
  deck.material = material(
    'Flight deck',
    `
    vec3 surface=texture2D(deckMap,panel).rgb;
    vec2 metres=vec2(A.x,-A.z);
    // A worn, non-slip coating and wind-aligned rain streaks. The specular
    // lobe is broken by patches of grit between the wet tie-down plates.
    float stripe=texture2D(finish,metres*.125).r;
    float grit=texture2D(weather,metres*vec2(.012,.004)).b;
    float slick=wet*smoothstep(.03,.94,grit);
    vec3 base=surface*(.75+grit*.53+(stripe-.55)*.31);
    float shadow=fighterShade(P,.0007,1.);
    vec2 delta=P.xz-recovery.xz;
    float height=max(0.,recovery.y-P.y);
    float ao=exp(-.15*dot(delta,delta)-height*.35);
    float keySun=nl*(1.-.88*shadow);
    vec3 fill=mix(vec3(.54,.64,.78),vec3(.14,.24,.36)+.62*flash,dark);
    rgb=base*(fill+key*keySun)*(1.-.38*ao);
    float lacquer49=smoothstep(.24,.58,max(surface.r,surface.g));
    float tread49=1.-smoothstep(.01,.136,length(fwidth(metres)));
    float grooves49=sin(metres.x*47.+.38*stripe+sin(metres.y*.097));
    rgb*=1.+coat49*tread49*(.067*grooves49+.19*(stripe-.5))*(1.-.74*lacquer49);
    rgb+=litGGX(n,sunDir,V,.51-.21*slick-.093*lacquer49*coat49)*(.14+.09*coat49*lacquer49)*keySun*key;
    rgb+=skyLookup(R,2.6)*(.026+.15*fresnel)*coat49*lacquer49*(1.-.8*shadow);
    if(wet>.0){
     vec2 ripple=texture2D(weather,metres*.12+.01*clock).rg-.5;
     vec3 reflection=reflect(-V,normalize(n+vec3(ripple.x,.0,ripple.y)*.22));
     rgb=mix(rgb,skyLookup(reflection,1.2),(.08+fresnel*.54)*slick);
    }
    if(height<9.&&thrust>.62&&dot(delta,delta)<360.){
     float station42=dot(delta,axis42);
     float lane42=dot(delta,vec2(axis42.y,-axis42.x));
     float heat42=smoothstep(.62,1.,lane42<0.?engines42.x:engines42.y);
     float core42=abs(abs(lane42)-.904);
     float spread42=exp(-core42*core42*.54-.081*(station42-7.)*(station42-7.)-.41*height);
     rgb+=vec3(.42,.137,.049)*spread42*heat42*(.26+.6*wet+.35*dark);
    }
    if(dark>.0||amber>.0){
     float light=dark+.35*amber;
     vec2 q=vec2(abs(metres.x)-12.94,mod(metres.y-1.,8.));
     float edge=1.-smoothstep(160.,172.,metres.y);
     float scatter=exp(-abs(q.x)*1.3-min(q.y,8.-q.y)*.54)*edge;
     float streak=exp(-abs(q.x+(.5-grit)*1.9)*1.85)*.37*slick*edge;
     rgb+=vec3(1.,.68,.31)*(scatter+streak)*light;
     float deckLight=exp(-abs(metres.x)*.12)*exp(-abs(delta.y+28.)*.027);
     rgb+=(base+.025)*deckLight*2.5*light;
     float island=exp(-abs(metres.x-21.)*.125)*smoothstep(87.,110.,metres.y)*(1.-smoothstep(162.,181.,metres.y));
     rgb+=(base+.02)*island*vec3(1.5,1.17,.9)*light;
     float flare=exp(-abs(metres.y-2.8)*.98)*(1.-smoothstep(8.,14.,abs(metres.x)));
     rgb+=light*vec3(.73,.041,.012)*flare*wet*(.15+grit*.42);
    }
  `,
  )
  return {
    update(f) {
      uniforms.clock.value = f.t
      const a=fighterPower42(f,c,-1),b=fighterPower42(f,c,1)
      uniforms.engines42.value.set(a,b)
      const yaw42=-(f.heading||0)*rad
      uniforms.axis42.value.set(Math.sin(yaw42),Math.cos(yaw42))
      uniforms.thrust.value=Math.max(0,a,b)
      uniforms.weather.value = ocean.wave
      uniforms.recovery.value.set(f.x, f.h, -f.z)
    },
    dispose() {
      paint?.dispose()
      plate.dispose()
      uniforms.deckMap.value.dispose()
    },
  }
}

// Two camera-facing axial fields in engine-local coordinates. The nozzle
// rings continue to read at idle. The plume follows spool speed, narrows
// under acceleration and grows a shock train when the reheat stage lights.
export function engineEnvelope(throttle, t = 0) {
  // Visual power follows the actual engine spool, including afterburner
  // onset above military power. Flight replay is independent of wall time.
  const power = T.MathUtils.clamp(throttle * 0.01, 0, 1)
  const reheat = T.MathUtils.smoothstep(power, 0.88, 1)
  const length =
    (0.47 + power * 1.67 + reheat * 4.48) * (1 + 0.019 * Math.sin(83 * t))
  return { power, reheat, length }
}
function enginePlumes(jet, night, c) {
  const uniforms = {
    t: { value: 0 },
    live42:{value:new T.Vector2()},
    reheat: { value: 0 },
    power: { value: 0 },
    night: { value: night ? 1 : 0 },
    scale: { value: 1 },
  }
  const p = [],
    uv = [],
    index = []
  for (const side of [-1, 1]) {
    const b = p.length / 3
    for (const z of [0, 1])
      for (const u of [-1, 1]) {
        uv.push(u, z)
        p.push(side * 0.904, 1.83, 5.25)
      }
    index.push(b, b + 1, b + 2, b + 2, b + 1, b + 3)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `
     varying vec2 q; varying float phase;
     uniform float scale; uniform vec2 live42;
     void main() {
       if((position.x<.0?live42.x:live42.y)<.0){
         gl_Position=vec4(2.,2.,2.,1.);
         q=vec2(.0);phase=.0;return;
       }
       vec4 origin=modelViewMatrix*vec4(position,1.);
       vec3 axis=normalize(modelViewMatrix[2].xyz);
       vec3 across=cross(normalize(origin.xyz),axis);
       across=normalize(across+vec3(.0001,.0,.0));
       q=uv;
       phase=position.x;
       origin.xyz+=axis*(uv.y*scale)+across*(uv.x*(.54+.44*uv.y));
       gl_Position=projectionMatrix*origin;
     }`,
    fragmentShader: `
     uniform float power,reheat,t,night;
     varying vec2 q; varying float phase;
     void main(){
       float h=q.y;
       float flow=sin(20.*h-67.*t+phase)+sin(47.*h-109.*t-2.*phase)*.38;
       float tail=(.86-.54*h+.043*flow);
       float r=abs(q.x+flow*.063*h)/max(.01,tail);
       float edge=exp(-3.6*r*r)*(1.-smoothstep(.0,1.,h));
       // Slightly widening shock cells with a broken blue shear layer.
       float pulse=cos(29.*h-6.*h*h+flow*.21);
       float rings=exp(-4.5*abs(abs(pulse)*.42-r))*smoothstep(.02,.21,h);
       float stripe=exp(-21.*abs(r-.52+.07*flow));
       float core=exp(-12.*r*r)*(1.-smoothstep(.01,.56,h));
       float heat=clamp(.65+.21*flow+.17*rings,.1,1.);
       vec3 flame=mix(vec3(.23,.31,.91),vec3(1.,.27,.046),exp(-3.*h));
       vec3 inner=mix(vec3(.39,.25,.11),flame,reheat)*heat;
       inner+=vec3(.49,.65,.93)*(rings*.88+core*.91+.29*stripe)*reheat;
       float opacity=edge*(.012+.11*power*power+reheat*.47)*(1.+night*.055);
       gl_FragColor=vec4(inner,opacity);
       #include <colorspace_fragment>
     }`,
  })
  const plumes = mesh(jet, geo, mat)
  plumes.frustumCulled = false
  plumes.renderOrder = 4
  mat.forceSinglePass = true
  return (f) => {
    const { power: p, reheat: heat, length } = engineEnvelope(f.power, f.t)
    uniforms.power.value = p
    uniforms.reheat.value = heat
    uniforms.t.value = f.t
    uniforms.scale.value = length
    const a=fighterPower42(f,c,-1),b=fighterPower42(f,c,1)
    uniforms.live42.value.set(a,b)
    plumes.visible = Math.max(a,b)>.01
  }
}

// One additive pass for all deck lamps with camera-distance limiting.
// Their angular cores remain legible from 3.5 km without scaling the deck.
function navLights(ship, c) {
  const night = c.time === 'Night',
    dim = c.time === 'Dusk'
  const pts = [],
    color = [],
    sizes = []
  const add = (x, y, z, hex, size) => {
    pts.push(x, y, -z)
    color.push(...new T.Color(hex).toArray())
    sizes.push(size)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 10; i++)
      add(12.94 * side, 0.26, 16 * i + 1, 0xffedb7, 1.55)
    for (let i = 1; i <= 4; i++)
      add(-18 + side * 0.8 * i, 2.76, 64.72, 0x56ff94, 1.76)
    for (let i = 0; i < 4; i++)
      add(side * (3.25 + 3.26 * i), 0.25, 0.45, 0xff4930, 2.55)
    for (let i = 0; i < 12; i++)
      add(side * (i < 7 ? 18 : 17), 0.12, 14 * i + 10, 0x679eff, 1.54)
  }
  for (let i = 0; i <= 18; i++) add(0, 0.15, 9 * i + 10, 0xffefc2, 1.04)
  for (const z of [119, 143, 153])
    add(28, z === 143 ? 45 : 35, z, 0xff422c, 3.9)
  for (const z of [107, 119, 151, 165]) add(20.96, 5.2, z, 0xffd89c, 2.25)
  for (const s of [-1, 1]) add(12.94 * s, 0.26, 168, 0x63ffad, 2.89)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  g.setAttribute('tint', new T.Float32BufferAttribute(color, 3))
  g.setAttribute('diameter', new T.Float32BufferAttribute(sizes, 1))
  const shader = new T.ShaderMaterial({
    uniforms: {
      screen: { value: 768 },
      luminance: { value: night ? 0.98 : dim ? 0.73 : 0.27 },
      pulse: { value: 1 },
    },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
    attribute vec3 tint;
    attribute float diameter;
    varying vec3 lamp;
    uniform float screen,luminance,pulse;
    void main(){
      vec4 v=modelViewMatrix*vec4(position,1.);
      float z=max(1.,-v.z);
      gl_Position=projectionMatrix*v;
      float radius=screen*diameter/z;
      gl_PointSize=clamp(radius,4.,63.);
      lamp=tint*luminance*mix(.34,1.,smoothstep(.5,9.,radius));
      if(position.y>20.)lamp*=pulse;
    }`,
    fragmentShader: `
    varying vec3 lamp;
    void main(){
     float d=length(gl_PointCoord-.5)*2.;
     float k=exp(-d*5.)*.79+exp(-d*d*41.)*.64;
     gl_FragColor=vec4(lamp,k);
     #include <colorspace_fragment>
    }`,
  })
  const lights = new T.Points(g, shader)
  ship.add(lights)
  return (t, h) => {
    shader.uniforms.screen.value = h
    shader.uniforms.pulse.value =
      0.26 + Math.pow(0.5 + 0.5 * Math.cos(t * 4), 6) * 0.74
  }
}

// The windscreen layer uses a stationary polar rain field. A thin wake
// crosses the canopy only in the cockpit. No camera-sized texture copies.
function squall(c) {
  const count = 590,
    random = rng(),
    geo = new T.BufferGeometry()
  const seeds = [],
    position = [],
    index = []
  for (let i = 0; i < count; i++) {
    const j = position.length / 3
    const x = random(),
      y = random(),
      r = random()
    for (let k = 0; k < 4; k++) {
      position.push(k % 2 ? 1 : -1, k < 2 ? 0 : 1, i > 367 ? 1 : 0)
      seeds.push(x, y, r)
    }
    index.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geo.setAttribute('seed', new T.Float32BufferAttribute(seeds, 3))
  geo.setIndex(index)
  const uniforms = {
    clock: { value: 0 },
    power: { value: 0 },
    side: { value: 0 },
    seat: { value: 0 },
    flash: { value: 0 },
    ratio: { value: 2 },
  }
  const rain = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
    attribute vec3 seed;
    varying vec3 q;
    varying float k;
    uniform float clock,power,side,seat,ratio;
    void main(){
      vec2 point=seed.xy*2.-1.;
      float rate=seed.z;
      q=position;
      if(position.z>.5){
        float cycle=fract(seed.x+clock*(.32+.27*rate));
        point*=1.+cycle*cycle*(.05+.35*rate)*power;
        point.x+=side*.14*cycle;
        point.y-=cycle*.07;
        point+=vec2(position.x/ratio,position.y*2.-1.)*(.003+.004*rate);
        k=sin(3.14159*cycle)*seat*smoothstep(-.53,-.32,point.y)*.39;
      } else {
        float cycle=fract(seed.y+clock*(1.36+2.75*rate));
        vec2 root=vec2(point.x+.21*sin(seed.y*83.),point.y);
        vec2 dir=vec2(root.x+.22*side,root.y-.36);
        point=root*.65+dir*(cycle+position.y*(.015+.124*rate*power));
        point.x+=position.x*(.00095+.00122*rate)/ratio;
        k=(.091+.39*rate)*sin(cycle*3.1415);
        k*=smoothstep(.04,.5,length(point));
      }
      gl_Position=vec4(point,.0,1.);
    }`,
    fragmentShader: `
      varying vec3 q; varying float k;
      uniform float flash;
      void main(){
        vec3 color=vec3(.52,.70,.87)+flash*.35;
        float alpha=k*(1.-q.y)*(1.-abs(q.x));
        if(q.z>.5) {
           vec2 r=vec2(q.x,q.y*2.-1.);
           float d=length(r);
           alpha=k*(1.-smoothstep(.62,.94,d))*(.37+abs(r.y));
           color=mix(vec3(.005,.02,.036),color,smoothstep(-.5,.35,r.y));
        }
        gl_FragColor=vec4(color,alpha);
      }`,
  })
  rain.forceSinglePass = true
  const layer = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 2)
  mesh(layer, geo, rain).frustumCulled = false
  return {
    layer,
    cam,
    draw(engine, f, aspect, seat, light) {
      uniforms.clock.value = f.t
      uniforms.power.value = Math.min(1.3, f.v / 145)
      uniforms.side.value = f.wind / 20
      uniforms.seat.value = seat ? 1 : 0
      uniforms.flash.value = light
      uniforms.ratio.value = aspect
      engine.autoClear = false
      engine.render(layer, cam)
    },
  }
}

// The deck carries five copies of the fully extended jet. Give only the
// player's jet a movable skin. Hinge poses are absolute, so a replay seek
// or cycling G/F repeatedly cannot accumulate drift. Reuse the same mesh
// for the deck shadow and upload only the vertices whose actuator moved.
function fighterRig(body, hinges) {
  const rest = body.geometry.attributes
  body.geometry = body.geometry.clone()
  const { position, normal } = body.geometry.attributes
  const v = new T.Vector3(), rotation = new T.Quaternion()
  return (f) => {
    let changed = false
    for (const hinge of hinges) {
      const { key, start, end, pivot, axis, angle } = hinge
      // Stick and pedal commands are signed. Gear and flap extension
      // remain in [0,1]. Ignore noise below a twentieth of a degree.
      const setting = typeof key==='function' ?
        1-Math.round(T.MathUtils.clamp(key(f),-1,1)*720)/720 :
        T.MathUtils.clamp(f[key] ?? 1, 0, 1)
      if (hinge.last === setting) continue
      hinge.last = setting
      changed = true
      if (setting === 1) {
        position.array.set(rest.position.array.subarray(start * 3, end * 3), start * 3)
        normal.array.set(rest.normal.array.subarray(start * 3, end * 3), start * 3)
      } else {
        rotation.setFromAxisAngle(axis, angle * (1 - setting))
        for (let i = start; i < end; i++) {
          v.fromBufferAttribute(rest.position, i).sub(pivot).applyQuaternion(rotation).add(pivot)
          position.setXYZ(i, v.x, v.y, v.z)
          v.fromBufferAttribute(rest.normal, i).applyQuaternion(rotation)
          normal.setXYZ(i, v.x, v.y, v.z)
        }
      }
      // The cockpit can hide the exterior for several cycles. Keep a
      // single pending upload per hinge until the next visible frame.
      const pending = range => range.start === start * 3
      if (!position.updateRanges.some(pending)) position.addUpdateRange(start * 3, (end - start) * 3)
      if (!normal.updateRanges.some(pending)) normal.addUpdateRange(start * 3, (end - start) * 3)
    }
    if (changed) position.needsUpdate = normal.needsUpdate = true
  }
}
function fighter(scene, halo, c) {
  const jet = new T.Group()
  scene.add(jet)
  const parts = batch(jet,false,true),
    { box, oval, quad, rod, push } = parts
  const hinges = []
  const roll51=f=>f.stickX??T.MathUtils.clamp((f.rollRate||0)/40,-1,1)
  const pitch51=f=>f.stickY??T.MathUtils.clamp((f.pitchRate||0)/14,-1,1)
  // Build a closed, tapered control surface in the existing body batch.
  function leaf51(points,offset,top,wall){
    const under=points.map((p,i)=>p.map((x,k)=>x+offset[k]*(i<2?1:.47)))
    quad(...points,top)
    quad(...under.slice().reverse(),wall)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      quad(points[i],points[j],under[j],under[i],i===2?top:wall)
    }
  }
  function hinge(key, start, pivot, axis, angle) {
    hinges.push({
      key, start, end: parts.count(), last: 1,
      pivot: new T.Vector3(...pivot), axis: new T.Vector3(...axis).normalize(),
      angle: angle * rad,
    })
  }
  const skin = 0x94a2a9,
    edge = 0x68757c,
    accent = 0xc48b4e,
    dark = 0x2f3944,
    metal = 0xaab8bb
  // Fuselage with a tapered radome, high shoulder and pinched tail boom.
  function loft(rings, col, x = 0) {
    const p = [],
      indices = [],
      count = 22
    for (let j = 0; j < rings.length; j++) {
      const [z, y, w, h] = rings[j]
      for (let i = 0; i < count; i++) {
        const a = (i * 2 * PI) / count,
          k = j * count + i,
          next = j * count + ((i + 1) % count)
        p.push(x + Math.cos(a) * w, y + Math.sin(a) * h, z)
        if (j) indices.push(k - count, next - count, k, next - count, next, k)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    push(g, col)
  }
  loft(
    [
      [-10.4, 1.94, 0.035, 0.035],
      [-9.9, 1.96, 0.25, 0.24],
      [-9, 2, 0.48, 0.45],
      [-8, 2.08, 0.66, 0.65],
    ],
    edge,
  )
  loft(
    [
      [-8, 2.08, 0.66, 0.65],
      [-6.1, 2.11, 0.74, 0.86],
      [-4, 2.08, 0.92, 0.94],
      [-2, 2.12, 1.29, 0.98],
      [1, 2.04, 1.48, 0.8],
      [3.3, 1.98, 1.18, 0.74],
      [5.1, 1.87, 0.17, 0.25],
      [5.3, 1.85, 0, 0],
    ],
    skin,
  )
  // Glass, dark sill, framing and ejection seat.
  oval(0, 2.73, -5.14, 0.63, 0.33, 2.23, dark)
  const canopy = mesh(
    jet,
    new T.SphereGeometry(1, 30, 16),
    new T.MeshPhongMaterial({
      color: 0x264760,
      specular: 0xfff3d3,
      shininess: 40,
    }),
    0,
    2.75,
    -5.22,
  )
  canopy.scale.set(0.6, 0.84, 2.07)
  // Ejection seat, pilot helmet, visor and oxygen mask inside the canopy.
  box(0, 3.14, -4.88, 0.47, 0.55, 0.19, 0x1c242b)
  box(0, 3.32, -4.9, 0.35, 0.23, 0.24, 0x0c121b)
  oval(0, 3.06, -5.13, 0.31, 0.18, 0.29, 0x363e32)
  oval(0, 3.31, -5.19, 0.183, 0.195, 0.212, 0xe0dccd)
  oval(0, 3.33, -5.31, 0.186, 0.106, 0.125, 0x101d22)
  oval(0, 3.21, -5.35, 0.095, 0.086, 0.115, 0x404944)
  // Dorsal speed brake, hinged at the front behind the canopy.
  const brake51=parts.count()
  leaf51([
    [-0.41, 3.1, -0.09],
    [0.41, 3.1, -0.09],
    [0.46, 2.86, 1.81],
    [-0.46, 2.86, 1.81],
  ],[0,-.067,0],0x7a898f,dark)
  for (const side of [-1, 1]) {
    const x = side * 0.39
    rod([x, 3.104, -0.09], [x, 2.871, 1.81], 0.019, edge, 0.019, 4)
  }
  for(let k=0;k<3;k++){
    const z=.59+.292*k,y=3.091-(z+.09)*.126
    quad([-.26,y,z],[.26,y,z],[.26,y-.012,z+.091],[-.26,y-.012,z+.091],0x30404c)
  }
  hinge(f=>f.spoiler??0,brake51,[0,3.1,-.09],[1,0,0],-46)
  // Recess under the raised panel, kept clear of the closed silhouette.
  quad([-.393,3.015,0],[.393,3.015,0],[.351,2.781,1.71],[-.351,2.781,1.71],dark)
  for (const z of [-5.98, -4.05]) {
    const r = Math.sqrt(1 - ((z + 5.22) / 2.07) ** 2)
    for (let i = 0; i < 10; i++) {
      const pt = (j) => [
        0.604 * r * Math.cos((j * PI) / 10),
        2.75 + 0.855 * r * Math.sin((j * PI) / 10),
        z,
      ]
      rod(pt(i), pt(i + 1), 0.031, edge,.031,5)
    }
  }
  oval(0, 2.83, -2.13, 0.5, 0.36, 2.85, skin)
  box(0, 2.947, -0.37, 0.025, 0.32, 0.58, edge)
  const glows = []
  for (const s of [-1, 1]) {
    const x = s * 0.904
    loft(
      [
        [-4.42, 1.75, 0.45, 0.42],
        [-3.1, 1.84, 0.71, 0.63],
        [-1.3, 1.89, 0.84, 0.86],
        [1.4, 1.88, 0.86, 0.87],
        [3.5, 1.86, 0.74, 0.74],
        [4.55, 1.83, 0.63, 0.62],
      ],
      skin,
      x,
    )
    // Rolled lips narrow into two separate recessed compressor faces.
    const inlet=(j,r,z)=>{
      const a=j*Math.PI/10
      return [x+Math.cos(a)*.45*r,1.75+Math.sin(a)*.42*r,z]
    }
    for(let i=0;i<20;i++){
      quad(inlet(i,1,-4.42),inlet(i+1,1,-4.42),inlet(i+1,1.028,-4.49),inlet(i,1.028,-4.49),metal)
      quad(inlet(i,1.028,-4.49),inlet(i+1,1.028,-4.49),inlet(i+1,.907,-4.49),inlet(i,.907,-4.49),edge)
      quad(inlet(i,.907,-4.49),inlet(i+1,.907,-4.49),inlet(i+1,.83,-4.07),inlet(i,.83,-4.07),0x182532)
      quad(inlet(i,.16,-4.12),inlet(i+.43,.831,-4.11),inlet(i+1.45,.831,-4.06),inlet(i+1,.16,-4.07),
        i%2?0x4a5661:0x263340)
    }
    rod([x,1.75,-4.2],[x,1.75,-4.05],.02,edge,.09,10)
    turbine42(parts,x)
    const glow = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        depthWrite: false,
        color: 0xff792a,
        blending: T.AdditiveBlending,
      }),
    )
    glow.position.set(x, 1.83, 5.32)
    jet.add(glow)
    glows.push(glow)
    // Leading-edge extensions, folded taper at the tips and distinct flaps.
    const wing = (a, b, c, d, color) =>
      quad(...[a, b, c, d].map(([i, j, k]) => [i * s, j, k]), color)
    wing(
      [0.64, 2.38, -6.8],
      [1.53, 2.44, -3.1],
      [1.98, 2.42, -1.4],
      [0.8, 2.45, -0.3],
      edge,
    )
    wing(
      [1.2, 2.33, -2.17],
      [6.45, 2.22, 1.54],
      [6.45, 2.21, 2.72],
      [1.26, 2.34, 1.92],
      skin,
    )
    // Airfoil thickness, with leading and trailing edge closures.
    wing(
      [1.2, 2.25, -2.17],
      [1.26, 2.13, 1.92],
      [6.45, 2.15, 2.72],
      [6.45, 2.16, 1.54],
      skin,
    )
    wing(
      [1.2, 2.33, -2.17],
      [6.45, 2.22, 1.54],
      [6.45, 2.16, 1.54],
      [1.2, 2.25, -2.17],
      edge,
    )
    wing(
      [1.26, 2.34, 1.92],
      [1.26, 2.13, 1.92],
      [6.45, 2.15, 2.72],
      [6.45, 2.21, 2.72],
      edge,
    )
    wing(
      [6.45, 2.22, 1.54],
      [6.45, 2.21, 2.72],
      [6.45, 2.15, 2.72],
      [6.45, 2.16, 1.54],
      edge,
    )
    const flap = parts.count()
    leaf51([
      [1.5, 2.34, 1.94],
      [4.61, 2.26, 2.45],
      [4.51, 1.98, 2.97],
      [1.54, 1.91, 2.78],
    ].map(([u,v,w])=>[s*u,v,w]),[0,-.081,0],edge,dark)
    hinge('flaps', flap, [s * 1.5, 2.34, 1.94], [3.11, -s * 0.08, s * 0.51], -26.5)
    const aileron=parts.count()
    leaf51([
      [4.66, 2.26, 2.45],
      [6.45, 2.21, 2.72],
      [6.45, 2.13, 3.05],
      [4.65, 2.09, 2.98],
    ].map(([u,v,w])=>[s*u,v,w]),[0,-.062,0],metal,dark)
    hinge(roll51,aileron,[4.66*s,2.26,2.45],[1.79,-.05*s,.27*s],-31*s)
    const slat=parts.count()
    wing(
      [1.23, 2.36, -2.1],
      [6.45, 2.24, 1.54],
      [6.45, 2.24, 1.66],
      [1.2, 2.36, -1.72],
      metal,
    )
    wing([1.23,2.36,-2.1],[6.45,2.24,1.54],[6.45,2.17,1.46],[1.23,2.22,-2.34],edge)
    hinge(f=>f.flaps??1,slat,[s*1.2,2.36,-1.72],[5.25,-.12*s,3.38*s],-18)
    wing(
      [5.58, 2.263, 0.972],
      [5.77, 2.26, 1.1],
      [5.77, 2.244, 2.6],
      [5.58, 2.246, 2.57],
      edge,
    )
    rod([s * 6.45, 2.21, 1.33], [s * 6.45, 2.19, 3.08], 0.067, 0x405871)
    oval(s * 6.45, 2.18, 3.1, 0.095, 0.07, 0.065, s === 1 ? 0x27ff77 : 0xff2020)
    // Non-mirrored naval identifiers sit on a separate opaque-colour
    // stencil batch to avoid a full texture read for each of the parked jets.
    const plate = (a, z, b, t, colour) =>
      wing(
        [a, 2.37 - 0.019 * a, z],
        [b, 2.37 - 0.019 * b, z],
        [b, 2.37 - 0.019 * b, t],
        [a, 2.37 - 0.019 * a, t],
        colour,
      )
    const mark = 0x414f59
    for (const i of [1.98, 3.04, 4.28, 5.48]) {
      const lead = (i - 1.2) * 0.707 - 1.9,
        tail = 1.65 + i * 0.15
      plate(i, lead, i + 0.036, tail, edge)
    }
    wing(
      [1.79, 2.35, 1.53],
      [5.64, 2.28, 2.16],
      [5.64, 2.28, 2.21],
      [1.79, 2.35, 1.58],
      mark,
    )
    plate(5.67, 1.2, 6.27, 2.62, mark)
    plate(5.67, 1.64, 6.27, 1.8, accent)
    // Compass chevrons and inboard panel inspection hatches.
    wing(
      [3.12, 2.33, 0.66],
      [3.53, 2.32, 0.19],
      [4.01, 2.315, 0.95],
      [3.53, 2.32, 0.68],
      mark,
    )
    wing(
      [3.1, 2.33, 0.93],
      [3.54, 2.32, 0.81],
      [4.05, 2.315, 1.26],
      [3.54, 2.32, 1.08],
      0xb99560,
    )
    plate(2.22, 0.06, 2.76, 0.61, edge)
    plate(2.27, 0.11, 2.71, 0.56, skin)
    for (let i = 0; i < 5; i++)
      plate(2.17, -0.67 + i * 0.106, 2.58, -0.617 + i * 0.106, mark)
    for (const z of [1.32, 2.31, 3.07]) {
      const r = 0.866 - Math.max(0, z - 1.4) * 0.057
      for (let j = 0; j < 6; j++) {
        const pt = (i) => [
          x + Math.cos((i * PI) / 6) * r,
          1.88 + Math.sin((i * PI) / 6) * r,
          z,
        ]
        rod(pt(j), pt(j + 1), 0.022, 0x5e7082, 0.022, 4)
      }
    }
    // All-moving stabilators mix pitch and differential roll. A true
    // tapered root connects them to the twin engine fairings.
    const tail=parts.count()
    leaf51([[1.08,1.94,2.79],[4.27,1.796,4.48],[4.04,1.76,5.55],[1.19,1.91,5.03]]
      .map(([u,v,w])=>[s*u,v,w]),[0,-.12,0],0x778998,dark)
    wing([1.26,1.942,2.908],[4.27,1.803,4.48],[4.25,1.81,4.58],[1.36,1.947,3.11],metal)
    wing([3.54,1.852,4.14],[3.703,1.836,4.21],[3.615,1.805,5.44],[3.453,1.823,5.415],dark)
    wing([3.744,1.838,4.25],[3.831,1.821,4.29],[3.72,1.811,5.478],[3.65,1.814,5.445],accent)
    hinge(f=>pitch51(f)*.82+s*roll51(f)*.27,tail,[s*1.17,1.905,3.85],[3.12,-.132*s,.78*s],-25.5)
    // The rudder has its own spar. No fixed duplicate behind a deflected
    // surface. Stripe ends follow the actual hinge and move with the cap.
    const point=(u,v,d=0)=>[s*(1.052+1.03*v+d),2.174+3.076*v,
      .29+2.314*v+u*(3.37-2.161*v)]
    const band=(l,r,a,b,d,colour)=>quad(point(l,a,d),point(r,a,d),point(r,b,d),point(l,b,d),colour)
    leaf51([point(0,0),point(.725,0),point(.725,1),point(0,1)],[-s*.09,.02,0],0x354558,dark)
    for(const d of [.013,-.102]){
      band(.01,.719,.866,.994,d,accent)
      band(.026,.709,.80,.833,d,metal)
      band(.028,.70,.25,.267,d,0x5b8096)
    }
    rod(point(0,0),point(0,1),.061,edge,.034,6)
    rod(point(0,1),point(.72,1),.046,accent,.039,6)
    const rudder=parts.count()
    const root=point(.739,0),top=point(.739,1)
    leaf51([root,top,point(1,1),point(1,0)],[-s*.053,.006,0],edge,dark)
    for(const d of [.01,-.061]){
      band(.742,.995,.867,.998,d,accent)
      band(.742,.995,.80,.833,d,metal)
    }
    hinge(f=>f.rudder??0,rudder,root,top.map((t,j)=>t-root[j]),26)
    // Main exhaust hatch, lock pins and stripe around the nacelle.
    rod([x, 1.83, 4.39], [x, 1.83, 4.5], 0.68, dark, 0.657, 20)
    rod([x, 1.83, 4.49], [x, 1.83, 4.55], 0.667, metal, 0.663, 20)
    rod([x, 1.83, 4.55], [x, 1.83, 4.63], 0.666, 0x786752, 0.65, 20)
    // Landing gear: extended strut, retraction linkage, hubs, outer tyre.
    const ax = s * 1.46, leg = parts.count()
    rod([x, 1.65, -0.16], [ax, 0.378, 0], 0.098, metal)
    rod([x, 1.63, -1.2], [ax, 0.55, 0], 0.056, edge)
    rod([ax, 0.378, 0], [ax + s * 0.263, 0.378, 0], 0.378, 0x131921, 0.378, 14)
    rod(
      [ax + s * 0.26, 0.378, 0],
      [ax + s * 0.278, 0.378, 0],
      0.207,
      edge,
      0.207,
      12,
    )
    box(s * 1.83, 1.206, -0.34, 0.059, 0.87, 1.1, skin)
    box(s * 1.87, 1.083, -0.34, 0.022, 0.091, 1.1, edge)
    box(s * 1.87, 0.96, -0.34, 0.022, 0.046, 1.1, accent)
    rod(
      [ax + s * 0.27, 0.378, 0],
      [ax + s * 0.295, 0.378, 0],
      0.12,
      metal,
      0.12,
      12,
    )
    rod(
      [ax + s * 0.29, 0.378, 0],
      [ax + s * 0.31, 0.378, 0],
      0.058,
      dark,
      0.058,
      12,
    )
    rod([x, 1.63, 0.76], [ax, 0.68, 0], 0.047, dark)
    // Oleos, scissor links and disc brake spokes all retract with the leg.
    rod([ax,.382,.075],[ax-s*.23,.91,.009],.074,0xcedae1,.09,8)
    rod([ax,.465,-.081],[ax-s*.115,.76,-.32],.033,metal,.036,5)
    rod([ax-s*.115,.76,-.32],[ax-s*.24,1.08,-.073],.028,edge,.03,5)
    for(let i=0;i<6;i++){
      const pt=(u,r)=>[ax+s*.285,.378+Math.cos(u)*r,Math.sin(u)*r]
      const a=i*PI/3
      quad(pt(a,.107),pt(a+.212,.203),pt(a+.445,.203),pt(a+.214,.107),0x445468)
    }
    hinge('gear', leg, [s * 1.55, 1.72, -0.16], [0, 0, 1], -s * 108)
    rod([0.71 * s, 2.22, -7.28], [0.77 * s, 2.26, -5.6], 0.04, edge)
    rod([0.72 * s, 2.26, -6.92], [0.79 * s, 2.3, -6.51], 0.072, accent)
    rod([0.767 * s, 2.25, -6.48], [0.82 * s, 2.3, -5.86], 0.09, dark)
  }
  const nose = parts.count()
  rod([0, 1.59, -6.17], [0, 0.29, -5.67], 0.086, metal)
  for (const s of [-1, 1])
    rod(
      [s * 0.03, 0.29, -5.67],
      [s * 0.196, 0.29, -5.67],
      0.29,
      0x171d25,
      0.29,
      14,
    )
  rod([0,1.71,-5.519],[0,.753,-5.866],.055,edge,.048,6)
  for(const s of [-1,1]){
    rod([s*.18,.29,-5.67],[s*.204,.29,-5.67],.143,metal,.151,10)
    rod([s*.204,.29,-5.67],[s*.209,.29,-5.67],.081,dark,.079,8)
    box(s*.112,.994,-6.024,.069,.108,.085,0xfff8cb)
  }
  hinge('gear', nose, [0, 1.59, -6.17], [1, 0, 0], -83)
  // Rich graphics bake the markings onto the moving shell. In simple
  // mode retain the two lightweight stencil boards on each side.
  if(c.erosion42===false){
    // The actual F7 number is readable in low orbit and tower view.
    const stencil = canvas(512, 96, (g, w, h) => {
      g.fillStyle = '#213342'
      g.textAlign = 'center'
      g.font = '900 74px sans-serif'
      g.fillText('F7  /  CV 07', 256, 75)
    })
    const insignia = new T.MeshLambertMaterial({ map: stencil, alphaTest: 0.3 })
    const tailNumber = canvas(256, 144, (g, w, h) => {
      g.fillStyle = '#bac7ce'
      g.textAlign = 'center'
      g.font = 'italic 900 123px sans-serif'
      g.fillText('07', 125, 104)
      g.fillRect(32, 116, 192, 6)
    })
    const number = new T.MeshLambertMaterial({ map: tailNumber, alphaTest: 0.4 })
    for (const s of [-1, 1]) {
      const decal = mesh(
        jet,
        new T.PlaneGeometry(1.67, 0.317),
        insignia,
        s * 0.804,
        1.998,
        -5.563,
      )
      decal.rotation.y = s * (PI / 2 + 0.08)
      const fin = mesh(
        jet,
        new T.PlaneGeometry(1.24, 0.722),
        number,
        s * 1.577,
        3.657,
        2.396,
      )
      fin.rotation.set(0, (s * PI) / 2, -s * Math.atan(0.34), 'ZYX')
    }
  }
  const body = parts.finish()
  const hook = new T.Group()
  jet.add(hook)
  hook.position.set(0, 1.32, 1.86)
  const bar = batch(hook)
  for (let i = 0; i < 8; i++)
    bar.rod(
      [0, 0, i * 0.312],
      [0, 0, (i + 1) * 0.312],
      0.045,
      i % 2 ? metal : dark,
    )
  bar.rod([0, 0, 2.5], [0, -0.09, 2.35], 0.073, dark)
  bar.finish()
  return { jet, hook, glows, body, canopy, hinges }
}

// Drawn in metres so the painted boxes, lane and arrestor lanes retain exact
// registration with the flight model even as the deck pitches.
function deckPaint(g, w, h, c) {
  const r = rng()
  g.scale(w / 80, h / 300)
  g.translate(30, 300)
  const line = (x, z, x2, z2, color, width, dash = []) => {
    g.beginPath()
    g.moveTo(x, -z)
    g.lineTo(x2, -z2)
    g.lineWidth = width
    g.strokeStyle = color
    g.setLineDash(dash)
    g.stroke()
    g.setLineDash([])
  }
  g.fillStyle = '#4b5157'
  g.fillRect(-30, -300, 80, 300)
  for (let i = -28; i < 50; i += 4)
    for (let j = 0; j < 300; j += 12) {
      const tint = r() * 13
      g.fillStyle = 'rgba(1,10,24,' + tint * 0.009 + ')'
      g.fillRect(i, -j - 12, 3.97, 11.89)
      line(i, -0.04 + j, i, j + 12, '#202d3666', 0.053)
      for (let x = 1; x <= 3; x += 2)
        for (let z = 1; z < 12; z += 2) {
          g.fillStyle = '#1a232b'
          g.fillRect(i + x, -j - z, 0.16, 0.16)
          g.fillStyle = '#858a90'
          g.fillRect(i + x, -j - z, 0.16, 0.049)
        }
    }
  // Bow catapults, blast deflector outlines and the two numbered tracks.
  for (const x of [-6.6, 6.6]) {
    const a = 12 + x,
      b = 27 + x
    line(a, 179, b, 298, '#242d35', 1.82)
    line(a, 179, b, 298, '#a7b0b6', 1.02)
    line(a, 179, b, 298, '#161e29', 0.37)
    for (const j of [-1, 1]) line(a + j, 179, b + j, 298, '#f6ae3a', 0.165)
    for (let i = -5; i <= 5; i++)
      line(a + i - 2, 170, a + i - 1, 176, '#8796a2', 0.81)
    line(a - 8, 168, a + 4, 168, '#ffc95a', 0.27, [1, 0.46])
  }
  for (let i = 0; i < 12; i++) line(2 + i, 5, 17 + i, 131, '#c1d3da37', 0.05)
  line(10, 0, 20, 99, '#ffcf4a', 0.33)
  line(17, 0, 27, 99, '#fbf3e3', 0.23, [1.25, 0.6])
  for (let i = 0; i < 6; i++) {
    const z = 7 + 13 * i
    line(20, z, 35, z + 1.3, '#eab045', 0.18)
    line(27, z, 27, z + 6, '#fff5d9', 0.19)
    line(25, z + 4, 29, z + 4, '#fff5d9', 0.19)
  }
  const white = '#f6f3e7'
  for (const s of [-1, 1]) {
    line(12.9 * s, 0.5, 12.9 * s, 168, '#182229', 2)
    line(12.9 * s, 0.5, 12.9 * s, 168, white, 1.53)
    line(11.39 * s, 0.5, 11.39 * s, 168, '#ffc751', 0.28)
    line(13.8 * s, 0.5, 13.8 * s, 168, '#f64f37', 0.42, [2.8, 2.4])
    for (const z of [5, 17, 29, 41, 108, 119, 130, 141, 152]) {
      line(11.41 * s, z, 8.76 * s, z + 1.5, white, 0.52)
      line(11.41 * s, z + 3, 8.76 * s, z + 1.5, white, 0.52)
    }
    for (const z of wires) {
      line(10.88 * s, z, 8 * s, z, '#fff9e8', 0.52)
      line(10.88 * s, z + 1, 9.71 * s, z + 1, '#f4b934', 0.46)
    }
    for (let i = 0; i < 55; i++) {
      const x = s * (1.26 + (r() - 0.5) * 2.43),
        z = 45 + r() * 47
      line(
        x,
        z,
        x + s * (r() - 0.5) * 1.76,
        z + r() * 36,
        '#18212c29',
        0.16 + r() * 0.26,
      )
    }
    line(6.41 * s, 64, 6.41 * s, 76, '#ffbb26', 1.18)
    line(10.82 * s, 69.9, 7.78 * s, 69.9, white, 1.98)
  }
  line(-13.1, 1.2, 13.1, 1.2, white, 1.52)
  line(-12.5, 3.2, 12.5, 3.2, '#d5352f', 0.65)
  line(0, 1, 0, 192, '#252934', 1.74)
  line(0, 1, 0, 192, white, 1.16, [5, 2.8])
  line(0, 1, 0, 192, '#ffbb23', 0.33)
  // Painted deck numbers and a marked safety exclusion around the island.
  g.font = '900 12px sans-serif'
  g.textAlign = 'center'
  g.fillStyle = white
  g.fillText('07', 25, -277)
  line(17, 96, 17, 171, white, 0.85)
  line(17, 96, 17, 171, '#df5135', 0.81, [2.36, 2])
  line(18.69, 95, 18.69, 177, '#e09732', 0.2)
  g.font = '900 2.1px sans-serif'
  for (let i = 0; i < 4; i++) g.fillText('' + (i + 1), 15, -wires[i] + 0.6)
  // Scuff variation is baked once rather than evaluated in a per-pixel loop.
  for (let i = 0; i < 7000; i++) {
    g.fillStyle = i & 1 ? '#fff8dc0d' : '#171e2326'
    g.fillRect(r() * 80 - 30, -300 * r(), 0.1 + 0.14 * r(), 0.08 + r() * 0.72)
  }
  // Static casters are baked on the same deck plane as their markings.
  // Project a soft contact patch and the directional silhouette separately.
  const [sx, sy, sz] = solarVector(c)
  const side = [
    [0, -10.35],
    [0.78, -6.8],
    [1.8, -2.29],
    [6.49, 1.52],
    [6.49, 3.04],
    [1.89, 2.94],
    [4.21, 4.48],
    [4.05, 5.71],
    [1.71, 4.96],
    [1.34, 5.23],
    [0, 5.23],
  ]
  for (const contact of [false, true]) {
    const scale = contact ? 0 : 1 / sy
    g.save()
    g.fillStyle = contact
      ? 'rgba(8,15,22,.42)'
      : c.vis === 'Storm'
        ? 'rgba(8,15,22,.18)'
        : 'rgba(8,15,22,.47)'
    g.shadowColor = 'rgba(5,11,14,.6)'
    g.shadowBlur = contact ? 13 : 5
    for (const z of [27, 48, 69, 196, 214]) {
      g.save()
      g.translate(
        (z < 100 ? 26 : 35) - 1.85 * sx * scale,
        -z - 1.85 * sz * scale,
      )
      g.rotate(-1.16)
      const k = contact ? 0.64 : 0.89
      g.scale(k, k)
      g.beginPath()
      for (const [x, z] of side) g.lineTo(x, z)
      for (let j = side.length - 2; j > 0; j--)
        g.lineTo(-side[j][0], side[j][1])
      g.closePath()
      g.fill()
      g.restore()
    }
    for (const z of [99, 105, 160, 164, 169])
      g.fillRect(
        18.91 - 1.4 * sx * scale,
        -z - 1.6 - 1.4 * sz * scale,
        2.18,
        3.2,
      )
    g.beginPath()
    g.moveTo(22, -156)
    g.lineTo(38, -156)
    g.lineTo(38 - 14 * sx * scale, -156 - 14 * sz * scale)
    g.lineTo(38 - 14 * sx * scale, -109 - 14 * sz * scale)
    g.lineTo(22 - 14 * sx * scale, -109 - 14 * sz * scale)
    g.lineTo(22, -109)
    g.closePath()
    g.fill()
    g.restore()
  }
}
function flightDeck(scene, model, halo, c) {
  const ship = new T.Group()
  scene.add(ship)
  const steel = 0x84939d,
    gray = 0x647887,
    pale = 0xbcc6cb,
    shade = 0x465767,
    rail = 0xa2afb8,
    glass = 0x213948,
    amber = 0xe49732
  const hull = batch(ship),
    { box, rod, quad, oval } = hull,
    lights = batch(ship, true)
  const g = new T.ShapeGeometry(
    new T.Shape(deckOutline.map(([x, z]) => new T.Vector2(x, z))),
  )
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (uv.getX(i) + 30) / 80, uv.getY(i) / 300)
  g.rotateX(-PI / 2)
  const map = canvas(1024, 3072, (g, w, h) => deckPaint(g, w, h, c))
  map.anisotropy = 4
  const deck = mesh(
    ship,
    g,
    new T.MeshPhongMaterial({
      map,
      side: T.DoubleSide,
      shininess: 13,
      specular: 0x0c1112,
    }),
  )
  for (let i = 0; i < deckOutline.length; i++) {
    const [x, z] = deckOutline[i],
      [X, Z] = deckOutline[(i + 1) % deckOutline.length]
    const depth = (x, z, y) => [
      x * (1 + y * 0.028) - y * (0.12 + z * 0.0029),
      y,
      -z - 0.17 * y,
    ]
    for (const [a, b, color] of [
      [0, -0.67, steel],
      [-0.67, -1.95, shade],
      [-1.95, -5, gray],
      [-5, -14, steel],
      [-14, -16.2, shade],
      [-16.2, -21, 0x482931],
    ]) {
      quad(
        depth(x, z, a),
        depth(X, Z, a),
        depth(X, Z, b),
        depth(x, z, b),
        color,
      )
    }
    const len = Math.hypot(X - x, Z - z)
    for (let i = 0; i < len - 3; i += 5.5) {
      const r = i / len,
        dx = x + (X - x) * r,
        dz = z + (Z - z) * r
      rod(depth(dx, dz, -1.7), depth(dx, dz, -5), 0.091, shade)
      lights.box(
        dx,
        0.065,
        -dz,
        0.35,
        0.14,
        0.49,
        z === 0 ? 0xff673a : 0x80cee9,
      )
    }
  }
  box(3, -7.7, 1.28, 23, 5.8, 1.2, shade)
  for (let i = -6; i <= 13; i += 1.3) box(i, -8, 1.97, 1.14, 4, 0.42, glass)
  box(2, -3.48, 1.5, 34, 0.64, 2.2, steel)
  for (let j = -13; j < 19; j += 2) box(j, -2.85, 2.5, 0.11, 1.04, 0.08, rail)
  box(3, -2.34, 2.55, 32, 0.09, 0.08, pale)
  // Bridge, operations decks, catwalks, strip windows, radar and masts.
  box(29, 0.4, -137, 17, 1, 65, shade)
  for (const [x, y, z, w, h, d] of [
    [29, 5.3, -137, 14, 10, 53],
    [28, 12, -136, 12, 7, 43],
    [29, 17, -141, 10, 9, 24],
    [30, 24, -144, 8, 7, 17],
  ]) {
    box(x, y, z, w, h, d, steel)
    box(x, y + h * 0.5, z, w + 1, 0.62, d + 1, pale)
    for (const s of [-1, 1]) {
      box(x + s * (w / 2 + 0.13), y + h * 0.5 - 1.69, z, 0.28, 1.93, d, glass)
      box(x, y + h * 0.5 - 1.69, z + d * s * 0.505, w, 1.94, 0.27, glass)
      for (let i = -d / 2; i < d / 2; i += 2.13)
        box(
          x + s * (w / 2 + 0.27),
          y + h * 0.5 - 1.69,
          z + i,
          0.19,
          2,
          0.11,
          rail,
        )
      for (let i = -w / 2; i < w / 2; i += 2.1)
        box(x + i, y + h * 0.5 - 1.69, z + d * s * 0.506, 0.15, 2, 0.39, rail)
      box(
        x,
        y - h * 0.5 + 0.74,
        z + (d * 0.5 + 0.25) * s,
        w + 1.4,
        0.34,
        1.15,
        gray,
      )
    }
  }
  for (let i = 0; i < 13; i++) {
    const z = -107 - i * 4
    box(20.95, 0.67, z, 1.22, 1.26, 3.35, i % 3 === 0 ? amber : gray)
    if (i > 0 && i < 13)
      lights.box(21.88, 8.62, z, 0.52, 0.63, 1.41, i % 4 ? 0x4b8390 : 0xffcf88)
    if (i > 0 && i < 13) {
      box(21.88, 5.64, z, 0.29, 1.14, 2.9, glass)
      box(21.79, 5.65, z, 0.42, 1.14, 0.11, pale)
      box(20.86, 4.63, z, 2.31, 0.33, 4.12, gray)
      box(19.79, 5.81, z, 0.11, 0.085, 4.14, rail)
      box(19.79, 5.22, z, 0.11, 1.24, 0.09, rail)
      box(19.79, 5.35, z, 0.11, 0.075, 4.1, rail)
      box(21.91, 2.19, z, 0.27, 2.64, 1.98, gray)
      box(21.79, 2.64, z, 0.33, 0.67, 0.74, glass)
    }
  }
  for (const z of [-119, -143, -153]) {
    const ht = z === -143 ? 39 : 29
    rod([28, 13, z], [28, ht, z], 1.05, gray, 0.36)
    for (let j = 21; j < ht; j += 4) box(28, j, z, 7.5, 0.31, 0.6, rail)
    rod([28, ht, z], [28, ht + 6, z], 0.11, glass)
    lights.oval(28, ht + 6, z, 0.25, 0.25, 0.25, 0xff442d)
    if (z !== -143) oval(28, ht, z, 2.37, 2.49, 2.37, pale)
  }
  for (const x of [23, 26, 29, 32]) {
    rod([x, 4, -114], [x, 21, -114], 0.63, gray)
    rod([x, 20, -114], [x, 22, -114], 0.68, glass)
  }
  const radar = new T.Group()
  ship.add(radar)
  radar.position.set(28, 39, -143)
  const panel = batch(radar)
  panel.box(0, 0, 0, 8, 2, 0.65, glass)
  for (let i = -4; i <= 4; i++) panel.box(i, 0, 0.34, 0.14, 2.18, 0.1, pale)
  panel.finish()
  for (const z of [-115, -135, -153]) {
    for (const x of [21.5, 20.8]) rod([x, 0, z], [x, 10, z], 0.087, pale)
    for (let j = 0; j < 20; j++)
      rod([21.5, j * 0.5, z], [20.8, j * 0.5, z], 0.05, rail)
  }
  for (const z of [-113, -119, -146, -151]) {
    rod([21.75, 7, z], [21.75, 11, z], 0.18, gray)
    rod([21.75, 11, z], [25, 11, z], 0.18, gray)
  }
  const number = canvas(256, 256, (g, w, h) => {
    g.font = 'bold 188px sans-serif'
    g.textAlign = 'center'
    g.fillStyle = '#e6ecec'
    g.fillText('07', w / 2, 200)
  })
  mesh(
    ship,
    new T.PlaneGeometry(8, 7),
    new T.MeshBasicMaterial({
      map: number,
      transparent: true,
      depthWrite: false,
    }),
    29,
    4.36,
    -110.12,
  )
  // Armoured recovery station, Fresnel lights and touchdown-zone rail lights.
  box(-18, 1.63, -66, 4, 3.3, 1.2, shade)
  for (const s of [-1, 1]) {
    for (let i = 1; i <= 4; i++)
      lights.box(-18 + s * 0.8 * i, 2.76, -65, 0.62, 0.46, 0.53, 0x63ff94)
    for (let i = 0; i <= 20; i++)
      lights.box(s * 12.94, 0.041, -8 * i - 1, 0.55, 0.074, 1.46, 0xfef7b2)
  }
  const ball = new T.Sprite(
    new T.SpriteMaterial({
      map: halo,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  ship.add(ball)
  // Deck utility tractors and parked aircraft share a static shadow footprint.
  for (const z of [99, 105, 160, 164, 169]) {
    box(20, 0.65, -z, 2, 1.06, 3.2, amber)
    box(20.2, 1.51, -z, 1.47, 0.85, 1.57, glass)
    box(20, 1.93, -z, 1.66, 0.15, 1.83, pale)
    for (const d of [-0.96, 0.96])
      rod([18.92, 0.41, -z + d], [21.12, 0.41, -z + d], 0.42, 0x19202a)
  }
  // At approach distances each parked airframe occupies only a few pixels.
  // Keep recognisable outlines in one batch, switching to local detail within
  // 280 metres. Avoid rendering 45,000 invisible gear and panel triangles.
  const parked = [],
    distant = batch(ship)
  for (const z of [27, 48, 69, 196, 214]) {
    const clone = model.clone()
    clone.rotation.y = 1.16
    clone.position.set(z < 100 ? 26 : 35, 0.02, -z)
    clone.scale.setScalar(0.89)
    for (const part of clone.children)
      if (
        part.isSprite ||
        part.material === undefined ||
        part.material?.alphaTest
      )
        part.visible = false
    ship.add(clone)
    parked.push(clone)
    clone.updateMatrix()
    const local = (x, y, z) =>
      new T.Vector3(x, y, z).applyMatrix4(clone.matrix).toArray()
    distant.rod(local(0, 2, -10), local(0, 2, 4), 0.12, 0xa6b1bd, 1.12)
    for (const s of [-1, 1]) {
      distant.quad(
        local(0, 2, -3),
        local(s * 6.4, 2, 1.6),
        local(s * 6.4, 2, 2.9),
        local(0, 2, 2.6),
        0x95aab9,
      )
      distant.quad(
        local(s * 0.8, 2, 0),
        local(s * 2, 5, 2.5),
        local(s * 2, 5, 4),
        local(s * 0.8, 2, 4),
        0x293c4a,
      )
    }
  }
  const structure = hull.finish()
  lights.finish()
  const outlines = distant.finish()
  const showLights = navLights(ship, c)
  const cords = wires.map((z) => {
    const halves = [-1, 1].map(() =>
      mesh(
        ship,
        new T.CylinderGeometry(0.084, 0.084, 1, 6),
        new T.MeshBasicMaterial({ color: 0x171922 }),
      ),
    )
    return { z, halves }
  })
  const d = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  function update(f, h) {
    showLights(f.t, h)
    const y = deckHeight(f.t, 0, c)
    ship.position.y = y
    ship.rotation.set(
      Math.atan((deckHeight(f.t, 300, c) - y) / 300),
      0,
      -deckRoll(f.t, c) * rad,
      'XYZ',
    )
    radar.rotation.y = f.t * 1.72
    outlines.visible = f.z < -280
    for (const jet of parked) jet.visible = !outlines.visible
    const error = f.glideError || 0
    ball.material.color.setHex(error < -3 ? 0xff2020 : 0xffb324)
    ball.position.set(
      -18,
      2.76 + Math.min(1.75, Math.max(-1.75, error * 0.24)),
      -64.6,
    )
    ball.scale.setScalar(Math.max(2.5, Math.min(27, -f.z * 0.009)))
    cords.forEach(({ z, halves }, i) => {
      const snag = f.wire === i + 1,
        tx = snag ? f.x : 0,
        tz = snag ? Math.max(f.z - 4, z) : z
      for (let j = 0; j < 2; j++) {
        const a = j ? 13 : -13,
          b = halves[j]
        b.position.set((a + tx) * 0.5, 0.125, -(z + tz) * 0.5)
        d.set(tx - a, 0, z - tz)
        b.scale.y = d.length()
        b.quaternion.setFromUnitVectors(up, d.normalize())
      }
    })
  }
  return { deck, update, structure }
}

// A low scud layer below the cloud dome. Only made on storm entry.
function scud() {
  const rand = rng(),
    w = 768,
    h = 128
  const acc = new Float32Array(w * h)
  let amplitude = 1
  for (let n = 1; n <= 32; n *= 2) {
    const cols = 11 * n,
      rows = 3 * n
    const grid = Float32Array.from(
      { length: cols * (rows + 1) },
      () => rand() - 0.5,
    )
    for (let y = 0; y < h; y++) {
      const b = (y / h) * rows,
        j = Math.floor(b),
        t = b - j,
        v = t * t * (3 - 2 * t)
      for (let x = 0; x < w; x++) {
        const a = (x / w) * cols,
          i = Math.floor(a),
          r = a - i,
          u = r * r * (3 - 2 * r)
        const p = i + j * cols,
          q = ((i + 1) % cols) + j * cols
        const top = grid[p] * (1 - u) + grid[q] * u
        const low = grid[p + cols] * (1 - u) + grid[q + cols] * u
        acc[y * w + x] += amplitude * (top * (1 - v) + low * v)
      }
    }
    amplitude *= 0.59
  }
  const layer = document.createElement('canvas')
  layer.width = w
  layer.height = h
  const ctx = layer.getContext('2d')
  const image = ctx.createImageData(w, h)
  for (let i = 0; i < acc.length; i++) {
    const v = Math.floor(i / w) / h
    const grad = acc[i] - acc[Math.max(0, i - w)]
    const level = T.MathUtils.clamp(0.44 + acc[i] * 1.13 + grad * 0.93, 0, 1)
    image.data[i * 4] = 5 + level * 77
    image.data[i * 4 + 1] = 11 + level * 89
    image.data[i * 4 + 2] = 23 + level * 111
    image.data[i * 4 + 3] =
      220 *
      T.MathUtils.smoothstep(v, 0.03, 0.62) *
      (1 - T.MathUtils.smoothstep(v, 0.82, 1))
  }
  ctx.putImageData(image, 0, 0)
  return layer
}
function seaAndSky(scene, c, limit) {
  const night = c.time === 'Night',
    low = /Dawn|Dusk/.test(c.time),
    storm = c.vis === 'Storm',
    horizon = night ? '#26374e' : low ? '#dfa989' : '#bed6e1'
  const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
  const dim =
    matchMedia('(pointer:coarse)').matches || navigator.deviceMemory <= 4
  const size = Math.min(limit || 4096, dim ? 3072 : limit >= 6144 ? 6144 : 4096)
  const baseSky = skyPainter(c, horizon),
    clouds = storm ? scud() : null
  const paint = (g, w, h) => {
      baseSky(g, w, h)
      if (clouds) g.drawImage(clouds, 0, h * 0.312, w, h * 0.188)
    },
    dome = canvas(size, size / 2, paint)
  const flash = { value: 0 }
  let alive = true
  if (!hasSky(c))
    skyFor(c).then((ok) => {
      if (!alive || !ok) return
      const img = dome.image
      paint(img.getContext('2d'), img.width, img.height)
      dome.needsUpdate = true
    })
  const sky = mesh(
    scene,
    new T.SphereGeometry(21000, 48, 22),
    new T.MeshBasicMaterial({
      map: dome,
      side: T.BackSide,
      depthWrite: false,
      fog: false,
    }),
  )
  sky.renderOrder = -8
  scene.fog = new T.FogExp2(
    horizon,
    storm ? 0.000291 : low ? 0.000194 : 0.000115,
  )
  scene.background = new T.Color(horizon)
  const banks42=cloudField42(c,scene,canvas)
  for(const m of banks42.userData.layers)m.opacity=storm?1:c.vis==='Clear'?.42:.69
  const sunVector = new T.Vector3(...solarVector(c)),
    sun = new T.DirectionalLight(
      low ? 0xffcf9e : night ? 0xb6d4ff : 0xfff2d9,
      night ? 0.54 : low ? 2.62 : 2.12,
    )
  const baseIntensity = sun.intensity
  const deck42 = new T.Vector3(0,0,0)
  const below42 = new T.Vector3()
  const sunlit42 = {value:new T.Vector3(1,1,1)}
  const dimming = night ? .15 : storm ? .49 : c.vis==='Clear' ? .28 : .36
  sun.position.copy(sunVector)
  scene.add(
    sun,
    new T.HemisphereLight(
      night ? 0x809fcd : low ? 0xffe0c5 : 0xedf5ff,
      night ? 0x263b65 : 0x7793a7,
      night ? 0.72 : 1.66,
    ),
  )
  // Baked ocean slopes, a tiny tiled fallback, and a ship-relative wake.
  // The vessel is stationary in camera coordinates. The apparent wind and
  // ground track are conveyed by moving the ocean at the vessel's speed.
  const field = new Uint8Array(128 * 128 * 4),
    r = rng()
  for (let i = 0; i < field.length; i += 4) {
    field[i] = 105 + r() * 46
    field[i + 1] = 105 + r() * 46
    field[i + 2] = r() * 255
    field[i + 3] = 255
  }
  const fallback = new T.DataTexture(field, 128, 128)
  fallback.magFilter = T.LinearFilter
  fallback.minFilter = T.LinearMipmapLinearFilter
  fallback.wrapS = fallback.wrapT = T.RepeatWrapping
  fallback.generateMipmaps = true
  fallback.needsUpdate = true
  const uniforms = {
    time: { value: 0 },
    shipSpeed: { value: rate },
    ...tide49(dome,c),
    sky: { value: dome },
    sea: { value: fallback },
    night: { value: night ? 0.08 : low ? 0.61 : 1 },
    rough: { value: storm ? 1 : low ? 0.39 : 0.12 },
    flash,
    sunlit42,
    shadowRoot: { value: new T.Vector3() },
    depthPass: { value: null },
    lightMatrix: { value: new T.Matrix4() },
    sun: { value: sunVector },
    haze: { value: new T.Color(horizon) },
  }
  const image = new Image(),
    source = new T.CanvasTexture(image)
  image.decoding = 'async'
  image.src = '/swell17.webp'
  image
    .decode()
    .then(() => {
      const map = source
      if (!alive) return
      map.wrapS = map.wrapT = T.RepeatWrapping
      map.flipY = false
      map.anisotropy = 2
      map.needsUpdate = true
      uniforms.sea.value = map
    })
    .catch(() => {})
  const ocean = mesh(
    scene,
    new T.PlaneGeometry(2, 2, dim ? 64 : 86, dim ? 64 : 86).rotateX(-PI / 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: flow49 + `varying vec3 p;
  varying float swell;
  varying vec2 gradient49;
  uniform float time,shipSpeed,rough;
  void main(){
    vec2 xz=position.xz;
    xz*=75.+420.*xz*xz+14800.*xz*xz*xz*xz*xz*xz;
    vec4 world=modelMatrix*vec4(xz.x,0.,xz.y,1.);
    vec2 wind=current49(world.xz-vec2(0.,time*shipSpeed));
    vec2 axisA=vec2(.061,.094),axisB=vec2(-.112,.17);
    float a=dot(wind,axisA)+time*.76,b=dot(wind,axisB)+time*.95;
    float amplitude=(.22+rough*.88)*(1.-smoothstep(157.,430.,length(xz)));
    swell=sin(a)+.42*cos(b);
    gradient49=amplitude*(-axisA*cos(a)+.42*axisB*sin(b));
    world.y+=amplitude*swell;
    p=world.xyz;
    gl_Position=projectionMatrix*viewMatrix*world;
  }`,
      fragmentShader:
        shadowCode + flow49 + glint49 +
        `varying vec3 p;
  varying float swell;
  varying vec2 gradient49;
  uniform float time,shipSpeed,night,rough,flash;
  uniform vec3 shadowRoot;
  uniform vec3 sun,haze,sunlit42;
  uniform sampler2D sky,sea;
  void main(){
    vec3 toSea=p-cameraPosition;
    float d=length(toSea);
    vec3 beam=toSea/d;
    vec2 q=current49(p.xz-vec2(0.,time*shipSpeed));
    vec2 pixel=fwidth(p.xz);
    float resolved49=1.-smoothstep(.38,5.9,max(pixel.x,pixel.y));
    mat2 crossSea=mat2(.84,.5426,-.5426,.84);
    vec3 waves=texture2D(sea,(q+vec2(-2.,3.)*time)/940.).rgb;
    vec3 ripples=texture2D(sea,crossSea*(q+vec2(1.21,1.3)*time)/184.).rgb;
    vec3 noise=texture2D(sea,q/37.+.003*time+.031*(ripples.rg-.5)).rgb;
    vec2 slope=(waves.rg-.5)*.39+((ripples.rg-.5)*crossSea)*.29+(noise.rg-.5)*(.17*resolved49);
    float glitter49=clamp(.18+.51*rough+.33*(waves.g-ripples.r),.065,.95);
    vec3 waterDetail50=currentNormal50(q+vec2(-.763,1.49)*time,max(pixel.x,pixel.y));
    slope=gradient49+slope*(.8+rough*1.09)+waterDetail50.xy*(.71+rough);
    vec3 N=normalize(vec3(slope.x,1.,slope.y));
    vec3 R=reflect(beam,N);
    float fresnel=pow(1.-clamp(dot(-beam,N),0.,1.),3.);
    vec2 uv=vec2(fract(atan(R.z,-R.x)/6.2831853),1.-acos(clamp(abs(R.y),0.,1.))/3.1415926);
    vec3 light=texture2D(sky,uv).rgb;
    float disk=glint49(R,sun,glitter49,resolved49)*sunlit42.z;
    vec3 deep=night*vec3(.005,.052,.087)*(1.08+.95*waves.b+.67*slope.y);
    vec3 water=mix(deep,light,.035+fresnel*.58)+mix(vec3(1.,.83,.58),vec3(.43,.62,.94),rough)*disk*night*1.37;
    float foam=smoothstep(.08,.35,slope.x)*smoothstep(.15,.83,swell+.2*noise.b)*rough;
    water=mix(water,vec3(.48,.69,.77)*night,foam*.51);
    // Twin propeller wash with a widening turbulent centre and V bow waves.
    float trail=max(0.,p.z);
    float bow=p.z+300.;
    // The propeller wash advects sideways over the time since it
    // left the transom. Keep bow, hull shadow and lights on the ship.
    float hullX=p.x-5.+min(0.,p.z)*.067;
    float x=hullX-tide49.x*min(95.,trail/max(1.,shipSpeed+tide49.y));
    float noiseAmp=waves.r+ripples.g+noise.b-.9;
    float breakwater=abs(x+2.*noiseAmp);
    float edge=abs(breakwater-(18.+max(bow,0.)*.132+7.*noiseAmp));
    float crest=(1.-smoothstep(0.,7.+.01*trail,edge))*exp(-.0022*abs(bow));
    float wash=(1.-smoothstep(.35,1.,breakwater/(24.+trail*.092+4.*noiseAmp)))*exp(-.0033*trail)*smoothstep(-20.,15.,p.z);
    float wake=clamp((crest+wash)*smoothstep(-6.,7.,bow)*(.57+noiseAmp*.57),0.,1.);
    float shade=1.-.59*(1.-smoothstep(17.,47.,abs(hullX-7.)))*smoothstep(-317.,-288.,p.z)*(1.-smoothstep(-5.,30.,p.z));
    water=mix(water,vec3(.64,.84,.91)*night,max(wake,.22*waterDetail50.z*rough))*shade;
    if(shadowRoot.y<45.&&length(p.xz-shadowRoot.xz)<285.)
     water*=1.-.41*fighterShade(p,.0011,1.2)*(1.-smoothstep(18.,45.,shadowRoot.y));
    float glint=exp(-max(.0,p.z)*.009)*smoothstep(-10.,8.,p.z);
    float wavering=abs(hullX+5.+slope.x*31.+5.*(noise.b-.5));
    float track=exp(-wavering*.085)*glint*rough;
    water+=vec3(.115,.028,.011)*track+vec3(.09,.11,.14)*glint*rough*exp(-.21*abs(hullX-15.+18.*slope.y));
    water+=vec3(.058,.086,.14)*flash*(.58+.68*fresnel);
    gl_FragColor=vec4(mix(water,haze*(1.+2.18*flash),smoothstep(rough>.75?220.:2900.,rough>.75?4100.:13500.,d)),1.);
    #include <colorspace_fragment>
  }`,
    }),
    0,
    -18,
  )
  bind50(ocean.material,c)
  ocean.frustumCulled = false
  return {
    dome,
    light: sunVector,
    fog: scene.fog,
    flash,
    sunlit42,
    get wave() {
      return uniforms.sea.value
    },
    advance(cam, f, occlusion) {
      const time = f.t
      uniforms.shadowRoot.value.set(f.x, f.h, -f.z)
      uniforms.depthPass.value = occlusion.uniforms.depthPass.value
      uniforms.lightMatrix.value = occlusion.uniforms.lightMatrix.value
      // Distant cloud illumination, no strobing or hard cuts.
      flash.value = storm && !reduced ? stormFlash(time) : 0
      banks42.position.x=drift37(time,c.cross)
      banks42.position.z=drift37(time,(c.head||0)+shipKnots)
      banks42.userData.update42(time,dim?.8:1,false,flash.value)
      sky.material.color.setScalar(1 + 2.18 * flash.value)
      below42.set(f.x,0,-f.z)
      sunlit42.value.set(
        1 - dimming * cloudCover37(banks42,deck42,sunVector),
        1 - dimming * cloudCover37(banks42,uniforms.shadowRoot.value,sunVector),
        1 - dimming * cloudCover37(banks42,below42,sunVector),
      )
      sun.intensity = baseIntensity * sunlit42.value.x + flash.value * .97
      sky.position.copy(cam.position)
      ocean.position.x = cam.position.x
      ocean.position.z = cam.position.z
      uniforms.time.value = time
      advanceTide49(dome,time)
    },
    dispose() {
      alive = false
      fallback.dispose()
      source.dispose()
    },
  }
}
// Bake the static panel once at 2.5×. The frame loop composites one image
// instead of repainting each screw, bezel, safety marking and scale.
function instrumentFaces25(c) {
  const cv=document.createElement('canvas')
  cv.width=880
  cv.height=278
  const g=cv.getContext('2d')
  g.scale(2.5,2.5)
  g.translate(176,9)
  const night=c.time==='Night', dusk=c.time==='Dusk'
  const light=night?'#657f95':dusk?'#ad9378':'#a9b7c3'
  function ramp(y,h,colors) {
    const fill=g.createLinearGradient(0,y,0,y+h)
    colors.forEach((color,i)=>fill.addColorStop(i/(colors.length-1),color))
    return fill
  }
  function panel(x,y,w,h,r,fill) {
    g.fillStyle=fill
    g.beginPath()
    if (g.roundRect) g.roundRect(x,y,w,h,r)
    else g.rect(x,y,w,h)
    g.fill()
  }
  function disc(x,y,r,fill) {
    g.fillStyle=fill
    g.beginPath()
    g.arc(x,y,r,0,2*PI)
    g.fill()
  }
  const metal=ramp(0,89,[light,'#44525f','#182632','#10202b','#384753'])
  const glass=ramp(5,78,[night?'#14303b':'#203845','#04131b','#020d12','#06181a'])
  panel(-115,-8,230,103,9,ramp(-8,12,[light,'#263543','#080e13']))
  panel(-113,-4,226,98,6,'#060e16')
  // Light grazing across the top lip of the shield.
  panel(-106,-7,212,1.1,.5,dusk?'#ffdba4aa':'#d9edff81')
  for (const side of [-1,1]) {
    const x=side*139
    panel(x-24,11,48,79,4,metal)
    panel(x-23,13,46,76,3,'#111c27')
    panel(x-21,14,42,72,3,'#273540')
    panel(x-20,15,40,70,3,'#111c25')
    disc(x,42,20.5,'#070e15')
    disc(x,41,19.5,metal)
    disc(x,41,17.4,'#04111a')
    g.fillStyle='#d4e6f3'
    g.textAlign='center'
    g.font='bold 8px monospace'
    g.fillText(side<0?'LEVER':'SPOOL',x,21)
    g.save()
    g.translate(x,41)
    for(let j=0;j<=20;j++) {
      g.save()
      g.rotate((-135+j*13.5)*rad)
      g.fillStyle=j>17?'#ff995b':j<12?'#9bc9e1':'#79f1bc'
      g.fillRect(j%5?-.45:-.8,-16,j%5?.9:1.6,j%5?2.1:3.5)
      g.restore()
    }
    g.restore()
    disc(x,41,2.8,'#a9c5d9')
    panel(x-19,64,38,16,3,'#05090e')
  }
  for (const i of [-1,0,1]) {
    const x=i*76
    panel(x-37,0,74,91,6,metal)
    panel(x-36,2,72,87,5,'#101922')
    panel(x-33,4,66,81,4,'#43525d')
    panel(x-32,5,64,79,3,'#01090e')
    panel(x-31,7,62,74,2,glass)
    g.beginPath()
    g.moveTo(x-31,7);g.lineTo(x+31,7);g.lineTo(x+31,14);g.lineTo(x-31,30)
    g.closePath()
    g.fillStyle='#d0efff09'
    g.fill()
    for(let j=-2;j<=2;j++){
      const u=x+j*11
      panel(u-4,1,8,4,1.2,'#070e14')
      panel(u-3,1.5,6,2,1,'#668291')
      panel(u-4,84,8,4,1.1,'#071118')
      panel(u-3,84.5,6,2,1,'#415563')
    }
    for(const dx of [-33,33])for(const y of [5,84]){
      disc(x+dx,y,1.7,'#080e16')
      disc(x+dx,y,1.1,light)
      panel(x+dx-1,y-.3,2,.7,0,'#1d2c37')
    }
  }
  return cv
}

function dashboard(c) {
  const plate=instrumentFaces25(c)
  // Keep the centre open in portrait. A collimated flight-path marker and
  // deck-relative sink/glide scales sit on the combiner, with live attitude,
  // engine, airspeed and recovery-system indicators along the glare shield.
  const layer = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 3)
  cam.position.z = 1
  const surface = canvas(32, 32)
  surface.generateMipmaps = false
  surface.minFilter = T.LinearFilter
  mesh(
    layer,
    new T.PlaneGeometry(2, 2),
    new T.MeshBasicMaterial({
      map: surface,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  )
  const cv = surface.image,
    g = cv.getContext('2d')
  let last = -1,
    shape = ''
  function paint(f, w, h, fov, sight, tilt) {
    const id = w + 'x' + h
    if (shape === id && Math.abs(f.t - last) < 1 / 28) return
    last = f.t
    shape = id
    const scale = Math.min(1.90, Math.sqrt(900000 / (w * h)))
    if (
      cv.width !== Math.round(w * scale) ||
      cv.height !== Math.round(h * scale)
    ) {
      if (cv.width !== 32) surface.dispose()
      cv.width = Math.round(w * scale)
      cv.height = Math.round(h * scale)
    }
    g.setTransform(scale, 0, 0, scale, 0, 0)
    g.clearRect(0, 0, w, h)
    const mid = w / 2,
      s = Math.min(1.72, h / 413, w / 386),
      narrow = w < h
    const rim = h * (narrow ? 0.655 : 0.722),
      green = '#86ffbc',
      white = '#e3f4fd',
      yellow = '#ffd167'
    const frame = g.createLinearGradient(0, 0, w, 0)
    for (const [i, col] of [
      [0, '#0b141d'],
      [0.36, '#273944'],
      [0.6, '#24303b'],
      [1, '#0a111b'],
    ])
      frame.addColorStop(i, col)
    function line(x, y, u, v, c, px = 1) {
      g.strokeStyle = c
      g.lineWidth = px
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(u, v)
      g.stroke()
    }
    function label(text, x, y, size, col = green, align = 'center') {
      g.font = 'bold ' + size + 'px monospace'
      g.textAlign = align
      g.fillStyle = col
      g.fillText(text, x, y)
    }
    // Canopy bow with inner seal, latch rail, fasteners, and a faint reflection.
    for (const k of [-1, 1]) {
      const rail = (x) => mid + k * w * x
      g.beginPath()
      g.moveTo(rail(0.322), -8)
      g.bezierCurveTo(
        rail(0.47),
        h * 0.093,
        rail(0.472),
        h * 0.34,
        rail(0.49),
        rim + 18,
      )
      for (const [stroke, l] of [
        ['#070e15', 23],
        ['#788e9a', 17],
        ['#233440', 14],
        ['#111c27', 7],
      ]) {
        g.strokeStyle = stroke
        g.lineWidth = l * s
        g.stroke()
      }
      line(rail(0.265), h * 0.02, rail(0.364), h * 0.2, '#c9f1ff17', 4 * s)
      line(rail(0.266), h * 0.04, rail(0.372), h * 0.23, '#c9f1ff27', s)
    }
    g.save()
    g.translate(mid, rim)
    g.scale(s, s)
    // Shaped rather than rectangular combiner glass.
    const top = -Math.min(202, (rim - h * 0.19) / s)
    g.beginPath()
    for (const [x, y] of [
      [-100, 0],
      [-93, top + 20],
      [-73, top],
      [73, top],
      [93, top + 20],
      [100, 0],
    ])
      g.lineTo(x, y)
    g.fillStyle = '#065c6617'
    g.fill()
    g.lineWidth = 1.5
    g.strokeStyle = '#d6ffff77'
    g.stroke()
    g.save()
    g.clip()
    const focal = (h * 0.5) / Math.tan(fov * 0.5 * rad)
    const aimY = (h * 0.5 - rim) / s
    g.translate(0, aimY)
    g.lineJoin = 'round'
    g.shadowBlur = 2
    g.shadowColor = '#10272c'
    g.save()
    // Match the world horizon seen through the canopy. The FPM is already
    // projected in this camera basis, with screen Y pointing downwards.
    g.rotate(-f.roll * rad)
    for (const i of [-5, 0, 5]) {
      const y = Math.tan((f.attitude - 8.6 - i) * rad - tilt) * focal / s
      for (const k of [-1, 1])
        line(k * 34, y, k * (i === 0 ? 72 : 56), y, '#adffcfe6', 1.25)
      if (i) label(i, 67, y + 3, 10)
    }
    g.restore()
    const mark=flightMarker28(f,sight,tilt)
    const u=T.MathUtils.clamp(mark.x*focal/s,-60,60)
    const v=T.MathUtils.clamp(mark.y*focal/s,top-aimY+14,-aimY-25)
    g.strokeStyle = green
    g.lineWidth = 1.6
    g.beginPath()
    g.arc(u, v, 6.2, 0, 2 * PI)
    g.stroke()
    for (const k of [-1, 1]) line(u + k * 6, v, u + k * 17, v, green, 1.5)
    line(u, v - 6, u, v - 12, green, 1.5)
    g.restore()
    // Scale, limits and glide needle. The HUD reads metres above current deck.
    for (const k of [-1, 1]) {
      const x = 83 * k
      for (let i = -2; i <= 2; i++)
        line(x, -53 + i * 10, x - 4 * k, -53 + i * 10, green)
      const y =
        -53 +
        Math.max(
          -23,
          Math.min(
            23,
            k > 0
              ? (f.glideError || 0) * 2
              : ((f.airspeed ?? f.v) - 145) * -1.7,
          ),
        )
      line(x - 2 * k, y, x - 10 * k, y, yellow, 2.7)
    }
    for (const k of [-1, 1]) {
      line(k * 98, 0, k * 100, -51, '#162330', 7)
      line(k * 98, 0, k * 100, -51, '#b9d0db', 0.8)
    }
    g.restore()
    // Matte carbon coaming and three functional MFDs.
    g.fillStyle = frame
    g.beginPath()
    g.moveTo(-5, h)
    g.lineTo(-5, rim + 36 * s)
    g.lineTo(mid - 113 * s, rim)
    g.lineTo(mid + 113 * s, rim)
    g.lineTo(w + 5, rim + 36 * s)
    g.lineTo(w + 5, h)
    g.fill()
    line(mid - 110 * s, rim, mid + 110 * s, rim, '#748692', 2 * s)
    g.save()
    g.translate(mid, rim + (narrow ? 4 : 9) * s)
    g.scale(s, s)
    // Omit redundant side dials if a portrait thumb control covers them.
    // The centre displays still show indicated power and hook status.
    const hideLeft = narrow && rim+96*s>h-120 && mid-164*s<119
    const hideRight = narrow && rim+96*s>h-194 && mid+164*s>w-64
    g.save()
    if(hideLeft || hideRight){
      const left=hideLeft?-114:-176, right=hideRight?114:176
      g.beginPath()
      g.rect(left,-9,right-left,111)
      g.clip()
    }
    g.drawImage(plate,-176,-9,352,111)
    g.restore()
    // One physical lever, a separate engine spool gauge, and the warning
    // lamps. The lever moves ahead of the spool when power changes rapidly.
    for (const side of [-1,1]) {
      if(side<0?hideLeft:hideRight)continue
      const x=side*139
      const power=side<0?(f.throttle??f.power):f.power
      g.save()
      g.translate(x,41)
      g.rotate((-135+270*power*.01)*rad)
      line(0,2,0,-13,power>88?'#ffad69':white,1.6)
      g.restore()
      label(Math.round(power),x,54,10,power>88?yellow:white)
      const hot = f.stall || f.nearStall || f.crash
      const ready=side<0 ? f.gear>.99 : f.hook
      const hue=hot ? '#ff7263' : ready ? '#77ecc0' : '#ffbc62'
      g.fillStyle=hot ? '#7b241d' : ready ? '#0c4135' : '#654325'
      g.fillRect(x-18,65,36,14)
      label(hot ? (side<0?'STALL':'WARN') : side<0?'GEAR':'HOOK',x,76,10,hue)
      line(x-13,64,x+13,64,hue,1.3)
    }
    label('KT', -76, 20, 12)
    label(Math.round(f.airspeed ?? f.v), -76, 43, 23, f.nearStall ? '#ff9e67' : white)
    label('FT/MIN', -76, 58, 11)
    label(Math.round(f.vs * 196.85), -76, 74, 14, f.vs < -6 ? yellow : green)
    label('DECK FT', 76, 20, 12)
    label(
      Math.round((f.h - deckHeight(f.t, f.z, c, f.x)) * 3.28),
      76,
      43,
      21,
      white,
    )
    label('POWER', 76, 58, 11)
    label(Math.round(f.power) + '%', 76, 74, 16, f.power>88 ? yellow : green)
    label(
      f.wire ? 'WIRE ' + f.wire : f.hook ? 'HOOK DN' : 'HOOK UP',
      0,
      19,
      11,
      f.hook ? green : yellow,
    )
    g.beginPath()
    g.arc(0, 43, 20, 0, 2 * PI)
    g.save()
    g.clip()
    g.translate(0, 43)
    g.rotate(-f.roll * rad)
    g.fillStyle = '#126f94'
    g.fillRect(-22, -22, 44, 44)
    g.fillStyle = '#755c44'
    g.fillRect(-22, Math.min(16, f.attitude * 1.6), 44, 57)
    line(-23, f.attitude * 1.6, 23, f.attitude * 1.6, white,1.5)
    for(const dy of [-16,-8,8,16]){
      const y=f.attitude*1.6+dy, len=Math.abs(dy)>9 ? 7 : 4
      line(-len,y,len,y,'#ecfbffaf',1.1)
    }
    g.restore()
    g.beginPath()
    g.arc(0,43,20,0,2*PI)
    g.strokeStyle='#829dac'
    g.lineWidth=1.15
    g.stroke()
    line(-13, 43, -4, 43, yellow, 2)
    line(4, 43, 13, 43, yellow, 2)
    line(0, 40, 0, 46, yellow, 1.6)
    label('AOA ' + Math.round(f.alpha ?? f.attitude + 3), 0, 77, 11)
    // Lower avionics and engine tapes remain under the main displays.
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const u = sign * (57 + 21 * i)
        g.fillStyle = '#07121b'
        g.fillRect(u - 9, 95, 18, 55)
        g.fillStyle = '#273c4a'
        g.fillRect(u - 7, 99, 14, 9)
        g.fillStyle = i === 2 && f.hook ? '#ffb72c' : '#97b2c0'
        g.fillRect(u - 3, 101, 6, 4)
        g.beginPath()
        g.arc(u, 127, 6, 0, PI * 2)
        g.fillStyle = '#304755'
        g.fill()
        line(u, 127, u, 119, '#b2c3c9', 1.5)
      }
      g.fillStyle = '#06101a'
      g.fillRect(sign * 24 - 20, 95, 40, 68)
      label(sign < 0 ? 'N1' : 'N2', sign * 24, 108, 9, white)
      for (let i = 0; i < 10; i++) {
        g.fillStyle =
          i * 10 < f.power ? (i > 8 ? yellow : '#68d69e') : '#25465a'
        g.fillRect(sign * 24 - 9, 151 - i * 4.2, 18, 2.8)
      }
    }
    g.restore()
    surface.needsUpdate = true
  }
  return { paint, layer, cam }
}

// Tire spin-up haze originates at the contact point on the moving deck and
// disperses into the airflow independently of the arrested aircraft.
function touchdownVapor(scene, halo, c) {
  const wet = c.wet || c.vis === 'Storm'
  const plumes = [-1, 1].map(() => {
    const mat = new T.SpriteMaterial({
      map: halo,
      depthWrite: false,
      color: c.time === 'Night' ? 0x91acc4 : 0xd9e6e8,
    })
    const sprite = new T.Sprite(mat)
    sprite.visible = false
    scene.add(sprite)
    return sprite
  })
  let t,
    originX = 0,
    originZ = 0
  return (f) => {
    const age = f.t - f.touch
    const active = !f.impact && f.touch != null && age >= 0 && age < 1.35
    for (const puff of plumes) puff.visible = active
    if (!active) return
    if (t !== f.touch) {
      t = f.touch
      originX = f.x
      originZ = f.z
    }
    for (let i = 0; i < 2; i++) {
      const puff = plumes[i]
      const x =
        originX + (2 * i - 1) * (1.58 + age * 0.8) + (f.wind || 0) * age * 0.29
      const z = originZ - age * 10
      puff.position.set(x, 0.38 + age * 1.54 + deckHeight(f.t, z, c, x), -z)
      puff.scale.set(2.21 + age * 6.5, 1.52 + age * 4.3, 1)
      puff.material.opacity = (wet ? 0.83 : 0.67) * (1 - age / 1.35) ** 2
    }
  }
}
// Glance a few degrees across a wind crab to retain the deck on narrow
// screens. Release smoothly once aligned on deck or turning away.
// Project deck-relative velocity through the camera basis. Using an
// actual dot product avoids a discontinuity at ±180° and works when
// flying away from the ship. Roll applies to the ladder and the vector.
export function flightMarker28(f,sight,tilt=0){
  const vx=f.vx||0, vz=f.vz??(f.v-24)*.51444, vy=f.vs||0
  const sx=Math.sin(sight),cx=Math.cos(sight)
  const pitch=(f.attitude-8.6)*rad-tilt, bank=f.roll*rad
  const right=vx*cx-vz*sx, ahead=vx*sx+vz*cx
  const up=vy*Math.cos(pitch)-ahead*Math.sin(pitch)
  const depth=Math.max(.25,ahead*Math.cos(pitch)+vy*Math.sin(pitch))
  return {x:(right*Math.cos(bank)-up*Math.sin(bank))/depth,
    y:-(right*Math.sin(bank)+up*Math.cos(bank))/depth}
}
export function carrierSight(f, narrow = false, seat = false) {
  const yaw = -f.heading * rad,
    aim = Math.atan2(f.x, Math.max(20, 70 - f.z))
  if (f.directBank || f.impact) return yaw
  // Offset only the wind crab. Re-aiming at the deck on every change
  // of heading used to hide up to 91% of a turn and then snap back
  // when the bank assist disengaged, even reversing the visible motion.
  const delta = T.MathUtils.clamp(aim + (f.crab ?? 0) * rad, -0.169, 0.169)
  const glance =
    T.MathUtils.smoothstep(-f.z + 66, 0, 127) *
    (1 - T.MathUtils.smoothstep(Math.abs(yaw), 0.23, 0.59))
  return yaw + delta * glance * (narrow ? 0.91 : seat ? 0.8 : 0.63)
}
export function makeCarrierView(engine, c, preset='auto') {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(39, 1, 0.65, 26000)
  const ocean = seaAndSky(scene, c, engine.capabilities.maxTextureSize)
  const halo = canvas(64, 64, (g) => {
    const gradient = g.createRadialGradient(32, 32, 0.5, 32, 32, 32)
    gradient.addColorStop(0, 'white')
    gradient.addColorStop(0.2, '#ffffff90')
    gradient.addColorStop(0.45, '#ffffff28')
    gradient.addColorStop(1, '#ffffff00')
    g.fillStyle = gradient
    g.fillRect(0, 0, 64, 64)
  })
  const { jet, hook, glows, body, canopy, hinges } = fighter(scene, halo, c)
  const carrier = flightDeck(scene, jet, halo, c)
  const animateRig = fighterRig(body, hinges)
  const occlusion = fighterOcclusion(engine, jet, body, canopy, ocean.light)
  const finish = navalFinish(
    body,
    canopy,
    carrier.deck,
    ocean,
    occlusion,
    c,
    carrier.structure,
    engine.capabilities.maxTextureSize, preset,
  )
  const storm = c.vis === 'Storm'
  const rain = storm ? squall(c) : null
  const exhaust = enginePlumes(jet, c.time === 'Night',c)
  const beacon = [-1, 1].map((side) => {
    const b = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        color: side < 0 ? 0xff1f17 : 0x2fff99,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    b.position.set(side * 6.45, 2.19, 3.14)
    jet.add(b)
    return b
  })
  const contact = touchdownVapor(scene, halo, c)
  let panel, fx
  function draw(
    f,
    view = 0,
    orbit = 0,
    lift = 0,
    w = engine.domElement.width,
    h = engine.domElement.height,
    composite,
  ) {
    const aspect = w / h,
      narrow = aspect < 1,
      x = f.x,
      z = -f.z,
      y = f.h - (f.hullDrop || 0)
    const yaw = -f.heading * rad,
      pitch = f.attitude * rad
    const seat = view === 1 && !f.impact
    jet.position.set(x, y, z)
    jet.rotation.set(pitch, yaw, -f.roll * rad, 'YXZ')
    jet.visible = !seat
    animateRig(f)
    hook.rotation.x = f.hook ? 0.55 - pitch : -0.08
    for (const glow of glows) {
      const thrust=fighterPower42(f,c,Math.sign(glow.position.x))
      glow.visible=thrust>=0
      const { power, reheat: heat } = engineEnvelope(thrust*100, f.t)
      glow.material.color.setRGB(1,.19+.21*heat,.046+.23*heat)
      glow.scale.setScalar(0.91 + power * 0.49 + heat * 1.14)
      glow.material.opacity =
        (0.035 + 0.18 * power * power + 0.15 * heat) * (storm ? 1.07 : 1)
    }
    for (const b of beacon) {
      const phase=f.t%1.24,flash=phase<.053||(phase>.145&&phase<.203)
      b.material.color.setHex(flash?0xeefaff:b.position.x<0?0xff2413:0x32ff94)
      b.scale.setScalar(flash?1.45:storm?1.14:.58)
      b.material.opacity=flash?.93:storm?.73:.39
    }
    exhaust(f)
    contact(f)
    carrier.update(f, engine.domElement.height)
    camera.near = 0.42
    camera.aspect = aspect
    const sight = carrierSight(f, narrow, seat)
    const azimuth = orbit + sight
    if (seat) {
      camera.position
        .set(0, 3.08, -5.23)
        .applyQuaternion(jet.quaternion)
        .add(jet.position)
      camera.rotation.set(
        pitch - 8.6 * rad - lift,
        sight - orbit,
        -f.roll * rad,
        'YXZ',
      )
      camera.fov = narrow ? 48 : 34
    } else if (view === 2 && !f.impact) {
      camera.position.set(16 + orbit * 14, 23 + lift * 49, -116)
      trackTower(camera.position, jet.position, 3650)
      const range = Math.max(1, camera.position.distanceTo(jet.position))
      camera.fov =
        (2 * Math.atan(Math.max(narrow ? 23 : 14, 0.025 * range) / range)) / rad
      camera.lookAt(x, y + 2, z - 1)
    } else {
      const bankRoom=T.MathUtils.smoothstep(Math.abs(f.roll),16,52)
      const distance = narrow ? Math.max(34, 18.5 / aspect) : 26+6.4*bankRoom
      camera.fov = narrow ? 48 : 37
      camera.position.set(
        x + Math.sin(azimuth) * distance,
        Math.max(
          y + 3.33,
          y + 2.77 + distance * ((narrow ? 0.217 : 0.209) + lift),
        ),
        z + Math.cos(azimuth) * distance,
      )
      camera.lookAt(x, y + 1.9 + distance * (narrow ? 0.15 : 0.112) - bankRoom*(narrow?.65:1.35), z)
      camera.rotation.z -= f.roll * 0.12 * rad
    }
    camera.updateProjectionMatrix()
    occlusion.refresh(f.t, seat)
    ocean.advance(camera, f, occlusion)
    finish.update(f)
    if (f.impact && !fx) fx = impactFX(scene, halo, jet)
    if (fx) fx(f, x, y, z)
    const clear = engine.autoClear
    try {
      engine.setRenderTarget(composite?.target??null)
      engine.autoClear = true
      engine.render(scene, camera)
      if(composite){
        engine.setRenderTarget(null)
        composite.present()
      }
      if (rain && !f.impact)
        rain.draw(engine, f, aspect, seat, ocean.flash.value)
      if (seat && Math.abs(orbit) < 0.09 && Math.abs(lift) < 0.13) {
        panel ??= dashboard(c)
        panel.paint(f, w, h, camera.fov, orbit - sight, lift)
        engine.autoClear = false
        engine.render(panel.layer, panel.cam)
      }
    } finally {
      if(composite&&engine.getRenderTarget()===composite.target)engine.setRenderTarget(null)
      engine.autoClear = clear
    }
  }
  function dispose() {
    ocean.dispose()
    occlusion.dispose()
    finish.dispose()
    const used = new Set([halo])
    for (const root of [scene, panel?.layer, rain?.layer])
      root?.traverse((o) => {
        if (o.geometry && !o.isSprite) used.add(o.geometry)
        if (o.material) {
          used.add(o.material)
          if (o.material.map) used.add(o.material.map)
        }
      })
    for (const obj of used) obj.dispose()
  }
  return { draw, dispose }
}

export {fighter as fighterModel51, fighterRig as rig51}
