import * as T from './three.js'
import {sheet45, incoming45,sheetName50,load45} from './surface15.js'
import {airportLight37} from './daylight37.js'

// Film strength controls finish and micro-contrast only. Flight friction,
// wet braking distances and the opacity of safety markings stay unchanged.
export const finish49 = c => c.erosion42===false ? 0 :
  c.finish49==='subtle' ? .52 : c.finish49==='coated' ? 1.45 : 1

// One GPU allocation shared by runway, projected streets, and geology.
// Ground programs already use all 16 samplers on some phones, so substitute
// the original scree binding in-place only after a complete atlas is ready.
const plates50=new Map()
export function plate49(c,material) {
  if(!finish49(c))return null
  const id=sheetName50(c,'land50')
  const source=sheet45(id)||incoming45(id)||(typeof Image!=='undefined'&&!c.overflight?load45(id):null)
  if(!source)return null
  if(!plates50.has(id)){
    const state={users:0,map:null}
    plates50.set(id,state)
    Promise.resolve(source).then(image=>{
      if(!image || !state.users)return
      const map=new T.CanvasTexture(image)
      map.name='Runway, apron, rock and alluvium'
      map.colorSpace=T.SRGBColorSpace
      state.map=map
    })
  }
  const state=plates50.get(id)
  state.users++
  const dispose=()=>{
    material.removeEventListener('dispose',dispose)
    if(!--state.users){
      state.map?.dispose()
      plates50.delete(id)
    }
  }
  material.addEventListener('dispose',dispose)
  return state
}

export function surfaceVars49(c,state) {
  return {
    sunDir49:{value:airportLight37(c).direction},
    sunPower49:{value:c.time==='Night'?.035:c.vis==='Storm'?.19:c.vis==='Rain'?.34:c.vis==='Fog'?.23:c.vis==='Haze'?.72:1},
    finish49:{get value(){return state?.map ? finish49(c) : 0}},
  }
}

// UVs are in metres / tile size. Explicit footprint before wrapping prevents
// seams at tile repeats, and the half-mip gutter keeps the other panels out.
export const sample49=`
uniform float finish49, sunPower49;
uniform vec3 sunDir49;
vec3 surface49(sampler2D atlas, vec2 tile, vec2 uv, float pixel) {
  float size49=float(textureSize(atlas,0).x)*.5;
  float mip=clamp(log2(max(1.,pixel*size49*.68)),0.,max(0.,log2(size49)-3.));
  float inset=.54*exp2(ceil(mip))/max(size49,1.);
  return textureLod(atlas,.5*(tile+clamp(fract(uv),inset,1.-inset)),mip).rgb;
}
float mono49(vec3 c49){return dot(c49,vec3(.2126,.7152,.0722));}
`

// Surface of the runway. Integrate the rubber sheen, transverse drainage
// grooves and longitudinal paving seams at real scale before BRDF lighting.
export const paving49=`
  vec2 runway49=arcSurfacePoint.xz;
  vec2 width49=max(fwidth(runway49),vec2(.001));
  float pixel49=max(width49.x,width49.y);
  float near49=finish49*(1.-smoothstep(.56,3.4,pixel49));
  float worn49=0.;
  if(near49>.001) {
    vec2 grainUV49=runway49/16.;
    vec3 base49=surface49(grainMap49,vec2(0.,1.),grainUV49,pixel49/16.);
    float grain49=clamp((mono49(base49)-.0717)*7.3,-.34,.39);
    float seam49=abs(fract((runway49.x+1.85)/3.7)-.5)*3.7;
    float join49=(1.-smoothstep(.022,.04+width49.x,seam49))*.047/(.047+width49.x);
    float groove49=sin(runway49.y*165.34)*(1.-smoothstep(.006,.019,width49.y));
    float track49=abs(abs(runway49.x)-3.8);
    worn49=exp(-track49*track49*.38)*(.57+.28*asphaltTex.r);
    diffuseColor.rgb*=1.+near49*(grain49-.31*join49-.081*worn49+.072*groove49);
    roughnessFactor=clamp(roughnessFactor-near49*(.052+.12*worn49-.21*grain49),.16,.98);
  }
  float coat49=finish49*max(0.,1.-abs(normalize(cameraPosition-arcSurfacePoint).y));
  roughnessFactor=max(.15,roughnessFactor-.106*coat49*coat49);
`

