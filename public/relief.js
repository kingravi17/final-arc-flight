import {
  grassSurface,
  airfieldDetail,
  moraine19,
  terrainSource,
  sheet45, sheetName50,
} from './surface15.js'
import {tide49,flow49,glint49} from './currents49.js'
import {bind50,finish53} from './finish50.js'
import {plate49, surfaceVars49, sample49, rock49, horizon49} from './surface49.js'
import {dryness44} from './ground37.js'
import {materialMap42} from './material42.js'
import {shadowSlopes37} from './daylight37.js'
import { noiseSource, reliefData } from './terrain.js'
import { ruralTile } from './skyline.js'
import * as T from './three.js'
import { clamp, random } from './flight.js'

// Convert the 40 m binary water cells into one continuous shoreline for
// both the land alpha test and the bank mesh. Keep the original chart
// untouched for spawn logic, the obstacle registry and contact checks.
export function shoreline(cover) {
  const land = Float32Array.from(cover, (k) => Number(k !== 7))
  const horizontal = new Float32Array(land.length)
  const weight = [1, 4, 6, 4, 1]
  const coverage = new Float32Array(land.length)
  for (let j = 0; j < 384; j++)
    for (let i = 0; i < 384; i++) {
      const p = i + 384 * j
      for (let d = -2; d <= 2; d++)
        horizontal[p] +=
          (weight[d + 2] * land[clamp(i + d, 0, 383) + 384 * j]) / 16
    }
  for (let j = 0; j < 384; j++)
    for (let i = 0; i < 384; i++) {
      const p = i + 384 * j
      let value = 0
      for (let d = -2; d <= 2; d++)
        value +=
          (weight[d + 2] * horizontal[i + 384 * clamp(j + d, 0, 383)]) / 16
      // A solitary 40 m sample of bare sand in the lagoon is reef, not a
      // vertical wall. Keep its coverage for the sea shader's shallow shelf.
      // Buildings, vegetation, jetties and one-cell channels keep their banks.
      const reef = cover[p] === 5 || cover[p] === 8
      coverage[p] = land[p]
        ? reef
          ? value
          : Math.max(0.53, value)
        : Math.min(0.47, value)
    }
  return coverage
}

// March the half-coverage contour instead of tracing the square edges of
// every land cell. A shared normal keeps neighbouring bank strips joined.
export function shoreBanks(mask, altitude, waterLevel, rich) {
  const coast = []
  const at = (i, j) => mask[clamp(i, 0, 383) + 384 * clamp(j, 0, 383)]
  function edge(i, j, di, dj) {
    const a = at(i, j),
      b = at(i + di, j + dj)
    if (a > 0.5 === b > 0.5) return
    const t = (0.5 - a) / (b - a)
    const x = (i + t * di) * 40 - 7660,
      z = (j + t * dj) * 40 - 7660
    const gradient = (u, v) => at(u - 1, v) - at(u + 1, v)
    const dx = (1 - t) * gradient(i, j) + t * gradient(i + di, j + dj)
    const dz =
      (1 - t) * (at(i, j - 1) - at(i, j + 1)) +
      t * (at(i + di, j + dj - 1) - at(i + di, j + dj + 1))
    const length = Math.hypot(dx, dz) || 1
    const nx = dx / length,
      nz = dz / length
    const radius = (rich ? 15 : 12) + 3.8 * Math.sin(x * 0.029 + z * 0.021)
    return [
      [x - nx * 8, altitude(x - nx * 8, z - nz * 8) - 0.25, -z + nz * 8],
      [x + nx * radius, waterLevel - 4, -z - nz * radius],
    ]
  }
  for (let j = 0; j < 383; j++)
    for (let i = 0; i < 383; i++) {
      const k = i + 384 * j,
        high = mask[k] > 0.5
      if (
        mask[k + 1] > 0.5 === high &&
        mask[k + 384] > 0.5 === high &&
        mask[k + 385] > 0.5 === high
      )
        continue
      const points = [
        edge(i, j, 1, 0),
        edge(i + 1, j, 0, 1),
        edge(i, j + 1, 1, 0),
        edge(i, j, 0, 1),
      ].filter(Boolean)
      for (let p = 0; p < points.length; p += 2) {
        const [a, b] = points[p],
          [u, v] = points[p + 1]
        coast.push(...a, ...u, ...b, ...u, ...v, ...b)
      }
    }
  return coast
}

// Sample the same smoothed chart that clips the land mesh. A single dry
// cell can disappear after filtering. Remove its trees before both the
// obstacle registry and the shadow atlas are generated.
export function keepInland26(trees,mask) {
  const coverage=(x,z)=>{
    const i=clamp((x+7660)/40,0,382.999)
    const j=clamp((z+7660)/40,0,382.999)
    const xi=Math.floor(i),zj=Math.floor(j),k=xi+zj*384
    const dx=i-xi,dz=j-zj
    return (mask[k]*(1-dx)+mask[k+1]*dx)*(1-dz)+(mask[k+384]*(1-dx)+mask[k+385]*dx)*dz
  }
  let free=0
  for (const t of trees) {
    const [x,z,,,height]=t, radius=clamp(height*.27,3,9)
    if(coverage(x,z)>.61 && Math.min(coverage(x-radius,z),coverage(x+radius,z),
       coverage(x,z-radius),coverage(x,z+radius))>.55) trees[free++]=t
  }
  trees.length=free
}

