// Local DEM in the airport's unregistered frame. See relief54.json for
// the exact source and public/credits.html for the Copernicus notice.
const n=481, radius=240, pitch=32
export function decodeRelief54(buffer){
  if(buffer?.byteLength!==n*n*2)return null
  const field=new Uint16Array(buffer)
  // 3161.9–5108.4 m in this crop. A missing square should fall back to
  // the packaged field, not make terrain holes or spires during a flight.
  for(let i=0;i<field.length;i++)if(field[i]<29000||field[i]>65000)return null
  return field
}

export async function readRelief54(id){
  if(id!=='IXL'||typeof document==='undefined')return null
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5100)
  try{
    const r=await fetch(new URL('./relief54-IXL.bin',import.meta.url),{signal:controller.signal})
    return r.ok?decodeRelief54(await r.arrayBuffer()):null
  }catch{return null}
  finally{clearTimeout(timer)}
}

export function terrain54(field){
  return (x,z)=>{
    const u=Math.max(0,Math.min(n-1,x/pitch+radius))
    const v=Math.max(0,Math.min(n-1,z/pitch+radius))
    const i=Math.min(n-2,Math.floor(u)),j=Math.min(n-2,Math.floor(v))
    const a=u-i,b=v-j,k=j*n+i
    const lo=field[k]+(field[k+1]-field[k])*a
    const hi=field[k+n]+(field[k+n+1]-field[k+n])*a
    return (lo+(hi-lo)*b)*.1
  }
}

// Replace the generic alpine mix on measured airport surfaces. At Leh
// high altitude alone does not imply an exposed cliff. Follow the DSM
// grade and actual ground colour so that irrigated fans remain visible.
// Source in metres, mips computed before quadrant wrap. The local atlas
// takes over the existing ground foliage sampler, keeping the mobile cap.
export const ladakhSoil54=`
    float step54=max(subpixel,.86*fwidth(alt51));
    if(soil51>.002){
      float contact54=1.-.74*occlusion;
      float tone54=mono49(fieldAlbedo37);
      float live54=smoothstep(-.015,.038,fieldAlbedo37.g-fieldAlbedo37.r)
                   *smoothstep(.008,.065,fieldAlbedo37.g-fieldAlbedo37.b);
      float dry54=1.-live54;
      float grit54=clamp(.84*weathering+.31*uplift,-.35,.35);
      float slope54=grade51+.12*grit54;
      float high54=smoothstep(80.,590.,arcSurface.y);
      float foot54=max(smoothstep(.095,.37,slope54),high54*.88)*dry54;
      float wall54=smoothstep(.31,.63,slope54)*dry54;
      // At the bend the fan drains toward the river, mostly across
      // the runway axis. Keep the atlas' V channels along that fall line.
      vec2 pan54=vec2(-uv51.y,uv51.x)+(edgeWarp-.5)*87.+(macro51.rg-.5)*23.+(bankRough-.5)*6.;
      vec2 rock54=stoneUV51+(edgeWarp-.5)*96.+(macro51.gr-.5)*28.;
      // The broad alluvial fan stays visible from the first valley ring.
      // Near rock faces use the altitude-dependent projection to prevent
      // stretch. The second tap includes the colour of the smaller stones.
      vec3 fan54=vec3(.27,.247,.213);
      if(foot54<.995){
        fan54=surface49(ladakh54,vec2(0.),pan54/266.,step54/266.);
      }
      vec3 cliff54=vec3(.223,.204,.174);
      if(foot54>.005){
        cliff54=surface49(ladakh54,vec2(0.,1.),rock54/157.,step54/157.);
      }
      vec3 bed54=mix(fan54,cliff54,foot54);
      float broad54=clamp((mono49(bed54)-mix(.255,.205,foot54))*2.45,-.39,.39);
      float close54=1.-smoothstep(4.,20.,step54);
      float chips54=0.;
      if(close54>0.){
        vec2 small54=mat2(.67,-.742,.742,.67)*uv51+vec2(.56,.37)*arcSurface.y
                     +(bankRough-.5)*6.+(edgeWarp-.5)*17.;
        vec3 scree54=surface49(ladakh54,vec2(1.),small54/38.,step54/38.);
        chips54=clamp(2.65*(mono49(scree54)-.225),-.34,.36)*close54;
      }
      // Retain the drainage and field boundaries in the actual Sentinel
      // composite. Tame clipped pale rock before adding directional light.
      vec3 land54=fieldAlbedo37*mix(.88,.46,smoothstep(.27,.90,tone54));
      vec3 loose54=mix(vec3(.30,.231,.174),vec3(.191,.148,.128),foot54);
      loose54=mix(loose54,vec3(.149,.126,.112),wall54);
      land54=mix(land54,loose54,.22+.26*foot54);
      land54*=1.+clamp(finish49*(broad54*.86+chips54*.63)+.34*uplift,-.50,.52);
      vec3 key54=axis51-vec3(0.,1.,0.);
      float daylight54=dot(key54,sunDir49);
      float frost54=smoothstep(4910.,5100.,alt51+150.*grit54+98.*broad54-375.*grade51);
      land54=mix(land54,vec3(.66,.72,.78)*(.93+chips54),frost54);
      land54*=clamp(1.+daylight54*sunPower49*.80,.47,1.28);
      land54*=mix(vec3(1.),vec3(.80,.88,1.06),clamp(-daylight54,0.,1.)*sunPower49);
      float rows54=0.;
      if(live54>.001){
        vec3 crop54=surface49(ladakh54,vec2(1.,0.),uv51/54.,step54/54.);
        rows54=clamp((mono49(crop54)-.13)*3.65,-.38,.47);
        vec3 plot54=mix(fieldAlbedo37,vec3(.106,.146,.040),.36);
        land54=mix(land54,plot54*(1.+rows54*close54),live54);
      }
      float natural54=soil51*(1.-paving38)*(.23+.77*offRunway);
      material51=mix(material51,land54*contact54,natural54);
      heightE42=natural54*finish49*close54*mix(
        (.13+wall54*.79)*broad54+.093*chips54,.033*rows54,live54);
    }
`