// The same illumination and aggregate continue over taxiways, streets and
// expansions. A thin dielectric film reflects sky and a narrower solar lobe
// on painted lines. Rain darkens exposed stone and increases specularity.
export const streets49=`
  float paved49=max(taxi,artery);
  float foot49=length(fwidth(gridCity));
  if(paved49>.005 && finish49>0.) {
    vec3 view49=normalize(cameraPosition-arcSurface.xyz);
    float grazing49=pow(clamp(1.-abs(view49.y),0.,1.),5.);
    float sun49=max(dot(view49,reflect(-sunDir49,vec3(0.,1.,0.))),0.);
    float paint49=mix(paint,smoothstep(.427,.638,streetInfo.b),taxi);
    float slab49=step(.5,apronMask);
    float metres49=mix(16.,20.,slab49);
    float detail49=1.-smoothstep(.62,4.7,foot49);
    float aggregate49=0.;
    if(detail49>.001){
      vec3 chip49=surface49(arcMoraine,vec2(slab49,1.),gridCity/metres49,foot49/metres49);
      aggregate49=clamp((mono49(chip49)-mix(.0717,.262,slab49))*mix(6.3,2.5,slab49),-.29,.29)*detail49;
    }
    float wet49=groundClimate44.y*clamp(.58+.74*bankRough.g,0.,1.);
    float sealed49=clamp(.11+.43*paint49+.62*wet49-.12*aggregate49,.02,1.);
    float flare49=pow(sun49,mix(16.,88.,sealed49));
    diffuseColor.rgb*=1.+paved49*(finish49*aggregate49-.25*wet49);
    diffuseColor.rgb+=paved49*sunPower49*sealed49*finish49*(
       vec3(.088,.138,.19)*grazing49+vec3(.39,.317,.22)*flare49);
  }
`

