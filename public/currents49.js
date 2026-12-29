// One tide per sky and replay clock. No wall time, readbacks, extra normal
// maps or per-frame scene traversal. This is simulated drift in metres, not
// a survey of local tides. Positive Z in shader space points down approach.
import {bind50} from './finish50.js'
import * as T from './three.js'
import {airportLight37} from './daylight37.js'
const tides = new WeakMap()

export function tide49(sky,c={}) {
  let state = tides.get(sky)
  if (state) return state
  const wind = Math.hypot(c.cross||0,c.head||0)
  const theta = wind > .1 ? Math.atan2(c.head||0,c.cross||0)+.37 : 1.11
  const drift = .31+Math.min(.68,.022*wind)
  const sun = airportLight37(c).direction
  const visibility = (c.time==='Night'?.108:1)*
    (c.vis==='Storm'?.035:c.vis==='Rain'?.16:c.vis==='Fog'?.052:c.vis==='Haze'?.41:1)
  state = {
    // direction times speed, simulated seconds, wave strength
    tide49:{value:[Math.cos(theta)*drift,Math.sin(theta)*drift,0,.62+Math.min(.78,.032*wind)]},
    light49:{value:[...sun,visibility]}
  }
  tides.set(sky,state)
  return state
}

export function advanceTide49(sky,time){
  const state=tides.get(sky)
  if(state)state.tide49.value[2]=Number.isFinite(time)?time:0
}

// Bounded transverse shear prevents texture stretching after long flights.
// Lanes run parallel to the drift, with different propagation speeds for
// short capillary ripples and larger waves. Reuse the same flow across LODs.
export const flow49=`
uniform vec4 tide49;
vec2 current49(vec2 metres){
  vec2 advected=metres-tide49.xy*tide49.z;
  float across=dot(advected,vec2(-tide49.y,tide49.x));
  return advected+tide49.xy*(2.86*sin(.061*across+.16*tide49.z));
}
`

// Two angular scales: glints from resolved facets, a broad lobe for
// unresolved waves. Broaden and attenuate as pixels span more metres.
export const glint49=`
float glint49(vec3 reflected,vec3 light,float rough,float resolved){
  float offAxis=1.-clamp(dot(reflected,light),0.,1.);
  float width=.00044+.0021*rough+.006*(1.-resolved);
  float core=width/(width+offAxis);
  float halo=.026/(.026+offAxis);
  return core*core*(.20+1.86*resolved)/(1.+rough)+.115*halo*halo;
}
`

// The streamed district paint can cover the airport shader. Its small
// alpha cutout follows the same OSM rings and holes as collision,
// so blue rooftops do not acquire reflections. Use tile UVs regardless of
// runway heading; a full-size second map is avoided.
export function chart49(polygons,corners){
  if(!polygons?.length||!corners||typeof OffscreenCanvas!=='function')return
  const [x,z,u,v,,,s,t]=corners
  const a=u-x,b=v-z,h=s-x,k=t-z,det=a*k-h*b
  if(!Number.isFinite(det)||Math.abs(det)<1)return
  const size=128,scale=size/det
  const tile=new OffscreenCanvas(size,size)
  const g=tile.getContext('2d',{willReadFrequently:true})
  if(!g)return
  g.setTransform(k*scale,-b*scale,-h*scale,a*scale,(h*z-k*x)*scale,(b*x-a*z)*scale)
  function ring(points){
    g.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1])
    g.closePath()
  }
  for(const [outer,holes] of polygons){
    g.beginPath()
    ring(outer)
    for(const hole of holes||[])ring(hole)
    g.fill('evenodd')
  }
  const mask=new T.CanvasTexture(tile)
  mask.flipY=false
  mask.name='Streamed shoreline'
  return mask
}

export function shadeChart49(mat,sky,mask,c={}){
  const before=mat.onBeforeCompile
  mat.onBeforeCompile=function(s,renderer){
    before.call(this,s,renderer)
    bind50(s,c)
    Object.assign(s.uniforms,tide49(sky),{chart49:{value:mask},sky49:{value:sky}})
    s.vertexShader='varying vec3 ray49;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nray49=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;')
    s.fragmentShader=flow49+glint49+`
      uniform vec4 light49;
      uniform sampler2D chart49,sky49;
      varying vec3 ray49;
    `+s.fragmentShader.replace('#include <opaque_fragment>',`
      float channel49=texture2D(chart49,vMapUv).a;
      vec2 span49=fwidth(plot47);
      if(channel49>.08 && diffuseColor.a>.025){
        float depth49=smoothstep(.09,.95,channel49);
        float scale49=1.-smoothstep(.71,4.05,max(span49.x,span49.y));
        vec2 p49=current49(plot47);
        // Project the frequency of each train onto a pixel before sampling.
        // Without this taper, a distant sea aliases into concentric bands.
        float px49=max(span49.x,span49.y);
        vec2 bend49=sin(p49*.035+p49.yx*.031+sin(p49.yx*.011));
        vec2 warp49=p49+6.1*bend49+2.9*sin(p49.yx*.071+bend49);
        vec2 long49=sin(warp49*vec2(.091,.074)+warp49.yx*vec2(-.035,.052)-tide49.z*.38);
        vec2 swells49=sin(warp49*vec2(.36,.42)+p49.yx*vec2(.173,-.215)+tide49.z*vec2(.71,-.63));
        vec2 fine49=sin(p49*2.3+swells49.yx*2.5);
        float small49=1.-smoothstep(.16,.83,px49);
        float reach49=1.-smoothstep(4.,20.,px49);
        vec2 slope49=(.018*long49*reach49+.028*swells49*scale49+.022*fine49*small49)*tide49.w;
        vec3 spray50=currentNormal50(p49+2.*bend49,px49);
        slope49+=spray50.xy*tide49.w*.83;
        vec3 n49=normalize(vec3(slope49.x,1.,slope49.y));
        vec3 dir49=normalize(ray49);
        vec3 bounce49=reflect(dir49,n49);
        vec2 uv49=vec2(fract(atan(bounce49.z,-bounce49.x)*.159155),
          .5+.31831*asin(clamp(abs(bounce49.y),.047,.98)));
        float sheen49=.041+.49*pow(1.-clamp(abs(dot(dir49,n49)),0.,1.),5.);
        float flash49=glint49(bounce49,light49.xyz,tide49.w*.4,scale49);
        vec3 body49=outgoingLight*(1.-.16*depth49+.084*swells49.x*scale49);
        vec3 reflection49=mix(body49,textureLod(sky49,uv49,3.4).rgb,sheen49);
        reflection49+=vec3(1.,.89,.73)*flash49*light49.w*.67;
        reflection49+=vec3(.49,.56,.58)*spray50.z*spray50.z*day50;
        reflection49*=cloud50(ray49+cameraPosition);
        outgoingLight=mix(outgoingLight,reflection49,depth49);
      }
      #include <opaque_fragment>`)
  }
}
