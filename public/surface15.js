import * as T from './three.js'

// A decoded source can survive a retry, but each world owns its GPU textures.
// Keep the procedural materials alive until the entire replacement is decoded.
function load(name, version = '15') {
  if (typeof Image !== 'function') return Promise.resolve(null)
  try {
    const img = new Image()
    img.decoding = 'async'
    const src = '/' + name + version + '.webp'
    if (typeof img.decode === 'function') {
      img.src = src
      return Promise.resolve(img.decode())
        .then(() => img)
        .catch(() => null)
    }
    return new Promise((ok, error) => {
      img.onload = () => ok(img)
      img.onerror = error
      img.src = src
    }).catch(() => null)
  } catch {
    return Promise.resolve(null)
  }
}
// Build the small working set before the camera moves. Resampling a 4 MP
// surface by drawing into a canvas on the first frame was a source of hitches.
// ImageBitmap ignores WebGL's UNPACK_FLIP_Y, so bake the flip in on that path.
export async function forGPU(image) {
  if (
    !image ||
    image.width <= 1024 ||
    !globalThis.matchMedia?.('(pointer: coarse)')?.matches
  )
    return image
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(image, {
        imageOrientation: 'flipY',
        resizeWidth: 1024,
        resizeHeight: 1024,
        resizeQuality: 'medium',
        colorSpaceConversion: 'none',
      })
    } catch {
      /* WebViews without bitmap scaling use the canvas below. */
    }
  }
  if (typeof document === 'undefined') return image
  const cn = document.createElement('canvas')
  cn.width = cn.height = 1024
  const ctx = cn.getContext('2d')
  if (!ctx) return image
  ctx.drawImage(image, 0, 0, 1024, 1024)
  return cn
}