// Weathering at nested scales. The low frequency follows the dip of the
// rock. Two rotated projections avoid repeating bands along a valley.
export const rock49=`
  vec3 rift49=vec3(0.);
  float relief49=0., soil49=0.;
  if(finish49>0.) {
    vec2 rock49=rockMetres+12.*coarse.gr+6.*stone.rb;
    rift49=surface49(arcMoraine,vec2(0.),rock49/126.,subpixel/126.);
    vec2 pan49=mat2(.74,-.673,.673,.74)*(st+vec2(.59,.32)*alt);
    vec3 talus49=surface49(arcMoraine,vec2(0.),(pan49+57.*massif.rg+15.*coarse.rg)/493.,subpixel/493.);
    float pits49=clamp((mono49(rift49)-.1665)*1.96,-.38,.39);
    float band49=clamp((mono49(talus49)-.1665)*2.34,-.38,.39);
    float gravel49=mono49(surface49(arcMoraine,vec2(1.,0.),(uv0+9.*stone.rg+3.*grain.rb)/54.,subpixel/54.));
    soil49=clamp((gravel49-.1813)*2.8,-.35,.35);
    moraine=vec3(.62*band49+.53*pits49,pits49,.45*soil49);
    screeGrit=soil49;
    leaves=soil49*.42+.57*(stone.r-.49);
    relief49=(.94*pits49+band49*.72)*finish49;
  }
`
// Shadows from the height survey, computed once in world space. The Leh
// ridge grid gets 48 m taps, elsewhere retain the 96 m cells. Reuse the result
// on every fine and coarse mesh so crossing a tile seam never moves a shade.
const horizons=new WeakMap()
export function horizon49(c){
  if(!c.geo?.altitude || c.time==='Night' || c.erosion42===false)return
  if(horizons.has(c))return horizons.get(c)
  const [sx,sy,sz]=airportLight37(c).direction
  const span=Math.max(.001,Math.hypot(sx,sz))
  const fine=!!c.geo.relief54
  const radius=fine?160:80,pitch=fine?48:96,last=radius*2,row=last+1
  const height=new Float32Array(row*row),shade=new Float32Array(height.length)
  for(let j=0;j<=last;j++)for(let i=0;i<=last;i++)
    height[j*row+i]=c.geo.altitude((i-radius)*pitch,(radius-j)*pitch)
  const steps=fine?[1,2,3,4,5,7,10,14,18,24,31,42,55,70]:[1,2,3,4,5,7,9,12,16,21,27,35]
  const rays=steps.map(step=>{
    const x=Math.round(step*sx/span),z=Math.round(step*sz/span)
    return [x,z,1/(pitch*Math.max(1,Math.hypot(x,z)))]
  })
  for(let j=1;j<last;j++)for(let i=1;i<last;i++){
    const k=j*row+i,y=height[k]
    let rise=-1
    for(let m=0;m<rays.length;m++){
      const r=rays[m],a=i+r[0],b=j+r[1]
      if(a<0||b<0||a>last||b>last)break
      rise=Math.max(rise,(height[b*row+a]-y)*r[2])
    }
    const contact=(height[k-1]+height[k+1]+height[k-row]+height[k+row]-4*y)/pitch
    const cavity=Math.min(fine?.28:.20,Math.max(0,contact*(fine?.41:.24)))
    const penumbra=Math.min(1,Math.max(0,.5+(rise-sy/span)*5.3))
    const fade=Math.min(1,Math.min(i,j,last-i,last-j)/(fine?10:5))
    shade[k]=fade*(cavity+.49*penumbra*penumbra*(3-2*penumbra))
  }
  const lookup=(x,z)=>{
    const a=Math.max(0,Math.min(last-.001,x/pitch+radius)),b=Math.max(0,Math.min(last-.001,z/pitch+radius))
    const i=Math.floor(a),j=Math.floor(b),p=j*row+i,u=a-i,v=b-j
    return (shade[p]*(1-u)+shade[p+1]*u)*(1-v)+(shade[p+row]*(1-u)+shade[p+row+1]*u)*v
  }
  horizons.set(c,lookup)
  return lookup
}