// Cross-bedded rock, damp sand and salt spray use the existing terrain
// noise. Project in world metres on near-vertical shores without UV seams.
export function shoreMaterial26(grain,level,tropical) {
  const bank = new T.MeshLambertMaterial({side:T.DoubleSide,color:tropical?0xc8ad81:0x9c8b75})
  if (!grain) return bank
  bank.onBeforeCompile = s => {
    s.uniforms.wrack26={value:grain}
    s.uniforms.lagoon26={value:level}
    s.vertexShader = 'varying vec3 shorePoint26;\n'+s.vertexShader.replace('#include <begin_vertex>',
       '#include <begin_vertex>\nshorePoint26=position;')
    s.fragmentShader = 'varying vec3 shorePoint26;uniform sampler2D wrack26;uniform float lagoon26;\n'+
       s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
         float h=shorePoint26.y-lagoon26;
         vec2 shore=shorePoint26.xz;
         vec2 rocks=shore+vec2(.48,.83)*h;
         float b=texture2D(wrack26,rocks/82.).r-.5;
         float grains=texture2D(wrack26,rocks/13.).r-.5;
         float veins=texture2D(wrack26,vec2(rocks.x*.024-rocks.y*.017,h*.121+b*.32)).r-.5;
         float shelves=h+b*12.+grains*2.5;
         vec3 sand=diffuseColor.rgb*(.86+.5*b+.39*grains);
         vec3 stone=mix(vec3(.103,.079,.065),vec3(.313,.263,.216),
              smoothstep(-.22,.25,veins+.40*grains+.71*b));
         vec3 mineral=mix(sand,stone,smoothstep(2.5,9.,shelves));
         float cap=smoothstep(8.,15.,shelves)*(1.-smoothstep(.01,.26,b+.37*veins));
         mineral=mix(mineral,vec3(.085,.108,.047)*(.8+.83*grains),cap*.9);
         float wet=smoothstep(.45,2.4,h+b*1.38);
         diffuseColor.rgb=mineral*mix(.48,1.03,wet)+vec3(.083,.098,.091)*(1.-smoothstep(.12,.67,h+grains));
       `)
  }
  return bank
}

// Build a seamless, multi-frequency texture for rock fissures, ground grain and treelines.
// Its UVs stay in world space when the high resolution meshes replace the coarse cells.
function materialMaps(material, fallback) {
  const relief = new T.CanvasTexture(reliefData())
  relief.wrapS = relief.wrapT = T.RepeatWrapping
  relief.generateMipmaps = true
  relief.magFilter = T.LinearFilter
  relief.flipY = false
  relief.needsUpdate = true
  const rock = new T.CanvasTexture(fallback.image)
  rock.wrapS = rock.wrapT = T.RepeatWrapping
  const stone = { value: fallback }
  let active = true
  terrainSource('rock14').then((source) => {
    if (!active || !source) return
    rock.image = source
    rock.needsUpdate = true
    stone.value = rock
  })
  material.addEventListener('dispose', () => {
    active = false
    relief.dispose()
    rock.dispose()
  })
  return { relief, stone }
}

// Local snow and timber elevations vary with climate. Blend to a neutral
// climate outside each airport region on long trips, in route coordinates.
function climate(id) {
  return new T.Vector3(
    ...({
      INN: [1825, 1620, 0],
      ZRH: [2000, 1740, 0],
      SEA: [2300, 1740, 0],
      IXL: [5030, 3580, 1],
      KTM: [4530, 3310, 0],
      PBH: [4090, 3170, 0],
    }[id] || [4090, 3050, 0]),
  )
}

// The local apron, distant peaks and long-range terrain can be visible
// simultaneously. Bind a single shared GPU texture until the last draw
// material is disposed. Failed requests use the neutral gain and retry.
let screeMap
export function erosionMap(material, fallback) {
  if (!screeMap) {
    const slot = { users: 0, source: { value: null }, gain: { value: 0 } }
    screeMap = slot
    moraine19().then((image) => {
      if (!image || !slot.users) return
      const tex = new T.CanvasTexture(image)
      tex.wrapS = tex.wrapT = T.RepeatWrapping
      tex.anisotropy = 2
      tex.colorSpace = T.NoColorSpace
      slot.source.value = tex
      slot.gain.value = 1
    })
  }
  const slot = screeMap
  slot.users++
  const release = () => {
    material.removeEventListener('dispose', release)
    if (--slot.users === 0) {
      slot.source.value?.dispose()
      slot.source.value = null
      slot.gain.value = 0
      screeMap = undefined
    }
  }
  material.addEventListener('dispose', release)
  return {
    map: {
      get value() {
        return slot.source.value || fallback
      },
    },
    gain: slot.gain,
  }
}

// Project a small metric displacement onto the existing normal. Derivatives
// fade at grazing angles, leaving the mesh and its collision surface intact.
const cuts42 = `
  #include <normal_fragment_maps>
  vec3 pxE42=dFdx(-vViewPosition), pyE42=dFdy(-vViewPosition);
  vec3 sxE42=cross(pyE42,normal), syE42=cross(normal,pxE42);
  float detE42=dot(pxE42,sxE42);
  vec3 tiltE42=dFdx(heightE42)*sxE42+dFdy(heightE42)*syE42;
  normal=normalize(normal-sign(detE42)*strengthE42*tiltE42/max(abs(detE42),.000001));`

// Used by the runway and the terrain fallback when no height survey exists.
// The runway only picks up millimetre-scale weathering on the bare surface.
// Paint, rubber deposits and lights use their own unmodified materials.
export function groundFinish42(c, material, runway = false, load = materialMap42) {
  if (c.erosion42 === false) return material
  const atlas = load('erosion')
  if (!atlas) return material
  const compile = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + (runway ? ':drain42' : ':soil42')
  material.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer)
    shader.uniforms.earth42 = {value:atlas}
    shader.uniforms.rainE42 = {value:c.wet ? 1 : 0}
    shader.vertexShader = 'varying vec3 soilPos42;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', `#include <project_vertex>
      soilPos42=(modelMatrix*vec4(transformed,1.)).xyz;`)
    shader.fragmentShader = 'varying vec3 soilPos42;uniform sampler2D earth42;uniform float rainE42;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 uvE42=${runway ? 'soilPos42.xz*vec2(.029,.008)' :
        '(soilPos42.xz+soilPos42.y*vec2(.7,.41))/689.'};
      vec3 soilE42=texture2D(earth42,uvE42).rgb;
      float strengthE42=step(4.,float(textureSize(earth42,0).x));
      float flowE42=soilE42.g-.49, sandE42=soilE42.b-.17;
      float heightE42=soilE42.r-.39-.19*flowE42+.12*sandE42;
      ${runway ? `
      float edgeE42=abs(soilPos42.x);
      strengthE42*=smoothstep(.8,3.,edgeE42)*(1.-smoothstep(22.,24.,edgeE42))
        *(1.-smoothstep(.09,1.3,length(fwidth(soilPos42.xz))));
      diffuseColor.rgb*=1.+strengthE42*(.106*heightE42-(.076+.095*rainE42)*flowE42+.068*sandE42);
      heightE42*=.003;` : `
      strengthE42*=smoothstep(33.,88.,abs(soilPos42.x))*(1.-smoothstep(3.,18.,length(fwidth(soilPos42.xz))));
      diffuseColor.rgb*=1.+strengthE42*(.45*heightE42-.19*flowE42+sandE42*vec3(.24,.14,.05));
      heightE42*=.61;`}`)
        .replace('#include <normal_fragment_maps>', cuts42)
    if (runway) shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+strengthE42*(.036*sandE42-(.025+.078*rainE42)*flowE42),.085,.99);`)
  }
  return material
}

import {bindNature53} from './nature53.js'
import {mappedDetail51,mappedLeh54} from './geography51.js'

let grainImage
export function geology(c, material, texture, cruise = false, skyMap) {
  const grit = grainImage
    ? new T.CanvasTexture(grainImage)
    : texture(256, 256, (g, w, h) => {
        const r = random(1486),
          pixels = g.createImageData(w, h)
        const grid = Float32Array.from({ length: w * h }, r)
        function noise(i, j, n) {
          const u = (i * n) / w + ((n * 0.167) % 1),
            v = (j * n) / h + ((n * 0.273) % 1)
          const x = Math.floor(u),
            z = Math.floor(v)
          const a = u - x,
            b = v - z
          const read = (i, j) => grid[(i % n) + n + (j % n) * w]
          return (
            (1 - a) * ((1 - b) * read(x, z) + b * read(x, z + 1)) +
            a * ((1 - b) * read(x + 1, z) + b * read(x + 1, z + 1))
          )
        }
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            const q =
              noise(i, j, 4) * 0.36 +
              noise(i, j, 8) * 0.24 +
              noise(i, j, 16) * 0.18 +
              noise(i, j, 32) * 0.12 +
              noise(i, j, 64) * 0.1
            const f = 4 * (j * w + i)
            pixels.data[f] = q * 255
            pixels.data[f + 1] = Math.abs(q - 0.5) * 650
            pixels.data[f + 2] = r() * 255
            pixels.data[f + 3] = 255
          }
        g.putImageData(pixels, 0, 0)
      })
  grainImage = grit.image
  grit.colorSpace = ''
  grit.anisotropy = 1 // isotropic, channel-packed stochastic noise
  grit.wrapS = grit.wrapT = T.RepeatWrapping
  material.userData.grain = grit
  if (!cruise && material.map) {
    material.defines = { ...material.defines, ARC_AIRFIELD: 1 }
    material.map.anisotropy = c.geo?.photo38 ? 2 : 6
  }
  const maps = materialMaps(material, grit)
  // Reuse the four limestone reads and the rock sampler. The mapped airport
  // program already reaches the mobile texture unit limit with shadows.
  const atlas42 = c.erosion42 !== false && materialMap42('erosion')
  if (atlas42) material.defines = {...material.defines, FA_GEO42: 1}
  const strataMap = erosionMap(material, grit)
  const texture49=plate49(c,material)
  // Use a single dedicated local ground sampler instead of binding both
  // meadow atlases. The separate vegetation shader keeps its own tree sheet.
  const ladakh=!cruise && c.a.id==='IXL' && c.geo?.photo38 && c.erosion42!==false &&
    sheet45(sheetName50(c,'ladakh54'))
  let valleys
  if(ladakh){
    valleys=new T.CanvasTexture(ladakh)
    valleys.colorSpace=T.SRGBColorSpace
    valleys.name='Ladakh · cliffs, scree, alluvial fan and irrigated fields'
    material.defines={...material.defines,FA_LADAKH54:1}
    material.addEventListener('dispose',()=>valleys.dispose())
  }
  const detailMap = cruise ? null : grassSurface(material, grit, c)
  const agriculture = cruise ? ruralTile(texture) : null
  if (cruise) {
    agriculture.wrapS = agriculture.wrapT = T.RepeatWrapping
    agriculture.anisotropy = 2
    material.defines = { ...material.defines, ARC_FIELDS: 1 }
    material.addEventListener('dispose', () => agriculture.dispose())
  }
  if (cruise && c.time === 'Night')
    material.defines = { ...material.defines, ARC_NIGHT_FLIGHT: 1 }
  material.onBeforeCompile = (shader) => {
    // Project cloud depth without an extra sampler on the 16-unit terrain.
    bind50(shader,c,false)
    if(valleys){
      shader.uniforms.ladakh54={value:valleys}
      shader.fragmentShader='uniform sampler2D ladakh54;\n'+shader.fragmentShader
    }else if(!cruise && material.defines?.FA_PHOTO38 && c.erosion42!==false)bindNature53(shader,c)
    shader.uniforms.arcGrain = { value: grit }
    Object.assign(shader.uniforms,surfaceVars49(c,texture49))
    shader.uniforms.arcMoraine = {get value(){return texture49?.map||strataMap.map.value}}
    shader.uniforms.arcMoraineGain = strataMap.gain
    if (detailMap) {
      shader.uniforms.arcInfield = detailMap.field
      shader.uniforms.arcInfieldReady = detailMap.ready
      shader.uniforms.arcGrass = detailMap.sod
      shader.uniforms.arcGrassReady = detailMap.gain
      shader.uniforms.arcGrassPack = detailMap.packed
      shader.uniforms.arcArid = detailMap.arid
      shader.uniforms.groundClimate44={value:[dryness44(c.a),c.wet?1:0]}
    }
    if (cruise) shader.uniforms.arcCrops = { value: agriculture }
    shader.uniforms.arcRelief = { value: maps.relief }
    shader.uniforms.arcRock = atlas42 ? {
      get value() { return atlas42.image.width > 2 ? atlas42 : maps.stone.value }
    } : maps.stone
    shader.uniforms.cutGain42 = {get value() { return atlas42 && atlas42.image.width > 2 ? 1 : 0 }}
    shader.uniforms.arcOrigin = { value: climate(c.route?.from.id) }
    shader.uniforms.arcClimate = {
      value: climate(cruise ? c.route.to.id : c.a.id),
    }
    shader.uniforms.arcParams = {
      value: [
        cruise ? 0 : c.a.elev * 0.3048,
        c.route?.length || 0,
        c.time === 'Dawn' ? -0.43 : 0.43,
        cruise && c.time === 'Night' && material.isMeshBasicMaterial
          ? 1 / 0.07
          : 1,
      ],
    }
    shader.vertexShader =
      'attribute float shade49; varying float shadeAt49; varying vec4 arcSurface; varying vec3 arcAxis;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      shadeAt49=shade49; arcAxis=normal; arcSurface=vec4(position,normal.y);`,
      )
    shader.fragmentShader =
      sample49+'varying float shadeAt49;uniform sampler2D arcMoraine;uniform float arcMoraineGain;uniform sampler2D arcInfield; uniform float arcInfieldReady;uniform sampler2D arcGrass;uniform float arcGrassReady,arcGrassPack,arcArid;uniform vec2 groundClimate44;uniform sampler2D arcCrops;uniform sampler2D arcGrain; uniform sampler2D arcRock; uniform float cutGain42; uniform sampler2D arcRelief; uniform vec3 arcOrigin,arcClimate; uniform vec4 arcParams; varying vec4 arcSurface; varying vec3 arcAxis;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        !cruise && material.defines?.FA_PHOTO38 && c.erosion42!==false
          ? (material.userData.riverSky?'#define FA_FLOW51 1\n':'')+(valleys?mappedLeh54:mappedDetail51)
          : `#include <color_fragment>
      vec2 st=arcSurface.xz;
      vec3 n=normalize(arcAxis);
      float alt=arcSurface.y+arcParams.x;
      vec3 climate=arcClimate;
      #ifdef ARC_FIELDS
        float nearOrigin=1.-smoothstep(135000.,430000.,abs(st.y));
        float nearDest=1.-smoothstep(135000.,430000.,abs(st.y+arcParams.y));
        climate=mix(vec3(4090.,3050.,0.),mix(arcOrigin,arcClimate,
          nearDest/max(nearDest+nearOrigin,.001)),max(nearOrigin,nearDest));
      #endif
      float dry=climate.z*smoothstep(2350.,3200.,alt);
      float slope=length(n.xz);
      vec2 uv0=mat2(.82,.57,-.57,.82)*st;
      vec2 uv1=mat2(.31,-.95,.95,.31)*st;
      vec3 continent=texture2D(arcGrain,uv0*.0000127).rgb;
      vec3 massif=texture2D(arcGrain,uv1*.0000713+.22*continent.rg).rgb;
      vec3 coarse=texture2D(arcGrain,uv0*.000397+massif.rg*.13).rgb;
      vec3 stone=texture2D(arcGrain,uv1*.00271+coarse.rg*.22).rgb;
      vec3 grain=texture2D(arcGrain,uv0*.023+stone.rg*.11).rgb;
      // The three channels represent different physical scales. Low ridges
      // follow the contours, scree aligns with slope and crowns stay upright.
      float subpixel=length(fwidth(st));
      vec2 rockMetres=uv1+alt*vec2(.23,.59)+4.4*stone.rg;
      vec3 moraine=vec3(0.);
      float screeGrit=0., leaves=0.;
      if(finish49<.001){
      moraine=(texture2D(arcMoraine,(rockMetres+6.8*coarse.rg)/320.,-.52).rgb-.5)*arcMoraineGain;
      screeGrit=(texture2D(arcMoraine,rockMetres/40.,-.29).g-.5)*arcMoraineGain;
      leaves=(texture2D(arcMoraine,(uv0+3.2*stone.rg)/150.,-.46).b-.5)*arcMoraineGain;
      }
      ${rock49}
      float erosion=clamp(moraine.r*1.16+moraine.b*.31,-.48,.49)*(1.-smoothstep(3.,26.,subpixel));
      float flecks=screeGrit*(1.-smoothstep(.23,3.,subpixel));
      // Warped ridges at progressively shorter wavelengths. Rotate the
      // stored gradients back into the same world frame before combining.
      vec4 gully=texture2D(arcRelief,st/6610.+.19*massif.rg);
      vec4 strata=texture2D(arcRelief,uv0/1840.+coarse.rg*.036,-.47);
      vec4 tuft=texture2D(arcRelief,uv1/588.+stone.rg*.015,-.68);
      vec2 gradient=(gully.gb-.5)+.72*mat2(.82,-.57,.57,.82)*(strata.gb-.5)
          +.33*mat2(.31,.95,-.95,.31)*(tuft.gb-.5);
      float uplift=gully.r*.56+strata.r*.31+tuft.r*.13-.46;
      float weathering=massif.r-.5+.64*(coarse.r-.5)+.39*(stone.r-.5);
      float belt=alt+weathering*410.+uplift*380.-n.z*110.;
      float high=smoothstep(climate.y-770.,climate.y+80.,belt);
      float mountain=max(high,smoothstep(.065,.34,slope));
      // Low wooded slopes carry one continuous light gradient. Confine
      // the fractured rock normals to exposed faces and the upper ridges.
      float crag=max(high,smoothstep(.32,.67,slope));
      vec2 incline=n.xz+gradient*mountain*mix(.29,.65,crag);
      float steepness=length(incline);
      // Planar projections along both walls and over the plateau, measured
      // in metres. Two scales of limestone retain cracks at grazing angles.
      vec3 p=vec3(st.x,alt,st.y)+vec3(coarse.r,coarse.g,coarse.r)*83.;
      vec3 weight=n*n;
      vec3 bedE42=weight.x*texture2D(arcRock,p.zy/970.).rgb
        +weight.y*texture2D(arcRock,mat2(.78,.63,-.63,.78)*p.xz/1470.).rgb
        +weight.z*texture2D(arcRock,p.xy/1030.).rgb;
      vec3 soilE42=texture2D(arcRock,(uv1+vec2(.24,.77)*alt+stone.rg*12.)/267.).rgb;
      // Centre the packed relief around the original limestone median.
      float cliff=bedE42.r+.086*cutGain42,rubble=soilE42.r+.086*cutGain42;
      float crack=(cliff-.5)*.73+(rubble-.5)*.44+.27*erosion+.24*flecks;
      float ridge=uplift+.56*crack+.33*weathering;
      float exposure=steepness+ridge*.57+.22*high;
      float above=smoothstep(climate.y-90.,climate.y+260.,belt+ridge*280.);
      float exposed=max(smoothstep(.50,.79,exposure)*(.52+.48*crag),above*.94);
      float snowLevel=belt-climate.x+ridge*235.+crack*485.-490.*steepness;
      float ice=smoothstep(-91.,98.,snowLevel)
           *(1.-smoothstep(.32,.76,steepness-ridge*.31));
      float key49=dot(normalize(vec3(incline.x,max(.2,n.y),incline.y)),sunDir49);
      float faceLight=clamp(1.+sunPower49*(.87*(key49-sunDir49.y)+.61*ridge),.39,1.48);
      vec3 scree=mix(vec3(.092,.098,.105),vec3(.36,.334,.29),clamp(.52+ridge*1.5,0.,1.));
      vec3 rock=mix(scree,scree*vec3(1.42,1.08,.8),dry)
          *clamp(.94+crack*2.87+.35*(grain.r-.5),.24,1.88);
      vec3 snow=mix(vec3(.35,.51,.75),vec3(.89,.90,.94),
          smoothstep(.37,1.14,faceLight+crack*.5));
      vec3 land=diffuseColor.rgb;
      float woods=(1.-smoothstep(.07,.17,land.g))*smoothstep(.006,.04,land.g-land.r);
      float variation=.47*(massif.r-.5)+.86*(coarse.r-.5)+.63*(stone.r-.5)+.26*(tuft.r-.48);
      float stand=.64*(massif.r-.5)+.82*(coarse.r-.5)+.27*(stone.r-.5);
      float glade=smoothstep(-.19,.059,stand+.26*slope+.11*high-.068);
      float forest=(1.-above)*(1.-dry)*max(woods*.83,glade*mountain);
      // The alpha channel contains individual crowns. Using the 6.6 km
      // geology projection here would give each spruce a 130 m canopy.
      float crown=tuft.a-.47+leaves*.77;
      forest=clamp(forest+forest*(1.-forest)*(.83*erosion+1.34*leaves),0.,1.);
      vec3 needles=mix(vec3(.016,.045,.035),vec3(.076,.121,.05),
          smoothstep(-.25,.24,stand+.19*variation+.11*crown));
      needles*=clamp(.98+.49*crown+.43*(grain.r-.5)+.56*leaves,.38,1.63);
      needles+=vec3(.016,.019,.006)*smoothstep(.11,.4,leaves+.35*erosion);
      vec3 grass=mix(vec3(.062,.105,.045),vec3(.22,.215,.086),
          smoothstep(-.16,.3,variation+ridge*.42));
      float detail=clamp(.98+.36*weathering+.49*(tuft.r-.46)+.43*(grain.b-.5)+.32*(grain.r-.49)+.09*crown+crack*.37,.47,1.55);
      float ocean=0.;
      #ifdef ARC_FIELDS
        ocean=smoothstep(.018,.056,(land.b-land.r)*arcParams.w)*(1.-smoothstep(42.,102.,alt));
        // At alpine airports the low resolution biome can contain bright
        // snow pixels projected into a carved valley. Shade the approach
        // and rim from the same local belt instead of the source albedo.
        float alpineBand=(1.-smoothstep(2290.,2510.,climate.x))*smoothstep(385.,620.,alt);
        land=mix(land,vec3(.097,.142,.073)/arcParams.w,alpineBand);
        // Only gentle, low ground can carry the crop atlas. Shoals, arid
        // basins, shoulders and saddles have separate land cover.
        float arable=smoothstep(.001,.047,(land.g-land.b)*arcParams.w);
        float fieldMask=(1.-smoothstep(.036,.125,slope+.033*abs(variation)))
            *(1.-smoothstep(790.,1200.,belt))*(1.-ocean)*arable*(1.-.54*alpineBand);
        vec2 basin=uv1+vec2(820.,580.)*continent.rg+104.*massif.rg+17.*coarse.rg;
        vec3 wheat=texture2D(arcCrops,basin/1350.).rgb;
        vec3 hay=texture2D(arcCrops,mat2(.84,.56,-.56,.84)*basin/1830.).rgb;
        vec3 fieldsRGB=mix(wheat,hay,smoothstep(.43,.54,massif.r+.21*coarse.g));
        float clearing=smoothstep(-.08,.14,variation+massif.g*.17);
        land=mix(land,fieldsRGB/arcParams.w,fieldMask*(.52+.41*clearing));
        forest=max(forest,fieldMask*(1.-clearing)*.86);
        mountain=max(mountain,smoothstep(690.,1220.,belt)*arable);
      #endif
      vec3 exposedSoil=mix(grass,vec3(.341,.227,.142)*(.97+ridge*.87+crack*1.29),dry);
      land=mix(land,exposedSoil/arcParams.w,mountain);
      land=mix(land,needles/arcParams.w,forest);
      vec3 surface=mix(land*detail,rock/arcParams.w,exposed);
      surface=mix(surface,snow*(1.+crack*.39)/arcParams.w,ice);
      surface*=mix(1.,faceLight,mountain*(.82-.33*ice));
      surface*=1.+mountain*clamp(.45*erosion+.31*flecks,-.26,.31)*(1.-ice);
      #ifdef ARC_AIRFIELD
        // Sub-metre grass, the alternating cut of a mower and fine seed
        // rows resolve in the foreground, fading with the screen footprint.
        float nearGrass=1.-smoothstep(1.1,6.8,length(fwidth(st)));
        vec3 fleck=texture2D(arcGrain,uv1*.0073,-.75).rgb;
        vec3 sod=texture2D(arcRelief,uv0/118.+.02*stone.rg,-.54).rgb;
        float blades=clamp(.48*(fleck.b-.5)+.32*(grain.b-.5)+.41*(sod.g-.5)+.28*(sod.r-.46),-.42,.52);
        // Adjacent mowing passes catch the sun differently. Subtle width
        // variation and breaks in the maintained swath keep those passes
        // local instead of projecting one striped pattern down the field.
        float greenRun20=.65*bankRough.r+.35*tuft.r;
        float mown20=smoothstep(.365,.594,greenRun20+.36*(edgeWarp.r-.5));
        float mowPhase20=st.x*.427+sin(st.x*.056)*.85+.25*sod.r;
        float mowLine=sin(mowPhase20);
        float mowing=(smoothstep(-.46,.46,mowLine)-.5)*(.017+.062*mown20)
          *(1.-smoothstep(.8,4.2,fwidth(st.x)));
        float airportGrass=(1.-smoothstep(220.,520.,abs(st.x)))*smoothstep(-245.,-64.,-st.y);
        float leafMask=smoothstep(.008,.059,diffuseColor.g-diffuseColor.b)
           *(1.-max(max(artery,taxi),max(cityMask,river)))*(1.-mountain);
        float straw=sin((farms.x+.007*stone.r)*2530.);
        float furrow=(1.-smoothstep(.55,2.25,fwidth(farms.x)*2530.))*.055*straw;
        surface*=1.+leafMask*(nearGrass*(blades+furrow*(1.-airportGrass))+mowing*airportGrass);
        // Give the parcel atlas a sharper edge without magnifying shadows
        // or changing the colours of town blocks, roads and paved aprons.
        float fieldFade=agri*leafMask*nearGrass*(1.-.72*pasture)*(1.-airportGrass);
        surface+=fieldFade*.44*(fineField-meadow);
        ${airfieldDetail}
        #ifdef FA_CANOPY20
        if(ready45<.5){
        // Use local metres and terrain elevation so sloping ground does not
        // stretch. The two bearings share one seamless, mipmapped atlas.
        // Offset the swaths by low-frequency watershed noise in world space.
        vec2 edge26=st+vec2(.38,-.29)*alt+62.*(coarse.rg-.5)+31.*(massif.gb-.5);
        vec2 uv26=mat2(.919,.395,-.395,.919)*edge26/219.;
        vec2 alt26=mat2(.612,-.791,.791,.612)*edge26/349.+vec2(.32,.55);
        vec4 scrub26=texture2D(faFringe26,uv26,-.34);
        vec4 patch26=texture2D(faFringe26,alt26,-.36);
        float zone26=smoothstep(.29,.6,edgeWarp.r*.71+watershed.y*.34+bankRough.g*.12);
        vec4 cover26=mix(scrub26,patch26,zone26);
        float light26=dot(cover26.rgb,vec3(.26,.63,.11));
        float close26=1.-smoothstep(3.4,15.,footprint);
        float raw26=offRunway*(1.-max(roadside,max(taxi,cityMask)))*(1.-river)
          *(1.-ice)*(1.-exposed)*(1.-smoothstep(.2,.42,classes.r));
        float matte26=cover26.a*clamp(raw26,0.,1.)*(1.-.68*agriculture)
          *(1.-.84*forest)*(1.-.49*mountain)*(.58+.42*close26);
        vec3 dry26=mix(vec3(.208,.131,.068),vec3(.59,.442,.252),clamp(light26*2.45,0.,1.));
        vec3 natural26=mix(cover26.rgb*vec3(1.03,1.082,1.037),dry26,arcArid);
        vec3 earth26=natural26*(.85+.41*stone.r)*clamp(faceLight,.7,1.15)*contactShade;
        surface=mix(surface,earth26,.64*matte26);
        surface*=1.+clamp((light26-.16)*1.92,-.27,.32)*matte26;
        }
        // Keep individual crowns close to their physical diameter on slopes.
        // The DEM defines the tree line. Exclude roads, coast, taxi lanes,
        // commercial plots and the full runway safety strip.
        float mappedWood=smoothstep(.48,.86,classes.a);
        float groveMask=offRunway*(1.-above)*(1.-ice)*(1.-exposed)*(1.-arcArid)
          *(1.-max(max(roadside,taxi),max(cityMask,river)))*(1.-smoothstep(.11,.38,classes.r));
        float clearings=smoothstep(.26,.57,.43*edgeWarp.r+.38*watershed.g+.24*bankRough.g);
        float thicket=max(mappedWood*(.49+.51*clearings),forest*.82);
        vec2 canopyUV=mat2(.882,.471,-.471,.882)*(st+vec2(.41,.62)*alt+12.*stone.rg+55.*massif.rb);
        vec2 woodlandGradX=dFdx(canopyUV),woodlandGradY=dFdy(canopyUV);
        float canopyWeight=groveMask*thicket;
        if(canopyWeight>.018){
          vec4 canopy=textureGrad(faWoodland,canopyUV/287.,woodlandGradX/287.,woodlandGradY/287.);
          vec3 cooler=mix(vec3(1.16,1.09,.83),vec3(.61,.82,.86),clamp(alt*.00074+.23*stand,0.,1.));
          float lum=dot(canopy.rgb,vec3(.23,.7,.07));
          vec3 leafTone=mix(canopy.rgb,vec3(lum),.13);
          vec3 deep=leafTone*(.91+.37*lum)*cooler*clamp(faceLight,.55,1.23)/arcParams.w;
          surface=mix(surface,deep,.77*canopyWeight*canopy.a);
        }
        #endif
        // Keep the actual field boundaries, soil colour and sparse vegetation
        // from the local aerial. Earlier passes could overwrite a dry field with
        // a green pasture for a second time. Modulate only below its texel scale.
        // Neither foliage nor straw may leak onto a paved or flooded surface.
        float meadow44=(1.-max(max(taxi,roadside),max(river,cityMask)))*
          (1.-max(ice,exposed))*(1.-mountain)*(1.-forest);
        float microCover44=meadow44*fieldScale22;
        float detail44=clamp(.86*windrow22+.66*mottling+.46*soil22
             +.34*flecks+.24*blades+.44*(sod.r-.48)*micro,-.32,.32);
        float tussock44=clamp(.71*erosion+.33*(tuft.r-.41)+.68*(stone.r-.5)
          +.41*(fleck.r-.5)+.63*(bankRough.r-.5),-.39,.39)*midRange;
        float rawBrightness44=dot(fieldAlbedo37,vec3(.2126,.7152,.0722));
        float sunBleach44=smoothstep(.36,.79,rawBrightness44);
        float sward44=clamp(.32+.62*groundClimate44.x+.14*bare22
             +.23*(pavement18.b-.5)-.18*(greenRun20-.5),0.,1.);
        vec3 hay44=mix(vec3(.107,.139,.057),vec3(.299,.196,.102),sward44);
        float nearCut44=(1.-offRunway)*meadow44;
        #ifdef FA_PHOTO38
          // Use a controlled highlight shoulder for roofs in bright Sentinel
          // imagery. Preserve the difference between dark groves and red soil.
          vec3 measured44=fieldAlbedo37*(.91-.23*sunBleach44);
          measured44=mix(measured44,vec3(rawBrightness44*.78),.17);
          #ifdef FA_SHARP44
            // Recover contrast lost to resampling by comparing two existing
            // mip levels. Limit halos at dark tree lines and coastlines.
            vec3 base44=textureLod(map,vMapUv,1.45).rgb;
            float contrast44=rawBrightness44-dot(base44,vec3(.2126,.7152,.0722));
            float lift44=clamp(.74*contrast44/max(.08,rawBrightness44),-.22,.18);
            measured44*=1.+lift44*(1.-smoothstep(3.,14.,footprint))*(1.-sunBleach44);
          #endif
          float irrigation44=smoothstep(-.015,.049,fieldAlbedo37.g-fieldAlbedo37.r);
          vec3 verge44=mix(hay44,vec3(.073,.112,.045),.71*irrigation44);
          float strip44=nearCut44*(1.-.51*damp20);
          measured44=mix(measured44,verge44,.41*strip44);
          // Read the unwarped aerial as long-range colour and the two packed
          // grass scales as relief. Preserve fine dry stems on red earth too.
          measured44*=mix(vec3(1.),vec3(.73,.95,.84),damp20*nearCut44*.71);
          float shade44=(.91+.15*sunlit)*(1.-.73*occlusion);
          measured44*=shade44*mix(1.,clamp(faceLight,.72,1.2),mountain*.42);
          measured44*=1.+microCover44*(detail44+mowing*airportGrass-.2*ditch21-.31*tyre21*wear21)
            +.45*(1.-meadow44)*detail44+(.72-.42*cityMask)*tussock44;
          float photoWeight44=(1.-max(max(roadside,taxi),river))*(1.-ice)*
             (1.-.61*mountain)*(1.-.35*exposed);
          float confidence44=.902-.14*meadow44*micro-.28*forest;
          #ifdef FA_GROUND45
            // A 10 m photo carries land colour and field shapes. Preserve
            // its broad gradient but let existing soil break up bright blobs.
            confidence44*=1.-meadow44*(.19+.18*sunBleach44)*ready45;
          #endif
          surface=mix(surface,measured44,photoWeight44*confidence44);
        #else
          // Outside the photo footprint use the climate palette of this
          // airport. Confine mown lanes to maintained grass, not open fields.
          vec3 cutGrass44=hay44*contactShade*(.87+.19*sunlit)
            *(1.+detail44+.55*tussock44+.39*mowing-.23*ditch21-.36*tyre21*wear21);
          surface=mix(surface,cutGrass44,.57*nearCut44);
          float parcel44=fieldMask37*meadow44*(1.-nearCut44);
          surface=mix(surface,fieldAlbedo37*contactShade*(1.+detail44),.61*parcel44);
        #endif
        #ifdef FA_GROUND45
          // This four-quadrant sheet occupies the old shrub sampler. Get
          // the footprint before branching and wrap only inside each cell.
          float dry45=clamp(groundClimate44.x*.57+.42,0.,1.);
          float light45=0.;
          float dark45=1.-smoothstep(.018,.111,rawBrightness44);
          float earth45=clamp(.23+.71*dry45-.46*damp20+.62*(stone.r-.5),0.,1.);
          float crop45=agri*(1.-airportGrass)*(1.-smoothstep(.075,.19,slope));
          float bare45=clamp((.67*earth45+.48*bare22+.23*(stone.g-.5))*(1.-.64*crop45),0.,1.);
          float mask45=clamp(meadow44*(1.-artery)*(1.-.66*dark45),0.,1.);
          #ifdef FA_PHOTO38
            // Ground paint and parking lots can be spectrally similar to
            // dry grass. Exclude all projected pavement and muted rooftops.
            mask45*=1.-max(paving38,.69*neutral38*sunBleach44);
            earth45=mix(earth45,.94-.88*irrigation44,.43);
          #endif
          mask45*=ready45*(1.-smoothstep(23.,63.,footprint));
          if(mask45>.012){
            float side45=float(textureSize(faFringe26,0).x)*.5;
            float cropZone45=step(.47,crop45);
            vec2 stripe45=mat2(.988,.154,-.154,.988)*st;
            vec2 cross45=mat2(.648,-.762,.762,.648)*st;
            vec2 field45=mat2(.965,.262,-.262,.965)*st+44.*edgeWarp.rg+13.*coarse.gb;
            // A second direction and phase prevent rows of identically
            // orientated field seams and identical neighbouring grass clumps.
            float district45=step(.58,watershed.g+.27*(coarse.r-.5));
            vec2 basin45=mix(field45,field45.yx*vec2(.83,-1.21),district45);
            float factor45=mix(1./89.,1./403.,cropZone45);
            vec2 uv45=mix(cross45+6.*coarse.rg+1.8*stone.gb,basin45,cropZone45)*factor45;
            float scale45=mix(15.,24.,dry45);
            // Drift across turf patches in world space. Two incommensurate
            // frequencies break up whole rows on long, level final approaches.
            vec2 warp45=4.65*sin(st.yx*vec2(.116,.073)+5.9*coarse.rg)
                       +6.13*sin(uv0*vec2(.078,.049)+4.8*tuft.rg);
            vec2 fine45=(stripe45+warp45+.37*fleck.rb+6.2*bankRough.rg+3.3*stone.gb)/scale45;
            // Choosing an explicit LOD avoids pollution across the atlas
            // boundaries. The finest blades fade before mips get too small.
            vec2 lod45=clamp(log2(max(vec2(1.),.56*footprint*side45*vec2(1./scale45,factor45))),vec2(0.),vec2(log2(side45)-3.));
            vec2 edge45=.56*exp2(ceil(lod45))/side45;
            float green45=1.-smoothstep(.35,.67,earth45);
            vec2 grass45=vec2(step(.5,green45),1.);
            vec2 plate45=mix(vec2(0.,0.),vec2(1.,0.),cropZone45);
            vec2 st45=clamp(fract(fine45),vec2(edge45.x),vec2(1.-edge45.x));
            vec2 macro45=clamp(fract(uv45),vec2(edge45.y),vec2(1.-edge45.y));
            vec3 stem45=textureLod(faFringe26,(grass45+st45)*.5,lod45.x).rgb;
            if(green45>.02&&green45<.98){
              vec3 alternate45=textureLod(faFringe26,(vec2(1.-grass45.x,1.)+st45)*.5,lod45.x).rgb;
              stem45=mix(stem45,alternate45,abs(grass45.x-green45));
            }
            vec3 soil45=textureLod(faFringe26,(plate45+macro45)*.5,lod45.y).rgb;
            float patch45=mix(.15+.64*bare45,.39+.43*crop45,cropZone45);
            // Linear luminance per tile. Keep local hue from both the
            // imagery and the climate palette while transferring fine detail.
            float stemL45=dot(stem45,vec3(.2126,.7152,.0722));
            float soilL45=dot(soil45,vec3(.2126,.7152,.0722));
            float stemNorm45=stemL45/mix(.255,.157,green45);
            float soilNorm45=soilL45/mix(.179,.146,cropZone45);
            float gain45=mix(clamp(stemNorm45,.49,1.56),clamp(soilNorm45,.47,1.61),patch45)-1.;
            light45=mask45*gain45;
            vec3 paint45=mix(stem45,soil45,patch45);
            // Keep unpaved parcels in the colour family of their own
            // catchment. Shared shadows stay continuous across the cut.
            vec3 finish45=paint45*(.79+.39*sunlit)*contactShade;
            float weight45=(.22+.12*cropZone45+.11*nearGrass)*(1.-.37*arcArid);
            surface=mix(surface,finish45,mask45*weight45);
            surface*=1.+mix(.39,.68,max(cropZone45,micro))*light45;
          }
          #ifdef FA_PHOTO38
            // At 10 m/texel a pale roof in older imagery bleeds onto soil
            // beyond its OSM footprint. Compress that highlight locally,
            // retaining its gravel colour and fine variation. Leave mapped
            // roads, aprons, snow, water and runway paint alone.
            float glare45=neutral38*smoothstep(.21,.49,rawBrightness44)*ready45;
            glare45*=1.-max(max(max(roadside,taxi),max(ice,river)),paving38);
            vec3 gravel45=mix(vec3(.124,.117,.092),vec3(.182,.126,.073),earth45);
            gravel45*=contactShade*(.91+.19*sunlit+.92*detail44+.77*tussock44+.49*light45);
            surface=mix(surface,gravel45,clamp(.91*glare45,0.,1.));
          #endif
        #endif
        surface*=1.-groundClimate44.y*microCover44*(.11+.12*damp20);
        // A river is neither a dark stand of trees nor a blue meadow.
        // Keep the channel separate from all vegetation and soil shading.
        float channel=(classes.r+.038*(fleck.r-.5)+.02*(grain.r-.5))*(1.-max(taxi,artery));
        // The channel mask is filtered at terrain resolution. Approximate
        // distance to the shore in metres from its screen-space gradient.
        float shoreSlope49=clamp(fwidth(classes.r)/max(.05,subpixel),.036,.096);
        float inset49=(channel-.355)/shoreSlope49+1.41*(stone.g-.5)+.57*(grain.r-.5);
        float wetEdge49=smoothstep(-.73,5.8,inset49);
        float waterBand=smoothstep(-.91,.94,inset49)*smoothstep(.65,.98,diffuseColor.a);
        float bankBand=smoothstep(.16,.302,channel)*(1.-smoothstep(.35,.431,channel));
        vec3 stones=mix(vec3(.076,.069,.048),vec3(.39,.348,.248),clamp(.54+crack*2.4+blades,0.,1.));
        stones*=(1.-.54*smoothstep(.283,.365,channel))*(1.+.49*erosion+.61*flecks);
        float silt49=smoothstep(-5.,.1,inset49)*(1.-wetEdge49)*(1.-max(taxi,artery));
        vec3 margin49=mix(vec3(.056,.061,.026),stones*.72,smoothstep(.19,.74,coarse.r+.22*stone.g));
        surface=mix(surface,margin49,max(bankBand*.89,silt49*.94));
        mat2 flowAxis=mat2(.97,.24,-.24,.97);
        // Cheap drift in the broad channel colour. Evaluate the finer
        // transverse currents only where the fragment really is water.
        vec2 current=flowAxis*(st${material.userData.riverSky ? '-tide49.xy*tide49.z' : ''});
        vec3 ripples=texture2D(arcGrain,current*vec2(.0035,.0095)+.024*fleck.rg).rgb;
        vec3 stream=mix(vec3(.088,.186,.146),vec3(.019,.075,.087),smoothstep(.36,.75,channel));
        stream=mix(stream,vec3(.068,.078,.048),.62*max(0.,groundClimate44.x));
        stream*=.98+.38*(ripples.r-.5)+.12*(ripples.b-.5)+.14*(sod.b-.5);
        surface=mix(surface,mix(margin49*.72,stream,wetEdge49),waterBand);
      #endif
      // Reintroduce relief above the orthophoto pass, otherwise a single
      // 10 m aerial pixel blankets the cliff regardless of its inclination.
      float drySlope49=clamp(.18+.7*dry+.45*steepness,0.,1.);
      float mask49=(1.-ocean)*(1.-ice)*(1.-.83*forest);
      #ifdef ARC_AIRFIELD
        mask49*=(1.-max(max(river,waterBand),bankBand))*(1.-max(max(roadside,artery),max(taxi,cityMask)));
        mask49*=max(offRunway,smoothstep(.14,.28,slope));
        #ifdef FA_PHOTO38
          mask49*=1.-paving38;
        #endif
      #endif
      float bed49=mask49*max(smoothstep(.085,.43,slope),above*.73);
      vec3 stoneTint49=mix(vec3(.144,.139,.125),vec3(.224,.146,.089),dry);
      vec3 shale49=mix(stoneTint49,rift49,.35*drySlope49)*(.88+.41*coarse.r);
      float ridges49=clamp(.72*relief49+.58*erosion+.27*weathering,-.50,.47);
      surface=mix(surface,shale49*faceLight/arcParams.w,min(.83,.61*bed49*finish49));
      surface*=1.+mask49*clamp(mix(.73*soil49*finish49+.49*ridges49,ridges49,bed49)
        *(.41+.59*drySlope49)*(1.-smoothstep(9.,34.,subpixel)),-.46,.52);
      // Stratified cuts follow height contours and split along gullies.
      // Normal offsets follow the slope and face away from the key light.
      if(mountain>.07 && finish49>.0){
        float ledge50=alt+.039*st.x+.016*st.y+33.*ridge+14.*weathering;
        float cleft50=.5+.5*cos(ledge50*.176+1.6*strata.r);
        float seam50=pow(cleft50,7.)*(1.-smoothstep(3.,23.,subpixel));
        float sunCut50=dot(gradient,sun50.xz);
        float fissure50=clamp((bedE42.g-.5)*.94+sunCut50*.87+1.18*uplift-.29*seam50,-.53,.5);
        float bedrock50=mountain*mask49*sunPower49*min(finish49,1.);
        surface*=1.+fissure50*bedrock50;
        surface*=mix(vec3(1.),vec3(.77,.83,.97),max(0.,-sunCut50)*bedrock50);
      }
      surface*=cloud50(arcSurface.xyz);
      float block49=shadeAt49*sunPower49;
      surface*=vec3(1.)-block49*vec3(1.,.92,.77);
      #ifdef FA_GEO42
        vec3 soilMix42=mix(soilE42,bedE42,.48+.28*exposed);
        float runoffE42=soilMix42.g-.49;
        float heightE42=soilMix42.r-.39-.22*runoffE42+.12*(soilMix42.b-.17);
        float strengthE42=cutGain42*(1.-ocean)*(1.-ice)*(1.-.73*forest)
          *(1.-smoothstep(4.,32.,subpixel))*(.58+.42*mountain);
        #ifdef ARC_AIRFIELD
          strengthE42*=offRunway*(1.-max(max(roadside,artery),max(taxi,cityMask)))
            *(1.-max(river,waterBand));
          #ifdef FA_PHOTO38
            strengthE42*=.25*(1.-paving38);
          #endif
        #endif
        surface*=1.+strengthE42*(.27*heightE42-.21*runoffE42+
          vec3(.29,.17,.057)*(soilMix42.b-.17)*(1.-.78*steepness));
        heightE42*=mix(.18,.83,exposed);
        heightE42+=.46*bed49*ridges49*(1.-smoothstep(.8,7.,subpixel));
        #ifdef ARC_AIRFIELD
          // Reuse the existing normal differential for low grass and loose
          // soil instead of spending a seventeenth sampler on a normal map.
          float sodGain44=microCover44*(1.-smoothstep(.23,1.6,footprint));
          heightE42=heightE42*strengthE42+sodGain44*(.061*windrow22+.046*blades+.03*flecks);
          #ifdef FA_GROUND45
            heightE42+=.036*sodGain44*light45;
          #endif
          strengthE42=1.;
        #endif
      #endif
      diffuseColor.rgb=clamp(mix(surface,diffuseColor.rgb,ocean),.0001,1.);`,
      )
    if (atlas42) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', cuts42)
    // In rain a constant exponential fog reaches full opacity several
    // kilometres before the mountains. Keep the valley in rain, but let
    // higher slopes emerge through patchy mist beneath the cloud base.
    if(c.a.type==='mountains' && c.vis==='Clear' && !cruise && c.time!=='Night'){
      shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
        // The atmosphere is thinner above the valley. Preserve an aerial
        // blue shift in shadow, with more contrast on sunlit high ridges.
        vec3 preHaze49=gl_FragColor.rgb;
        #include <fog_fragment>
        float thinAir49=smoothstep(130.,950.,arcSurface.y);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,preHaze49,.50*thinAir49);
      `)
    }
    if (c.vis === 'Storm' || c.vis === 'Rain') {
      shader.vertexShader =
        'varying float ridgeHeight;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          ridgeHeight=(modelMatrix*vec4(position,1.)).y-cameraPosition.y;`,
        )
      shader.fragmentShader =
        'varying float ridgeHeight;\n' +
        shader.fragmentShader.replace(
          '#include <fog_fragment>',
          `#ifdef USE_FOG
        float lift = smoothstep(105.,640.,ridgeHeight+315.*weathering);
        float bank = clamp(.5+1.6*weathering+.65*uplift,0.,1.);
        float loss = fogDensity * vFogDepth;
        float rainFog = exp(-loss*loss);
        float highFog = exp(-.086*loss*loss)*(.51+.41*bank);
        float clearAir = mix(rainFog,max(rainFog,highFog),lift);
        float elevation = max(0.,ridgeHeight)/max(10.,vFogDepth);
        vec3 mist = fogColor*mix(vec3(1.),vec3(.81,.84,.893),smoothstep(.008,.205,elevation));
        gl_FragColor.rgb = mix(mist,gl_FragColor.rgb,clearAir);
        #endif`,
        )
    }
    if (material.userData.riverSky) {
      shader.uniforms.riverSky = { value: material.userData.riverSky }
      Object.assign(shader.uniforms, tide49(material.userData.riverSky,c))
      shader.vertexShader =
        'varying vec3 riverRay;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          riverRay=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;`,
        )
      shader.fragmentShader =
        flow49 + glint49 + 'uniform vec4 light49; uniform sampler2D riverSky; varying vec3 riverRay;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        // Filter across the projected river surface, even on the long
        // oblique stretches where a distance-only mip leaves bright lines.
        vec2 riverDx=dFdx(st),riverDy=dFdy(st);
        if (waterBand>.002) {
          vec3 ray=normalize(riverRay);
          float span49=max(length(riverDx),length(riverDy));
          float resolved49=1.-smoothstep(.25,6.2,span49);
          float depth49=smoothstep(.38,.76,channel);
          vec2 flowPt49=current49(st);
          mat2 riverScale=mat2(.008,0.,0.,.024)*flowAxis;
          vec2 small=textureGrad(arcRelief,riverScale*flowPt49+.023*ripples.rg,
            riverScale*riverDx,riverScale*riverDy).gb-.5;
          vec2 riverSlope=(.156*resolved49*(small*flowAxis)+.108*(ripples.gb-.5))
            *tide49.w*(.42+.58*depth49);
          vec2 eddy50=flowAxis*flowPt49;
          #ifdef FA_LADAKH54
            // Break up parallel marching bands over a wide glacial river.
            eddy50+=39.*(bankRough-.5)+15.*(ripples.rg-.5)+11.*small;
          #endif
          vec2 turbulence50=sin(eddy50*vec2(.17,.36)+ripples.xy*4.+eddy50.yx*.094);
          float far50=1.-smoothstep(4.,20.,span49);
          riverSlope+=.058*turbulence50*flowAxis*far50*tide49.w;
          #ifdef FA_LADAKH54
            riverSlope*=.39+.42*resolved49;
          #endif
          vec3 N=normalize(vec3(riverSlope.x,1.,riverSlope.y));
          vec3 reflected=reflect(ray,N);
          vec2 skyUV=vec2(fract(atan(reflected.z,-reflected.x)*.159155),.5+.31831*asin(clamp(abs(reflected.y),.047,.98)));
          float incidence=mix(abs(ray.y),abs(dot(N,ray)),.69);
          float waveFresnel=.029+.56*pow(1.-clamp(incidence,0.,1.),4.45);
          float rough49=clamp(.32*tide49.w+.46*(ripples.g-.5),.085,.9);
          vec3 broad49=textureLod(riverSky,skyUV,1.99+2.1*rough49).rgb;
          float beam49=glint49(reflected,light49.xyz,rough49,resolved49);
          vec3 tint49=mix(vec3(1.,.59,.33),vec3(.97,.96,1.),smoothstep(.08,.51,light49.y));
          // Keep the existing terrain shadows and bank tint in diffuse light.
          float shade49=clamp(outgoingLight.g*11.,.057,1.);
          vec3 stream49=mix(outgoingLight*(1.-.19*depth49),broad49,waveFresnel);
          stream49+=tint49*light49.w*beam49*shade49;
          float foam50=smoothstep(.6,.98,turbulence50.x*turbulence50.y)*(1.-smoothstep(.0,6.,inset49));
          #ifdef FA_LADAKH54
            foam50*=.48*resolved49;
            stream49*=vec3(.86,1.02,.92)*(1.+.055*far50*turbulence50.y);
          #else
            stream49*=1.+.098*far50*turbulence50.y;
          #endif
          stream49+=vec3(.45,.5,.47)*foam50*far50*day50;
          stream49*=cloud50(arcSurface.xyz);
          outgoingLight=mix(outgoingLight,stream49,waterBand*(.18+.82*wetEdge49));
        }
        #include <opaque_fragment>`,
        )
    }
    if (cruise && skyMap)
      seaReflection(shader, skyMap, false, c.time === 'Night')
  }
}