let rockDetail
export function moraine19() {
  if (!rockDetail) {
    rockDetail = load('moraine', '19')
      .then(forGPU)
      .catch(() => null)
      .then((image) => {
        if (!image) rockDetail = undefined
        return image
      })
  }
  return rockDetail
}
// The same decoded pixels serve every material and retry in this tab.
// Material disposal only frees the per-scene GPU resources. Loading before
// the first WebGL draw keeps decoding and resizing away from the controls.
const wallSources = ['flats14', 'tower14', 'masonry15', 'fronts18', 'woodland20']
const sourceCache = new Map()
export function terrainSource(name) {
  const cached = sourceCache.get(name)
  if (cached) return cached
  const ready = load(name, '')
    .then((img) => {
      if (!img || !['walls26','walls26-1','ground26','ground26-1','fronts18','woodland20','rooftops20','terraces25','terraces25-1','cityday21','citynight21','cityday24','citynight24','cityday24-1','citynight24-1','airfields22','meadow22','airfields22-1','meadow22-1'].includes(name)) return img
      if (img.naturalWidth !== img.naturalHeight || img.naturalWidth < 512)
        return null
      return forGPU(img)
    })
    .catch(() => null)
  sourceCache.set(name, ready)
  ready.then((img) => {
    if (!img && sourceCache.get(name) === ready) sourceCache.delete(name)
  })
  return ready
}
// Two maps generated with the private V22 notebook. Decoded images are
// shared across restarts. GPU resources belong to the scene using them.
function airfieldMap(name) {
  if (!globalThis.matchMedia?.('(pointer: coarse)')?.matches) return terrainSource(name)
  // Request just the first mip on touch hardware. A cached full resolution
  // set still works after switching devices or losing network mid-load.
  return terrainSource(name + '-1').then(image => image || terrainSource(name))
}
// A single condition-specific facade map per flight. A previous generation
// remains available on devices with a partial or disconnected asset cache.
export function terraces25() {
  return airfieldMap('terraces25').then(image=>image||terrainSource('rooftops20'))
}
export function cityPlates24(night) {
  const name=night?'citynight':'cityday'
  const previous=()=>airfieldMap(name+'24').then(image=>image || terrainSource(name+'21'))
  return night ? previous() : airfieldMap('walls26').then(image=>image || previous())
}
// Use the original, top-down raster as a source for the city canvas.
let prepared27=null, parcelJob27=null
export function prepareParcels27() {
  if(!parcelJob27){
    const mobile=globalThis.matchMedia?.('(pointer: coarse)')?.matches
    parcelJob27=load(mobile?'parcels27-1':'parcels27','')
      .then(img=>img || load(mobile?'parcels27':'parcels27-1',''))
      .then(img=>{
        if(img && img.width===img.height && img.width>=1024)prepared27=img
        else parcelJob27=null
        return prepared27
      }).catch(()=>{parcelJob27=null;return null})
  }
  return parcelJob27
}
// Keep the source orientation. The active airport selects a quadrant
// before upload, retaining only one 1024 px tile (512 px on touch).
let prepared28
export function prepareDistrict28(){
  if (!prepared28) {
    const touch=globalThis.matchMedia?.('(pointer: coarse)')?.matches
    prepared28=load(touch?'district28-1':'district28','')
      .then(img=>img||load(touch?'district28':'district28-1',''))
      .then(img=>{
        if(img?.width===img?.height&&img?.width>=1024)return img
        prepared28=null
        return null
      }).catch(()=>{prepared28=null;return null})
  }
  return prepared28
}
export function parcelImage27(){return prepared27}
export const scrub26 = () => airfieldMap('ground26')
export function airportAtlas22() {
  return airfieldMap('airfields22')
}
export function meadow22() {
  return airfieldMap('meadow22')
}
export function usesParcels27(c){
  return c.time==='Night' || ['DXB','DOH','DEL','BOM','COK','HYD','CCU','BLR','GOI','MAA','JAI','AMD'].includes(c.a.id)
}
// High-frequency sources are introduced only by an explicit flight or tour.
// A touch display decodes 1/4 the pixels. One decoded sheet is shared by all
// materials and by streamed blocks. A failed fetch leaves the old shader intact.
export function sourceTier45(){
  const device=globalThis.navigator
  if(device?.connection?.saveData)return 0
  return (device?.deviceMemory||8)<=4 ||
    globalThis.matchMedia?.('(pointer:coarse)')?.matches ? 1024 : 2048
}
// Keep Ultra opt-in. The four large panels are captured at source
// resolution in Cycles. A missing HD WebP falls back to the normal tier.
const ultra50=new WeakSet()
export function materialTier50(c,preset){
  if((preset==='uhd'||preset==='balanced')&&sourceTier45()===2048&&c.erosion42!==false)ultra50.add(c)
  else ultra50.delete(c)
}
export function sheetName50(c,base){return ultra50.has(c)?base+'-4':base}