// Keep the slopes behind a mountain airport in the same world frame as
// the high-detail approach tiles. Apply before the registered city mosaic.
// The visual layer has no influence on the height or the collision mesh.
export function valley49(mat,c){
  const state=plate49(c,mat)
  if(!state)return
  const base=mat.onBeforeCompile,key=mat.customProgramCacheKey()
  const peaks=c.a.type==='mountains'
  const distant=!!(c.geo?.peaks54&&c.geo.practice07)
  mat.customProgramCacheKey=()=>key+':valley49:'+Number(peaks)+':pass54:'+Number(distant)
  mat.onBeforeCompile=function(s,renderer){
    base.call(this,s,renderer)
    Object.assign(s.uniforms,surfaceVars49(c,state))
    s.uniforms.hills49={get value(){return state.map}}
    s.uniforms.plateau49={value:c.a.id==='IXL'?1:0}
    s.vertexShader='varying vec3 hill49;\n'+s.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nhill49=position;')
    s.fragmentShader=sample49+'uniform sampler2D hills49;uniform float plateau49;varying vec3 hill49;\n'+s.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
        ${peaks?`float shelf49=smoothstep(55.,860.,hill49.y);
        vec2 land49=hill49.xz+hill49.y*vec2(.79,.38);
        float span49=length(fwidth(land49));
        if(finish49>0. && hill49.y>2.){
          float cut49=sin(land49.y*.0057+1.84*sin(land49.x*.0023));
          vec2 flank49=land49+vec2(63.,-83.)*cut49;
          vec3 crags49=surface49(hills49,vec2(0.),flank49/740.,span49/740.);
          vec3 soil49=surface49(hills49,vec2(0.),mat2(.87,.49,-.49,.87)*land49/165.,span49/165.);
          float scale49=clamp((mono49(crags49)-.1665)*2.74+(mono49(soil49)-.1665)*1.73,-.43,.38);
          float snow49=smoothstep(1530.,1890.,hill49.y+177.*cut49+490.*scale49);
          float strata50=hill49.y+.029*land49.x+146.*scale49;
          float vein50=pow(.5+.5*sin(strata50*.089),6.);
          float slash50=pow(.5+.5*cos(land49.y*.018+scale49*3.7+hill49.y*.003),3.);
          scale49=clamp(scale49*1.47+.18*slash50-.21*vein50,-.56,.62);
          diffuseColor.rgb*=1.+scale49*finish49*(.47+.47*shelf49);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.67,.71),snow49*plateau49*.72);
        }`:''}`)
    // The city start can be tens of kilometres from the runway. Shade
    // the ground after the city mosaic has replaced the survey albedo.
    s.fragmentShader=s.fragmentShader.replace('#include <alphamap_fragment>',`
       #include <alphamap_fragment>
       float projection49=max(.02,length(fwidth(hill49.xz)));
       float nearCity49=finish49*(1.-smoothstep(3.,14.,projection49));
       if(nearCity49>.001){
         vec3 base49=diffuseColor.rgb;
         float sea49=smoothstep(.007,.045,base49.b-base49.r)*smoothstep(.004,.049,base49.g-base49.r);
         float grass49=smoothstep(.011,.052,base49.g-base49.r);
         float lot49=1.-smoothstep(.013,.039,abs(base49.r-base49.b)+abs(base49.r-base49.g));
         float concrete49=step(.5,lot49)*step(.12,mono49(base49));
         float street49=step(.5,lot49);
         vec2 quadrant49=vec2(mix(1.,concrete49,street49),street49);
         float meters49=mix(54.,16.+4.*concrete49,street49);
         vec2 parcel49=mat2(.89,.456,-.456,.89)*hill49.xz/meters49;
         float texture49=mono49(surface49(hills49,quadrant49,parcel49,projection49/meters49));
         float neutral49=mix(.1813,mix(.0717,.262,concrete49),street49);
         float variation49=clamp((texture49-neutral49)*mix(2.22,4.36,street49-concrete49),-.27,.26);
         float weight49=nearCity49*(1.-sea49)*(.89-.26*grass49);
         diffuseColor.rgb*=1.+variation49*weight49;
         float sheen49=pow(max(0.,dot(normalize(cameraPosition-hill49),reflect(-sunDir49,vec3(0.,1.,0.)))),44.);
         diffuseColor.rgb+=vec3(.039,.035,.031)*sheen49*sunPower49*lot49*weight49;
       }`)
    if(peaks && c.vis==='Clear' && c.time!=='Night'){
      s.fragmentShader=s.fragmentShader.replace('#include <fog_fragment>',`
        vec3 clear49=gl_FragColor.rgb;
        #include <fog_fragment>
        gl_FragColor.rgb=mix(gl_FragColor.rgb,clear49,.62*smoothstep(130.,950.,hill49.y)*(1.-smoothstep(15800.,28200.,length(hill49-cameraPosition))));
        ${distant?`float ridgeDist54=length(hill49-cameraPosition);
        float crest54=smoothstep(370.,1750.,hill49.y)*smoothstep(13500.,24100.,ridgeDist54);
        vec3 aerial54=mix(clear49,vec3(.44,.56,.69),.44);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,aerial54,.57*crest54*(1.-smoothstep(39900.,52100.,ridgeDist54)));`:''}`)
    }
  }
}