// The same element order is used in every height tile. Three's stock plane
// construction first builds several large JS arrays and then copies them to
// typed arrays. Retain only the index template and fill the final buffers
// directly. Each mesh owns its GPU index so a neighbour can be released.
const terrainIndices = new Map()
function gridMesh(divisions) {
  const side = divisions + 1,
    n = side * side
  let order = terrainIndices.get(divisions)
  if (!order) {
    order =
      n > 65535
        ? new Uint32Array(6 * divisions * divisions)
        : new Uint16Array(6 * divisions * divisions)
    let at = 0
    for (let v = 0; v < divisions; v++) {
      for (let u = 0; u < divisions; u++) {
        const i = v * side + u
        order[at++] = i
        order[at++] = i + side
        order[at++] = i + 1
        order[at++] = i + side
        order[at++] = i + side + 1
        order[at++] = i + 1
      }
    }
    terrainIndices.set(divisions, order)
  }
  const geo = new T.BufferGeometry()
  geo.setIndex(new T.BufferAttribute(order.slice(), 1))
  geo.setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array(n * 3), 3),
  )
  geo.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3))
  geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2))
  return geo
}

// On a regular height lattice the surface gradient only needs four heights.
// Use one-sided samples at the boundary. The common route seam below then
// pins the shared vertices to measurements across both tiles.
function gridNormals(mesh, divisions, step) {
  const p = mesh.attributes.position.array,
    normal = mesh.attributes.normal.array
  const side = divisions + 1,
    stride = side * 3
  for (let row = 0; row <= divisions; row++) {
    const up = row === 0 ? 0 : stride
    const down = row === divisions ? 0 : stride
    const scale = up && down ? 1 : 2
    for (let col = 0; col <= divisions; col++) {
      const i = 3 * (row * side + col)
      const left = col === 0 ? 0 : 3,
        right = col === divisions ? 0 : 3
      const dx = (p[i + 1 - left] - p[i + 1 + right]) * (left && right ? 1 : 2)
      const dz = (p[i + 1 - up] - p[i + 1 + down]) * scale
      const dy = 2 * step
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz)
      normal[i] = dx * inv
      normal[i + 1] = dy * inv
      normal[i + 2] = dz * inv
    }
  }
}

