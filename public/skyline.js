import {finish53} from './finish50.js'
import { landRaster44 } from './ground37.js'
import { region28, drawLanes28 } from './district28.js'
import { prepareDistrict28 } from './surface15.js'
import { urbanPlanner, kitShape, siteDesign26, siteModel26 } from './architecture25.js'
import { cityKit, localModel, regionalSlot, parcelKey } from './district23.js'
import { farmland, terrainSource, cityPlates24, terraces25, scrub26, sheet45, incoming45, parcelImage27, usesParcels27, prepareParcels27 } from './surface15.js'
import * as T from './three.js'
import {streets49} from './surface49.js'
import {airportLight37} from './daylight37.js'
import {materialMap42} from './material42.js'
import {glazing42} from './erosion42.js'
import {close41,plates45,bakedPlates52,bindPlates52} from './facades41.js'
import {registerDetails} from './collision41.js'
import { random } from './flight.js'

// Buildings share a small kit of stepped footprints. Each ring is defined
// inside its collision envelope, with a separate roof section for eaves,
// terraces, parapets, courtyards and the two slopes of a pitched roof.
const rect = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
]
const cut = [
  [-0.74, -1],
  [0.74, -1],
  [1, -0.74],
  [1, 0.74],
  [0.74, 1],
  [-0.74, 1],
  [-1, 0.74],
  [-1, -0.74],
]
const court = [
  [-1, -1],
  [1, -1],
  [1, 0.04],
  [-0.08, 0.04],
  [-0.08, 1],
  [-1, 1],
]
function building(rings, type, plan = rect) {
  const p = [],
    uv = []
  function point(i, j, roof) {
    const [h, a, b = a, dx = 0, dz = 0] = rings[j],
      [x, z] = plan[i % plan.length]
    p.push(x * a * 0.5 + dx, h - 0.5, z * b * 0.5 + dz)
    uv.push(roof ? 1 : 0, type)
  }
  for (let j = 1; j < rings.length; j++) {
    const [h, a, b = a] = rings[j],
      lo = rings[j - 1][0]
    // A flat rectangular cap needs only two triangles. Other outlines
    // retain their fan to close stepped and sloped roofs around the ridge.
    if (plan === rect && h === lo && a === 0 && b === 0) {
      for (const i of [0, 3, 2, 0, 2, 1]) point(i, j - 1, true)
      continue
    }
    for (let i = 0; i < plan.length; i++) {
      const lid =
        h === lo ||
        (type === 5 && j >= 2 && (i % 2 === 0 || (b === 0 && a < 0.76))) ||
        (type === 6 && j >= 2) ||
        ((type === 4 || type === 2) && b === 0 && (i % 2 === 0 || a < 0.85))
      if (a || b) {
        point(i, j - 1, lid)
        point(i, j, lid)
        point(i + 1, j, lid)
      }
      point(i, j - 1, lid)
      point(i + 1, j, lid)
      point(i + 1, j - 1, lid)
    }
  }
  // When a setback shares an edge with the floor below, the closing
  // triangle is a line. On a distant subpixel step that can rasterize one
  // fragment with an undefined normal, spreading a black spot through AA.
  // Cull these faces on the reusable template, before building instances.
  let count = 0
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i + 3] - p[i],
      ay = p[i + 4] - p[i + 1],
      az = p[i + 5] - p[i + 2]
    const bx = p[i + 6] - p[i],
      by = p[i + 7] - p[i + 1],
      bz = p[i + 8] - p[i + 2]
    const area =
      Math.abs(ay * bz - az * by) +
      Math.abs(az * bx - ax * bz) +
      Math.abs(ax * by - ay * bx)
    if (area < 1e-9) continue
    if (count * 9 !== i) {
      p.copyWithin(9 * count, i, i + 9)
      uv.copyWithin(6 * count, (i / 9) * 6, (i / 9) * 6 + 6)
    }
    count++
  }
  p.length = count * 9
  uv.length = count * 6
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

// Join wings before instancing so extra rooflines do not add draw calls.
function compoundShape(parts) {
  const geometry = T.mergeGeometries(parts)
  parts.forEach((part) => part.dispose())
  return geometry
}

const alpine = new Set(['ZRH', 'INN', 'PBH', 'KTM', 'SEA', 'LHR', 'CDG'])
const tropical = new Set([
  'COK',
  'GOI',
  'DPS',
  'GIB',
  'SXM',
  'FNC',
  'MLE',
  'CPT',
])
const desert = new Set(['DXB', 'DOH', 'IXL', 'JAI', 'AMD'])
const dense = new Set(['SIN', 'HKG', 'BOM', 'HND', 'JFK', 'BKK', 'BLR'])
const indianCoast = new Set(['BOM', 'MAA', 'COK', 'GOI', 'CCU'])
// Facade, slab and roof materials are sampled in metres. Rooms stay at
// human scale on buildings of very different heights. Filter subpixel rows
// into an average tint so distant windows don't flicker in a banking turn.