const sheets45=new Map()
const download45=new Map()
export function sheet45(name){return sheets45.get(name)}
export function incoming45(name){return download45.get(name)}
export function load45(name){
  if(!['ground45','facades45','facade52','facade52-4','nature53','nature53-4','ladakh54','ladakh54-4','photo46','close47','land49','land50','life50','land50-4','life50-4'].includes(name))throw Error('Unknown scenery sheet')
  if(sheets45.has(name))return Promise.resolve(sheets45.get(name))
  if(download45.has(name))return download45.get(name)
  const full=name.endsWith('-4')
  const available=sourceTier45()
  const tier=full&&available===2048?4096:available
  if(!tier||typeof Image==='undefined')return Promise.resolve(null)
  if(full&&tier!==4096)return load45(name.slice(0,-2))
  const get=async size=>{
    const file=name+(size===1024?'-1':'')
    const img=await terrainSource(file)
    if(img && img.naturalWidth===size && img.naturalHeight===size)return img
    sourceCache.delete(file)
    return null
  }
  const job=get(tier).then(img=>img||(full?load45(name.slice(0,-2)):tier===2048?get(1024):null))
    .then(img=>{
      if(img)sheets45.set(name,img)
      return img
    }).finally(()=>download45.delete(name))
  download45.set(name,job)
  return job
}
// Start native-size decoding at pilot confirmation. Reuse these exact
// promises as the world, bridge and aircraft bind their textures. Timeouts
// belong to the loading overlay, never to the physics clock.
export function flightSheets52(c,preset){
  const tier=sourceTier45()
  if(!tier || c?.erosion42===false || !c)return Promise.resolve()
  materialTier50(c,preset)
  const aircraft=tier===1024||preset==='eco'?'alloy51-1':sheetName50(c,'alloy51')
  const jobs=[terrainSource(aircraft),load45(sheetName50(c,'facade52'))]
  if(!c.carrier)jobs.push(load45(sheetName50(c,'nature53')))
  if(!c.carrier&&!c.hudson){
    if(c.a?.id==='IXL')jobs.push(load45(sheetName50(c,'ladakh54')))
    jobs.push(load45(sheetName50(c,'land50')),load45(sheetName50(c,'life50')),load45('close47'))
  }
  return Promise.allSettled(jobs)
}
export function prepareTerrain(c,preset) {
  if(c&&preset)materialTier50(c,preset)
  const jobs = [
    groundReady,
    airportAtlas22(),
    meadow22(),
    infield18(),
    moraine19(),
    cityPlates24(c?.time==='Night'),
    terrainSource('rock14'),
    terrainSource('trees15'),
  ]
  if (c?.time !== 'Night')
    for (const name of wallSources) jobs.push(terrainSource(name))
  const registered53=c?.geo?.photo38 && c.time!=='Night' && c.erosion42!==false
  if (!registered53 && c?.a?.id && !c.carrier && !c.overflight) jobs.push(prepareDistrict28())
  if (!registered53 && c?.a?.id && usesParcels27(c)) jobs.push(prepareParcels27())
  const onLand=!!c?.a?.id&&!c.carrier&&!c.hudson
  if(c?.a?.id&&!c.carrier&&c.erosion42!==false)jobs.push(load45(sheetName50(c,'nature53')))
  if(onLand){
    if(c.a.id==='IXL'&&c.erosion42!==false)jobs.push(load45(sheetName50(c,'ladakh54')))
    if(c.erosion42!==false)jobs.push(load45(sheetName50(c,'land50')),load45(sheetName50(c,'life50')))
    jobs.push(load45(sheetName50(c,'facade52')).then(img=>img||load45('facades45')),load45('photo46'))
    // This refinement can arrive during flight on a slow connection.
    load45('close47')
    if(!c.overflight&&!c.camera44&&sourceTier45())terrainSource('distance48')
  }
  if (c?.time !== 'Night') jobs.push(terraces25(),
    onLand?load45('ground45').then(img=>img||scrub26()):scrub26())
  return Promise.all(jobs)
}

// A seamless aerial mosaic supersedes the old field tile. A cache without
// the V19 artwork can still use the earlier image, then the local drawing.
const fields = load('fields', '19')
  .then(forGPU)
  .catch(() => null)
  .then((image) => image || load('fields'))
// Fetch on demand. The previous aerial grass texture is an offline fallback.
export const groundReady = Promise.all([fields, meadow22()])

function replace(map, ready, filter, notify) {
  let active = true
  map.addEventListener('dispose', () => {
    active = false
  })
  ready.then((image) => {
    if (!active || !image) return
    // Immutable GL storage must be released before changing texture dimensions.
    map.dispose()
    map.image = image
    map.wrapS = map.wrapT = T.MirroredRepeatWrapping
    map.anisotropy = filter
    map.needsUpdate = true
    notify?.()
  })
  return map
}
export function farmland(map) {
  return replace(map, fields, 2, () => {
    map.wrapS = map.wrapT = T.RepeatWrapping
  })
}