// World-space vertices keep neighboring cells aligned. Fine perimeter vertices interpolate
// their coarse neighbors, so mixed resolutions cannot open a crack in a valley wall.
// Refinement runs in small batches on the animation clock. Callers that need
// a surface immediately (initial coverage and the local map) use the same
// generator synchronously. Never expose a half-built geometry to Three.
export function patchGrid(...args) {
  const build = patchRows(...args)
  for (;;) {
    const step = build.next()
    if (step.done) return step.value
  }
}

export function* patchRows(
  x,
  z,
  size,
  base,
  fine,
  vertex,
  local = false,
  factor = 3,
) {
  const divisions = base * (fine ? factor : 1)
  const mesh = gridMesh(divisions)
  const p = mesh.attributes.position
  const uv = mesh.attributes.uv
  const shades=vertex.shade49?new Float32Array(p.count):null
  if(shades)mesh.setAttribute('shade49',new T.BufferAttribute(shades,1))
  const step = size / divisions
  // Sample no more than about 400 terrain points per batch. A cruise sample
  // includes colour, relief and coastline interpolation, not just a height.
  const block = Math.max(1, Math.floor(400 / (divisions + 1)))
  for (let row = 0; row <= divisions; row++) {
    if (row && row % block === 0) yield
    const Z = z + Math.fround(row * step - size / 2)
    for (let col = 0; col <= divisions; col++) {
      const i = row * (divisions + 1) + col
      const X = x + Math.fround(col * step - size / 2)
      p.setXYZ(i, X, vertex(X, Z, i), Z)
      if(shades)shades[i]=vertex.shade49(X,Z)
      if (local) uv.setXY(i, 0.5 + X / 15360, 0.5 - Z / 15360)
      else uv.setXY(i, col / divisions, 1 - row / divisions)
    }
  }
  if (fine) {
    yield
    for (const [start, stride] of [
      [0, 1],
      [0, divisions + 1],
      [divisions, divisions + 1],
      [divisions * (divisions + 1), 1],
    ]) {
      for (let j = 0; j < divisions; j += factor) {
        const k = start + j * stride,
          a = p.getY(k),
          b = p.getY(k + factor * stride)
        for (let step = 1; step < factor; step++)
          p.setY(k + stride * step, a + ((b - a) * step) / factor)
      }
    }
  }
  gridNormals(mesh, divisions, step)
  // Adjacent tiles need identical lighting along the seam. Both sides
  // evaluate the same centered gradient, even when one is a coarser level.
  const normals = mesh.attributes.normal
  const d = size / base
  const pitch = divisions + 1
  const normal = new T.Vector3()
  {
    const height = (x, z) => vertex(x, z, -1)
    for (const [first, step] of [
      [0, 1],
      [0, pitch],
      [divisions, pitch],
      [divisions * pitch, 1],
    ]) {
      const stride = fine ? factor : 1
      for (let j = 0; j <= divisions; j += stride) {
        const index = first + j * step,
          X = p.getX(index),
          Z = p.getZ(index)
        normal
          .set(
            height(X - d, Z) - height(X + d, Z),
            2 * d,
            height(X, Z - d) - height(X, Z + d),
          )
          .normalize()
        normals.setXYZ(index, normal.x, normal.y, normal.z)
        if (!j || !fine) continue
        const prev = index - step * stride
        for (let k = 1; k < stride; k++) {
          const t = k / stride
          normals.setXYZ(
            prev + k * step,
            normals.getX(prev) * (1 - t) + normal.x * t,
            normals.getY(prev) * (1 - t) + normal.y * t,
            normals.getZ(prev) * (1 - t) + normal.z * t,
          )
        }
      }
    }
  }
  mesh.computeBoundingSphere()
  return mesh
}