function elevation(material, name) {
  const source = typeof name === 'string' ? terrainSource(name) : name
  const pixel = document.createElement('canvas')
  pixel.width = pixel.height = 1
  const map = new T.CanvasTexture(pixel)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 2
  let active = true
  source.then((img) => {
    if (!img || !active) return
    // Immutable GL storage must be released before changing texture dimensions.
    map.dispose()
    map.image = img
    map.needsUpdate = true
  })
  material.addEventListener('dispose', () => {
    active = false
    map.dispose()
  })
  return map
}
export function facade(c, detailed = false, sky = null, source52=c) {
  const id = c.a.id,
    night = c.time === 'Night',
    warm = /Dusk|Dawn/.test(c.time)
  const mat = night ? new T.MeshBasicMaterial() :
    (c.hudson || detailed) && c.erosion42!==false ? new T.MeshStandardMaterial({roughness:.73,metalness:0}) :
    new T.MeshLambertMaterial()
  const kit = cityKit(id)
  const styles = kit.roofs.map((col) => new T.Color(col))
  const maps =
    detailed &&
    !night &&
    typeof Image !== 'undefined' &&
    typeof document !== 'undefined'
      ? [
          elevation(mat, 'flats14'),
          elevation(mat, 'tower14'),
          elevation(mat, 'masonry15'),
          elevation(mat, 'fronts18'),
          elevation(mat, terraces25()),
        ]
      : null
  if (maps) mat.defines = { FA_ELEVATIONS: 1 }
  // Only the plate for this light condition is resident. The blank
  // transparent fallback preserves the procedural shader during a cold
  // load, or when playing a new location from an old offline cache.
  const streetscape = (detailed || c.sector === 1) &&
    typeof Image !== 'undefined' && typeof document !== 'undefined'
    ? elevation(mat,cityPlates24(night)) : null
  if (streetscape) mat.defines = {...mat.defines, FA_CITY21: 1}
  if (sky) mat.defines = {...mat.defines, SKY41: 1}
  if (c.sector===1 && !detailed) mat.defines = {...mat.defines, FA_ROUTE42:1}
  const atlas=materialMap42('facade')
  const fronts45=plates45(source52)
  if(fronts45)mat.defines={...mat.defines,FA_PLATES45:1}
  if (atlas) mat.defines = {...mat.defines, FA_MATERIAL42:1}
  mat.onBeforeCompile = (shader) => {
    if (sky) shader.uniforms.sky41 = {value:sky}
    if (atlas) shader.uniforms.materials42 = {value:atlas}
    bindPlates52(shader,fronts45)
    if (streetscape) shader.uniforms.faPlate = { value: streetscape }
    if (maps) {
      shader.uniforms.faResidential = { value: maps[0] }
      shader.uniforms.faOffice = { value: maps[1] }
      shader.uniforms.faMasonry = { value: maps[2] }
      shader.uniforms.faFronts = { value: maps[3] }
      shader.uniforms.faRoofSurvey = { value: maps[4] }
    }
    shader.uniforms.faSun = {
      value: new T.Vector3(...airportLight37(c).direction),
    }
    shader.uniforms.faRoof = { value: styles }
    // Region-dependent structural grid and glazing percentage. Reuse the
    // original city atlas and GPU sampler, including the day/night variants.
    const timber = kit.region === 'alpine' || kit.region === 'highland'
    const glazed = kit.region === 'gulf' || kit.region === 'strait' || kit.region === 'harbour'
    shader.uniforms.faBays = {value:new T.Vector3(
      (timber ? 23.4 : glazed ? 30.3 : 25.1) + kit.mix * 5,
      timber ? 34.8 : 36.7 + kit.mix * 3.2,
      timber ? 0.85 : glazed ? 0.44 : 0.64,
    )}
    shader.uniforms.faRegion = {
      value: new T.Vector4(
        alpine.has(id) ? 1 : 0,
        desert.has(id) ? 1 : 0,
        ['HND', 'SEA', 'LAX', 'SFO'].includes(id) ? 1 : 0,
        indianCoast.has(id) ? 1 : 0,
      ),
    }
    shader.uniforms.faLight = { value: night ? 1 : warm ? 0.36 : 0 }
    shader.uniforms.faReflect = {
      value: new T.Color(
        night
          ? 0x284565
          : warm
            ? 0xe79861
            : desert.has(id)
              ? 0x8fc7cd
              : id === 'HND'
                ? 0xabc7dc
                : id === 'BOM'
                  ? 0xbae1dc
                  : 0x98cede,
      ),
    }
    shader.vertexShader =
      'varying vec4 faPoint;varying vec4 faWall;varying vec2 faSpec;varying vec3 reflected42;varying vec3 faSize;varying vec3 frame42;uniform vec3 faSun;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      #ifdef USE_INSTANCING
       vec3 dimensions = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));

       // A single dot product aliases the regularly spaced lots near the
       // airfield. Shuffle each parcel independently, including shared rows.
       vec2 lot22=floor(instanceMatrix[3].xz*3.+.5);
       vec3 key22=fract(vec3(lot22.xyx)*vec3(.1031,.11369,.13787));
       key22+=dot(key22,key22.yzx+17.17);
       float seed=fract((key22.x+key22.y)*key22.z);
       float style26=uv.y;
       if(style26>31.) {
         // Continuous variation in terrace height, recess and footprint.
         // y + a*y*(1-y) keeps both the base and roof fixed and is
         // strictly increasing for |a| < 1. Shared corners stay watertight.
         float rise26=position.y+.5;
         transformed.y+=(.98*seed-.49)*rise26*(1.-rise26);
         transformed.xz*=vec2(.83)+.17*fract(vec2(seed*113.73,seed*27.17));
         style26-=32.;
       }
       vec3 localMetres=(transformed+vec3(0.,.5,0.))*dimensions;
       faPoint=vec4(localMetres,seed);faSize=dimensions.xzy;
       faWall=vec4(uv.x,style26,(abs(normal.z)>.5?localMetres.x:localMetres.z),transformed.y+.5);
       if(dimensions.x==9.&&dimensions.y==106.)faWall.y=8.;
       vec3 nrm=normalize(mat3(instanceMatrix)*(normal/(dimensions*dimensions))+vec3(0.,1.e-12,0.));
       vec2 tangent=normalize(vec2(normal.z,-normal.x)*dimensions.xz+vec2(1.e-6));
       faWall.z=dot(tangent,localMetres.xz);
       frame42=vec3(nrm.xz,dot(abs(tangent),dimensions.xz));
       vec3 posView=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      #else
       vec3 nrm=normal;
       frame42=vec3(nrm.xz,0.);
       vec3 posView=(modelMatrix*vec4(position,1.)).xyz;
       faPoint=vec4(position,uv.y);faSize=vec3(0.,0.,uv.x);
       faWall=vec4(step(.6,normal.y),2.,dot(position.xz,vec2(normal.z,-normal.x)),.64);
      #endif
      vec3 eye=normalize(posView-cameraPosition);
      vec3 reflectDir=reflect(eye,nrm);
      // Interpolate the unnormalized reflected vector. A vertex-normalized
      // direction bends broad concourse glazing at the triangle diagonal.
      reflected42=reflect(posView-cameraPosition,nrm);
      faSpec=vec2(pow(1.-clamp(abs(dot(-eye,nrm)),0.,1.),3.),dot(reflectDir,faSun));
      `,
      )
    shader.fragmentShader =
      `varying vec4 faPoint;
      varying vec4 faWall;varying vec2 faSpec;varying vec3 reflected42;varying vec3 faSize;varying vec3 frame42;
      #ifdef FA_ELEVATIONS
      uniform sampler2D faResidential;
      uniform sampler2D faOffice;
      uniform sampler2D faMasonry;
      uniform sampler2D faFronts;
      uniform sampler2D faRoofSurvey;
      #endif
      #ifdef FA_CITY21
      uniform sampler2D faPlate;
      #endif
      uniform vec3 faRoof[4];
      uniform vec3 faBays;
      uniform vec4 faRegion;
      uniform vec3 faReflect;
      uniform float faLight;
      float faHash(vec2 p) {
        vec3 t=fract(vec3(p.xyx)*vec3(.1031,.1099,.13787));
        t+=dot(t,t.yzx+19.19);
        return fract((t.x+t.y)*t.z);
      }
      ${close41}
      ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec3 faMirror=normalize(reflected42);
      vec3 skin=diffuseColor.rgb;
      float seed=faPoint.w;
      float family=faWall.y;
      vec2 plane=vec2(faWall.z,faPoint.y-faSize.z);
      float glass=float(abs(family-1.)<.1);
      float shed=float(abs(family-2.)<.1);
      vec2 pixel52=fwidth(mix(plane,faPoint.xz,faWall.x));
      #ifdef FA_PLATES45
        float fade52=1.-smoothstep(1420.,3020.,1./max(.000001,gl_FragCoord.w));
      #endif
      #ifdef FA_CITY21
      // A facade tile spans ten structural bays and twelve storeys. Filter
      // the unwrapped coordinates, so the atlas boundary cannot flash on a bank.
      float gl21=glass;
      float pit21=step(3.9,family)*step(family,6.1);
      float district21=fract(seed*29.937);
      // Small blocks have their own window rhythm and alternate mullion scale.
      // Vary bays by physical property rather than repeating the same decal.
      float pier25=fract(seed*91.693);
      float slate21=fract(seed*11.733);
      // Mix commercial stock into mid-rise districts. Adjacent wings of a
      // compound can have different facades without another texture sample.
      float office22=step(faBays.z,district21)*step(14.,faSize.z);
      float cl21=mix(8.*office22,12.,gl21);
      float choice21=cl21+floor(fract(slate21+.307*family)*(cl21>0.?4.:8.));
      // Browser textures and pre-scaled ImageBitmaps both load flipped vertically.
      vec2 origin21=vec2(mod(choice21,4.),3.-floor(choice21*.25));
      vec2 wall21=plane/vec2(faBays.x+6.*district21-4.*gl21,faBays.y+6.6*gl21);
      wall21.x*=.73+.56*pier25;
      wall21.y*=.93+.14*fract(seed*12.91);
      wall21+=vec2(fract(seed*13.4),floor(seed*11.)/12.);
      vec2 gx21=dFdx(wall21)*.25,gy21=dFdy(wall21)*.25;
      // Protect atlas boundaries when mip footprints cover several floors.
      // Filtering at a fixed .011 inset bled sky-lit offices into dark housing.
      float pixel24=max(length(gx21),length(gy21));
      float border24=clamp(pixel24*1.7,.011,.35);
      vec2 coord21=(origin21+clamp(fract(wall21),border24,1.-border24))*.25;
      float lodLimit24=min(1.,.054/max(.00001,pixel24));
      vec4 block21=textureGrad(faPlate,coord21,gx21*lodLimit24,gy21*lodLimit24);
      float distance21=1./max(.000001,gl_FragCoord.w);
      float lower21=smoothstep(.045,.51,faWall.w);
      float illumination21=1.-.76*faLight;
      // Preserve a readable district colour even after the window grid
      // falls below one pixel. Midtone lift gives white plaster a different
      // distant value from shadowed brick and tinted curtain walls.
      vec3 stain22=skin*1.15+vec3(.26);
      vec3 coat22=block21.rgb*(.91+.55*stain22)+skin*(.114+.21*district21);
      coat22=mix(coat22,block21.rgb*(.58+.76*stain22)+skin*.061,gl21);
      vec3 colour21=mix(coat22,block21.rgb*(.66+.75*district21),faLight);
      // Soft ambient occlusion on lower floors, light from the sky on
      // roof terraces and cool reflections on the sunward curtain walls.
      float sheen21=clamp(faSpec.y,0.,1.);
      float sparkle21=pow(sheen21,42.);
      vec3 far21=colour21*(.58+.57*lower21)*(.84+.30*district21);
      far21+=faReflect*(.068+.193*gl21)*(.34+faSpec.x)*illumination21;
      far21+=vec3(.80,.67,.4)*sparkle21*(.18+.73*gl21)*(1.-faLight);
      float slit21=1.-smoothstep(.5,1.43,abs(plane.x+(district21-.5)*faSize.x*.48));
      far21*=1.-slit21*step(.46,slate21)*.42;
      // Broad service floors, sunshades and lift cores are still distinct
      // after the fine mullions merge. Anti-alias in metres to avoid shimmer.
      float rise22=faWall.w;
      float belt22=abs(rise22-(.49+.405*slate21));
      float width22=min(.21,.5*fwidth(rise22));
      float service22=1.-smoothstep(max(0.,.033-width22),.051+width22,belt22);
      float tall22=step(28.,faSize.z);
      float pale22=step(.36,fract(seed*41.53));
      float rail22=service22*tall22*(1.-smoothstep(.035,.19,width22));
      vec3 beltColour22=mix(vec3(.038,.057,.075),skin*.82,pale22);
      far21=mix(far21,beltColour22*(1.-.945*faLight),rail22*.78);
      float strip22=step(.74,district21)*step(11.,faSize.z);
      float widthCore22=clamp(.31*fwidth(plane.x),.24,3.3);
      float flank22=abs(plane.x-(slate21-.5)*faSize.x*.7);
      float core22=1.-smoothstep(2.1-widthCore22,2.5+widthCore22,flank22);
      far21=mix(far21,skin*(.93-.91*faLight),strip22*core22*.73);
      // At skyline distance use low frequency structure instead of tiny bright
      // windows. Occupied floors pick up warm light. Roofs see the cool sky.
      float band24=abs(fract(wall21.y*2.+slate21)-.5);
      float edge24=clamp(1.4*fwidth(wall21.y),.022,.24);
      float tenant24=1.-smoothstep(.16-edge24,.19+edge24,band24);
      float crown24=1.-smoothstep(1.2,3.6+widthCore22,abs(plane.y+1.8));
      float bevel24=1.-smoothstep(1.1,2.55+widthCore22,abs(abs(plane.x)-faSize.x*.43));
      float skyline24=smoothstep(8.,46.,faSize.z);
      float hue24=fract(seed*31.166);
      float view24=clamp(.5+.5*faMirror.x-.18*faMirror.z,0.,1.);
      if(faLight>.85){
        vec3 cityHue24=mix(vec3(1.,.53,.235),vec3(.54,.81,1.),smoothstep(.47,.88,hue24));
        float occupied24=step(.32,fract(seed*78.1));
        float active24=tenant24*mix(.12,1.,occupied24);
        // Window glow, district light falloff and restrained lift-core outlines.
        far21*=.53+.8*active24+.21*view24;
        far21+=vec3(.008,.016,.030)*(.29+.87*lower21)*(.29+.87*view24);
        float marker24=step(.61,fract(seed*51.64))*skyline24;
        float wire24=marker24*(.92*crown24+.38*bevel24*gl21);
        far21+=cityHue24*(.031*active24*skyline24+.22*wire24);
        float shop24=(1.-smoothstep(2.,7.,faPoint.y))*occupied24;
        far21+=vec3(.078,.037,.013)*shop24;
      } else {
        // Side-specific reflections, shade under the eaves and a staggered
        // parapet line give the distant blocks depth through a banking turn.
        far21*=.87+.19*view24+.085*tenant24-.065*crown24;
        far21+=faReflect*(.028+.13*gl21)*smoothstep(.2,1.,view24)*lower21;
        far21+=vec3(.105,.10,.083)*bevel24*skyline24*sheen21;
        // On reflective bays the far side of the street hides the horizon.
        // Panes higher up see progressively more sky. Soft transitions keep
        // reflections stable when there are fewer pixels than storeys.
        float pane26=smoothstep(.005,.055,block21.b-block21.r);
        float angle26=faMirror.y+.29*rise22+.104*faMirror.x-.16*faMirror.z;
        float horizon26=smoothstep(-.21,.12,angle26-.14-.16*slate21);
        float cool26=step(.56,hue24);
        vec3 reflection26=mix(vec3(.051,.064,.071),faReflect*vec3(.63,.82,1.03),horizon26);
        reflection26*=mix(vec3(1.12,1.,.87),vec3(.82,1.,.98),cool26);
        float glaze26=pane26*(.095+.33*gl21)*(.34+.61*faSpec.x+.37*lower21);
        far21=mix(far21,reflection26*(.42+1.53*block21.g),glaze26);
        far21*=1.-.10*(1.-smoothstep(0.,7.,faPoint.y));
      }
      vec3 roof21=faRoof[int(clamp(floor(district21*4.),0.,3.))]*(.68+.47*slate21);
      roof21=mix(roof21,vec3(.15,.19,.22),gl21*.44)*(1.-.945*faLight);
      vec2 capUV25=faPoint.xz/max(faSize.xy,vec2(1.));
      float terrace25=step(.43,fract(seed*19.21))*(1.-smoothstep(.27,.46,length(capUV25-vec2(.16,-.14))));
      roof21*=1.+.26*terrace25-.13*view24;
      float store25=1.-smoothstep(2.,5.6,faPoint.y);
      float shop25=step(.51,pier25)*store25;
      vec3 awning25=mix(vec3(.08,.18,.19),vec3(.36,.11,.045),step(.75,pier25));
      far21=mix(far21,awning25,shop25*.55*(1.-faLight));
      far21=mix(far21,roof21,faWall.x);
      // Balcony apartments (family 9) also use the atlas on remote blocks.
      float normal21=1.-max(shed,step(6.9,family)-float(abs(family-9.)<.1));
      float coverage21=block21.a*normal21;
      // Skip near-field relief, weathering and roof samplers once they
      // contribute no more than a fraction of a pixel. No mesh swap.
      if(distance21>1150. && coverage21>.999){
        diffuseColor.rgb=far21;
      }else{
      #endif
      float gallery=float(abs(family-9.)<.1);
      float balcony=max(gallery,float(abs(family-3.)<.1));
      float slat=fract(seed*4.81);
      float pigment=fract(seed*37.177);
      float rows=fract(seed*27.3);
      float tall=smoothstep(23.,48.,faSize.z);
      float home=step(3.9,family)*step(family,6.1);
      float barn=float(abs(family-5.)<.1);
      float villa=float(abs(family-6.)<.1);
      // Pitched houses have continuous eaves at the top of the last room.
      // Use the eaves, rather than the ridge of the roof, as storey datum.
      plane.y+=home*faSize.z*(.278+.054*barn);
      float brick=step(.59,slat)*(1.-glass);
      float floorHeight=mix(3.06+.52*seed+shed*1.55,.18*faSize.z,gallery);
      plane.y+=gallery*.08*faSize.z;
      vec2 cell=plane/vec2(mix(2.88+1.7*slat,1.66+.64*slat,glass),floorHeight)+vec2(.5,.09);
      vec2 uvw=fract(cell);
      vec2 fp=fwidth(cell);
      float focus=1.-smoothstep(.16,.72,max(fp.x,fp.y));
      
      float wNoise=faHash(floor(cell)+floor(seed*830.));
      float glassFront=max(glass,balcony*.68);
      vec2 area=mix(vec2(.218+.145*seed,.265+.093*slat),vec2(.464,.423),glassFront);
      float group=step(.53,fract(seed*9.3))*step(.64,fract(floor(cell.x)*.33334+.1));
      area.x*=1.-.46*group*(1.-glassFront);
      vec2 edge=abs(uvw-.5)-area;
      float pane=1.-smoothstep(-.035,.019,max(edge.x,edge.y));
      float divider=1.-smoothstep(.01,.035,abs(uvw.x-.5));
      float glint=pow(max(0.,faSpec.y),73.);
      vec3 lightBand=(faReflect*.46*(.05+faSpec.x)+vec3(.73,.61,.5)*glint)*(1.-faLight);
      float balconyShadow=1.-.47*smoothstep(.65,.79,uvw.y)*balcony;
      float floorLine=1.-smoothstep(.025,.079,uvw.y);
      vec3 glazing=mix(vec3(.022,.047,.078),faReflect,clamp(.035+.22*faWall.w+.14*wNoise+.15*glass,0.,1.));
      // Mirror a broken horizon into the glass as the camera banks.
      vec2 azimuth=faMirror.xz*18.+seed*104.;
      float skyline=faHash(floor(azimuth));
      float sky=smoothstep(-.29,.04,faMirror.y-.31*skyline+.32*faWall.w);
      vec3 horizon=mix(vec3(.038,.076,.094),faReflect*(.62+.33*skyline),sky);
      glazing=mix(glazing,horizon,.28+.48*glass);
      vec3 indoor=mix(vec3(.015,.022,.032),vec3(.163,.134,.106),wNoise*.74);
      // Suites share a lighting circuit. Keep a few late shifts in offices,
      // more lights at home and a lower temperature in the older streets.
      float occupancy=clamp(.26+.27*rows+.15*balcony-.16*glass-.21*shed,.07,.63);
      vec3 bulb=vec3(.98,.527,.21);
      if(faLight>0.){
      float suite=faHash(floor(cell*vec2(.333,.999))+vec2(121.,913.)*seed);
      float cool=step(.77-.40*glass,slat*.56+suite*.44);
      bulb=mix(bulb,vec3(.654,.842,.986),cool);
      float lit=step(1.-occupancy,.52*suite+.48*wNoise);
      indoor=mix(indoor,bulb*(.51+.59*wNoise),lit*faLight);
      }
      vec3 room=mix(glazing,indoor,.35+.54*faLight);
      room+=lightBand*(.48+glass*.78);
      room*=1.-.52*divider;
      // Reveal shadows, lintels, metal frames and recessed loggia.
      float blind=step(.755,wNoise)*smoothstep(.56,.6,uvw.y);
      room=mix(room,mix(vec3(.59,.51,.39),bulb,faLight),.39*blind);
      float shade=mix(.47,1.,smoothstep(.08,.42,uvw.y));
      shade*=1.-.38*smoothstep(.56,.83,uvw.y)*(1.-glass);
      float reveal=smoothstep(-.08,.04,max(edge.x,edge.y))*(1.-smoothstep(.01,.075,max(edge.x,edge.y)));
      skin*=mix(vec3(1.),vec3(.78,.59,.48),brick*(.4+.53*home));
      skin*=mix(1.,.67,group*(1.-glass)*.78*focus);
      skin*=1.-.31*reveal*focus;
      vec3 bay=mix(skin*(1.-faLight*.946),room*shade,pane);
      bay=mix(bay,vec3(.85,.88,.86)*(1.-.87*faLight),floorLine*(.25+.67*balcony));
      bay*=balconyShadow*(1.-.15*smoothstep(.78,.96,uvw.y));
      float railing=step(.035,uvw.y)*step(uvw.y,.245)*balcony;
      bay=mix(bay,faReflect*(.47+.25*seed)*(1.-.87*faLight),railing*.62);
      vec3 avg=mix(skin*(1.-faLight*.946),faReflect*(.22+.13*glass)+vec3(.17,.076,.019)*faLight,.34+.48*glass);
      avg+=lightBand*(.16+.72*glass);
      avg=mix(avg,horizon,.37*glass*(1.-faLight));
      avg*=.94+.14*seed;
      avg*=mix(vec3(1.),mix(vec3(.75,.76,.83),vec3(1.2,.88,.58),rows)*(.58+occupancy),faLight);
      float flank=1.-smoothstep(.09,.215,abs(fract(plane.x/9.)-.5));
      avg*=1.-.14*flank*glass;
      
      // Preserve the floor rhythm at oblique angles. Filter horizontal and
      // vertical lines independently so tall facades retain their profiles.
      float floorFade=1.-smoothstep(.18,.65,fp.y);
      float columnFade=1.-smoothstep(.19,.73,fp.x);
      float setback=1.-smoothstep(.075,.31,abs(uvw.y-.87));
      float vertical=1.-smoothstep(.025,.119,abs(uvw.x-.5));
      vec3 wall=mix(avg,bay,focus);
      float wood=home*step(.39,slat)*max(barn,faRegion.x);
      float cladding=step(.66,fract(seed*7.73))*faRegion.z*(1.-home-glass);
      #ifdef FA_ELEVATIONS
      // Each quadrant has eight bays and eight storeys. Select a whole
      // elevation per building. Derivatives taken before wrapping avoid
      // mip jumps at the seams while the inset keeps neighbours out.
      vec2 dx=dFdx(plane),dy=dFdy(plane);
      float variation=fract(seed*19.63);
      float brickwork=step(.54+.31*faRegion.y+.32*faRegion.w,fract(seed*13.37))*(1.-glass)*(1.-balcony);
      float loggia=max(balcony,(1.-home)*(1.-glass)*(1.-brickwork)*step(.46-.13*faRegion.w,slat));
      float useAtlas=max(gallery,step(.28+.11*home,variation))*(1.-shed);
      vec4 front=vec4(0.);
      if(useAtlas>.5 && faWall.x<.5){
        vec2 tile=vec2(1.-glass-brickwork,glass+loggia);
        float bayWidth=mix(2.95+1.12*slat,1.67+.68*slat,glass);
        vec2 repeatRate=.125/vec2(bayWidth,floorHeight);
        vec2 phase=floor(vec2(8.*seed,8.*slat))*.125;
        vec2 uvFront=fract(plane*repeatRate+phase+vec2(.0625,0.));
        vec2 inset=clamp((abs(dx)+abs(dy))*repeatRate,vec2(.002),vec2(.39));
        uvFront=clamp(uvFront,inset,1.-inset);
        front=textureGrad(faFronts,.5*(uvFront+tile),dx*repeatRate*.5,dy*repeatRate*.5);
      }
      float plaster=step(.43,fract(9.57*seed))*faRegion.x;
      plaster=max(plaster,step(.77,fract(seed*5.93))*(1.-balcony)*(1.-home));
      plaster=max(plaster,home*faRegion.x*(1.-barn));
      vec4 fallback=vec4(0.);
      if(front.a<.5 && glass+shed<.5 && faWall.x<.5){
        if(plaster>.5){
          vec2 rate=1./vec2(17.5+3.3*slat,15.95);
          vec2 shift=vec2(floor(seed*6.)/6.,floor(seed*5.)/5.);
          fallback=textureGrad(faMasonry,plane*rate+shift,dx*rate,dy*rate);
          fallback.rgb*=mix(vec3(1.),skin*vec3(1.19,1.38,1.71),.84);
        }else{
          vec2 rate=1./vec2(20.+seed*2.8,22.4);
          vec2 shift=vec2(seed*5.,floor(seed*7.)/7.);
          fallback=textureGrad(faResidential,plane*rate+shift,dx*rate,dy*rate);
          fallback.rgb*=mix(vec3(.59,.63,.70),skin,.82)*1.94;
        }
      }
      vec3 finishTint=mix(vec3(1.),skin*vec3(1.4,1.58,1.71),.77-.39*brickwork);
      vec3 house=mix(fallback.rgb,front.rgb*finishTint*(1.08+.28*loggia),front.a);
      float housing=(1.-shed)*(1.-glass);
      float shadeScreen=step(.65,slat)*faRegion.y;
      float finish=max(front.a,max(plaster,max(step(.19,seed),balcony)));
      wall=mix(wall,house,max(front.a,fallback.a)*housing*finish*(1.-shadeScreen)*(1.-wood));
      float breeze=step(.55,fract(plane.x*1.74))*columnFade;
      wall=mix(wall,skin*(.81+.13*breeze),shadeScreen*housing*step(.71,fract(plane.x/7.)));
      vec4 office=front;
      if((glass+shed+cladding)>.5 && (glass*front.a<.5) && faWall.x<.5){
        vec2 rate=1./vec2(24.+seed*5.,25.2);
        office=textureGrad(faOffice,plane*rate+vec2(slat,0.),dx*rate,dy*rate);
      }
      vec3 windows=office.rgb*mix(vec3(1.),skin,.49)*1.65;
      float reflection=clamp(.09+.35*faWall.w+.25*faSpec.x,.08,.74);
      windows=mix(windows,horizon,reflection*.53)+lightBand*(.31+.56*seed);
      wall=mix(wall,windows,office.a*glass*.91);
      float ribbon=smoothstep(.1,.23,uvw.y)*(1.-smoothstep(.68,.8,uvw.y));
      wall=mix(wall,windows*.97,office.a*cladding*mix(.42,ribbon,floorFade));
      if(shed>.5){
        // Warehouses have clerestories and shuttered loading bays.
        float fins=1.-smoothstep(.08,.39,fract(plane.x*1.6));
        float high=step(-3.,plane.y)*step(plane.y,-1.4);
        float roll=step(.28,fract(plane.x*.077))*step(plane.y,-4.4);
        vec3 metal=mix(skin,vec3(.46,.50,.57),.46)*(.92-fins*.12*columnFade);
        metal*=1.-roll*(.26+.23*fract(plane.y*1.4)*focus);
        wall=mix(metal,windows,high*.87);
      }
      #endif
      // Timber clad attics, continuous masonry plinths and the cast shadow
      // of the eaves remain readable where panes fall below a pixel.
      float attic=smoothstep(-.28,.08,plane.y)*home;
      float board=.79+.21*fract(plane.x*2.9)*columnFade;
      vec3 cedar=mix(vec3(.135,.071,.043),vec3(.31,.164,.078),seed)*board;
      float panels=wood*smoothstep(-4.1,-3.95,plane.y)*(1.-pane*focus*.9);
      wall=mix(wall,cedar*(1.-.94*faLight),max(attic*(.53+.45*barn),panels));
      wall*=1.-.58*home*smoothstep(-1.35,-.06,plane.y);
      wall*=1.-.38*(1.-smoothstep(3.5,4.7,faPoint.y));
      float belt=(1.-smoothstep(.021,.054,abs(fract(plane.y*.025+.035)-.17)))*glass;
      wall*=1.-.23*belt-.27*floorFade*setback*glass;
      wall+=vec3(.29,.31,.31)*vertical*columnFade*glass*(1.-.94*faLight);
      // Sun-baked stucco, distinct tile colours and curtain-wall glass
      // keep their character as the smaller texture details merge at range.
      #ifndef FA_AIRPORT
      float civicBody=(1.-shed)*(1.-glass)*(1.-home);
      vec3 pigmentA=mix(vec3(.42,.76,.79),vec3(1.28,.59,.34),step(.26,rows));
      pigmentA=mix(pigmentA,vec3(.85,.94,1.06),step(.61,rows));
      vec3 cement=mix(vec3(.58,.75,.72),vec3(1.14,.97,.77),step(.52,pigment));
      vec3 limestone=mix(vec3(.8,.88,.94),vec3(1.,.82,.71),step(.62,pigment));
      float bleach=step(.67,pigment)*civicBody;
      wall*=mix(vec3(.91+.39*rows),cement*(.84+.61*pigment),.39*civicBody);
      wall=mix(wall,limestone*(1.-.94*faLight),bleach*(.17+.069*columnFade)*(1.-pane*focus));
      float ribX=abs(fract(plane.x/(5.8+7.*seed)+slat)-.5);
      float pier=1.-smoothstep(.051,.093,ribX);
      float trimX=step(.54,slat)*step(.32,rows)*max(civicBody,glass);
      float apron=1.-smoothstep(.86,.987,faWall.w);
      vec3 trim19=mix(pigmentA*.41,vec3(.56,.56,.54),max(tall,faRegion.y))*(1.-.95*faLight);
      wall=mix(wall,trim19,trimX*pier*columnFade*.69*apron);
      // A full-height shop opening at street level and a sunshade over it.
      float shop=(1.-smoothstep(5.86,7.11,faPoint.y))*civicBody*step(.42,pigment);
      float shopGlass=smoothstep(.05,.084,ribX)*step(3.07,faPoint.y);
      vec3 lobby=mix(vec3(.032,.049,.064),bulb*.54,faLight*step(.28,wNoise));
      wall=mix(wall,lobby,shop*shopGlass*.75*focus);
      float awning=1.-smoothstep(.25,.52,abs(faPoint.y-6.6));
      wall=mix(wall,pigmentA*.45*(1.-.91*faLight),awning*shop*focus);
      vec3 blueTint=mix(vec3(.52,.83,1.05),vec3(.58,1.11,1.),step(.43,pigment));
      blueTint=mix(blueTint,vec3(1.18,.918,.804),step(.73,pigment));
      wall*=mix(vec3(1.),blueTint*(.64+.49*rows),.87*glass*(1.-faLight));
      // Vary the reflection frequency between the two wings of a tower.
      float bands=smoothstep(.81,.89,fract(plane.y*.077+seed));
      wall=mix(wall,vec3(.56,.61,.64)*(1.-.95*faLight),
        bands*glass*.60*step(.59,rows)*smoothstep(.11,.33,floorFade));
      #endif
      wall*=mix(.50,1.13,smoothstep(.08,.72,faWall.w));
      // Continuous balconies and recessed vertical stairwells break up
      // long residential elevations as their small windows merge at range.
      float balconyLine=1.-smoothstep(.014,.088,abs(fract(plane.y/3.2+.055)-.5));
      float apartmentBay=step(.52,slat)*step(.1,fract(plane.x/12.+seed));
      wall*=1.-.41*(balcony-gallery)*balconyLine*floorFade*apartmentBay;
      wall*=1.-.42*gallery*smoothstep(.57,.98,fract(plane.y/floorHeight))*floorFade;
      float core=1.-smoothstep(.68,1.24,abs(plane.x+faSize.x*(seed-.5)*.5));
      wall=mix(wall,skin*(.48-.44*faLight),core*balcony*.66);
      float deck=step(.77,faWall.w)*(1.-smoothstep(-.56,-.38,plane.y))*(1.-home-shed);
      wall=mix(wall,wall*.56,deck*smoothstep(-.93,-.55,plane.y));
      wall=mix(wall,skin*(1.-.941*faLight),smoothstep(-.42,-.19,plane.y)*(1.-home-shed));
      #ifndef FA_AIRPORT
      // Lit stairwells, parapets and recessed entrance lights remain visible
      // from a distance even as window edges merge into the skyline.
      if(faLight>0.){
      float spine=(1.-smoothstep(1.05,2.1,abs(plane.x+faSize.x*(.37-rows*.69))))*step(.53,pigment);
      float crown=(1.-smoothstep(.48,1.56,abs(plane.y+1.45)))*step(.31,slat);
      float lobbyLight=(1.-smoothstep(2.6,4.25,faPoint.y))*step(.5,slat)*columnFade;
      wall+=faLight*(1.-home)*(1.-shed)*(tall*spine*vec3(.071,.09,.138)
          +crown*tall*mix(vec3(.145,.067,.019),vec3(.039,.123,.134),step(.53,rows))
          +lobbyLight*vec3(.16,.095,.046)*(.5+.5*pane));
      }
      #endif
      // Flashing, ridge seams, roof finishes, and inset panels.
      float rSeed=fract(seed*17.89);
      vec3 cap=faRoof[int(clamp(floor(rSeed*3.999),0.,3.))];
      cap=mix(cap,vec3(.34,.38,.4),glass*.83);
      // Slate and sheet metal sit alongside weathered roof tile. Select
      // the finish per volume so a new extension can use another material.
      float alloy=step(.63,fract(seed*6.11))*(1.-glass);
      float mineral=step(.36,fract(seed*3.84));
      vec3 sheet=mix(vec3(.134,.164,.195),vec3(.35,.39,.413),slat);
      cap=mix(cap,sheet,alloy*max(home,.71*faRegion.z));
      cap=mix(cap,vec3(.114,.143,.152),mineral*faRegion.x*.38);
      cap=mix(cap,mix(vec3(.215,.234,.241),vec3(.48,.47,.41),slat),faRegion.x*(1.-home)*.91);
      cap=mix(cap,mix(vec3(.195,.184,.149),vec3(.72,.66,.54),slat),faRegion.y*(1.-glass)*.53);
      float rib=abs(fract((faPoint.x+.1*faPoint.z)*.58)-.5);
      float seam=(1.-smoothstep(.012,.052,rib))*focus;
      cap*=.75+.33*seed-.28*seam;
      float detail=faHash(floor(faPoint.xz/vec2(3.4,5.7))+seed);
      cap*=1.+(detail-.5)*.32*focus;
      float grime=faHash(floor(faPoint.xz*1.1)+slat);
      cap*=.86+.21*grime*focus;
      float shaft=length((faPoint.xz-vec2(.18,-.64))/max(vec2(1.),faSize.xy));
      cap*=1.-.39*(1.-smoothstep(.08,.21,shaft))*(1.-home-shed)*step(.54,seed);
      vec2 border=faSize.xy*.5-abs(faPoint.xz);
      float rim=min(border.x,border.y);
      float parapet=(1.-smoothstep(.23,.69,rim))*step(.001,rim);
      float recess=1.-smoothstep(.4,1.4,rim);
      cap*=1.+(.73*parapet-.49*recess)*(1.-home-shed)*focus;
      // Roof membranes, patched seams, and paired supply and return pipes.
      vec2 roofGrid=abs(fract((faPoint.xz+seed*11.)/vec2(2.5,4.2))-.5);
      float joint=smoothstep(.456,.495,max(roofGrid.x,roofGrid.y));
      vec2 ducts=abs(faPoint.xz-vec2(-.14,.12)*faSize.xy);
      float pipe=1.-smoothstep(.074,.19,abs(ducts.x-.27));
      float service=step(ducts.y,faSize.y*.248)*step(.44,seed);
      float flatRoof=(1.-home-shed)*focus*smoothstep(.52,1.16,rim);
      cap*=1.-flatRoof*(.15*joint+.43*service*(1.-smoothstep(.39,.64,ducts.x)));
      cap=mix(cap,vec3(.63,.61,.54),flatRoof*service*pipe*.87);
      vec2 row=fract(faPoint.xz*vec2(.52,.31));
      vec2 panelBay=abs(faPoint.xz-vec2(.08, .19)*faSize.xy);
      float collector=smoothstep(.04,.11,min(row.x,row.y))*step(panelBay.x,faSize.x*.27)*step(panelBay.y,faSize.y*.135);
      cap=mix(cap,vec3(.054,.081,.111)+lightBand*.73,collector*focus*step(.72,slat)*smoothstep(1.1,1.8,rim));
      // Canopies on warm flat roofs, reflective white membrane on others.
      // Inset the fabric and garden courts far enough for a service path.
      vec2 edge19=abs(faPoint.xz/max(faSize.xy,vec2(.1))+vec2(.08*rows,-.05));
      float roofDeck19=smoothstep(.14,.49,faWall.w)*(1.-glass)*(1.-home)*(1.-shed);
      float garden19=(1.-smoothstep(.282,.32,max(edge19.x,edge19.y)))
        *step(.783,pigment)*roofDeck19;
      vec3 planted=mix(vec3(.072,.128,.059),vec3(.24,.294,.099),grime);
      vec3 shadeCanopy=mix(vec3(.065,.208,.34),vec3(.55,.179,.055),step(.5,rows));
      cap=mix(cap,mix(planted,shadeCanopy,max(faRegion.y,faRegion.w)),.74*garden19);
      cap=mix(cap,vec3(.71,.69,.62)*(.81+.23*detail),.52*step(pigment,.2)*roofDeck19);
      float battens=1.-smoothstep(.02,.18,fract(faPoint.z*1.93));
      float ridge=1.-smoothstep(.12,.28,abs(faPoint.z));
      cap*=1.+home*focus*(.31*ridge-.18*battens*(1.-alloy));
      cap*=1.-.16*home*alloy*focus*step(.8,fract(faPoint.x*1.17));
      // Paired skylights on one pitch, including a lip of zinc flashing.
      vec2 windowFrame=abs(vec2(mod(faPoint.x+seed*4.,4.)-2.,faPoint.z-.24*faSize.y));
      float roofLight=max(windowFrame.x*.87,windowFrame.y*.66);
      float flashing=1.-smoothstep(.56,.64,roofLight);
      cap=mix(cap,mix(vec3(.053,.089,.116)+lightBand*.56,vec3(.48,.462,.411),smoothstep(.43,.56,roofLight)),
          flashing*home*focus*step(.5,rSeed)*smoothstep(.95,1.64,rim));
      if(abs(family-7.)<.1){
        float plasterWall=1.-smoothstep(.58,.59,faWall.w);
        float opening=(1.-smoothstep(.54,.71,abs(faWall.z)))*step(.407,faWall.w)*step(faWall.w,.479);
        vec2 q=vec2(faWall.z,faPoint.y-.531*faSize.z);
        float dial=1.-smoothstep(.76,.99,length(q));
        wall=mix(vec3(.052,.103,.109),vec3(.834,.721,.548),plasterWall);
        wall*=1.-.92*opening;
        wall=mix(wall,vec3(.075,.065,.045),dial);
        wall*=1.-.91*faLight;
        wall+=vec3(.89,.87,.66)*(1.-smoothstep(.54,.73,length(q)));
        wall*=1.-.79*(1.-step(.085,abs(q.x)))*step(0.,q.y)*dial;
        cap=vec3(.059,.114,.114);
      }
      if(abs(family-10.)<.1){
        // Solid gallery fascia with a lighter coping on the exposed ledge.
        wall=mix(skin,vec3(.69,.64,.55),.58)*(1.-.94*faLight);
        cap=mix(skin,vec3(.61,.61,.57),.51);
      }
      #ifdef FA_AIRPORT
      // Long concourses are articulated in four-bay sections. Keep the
      // roofline continuous across glazed halls, links and service cores.
      float hall=step(.52,seed);
      float moduleWidth=8.6+3.4*slat;
      float bayX=plane.x/moduleWidth+seed*8.;
      float section=faHash(vec2(floor(bayX*.25),floor(seed*239.)));
      float atrium=hall*step(.51,section);
      float fromRoof=-plane.y;
      vec2 blur=clamp(fwidth(plane)*.47,vec2(.03),vec2(1.1));
      float bayEdge=abs(fract(bayX+.5)-.5)*moduleWidth;
      float pier=.23+.45*step(.73,section);
      float post=1.-smoothstep(pier-blur.x,pier+blur.x,bayEdge);
      float storey=4.12+1.24*slat;
      float level=mod(fromRoof-1.25,storey);
      float slabWidth=mix(.71,.13,atrium);
      float transom=smoothstep(slabWidth-blur.y,slabWidth+blur.y,min(level,storey-level));
      float opening=smoothstep(1.31-blur.y,1.31+blur.y,fromRoof);
      float clerestory=1.-smoothstep(3.09-blur.y,3.09+blur.y,fromRoof);
      float band=opening*mix(clerestory,transom,hall);
      float spine=step(.86,section)*step(.7,fract(bayX*.25));
      band*=(1.-spine)*(1.-post);

      // Standing-seam siding and large sliding hangar doors. Low-contrast
      // ribs fade before the larger door outlines and the coloured fascia.
      float fine=1.-smoothstep(.17,.73,blur.x);
      float corrugation=abs(fract(plane.x*1.34)-.5);
      float door=(1.-hall)*step(3.91,fromRoof)*step(bayEdge,moduleWidth*.433);
      float leaf=step(.5,fract(bayX));
      vec3 steel=mix(vec3(.41,.49,.54),vec3(.84,.83,.75),slat);
      steel*=.88+.26*section-.12*corrugation*fine-.18*post;
      steel=mix(steel,mix(vec3(.19,.24,.28),vec3(.49,.54,.54),leaf)
           *(.94-.18*fine*fract(plane.y*1.27)),door*.88);
      vec3 stripe=mix(vec3(.036,.22,.29),vec3(.71,.26,.072),step(.68,slat));
      stripe=mix(stripe,vec3(.21,.36,.55),step(.79,seed));
      float fascia=1.-smoothstep(.35-blur.y,.35+blur.y,abs(fromRoof-.82));
      steel=mix(steel,stripe,max(fascia*.84,spine*.55));
      steel*=1.-.41*opening*(1.-smoothstep(1.36,2.25,fromRoof));

      // Lighter upper panes pick up the sky. Adjacent panels reflect
      // slightly different parts of the apron and distant skyline.
      float paneIndex=bayX*5.;
      float panel=faHash(vec2(floor(paneIndex),floor((fromRoof-1.25)/storey)));
      float skyMask=smoothstep(-.23,.09,faMirror.y+.22-.021*fromRoof+.105*section);
      vec3 upperGlass=mix(faReflect,vec3(.63,.81,.85),.34);
      vec3 lowerGlass=mix(vec3(.042,.108,.149),vec3(.114,.242,.263),section);
      vec3 concourse=mix(lowerGlass,upperGlass*(.55+.35*section),skyMask);
      concourse*=.85+.22*atrium+.21*fine*(panel-.5);
      concourse+=lightBand*(.37+.53*section);
      vec3 inside=mix(vec3(.038,.067,.088),vec3(.94,.63,.31),step(.53,panel));
      concourse=mix(concourse,mix(vec3(.23,.174,.104),inside,.82*focus),faLight);
      // Reflect the flight's actual sky on the glazed concourse. The
      // existing opaque piers and hangar doors retain their own finish.
      float nearHall=1.-smoothstep(145.,540.,1./max(.000001,gl_FragCoord.w));
      if(nearHall>.0 && band>.01 && faWall.x<.5){
        vec2 bay41=vec2(paneIndex,(fromRoof-1.25)/storey);
        vec2 pane42=(fract(bay41)-.5)*vec2(1.,-1.);
        vec3 glassHall=glass41(faMirror,faSpec.x,panel,bay41,pane42,
                              clamp(.31*max(blur.x,blur.y),.008,.34),faLight,
                              frame42.xy,moduleWidth*.2/storey,seed);
        concourse=mix(concourse,glassHall+lightBand*.59,.73*nearHall);
      }
      #ifdef FA_PLATES45
      // Keep the airport pier's own bay spacing at all distances. The
      // nearby concourse retains the sky reflection and interior parallax.
      if(faWall.x<.5 && band>.01 && valid45()){
        vec3 tint45=panes45(vec2(paneIndex,-(fromRoof-1.25)/storey),seed,max(blur.x,blur.y),1.);
        concourse=mix(concourse,tint45*(.86+.3*section),.41*(1.-nearHall)*(1.-faLight));
      }
      #endif
      float jamb=abs(fract(paneIndex+.5)-.5)*moduleWidth*.2;
      float mullion=1.-smoothstep(.058-blur.x,.058+blur.x,jamb);
      concourse=mix(concourse,vec3(.076,.117,.141)*(1.-.78*faLight),mullion*fine);
      if(nearHall>.0 && faWall.x<.5 && band<.99)
        steel=surface42(steel,plane,vec2(0.),max(blur.x,blur.y),.53*nearHall);
      wall=mix(steel*(1.-.948*faLight),concourse,band);
      #ifdef FA_PLATES45
      if(bake52>0.&&faWall.x<.5&&fade52>.001){
        // Five panes between the hall piers. Keep the baked mullions
        // and window recesses locked to the sky and interior parallax.
        float bays52=hall>.5?5.:3.;
        vec2 grid52=vec2(bayX*bays52,(1.25-fromRoof)/storey);
        vec2 rate52=vec2(bays52/moduleWidth,1./storey);
        float scale52=hall>.5?.82*band:.63*(1.-door*.84)*(1.-fascia);
        wall=imprint52(wall,grid52,pixel52*rate52,hall>.5?1.:2.,seed,faLight,scale52*fade52);
      }
      #endif

      // Alternate pale roof membranes and blue-grey metal sheds. The
      // skylight runs include a flashing rim and individual crossbars.
      vec2 roofAxis=mix(faPoint.xz,faPoint.zx,step(.5,slat));
      vec2 pitch=fract(roofAxis/vec2(12.+8.*seed,21.+14.*slat));
      vec2 skylightEdge=abs(pitch-.5)/vec2(.075+.067*hall,.387);
      float skylight=max(skylightEdge.x,skylightEdge.y);
      float roofFocus=1.-smoothstep(.8,4.2,max(fwidth(roofAxis.x),fwidth(roofAxis.y)));
      cap=mix(vec3(.245,.326,.375),vec3(.83,.829,.773),.24+slat*.55+.2*hall);
      cap*=.91+.15*detail-.12*seam-.22*roofFocus*step(.944,pitch.x);
      vec3 roofPane=vec3(.089,.179,.236)+lightBand*.57;
      roofPane*=.84+.23*step(.1,fract(pitch.y*9.));
      roofPane=mix(roofPane,vec3(.78,.786,.734),smoothstep(.81,.97,skylight));
      cap=mix(cap,roofPane,(1.-smoothstep(.97,1.11,skylight))*roofFocus*step(.17,seed));
      #endif
      #ifdef FA_ELEVATIONS
      // The roof atlas contains sixty-four individual terraces. Preserve the
      // procedurally modelled ridge on pitched properties. Mirror and rotate
      // the lots locally, never along camera or world axes.
      vec2 roofExtent=max(faSize.xy,vec2(1.));
      vec2 roofPoint=faPoint.xz/roofExtent;
      vec2 pathUV=mix(roofPoint.xy,roofPoint.yx,step(.5,pigment));
      pathUV=mix(pathUV,-pathUV,step(vec2(.5),vec2(slat,rows)));
      float row25=floor(fract(seed*123.179)*8.);
      float property25=step(34.,faSize.z);
      // Warm-region decks use more clay and limestone. Rooftop pools and
      // cooling plants occur on towers. Retain a mix of new and old tiles.
      row25=mix(row25,6.,property25*step(.67,rows));
      row25=mix(row25,2.,faRegion.y*(1.-property25)*step(.73,rows));
      vec2 tileID=vec2(floor(fract(seed*74.153)*8.),7.-row25);
      vec2 roofCoord=.125*(tileID+clamp(pathUV+.5,.021,.979));
      vec2 filterX=dFdx(pathUV)*.125,filterY=dFdy(pathUV)*.125;
      float roofClear=1.-smoothstep(.019,.08,max(length(filterX),length(filterY)));
      if(faWall.x>.5 && home<.5 && faWall.w>.36 && family<9.5 && roofClear>.01){
        vec4 survey=textureGrad(faRoofSurvey,roofCoord,filterX,filterY);
        vec3 finish=survey.rgb*(.76+.65*cap);
        float deckBlend=smoothstep(6.,13.,min(roofExtent.x,roofExtent.y));
        cap=mix(cap,finish,survey.a*roofClear*deckBlend*(.68+.27*seed));
      }
      #endif
      float roofBlur42=clamp(.5*max(length(dFdx(faPoint.xz)),length(dFdy(faPoint.xz))),.006,3.);
      if(faWall.x>.5 && (family<6.5 || gallery>.5) && roofBlur42<.42){
        #ifdef FA_AIRPORT
        cap=surface42(cap,roofAxis,vec2(0.),roofBlur42,.65);
        #else
        float roofKind42=home>.5?4.:shed>.5?2.:0.;
        cap=coping42(cap,faPoint.xz,roofKind42,seed,roofBlur42,faLight);
        #endif
      }
      #ifdef FA_PLATES45
      if(faWall.x>.5 && family!=8.){
        #ifdef FA_AIRPORT
          cap=roof45(cap,roofAxis,2.,seed,roofBlur42);
          cap=imprint52(cap,roofAxis,pixel52,3.,seed,faLight,.79*fade52);
        #else
          cap=roof45(cap,faPoint.xz,home>.5?4.:shed>.5?2.:0.,seed,roofBlur42);
        #endif
      }
      #endif
      diffuseColor.rgb=mix(wall,cap*(1.-.94*faLight),faWall.x);
      if(family==8.)diffuseColor.rgb=vec3(1.,.8,.5);
      #ifdef FA_CITY21
        float depth21=smoothstep(290.,1120.,distance21);
        float atlas21=(.66+.17*gl21)*(1.-faWall.x)*(1.-.69*pit21);
        diffuseColor.rgb=mix(diffuseColor.rgb,far21,coverage21*mix(atlas21,1.,depth21));
      }
      #endif
      // Three defines USE_INSTANCING in vertex shaders only. The airport
      // uses a static mesh and has its own concourse shader above.
      #ifndef FA_AIRPORT
        // Pull forward the nearby bay details without replacing district
        // artwork, non-residential landmarks or steep roof faces.
        float focus41=1.-smoothstep(75.,235.,1./max(.000001,gl_FragCoord.w));
        float aa41=clamp(.46*max(fwidth(plane.x),fwidth(plane.y)),.006,2.);
        if(focus41>.0 && faWall.x<.5 && (family<6.5 || abs(family-9.)<.1) && faSize.z>3.){
          float span41=max(frame42.z,.1);
          float kind41=glass>.5?1.:shed>.5?2.:seed<.3?3.:0.;
          float eave42=faSize.z;
          if(family>3.9 && family<6.1)eave42*=abs(family-5.)<.1?.668:.722;
          // Enroute sections bury the first 100 m of wall under the terrain.
          float skirt42=0.;
          #ifdef FA_ROUTE42
          skirt42=100.;
          #endif
          vec2 metres41=vec2(plane.x+.5*span41,faPoint.y-skirt42);
          vec3 closeWall=front41(skin*(1.-.93*faLight),metres41,span41,max(1.,eave42-skirt42),kind41,
              seed,faMirror,faSpec.x,pow(max(faSpec.y,0.),73.),faLight,aa41,frame42.xy);
          diffuseColor.rgb=mix(diffuseColor.rgb,closeWall,focus41);
        }
        #ifdef FA_PLATES45
        // Same physical grid as nearby glass, masonry and industrial
        // elevations. Respect gabled houses, route skirts and landmarks.
        if(bake52>0. && fade52>.001 && (family<6.5 || abs(family-9.)<.1)){
          bool pitched52=family>3.9&&family<6.1;
          if(faWall.x>.5){
            if(!pitched52)diffuseColor.rgb=imprint52(diffuseColor.rgb,faPoint.xz,pixel52,3.,seed,faLight,.67*fade52);
          }else{
            float eave52=faSize.z;
            if(pitched52)eave52*=abs(family-5.)<.1?.668:.722;
            float skirt52=0.;
            #ifdef FA_ROUTE42
            skirt52=100.;
            #endif
            vec2 point52=vec2(faWall.z+.5*frame42.z,faPoint.y-skirt52);
            vec2 extent52=vec2(frame42.z,eave52-skirt52);
            float stock52=glass>.5?1.:shed>.5?2.:0.;
            diffuseColor.rgb=cladding52(diffuseColor.rgb,point52,pixel52,extent52,stock52,
                                         seed,faLight,(.53+.28*focus41)*fade52);
          }
        }
        #endif
      #endif
      // Respect reflective panes and bright concourse panels. The wall
      // coordinate is in metres below the eave, so weathering follows the
      // facade through the runway, enroute and waterfront camera systems.
      if(family<6.5 && glass<.5 && gl_FragCoord.w>.00071428){
        vec2 coords53=mix(plane,faPoint.xz,faWall.x);
        float grade53=mix(.44,.66,faWall.x)*(1.-.89*faLight)*(1.-smoothstep(670.,1400.,1./gl_FragCoord.w));
        #ifdef FA_AIRPORT
          grade53*=faWall.x;
        #endif
        diffuseColor.rgb=patina53(diffuseColor.rgb,coords53,.58*max(pixel52.x,pixel52.y),seed,grade53);
      }
      `,
      )
    finish53(shader,source52,false,true)
  }
  if(mat.isMeshStandardMaterial&&!c.hudson){
    const build=mat.onBeforeCompile
    mat.onBeforeCompile=s=>{build(s);glazing42(s)}
  }
  return mat
}

// Coarse settlements use just one mesh per streamed cell. The 100 m buried
// skirt keeps the base sealed to rolling terrain as the DEM refines.
export function cityProfile() {
  // Each arm of a settlement building has its own instance. Ten
  // triangles per arm, all styles packed into the same tile-level draw.
  return building([[0,1],[1,1],[1,0,0]],3)
}
// Divide a reserved parcel into real volumes. The shell, its balconies,
// verandas and annexes fit inside the original collision envelope. Rendering
// and the baked contact layer share the same wings and orientation.
export function districtBuildings(c, sites) {
  const id = c.a.id
  const village = ['INN', 'ZRH', 'PBH', 'KTM'].includes(id)
  const coast = tropical.has(id)
  const gulf = ['DOH', 'DXB', 'JAI', 'AMD', 'IXL'].includes(id)
  const city = dense.has(id)
  const harbour = id === 'HND' || id === 'LAX' || id === 'SEA' || id === 'SFO'
  const pitched = village || coast || alpine.has(id)
  const output = []
  const seed = c.a.len * 21
  for (const site of sites) {
    const [x, z, y, width, h, depth, , bearing = 0] = site
    // A neighbourhood shares a building tradition. Mix infill and newer
    // construction into it without replacing an entire street with clones.
    const block =
      Math.sin(x * 0.0063 + z * 0.005) + 0.55 * Math.cos(x * 0.011 - z * 0.009)
    const rnd = random(seed + Math.floor(x * 29) * 947 + Math.floor(z * 37))
    const near = Math.abs(x) < 1650 && z > -4900 && z < 3100
    const medium = Math.abs(x) < 2850 && z > -5200 && z < 3600
    // Keep broad plots visually occupied between the tower and the street.
    // The interlocking podium and winter gardens share the reserved volume.
    if (
      near &&
      !site.crown &&
      !site.civic &&
      h > 32 &&
      width > 23 &&
      depth > 15 &&
      Math.cos(x * 0.022 - z * 0.03 + seed) > 0.76
    ) {
      site.model = 34
      site.podium = true
    }
    if (site.crown || (h > 32 && !site.civic) || !medium) {
      output.push(site)
      continue
    }
    // Rotate on the long axis and allow older plots to turn slightly
    // away from the street. Bound the rotated rectangle on both axes.
    const skew =
      (rnd() - 0.5) *
      (village ? 0.51 : coast ? 0.31 : gulf ? 0.09 : city ? 0.16 : 0.065)
    const cs = Math.abs(Math.cos(skew)),
      sn = Math.abs(Math.sin(skew))
    const shrink = Math.min(
      width / (cs * width + sn * depth),
      depth / (cs * depth + sn * width),
    )
    const flip = depth > width * 1.32 || (depth > 0.82 * width && rnd() > 0.5)
    const orientation =
      bearing + skew + (flip ? Math.PI * 0.5 : 0) + (rnd() > 0.5 ? Math.PI : 0)
    const w = (flip ? depth : width) * shrink
    const d = (flip ? width : depth) * shrink
    const buried = Math.min(h * 0.5, Math.max(0, c.geo.altitude(x, z) - y))
    const sign = rnd() < 0.5 ? -1 : 1
    const chance = rnd()
    const heights = rnd()
    const old = block + heights * 0.8 > 0.37
    const style = pitched
      ? old
        ? [1, 11, 12, 18, 19, 1]
        : [0, 1, 18, 19, 11, 20]
      : harbour
        ? [2, 20, 0, 3, 10, 0]
        : gulf
          ? [0, 4, 20, 3, 0, 10]
          : city
            ? [3, 0, 20, 10, 4, 0]
            : [1, 0, 3, 20, 2, 4]
    const model = style[Math.floor(rnd() * style.length)]
    function part(k, u, v, a, b, r, turn = false, accessory = false) {
      const X = w * u * sign,
        Z = d * v
      const floor = buried + (h - buried) * r
      const piece = [
        x + X * Math.cos(orientation) - Z * Math.sin(orientation),
        z + X * Math.sin(orientation) + Z * Math.cos(orientation),
        y,
        turn ? b * d : a * w,
        floor,
        turn ? a * w : b * d,
        site[6],
        orientation + (turn ? Math.PI * 0.5 : 0),
      ]
      piece.model = k
      piece.annex = accessory
      piece.terrace = site.terrace
      output.push(piece)
    }
    const compound =
      near && Math.max(w, d) > 14 && Math.min(w, d) > 10 && h - buried > 4.3
    const close = near && Math.abs(x) < 1100 && z > -3850 && z < 1800
    const packed = id === 'BOM' && close
    if (site.civic) {
      part(1, -0.115, 0, 0.755, 0.642, 0.5)
      part(19, -0.32, 0.19, 0.33, 0.58, 0.39, true, true)
      part(21, 0.316, 0, 0.31, 0.36, 1)
    } else if (
      (city || harbour || gulf) &&
      near &&
      w > 20 &&
      d > 17 &&
      h - buried > 7.6 &&
      chance < 0.24
    ) {
      // Offset storefront wings around a public courtyard. A walk-through
      // entrance leaves light at street level even in the densest blocks.
      part(35, 0, 0, 1, 1, 1)
    } else if (packed && w > 12 && d > 10 && chance < 0.37) {
      // Contiguous narrow frontages with a rear workshop or wash court.
      // Each party wall is offset slightly to avoid coincident faces.
      const bay = 0.39 + 0.19 * heights
      const rear = d > 16 && chance < 0.22
      const depth = rear ? 0.69 : 0.99
      part(old ? 0 : 20, (bay - 1) / 2, (depth - 1) / 2, bay - 0.004, depth, 1)
      part(
        old ? 20 : 0,
        bay / 2,
        (depth - 1) / 2 + 0.036,
        0.992 - bay,
        depth - 0.08,
        0.46 + 0.43 * rnd(),
        false,
        true,
      )
      if (rear)
        part(2, 0.01, 0.344, 0.91, 0.298, 0.28 + 0.12 * rnd(), false, true)
    } else if (village && close && w > 10 && d > 8 && chance < 0.245) {
      // An offset barn and lower side entrance give small lots a garden.
      const wing = 0.24 + 0.12 * heights
      part(old ? 18 : 12, -wing / 2, 0.015, 0.99 - wing, 0.954, 1, true)
      part(
        old ? 1 : 11,
        (1 - wing) / 2,
        0.16 - 0.29 * rnd(),
        wing,
        0.44 + 0.17 * rnd(),
        0.46 + 0.21 * heights,
        true,
        true,
      )
    } else if (
      !compound ||
      chance >
        (packed ? 0.78 : village ? 0.68 : coast ? 0.56 : gulf ? 0.67 : 0.53)
    ) {
      // Deep parcels on the edge of the city retain some larger residential
      // slabs and offices, with smaller sheds beside industrial buildings.
      if (village && near && chance > 0.77) {
        // Set the house to one side, leaving a yard on the sunnier face.
        const span = 0.67 + 0.21 * heights
        part(
          h < 10 ? 18 : model,
          0.5 * (1 - span),
          -0.066,
          span,
          0.856,
          1,
          d > w * span,
        )
      } else part(chance > 0.83 && !village ? undefined : model, 0, 0, 1, 1, 1)
    } else if (harbour && (old || w > 24) && h < 17) {
      // Industrial estates, parallel halls behind a street-facing office.
      part(2, -0.224, 0.07, 0.55, 0.85, 1, true)
      part(2, 0.267, 0.07, 0.45, 0.85, 0.88, true, true)
      part(20, 0.112, -0.398, 0.7, 0.195, 0.72, false, true)
    } else if (pitched && chance < 0.21) {
      // Older farmsteads, long stable and smaller cross-gabled house.
      part(18, -0.184, 0, 0.63, 0.99, 1, true)
      part(
        old ? 1 : 19,
        0.229,
        0.135,
        0.54,
        0.61,
        0.73 + 0.15 * heights,
        false,
        true,
      )
    } else if (pitched && chance < 0.45) {
      // Roadside inns and paired villas with a projecting front wing.
      part(old ? 1 : 11, 0, -0.14, 1, 0.694, 1)
      part(12, 0.105, 0.254, 0.45, 0.486, 0.74 + 0.19 * heights, true, true)
    } else if (chance < 0.195 && w > 17 && d > 14) {
      // Open courtyard with two splayed-height side wings.
      part(20, 0, -0.309, 0.99, 0.38, 1)
      part(0, -0.333, 0.15, 0.326, 0.68, 0.86, true, true)
      part(gulf ? 20 : 3, 0.348, 0.126, 0.3, 0.61, 0.64, true, true)
    } else if (chance < 0.405) {
      // Split a deep lot into a tall block with a lower service wing.
      part(city ? 3 : 20, 0.135, 0, 0.729, 1, 1, true)
      part(0, -0.336, -0.192, 0.326, 0.6, 0.49 + 0.21 * heights, false, true)
    } else {
      part(pitched ? 19 : model, 0, -0.175, 1, 0.648, 1)
      part(
        pitched ? 18 : gulf ? 20 : 0,
        -0.175,
        0.294,
        0.63,
        0.4,
        0.53 + 0.19 * heights,
        false,
        true,
      )
    }
  }
  return output
}

// Plan the silhouette before instancing it. This index depends on the parcel
// alone, so a neighbouring lot arriving or being culled cannot change it.
export function blockProfile(c, item, previous) {
  if (item.civic || item.crown || item.podium || item.annex || previous === 21)
    return previous
  const [x, z, , w, h, d] = item
  const id = c.a.id,
    short = Math.min(w, d),
    long = Math.max(w, d)
  if (short < 7.1 || h < 7.5 || (c.overflight && h < 27)) return previous
  const code =
    id.charCodeAt(0) * 3461 + id.charCodeAt(1) * 141 + id.charCodeAt(2)
  const seed =
    Math.imul(Math.floor(x * 3), 4673) ^
    Math.imul(Math.floor(z * 5), 7549) ^
    code
  const pick = random(seed)
  const value = pick(),
    face = pick()
  const zone =
    Math.sin(x * 0.008 + z * 0.0039 + code) +
    0.66 * Math.cos(z * 0.0096 - x * 0.0048)
  const denseCentre =
    dense.has(id) || ['DEL', 'MAA', 'CCU', 'PNQ', 'HYD'].includes(id)
  const timber = alpine.has(id) || id === 'KTM'
  const seaside = tropical.has(id) || id === 'SYD'
  const industrial = [
    'HND',
    'LAX',
    'JFK',
    'SEA',
    'SFO',
    'CDG',
    'LHR',
    'DEL',
  ].includes(id)
  // Towers have different volumes in the same block. Wide plots can support
  // a connected pair, narrower plots use one curved or buttressed core.
  if (h > 32) {
    if (value < 0.193 && w > 19 && d > 13 && h > 41) return 26
    if (value >= 0.198 && value < 0.317 && h > 45) return 27
    if (value >= 0.325 && value < 0.486) return 23
    if (value < 0.6 && h < 73) return 28
    return previous
  }
  if (Math.abs(x) > 3000 || z < -5220 || z > 3900) return previous
  if (
    h <= 19 &&
    w > 16 &&
    d >= 14 &&
    !timber &&
    value < (industrial ? 0.36 : denseCentre && zone < -0.4 ? 0.16 : 0.04)
  )
    return 25
  if (timber || seaside) {
    if (value < (timber ? 0.22 : 0.16) && long > 12) return 30
    if (value < 0.41 && h > 9) return 24
    if (face < 0.16 && h > 12 && long > 13) return 28
    return previous
  }
  if (short > 15 && long > 19 && face < (desert.has(id) ? 0.31 : 0.19))
    return 29
  if (h > 12 && value < (denseCentre ? 0.27 : 0.19)) return 28
  if (h > 16 && value > 0.86 && (!denseCentre || zone > 0.04)) return 23
  if (value > 0.73 && h <= 14 && !desert.has(id) && !denseCentre) return 24
  if (face > 0.86 && h <= 10 && !desert.has(id)) return 30
  return previous
}

// Each part stays within the original local [-.5,.5] plan. Join the
// components once per type, including their own roof and façade materials.
export function urbanProfile(c, item, base) {
  if (item.civic || item.annex || item.crown || item.podium || item.terrace != null ||
      base === 21 || base === 35 || item.model != null) return base
  const [x,z,,w,h,d] = item
  if (Math.min(w,d) < 12 || h < 15 || alpine.has(c.a.id) && h < 32) return base
  const town = c.a.id.charCodeAt(0)*17+c.a.id.charCodeAt(2)*379
  const sector = Math.sin(x*.0034+z*.0027+town)
  const key = random(town ^ Math.imul(Math.floor(x*29),7993) ^ Math.imul(Math.floor(z*23),43237))()
  if (h >= 46) {
    if (key < .17 && Math.min(w,d)>15) return 36
    if (key < .35 && w>17) return 37
    if (key < .56 && h>57) return 38
    if (key > .86 && w>19 && d>16) return 40
  } else if (w>18 && d>14 && h>15) {
    if (key < .23 && sector > -.45) return 39
    if (key > .76 && sector < .32) return 41
  }
  return base
}
// Reuse the reserved lot, including its exact collision bounds. Long low
// building rows previously bypassed most profiles because they had already
// been assigned a template by districtBuildings. Select new outlines even
// on those plots, while preserving landmarks, civic and accessory structures.
export function districtProfile22(c, item, base) {
  if (item.civic || item.annex || item.crown || item.podium ||
      base===21 || base===35 || base>=36 || c.overflight) return base
  const [x,z,,w,h,d] = item
  if (Math.min(w,d)<10 || h<9) return base
  const id=c.a.id
  const key=Math.imul(Math.round(x*17),31847)^Math.imul(Math.round(z*29),7919)^
    Math.imul(id.charCodeAt(0)*17+id.charCodeAt(2),65537)
  const pick=((Math.imul(key^(key>>>15),0x9e3779b1)>>>0)/4294967296)
  const hot=desert.has(id)||indianCoast.has(id)
  if (h>43 && w>=16 && d>=14) {
    if(pick<.22) return 42
    if(pick>(hot ? .73 : .84)) return 43
  }
  if (h>13 && h<=43 && w>=15 && d>=11 && !alpine.has(id) &&
      pick<(hot ? .31 : .19)) return 44
  if(h<=25 && Math.min(w,d)>12 && pick>.76) return 45
  return base
}

function newShapes(groups, shapes) {
  const active = (n) => groups[n].length > 0
  function prism(x, z, w, d, floor, top, family = 0, plan = rect) {
    return building(
      [
        [floor, w, d, x, z],
        [top, w, d, x, z],
        [top, 0, 0, x, z],
      ],
      family,
      plan,
    )
  }
  // Crown cut on a diagonal. The upper ring is inset so the whole
  // sloping parapet remains below the original highest obstacle point.
  if(active(42)){
    const blade=building([[.15,.76,.82],[.98,.76,.82],[.98,0,0]],1,cut)
    const p=blade.attributes.position
    for(let i=0;i<p.count;i++)
      if(p.getY(i)>.45) p.setY(i,.38+.21*p.getX(i))
    blade.computeVertexNormals()
    shapes[42]=compoundShape([
      prism(0,0,.98,.99,0,.15,0),
      blade,
      prism(.309,.028,.138,.279,.15,1,3),
      prism(-.42,-.14,.12,.458,.15,.55,0),
    ])
  }
  // Twin slabs linked at two sky lobbies. The gap is open to the sky.
  if(active(43)) shapes[43]=compoundShape([
    prism(0,0,1,.985,0,.14,3),
    prism(-.323,-.04,.319,.801,.14,.965,1),
    prism(.291,.049,.407,.852,.14,.759,3),
    prism(-.037,-.08,.26,.358,.378,.427,1),
    prism(-.037,-.08,.26,.358,.676,.725,1),
    prism(-.339,-.113,.167,.592,.965,1,10),
    prism(.329,.081,.191,.579,.759,.818,10),
  ])
  // Stepped apartment bars with a solid lift core and a glazed wing.
  if(active(44)) shapes[44]=compoundShape([
    prism(-.367,-.03,.256,.887,0,.47,3),
    prism(-.084,.048,.31,.885,0,.745,0),
    prism(.232,-.017,.322,.96,0,.91,1),
    prism(.37,.082,.168,.603,0,1,3),
  ])
  // Low mixed-use courts read as an L and a lean-to shop from above.
  if(active(45)) shapes[45]=compoundShape([
    prism(-.235,-.224,.508,.524,0,1,3),
    prism(.249,-.176,.452,.603,0,.814,0),
    prism(-.248,.267,.436,.454,0,.658,0),
  ])
  // Each new skyline variant costs one instanced draw regardless of
  // population. Deliberately different heights and shifted footprints keep
  // the silhouettes legible after their windows reduce to a single pixel.
  if (active(36)) shapes[36] = compoundShape([
    prism(0,0,1,.96,0,.127,0),
    prism(-.024,-.041,.82,.787,.127,.73,1,cut),
    prism(.04,-.048,.644,.684,.73,.876,1,cut),
    prism(.107,-.028,.472,.5,.876,.957,1,cut),
    prism(.12,-.033,.288,.375,.957,.984,10),
    prism(.127,-.049,.044,.055,.984,1,0)
  ])
  if (active(37)) shapes[37] = compoundShape([
    prism(-.236,0,.504,.97,0,.936,3),
    prism(.228,-.176,.422,.632,0,.777,0),
    prism(.232,.276,.444,.25,0,.458,3),
    prism(-.203,-.115,.364,.521,.936,1,0),
    prism(.227,-.217,.364,.473,.777,.815,10),
    prism(-.47,-.266,.054,.344,0,1,1)
  ])
  if (active(38)) shapes[38] = compoundShape([
    prism(.01,.04,.972,.91,0,.184,0,cut),
    building([[.184,.85,.792],[.619,.79,.708,.025],[.907,.551,.66,.128,.01],[.945,.55,.585,.135,.01],[.945,0,0,.135,.01]],1,cut),
    prism(.079,-.126,.217,.22,.945,.991,10),
    prism(.131,-.14,.037,.051,.991,1,0)
  ])
  if (active(39)) shapes[39] = compoundShape([
    prism(0,.03,.97,.938,0,.26,0),
    prism(-.25,-.025,.437,.788,.26,.892,3),
    prism(.193,-.194,.432,.558,.26,.733,0),
    prism(-.137,.01,.158,.455,.892,1,10),
    prism(.196,-.278,.217,.317,.733,.809,0)
  ])
  if (active(40)) shapes[40] = compoundShape([
    prism(.018,-.006,.915,.923,0,.118,0),
    prism(-.203,.064,.507,.701,.118,.947,1,cut),
    prism(.277,-.099,.392,.617,.118,.704,1,cut),
    prism(-.245,-.019,.339,.38,.947,1,0),
    prism(.247,-.018,.242,.29,.704,.747,10),
    prism(.068,-.192,.174,.273,.118,.822,3)
  ])
  if (active(41)) shapes[41] = compoundShape([
    prism(-.186,.015,.617,.947,0,.61,0),
    prism(.288,.131,.292,.718,0,.42,1),
    prism(-.241,-.099,.493,.658,.61,.934,3),
    prism(-.216,-.12,.321,.38,.934,1,10),
    prism(.066,-.272,.153,.413,0,.984,0)
  ])
  // Exposed service core, glazed curtain wall and lower shaded podium.
  if (active(23))
    shapes[23] = compoundShape([
      prism(0, 0, 1, 1, 0, 0.195, 0),
      prism(0.079, 0.026, 0.79, 0.814, 0.195, 0.88, 1, cut),
      prism(-0.308, -0.15, 0.272, 0.62, 0.19, 1, 3),
      prism(0.067, 0.019, 0.73, 0.76, 0.88, 0.904, 10, cut),
      prism(-0.01, 0, 0.41, 0.44, 0.904, 0.969, 1),
    ])
  // A clipped mansard roof, metal chimney and two separate dormers.
  if (active(24))
    shapes[24] = compoundShape([
      building(
        [
          [0, 0.915, 0.87],
          [0.674, 0.915, 0.87],
          [0.674, 0.996, 0.956],
          [0.704, 0.996, 0.956],
          [0.919, 0.824, 0.697],
          [0.993, 0.643, 0],
        ],
        5,
      ),
      prism(-0.215, -0.118, 0.09, 0.09, 0.823, 1, 0),
      ...[-0.224, 0.189].map((x) =>
        building(
          [
            [0.653, 0.17, 0.16, x, 0.372],
            [0.822, 0.17, 0.16, x, 0.372],
            [0.886, 0.146, 0, x, 0.372],
          ],
          4,
        ),
      ),
    ])
  // Sawtooth daylight factory with a perpendicular street office.
  if (active(25))
    shapes[25] = compoundShape([
      prism(0, -0.403, 0.83, 0.19, 0, 0.727, 1),
      ...[-0.165, 0.1, 0.365].map((z) =>
        building(
          [
            [0, 0.997, 0.265, 0, z],
            [0.785, 0.997, 0.265, 0, z],
            [1, 0.997, 0, 0, z + 0.119],
          ],
          2,
        ),
      ),
    ])
  // Twin blocks with independent mechanical roofs and a glazed link.
  if (active(26))
    shapes[26] = compoundShape([
      prism(0, 0, 1, 1, 0, 0.126, 0),
      prism(-0.26, -0.063, 0.418, 0.738, 0.126, 0.922, 3),
      prism(0.262, 0.1, 0.401, 0.712, 0.126, 0.73, 1, cut),
      prism(-0.294, -0.055, 0.275, 0.563, 0.922, 0.976, 1),
      prism(-0.329, -0.162, 0.118, 0.223, 0.976, 1, 10),
      prism(0.261, 0.106, 0.321, 0.503, 0.73, 0.782, 0),
      prism(0, 0, 0.172, 0.225, 0.498, 0.565, 1),
    ])
  // A slim glass tower with a clipped crown and a broad stone podium.
  if (active(27))
    shapes[27] = compoundShape([
      prism(0, 0, 1, 1, 0, 0.12, 0, cut),
      building(
        [
          [0.12, 0.842, 0.84],
          [0.63, 0.854, 0.852],
          [0.8, 0.731, 0.786, -0.061, 0.033],
          [0.93, 0.37, 0.662, -0.146, 0.045],
          [1, 0.18, 0.53, -0.244, 0.061],
          [1, 0, 0, -0.244, 0.061],
        ],
        1,
        cut,
      ),
      prism(0.34, -0.31, 0.095, 0.072, 0.12, 0.737, 10),
    ])
  // A stepped apartment with a rear stair and three usable roof gardens.
  if (active(28))
    shapes[28] = compoundShape([
      building(
        [
          [0, 0.91, 0.99, -0.045],
          [0.431, 0.91, 0.99, -0.045],
          [0.431, 0.91, 0.81, -0.045, -0.09],
          [0.603, 0.91, 0.81, -0.045, -0.09],
          [0.603, 0.91, 0.62, -0.045, -0.185],
          [0.777, 0.91, 0.62, -0.045, -0.185],
          [0.777, 0.91, 0.428, -0.045, -0.281],
          [0.95, 0.91, 0.428, -0.045, -0.281],
          [0.95, 0, 0, -0.045, -0.281],
        ],
        3,
      ),
      prism(0.414, -0.239, 0.17, 0.488, 0, 1, 0),
    ])
  // Four wings around a genuinely open light well, with side returns.
  if (active(29))
    shapes[29] = compoundShape([
      prism(0, -0.344, 1, 0.312, 0, 1, 0),
      prism(-0.357, 0.012, 0.286, 0.401, 0, 0.683, 3),
      prism(0.364, 0.012, 0.272, 0.401, 0, 0.841, 0),
      prism(-0.134, 0.356, 0.73, 0.288, 0, 0.536, 3),
      prism(0.04, -0.11, 0.254, 0.168, 0, 0.936, 1),
    ])
  // Alpine or tropical farmhouse with a lower side shed under a second ridge.
  if (active(30))
    shapes[30] = compoundShape([
      building(
        [
          [0, 0.65, 0.825, -0.143],
          [0.699, 0.65, 0.825, -0.143],
          [0.699, 0.703, 0.988, -0.143],
          [0.731, 0.703, 0.988, -0.143],
          [1, 0.698, 0, -0.143],
        ],
        4,
      ),
      building(
        [
          [0, 0.305, 0.6, 0.342, 0.14],
          [0.469, 0.305, 0.6, 0.342, 0.14],
          [0.629, 0.305, 0, 0.342, 0.143],
        ],
        5,
      ),
    ])

  // A lantern-topped observatory, flared gateway with a bridge, and an
  // offset sail form. At most a handful are used in each local city.
  if (active(31)) {
    const round = Array.from({ length: 14 }, (_, i) => [
      Math.cos((i * Math.PI) / 7),
      Math.sin((i * Math.PI) / 7),
    ])
    shapes[31] = compoundShape([
      prism(0, 0, 1, 0.98, 0, 0.112, 3, cut),
      building(
        [
          [0.112, 0.92],
          [0.212, 0.84],
          [0.616, 0.67],
          [0.691, 0.54],
          [0.75, 0.54],
          [0.785, 0.82],
          [0.793, 0.84],
          [0.834, 0.84],
          [0.851, 0.51],
          [0.926, 0.27],
          [0.931, 0],
        ],
        1,
        round,
      ),
      prism(0, 0, 0.029, 0.029, 0.907, 1, 10),
      prism(0, 0, 0.868, 0.868, 0.788, 0.8, 10, round),
      prism(0, 0, 0.877, 0.877, 0.831, 0.842, 10, round),
    ])
  }
  if (active(32)) {
    const decks = [
      prism(0, 0, 0.998, 0.93, 0, 0.096, 3),
      prism(0, 0, 0.97, 0.72, 0.794, 0.828, 10, cut),
      prism(0, 0, 0.82, 0.57, 0.828, 0.896, 1, cut),
      prism(0, 0, 0.88, 0.63, 0.896, 0.906, 10, cut),
    ]
    for (const side of [-1, 1]) {
      const x = 0.291 * side
      decks.push(
        building(
          [
            [0.096, 0.384, 0.79, x],
            [0.41, 0.33, 0.719, x * 0.91],
            [0.769, 0.362, 0.644, x * 0.79],
            [0.794, 0.376, 0.632, x * 0.79],
            [0.794, 0, 0, x * 0.79],
          ],
          1,
          cut,
        ),
      )
      decks.push(
        prism(x * 0.78, 0.006, 0.206, 0.37, 0.905, side > 0 ? 1 : 0.95, 3, cut),
      )
    }
    shapes[32] = compoundShape(decks)
  }
  if (active(33))
    shapes[33] = compoundShape([
      prism(0, 0, 0.998, 0.97, 0, 0.136, 0),
      building(
        [
          [0.136, 0.871, 0.81, 0.051],
          [0.46, 0.812, 0.79, -0.036],
          [0.714, 0.637, 0.64, -0.128],
          [0.846, 0.421, 0.57, -0.205],
          [0.943, 0.27, 0.375, -0.259],
          [1, 0.075, 0.135, -0.322],
          [1, 0, 0, -0.322],
        ],
        1,
        cut,
      ),
      prism(0.285, -0.155, 0.34, 0.306, 0.136, 0.456, 3),
      prism(0.275, -0.155, 0.29, 0.246, 0.456, 0.492, 10),
    ])
  if (active(34)) {
    const parts = [
      prism(0, 0, 1, 0.99, 0, 0.18, 0),
      prism(-0.143, -0.12, 0.694, 0.704, 0.18, 0.944, 9, cut),
      prism(-0.191, -0.105, 0.484, 0.467, 0.944, 0.978, 0),
      prism(-0.248, -0.139, 0.154, 0.216, 0.978, 1, 10),
      prism(0.349, 0.11, 0.258, 0.713, 0.18, 0.582, 1),
      prism(0.339, 0.085, 0.193, 0.479, 0.582, 0.624, 3),
    ]
    for (let i = 0; i < 4; i++) {
      const h = 0.18 + i * 0.156
      parts.push(prism(-0.146, 0.337, 0.56, 0.203, h, h + 0.117, 1))
      parts.push(prism(-0.146, 0.331, 0.63, 0.281, h + 0.117, h + 0.147, 10))
    }
    shapes[34] = compoundShape(parts)
  }
  if (active(35))
    shapes[35] = compoundShape([
      prism(-0.342, -0.057, 0.302, 0.859, 0, 0.75, 9),
      prism(0.34, 0.008, 0.312, 0.971, 0, 0.868, 3),
      prism(0, -0.337, 0.387, 0.297, 0, 0.733, 0),
      prism(0, 0.213, 0.389, 0.129, 0.375, 0.66, 1),
      prism(0, 0.213, 0.387, 0.16, 0.66, 0.71, 10),
      prism(0.338, -0.192, 0.285, 0.408, 0.868, 1, 0),
      prism(-0.341, -0.148, 0.196, 0.243, 0.75, 0.808, 10),
    ])
}

export function skyline(c, towers, batch, sky = null) {
  const id = c.a.id,
    night = c.time === 'Night',
    mountain = alpine.has(id),
    holiday = tropical.has(id),
    gulf = desert.has(id),
    metro = dense.has(id)
  const coastalIndia = indianCoast.has(id)
  const port = id === 'HND'
  const chalet = ['INN', 'ZRH', 'PBH', 'KTM'].includes(id)
  const emirate = id === 'DXB' || id === 'DOH'
  const kit = cityKit(id)
  const firstLocal = 46
  const firstParcel = firstLocal+kit.designs.length
  const selectParcel = urbanPlanner(kit)
  const specials = new Map()
  // Keep a profile and its exact paint code from recurring in one district.
  // Reserve colours at load, outside the frame loop. Different facade grids,
  // setbacks and finishes carry the variation at normal viewing distances.
  const paints26=new Set()
  function reserve26(shape,paint,address) {
    const prefix=shape*0x1000000
    const start=paint
    for(let n=1;paints26.has(prefix+paint);n++){
      // An odd stride visits every code in the local 32x32x32 colour cube.
      const code=(address+n*((address>>>16)|1))&32767
      paint=(start&0xe0e0e0)|((code&31744)<<6)|((code&992)<<3)|(code&31)
      if(n>32768)throw Error('District palette exhausted')
    }
    paints26.add(prefix+paint)
    return paint
  }
  const groups = Array.from({ length: firstParcel+48 }, () => []),
    equipment = [],
    vents = []
  const stone = kit.walls, glass = kit.glass
  const citySeed = c.a.len * 7 + c.a.id.charCodeAt(0) * 1861 + 102
  for (const item of towers) {
    let [x, z, y, w, h, d, , rot = 0] = item
    // Fork the sequence per site so annex and plant-room counts never
    // affect the style, finish or roof equipment of an adjacent plot.
    const rnd = random(
      citySeed ^
        Math.imul(Math.floor(27 * x), 367) ^
        Math.imul(Math.floor(19 * z), 7417),
    )
    const n = rnd(),
      near = Math.abs(x) < 2100 && z < 3500 && z > -4200
    // Change the roof ridge orientation without changing its reserved lot.
    if (
      item.model == null &&
      chalet &&
      (d > w * 1.09 || (w < d * 1.19 && n < 0.46))
    ) {
      const width = w
      w = d
      d = width
      rot += Math.PI * 0.5
    }
    let k
    if (h > 27)
      k = gulf
        ? n < 0.39
          ? 5
          : n < 0.7
            ? 6
            : 7
        : coastalIndia
          ? n < 0.38
            ? 5
            : n < 0.56
              ? 4
              : n < 0.81
                ? 3
                : 7
          : port
            ? n < 0.58
              ? 5
              : n < 0.85
                ? 0
                : 7
            : n < 0.32
              ? 5
              : n < 0.56
                ? 6
                : n < 0.85
                  ? 7
                  : 3
    else if (
      n <
      (mountain ? 0.68 : holiday ? 0.57 : gulf ? 0.02 : metro ? 0.038 : 0.19)
    )
      k = 1
    else if (
      n < (mountain ? 0.8 : holiday ? 0.74 : gulf ? 0.14 : metro ? 0.135 : 0.38)
    )
      k = 2
    else k = n < 0.69 ? 0 : n < 0.84 ? 3 : 4
    if (item.terrace != null)
      k = coastalIndia
        ? n < 0.23
          ? 3
          : n < 0.71
            ? 0
            : 4
        : port
          ? n < 0.71
            ? 0
            : 2
          : gulf
            ? n < 0.39
              ? 4
              : 0
            : item.terrace === 1 && n < 0.75
              ? 1
              : 0
    if (port && w > 23 && h < 17) k = 2

    if (h > 32 && k >= 5 && n < 0.4) k = n < 0.18 ? 8 : 9
    if (k === 0 && w > 17 && d > 14 && n > 0.42) k = 10
    if (chalet)
      k = n < 0.41 ? 1 : n < 0.7 ? 11 : n < 0.89 ? 12 : n < 0.97 ? 0 : 3
    if (emirate) {
      if (item.crown) k = 12 + item.crown
      else if (h > 42)
        k = [3, 5, 6, 7, 8, 9, 14, 15, 16, 17][Math.floor(n * 10)]
      else if (h > 24) k = n < 0.45 ? 3 : n < 0.75 ? 10 : 9
      else if (n < 0.32) k = 11
      else if (k === 1 || k === 2) k = 4
    }
    if (port && k === 2 && h < 15 && n > 0.55) k = n > 0.84 ? 11 : 3
    if (item.model != null) k = item.model
    // Hipped timber houses are shared by coastal and mountain villages.
    if (k === 11 && !(port || chalet || emirate)) k = 19
    if (k === 12 && !chalet) k = 18
    // Reserve the projecting four-storey gallery for buildings tall
    // enough to fit real rooms. Keep service wings and towers independent.
    if (
      (metro || coastalIndia || gulf) &&
      near &&
      !item.annex &&
      (k === 0 || k === 3 || k === 10 || k === 20) &&
      w > 10 &&
      d > 9 &&
      h >= 15 &&
      h <= 23 &&
      n < (coastalIndia ? 0.52 : 0.31)
    )
      k = 22
    if (k !== 35) k = blockProfile(c, item, k)
    k = districtProfile22(c, item, urbanProfile(c,item,k))
    const slot = regionalSlot(kit, item, k)
    if(slot >= 0) k = firstLocal + slot
    const colors =
      (slot >= 4 && kit.designs[slot] !== 17) ||
      k === 36 || k === 38 || k === 40 || k === 42 || k === 43 ||
      (k >= 31 && k <= 33) ||
      k === 27 ||
      k === 26 ||
      k === 23 ||
      (k >= 5 &&
        k < 18 &&
        k !== 10 &&
        k !== 11 &&
        k !== 12 &&
        !(coastalIndia && k === 5))
        ? glass
        : stone
    if ((k === 26 || k === 27 || k === 23 || k === 34) && rnd() > 0.5)
      rot += Math.PI
    // Nearby parcels share partly correlated paint choices. The independent
    // plot RNG still gives each wall its own variation. Reversing asymmetric
    // profiles around their centre keeps them inside the original plan.
    const broad = Math.sin(x*.0045+z*.0027+citySeed)+.37*Math.cos(x*.0077-z*.0067)
    const draw = rnd()
    const tint = draw<.57
      ? colors[Math.floor(draw*colors.length/.57)]
      : colors[Math.min(colors.length-1, Math.floor((.5+broad*.34)*colors.length))]
    if(k>=36 && !item.crown && n>.5)rot+=Math.PI
    const selected=selectParcel(item,k)
    const design=siteDesign26(id,x,z)
    if(design && !item.civic && !item.crown) {
      const [name,col]=design
      let index=specials.get(name)
      if(index===undefined){
        index=groups.length
        specials.set(name,index)
        groups.push([])
      }
      groups[index].push([x,z,y,w,h,d,col,rot])
      continue
    }
    const address=parcelKey(x,z,kit.seed^0x2d106)
    // Let each property weather independently while keeping its local palette.
    // Preserve hand-painted landmark finishes.
    const patina=(col)=>{
      const tone=.87+(address&255)*.00093
      const r=Math.min(255,Math.round((col>>16)*tone+((address>>>8)&15)))
      const g=Math.min(255,Math.round(((col>>8)&255)*tone+((address>>>12)&7)))
      const b=Math.min(255,Math.round((col&255)*tone+((address>>>16)&15)))
      return (r<<16)|(g<<8)|b
    }
    if(selected>=0){
      // Combine three intersecting wings in one draw per plan. Keep the
      // original collision envelope, including roof height, unchanged.
      const course=rnd()
      const turn=course<.25?0:course<.5?1:course<.75?2:3
      const col=(selected>=32 && [0,3,6,10,14].includes(selected%16) ? glass : stone)
      const finish=col[(Math.floor(rnd()*col.length)+selected)%col.length]
      groups[firstParcel+selected].push([x,z,y,turn%2?d:w,h,turn%2?w:d,reserve26(firstParcel+selected,patina(finish),address),rot+turn*Math.PI/2])
      continue
    }
    groups[k].push([x,z,y,w,h,d,reserve26(k,item.civic||item.crown?tint:patina(tint),address),rot])
    const top = y + h
    function add(u, v, a, b, l, dy, col) {
      equipment.push([
        x + u * Math.cos(rot) - v * Math.sin(rot),
        z + u * Math.sin(rot) + v * Math.cos(rot),
        top + dy,
        a,
        b,
        l,
        col,
        rot,
      ])
    }
    if (item.annex) continue
    // Market awnings, tarpaulins and sheltered drying terraces occupy the
    // same instanced box batch as other rooftop equipment.
    if (near && item.terrace === 2 && (k === 0 || k === 3 || k === 20)) {
      const span = k === 0 ? 0.87 : k === 20 ? 0.51 : 0.63
      const offset = k === 20 ? -0.185 * w : 0
      const sheet = [0x4b819b, 0x89503d, 0x31587c, 0xe2d1a3, 0x63857c][
        Math.floor(rnd() * 5)
      ]
      if (n < 0.53) {
        add(offset, 0.064 * d, w * span, 0.19, d * 0.43, 0.23, sheet)
        add(offset, -0.097 * d, w * span, 0.15, 0.15, 0.41, 0xc6b28b)
        add(offset, 0.246 * d, w * span, 0.15, 0.15, 0.41, 0xb2a586)
      }
      if (n > 0.31 && k !== 20 && h > 9) {
        const below = k === 3 ? 0.43 : 0.497
        add(-0.12 * w, below * d, 0.63 * w, 0.37, 0.83, 6.33 - h, sheet)
      }
      if (n < 0.53) continue
    }
    if (k >= 23) {
      // Small architecture is close-range only and uses the existing
      // equipment batch. The bases follow their own terrace level.
      if (near && k === 28) {
        const colour = gulf ? 0xddc591 : coastalIndia ? 0xe5d8bc : 0xb3b6ae
        for (const [tier, edge] of [
          [0.431, 0.477],
          [0.603, 0.301],
          [0.777, 0.105],
        ]) {
          add(
            -0.045 * w,
            edge * d,
            0.888 * w,
            0.54,
            0.177,
            (tier - 1) * h,
            colour,
          )
          if (n > 0.36)
            add(
              w * (tier - 0.66),
              (edge - 0.06) * d,
              w * 0.33,
              0.72,
              0.069 * d,
              (tier - 1) * h,
              0x4e693d,
            )
        }
        if (n < 0.72)
          add(
            -0.119 * w,
            -0.286 * d,
            0.374 * w,
            0.045 * h,
            0.23 * d,
            -0.05 * h,
            0x456475,
          )
      }
      if (near && k === 29 && n < 0.76) {
        add(
          -0.129 * w,
          0.356 * d,
          w * 0.38,
          0.16,
          d * 0.162,
          -0.464 * h,
          n < 0.44 ? 0x437985 : 0xb46a42,
        )
        add(
          0.362 * w,
          0.014 * d,
          0.16 * w,
          0.78,
          0.17 * d,
          -0.159 * h,
          0xb9b09b,
        )
      }
      if (near && k === 30 && n > 0.47) {
        add(
          -w * 0.196,
          0.43 * d,
          w * 0.57,
          0.21,
          0.134 * d,
          -0.536 * h,
          0x6f5140,
        )
        add(
          -w * 0.196,
          0.493 * d,
          w * 0.57,
          0.49,
          0.13,
          -0.536 * h + 0.18,
          0x4f3629,
        )
      }
      if (k === 23 && h >= 25) {
        const metal = n < 0.42 ? 0xad9481 : 0xe7e4d6
        for (const u of [0.021, 0.168, 0.311])
          add(
            u * w,
            0.443 * d,
            0.018 * w,
            0.69 * h,
            0.042 * d,
            -0.805 * h,
            metal,
          )
      }
      continue
    }
    if (k === 22) {
      // A stair head, header tanks, and the top of a vertical service
      // shaft. These share the existing box and cylinder instance batches.
      const deck = -0.08 * h
      add(-0.23 * w, -0.09 * d, 0.26 * w, -deck, 0.31 * d, deck, 0xd3c3a7)
      add(-0.23 * w, -0.09 * d, 0.28 * w, 0.18, 0.34 * d, -0.06, 0xbab2a9)
      add(
        0.27 * w,
        0.397 * d,
        0.13 * w,
        0.74 * h,
        0.19 * d,
        -0.82 * h,
        0xaca79e,
      )
      for (const offset of n < 0.25 ? [0.12, 0.28] : [0.19]) {
        const u = w * offset,
          v = -0.13 * d
        vents.push([
          x + u * Math.cos(rot) - v * Math.sin(rot),
          z + u * Math.sin(rot) + v * Math.cos(rot),
          top + deck,
          1.43,
          1.22,
          1.43,
          n < 0.18 ? 0x337391 : 0x32393b,
        ])
      }
      continue
    }
    if (k === 21) {
      add(0, 0, 0.18, 1.3, 0.18, -0.14, 0x927548)
      add(0, 0, 0.88, 0.13, 0.15, 0.73, 0x927548)
      continue
    }
    if (k === 18 || k === 19 || k === 20) {
      const timber = n > 0.44 ? 0x523727 : 0x825d3e
      if (near && k === 18 && n < 0.69) {
        add(w * 0.18, 0, 0.79, 1.7, 0.85, -0.95, timber)
        add(0, 0, w * 0.96, 0.18, 0.35, -0.086, timber)
      }
      if (near && k === 19 && n < 0.52) {
        add(0, d * 0.42, w * 0.67, 0.25, d * 0.14, -h * 0.36, timber)
        add(0, d * 0.485, w * 0.67, 0.59, 0.12, -h * 0.36 + 0.23, timber)
      }
      if (near && k === 20 && n > 0.35) {
        add(-w * 0.16, 0, w * 0.22, 0.86, d * 0.31, 0, 0x8c8b80)
        add(-w * 0.16, 0, w * 0.23, 0.11, d * 0.32, 0.85, 0xcdcbc1)
        if (h > 12 && w > 10 && n > 0.6) {
          // Pergola and knee wall on the lower terrace.
          add(w * 0.29, -0.487 * d, w * 0.41, 0.65, 0.22, -0.17 * h, 0xcabda5)
          add(w * 0.487, 0, 0.22, 0.65, d * 0.96, -0.17 * h, 0xcabda5)
          add(
            w * 0.29,
            -0.19 * d,
            w * 0.36,
            0.15,
            d * 0.43,
            -0.17 * h + 1.94,
            n > 0.8 ? 0x46808a : 0x984e31,
          )
          for (const v of [-0.38, 0])
            add(0.45 * w, v * d, 0.13, 2, 0.13, -0.17 * h, 0x483c37)
        }
      }
      continue
    }
    if (chalet && (k === 1 || k === 11 || k === 12)) {
      if (near && n > 0.09) {
        const roof = k === 1 ? 0.72 : k === 11 ? 0.67 : 0.74
        const timber = n < 0.58 ? 0x623d2e : 0x453733
        const awning = y + h * roof
        const chimney = 0.19 * d
        add(-w * 0.24, chimney, 0.86, h * 0.19 + 0.75, 0.9, -h * 0.19, 0x784c3b)
        add(-w * 0.24, chimney, 1.06, 0.2, 1.06, 0.73, 0x4a4039)
        for (const s of [-1, 1]) {
          const front = k === 12 && s < 0
          const edge = k === 12 ? s * 0.39 + 0.102 : s * 0.48
          const offset = front ? -0.265 * w : 0
          add(
            offset,
            edge * d,
            front ? 0.45 * w : w,
            0.32,
            0.41,
            awning - top,
            timber,
          )
          if (h < 10 || Math.abs(x) > 950) continue
          const length = w * (front ? 0.38 : 0.74)
          add(
            offset,
            (edge - s * 0.035) * d,
            length,
            0.21,
            d * 0.105,
            awning - top - 2.64,
            0xd1beab,
          )
          add(
            offset,
            (edge + s * 0.006) * d,
            length,
            0.79,
            0.18,
            awning - top - 2.43,
            timber,
          )
        }
      }
      continue
    }
    if (emirate && k === 11) {
      if (near && n < 0.18)
        add(-w * 0.19, 0, w * 0.25, 0.72, d * 0.31, 0, 0xc2b093)
      continue
    }
    if (port && k === 11) continue
    if (emirate && h > 42) {
      const metal = n > 0.56 ? 0xf0e6d4 : 0xa4bbc2
      if (k === 13 || k === 14 || k === 16 || k === 17) {
        // Contrasting architectural ribs and crown spines give
        // the silhouettes scale even at low angles over the city.
        if (k === 13) {
          for (const s of [-1, 1])
            add(
              s * w * 0.246,
              0,
              w * 0.035,
              h * 0.56,
              d * 0.052,
              -h * 0.94,
              metal,
            )
        } else if (k === 14) {
          for (const s of [-1, 1])
            add(
              -w * 0.354,
              s * d * 0.366,
              w * 0.046,
              h * 0.79,
              d * 0.05,
              -h * 0.88,
              metal,
            )
        } else if (k === 16) {
          add(w * 0.305, 0, w * 0.042, h * 0.83, d * 0.087, -h * 0.88, metal)
        }
      }
      if (k === 3 || k === 8 || k === 9)
        add(
          k === 9 ? -w * 0.18 : 0,
          k === 9 ? d * 0.13 : 0,
          w * 0.21,
          1.6,
          d * 0.22,
          0,
          metal,
        )
      continue
    }
    if (k === 1 || k === 2) {
      if (near && k === 1 && n > 0.08)
        add(w * 0.23, d * 0.17, 1.1, 1.12, 1.09, -0.74, 0x685e54)
      continue
    }
    if (coastalIndia && near && n < 0.48 && k !== 4) {
      vents.push([
        x,
        z,
        top,
        1.86,
        1.54,
        1.86,
        night ? 0x203048 : n < 0.24 ? 0x273234 : 0x3f638c,
      ])
      if (w > 14) add(-0.22 * w, 0.16 * d, 0.16 * w, 1.32, 0.2 * d, 0, 0xd2c4ac)
    }

    if (
      near &&
      k !== 4 &&
      k !== 10 &&
      h > 10 &&
      h < 36 &&
      Math.abs(x) < 800 &&
      n < 0.52
    ) {
      const a = k === 3 ? 0.34 : 0.435
      add(-w * a, 0, 0.38, 0.54, d * a * 2, 0, 0xc4b9a3)
      add(w * a, 0, 0.38, 0.54, d * a * 2, 0, 0xbbbaa9)
      add(0, -d * a, w * a * 2, 0.54, 0.38, 0, 0xb1aca1)
      add(0, d * a, w * a * 2, 0.54, 0.38, 0, 0xd6d0bd)
    }
    if (item.terrace != null) {
      if (near && n < 0.25 && !coastalIndia)
        add(0.14 * w, 0.06 * d, 0.32 * w, 0.71, 0.32 * d, 0, 0x58656a)
      continue
    }
    // Tapered crowns have no usable roof deck for plant equipment.
    if (gulf && k >= 5 && k < 8) continue
    if (near || h > 50) {
      const s = k === 4 ? 0.23 : 0.19 + 0.21 * n
      const u = k === 4 ? -w * 0.24 : k >= 5 ? 0 : w * (n - 0.5) * 0.43,
        v = k === 4 ? -d * 0.24 : k >= 5 ? 0 : d * (0.5 - n) * 0.41
      add(
        u,
        v,
        w * s,
        0.91 + 1.7 * rnd(),
        d * s,
        0,
        night ? 0x243446 : n > 0.63 ? 0x647179 : 0x9a958e,
      )
      if (k >= 5 && h > 55 && n < 0.72) {
        add(u, v, 0.36, Math.min(11, h * 0.12), 0.36, 1, 0x64737c)
      } else if (near && k !== 4 && w > 16) {
        add(
          w * 0.265,
          d * 0.165,
          w * 0.115,
          0.61,
          d * 0.31,
          k === 10 ? -0.22 * h : 0.04,
          night ? 0x0e1720 : 0x59717d,
        )
        if (n < 0.52)
          vents.push([
            x + u * Math.cos(rot) - v * Math.sin(rot),
            z + u * Math.sin(rot) + v * Math.cos(rot),
            top + 1.56,
            2.6,
            1.24,
            2.6,
            night ? 0x1b2634 : 0x414e55,
          ])
      }
    }
  }
  const shapes = [
    building(
      [
        [0, 1],
        [0.93, 1],
        [0.93, 0.97],
        [1, 0.97],
        [1, 0],
      ],
      0,
    ),
    building(
      [
        [0, 1],
        [0.73, 1],
        [1, 0.9, 0],
      ],
      4,
    ),
    building(
      [
        [0, 1],
        [0.86, 1],
        [1, 0.61, 0],
      ],
      2,
    ),
    building(
      [
        [0, 1],
        [0.18, 1],
        [0.18, 0.87],
        [0.82, 0.87],
        [0.82, 0.73],
        [1, 0.73],
        [1, 0],
      ],
      3,
    ),
    building(
      [
        [0, 1],
        [1, 1],
        [1, 0, 0, -0.24, -0.24],
      ],
      0,
      court,
    ),
    building(
      [
        [0, 1],
        [0.19, 1],
        [0.19, 0.82],
        [0.89, 0.82],
        [0.89, 0.56],
        [1, 0.56],
        [1, 0],
      ],
      1,
    ),
    building(
      [
        [0, 1],
        [0.15, 1],
        [0.15, 0.89],
        [0.92, 0.78],
        [1, 0.55],
        [1, 0],
      ],
      1,
      cut,
    ),
    building(
      [
        [0, 1],
        [0.65, 0.92],
        [0.65, 0.74, 0.92, 0.09],
        [0.9, 0.74, 0.92, 0.09],
        [0.9, 0.55, 0.56, 0.13],
        [1, 0.55, 0.56, 0.13],
        [1, 0, 0, 0.13],
      ],
      1,
    ),
  ]
  // District silhouettes stay inside the individual obstacle envelopes.

  // Curved glass curtain wall, an offset two-height slab, and a stepped
  // residential plan. The latter keeps re-entrant walls in permanent shade.
  const ellipse = Array.from({ length: 14 }, (_, i) => [
    Math.cos((i * Math.PI) / 7),
    Math.sin((i * Math.PI) / 7),
  ])
  shapes[8] = building(
    [
      [0, 1],
      [0.116, 1],
      [0.116, 0.84],
      [0.76, 0.88],
      [0.76, 0.82],
      [0.93, 0.82],
      [0.93, 0.72],
      [0.98, 0.72],
      [0.98, 0.51],
      [1, 0.51],
      [1, 0],
    ],
    1,
    ellipse,
  )
  shapes[9] = building(
    [
      [0, 1],
      [0.158, 1],
      [0.158, 0.93, 0.71, 0, 0.13],
      [0.612, 0.93, 0.71, 0, 0.13],
      [0.612, 0.69, 0.69, -0.12, 0.13],
      [0.933, 0.69, 0.69, -0.12, 0.13],
      [0.933, 0.485, 0.44, -0.192, 0.13],
      [1, 0.485, 0.44, -0.192, 0.13],
      [1, 0, 0, -0.192, 0.13],
    ],
    1,
    cut,
  )
  // Staggered apartment wings with an exposed stair bay. The lower wing
  // receives its own roof equipment at its actual terrace height.
  shapes[10] = compoundShape([
    building(
      [
        [0, 0.66, 0.82, -0.17],
        [0.96, 0.66, 0.82, -0.17],
        [0.96, 0.62, 0.78, -0.17],
        [1, 0.62, 0.78, -0.17],
        [1, 0, 0, -0.17],
      ],
      3,
    ),
    building(
      [
        [0, 0.37, 0.79, 0.315, -0.105],
        [0.78, 0.37, 0.79, 0.315, -0.105],
        [0.78, 0, 0, 0.315, -0.105],
      ],
      0,
    ),
    building(
      [
        [0, 0.19, 0.2, -0.21, 0.4],
        [0.91, 0.19, 0.2, -0.21, 0.4],
        [0.91, 0, 0, -0.21, 0.4],
      ],
      0,
    ),
  ])
  if (gulf) {
    shapes[5] = building(
      [
        [0, 1],
        [0.145, 1],
        [0.145, 0.78],
        [0.71, 0.67],
        [0.71, 0.54],
        [0.86, 0.49],
        [0.86, 0.32],
        [0.97, 0.27],
        [0.97, 0.13],
        [1, 0],
      ],
      1,
      cut,
    )
    shapes[6] = building(
      [
        [0, 1],
        [0.13, 1],
        [0.13, 0.79],
        [0.52, 0.95],
        [0.91, 0.64],
        [1, 0.21],
        [1, 0],
      ],
      1,
      cut,
    )
    shapes[7] = building(
      [
        [0, 1],
        [0.25, 1],
        [0.25, 0.72, 0.89, 0.08],
        [0.69, 0.7, 0.87, 0.08],
        [0.69, 0.53, 0.5, 0.14, 0.13],
        [0.91, 0.47, 0.5, 0.14, 0.13],
        [0.91, 0.23, 0.22, 0.14, 0.13],
        [1, 0.23, 0.22, 0.14, 0.13],
        [1, 0, 0, 0.14, 0.13],
      ],
      1,
    )
  } else if (coastalIndia) {
    shapes[5] = building(
      [
        [0, 1],
        [0.17, 1],
        [0.17, 0.88],
        [0.93, 0.88],
        [0.93, 0.63, 0.71],
        [1, 0.63, 0.71],
        [1, 0],
      ],
      3,
      cut,
    )
    shapes[7] = building(
      [
        [0, 1],
        [0.12, 1],
        [0.12, 0.92],
        [0.82, 0.92],
        [0.82, 0.72, 0.69],
        [1, 0.72, 0.69],
        [1, 0],
      ],
      1,
    )
  } else if (port) {
    shapes[5] = building(
      [
        [0, 1],
        [0.12, 1],
        [0.12, 0.92],
        [0.97, 0.92],
        [0.97, 0.81],
        [1, 0.81],
        [1, 0],
      ],
      1,
    )
    shapes[2] = building(
      [
        [0, 1],
        [0.928, 1],
        [1, 0.91, 0],
      ],
      2,
    )
    shapes[7] = building(
      [
        [0, 1],
        [0.22, 1],
        [0.22, 0.85, 0.54, 0, 0.19],
        [1, 0.85, 0.54, 0, 0.19],
        [1, 0, 0, 0, 0.19],
      ],
      1,
    )
  }
  if (chalet) {
    // Project the gables beyond the timber walls. The short hip and
    // asymmetric ridge distinguish farm buildings from village houses.
    shapes[1] = building(
      [
        [0, 0.88, 0.82],
        [0.72, 0.88, 0.82],
        [0.72, 1],
        [0.744, 1],
        [1, 1, 0],
      ],
      4,
    )
    shapes[11] = building(
      [
        [0, 0.91, 0.84],
        [0.67, 0.91, 0.84],
        [0.67, 1],
        [0.7, 1],
        [1, 0.43, 0],
      ],
      4,
    )
    // An offset cross-gable extends to the garden side, with its ridge
    // tucked into the main roof and a lower eave over the entrance.
    shapes[12] = compoundShape([
      building(
        [
          [0, 0.89, 0.69, 0, -0.102],
          [0.74, 0.89, 0.69, 0, -0.102],
          [0.74, 1, 0.79, 0, -0.102],
          [0.765, 1, 0.79, 0, -0.102],
          [1, 0.94, 0, 0, -0.102],
        ],
        4,
      ),
      building(
        [
          [0, 0.47, 0.37],
          [0.68, 0.47, 0.37],
          [0.68, 0.51, 0.43],
          [0.704, 0.51, 0.43],
          [0.933, 0.51, 0],
        ],
        4,
      )
        .rotateY(Math.PI / 2)
        .translate(0.147, 0, 0.241),
    ])
  } else if (port) {
    shapes[11] = building(
      [
        [0, 1],
        [0.62, 1],
        [0.62, 0.64, 0.93, -0.18],
        [0.96, 0.64, 0.93, -0.18],
        [0.96, 0.55, 0.75, -0.18],
        [1, 0.55, 0.75, -0.18],
        [1, 0, 0, -0.18],
      ],
      0,
    )
  } else if (emirate) {
    shapes[11] = building(
      [
        [0, 1],
        [0.55, 1],
        [0.55, 0.62, 0.86, -0.19],
        [0.91, 0.62, 0.86, -0.19],
        [0.91, 0.38, 0.54, -0.19],
        [1, 0.38, 0.54, -0.19],
        [1, 0, 0, -0.19],
      ],
      0,
    )
    // Alternating setbacks lead into a narrow spire at the tallest centre.
    const steps = [
      [0, 1],
      [0.065, 1],
    ]
    for (let j = 0; j < 9; j++) {
      const size = 0.894 - 0.088 * j,
        x = 0.045 * Math.sin(j * 1.94) * (1 - j / 10)
      steps.push(
        [0.065 + j * 0.092, size, size, x],
        [0.065 + (j + 1) * 0.092, size, size, x],
      )
    }
    steps.push([0.93, 0.072], [1, 0.014], [1, 0])
    shapes[13] = building(steps, 1, cut)
    // A blade with a slanted crown, a pair of staggered towers on one
    // podium, a swept-back crescent and a terraced residential tower.
    shapes[14] = building(
      [
        [0, 1],
        [0.105, 1],
        [0.105, 0.8, 0.78],
        [0.72, 0.8, 0.78],
        [0.99, 0.116, 0.78, -0.342],
        [1, 0.083, 0.76, -0.358],
        [1, 0, 0, -0.358],
      ],
      1,
    )
    const podium = building(
      [
        [0, 1],
        [0.134, 1],
        [0.134, 0],
      ],
      0,
    )
    const twins = [podium]
    for (const side of [-1, 1]) {
      const x = 0.251 * side,
        h = side < 0 ? 0.768 : 1
      twins.push(
        building(
          [
            [0.134, 0.397, 0.79, x],
            [h - 0.055, 0.397, 0.79, x],
            [h - 0.055, 0.321, 0.64, x],
            [h, 0.321, 0.64, x],
            [h, 0, 0, x],
          ],
          1,
          cut,
        ),
      )
    }
    shapes[15] = T.mergeGeometries(twins)
    twins.forEach((piece) => piece.dispose())
    shapes[16] = building(
      [
        [0, 1],
        [0.12, 1],
        [0.12, 0.78, 0.85, -0.081],
        [0.32, 0.91, 0.79, -0.027],
        [0.56, 0.81, 0.66, 0.025],
        [0.76, 0.57, 0.51, 0.137],
        [0.92, 0.29, 0.38, 0.266],
        [1, 0.057, 0.18, 0.375],
        [1, 0, 0, 0.375],
      ],
      1,
      ellipse,
    )
    shapes[17] = building(
      [
        [0, 1],
        [0.18, 1],
        [0.18, 0.93, 0.82],
        [0.48, 0.93, 0.82],
        [0.48, 0.76, 0.82, 0.085],
        [0.77, 0.76, 0.82, 0.085],
        [0.77, 0.51, 0.82, 0.21],
        [1, 0.51, 0.82, 0.21],
        [1, 0, 0, 0.21],
      ],
      3,
    )
  }
  // Clipped gables with a steeper lower pitch, four-sided pavilion roofs
  // and setback terraces with their own stair tower. Also used for annexes.
  shapes[18] = building(
    [
      [0, 0.91, 0.89],
      [0.67, 0.91, 0.89],
      [0.715, 1],
      [0.883, 0.94, 0.66],
      [1, 0.89, 0],
    ],
    5,
  )
  shapes[19] = building(
    [
      [0, 0.88, 0.83],
      [0.72, 0.88, 0.83],
      [0.756, 1],
      [0.862, 0.784, 0.69],
      [1, 0.23, 0],
    ],
    6,
  )
  shapes[20] = building(
    [
      [0, 1],
      [0.83, 1],
      [0.83, 0.57, 0.81, -0.185, 0.06],
      [1, 0.57, 0.81, -0.185, 0.06],
      [1, 0, 0, -0.185, 0.06],
    ],
    0,
  )
  if (groups[21].length)
    shapes[21] = building(
      [
        [0, 0.87],
        [0.355, 0.87],
        [0.355, 0.96],
        [0.379, 0.96],
        [0.379, 0.84],
        [0.575, 0.84],
        [0.575, 1],
        [0.61, 1],
        [0.693, 0.63],
        [1, 0.03],
        [1, 0],
      ],
      7,
      cut,
    )
  if (groups[22].length) {
    // Recess the glazing between actual projecting balcony decks. High
    // and low sun then illuminate the soffit and exposed edge separately.
    const pieces = [
      building(
        [
          [0, 0.96, 0.79],
          [0.92, 0.96, 0.79],
          [0.92, 0],
        ],
        9,
      ),
    ]
    for (let i = 0; i <= 4; i++) {
      const h = 0.2 + i * 0.18
      for (const side of [-1, 1]) {
        const x = 0.042 * side,
          z = 0.44 * side
        const slab = new T.BoxGeometry(0.89, 0.024, 0.116).toNonIndexed()
        slab.translate(x, h - 0.503, z)
        const { normal, uv } = slab.attributes
        for (let j = 0; j < uv.count; j++)
          uv.setXY(j, normal.getY(j) > 0.5 ? 1 : 0, 10)
        pieces.push(slab)
      }
    }
    shapes[22] = compoundShape(pieces)
  }
  newShapes(groups, shapes)
  for(let slot=0;slot<kit.designs.length;slot++){
    if(!groups[firstLocal+slot].length) continue
    const shape = localModel(kit,slot,building,compoundShape)
    shape.name = id + '-local-' + kit.designs[slot]
    shapes[firstLocal+slot] = shape
  }
  for(let slot=0;slot<48;slot++) {
    const type=firstParcel+slot
    if(groups[type].length)shapes[type]=kitShape(kit,slot,building,compoundShape)
  }
  for(const [name,index] of specials)
    shapes[index]=siteModel26(name,building,compoundShape)
  const material = facade(c, true, sky)
  // A single citywide instance buffer always intersects the camera frustum.
  // Subdivide only the populous types along the approach so the renderer
  // rejects whole groups behind the aeroplane as it crosses the threshold.
  function renderBlocks(items, shape, mat) {
    if (!items.length) return
    // In the default approach view, draw closer opaque facades first.
    // Depth rejection avoids shading windows hidden behind another block.
    // The order is fixed at creation so a turn never rebuilds the buffers.
    if (items.length > 50) items.sort((a,b)=>a[1]-b[1])
    if (items.length < 490) return batch(items, shape, mat)
    const sectors = [[], [], [], []]
    for (const item of items) {
      const side = item[0] < 0 ? 1 : 0
      const band = item[1] < -1680 ? 2 : 0
      sectors[side + band].push(item)
    }
    for (const section of sectors)
      if (section.length) batch(section, shape, mat)
  }
  for (let k = 0; k < groups.length; k++)
    renderBlocks(groups[k], shapes[k], material)
  registerDetails(c,equipment)
  registerDetails(c,vents)
  renderBlocks(equipment, new T.BoxGeometry(), new T.MeshLambertMaterial())
  renderBlocks(
    vents,
    new T.CylinderGeometry(0.5, 0.5, 1, 8),
    new T.MeshLambertMaterial(),
  )
}

// A low, distant neighbourhood layer complements the larger 3D structures.
// Painted only inside the mapped built-up mask, never across a runway.

// Local soil colours are modulated with irregular strips of cultivated land.
// Bake the crop rows, field boundaries, wheel tracks and hedges once.
let ruralSource
export function ruralTile(texture) {
  if (ruralSource) {
    const map = new T.CanvasTexture(ruralSource)
    map.colorSpace = T.SRGBColorSpace
    return farmland(map)
  }
  const tile = texture(768, 768, (g, w, h) => {
    const pick = random(621)
    const range = (a, b) => a + (b - a) * pick()
    const choose = (arr) => arr[Math.floor(pick() * arr.length)]
    const earth = [
      '#8e9165',
      '#947f60',
      '#55774d',
      '#778454',
      '#998969',
      '#bea66b',
      '#626848',
      '#a79a62',
      '#686738',
      '#a28b5a',
      '#687d52',
      '#767451',
      '#969455',
    ]
    const hedge = ['#172816', '#495336', '#243b17', '#414724', '#334f24']
    g.fillStyle = '#4d5335'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < w;) {
      const dx = Math.min(w - i, Math.floor(range(35, 125)))
      for (let j = 0; j < h;) {
        const dy = Math.min(h - j, Math.floor(range(18, 86)))
        g.fillStyle = choose(earth)
        g.fillRect(i + 1, j + 0.5, dx - 1, dy - 1)
        g.save()
        g.beginPath()
        g.rect(i + 1, j + 1, dx - 1, dy - 1)
        g.clip()
        g.translate(i + dx * 0.5, j + dy * 0.5)
        g.rotate((pick() < 0.63 ? 0 : Math.PI * 0.5) + range(-0.072, 0.072))
        const span = Math.max(dx, dy)
        const pitch = range(1.95, 4.4)
        for (let z = -span; z < span; z += pitch) {
          g.fillStyle = pick() < 0.85 ? '#0f160928' : '#f5d29331'
          g.fillRect(-span, z, 2 * span, pitch * 0.36)
        }
        g.fillStyle = '#12170e39'
        for (let z = -span + pick() * 18; z < span; z += 20) {
          g.fillRect(-span, z, 2 * span, 0.44)
          g.fillRect(-span, z + 2, 2 * span, 0.44)
        }
        g.restore()
        if (pick() < 0.4) {
          g.fillStyle = '#cfb48d'
          g.fillRect(i, j, dx, range(0.8, 1.9))
        }
        if (pick() < 0.48) {
          for (let k = 0; k < dx; k += range(2, 5.5)) {
            const radius = range(1, 3.2)
            g.beginPath()
            g.arc(i + k, j + range(-1, 1), radius, 0, 6.29)
            g.fillStyle = choose(hedge)
            g.fill()
          }
        }
        j += dy
      }
      if (pick() < 0.27) {
        g.fillStyle = '#ad9f82'
        g.fillRect(i, 0, range(1.55, 3.7), h)
      }
      i += dx
    }
  })
  ruralSource = tile.image
  return farmland(tile)
}

// The land survey has one class per 40 m cell. Filter the edges over
// three cells so roads can connect small clusters across unbuilt ground.
// A separable sliding box uses constant work per pixel. Keep the measured
// built-up cores at full strength and reserve the low values for lanes.
export function villageEdges26(cover,n=384) {
  const rows = new Uint8Array(n*n), lanes = new Uint8Array(n*n)
  for(let y=0;y<n;y++){
    const base=y*n
    let count=0
    for(let x=-3;x<n;x++){
      if(x+3<n && cover[base+x+3]===4)count++
      if(x>=4 && cover[base+x-4]===4)count--
      if(x>=0)rows[base+x]=count
    }
  }
  for(let x=0;x<n;x++){
    let count=0
    for(let y=-3;y<n;y++){
      if(y+3<n)count+=rows[(y+3)*n+x]
      if(y>=4)count-=rows[(y-4)*n+x]
      if(y<0)continue
      const i=y*n+x
      lanes[i]=cover[i]===4 ? 255 : cover[i]===7 ? 0 : Math.min(116,6*count)
    }
  }
  return lanes
}
// Restrict procedural paving to inhabited plots. The 40 m land survey
// identifies developed land even on empty roadsides and sports fields.
// Bake the occupied neighbourhood once into the existing blue channel.
// Surveyed roads in cityContact remain continuous across empty ground.
export function occupiedStreets26(cover, buildings, n=384) {
  const lanes=villageEdges26(cover,n)
  if(!buildings)return lanes
  const occupancy=new Uint16Array(n*n)
  for(const plot of buildings){
    const u=plot[0]/40+n*.5-.5, v=plot[1]/40+n*.5-.5
    const x=Math.round(u),y=Math.round(v)
    for(let j=Math.max(0,y-2);j<=Math.min(n-1,y+2);j++){
      const dy=(v-j)*(v-j)
      for(let i=Math.max(0,x-2);i<=Math.min(n-1,x+2);i++){
        const weight=1-((u-i)*(u-i)+dy)*.263
        if(weight<=0)continue
        const k=j*n+i
        occupancy[k]=Math.min(255,occupancy[k]+199*weight*weight)
      }
    }
  }
  for(let i=0;i<lanes.length;i++){
    if(!lanes[i])continue
    const density=occupancy[i]/255
    lanes[i]=Math.round(lanes[i]*density)
  }
  return lanes
}
function landClasses(geo,buildings,extended=false,runways) {
  const village26=occupiedStreets26(geo.cover,buildings)
  if(extended && buildings){
    // Give each real cluster a dry yard and access spurs, even where the
    // coarse survey labels small homes as pasture. Each footprint decays
    // over two survey cells. Do not add a continuous street grid.
    for(const [x,z] of buildings){
      const u=x/40+191.5,v=z/40+191.5
      for(let j=Math.max(0,Math.ceil(v-2));j<=Math.min(383,v+2);j++){
        const row=j*384
        for(let i=Math.max(0,Math.ceil(u-2));i<=Math.min(383,u+2);i++){
          const a=row+i
          if(geo.cover[a]===7 || geo.cover[a]===9 || village26[a]===255)continue
          const weight=1-((i-u)**2+(j-v)**2)*.26
          if(weight>0)village26[a]=Math.min(255,village26[a]+164*weight*weight)
        }
      }
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 384
  const g = canvas.getContext('2d')
  const pixels = g.createImageData(384, 384),
    masks = pixels.data
  for (let i = 0; i < geo.cover.length; i++) {
    const k = geo.cover[i]
    // Sub-cell shoreline interpolation from the four neighbouring samples.
    // Keep narrow streams connected without adding taps to the pixel shader.
    let water = k === 7 ? 143 : 0
    if (i % 384 && geo.cover[i - 1] === 7) water += 28
    if (i % 384 !== 383 && geo.cover[i + 1] === 7) water += 28
    if (geo.cover[i - 384] === 7) water += 28
    if (geo.cover[i + 384] === 7) water += 28
    masks[i * 4] = water
    masks[i * 4 + 1] = k === 3 ? 255 : k === 2 ? 95 : 0
    masks[i * 4 + 2] = village26[i]
    // A zero alpha canvas pixel erases all three packed survey channels.
    masks[i * 4 + 3] = k === 0 || k === 9 ? 255 : k===4?40:100
  }
  g.putImageData(pixels, 0, 0)
  const map = new T.CanvasTexture(landRaster44(geo,canvas,runways))
  map.flipY = false
  map.colorSpace = ''
  map.needsUpdate = true
  return map
}

function foliageStamp(dry, night) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 48
  const g = tile.getContext('2d')
  const r = random(439)
  const shade = g.createRadialGradient(27, 30, 3, 27, 30, 21)
  shade.addColorStop(0, '#131c20e0')
  shade.addColorStop(0.63, '#0a121995')
  shade.addColorStop(1, '#101c2300')
  g.fillStyle = shade
  g.fillRect(0, 0, 48, 48)
  const tones = night
    ? ['#171f2c', '#192736', '#1e2c39', '#273443']
    : dry
      ? ['#393d28', '#525a39', '#777542', '#9e914f']
      : ['#243923', '#394d2a', '#556a32', '#76873d']
  for (let i = 0; i < 190; i++) {
    const a = r() * 6.28,
      d = Math.sqrt(r()) * 16,
      x = Math.cos(a) * d,
      y = Math.sin(a) * d
    g.fillStyle =
      tones[
        Math.max(0, Math.min(3, Math.floor(r() * 2.5 - (x + y) * 0.066 + 0.31)))
      ]
    g.beginPath()
    g.arc(21 + x, 19 + y, 1 + r() * 3.8, 0, 6.29)
    g.fill()
  }
  return tile
}
// Fit a top-down, pre-lit yard into a single existing surveyed block.
export function plotVariant27(seed,x,z,parking,night,dry){
  const key=parcelKey(x,z,seed)
  return {
    column:((key>>>9) ^ (key>>>20)) & 3, turn:(key>>>24)&3, mirror:!!(key&8),
    row:night?3:dry?0:2,
    blend:night?.83:parking?.99:dry?.23+.54*((key>>4)&1):.72+.14*(key&1)
  }
}
function stamp27(g,image,plan,x,y,w,h){
  const size=image.width/4
  g.save()
  g.translate(x+w*.5,y+h*.5)
  g.scale(w,h)
  g.rotate(Math.PI*.5*plan.turn)
  if(plan.mirror)g.scale(-1,1)
  g.globalAlpha=plan.blend
  g.drawImage(image,plan.column*size+1,plan.row*size+1,size-2,size-2,-.5,-.5,1,1)
  g.restore()
}
function roofField27(image,seed){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=768
  const g=canvas.getContext('2d')
  g.fillStyle='#938979'
  g.fillRect(0,0,768,768)
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){
    const plan=plotVariant27(seed,x,y,false,false,true)
    plan.row=1
    plan.blend=.95
    stamp27(g,image,plan,x*96+2,y*96+2,92,92)
  }
  const mat=new T.CanvasTexture(canvas)
  mat.colorSpace=T.SRGBColorSpace
  return mat
}
let lastDistrict
export function streets(c, surface, texture, contacts,runways) {
  const night = c.time === 'Night',
    dry = desert.has(c.a.id),
    trop = tropical.has(c.a.id)
  const gardens = ['INN', 'ZRH', 'PBH', 'KTM'].includes(c.a.id)
  // A daylight survey already supplies every plot in the map shader.
  // Keep the same seeded parcel boundaries for CPU placement, without
  // rasterising an atlas or allocating a canopy brush no draw will read.
  const registered53=!!(c.geo?.photo38 && !night && c.erosion42!==false)
  const size = registered53 ? 1 : c.overflight || (navigator.deviceMemory || 8) < 5 ? 1024 : 1536
  const use27=!registered53&&usesParcels27(c)
  const art27=use27 && parcelImage27()
  const gulf27=!!(art27 && !night && ['DOH','DXB'].includes(c.a.id))
  const seed27=cityKit(c.a.id).seed
  const key = c.a.id + (night ? 'N' : 'D') + size + (art27?'P':'')
  const parcels = lastDistrict?.key === key ? lastDistrict.parcels : []
  const atlas =
    lastDistrict?.key === key
      ? new T.CanvasTexture(lastDistrict.source)
      : texture(size, size, (g) => {
          const w = 1024,
            h = 1024
          g.scale(size / w, size / h)
          const crown = registered53 ? null : foliageStamp(dry, night)
          const r = random(c.a.len * 593),
            estate = random(c.a.len * 417),
            layout = random(c.a.len * 881)
          const crowded =
            indianCoast.has(c.a.id) || ['DEL', 'HYD', 'BLR'].includes(c.a.id)
          g.fillStyle = dry ? '#bdb19a' : trop ? '#788c76' : '#898783'
          g.fillRect(0, 0, w, h)
          const scalars = [0]
          while (scalars.at(-1) < 830)
            scalars.push(scalars.at(-1) + 68 + Math.round(83 * layout()))
          scalars.push(1024)

          // No painted roofs. Ground texture is reserved for kerbs, parking,
          // service yards and vegetation, leaving the buildings fully 3D.
          const tarmac = night
            ? '#49392b'
            : dry
              ? '#665f56'
              : gardens
                ? '#67665f'
                : '#505458'
          const yard = night
            ? ['#1c2633', '#202633', '#272f39']
            : dry
              ? ['#bdad97', '#aea08d', '#cabb9e', '#958e84']
              : gardens
                ? [
                    '#74834d',
                    '#798453',
                    '#7e885a',
                    '#949360',
                    '#657746',
                    '#72854e',
                  ]
                : crowded
                  ? [
                      '#a48e76',
                      '#998979',
                      '#92877a',
                      '#716e65',
                      '#887468',
                      '#838376',
                    ]
                  : ['#8f8b81', '#757d72', '#6f7762', '#9d988a', '#818383']
          g.fillStyle = tarmac
          g.fillRect(0, 0, w, h)
          for (let i = 1; i < scalars.length; i++) {
            const x = scalars[i - 1],
              dx = scalars[i] - x
            const a = i % 3 === 1 ? 10 : 5
            const b = i % 3 === 0 || i === scalars.length - 1 ? 10 : 5
            const streets = []
            parcels.push({ x, dx, streets, margin: Math.max(a, b) })
            let y = 0
            while (y < 1024) {
              const dy = y > 847 ? 1024 - y : Math.floor(70 + layout() * 99)
              const parking =
                layout() < (gardens ? 0.035 : crowded ? 0.049 : 0.105) &&
                dx > 72
              streets.push({ y, dy, parking, a,b })
              if(registered53){y+=dy;continue}
              const left = x + a,
                span = dx - a - b,
                depth = dy - 9
              g.fillStyle = night
                ? '#674c32'
                : dry
                  ? '#dac8aa'
                  : gardens
                    ? '#939174'
                    : '#aaa897'
              g.fillRect(left, y + 4.5, span, depth)
              g.fillStyle = yard[Math.floor(r() * yard.length)]
              g.fillRect(left + 2, y + 6.5, span - 4, depth - 4)
              if (parking) {
                const n = Math.floor(span / 5)
                g.fillStyle = night ? '#272735' : '#616466'
                g.fillRect(left + 3, y + 7, span - 6, depth - 6)
                for (let v = y + 10; v < y + depth - 10; v += 24) {
                  for (let k = 1; k < n - 1; k++) {
                    const u = left + 5 * k
                    g.fillStyle = night ? '#504438' : '#cccbc4'
                    g.fillRect(u, v, 0.47, 8)
                    if (r() < 0.36) continue
                    g.fillStyle = '#131a20bb'
                    g.fillRect(u + 1.4, v + 1.1, 3.55, 7.8)
                    g.fillStyle = night
                      ? '#3f3837'
                      : r() < 0.45
                        ? '#d0cdc3'
                        : r() < 0.24
                          ? '#844939'
                          : '#374550'
                    g.fillRect(u + 0.64, v, 3.42, 7.15)
                    g.fillStyle = '#263342ae'
                    g.fillRect(u + 0.76, v + 1.3, 3, 1.25)
                  }
                }
                // Planted islands interrupt the parking rows, with a short
                // vehicle access lane near the front of each car park.
                for (let v = y + 19; v < y + depth - 10; v += 24) {
                  const gap = left + span * (0.21 + 0.58 * estate())
                  g.fillStyle = night ? '#252a30' : dry ? '#948673' : '#616849'
                  g.fillRect(left + 5, v, gap - left - 12, 3.2)
                  g.fillRect(gap + 7, v, left + span - gap - 12, 3.2)
                  for (
                    let u = left + 8;
                    u < left + span - 5;
                    u += 13 + 9 * estate()
                  ) {
                    if (Math.abs(u - gap) > 9)
                      g.drawImage(crown, u - 5, v - 3, 12, 12)
                  }
                }
              } else {
                // Grouped canopies, driveways and narrow walls at garden edges.
                if (gardens) {
                  const pathX = left + span * (0.3 + 0.38 * estate())
                  const pathY = y + depth * (0.33 + 0.36 * estate())
                  g.fillStyle = night ? '#25292a' : '#b4ad98'
                  g.fillRect(pathX, y + 4, 4.4, pathY - y)
                  g.fillRect(left + 3, pathY, span - 6, 3)
                  // Allotments and orchard hedges on the sheltered side.
                  if (depth > 42 && span > 30 && estate() < 0.64) {
                    const length = Math.min(23, pathX - left - 6)
                    for (let v = pathY + 5; v < y + depth - 3; v += 3.5) {
                      g.fillStyle = night
                        ? '#1e2d25'
                        : estate() < 0.45
                          ? '#968660'
                          : '#476037'
                      g.fillRect(left + 6, v, length, 2.5)
                    }
                  }
                  for (const edge of [left + 4, left + span - 4]) {
                    g.fillStyle = '#17241982'
                    g.fillRect(edge, y + 12, 3, depth - 15)
                    g.fillStyle = night ? '#171d20' : '#455631'
                    g.fillRect(edge - 1, y + 10, 2.8, depth - 15)
                  }
                } else if (crowded && span > 24 && depth > 25) {
                  // Courtyard walls, paved footpaths and dense borders.
                  // Use an independent stream so the parcel alignment and
                  // clearance tests remain identical with or without detail.
                  for (
                    let edge = left + 6;
                    edge < left + span - 8;
                    edge += 13 + 29 * estate()
                  ) {
                    const top = y + 9 + estate() * 7
                    const run = (depth - 14) * (0.32 + 0.62 * estate())
                    g.fillStyle = '#16131263'
                    g.fillRect(edge, top, 3.3, run)
                    g.fillStyle = night ? '#423833' : '#b6aa95'
                    g.fillRect(edge - 1, top, 1.25, run)
                    g.fillStyle = '#e4d1b644'
                    g.fillRect(edge + 2, top, 4, run)
                    g.drawImage(crown, edge - 4, top - 2, 13, 14)
                  }
                  // A line of parked vehicles and covered vendor carts.
                  for (
                    let edge = left + 5;
                    edge < left + span - 12;
                    edge += 8 + 12 * estate()
                  ) {
                    const top = y + depth - 2
                    g.fillStyle = '#17151398'
                    g.fillRect(edge, top + 1, 8, 4.4)
                    g.fillStyle = night
                      ? '#504742'
                      : ['#b7754f', '#457993', '#dad5c3', '#424a52'][
                          Math.floor(estate() * 4)
                        ]
                    g.fillRect(edge, top, 6.9, 3.5)
                    g.fillStyle = '#28292aae'
                    g.fillRect(edge + 1.8, top + 0.28, 1.44, 2.94)
                  }
                }
                for (let k = 0; k < 8; k++) {
                  const x0 = left + 4 + r() * (span - 16),
                    y0 = y + 9 + r() * (depth - 14)
                  g.fillStyle = r() < 0.5 ? '#2129283a' : '#f3e4c333'
                  g.fillRect(
                    x0,
                    y0,
                    Math.min(left + span - 3 - x0, 5 + r() * 36),
                    0.38 + r() * 2.1,
                  )
                }
                const count = Math.floor(r() * (dry ? 9 : gardens ? 57 : 34))
                for (let k = 0; k < count; k++) {
                  const sx = left + 8 + r() * (span - 16),
                    sy = y + 11 + r() * (depth - 13)
                  const radius = 1.4 + r() * 6.9
                  g.drawImage(
                    crown,
                    sx - radius,
                    sy - radius,
                    2.42 * radius,
                    2.52 * radius,
                  )
                }
              }
              if (!night) {
                // Crossing stripes and stop bars stay inside the kerb cuts.
                g.fillStyle = '#d8d5c5b8'
                for (let j = 0; j < 4; j++) {
                  g.fillRect(left + 3 + j * 1.3, y - 3, 0.65, 6)
                  if (a === 10) g.fillRect(x - 7, y + 6 + j * 1.3, 5.8, 0.68)
                }
                g.fillRect(left + 11, y + 0.6, 0.78, 2.8)
                g.fillStyle = '#26282465'
                for (let j = y + 6; j < y + dy - 8; j += 6)
                  g.fillRect(left + 0.05, j, 1.73, 0.38)
              }
              if (a === 10) {
                g.fillStyle = night ? '#986542' : dry ? '#977d56' : '#455a39'
                g.fillRect(x - 1.5, y + 5, 3, dy - 10)
                g.fillStyle = night ? '#ba8853' : '#d9c9b2'
                for (let v = y + 7; v < y + dy - 5; v += 9) {
                  g.fillRect(x + 5, v, 0.75, 3.8)
                  g.fillRect(x - 5, v, 0.75, 3.8)
                }
              }
              if (night)
                for (let v = y + 6; v < y + dy; v += 27 + r() * 18) {
                  const glow = g.createRadialGradient(left, v, 1, left, v, 14)
                  glow.addColorStop(0, '#ffd390')
                  glow.addColorStop(0.22, '#cf7735aa')
                  glow.addColorStop(1, '#ff993300')
                  g.fillStyle = glow
                  g.fillRect(left - 14, v - 14, 28, 28)
                }
              y += dy
            }
          }
          if(registered53)return
          if(art27) paintParcels27(g,art27)
          drawLanes28(g,parcels,seed27,dry,night,crown)
        })
  function paintParcels27(g,image){
    for(const col of parcels)for(const p of col.streets){
      const plan=plotVariant27(seed27,col.x,p.y,p.parking,night,dry && !['JAI','AMD'].includes(c.a.id))
      const sx=col.x+p.a+1, sy=p.y+5
      stamp27(g,image,plan,sx,sy,col.dx-p.a-p.b-2,p.dy-10)
    }
  }
  let active27=true
  if(use27&&!art27){
    // Slow connections still get the yards as soon as the bake arrives.
    prepareParcels27().then(image=>{
      if(!active27||!image)return
      const g=atlas.image.getContext('2d')
      g.save()
      g.setTransform(size/1024,0,0,size/1024,0,0)
      g.globalCompositeOperation='source-atop'
      paintParcels27(g,image)
      g.restore()
      atlas.needsUpdate=true
    })
  }
  const districtReady28={value:0}
  const district28=elevation(surface,registered53||c.overflight?Promise.resolve(null):
    Promise.all([prepareDistrict28(),c.geo?.photo38||c.time==='Night'||c.carrier||
      c.hudson||globalThis.navigator?.connection?.saveData?null:terrainSource('distance48')]).then(([image,detail])=>{
      if(!image||!active27)return null
      const which=region28(c)
      const tile=document.createElement('canvas'),w=image.width/2
      tile.width=tile.height=w
      const g=tile.getContext('2d')
      if(!g)return null
      g.drawImage(image,(which%2)*w,Math.floor(which/2)*w,w,w,0,0,w,w)
      // Build one district swatch for the airport's existing land mask.
      // No extra shader sample and no overlay on surveyed aerial imagery.
      if(detail?.naturalWidth===1024){
        const key48=c.a.len%71
        for(let j=0;j<3;j++)for(let i=0;i<3;i++){
          const phase=(key48+5*i+13*j)%11
          const k=(phase<5?which:phase%3)
          const a=(k%2)*512,b=k===2?512:0
          g.save()
          g.translate((i+.5)*w/3,(j+.5)*w/3)
          g.rotate(Math.PI*.5*(phase%4))
          g.globalAlpha=.32+.024*phase
          g.drawImage(detail,a,b,512,512,-w/6,-w/6,w/3,w/3)
          g.restore()
        }
      }
      districtReady28.value=1
      return tile
    }).catch(()=>null))
  lastDistrict = { source: atlas.image, key, parcels }
  atlas.wrapS = atlas.wrapT = T.RepeatWrapping
  atlas.colorSpace = T.SRGBColorSpace
  atlas.anisotropy = 4
  let classes
  // Dubai and Doha use the unused pasture sampler for low rooftops.
  const fields = registered53?atlas:gulf27?roofField27(art27,seed27):ruralTile(texture)
  if(['DEL','BOM'].includes(c.a.id))surface.defines={...surface.defines,FA_LANES27:1}
  if(gulf27)surface.defines={...surface.defines,FA_CREEK27:1}
  // Separate the shader cache entry from fallback airports, including a
  // reload after an optional photo becomes available.
  if(c.geo?.photo38){
    surface.defines={...surface.defines,FA_PHOTO38:1}
    if(!night && c.erosion42!==false)surface.defines.FA_REGISTERED52=1
    if(!globalThis.matchMedia?.('(pointer:coarse)')?.matches)surface.defines.FA_SHARP44=1
  }
  fields.wrapS = fields.wrapT = T.RepeatWrapping
  fields.anisotropy = 2
  // A transparent placeholder keeps the original brush and terrain
  // visible when the optional atlas is unavailable or still decoding.
  const canopy20 = night || registered53 ? null : elevation(surface, 'woodland20')
  // Reuse the two low-altitude shrub samples. Adding one more terrain
  // sampler would exceed the 16-unit limit on several Android devices.
  const ground45 = !night && !c.hudson && (sheet45('ground45')||incoming45('ground45'))
  const ready45={value:0}
  const fringe = night ? null : elevation(surface,ground45?Promise.resolve(ground45).then(img=>{
    if(!img)return scrub26()
    ready45.value=1
    return img
  }):scrub26())
  if(ground45)surface.defines={...surface.defines,FA_GROUND45:1}
  if (canopy20) surface.defines = { ...surface.defines, FA_CANOPY20: 1 }
  const old = surface.onBeforeCompile
  surface.onBeforeCompile = (shader) => {
    old(shader)
    const a = -c.geo.ang
    shader.uniforms.cityAxis = {
      value: new T.Vector3(Math.cos(a), Math.sin(a), night ? 1 : 0),
    }
    shader.uniforms.cityLots = { value: atlas }
    if (canopy20) shader.uniforms.faWoodland = { value: canopy20 }
    if (fringe) shader.uniforms.faFringe26 = { value: fringe }
    shader.uniforms.ready45=ready45
    shader.uniforms.stripLength = { value: c.a.len }
    shader.uniforms.cityContact = { value: contacts }
    shader.uniforms.soilFields = { value: fields }
    shader.uniforms.city28 = {value:district28}
    shader.uniforms.districtReady28=districtReady28
    shader.uniforms.landClasses = { value: classes ??= landClasses(c.geo,null,false,runways) }
    shader.fragmentShader =
      'uniform float ready45; uniform sampler2D faWoodland,faFringe26,city28; uniform float districtReady28; uniform sampler2D soilFields; uniform sampler2D landClasses; uniform sampler2D cityLots; uniform sampler2D cityContact; uniform vec3 cityAxis; uniform float stripLength;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      vec3 fieldAlbedo37=diffuseColor.rgb;
      vec2 gridCity=arcSurface.xz;
      vec2 citySpace=mat2(cityAxis.x,cityAxis.y,-cityAxis.y,cityAxis.x)*gridCity;
      float cityMask=smoothstep(.45,.7,diffuseColor.a)*(1.-smoothstep(.77,.966,diffuseColor.a));
      vec2 edgeWarp=texture2D(arcGrain,gridCity*.000426).rg;
      vec2 bankRough=texture2D(arcGrain,gridCity*.00271).rg;
      // Keep registered shorelines and field perimeters fixed in the airport frame.
      vec4 sites27=texture2D(landClasses,vec2(.5)+vec2(1.,-1.)*gridCity/15360.);
      vec4 classes=sites27;
      vec2 lots=citySpace;
      #ifdef FA_REGISTERED52
      // A surveyed daytime pixel already contains the field shape, plot
      // colour and building footprints. Only reconstruct masks and real
      // street paint. Keep the full procedural lot and emissive path for
      // night, uncovered terrain and the remote parts of a route.
      float endDistance=max(gridCity.y,-stripLength-gridCity.y);
      float offRunway=max(smoothstep(99.,157.,abs(gridCity.x)),smoothstep(157.,228.,endDistance));
      float inland=smoothstep(0.,.021,diffuseColor.r-diffuseColor.b);
      float agri=offRunway*(1.-arcArid)*inland*smoothstep(.04,.59,classes.g);
      float safeWater44=max(smoothstep(32.,44.,abs(gridCity.x)),smoothstep(4.,18.,endDistance));
      classes.r*=safeWater44;
      float river=smoothstep(.29,.41,classes.r)*smoothstep(.67,1.,diffuseColor.a);
      vec2 localUV=vec2(gridCity.x,-gridCity.y+1024.)/vec2(5120.,8192.);
      float coverage=1.-smoothstep(.454,.499,max(abs(localUV.x),abs(localUV.y)));
      // Outside the approach crop the paint weight is exactly zero.
      // Take both gradients before branching. exp2(-.65) preserves the
      // previous mip bias for runway markings and projected shadows.
      vec2 footprintX53=dFdx(localUV)*.63728031,footprintY53=dFdy(localUV)*.63728031;
      vec4 contact37=vec4(0.);
      if(coverage>0.)contact37=textureGrad(cityContact,.5+localUV,footprintX53,footprintY53);
      vec3 streetInfo=contact37.rgb*coverage;
      float fieldMask37=smoothstep(.04,.58,1.-contact37.a)*coverage*offRunway*(1.-river);
      float roadside=smoothstep(.018,.146,streetInfo.r)*(1.-river);
      float built52=offRunway*(1.-roadside)*(1.-smoothstep(.055,.28,sites27.r));
      cityMask=max(cityMask*smoothstep(.035,.52,classes.b),.9*smoothstep(.042,.52,sites27.b))
         *built52*(1.-fieldMask37);
      vec3 vergeGrass=mix(vec3(.128,.161,.061),vec3(.264,.214,.123),arcArid);
      float vergeMask=(1.-offRunway)*(1.-smoothstep(.095,.304,classes.r));
      diffuseColor.rgb=mix(diffuseColor.rgb,vergeGrass*(.75+.52*bankRough.r),vergeMask*.82);
      vec3 fineField=fieldAlbedo37*(.79+.47*bankRough.g);
      float grit=texture2D(arcGrain,lots*.0257).b;
      #else
      // Crop strips follow different parcels in neighbouring catchments.
      vec2 watershed=texture2D(arcGrain,gridCity*.00017).rg;
      vec2 farms=mat2(.942,-.335,.335,.942)*(lots+68.*watershed+24.*edgeWarp)/1200.;
      // Bias the same two samples used for the fine foreground layer.
      // Separate scales, orientation and offset in neighbouring catchments.
      vec3 valley=texture2D(soilFields,farms,-.58).rgb;
      vec3 upland=texture2D(soilFields,mat2(.69,.31,-.31,.69)*farms+vec2(.17,.42),-.58).rgb;
      float pasture=smoothstep(.49,.64,watershed.x+.48*(edgeWarp.r-.48)+.32*(bankRough.r-.48));
      vec3 fineField=mix(valley,upland,smoothstep(.412,.494,watershed.x+.29*edgeWarp.y));
      vec3 meadow=mix(fineField,vec3(.088,.146,.043)*(.61+bankRough.r),.51*pasture);
      // One grass reservation for both thresholds and the full runway.
      // This also excludes painted garden paths under the approach lights.
      float endDistance=max(gridCity.y,-stripLength-gridCity.y);
      float offRunway=max(smoothstep(99.,157.,abs(gridCity.x)),smoothstep(157.,228.,endDistance));
      float inland=smoothstep(0.,.021,diffuseColor.r-diffuseColor.b);
      float agri=clamp(offRunway,0.,1.)*(1.-arcArid)*inland*smoothstep(.04,.59,classes.g);
      #ifndef FA_CREEK27
      diffuseColor.rgb=mix(diffuseColor.rgb,meadow,agri*(.68+classes.g*.25));
      #endif
      float conifers=smoothstep(.42,.95,classes.a)*smoothstep(.16,.72,edgeWarp.y);
      diffuseColor.rgb*=1.-.24*conifers;
      float safeWater44=max(smoothstep(32.,44.,abs(gridCity.x)),smoothstep(4.,18.,endDistance));
      classes.r*=safeWater44;
      float river=smoothstep(.29,.41,classes.r)*smoothstep(.67,1.,diffuseColor.a);
      float shore=smoothstep(.08,.26,classes.r)*(1.-smoothstep(.37,.54,classes.r));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.33,.22)*(.48+.82*bankRough.r),.54*shore);
      float reflection=texture2D(arcGrain,gridCity*vec2(.0101,.0356)).b;
      vec3 blue=mix(vec3(.084,.208,.209),vec3(.023,.116,.172),smoothstep(.35,.76,classes.r));
      blue=mix(blue,vec3(.44,.49,.38),.38*shore);
      diffuseColor.rgb=mix(diffuseColor.rgb,blue*(.58+.85*reflection),river);
      vec2 localUV=vec2(gridCity.x,-gridCity.y+1024.)/vec2(5120.,8192.);
      float coverage=1.-smoothstep(.454,.499,max(abs(localUV.x),abs(localUV.y)));
      vec4 contact37=texture2D(cityContact,.5+localUV,-.65);
      vec3 streetInfo=contact37.rgb*coverage;
      float fieldMask37=smoothstep(.04,.58,1.-contact37.a)*coverage*offRunway*(1.-river);
      // Preserve mapped plot boundaries and directional swaths even when
      // blending into the fine soil atlas. No additional texture lookup.
      vec3 crop37=fieldAlbedo37*(.79+.47*bankRough.g);
      fineField=mix(fineField,crop37*(.79+1.28*fineField.g),fieldMask37*.84);
      float roadside=smoothstep(.018,.146,streetInfo.r)*(1.-river);
      cityMask*=smoothstep(.035,.52,classes.b)*offRunway*(1.-roadside);
      vec3 vergeGrass=mix(vec3(.128,.161,.061),vec3(.264,.214,.123),arcArid);
      float vergeMask=(1.-offRunway)*(1.-smoothstep(.095,.304,classes.r));
      diffuseColor.rgb=mix(diffuseColor.rgb,vergeGrass*(.75+.52*bankRough.r),vergeMask*.82);
      
      // Smooth shears in each direction keep winding streets continuous.
      // The parcel lookup below evaluates the inverse of this transform.
      lots.x+=17.*sin(lots.y*.006);
      lots.y+=12.*sin(lots.x*.005);
      // Sub-metre bends stay inside the plot setbacks at both scales.
      lots+=vec2(sin(lots.y*.065+lots.x*.011),sin(lots.x*.054))*.92;
      vec4 tileA=texture2D(cityLots,lots/646.);
      vec4 tileB=texture2D(cityLots,mat2(.94,.34,-.34,.94)*lots/482.);
      float precinct=smoothstep(-.035,.035,sin(gridCity.x*.0023+gridCity.y*.0014)+.48*sin(gridCity.y*.003+gridCity.x*.006));
      vec4 parcel26=mix(tileA,tileB,precinct);
      vec3 block=parcel26.rgb;
      // The old land cover clipped individual roads at every patch of grass.
      // Extend village lanes past the last houses, with a gravel shoulder.
      float town26=smoothstep(.012,.38,classes.b);
      float access26=smoothstep(.31,.82,parcel26.a)
        *(1.-smoothstep(.13,.31,classes.r))*(1.-roadside)*offRunway;
      float under26=town26*access26*(1.-cityMask)*(1.-smoothstep(.58,.86,classes.a));
      vec3 gravel26=mix(vec3(.18,.15,.112),vec3(.24,.202,.14),arcArid);
      vec3 spur26=mix(gravel26,block,smoothstep(.23,.74,classes.b));
      diffuseColor.rgb=mix(diffuseColor.rgb,spur26*(.81+.42*bankRough.r),.91*under26);
      cityMask=max(cityMask,under26*smoothstep(.23,.74,classes.b));
      // Centre the service driveways on the occupied land cells.
      float safe27=offRunway*(1.-roadside)*(1.-smoothstep(.055,.28,max(classes.r,sites27.r)));
      float plot27=smoothstep(.042,.52,sites27.b)*safe27;
      float road27=smoothstep(.34,.74,parcel26.a);
      cityMask=max(cityMask,plot27*(.77+.20*road27));
      #ifdef FA_CREEK27
      float range27=length(cameraPosition.xz-gridCity);
      float infill27=smoothstep(1070.,2280.,range27)*safe27
        *smoothstep(.012,.266,max(sites27.b,classes.b));
      vec3 roofs27=texture2D(soilFields,citySpace/435.,-.68).rgb;
      block=mix(block,roofs27,.86*infill27*(1.-.84*road27));
      cityMask=max(cityMask,infill27*.96);
      #endif
      #ifdef FA_LANES27
      // Fade unoccupied access lanes to compacted earth on the edge of town.
      // A light falls on one stretch of pavement, not the entire grid.
      float neighbourhood=smoothstep(.09,.84,max(sites27.b,classes.b));
      float worn=clamp(.36+.91*bankRough.r-.43*edgeWarp.g,.17,.9);
      vec3 service=mix(gravel26,vec3(.116,.124,.127),neighbourhood);
      vec3 paving=service*(.57+.76*worn);
      float pockets=smoothstep(.30,.71,.45*edgeWarp.r+.55*bankRough.g);
      float duskLane=mix(.18,.61,pockets);
      // Keep incidental lights in occupied shops. Break up the regular
      // orange rim of each courtyard independently of the paved streets.
      vec2 spill=abs(fract(lots*.023+bankRough*.28)-.5);
      float brightYard=smoothstep(.31,.53,spill.x+.42*spill.y);
      block*=mix(1.,.28+.56*brightYard+.18*pockets,cityAxis.z);
      block=mix(block,mix(paving,block*duskLane,cityAxis.z),
                road27*(1.-.24*neighbourhood));
      cityMask*=1.-road27*(1.-neighbourhood)*.54;
      #endif
      // The built-up mask uses the land survey *before* parcel thinning.
      // Blend from the actual ground at close range into a rooftop mosaic
      // behind the 3-D street fronts. Do not shift the coast or airfield.
      float far28=smoothstep(410.,1370.,length(cameraPosition.xz-gridCity));
      float land28=1.-smoothstep(.169,.376,.55*sites27.a+.45*classes.a);
      float undeveloped28=1.-smoothstep(7000.,7610.,max(abs(gridCity.x),abs(gridCity.y)));
      float usable28=far28*safe27*undeveloped28*districtReady28;
      float roofs28=usable28*max(land28,.70*plot27);
      #ifdef FA_PHOTO38
        // Imagery already contains real roof patterns. Reserve the procedural
        // lot sampler for city light emission in occupied cells at night.
        roofs28=0.;
      #endif
      if(roofs28>.002){
        vec2 pos28=citySpace+.32*lots;
        // Two scales with unrelated periods, selected by district,
        // break recurring roof rows without screen-space swimming.
        vec2 fine28=(pos28+32.*(bankRough-.5))/316.;
        vec2 other28=mat2(.819,-.574,.574,.819)*(pos28+49.*(edgeWarp-.5))/421.;
        vec3 low28=texture2D(city28,fine28,-.54).rgb;
        vec3 high28=texture2D(city28,other28,-.52).rgb;
        vec3 roofs=mix(low28,high28,smoothstep(.39,.58,watershed.y+.22*(edgeWarp.r-.5)));
        float painted=1.-.65*road27*(1.-far28*.88);
        vec3 tint28=mix(vec3(.82,.87,.92),vec3(1.14,1.05,.94),edgeWarp.y);
        block=mix(block,roofs*tint28*(1.02+.61*cityAxis.z),roofs28*painted);
        cityMask=max(cityMask,.97*roofs28);
      }
      cityMask*=1.-fieldMask37;
      diffuseColor.rgb=mix(diffuseColor.rgb,crop37,fieldMask37*.82);
      vec3 shade=clamp(diffuseColor.rgb/vec3(.228,.179,.159),.54,1.);
      float grit=texture2D(arcGrain,lots*.0257).b;
      // Broad weathering and neighbourhood colour variation in world space.
      // Sample on an oblique axis that never shares a period with the streets.
      vec3 grain25=texture2D(arcGrain,mat2(.71,-.7,.7,.71)*lots*.00223).rgb;
      vec3 patina25=mix(vec3(.73,.81,.67),vec3(1.17,1.06,.98),smoothstep(.28,.72,grain25.g));
      vec3 district=block*mix(shade,vec3(1.),cityAxis.z)*(.48+.49*edgeWarp.r+.56*grit);
      district*=mix(patina25,vec3(.91+.27*grain25.b),cityAxis.z);
      diffuseColor.rgb=mix(diffuseColor.rgb,district,.89*cityMask);
      #endif
      #ifdef FA_PHOTO38
      // Neutral, non-water pixels within the airport are often parking
      // lots or concrete gaps between mapped apron polygons. Reuse the
      // georeferenced sample and exclude fields by relative chroma.
      float max38=max(max(fieldAlbedo37.r,fieldAlbedo37.g),fieldAlbedo37.b);
      float min38=min(min(fieldAlbedo37.r,fieldAlbedo37.g),fieldAlbedo37.b);
      float neutral38=smoothstep(.64,.84,min38/max(.025,max38));
      float airport38=coverage*(1.-smoothstep(1500.,2050.,abs(gridCity.x)))
                     *(1.-smoothstep(190.,510.,endDistance))*(1.-river);
      // The packed mask starts at 8/255 on secondary runways. Higher
      // values already belong to taxiways and aprons drawn below.
      float paving38=max(airport38*neutral38,smoothstep(.006,.026,streetInfo.b));
      // Blend in the measured parcel mask and fine soil detail at grazing
      // angles. Preserve aerial hue and keep water and pavement clean.
      float parcel44=clamp((fieldMask37+.46*vergeMask+.23*offRunway)*(1.-paving38)*(1.-river),0.,1.);
      float grain44=clamp((grit-.50)*.39+(bankRough.g-.5)*.27+(fineField.g-.13)*.82,-.26,.28);
      vec3 photo38=fieldAlbedo37*(.91+.21*grit+grain44*parcel44);
      diffuseColor.rgb=mix(diffuseColor.rgb,photo38,(1.-river)*(1.-.06*vergeMask));
      #endif
      vec3 verge=mix(vergeGrass,vec3(.208,.183,.142),.34+.55*edgeWarp.r);
      diffuseColor.rgb=mix(diffuseColor.rgb,verge*(.73+.52*grit),roadside*.87);
      float artery=smoothstep(.223,.376,streetInfo.r)*(1.-river);
      float paint=(1.-cityAxis.z)*smoothstep(.514,.674,streetInfo.r);
      vec3 asphalt=mix(vec3(.083,.086,.085),vec3(.38,.365,.324),paint);
      diffuseColor.rgb=mix(diffuseColor.rgb,asphalt*(.76+.47*grit),artery);
      // Surveyed aprons have a full red channel and paved blue. The
      // taxiway uses blue alone, including two darker wheel paths.
      float taxi=smoothstep(.032,.206,streetInfo.b);
      float apronMask=smoothstep(.59,.87,streetInfo.r)*taxi;
      vec2 slabs=gridCity/6.;
      vec2 widthSlab=max(vec2(.005),fwidth(slabs));
      if(taxi>.001){
        vec2 jointDist=abs(fract(slabs+.5)-.5);
        vec2 joint=(1.-smoothstep(vec2(0.),widthSlab+.012,jointDist))*.042/(widthSlab+.042);
        float wear=fract(52.982*fract(dot(floor(slabs),vec2(.06711,.005837))));
        float closePaving=1.-smoothstep(.13,.56,max(widthSlab.x,widthSlab.y));
        float slab=1.+closePaving*((wear-.5)*.22-.64*max(joint.x,joint.y));
        vec3 asphaltTaxi=vec3(.079,.084,.089)*(.49+1.47*min(.40,streetInfo.b));
        vec3 concreteRamp=vec3(.245,.235,.212)*slab*(.41+1.82*min(.41,streetInfo.b));
        vec3 pavement=mix(asphaltTaxi,concreteRamp,apronMask);
        #ifdef FA_PHOTO38
        // Retain measured patches and stains beneath the expansion joints.
        pavement*=1.+clamp((dot(fieldAlbedo37,vec3(.21,.72,.07))-.34)*.92,-.22,.28)*apronMask;
        #endif
        float marking=smoothstep(.427,.638,streetInfo.b);
        vec3 rampColor=mix(pavement,vec3(.79,.506,.091),marking);
        diffuseColor.rgb=mix(diffuseColor.rgb,rampColor*(.71+.37*grit+.23*bankRough.r),taxi);
      }
      #ifdef FA_PHOTO38
      // Protect real paved surfaces through the subsequent turf and canopy
      // passes, using the existing infield material mask. Keep painted
      // taxi lines, roads, contact shade and cloud shadows on top.
      float unmarked38=paving38*(1.-max(taxi,artery));
      vec3 slab38=photo38*(.69+.17*bankRough.r);
      // Sub-pixel utility pads in satellite data can bloom into large
      // white rectangles. Keep the footprint, but limit the peak albedo
      // and reuse the existing linked concrete detail in the next pass.
      float pad44=smoothstep(.14,.36,max38)*neutral38*(1.-smoothstep(154.,420.,abs(gridCity.x)));
      slab38=mix(slab38,min(slab38,vec3(.232,.220,.198)*(.68+.54*bankRough.r)),pad44);
      diffuseColor.rgb=mix(diffuseColor.rgb,slab38,unmarked38);
      apronMask=max(apronMask,unmarked38);
      taxi=max(taxi,unmarked38);
      #endif
      ${streets49}
      float occlusion=min(1.,streetInfo.g);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.20,.26,.34),occlusion);
    `,
      )
    if (night)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
       totalEmissiveRadiance+=block*cityMask*vec3(.9,.68,.45)*(1.-artery)*(1.-occlusion)*(1.-taxi);
       // On a mapped road, the red channel above .45 contains the footprint
       // of the lamps. Let the pools fall away between successive posts.
       float pool=smoothstep(.448,.692,streetInfo.r)*(.33+.79*grain25.r);
       vec3 sodium=mix(vec3(.92,.407,.112),vec3(.52,.612,.683),smoothstep(.37,.66,edgeWarp.r));
       float glow24=smoothstep(.19,.59,streetInfo.r)*(1.-river);
       vec3 ambient24=mix(vec3(.92,.42,.19),vec3(.51,.64,.85),smoothstep(.22,.72,edgeWarp.r));
       float network24=glow24*(.042+.081*grit);
       totalEmissiveRadiance+=(sodium*(.009+.142*pool)*artery+
          ambient24*network24)*(1.-taxi)*(1.-occlusion);
    `,
      )
  }
  surface.addEventListener('dispose', () => {
    active27=false
    atlas.dispose()
    contacts.dispose()
    classes?.dispose()
    if(fields!==atlas)fields.dispose()
  })
  // Use the same parcel boundaries and axes on the CPU and GPU. Move
  // procedural buildings inward by the road width plus a small setback.
  const repeat = (v) => v - 1024 * Math.floor(v / 1024)
  const locate = (x, z, w, d) => {
    const zone =
      Math.sin(x * 0.0023 - z * 0.0014) +
      0.48 * Math.sin(-z * 0.003 + x * 0.006)
    const alternate = zone > 0
    const axis = -c.geo.ang
    const cs = Math.cos(axis),
      sn = Math.sin(axis)
    const turn = alternate ? Math.atan2(0.34, 0.94) : 0
    const ca = Math.cos(turn),
      sa = Math.sin(turn)
    const scale = alternate ? 482 / 1024 / Math.hypot(0.94, 0.34) : 646 / 1024
    const X = cs * x + sn * z,
      Z = cs * z - sn * x
    const U = X - 17 * Math.sin(0.006 * Z),
      V = Z - 12 * Math.sin(0.005 * U)
    const u = repeat((ca * U + sa * V) / scale),
      v = repeat((ca * V - sa * U) / scale)
    const col = parcels.find((p) => u < p.x + p.dx)
    const row = col.streets.find((p) => v < p.y + p.dy)
    if (row.parking) return null
    const margin = 1.25 + 0.055 * Math.max(w, d)
    const mx = col.margin + (margin + w / 2) / scale,
      my = 4.5 + (margin + d / 2) / scale
    if (mx * 2 > col.dx || my * 2 > row.dy) return null
    const du =
      scale * (Math.min(col.x + col.dx - mx, Math.max(col.x + mx, u)) - u)
    const dv =
      scale * (Math.min(row.y + row.dy - my, Math.max(row.y + my, v)) - v)
    const bx = U + du * ca - dv * sa,
      bz = V + du * sa + dv * ca
    const gz = bz + 12 * Math.sin(0.005 * bx),
      gx = bx + 17 * Math.sin(0.006 * gz)
    const angle =
      axis + turn + 0.03 * Math.cos(0.005 * bx) - 0.051 * Math.cos(0.006 * gz)
    const px = cs * gx - sn * gz,
      pz = cs * gz + sn * gx
    const movedZone =
      Math.sin(px * 0.0023 - pz * 0.0014) +
      0.48 * Math.sin(-pz * 0.003 + px * 0.006)
    if ((alternate ? 1 : -1) * movedZone < 0.035 + 0.003 * Math.hypot(w, d))
      return null
    return [px, pz, angle]
  }
  locate.bakeDistrict = buildings => {classes=landClasses(c.geo,buildings,!night && ['DEL','DXB','DOH','HYD','BLR'].includes(c.a.id),runways)}
  return locate
}

// The tower cab, sunshade, glazing and mast are batched into one mesh.
export function controlTower(x, y, z, h, night, id = '', c) {
  const plate52=c&&plates45(c)
  const pieces = []
  function part(
    floor,
    height,
    r0,
    r1,
    col,
    a = 0,
    b = 0,
    tilt = 0,
    angle = 0,
    n = 16,
  ) {
    const p = new T.CylinderGeometry(r1, r0, height, n),
      c = new T.Color(col)
    const rgb = new Float32Array(p.attributes.position.count * 3)
    // Reuse the cylinder UVs. Each facet of the observation cab spans
    // one or two panes. Caps, aerials and structural fins stay untextured.
    if(plate52){
      const glass52=col===glass||(modern&&r0>2.5&&height>7)
      const floors52=height>7?Math.round(height/3.4):1
      const window52=height>7?n:n<14?n*2:n
      const {uv,normal}=p.attributes
      for(let k=0;k<uv.count;k++){
        if(glass52&&Math.abs(normal.getY(k))<.75)uv.setXY(k,uv.getX(k)*window52,uv.getY(k)*floors52)
        else uv.setXY(k,-1,-1)
      }
    }
    // Bake sky tint into the upper glazing and the shaded apron reflection
    // near the sill. The normal still carries the moving specular highlight.
    for (let j = 0; j < rgb.length; j += 3) {
      const darkEdge = p.attributes.position.getY(j / 3) < 0
      const light =
        floor === h + 3
          ? night
            ? 1
            : darkEdge
              ? 0.39
              : 1.62
          : height > 2 && darkEdge
            ? 0.7
            : 1
      rgb[j] = c.r * light
      rgb[j + 1] = c.g * light
      rgb[j + 2] = c.b * light
    }
    p.setAttribute('color', new T.BufferAttribute(rgb, 3))
    p.rotateX(tilt)
      .translate(a, floor + height / 2, b)
      .rotateY(angle)
    pieces.push(p)
  }
  // Airport families change the shaft, glazing and observation deck geometry.
  // All stay within the same collision volumes and share a single draw call.
  const modern = [
    'DXB',
    'DOH',
    'SIN',
    'DEL',
    'BOM',
    'BLR',
    'HYD',
    'CCU',
  ].includes(id)
  const spindle = [
    'LHR',
    'SFO',
    'SYD',
    'JFK',
    'SEA',
    'HND',
    'SAN',
    'HKG',
    'LAX',
  ].includes(id)
  const regional =
    h <= 26 ||
    ['ZRH', 'INN', 'KTM', 'FNC', 'GOI', 'GIB', 'IXL', 'PBH'].includes(id)
  const coast = tropical.has(id)
  const panes = regional ? 8 : modern ? 20 : spindle ? 12 : 16
  const angle = regional
    ? Math.PI / 4
    : (((id.charCodeAt(0) || 0) * 0.019) % 1) * Math.PI
  const trim = coast
    ? 0x338e8c
    : modern
      ? 0xc4a16c
      : regional
        ? 0x964b38
        : 0x516677
  const ivory = modern ? 0xfaf2da : regional ? 0xdedac9 : 0xc9d0d3
  const glass = night
    ? 0xffcf86
    : coast
      ? 0x276b74
      : modern
        ? 0x317b86
        : spindle
          ? 0x20465f
          : 0x2e5b77
  const ring = (f, rise, lower, upper, tone, n = panes) =>
    part(f, rise, lower, upper, tone, 0, 0, 0, angle, n)
  const post = (lo, hi, bottom, top, radius, tone, direction) => {
    const tilt = Math.atan2(top - bottom, hi - lo)
    const len = Math.hypot(hi - lo, top - bottom)
    part(
      (hi + lo - len) * 0.5,
      len,
      radius,
      radius,
      tone,
      0,
      (bottom + top) * 0.5,
      tilt,
      direction,
      6,
    )
  }
  ring(-2, 7, 5.45, 4.97, regional ? 0x86756c : 0x6d7e87, regional ? 4 : panes)
  if (modern) {
    // Two offset ranks of sculpted fins around a glazed lift shaft.
    const waist = h * 0.53
    ring(5, waist - 5, 4.51, 2.7, 0x3d5e69)
    ring(waist, h - waist, 2.7, 4.58, 0x517783)
    for (let i = 0; i < 10; i++) {
      const t = angle + i * Math.PI * 0.2
      post(5, waist, 4.67, 2.81, 0.37, ivory, t)
      post(waist, h, 2.81, 4.83, 0.37, ivory, t)
    }
    ring(waist - 1.07, 1.94, 3.34, 3.34, trim)
  } else if (spindle) {
    ring(5, h - 5, 3.18, 2.86, ivory)
    ring(h - 8, 4, 3.54, 4.96, 0x35414e)
    ring(h - 4, 3, 4.96, 5.22, glass)
    ring(h - 1, 1, 5.38, 5.38, ivory)
    for (let i = 0; i < 3; i++)
      post(5, h - 4, 3.94, 3.39, 0.88, trim, angle + (i * Math.PI * 2) / 3)
  } else if (regional) {
    ring(5, h - 5, 5.08, 4.9, ivory, 4)
    // Wrap-around service windows below the polygonal observation cab.
    for (let j = 8; j < h - 2; j += 5.1) {
      ring(j, 1.36, 5.13, 5.12, glass, 4)
      ring(j + 1.36, 0.23, 5.28, 5.28, trim, 4)
    }
  } else {
    ring(5, h - 5, 4.91, 4.22, ivory)
    for (let i = 0; i < 8; i++)
      post(5, h, 4.93, 4.26, 0.31, 0x72838e, angle + i * Math.PI * 0.25)
    ring(h - 4, 1.34, 4.72, 4.72, trim)
  }
  const bottom = regional ? 6.15 : spindle ? 6.74 : 7.49
  const top = regional ? 8.01 : modern ? 9.1 : 8.83
  const ledge = regional ? 8.72 : modern ? 10.42 : 9.57
  const roof = regional ? 9.47 : modern ? 11.42 : 10.81
  ring(h, 1.37, spindle ? 5.26 : 4.86, ledge, ivory)
  ring(h + 1.37, 0.49, ledge, ledge, trim)
  ring(h + 1.86, 1.14, ledge - 0.58, bottom, 0x626f7b)
  ring(h + 3, 6, bottom, top, glass)
  for (let i = 0; i < panes; i++) {
    post(
      h + 3,
      h + 9,
      bottom + 0.01,
      top + 0.03,
      modern ? 0.112 : 0.165,
      modern ? ivory : 0xaeaba5,
      angle + (i * Math.PI * 2) / panes,
    )
  }
  ring(h + 9, 0.46, roof, roof, trim)
  ring(h + 9.46, 1.09, roof, roof - 1.47, ivory)
  ring(h + 10.55, 0.45, roof - 1.49, roof - 2.93, 0x78838d)
  ring(h + 11, 9, 0.39, 0.16, 0x9b4431, 8)
  for (const offset of [12.3, 15.4, 18.4])
    ring(h + offset, 0.55, 0.39, 0.39, 0xffffff, 8)
  const tower = new T.Mesh(
    T.mergeGeometries(pieces),
    new T.MeshPhongMaterial({
      vertexColors: true,
      shininess: 33,
      specular: 0x282d31,
    }),
  )
  pieces.forEach((g) => g.dispose())
  tower.position.set(x, y, z)
  if(plate52){
    tower.material.defines={FA_PLATES45:1}
    tower.material.onBeforeCompile=s=>{
      bindPlates52(s,plate52)
      s.uniforms.cabLight52={value:night?1:0}
      const io='varying vec2 cab52;\n'
      s.vertexShader=io+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncab52=uv;')
      s.fragmentShader=io+bakedPlates52+'uniform float cabLight52;\n'+s.fragmentShader.replace(
        '#include <color_fragment>',`
        #include <color_fragment>
        vec2 footprint52=fwidth(cab52);
        if(cab52.x>=0.)diffuseColor.rgb=imprint52(diffuseColor.rgb,cab52,footprint52,1.,.586,cabLight52,.84);`)
    }
  }
  return tower
}