let fieldPromise
// Red is a 96 m square apron with sealed expansion joints. Green is cut
// grass and blue stores disturbed earth. None of these channels are sRGB.
export function infield18() {
  if (!fieldPromise) {
    fieldPromise = load('infield', '18')
      .then(forGPU)
      .catch(() => null)
      .then((image) => {
        if (!image) fieldPromise = undefined
        return image
      })
  }
  return fieldPromise
}
export function grassSurface(material, grit, c) {
  const photo = new T.CanvasTexture(grit.image)
  const sod = { value: grit },
    gain = { value: 0 }
  const packed = {value: 0}
  const source = meadow22().then(image => {
    if (image) {
      packed.value = 1
      return image
    }
    return load('meadow')
  })
  const touch = globalThis.matchMedia?.('(pointer: coarse)')?.matches
  replace(photo, source, touch ? 4 : 8, () => {
    photo.wrapS = photo.wrapT = T.RepeatWrapping
    sod.value = photo
    gain.value = 1
  })
  material.addEventListener('dispose', () => photo.dispose())
  const dry = c.a.type === 'desert' || ['IXL', 'SAN'].includes(c.a.id)
  const field = { value: grit },
    ready = { value: 0 }
  if (material.map) {
    const atlas = new T.CanvasTexture(grit.image)
    replace(atlas, infield18(), 4, () => {
      atlas.wrapS = atlas.wrapT = T.RepeatWrapping
      field.value = atlas
      ready.value = 1
    })
    material.addEventListener('dispose', () => atlas.dispose())
  }
  return { sod, gain, field, ready, packed, arid: { value: dry ? 1 : 0 } }
}