// Match a new fine mesh to the old triangles, then ease to the measured
// elevations over a short real-time interval, independent of simulation rate.
export function refinePatch(mesh, base) {
  const before = base.attributes,
    after = mesh.attributes
  const pitch = Math.sqrt(before.position.count)
  const width = Math.sqrt(after.position.count)
  const scale = (width - 1) / (pitch - 1)
  const channels = before.color
    ? ['position', 'normal', 'color']
    : ['position', 'normal']
  // Interpolate height separately. The x/z grid never moves. This reduces
  // transient storage by a third and avoids allocating per-vertex iterators.
  const attrs = channels.map((key) => {
    const attr = after[key]
    const n = key === 'position' ? 1 : 3
    const count = n * after.position.count
    const target = attr.array
    const end = n === 1 ? new Float32Array(count) : target.slice()
    if (n === 1) {
      for (let k = 0; k < count; k++) end[k] = target[k * 3 + 1]
    }
    return {
      attr,
      n,
      target,
      end,
      low: new Float32Array(count),
      src: before[key].array,
    }
  })
  for (let i = 0; i < after.position.count; i++) {
    const u = (i % width) / scale,
      v = Math.floor(i / width) / scale
    const col = Math.min(Math.floor(u), pitch - 2),
      row = Math.min(Math.floor(v), pitch - 2)
    const x = u - col,
      z = v - row,
      k = col + row * pitch
    const first = x + z <= 1
    const a = (first ? k : k + pitch + 1) * 3,
      b = (k + 1) * 3,
      d = (k + pitch) * 3
    const wa = first ? 1 - x - z : x + z - 1,
      wb = first ? x : 1 - z,
      wd = first ? z : 1 - x
    for (let channel = 0; channel < attrs.length; channel++) {
      const band = attrs[channel],
        src = band.src
      if (band.n === 1)
        band.low[i] = src[a + 1] * wa + src[b + 1] * wb + src[d + 1] * wd
      else
        for (let j = 0; j < 3; j++)
          band.low[3 * i + j] =
            src[a + j] * wa + src[b + j] * wb + src[d + j] * wd
    }
  }
  const start = performance.now()
  const blend = () => {
    const t = clamp((performance.now() - start) / 550)
    const u = t * t * (3 - 2 * t)
    for (let j = 0; j < attrs.length; j++) {
      const band = attrs[j],
        { low, end, target } = band
      const stride = band.n === 1 ? 3 : 1
      let offset = band.n === 1 ? 1 : 0
      for (let i = 0; i < low.length; i++, offset += stride)
        target[offset] = low[i] + (end[i] - low[i]) * u
      band.attr.needsUpdate = true
    }
    return t >= 1
  }
  blend()
  return blend
}

export function prioritize(cells, camera, shift, range) {
  const v = camera.getWorldDirection(new T.Vector3())
  const limit = Math.cos(
    1.18 * Math.atan(Math.tan((Math.PI * camera.fov) / 360) * camera.aspect) +
      0.16,
  )
  const list = []
  for (const cell of cells) {
    const x = cell.x - camera.position.x,
      z = cell.z + shift - camera.position.z
    const d = Math.hypot(x, z),
      forward = x * v.x + z * v.z
    const close = d < range * 0.38,
      inside = forward + cell.radius > d * limit
    cell.keep = d < range * 1.3 && (inside || close)
    if (d < range && (close || inside)) {
      cell.priority = d - 0.33 * forward
      list.push(cell)
    }
  }
  return list.sort((a, b) => a.priority - b.priority)
}

// Each tree has two side profiles and a crown. Three intersecting cards keep
// foliage depth at grazing angles while making overhead views read as trees.
// Tint, yaw, height, width and the mix of crowns vary independently per stand.
const treeCanvases = new Map()
function treeMap(pine) {
  if (treeCanvases.has(pine)) return treeCanvases.get(pine)
  const c = document.createElement('canvas')
  c.width = 768
  c.height = 192
  const g = c.getContext('2d'),
    r = random(pine ? 983 : 745)
  function leaf(x, y, a, b, s) {
    const v = Math.floor(Math.max(0, Math.min(255, s)))
    g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
    g.beginPath()
    g.ellipse(x, y, a, b, r() - 0.5, 0, Math.PI * 2)
    g.fill()
  }
  function tuft(x, y, a, t) {
    leaf(x, y, a, a * 0.69, t * 0.51)
    for (let j = 0; j < 18; j++) {
      const dz = r() * 2 - 1,
        dy = r() * 2 - 1
      const lit = t * (0.69 - dz * 0.17 - dy * 0.21 + r() * 0.48)
      leaf(x + a * dz, y + a * dy * 0.73, a * (0.19 + r() * 0.46), a * 0.4, lit)
    }
    for (let j = 0; j < 24; j++)
      leaf(
        x + (r() - 0.5) * a * 3.4,
        y + (r() - 0.5) * a * 2.1,
        0.45 + r() * 1.75,
        0.55 + r() * 1.7,
        t * (0.68 + r() * 0.8),
      )
  }
  // Three independent side profiles share one atlas and instanced draw.
  // A spruce has tiered branches with lit tips and deep, open undersides.
  // Draw the receding branches first, then the spreading outer boughs.
  for (let variant = 0; variant < 3; variant++) {
    g.save()
    g.translate(variant * 192, 0)
    g.beginPath()
    g.rect(3, 3, 186, 189)
    g.clip()
    g.fillStyle = '#6b584b'
    g.fillRect(93, 15, 6, 177)
    if (pine) {
      const layers = 10 + variant,
        base = 141 + variant * 6
      for (let i = 0; i <= layers; i++) {
        const t = i / layers
        const y = base - (base - 12) * t
        const reach = (14 + 70 * Math.pow(1 - t, 0.63)) * (0.84 + 0.16 * r())
        for (const side of [-0.42, 0.42, -1, 1]) {
          const x0 = 96 + 4 * Math.sin(i * 2.13 + variant)
          const length = side * reach * (0.63 + 0.44 * r())
          const start = y + r() * 7 - 3
          const dip = (0.33 + r() * 0.34) * Math.abs(length)
          const light = (side < 0 ? 193 : 143) + (r() - 0.5) * 60 + 26 * t
          for (let j = 0; j <= 9; j++) {
            const u = j / 9
            const x = x0 + u * length
            const yy = start + dip * u * (1.44 - u) + r() * 3 - 2
            const size = (10.6 - 4.3 * t) * (1 - 0.59 * u)
            const lit = light * (0.7 + 0.46 * u)
            leaf(x, yy + 3, size * 1.18, size * 0.74, lit * 0.48)
            for (let m = 0; m < 9; m++) {
              const dx = (r() - 0.5) * size * 2.6
              const dy = (r() - 0.55) * size * 1.9
              leaf(
                x + dx,
                yy + dy,
                size * (0.21 + r() * 0.42),
                1 + r() * 3,
                lit * (0.98 - (0.36 * dy) / size + 0.33 * r()),
              )
            }
          }
        }
      }
    } else {
      // Smaller crowns grow in lobes, with daylight between outer twigs.
      for (let i = 0; i < 14; i++) {
        const angle = i * 2.4
        const dist = i < 9 ? 45 + r() * 15 : r() * 32
        const cx = 96 + Math.cos(angle) * dist,
          cy = 87 + Math.sin(angle) * dist
        const radius = 15 + 14 * r()
        for (let j = 0; j < 7; j++) {
          const dx = (r() - 0.5) * radius * 1.72,
            dy = (r() - 0.5) * radius * 1.48
          tuft(
            cx + dx,
            cy + dy,
            7 + r() * 6,
            201 - 0.49 * (cx - 96) - 0.69 * (cy - 80) - dy * 1.66 + r() * 30,
          )
        }
      }
    }
    g.restore()
  }
  for (let j = 0; j < 175; j++) {
    const a = j * 2.403,
      d = (175 - j) * 0.423
    tuft(
      672 + Math.cos(a) * d,
      96 + Math.sin(a) * d,
      6 + r() * 8,
      204 - 0.87 * d - 0.21 * Math.cos(a) * d + r() * 43,
    )
  }
  treeCanvases.set(pine, c)
  return c
}
// Keep the compact procedural map immediately available during startup,
// then upload both species in the same layout without rebuilding trees.
// The supplied strip has unequal-width crowns, separated at these gutters.
const botanicalMaps = new Map()
function botanicalMap(pine) {
  if (botanicalMaps.has(pine)) return botanicalMaps.get(pine)
  const ready = terrainSource('trees15')
    .then((strip) => {
      if (!strip) return null
      const cuts = pine ? [0, 438, 790] : [790, 1311, 1792]
      const atlas = document.createElement('canvas')
      atlas.width = 1024
      atlas.height = 256
      const g = atlas.getContext('2d')
      // Alternate natural profiles and one narrower mirrored juvenile.
      for (let slot = 0; slot < 3; slot++) {
        const k = slot % 2
        g.save()
        g.translate(128 + slot * 256, 256)
        if (slot === 2) g.scale(-0.86, 0.89)
        const factor = strip.width / 1792
        g.drawImage(
          strip,
          cuts[k] * factor,
          0,
          (cuts[k + 1] - cuts[k]) * factor,
          strip.height,
          -123,
          -253,
          246,
          253,
        )
        g.restore()
      }
      // Preserve fine changes of luminance in new growth. Species and
      // individual tree tint are supplied separately by the instance buffer.
      const pixels = g.getImageData(0, 0, 768, 256)
      const d = pixels.data
      for (let i = 0; i < d.length; i += 4) {
        // Reject the near-transparent chroma fringes before mip filtering.
        if (d[i + 3] < 24 || (d[i + 1] > 223 && d[i + 1] - d[i + 2] > 160)) {
          d[i + 3] = 0
          continue
        }
        const lum = d[i] * 0.28 + d[i + 1] * 0.57 + d[i + 2] * 0.15
        const light = clamp(
          (pine ? 57 : 51) + lum * (pine ? 1.53 : 1.28),
          0,
          254,
        )
        for (let j = 0; j < 3; j++) d[i + j] = light + (d[i + j] - lum) * 0.34
      }
      g.putImageData(pixels, 0, 0)
      g.drawImage(treeMap(pine), 576, 0, 192, 192, 768, 0, 256, 256)
      return atlas
    })
    .catch(() => null)
  botanicalMaps.set(pine, ready)
  ready.then((img) => {
    if (!img && botanicalMaps.get(pine) === ready) botanicalMaps.delete(pine)
  })
  return ready
}