// Both detail layers stay fixed in world space as terrain cells stream in.
// Apply chroma only to vegetation. The ridges and roads retain their own
// albedo and get fine-scale grain without picking up a green cast.
export const airfieldDetail = `
   vec2 stretch=mat2(.973,-.232,.232,.973)*st;
   float footprint=subpixel;
   float micro=1.-smoothstep(.24,2.75,footprint);
   float midRange=1.-smoothstep(1.5,10.,footprint);
   float greenMask=smoothstep(.012,.055,diffuseColor.g-diffuseColor.b);
   float grassland=greenMask * (1.-max(max(cityMask,river),max(artery,taxi))) 
                        * (1.-max(mountain,exposed))*(1.-forest);
   float contactShade=1.-.68*occlusion;
   // Shift repeats by unrelated wavelengths. The slow offset locates damp
   // ground in large patches and a smaller one breaks up individual tufts.
   vec2 meadowWarp20=vec2(edgeWarp.r,coarse.r)-.5;
   vec2 meadowClump20=vec2(bankRough.r,stone.r)-.5;
   // Use anisotropic gradients in metres. Warping the texture coordinates
   // should not send a grazing view directly to its blurriest mip level.
   vec2 turfUv22=(stretch+fleck.rg*.54+4.7*meadowClump20)/32.;
   vec2 fieldUv22=(uv1+meadowWarp20*69.+meadowClump20*7.3)/137.;
   vec3 grassFine=textureGrad(arcGrass,turfUv22,dFdx(stretch)*.023,dFdy(stretch)*.023).rgb;
   vec3 grassWide=textureGrad(arcGrass,fieldUv22,dFdx(uv1)*.0054,dFdy(uv1)*.0054).rgb;
   float fieldScale22=arcGrassPack*arcGrassReady;
   float mottling=(grassWide.g-.44)*(1.-fieldScale22*.19);
   float soil22=grassWide.r-.43;
   float bare22=grassWide.b-.40;
   float windrow22=(grassFine.g-.44)*micro+(grassFine.r-.44)*.32;
   float cover22=smoothstep(.26,.73,grassWide.g-.43*bare22+.19*meadowWarp20.y);
   float dried22=smoothstep(.40,.70,grassWide.b-.31*soil22+.22*meadowClump20.x+.095*arcArid);
   float dryGrass=clamp(.32+.61*groundClimate44.x+.21*(stone.r-.5)+.32*(coarse.r-.5)-.32*mottling,0.,1.);
   float speckle=(grassFine.g-.44)*micro*(1.-fieldScale22*.27)+.60*mottling*midRange+.21*erosion+.24*flecks;
   float agriculture=clamp(agri*(1.-.90*airportGrass)*(1.-arcArid),0.,1.);
   vec3 grassColor=mix(vec3(.075,.125,.048),vec3(.271,.182,.084),dryGrass);
   grassColor*=clamp(1.+1.19*speckle+.26*(fleck.r-.5)+.26*blades,.52,1.49);
   grassColor*=1.+mowing*airportGrass;
   // Warm, exposed soil and cooler growth share the same baked relief.
   // Preserve the drier climate at arid aerodromes.
   vec3 wetSod22=mix(vec3(1.051,.987,.881),vec3(.66,.888,.784),cover22*(1.-.67*arcArid));
   vec3 colour22=mix(wetSod22,vec3(1.26,1.067,.967),dried22);
   grassColor*=mix(vec3(1.),colour22*(1.+clamp(.27*windrow22+.38*soil22,-.23,.26)),fieldScale22);
   vec3 fieldColor=pow(max(fineField,vec3(.001)),vec3(.97))*vec3(.94,.88,.90);
   float hedges=clamp(.85+1.8*(fineField.g-.17),.48,1.);
   fieldColor*=hedges*clamp(.99+speckle*1.38+.24*blades,.56,1.52);
   grassColor=mix(grassColor,fieldColor,.92*agriculture);
   surface=mix(surface,grassColor*contactShade,arcGrassReady*.74*grassland);
   surface*=1.+arcGrassReady*clamp(.74*speckle,-.21,.27)*(1.-greenMask*.72)*(1.-river);
   surface*=1.-.58*occlusion*forest*(1.-river);
   // The primary airport axis is measured in metres, not land-cover UVs.
   // Blend the main mown swath with a rotated, finer layer to break up
   // repetition. The apron's slab edges stay fixed relative to the pavement.
   vec3 pavement18 = texture2D(arcInfield, st/96., -.37).rgb;
   vec3 detail18 = texture2D(arcInfield, (uv1+stone.rg*1.36)/21., -.42).rgb;
   float verge18 = smoothstep(23.,30.,abs(st.x))*(1.-smoothstep(32.,40.,abs(st.x)));
   float local18 = (1.-smoothstep(380.,1120.,abs(st.x)))
      *smoothstep(-410.,-45.,-st.y)*(1.-smoothstep(stripLength+84.,stripLength+500.,-st.y));
   float unpaved18 = (1.-max(max(taxi,artery),max(river,cityMask))) * (1.-mountain)*(1.-forest);
   float mask18 = arcInfieldReady*local18*unpaved18;
   float dusty18 = smoothstep(.505,.742,.45*pavement18.b+.42*sod.r+.13*coarse.r+.066*arcArid);
   float straw18 = clamp(.25*dusty18+.46*verge18+.42*max(0.,.49-pavement18.g),0.,.84);
   vec3 earth18 = mix(vec3(.224,.174,.096),vec3(.341,.244,.147),arcArid);
   // Derive colour and mowing wear from the existing relief channels.
   // Keep the apron and taxiway texture coordinates untouched.
   float damp20=smoothstep(.361,.616,greenRun20+.58*meadowWarp20.x
     +.25*meadowClump20.y+.24*(sod.r-.48)+.28*mottling);
   float strawTint20=smoothstep(.50,.684,.57*coarse.r+.43*stone.r
     +.49*(tuft.r-.5)+.15*(detail18.b-.5));
   float swath18 = (pavement18.g-.49)*(.38+.43*mown20)+(pavement18.b-.51)*.27;
   float mottled18 = clamp(swath18*midRange+(detail18.b-.50)*micro*.88+
                    .40*(stone.r-.5)+.28*(tuft.r-.48),-.45,.47);
   vec3 turf18 = mix(surface,earth18*contactShade,straw18);
   vec3 waterTint20=mix(vec3(1.12,1.025,.94),vec3(.74,.945,.86),damp20);
   turf18 *= mix(waterTint20,vec3(1.15,1.031,.91),strawTint20*.88)*(1.+.65*mottled18);
   turf18 *= 1.+.33*(sod.r-.48)+.29*(greenRun20-.5)+.36*mottling;
   // A shallow drainage swale and the two wheel ruts of the maintenance
   // track run parallel to the strip. Sample the lateral footprint alone.
   // On short final a pixel can cover metres along the field while still
   // resolving a 30 cm tyre mark across it. Fade both before aliasing.
   float across21=abs(st.x);
   float span21=max(.012,fwidth(st.x));
   float swale21=across21-61.-2.6*meadowWarp20.x;
   float ditch21=(1.-smoothstep(.49,2.06+span21,abs(swale21)))*(1.-smoothstep(.68,3.3,span21));
   float shoulder21=across21-39.7-1.2*meadowWarp20.x-.27*meadowClump20.y;
   float wheel21=abs(abs(shoulder21)-.87);
   float tyre21=(1.-smoothstep(.085,.26+.65*span21,wheel21))*(1.-smoothstep(.19,.87,span21));
   float dirty21=1.-smoothstep(1.27,2.1+span21,abs(shoulder21));
   float wear21=smoothstep(.24,.68,tuft.r-.29*mottling+.27*meadowClump20.x);
   float cut21=smoothstep(25.,33.,across21)*(1.-smoothstep(143.,208.,across21));
   float nap21=mowing*(1.75+.65*wear21)+.084*(mown20-.5);
   turf18*=1.+cut21*(nap21+.72*mottled18-.28*ditch21+.11*ditch21*swale21);
   turf18=mix(turf18,earth18*contactShade,clamp((.19*dirty21+.62*tyre21)*(.4+.6*wear21),0.,1.));
   // Narrow drainage shoulders carry darker reeds. Maintenance strips
   // follow the runway axis, but are broken by crossings and worn patches.
   float bank22=1.-smoothstep(.36,1.28+span21,abs(abs(swale21)-2.07));
   float bankFade22=1.-smoothstep(.7,2.8,span21);
   float line22=abs(fract((across21+.48*meadowClump20.y)*.135+.19)-.5)*7.4074;
   float cutEdge22=(1.-smoothstep(.08,.19+.66*span21,line22))*(1.-smoothstep(.18,.75,span21));
   vec3 worn22=vec3(.219,.16,.082)*contactShade*(.81+.62*grassWide.g);
   float scale22=clamp(.72*mottling+.47*windrow22+.28*soil22,-.245,.27);
   turf18*=1.+fieldScale22*(scale22-.17*cutEdge22*wear21-.28*bank22*bankFade22*cover22);
   turf18=mix(turf18,worn22,fieldScale22*dried22*(.11+.47*dirty21+.22*verge18));
   surface = mix(surface,turf18,.69*mask18);
   // Riparian shrubs and weathered gravel outside the mown airfield.
   // Do not project these over streets or airport paving.
   float natural19=unpaved18*(1.-local18)*(1.-agriculture);
   float scrub19=smoothstep(.052,.31,.35*erosion+.6*leaves+.42*(sod.r-.51));
   surface*=1.+natural19*clamp(.72*erosion+.56*flecks,-.35,.36);
   vec3 brush19=mix(vec3(.047,.083,.021),vec3(.189,.145,.072),arcArid);
   surface=mix(surface,brush19*(1.+.84*leaves)*contactShade,.46*scrub19*natural19);
   float asphalt18 = arcInfieldReady*midRange*taxi*(1.-smoothstep(.41,.70,streetInfo.b));
   float concrete18 = (pavement18.r-.52)*2.13+(stone.r-.5)*.29;
   // Concrete repairs and darker rubber or oil on stands. Use subpixel
   // filtering and leave the taxi guidance paint untouched.
   float rubber22=smoothstep(.536,.73,.58*detail18.g+.27*tuft.r+.15*stone.r);
   float grime22=clamp((detail18.r-.5)*.69+(fleck.b-.51)*.25-.32*rubber22,-.31,.17);
   surface*=1.+asphalt18*grime22*mix(.38,1.,apronMask);
   surface *= 1.+asphalt18*clamp(mix((pavement18.b-.5)*.79,concrete18,apronMask),-.51,.38);
   surface *= 1.+arcInfieldReady*cityMask*micro*.42*(detail18.b-.5)*(1.-river);
   // Slow cloud shadows provide depth without an extra terrain pass.
   float sunlit=smoothstep(.36,.65,massif.r+.19*(coarse.r-.5));
   surface*=.89+.16*sunlit;
`