function canopyMesh(c, pine) {
  const map = new T.CanvasTexture(treeMap(pine))
  map.colorSpace = T.SRGBColorSpace
  let live = true
  map.addEventListener('dispose', () => {
    live = false
  })
  botanicalMap(pine).then((image) => {
    if (!live || !image) return
    // Immutable GL storage must be released before changing texture dimensions.
    map.dispose()
    map.image = image
    map.needsUpdate = true
  })
  const g = new T.BufferGeometry()
  const p = [],
    uv = []
  function q(a, b, c, d, l) {
    p.push(...a, ...b, ...c, ...b, ...d, ...c)
    const u = l * 0.25 + 0.002,
      v = u + 0.246
    uv.push(u, 0, v, 0, u, 1, v, 0, v, 1, u, 1)
  }
  q([-0.5, -0.5, 0], [0.5, -0.5, 0], [-0.5, 0.5, 0], [0.5, 0.5, 0], 0)
  q([0, -0.5, -0.5], [0, -0.5, 0.5], [0, 0.5, -0.5], [0, 0.5, 0.5], 1)
  const a = pine ? 0.28 : 0.425,
    h = pine ? -0.21 : 0.088
  // Pitch the overhead view down towards uneven shoulders so that a
  // bank shows the raised crown between the two cutout side profiles.
  const shoulders53=[[-a,h-.025,-a],[a,h,-a],[a,h+.037,a],[-a,h-.01,a]]
  const tips53=[[.752,0],[.998,0],[.998,1],[.752,1]]
  for(let i=0;i<4;i++){
    const k=(i+1)&3
    p.push(...shoulders53[i],...shoulders53[k],.017,pine?.318:.368,-.024)
    uv.push(...tips53[i],...tips53[k],.875,.5)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  // Two-sided cards with baked lighting avoid pitch-dependent black leaves.
  const mat = new T.MeshBasicMaterial({
    map,
    alphaTest: 0.295,
    side: T.DoubleSide,
    color:
      c.time === 'Night'
        ? 0x435469
        : c.time === 'Dusk' || c.time === 'Dawn'
          ? 0xe2c7a4
          : 0xf4f9ff,
  })
  // Use the same sun as the projected crown shadows, also when flying a
  // rotated route. Sample the light gradient at vertices, not per leaf.
  const sun49 = new T.Vector3(...shadowSlopes37(c).direction)
  sun49.multiplyScalar(c.time==='Night'?.18:c.vis==='Clear'?.65:.39)
  mat.onBeforeCompile = (shader) => {
    bind50(shader,c)
    shader.uniforms.sun49 = {value:sun49}
    shader.uniforms.evergreen53={value:Number(pine)}
    shader.vertexShader = 'uniform vec3 sun49; varying float foliage49; varying vec2 shift53;\n'+shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      shift53=vec2(0.);
      #ifdef USE_INSTANCING
      shift53=fract(instanceMatrix[3].xz*vec2(.31417,.19731));
      if (vMapUv.x<.75) {
        float base=floor(vMapUv.x*4.);
        // The second side always gets a different crown, including trees
        // with even IDs. A per-tree shear varies each silhouette in place.
        float species=mod(float(gl_InstanceID%3)+base*(1.+float(gl_InstanceID%2)),3.);
        float coord=fract(vMapUv.x*4.);
        if (mod(float(gl_InstanceID),4.)<2.) coord=1.-coord;
        vMapUv.x=.25*(species+coord);
      }
      #endif`,
    )
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float lean=fract(float(gl_InstanceID)*.6180339);
        float crownHeight=position.y+.5;
        transformed.xz+=vec2(lean-.5,fract(lean*7.73)-.5)*.19*crownHeight;
        transformed.xz*=.88+.12*fract(lean*28.38);
        vec3 toward49=mat3(modelMatrix)*mat3(instanceMatrix)*transformed;
        foliage49=.95+dot(toward49,sun49)/max(.1,length(instanceMatrix[1].xyz));
      #else
        foliage49=1.;
      #endif`
    )
    shader.fragmentShader = 'varying float foliage49; varying vec2 shift53; uniform float evergreen53;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',
      `// Streamed stands use opacity only as an ordered coverage mask.
      // Retain opaque depth and the original alpha-tested leaf silhouette.
      if(opacity<1.){
        float coverage49=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if(coverage49>=opacity)discard;
        diffuseColor.a=1.;
      }
      diffuseColor *= texture2D(map,vMapUv,-.65);
      diffuseColor.rgb *= foliage49*(.71+.48*vMapUv.y)/max(.49,diffuseColor.a);
      vec2 leaves50=vec2(vMapUv.x*4.,vMapUv.y)*1.74;
      float width50=length(fwidth(leaves50));
      if(amount53<1.&&ready50>.5&&width50<.16){
        float tissue50=mineral50(vec2(0.),leaves50,width50,.127);
        diffuseColor.rgb*=1.+.73*tissue50*(1.-smoothstep(.016,.16,width50))*(1.-amount53);
      }
      if(diffuseColor.a>=.295 && width50<.38){
        float leafMass53=vMapUv.x>.75?1.:smoothstep(.13,.42,vMapUv.y);
        diffuseColor.rgb=foliage53(diffuseColor.rgb,leaves50*.5747+shift53,width50*.5747,
                                    evergreen53,leafMass53*.83);
      }
    `,
    )
    finish53(shader,c,true,false)
  }
  return [g, mat]
}
// Plant along mapped woodland edges, sheltered slopes and stream banks.
// Use the same exclusion test as buildings, then reserve each tree before
// choosing the next one. All sites are registered in the obstacle index.
export function plantTrees(c, trees, safe, occupied, parcelAt, mappedFields) {
  const { a, geo } = c
  const alpine = a.type === 'mountains' && a.id !== 'IXL'
  const arid = a.type === 'desert' || a.id === 'IXL'
  const timber = climate(a.id).y - a.elev * 0.3048
  const randomSite = random(a.len * 277 + a.id.charCodeAt(0))
  const density = noiseSource(a.len * 73 + 489)
  const limit = alpine ? 8600 : arid ? 1150 : 4800
  const base = trees.length
  for (const [x, z] of trees) occupied(x, z, 4, 4, 0, true)
  // At an airport on a long route the rendered terrain grid has a
  // 96 m pitch. Interpolate the exact triangle, including its diagonal.
  function root(x, z, h) {
    if (!c.route?.sample || c.route.length <= 41000) return h
    const u = (x + 7680) / 96,
      v = (7680 - z) / 96
    const l = Math.floor(u) * 96 - 7680,
      top = 7680 - Math.floor(v) * 96
    const ax = u % 1,
      az = v % 1
    const e = geo.altitude(l + 96, top),
      f = geo.altitude(l, top - 96)
    return ax + az < 1
      ? geo.altitude(l, top) * (1 - ax - az) + ax * e + az * f
      : geo.altitude(l + 96, top - 96) * (ax + az - 1) +
          e * (1 - az) +
          f * (1 - ax)
  }
  for (const tree of trees) {
    const [x, z] = tree
    if (Math.abs(x) > 375)
      tree[2] += root(x, z, geo.altitude(x, z)) - geo.altitude(x, z)
  }
  for (let i = 0; i < 7600 && trees.length - base < limit; i++) {
    let x = (randomSite() - 0.5) * (i % 4 ? 4300 : 7200)
    let z = randomSite() * 7300 - 5570
    const kind=mappedFields?.kind(x,z)
    if(kind==='water'||kind==='soil'||kind==='sand'||kind==='wetland')continue
    const ground = geo.ground(x, z)
    if(ground===7)continue
    const wood = kind ? kind==='wood'||kind==='park' : ground===0||ground===9
    const garden = !kind && ground === 4
    const scrub=kind==='scrub'
    if (!wood && !garden && !scrub && (arid || (ground !== 2 && ground !== 3))) continue
    if (!safe(x, z, 245)) continue
    let count = 1,
      radius = 12,
      heading = randomSite() * Math.PI,
      bank = false
    if (garden) {
      if (Math.abs(x) > 1700 || z > 480 || randomSite() < 0.14) continue
      count = 5
      radius = 54
    } else if (scrub) {
      count=2+Math.floor(4*randomSite())
      radius=42
    } else if (wood) {
      const patch = density(x * 0.0032, z * 0.0032)
      if (patch < 0.36) continue
      count = Math.ceil(3 + Math.pow(clamp((patch - 0.34) * 3), 2) * 24)
      radius = 42 + randomSite() * 148
    } else {
      // Use the local shoreline direction or the field boundary to lay
      // out windbreaks. Leave most of the cultivated surface open.
      const dx =
        Number(geo.ground(x + 54, z) !== ground) -
        Number(geo.ground(x - 54, z) !== ground)
      const dz =
        Number(geo.ground(x, z + 54) !== ground) -
        Number(geo.ground(x, z - 54) !== ground)
      if (!dx && !dz) continue
      bank = geo.ground(x + dx * 54, z + dz * 54) === 7
      if (!bank && randomSite() < 0.64) continue
      heading = Math.atan2(dx, -dz) + (randomSite() - 0.5) * 0.54
      radius = 42 + randomSite() * 140
      count = bank ? 21 : 8
    }
    const ca = Math.cos(heading),
      sa = Math.sin(heading)
    const vigour = 0.64 + randomSite() * 0.44
    for (let tree = 0; tree < count && trees.length - base < limit; tree++) {
      const along = (randomSite() - 0.5) * radius * 1.8
      const across =
        (randomSite() + randomSite() - 1) *
        (wood ? radius * 0.68 : garden ? 36 : 16)
      let px = x + along * ca - across * sa,
        pz = z + along * sa + across * ca
      if (garden) {
        const lot = parcelAt(px, pz, 6, 6)
        if (!lot) continue
        px = lot[0]
        pz = lot[1]
      }
      if (
        Math.abs(px) < 118 ||
        !safe(px, pz, 210) ||
        geo.ground(px, pz) !== ground
      )
        continue
      if(mappedFields?.kind(px,pz)!==kind)continue
      if(!wood&&geo.survey44?.inScope(px,pz)&&geo.survey44.inAirport(px,pz))continue
      const y = geo.altitude(px, pz)
      const slope =
        Math.abs(geo.altitude(px + 10, pz) - y) +
        Math.abs(geo.altitude(px, pz + 10) - y)
      if (slope > 8.5 || y > timber - 45 - randomSite() * 116) continue
      const height =
        vigour *
        (wood
          ? 9 + randomSite() * 15
          : scrub ? 3 + randomSite()*5 : garden
            ? 6 + randomSite() * 8
            : 5 + randomSite() * 11)
      const width =
        height *
        (wood && alpine
          ? 0.49 + randomSite() * 0.22
          : 0.65 + randomSite() * 0.36)
      const space = clamp(width * 0.59, 3.8, 10)
      if (occupied(px, pz, space, space, 0, false, true)) continue
      const floor = root(px, pz, y)
      if (Math.abs(px) < 365 && Math.max(y, floor) + height > -pz * 0.034 - 8)
        continue
      const planted = [
        px,
        pz,
        floor - Math.min(2.2, height * 0.12),
        width,
        height,
        width,
      ]
      planted.broadleaf = bank || garden || !wood
      trees.push(planted)
      occupied(px, pz, space, space, 0, true)
    }
  }
}

// Bake dappled crown shadows into the green contact channel. One cached
// stamp replaces thousands of uniform ellipses without another draw pass.
let shadowStamp
export function treeShadows(g, trees, east, forward, clear) {
  if (!shadowStamp) {
    shadowStamp = document.createElement('canvas')
    shadowStamp.width = 112
    shadowStamp.height = 64
    const b = shadowStamp.getContext('2d'),
      r = random(998)
    b.fillStyle = '#005600'
    b.fillRect(7, 31, 63, 2)
    for (let j = 0; j < 86; j++) {
      const angle = 2 * Math.PI * r(),
        d = Math.sqrt(r())
      const x = 68 + 34 * d * Math.cos(angle),
        y = 32 + 23 * d * Math.sin(angle)
      b.fillStyle = j % 3 ? '#0083007c' : '#00590082'
      b.beginPath()
      b.ellipse(x, y, 4 + 6 * r(), 3 + 4 * r(), angle, 0, Math.PI * 2)
      b.fill()
    }
    const contact = b.createRadialGradient(11, 32, 1, 11, 32, 12)
    contact.addColorStop(0, '#00c400')
    contact.addColorStop(1, '#00830000')
    b.fillStyle = contact
    b.fillRect(0, 20, 26, 24)
  }
  const angle = Math.atan2(forward, east),
    ca = Math.cos(angle),
    sa = Math.sin(angle)
  const length = Math.hypot(east, forward)
  g.save()
  g.rotate(angle)
  g.globalAlpha = clear ? 0.93 : 0.47
  for (const [x, z, y, w, h] of trees) {
    if (Math.abs(x) > 2570 || z < -5160 || z > 3120) continue
    const u = x * ca + z * sa,
      v = z * ca - x * sa
    const span = h * length * 1.02,
      breadth = Math.min(h, w) * 1.09
    g.drawImage(shadowStamp, u - 0.1 * span, v - 0.5 * breadth, span, breadth)
  }
  g.restore()
}

export function woodland(c, trees, batch) {
  const alpine = ['INN', 'ZRH', 'SEA', 'KTM', 'PBH'].includes(c.a.id)
  const leaf = [0x647743, 0x567449, 0x728553, 0x486549, 0x80894d, 0x68774a]
  const pine = [0x426453, 0x60825b, 0x3a583d, 0x607848, 0x4a6754]
  const groups = [[], []],
    r = random(c.a.len + 477)
  for (const site of trees) {
    const [x, z, y, w, h] = site
    const evergreen =
      alpine && r() < (site.broadleaf ? 0.13 : 0.55 + 0.39 * clamp(y / 420))
    const i = Number(evergreen),
      colors = evergreen ? pine : leaf
    const width = Math.min(
      w,
      h * (evergreen ? 0.43 + 0.27 * r() : 0.66 + 0.36 * r()),
    )
    groups[i].push([
      x,
      z,
      y,
      width,
      h,
      width * (0.83 + r() * 0.28),
      colors[Math.floor(r() * colors.length)],
      r() * Math.PI,
    ])
  }
  for (const [i, list] of groups.entries())
    if (list.length) batch(list, ...canopyMesh(c, !!i))
}

// Reuse a scratch buffer for the 128 clusters of up to eight trees. The
// transform pass uses the same random sequence as the original grove and
// writes its final matrices directly into the instanced GPU buffer.
const groveData = new Float64Array(128 * 8 * 4)
const groveColors = [0x314a3c, 0x405831, 0x2c5034, 0x576d40, 0x375d48]
  .map((color) => new T.Color(color))

export function grove(tile, geo, crown, pine, mappedFields) {
  const rnd = random(1777 + tile.x * 2723 + tile.z)
  const rows = groveData
  let n = 0, min = Infinity, max = -Infinity
  for (let j = 0; j < 128; j++) {
    const centerX = tile.x + (rnd() - 0.5) * 1790
    const centerZ = tile.z + (rnd() - 0.5) * 1790
    if (Math.abs(centerX) < 415 || geo.ground(centerX, -centerZ) !== 0) continue
    for (let k = 0; k < 8; k++) {
      const x = centerX + (rnd() - 0.5) * 130,
        z = centerZ + (rnd() - 0.5) * 130,
        y = geo.altitude(x, -z)
      const kind=mappedFields?.kind(x,-z)
      if(kind&&kind!=='wood')continue
      if (geo.ground(x, -z) !== 0 || geo.roof?.(x, -z) > y + 1) continue
      const h = 9 + rnd() * 15
      rows[n++] = x
      rows[n++] = y + h * 0.34
      rows[n++] = z
      rows[n++] = h
      min = Math.min(min, y)
      max = Math.max(max, y + h)
    }
  }
  if (!n) return
  const tree = new T.InstancedMesh(...crown, n / 4)
  const matrix = tree.instanceMatrix.array
  for (let i = 0; i < n; i += 4) {
    const index = 4 * i
    const h = rows[i + 3], w = h * (pine ? 0.69 : 0.93)
    const a = rnd() * Math.PI
    matrix[index] = matrix[index + 10] = Math.cos(a) * w
    matrix[index + 2] = -(matrix[index + 8] = Math.sin(a) * w)
    matrix[index + 5] = h
    matrix[index + 12] = rows[i]
    matrix[index + 13] = rows[i + 1]
    matrix[index + 14] = rows[i + 2]
    tree.setColorAt(i / 4, groveColors[Math.floor(rnd() * groveColors.length)])
  }
  // Avoid Three scanning the thousand tree transforms on first visibility.
  // A 960 m half-cell plus 32 m of crown clearance conservatively encloses it.
  if (!tree.geometry.boundingSphere) tree.geometry.computeBoundingSphere()
  tree.boundingSphere = tree.geometry.boundingSphere.clone().set(
    new T.Vector3(tile.x, (min + max) / 2, tile.z),
    Math.hypot(992, 992, (max - min) / 2 + 32),
  )
  return tree
}

// Streaming a 1.92 km patch used to replace up to 1024 trees at once.
// Share geometry, textures and shader programs. A small per-stand material
// clone carries only the opacity uniform. A quick turn reverses a dissolve
// in place, and accelerated travel cannot leave unbounded detached buffers.
export function standFades49(maxLeaving,now=performance.now()){
  const stands=new Map(),leaving=new Set()
  function remove(key){
    const {tree,shadow}=stands.get(key)
    tree.removeFromParent()
    for(const obj of [tree,shadow])if(obj){
      obj.material.dispose()
      obj.dispose()
    }
    stands.delete(key)
    leaving.delete(key)
  }
  function attach(key,tree){
    const shadow=tree.children[0],opacity=shadow?.material.opacity
    for(const obj of [tree,shadow])if(obj){
      const original=obj.material
      obj.material=original.clone()
      obj.material.onBeforeCompile=original.onBeforeCompile
      obj.material.opacity=0
    }
    stands.set(key,{tree,shadow,opacity,phase:0})
  }
  function tick(time=performance.now()){
    const step=Math.max(0,Math.min(64,time-now))/750
    now=time
    for(const [key,item] of stands){
      if(leaving.has(key)){
        item.phase-=step
        if(item.phase<=0){remove(key);continue}
      }else if(item.phase>=1)continue
      else item.phase=Math.min(1,item.phase+step)
      const u=item.phase
      item.tree.material.opacity=u*u*(3-2*u)
      if(item.shadow)item.shadow.material.opacity=item.opacity*item.tree.material.opacity
    }
  }
  function retire(key){
    if(!stands.has(key))return
    leaving.add(key)
    if(leaving.size>maxLeaving)remove(leaving.values().next().value)
  }
  function recall(key){
    if(leaving.delete(key))return stands.get(key).tree
  }
  return {attach,tick,retire,recall}
}

// Skip empty offshore cells before they enter the geometry queue. The
// synthetic ocean is independent of this alpha-tested land layer. Include
// a 120 m halo around land for the smoothing kernel and preserve any cell
// intersecting a mapped causeway, taxiway, apron or runway extension.
export function localLandCells(c) {
  const keep = new Uint8Array(64)
  if (
    !['island', 'coast'].includes(c.a.type) ||
    c.geo?.cover?.length !== 384 * 384
  )
    return keep.fill(1)
  const cover = c.geo.cover
  for (let ix = 0; ix < 8; ix++) {
    for (let iz = 0; iz < 8; iz++) {
      const first = Math.max(0, ix * 48 - 3),
        end = Math.min(384, (ix + 1) * 48 + 3)
      const lastRow = Math.min(384, (8 - iz) * 48 + 3)
      scan: for (
        let row = Math.max(0, (7 - iz) * 48 - 3);
        row < lastRow;
        row++
      ) {
        for (let x = first; x < end; x++) {
          if (cover[row * 384 + x] !== 7) {
            keep[ix * 8 + iz] = 1
            break scan
          }
        }
      }
    }
  }
  const tile = (n) => clamp(Math.floor(n / 1920 + 4), 0, 7)
  function protect(points, pad) {
    let west = Infinity,
      east = -Infinity,
      north = Infinity,
      south = -Infinity
    for (let i = 0; i + 1 < points.length; i += 2) {
      west = Math.min(west, points[i])
      east = Math.max(east, points[i])
      north = Math.min(north, -points[i + 1])
      south = Math.max(south, -points[i + 1])
    }
    if (east < west) return
    for (let i = tile(west - pad); i <= tile(east + pad); i++)
      for (let j = tile(north - pad); j <= tile(south + pad); j++)
        keep[i * 8 + j] = 1
  }
  protect([0, 0, 0, c.a.len], 130)
  for (const line of c.geo.others || []) protect(line.slice(1, 5), 130)
  for (const [w, p] of c.geo.osm?.roads || []) protect(p, w + 20)
  for (const p of c.geo.osm?.taxi || []) protect(p, 68)
  for (const p of c.geo.osm?.apron || []) protect(p, 35)
  for (const [, , p] of c.geo.osm?.buildings || []) protect(p, 35)
  return keep
}

export function localDetail(c, scene, material, texture, mappedFields) {
  const geo = c.geo,
    span = 1920
  const mountain = c.a.type === 'mountains'
  // In the Leh valley a high dry air mass still shows the ridge behind
  // the bend. Preserve distance haze and all limited-visibility settings.
  if (mountain && c.vis === 'Clear')
    scene.fog.density = c.geo?.range50 ? (c.geo.relief54 ? .000045 : .000067) : .000095
  if (mountain && !geo.extended34) peaks(c, scene, texture)
  geology(c, material, texture)
  const cells = []
  const sample = (x, z) => geo.altitude(x, -z)
  sample.shade49=horizon49(c)
  const land = localLandCells(c)
  for (let ix = 0; ix < 8; ix++)
    for (let iz = 0; iz < 8; iz++) {
      if (!land[ix * 8 + iz]) continue
      const x = (ix - 3.5) * span,
        z = (iz - 3.5) * span
      const base = patchGrid(x, z, span, 20, false, sample, true)
      const tile = new T.Mesh(base, material)
      // Opaque roofs, runway strips, the aircraft and treetops can reject
      // hidden fragments before the comparatively heavy earth shader runs.
      tile.renderOrder = 8
      scene.add(tile)
      cells.push({ x, z, base, tile, radius: 1360 })
    }
  // All stands share one geometry and atlas for the life of the airport.
  const crown = canopyMesh(c, mountain)
  const foliage49=standFades49(3)
  const resources = new T.Mesh(...crown)
  resources.visible = false
  scene.add(resources)
  const active = new Set()
  // Schedule height refinement and stand construction in separate frames.
  // A fast pan may drop a stand before it is requested again.
  let pending = null
  let lastX = Infinity,
    lastZ = Infinity,
    lastAngle = Infinity,
    lastAspect = 0
  scene.userData.refine = (f, camera) => {
    foliage49.tick()
    for (const cell of active) if (cell.blend?.()) cell.blend = null
    if (pending) {
      const cell = pending
      pending = null
      if(foliage49.recall(cell))return
      const trees = grove(cell, geo, crown, mountain, mappedFields)
      if (trees) {
        foliage49.attach(cell,trees)
        cell.tile.add(trees)
      }
      return
    }
    const view = camera.rotation.y
    if (
      Math.hypot(lastX - camera.position.x, lastZ - camera.position.z) < 75 &&
      Math.abs(view - lastAngle) < 0.08 &&
      camera.aspect === lastAspect
    )
      return
    const nearest = prioritize(cells, camera, 0, 5900).slice(0, 9)
    let built = 0
    for (const cell of nearest) {
      if (active.has(cell)) continue
      if (built++ >= 1) break
      cell.base.dispose()
      cell.tile.geometry = patchGrid(
        cell.x,
        cell.z,
        span,
        20,
        true,
        sample,
        true,
      )
      if (mountain) cell.blend = refinePatch(cell.tile.geometry, cell.base)
      pending = cell
      active.add(cell)
    }
    for (const cell of active)
      if (!cell.keep || (!nearest.includes(cell) && active.size > 11)) {
        cell.tile.geometry.dispose()
        cell.tile.geometry = cell.base
        foliage49.retire(cell)
        cell.blend = null
        active.delete(cell)
      }
    if (built <= 1) {
      lastX = camera.position.x
      lastZ = camera.position.z
      lastAngle = view
      lastAspect = camera.aspect
    }
  }
}
// Extend the mapped 15.36 km airfield square into the horizon. Silhouettes beyond
// the elevation grid are illustrative and never participate in collision tests.
function peaks(c, scene, texture) {
  const elevation = { INN: 2060, PBH: 2520, KTM: 2070, IXL: 2180, ZRH: 1380 }[
    c.a.id
  ]
  if (!elevation) return
  const noise = noiseSource(73 + c.a.len)
  const real = c.geo.altitude
  const positions = [],
    uv = [],
    faces = []
  const segments = 140,
    rows = 20,
    half = 7680
  const material = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    color: c.a.id === 'IXL' ? 0x8d8066 : 0x3d5446,
  })
  geology(c, material, texture)
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= segments * 4; i++) {
      const angle = (i * Math.PI) / (2 * segments)
      const X = Math.cos(angle),
        Z = Math.sin(angle)
      const edge = half / Math.max(Math.abs(X), Math.abs(Z))
      const u = j / rows,
        r = edge + 4300 * u
      const x = X * r,
        z = Z * r
      const cliff = noise(x * 0.00039, z * 0.00039)
      const strata = 1 - Math.abs(noise(x * 0.0013, z * 0.0013) - 0.5) * 3.2
      const base = real(x, -z)
      const boost = clamp((u - 0.03) * 1.86)
      const y =
        Math.max(-140, base - 130) * (1 - boost) +
        boost * (elevation * (0.04 + 1.19 * cliff + 0.21 * strata))
      positions.push(x, y, z)
      uv.push(i / segments, j / rows)
      if (i && j) {
        const k = i + j * (segments * 4 + 1),
          n = k - segments * 4 - 1
        faces.push(n - 1, k, k - 1, n - 1, n, k)
      }
    }
  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  mesh.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  mesh.setIndex(faces)
  mesh.computeVertexNormals()
  scene.add(new T.Mesh(mesh, material))
}

// The mapped approach owns its animated texture. Cruise survey meshes use
// small flat colour maps, so share a single wave field until their sky goes.
const wavesBySky = new WeakMap()
let swellSource
export function oceanMap(sky, survey = false) {
  const existing = wavesBySky.get(sky)
  if (existing) return existing.map
  const map = new T.CanvasTexture(reliefData())
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.flipY = false
  map.anisotropy = 2
  const ready = { value: 0 }
  wavesBySky.set(sky, { map, ready, survey })
  if (survey) sky.addEventListener('dispose', () => map.dispose())
  const release = () => wavesBySky.delete(sky)
  map.addEventListener('dispose', release)
  if (!swellSource) {
    const source = new Image()
    source.decoding = 'async'
    source.src = '/swell17.webp'
    swellSource = source
      .decode()
      .then(() => source)
      .catch(() => {
        swellSource = null
        return null
      })
  }
  swellSource.then((source) => {
    if (!source || wavesBySky.get(sky)?.map !== map) return
    // Drop immutable GL storage before replacing the smaller fallback.
    map.removeEventListener('dispose', release)
    map.dispose()
    map.addEventListener('dispose', release)
    map.image = source
    map.needsUpdate = true
    ready.value = 1
  })
  return map
}

// The same reflected dome shades the airport water, border strips and
// cruise sea. All three use route-relative coordinates to keep ripples
// stationary at the edge of the local chart as a flight changes sectors.
export function seaReflection(
  shader,
  sky,
  local,
  night,
  origin = 0,
  shore = null,
  lagoon = false,
) {
  if (local) oceanMap(sky, true)
  Object.assign(shader.uniforms, tide49(sky))
  const waves = local && wavesBySky.get(sky)
  // The distant route already has a seamless gradient atlas. Reuse it
  // instead of adding a sampler or requesting ocean data for inland routes.
  const atlas = !local ? 'arcRelief' : waves.survey ? 'arcSwell' : 'map'
  if (waves?.survey) shader.uniforms.arcSwell = { value: waves.map }
  if (local) {
    shader.uniforms.seaReady = waves.ready
  }
  if (shore) {
    shader.uniforms.arcShallows = { value: shore }
    shader.uniforms.seaLagoon = { value: lagoon ? 1 : 0 }
  }
  shader.uniforms.arcSky = { value: sky }
  shader.uniforms.seaOrigin = { value: origin }
  shader.uniforms.seaLight = { value: night ? 0.09 : 1 }
  shader.vertexShader =
    'varying vec3 toWave; varying vec2 waveSpace; uniform float seaOrigin;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      toWave=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
      waveSpace=vec2(position.x,-position.y-seaOrigin);`,
    )
  shader.fragmentShader =
    flow49 + glint49 + 'uniform vec4 light49; uniform sampler2D arcShallows, arcSky, arcSwell; uniform float seaLight, seaOrigin, seaReady, seaLagoon; varying vec3 toWave; varying vec2 waveSpace;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      // Take the derivatives outside the route's land / water branch. The
      // footprints are strongly elongated near the horizon and during rolls.
      vec2 swell=${local ? 'waveSpace' : 'arcSurface.xz'};
      vec2 waterDx=dFdx(swell), waterDy=dFdy(swell);
      if(${local ? 'true' : 'ocean > .001'}) {
        vec3 ray=normalize(toWave);
        float footprint=max(length(waterDx),length(waterDy));
        float resolved=1.-smoothstep(8.,68.,footprint);
        float detail=1.-smoothstep(1.4,14.,footprint);
        // Once the short ripples have faded, reuse their texture lookup
        // for a faint long swell. Both weights are zero at the crossover.
        float distant=smoothstep(14.,72.,footprint)*(1.-smoothstep(128.,352.,footprint));
        float phase=tide49.z*.002;
        vec2 waterPoint49=current49(swell);
        float packedSea=${local ? 'seaReady' : '0.'};
        mat2 wind=mat2(.84,.5426,-.5426,.84);
        mat2 crosswind=mat2(.956,-.2934,.2934,.956);
        mat2 primary=wind*(1./1420.);
        bool offshore=footprint>14.;
        mat2 secondary=crosswind*(offshore ? 1./5430. : 1./342.);
        vec2 drift=offshore ? vec2(-.32,-.16) : vec2(-1.52,-.78);
        vec3 longSea=textureGrad(${atlas},primary*waterPoint49+phase*vec2(-.74,.19),
          primary*waterDx,primary*waterDy).rgb;
        vec3 crossSea=textureGrad(${atlas},secondary*waterPoint49+phase*drift+.43,
          secondary*waterDx,secondary*waterDy).rgb;
        // The offline atlas stores slopes in GB, the sea atlas in RG. Rotate
        // the two slope vectors back into the same frame before adding them.
        vec2 wide=mix(longSea.gb,longSea.rg,packedSea)-.5;
        vec2 crossSlope=mix(crossSea.gb,crossSea.rg,packedSea)-.5;
        vec2 tilt=((wide*wind)*.184*resolved+(crossSlope*crosswind)*(.125*detail+.108*distant))
          *mix(.65,1.,packedSea);
        float rough49=clamp(.32*tide49.w+.67*crossSlope.x+.61*wide.y,.081,.91);
        tilt*=.65+.44*tide49.w+.37*(rough49-.33);
        vec3 N=normalize(vec3(tilt.x,1.,tilt.y));
        vec3 mirrored=reflect(ray,N);
        float lift=clamp(abs(mirrored.y),.047,.99);
        vec2 domeUV=vec2(fract(atan(mirrored.z,-mirrored.x)*.159155),.5+.31831*asin(lift));
        vec3 reflectedSky=textureLod(arcSky,domeUV,3.52-1.65*detail+1.56*rough49).rgb;
        float incidence=mix(abs(ray.y),abs(dot(N,ray)),.78);
        float fresnel=.029+.495*pow(1.-clamp(incidence,0.,1.),4.45);
        float cap=packedSea*(.65*longSea.b*resolved+.35*crossSea.b*detail);
        vec3 deep=vec3(.008,.083,.147);
        ${
          shore
            ? `vec2 coastUV=vec2(.5+waveSpace.x/15360.,.5-(waveSpace.y+seaOrigin)/15360.);
        // Read the same spectrum at seabed scale without wind translation.
        // Sandbanks stay anchored while the surface passes across them.
        vec3 bedNoise=textureLod(${atlas},wind*waveSpace/11600.+.32,2.45).rgb;
        vec2 bed=mix(bedNoise.gb,bedNoise.rg,packedSea)-.5;
        // The cruise survey uses a half-size coast map. Keep shelf width
        // in metres as the route switches between it and the local chart.
        float coastBias=log2(float(textureSize(arcShallows,0).x)/2048.);
        float shoal=textureLod(arcShallows,coastUV+bed*.012,4.3+seaLagoon*1.4+coastBias).a;
        float edge=textureLod(arcShallows,coastUV+bed*.0015+tilt*.003,2.25+coastBias).a;
        float shelf=smoothstep(.008,.395,shoal*clamp(1.+1.9*bed.y,.5,1.6)+.68*edge);
        float sand=smoothstep(-.22,.26,bed.x-.57*bed.y);
        vec3 shallows=mix(mix(vec3(.019,.149,.193),vec3(.052,.244,.232),sand),
          mix(vec3(.006,.225,.273),vec3(.026,.485,.401),sand),seaLagoon);
        deep=mix(deep,shallows,shelf);
        float reef=smoothstep(.038,.32,edge);
        deep=mix(deep,vec3(.265,.531,.396),reef*(.27+.35*sand));
        float surf=smoothstep(.245,.435,edge+.28*tilt.y+.054*bed.x);
        cap+=surf*(.26+.58*cap);
        `
            : ''
        }
        deep*=seaLight*max(.19,1.+dot(tilt,vec2(.64,1.05)));
        // Keep unresolved route water moving through the same sea state.
        ${local ? '' : 'reflectedSky+=vec3(1.,.92,.79)*light49.w*glint49(mirrored,light49.xyz,rough49,detail);'}
        vec3 waterColor=mix(deep,reflectedSky,fresnel);
        waterColor=mix(waterColor,vec3(.72,.86,.88)*seaLight,min(.46,.39*cap));
        ${local ? 'outgoingLight=waterColor;' : 'outgoingLight=mix(outgoingLight,waterColor,ocean);'}
      }
      #include <opaque_fragment>`,
    )
}

// Stream a narrow belt of instanced trees on lower mountain slopes. The
// root height uses the same triangles as the refinable DEM mesh. This
// avoids floating crowns when the underlying samples are hundreds of
// metres apart. These distant stands never enter the airport obstacle map.
export function routeWoodland(c, group, atCell, size) {
  const endpoints = [c.route.from, c.route.to]
  if (!endpoints.some((a) => a.type === 'mountains' && a.id !== 'IXL')) return
  const crown = canopyMesh(c, true)
  // Darken the lowest branches in the shadow of the canopy.
  const foliage = crown[1].onBeforeCompile
  crown[1].onBeforeCompile = (shader) => {
    foliage(shader)
    shader.vertexShader =
      'varying float arcTreeShade;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    arcTreeShade=.72+.54*position.y;`,
      )
    shader.fragmentShader =
      'varying float arcTreeShade;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `outgoingLight*=arcTreeShade;
    #include <opaque_fragment>`,
      )
  }
  const resources = new T.Mesh(...crown)
  resources.visible = false
  group.add(resources)
  const active = new Map(),
    obj = new T.Object3D(),
    tone = new T.Color()
  const span = 1200
  const foliage49=standFades49(5)
  const shelter = noiseSource(34493)
  const mobile = matchMedia('(pointer:coarse)').matches
  const samples = mobile ? 49 : 67
  const {east:sunX,forward}=shadowSlopes37(c)
  const sunZ=-forward
  const distance = Math.hypot(sunX, sunZ)
  // Render one instanced set of soft canopy shadows per visible belt,
  // tilted to the exact local triangle. Mesh and material are shared.
  const shadowImage = document.createElement('canvas')
  shadowImage.width = shadowImage.height = 64
  const pen = shadowImage.getContext('2d')
  const shade = pen.createRadialGradient(32, 32, 4, 32, 32, 31)
  shade.addColorStop(0, '#ffffff')
  shade.addColorStop(0.63, '#ffffffc1')
  shade.addColorStop(1, '#ffffff00')
  pen.fillStyle = shade
  pen.fillRect(0, 0, 64, 64)
  const projected = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(shadowImage),
      color: 0x071814,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      opacity: c.vis === 'Clear' ? 0.49 : 0.25,
    }),
  )
  projected.visible = false
  group.add(projected)
  function stand(i, j, limit) {
    const rnd = random(16788 + Math.imul(i, 12347) + Math.imul(j, 7867))
    const rows = []
    // A continuous, warped noise field crosses tile seams. Stratified
    // candidates form winding belts with mixed age and open clearings.
    for (let k = 0; k < samples * samples; k++) {
      const cx = (i + ((k % samples) + rnd()) / samples - 0.5) * span,
        s = (j + (Math.floor(k / samples) + rnd()) / samples - 0.5) * span
      if (Math.min(Math.abs(s), Math.abs(c.route.length - s)) < 10300) continue
      const habitat = shelter(
        cx * 0.0021 + s * 0.00081,
        s * 0.00264 - cx * 0.00134,
      )
      if (habitat < 0.504 + 0.153 * rnd()) continue
      const cell = atCell(cx, s)
      if (!cell?.fine || cell.blend) return
      const { position: p, normal: n } = cell.ground.geometry.attributes
      const pitch = Math.round(Math.sqrt(p.count)),
        scale = (pitch - 1) / size
      const u = (cx - cell.x + size / 2) * scale,
        v = (-s - cell.z + size / 2) * scale
      const anchor = Math.round(u) + pitch * Math.round(v)
      const h = p.getY(anchor)
      if (h < 500 || h > limit - 40 - rnd() * 140 || n.getY(anchor) < 0.865)
        continue
      const a = u,
        b = v
      if (a < 0 || b < 0 || a >= pitch - 1 || b >= pitch - 1) continue
      const l = Math.floor(a) + pitch * Math.floor(b)
      const ax = a % 1,
        bz = b % 1
      const y =
        ax + bz <= 1
          ? p.getY(l) * (1 - ax - bz) +
            p.getY(l + 1) * ax +
            p.getY(l + pitch) * bz
          : p.getY(l + pitch + 1) * (ax + bz - 1) +
            p.getY(l + 1) * (1 - bz) +
            p.getY(l + pitch) * (1 - ax)
      if (y > limit - 46) continue
      const ht = 7 + rnd() * 12 + clamp((habitat - 0.51) * 3) * 9
      const left = l + (ax + bz > 1 ? pitch : 0)
      const back = l + (ax + bz > 1 ? 1 : 0)
      rows.push([
        cx,
        y + ht * 0.39,
        -s,
        ht,
        (p.getY(left + 1) - p.getY(left)) * scale,
        (p.getY(back + pitch) - p.getY(back)) * scale,
      ])
    }
    if (!rows.length) return null
    const forest = new T.InstancedMesh(...crown, rows.length)
    const shadows =
      c.time === 'Night'
        ? null
        : new T.InstancedMesh(
            projected.geometry,
            projected.material,
            rows.length,
          )
    for (let m = 0; m < rows.length; m++) {
      const [x, y, z, h] = rows[m]
      obj.position.set(x, y, z)
      obj.scale.set(h * 0.67, h, h * 0.67)
      obj.rotation.y = rnd() * Math.PI
      obj.updateMatrix()
      forest.setMatrixAt(m, obj.matrix)
      tone
        .setHex(rnd() > 0.54 ? 0x36593d : 0x506947)
        .multiplyScalar(0.64 + rnd() * 0.54)
      forest.setColorAt(m, tone)
      if (shadows) {
        const sx = rows[m][4],
          sz = rows[m][5]
        const wx = (h * 0.84 * sunZ) / distance,
          wz = (-h * 0.84 * sunX) / distance
        const lx = h * sunX,
          lz = h * sunZ
        const rise = lx * sx + lz * sz
        obj.matrix.set(
          wx,
          lx,
          0,
          x + lx * 0.48,
          wx * sx + wz * sz,
          rise,
          1,
          y - h * 0.39 + 0.52 + rise * 0.48,
          wz,
          lz,
          0,
          z + lz * 0.48,
          0,
          0,
          0,
          1,
        )
        shadows.setMatrixAt(m, obj.matrix)
      }
    }
    if (shadows) forest.add(shadows)
    group.add(forest)
    return forest
  }
  return (f) => {
    foliage49.tick()
    const dest = f.s > f.d
    const airport = endpoints[dest ? 1 : 0]
    const timber = climate(airport.id).y
    const visible =
      airport.type === 'mountains' &&
      airport.id !== 'IXL' &&
      f.h < timber + 1150 &&
      Math.min(f.s, f.d) > 6500
    const i = Math.round(f.x / span),
      j = Math.round(f.s / span)
    for (const [key, item] of active) {
      if (
        visible &&
        Math.abs(item.i - i) <= 2 &&
        item.j >= j - 1 &&
        item.j <= j + 4
      )
        continue
      if (item.forest) foliage49.retire(key)
      active.delete(key)
    }
    if (!visible) return
    for (const offset of [1, 2, 0, 3, 4, -1])
      for (const lateral of [0, -1, 1, -2, 2]) {
        const x = i + lateral,
          z = j + offset,
          key = x + ':' + z
        if (active.has(key)) continue
        const retained=foliage49.recall(key)
        const forest=retained||stand(x, z, timber)
        if (forest === undefined) continue
        if(forest&&!retained)foliage49.attach(key,forest)
        active.set(key, { i: x, j: z, forest })
        if (forest) return
      }
  }
}
