// Mapped airports already supply colour, field boundaries and roof placement.
// Use these once. Decode the surface reinforcement appropriate to the pixel
// instead of evaluating a second reconstruction of each land cover type.
// Retain the engine lighting, moving cloud shadows, normal perturbation,
// city lighting, runway markings and the existing tidal reflection pass.
import {ladakhSoil54} from './ladakh54.js'
const head51 = `
    #include <color_fragment>
    vec2 st = arcSurface.xz;
    float subpixel = max(.008,length(fwidth(st)));
    vec3 axis51 = normalize(arcAxis);
    float alt51 = arcSurface.y+arcParams.x;
    float grade51 = length(axis51.xz);
    float weathering = .64*(edgeWarp.r-.5)+.48*(bankRough.g-.5);
    vec2 stoneUV51 = mat2(.81,.586,-.586,.81)*st+alt51*vec2(.45,.78);
    vec3 macro51 = texture2D(arcRelief,stoneUV51*.00076+.031*edgeWarp).rgb;
    float uplift = macro51.r-.46;
    float elevation51 = alt51+390.*weathering+340.*uplift;
    float rock51 = max(smoothstep(.097,.49,grade51),
      smoothstep(arcClimate.y-600.,arcClimate.y+110.,elevation51));
    float grass51 = smoothstep(.009,.08,fieldAlbedo37.g-fieldAlbedo37.b);
    float clear51 = 1.-max(max(taxi,artery),roadside);
    float soil51 = clear51*(1.-.84*cityMask)*(1.-river);
    float dry51 = clamp(groundClimate44.x*.53+.47+.24*weathering-.4*grass51,0.,1.);
    vec3 material51 = diffuseColor.rgb;
    // Fine detail only where the screen footprint resolves it. Sample
    // explicit mips inside divergent branches, including the panel gutters.
    float heightE42=0.,strengthE42=1.;
    vec2 uv51 = mat2(.95,-.312,.312,.95)*st;
    vec2 grassUV51 = (uv51+2.3*bankRough+.18*macro51.gr)/42.;
    vec2 dx51 = dFdx(uv51)/42., dy51 = dFdy(uv51)/42.;
`
const soil51 = `
    if (soil51>.002) {
      float contact51 = 1.-.74*occlusion;
      float eroded51 = smoothstep(.02,.8,rock51);
      float stone51 = 0.;
      if(rock51>.01) {
        vec3 bed51 = surface49(arcMoraine,vec2(0.),(stoneUV51+41.*edgeWarp)/451.,subpixel/451.);
        vec3 talus51 = surface49(arcMoraine,vec2(0.),(uv51+alt51*vec2(.46,.2)+6.*macro51.gr)/103.,subpixel/103.);
        float fissure51 = .5+.5*cos(.181*(alt51+.045*st.x+.032*st.y+24.*uplift+38.*weathering));
        float seam51 = pow(fissure51,8.)*(1.-smoothstep(3.,21.,subpixel));
        stone51 = clamp((mono49(bed51)-.1665)*2.7+(mono49(talus51)-.1665)*1.9,-.53,.57)*finish49;
        float gully51 = dot(macro51.gb-.5,sunDir49.xz);
        float cut51 = clamp(1.+stone51+.83*uplift-.25*seam51+.72*gully51,.39,1.64);
        vec3 shale51=mix(vec3(.136,.132,.124),vec3(.226,.153,.096),dry51);
        float key51 = dot(axis51,sunDir49)-sunDir49.y;
        vec3 rockColour51 = mix(material51,shale51*contact51,.62*offRunway);
        float white51 = smoothstep(-90.,132.,elevation51-arcClimate.x-530.*grade51+306.*stone51);
        white51*=1.-smoothstep(.4,.78,grade51);
        vec3 snow51 = mix(vec3(.34,.49,.71),vec3(.85,.896,.945),smoothstep(-.38,.18,key51+stone51));
        rockColour51 = mix(rockColour51*cut51,snow51*(.94+.32*stone51),white51);
        rockColour51*=clamp(1.+.79*sunPower49*key51,.51,1.29);
        material51=mix(material51,rockColour51,soil51*eroded51);
        heightE42=soil51*eroded51*(.67*stone51-.14*seam51);
      }
      if (eroded51<.99 && subpixel<22.) {
        float fine51 = 1.-smoothstep(.6,4.,subpixel);
        float blade51=0.;
        if(fine51>0.) {
          vec3 sod51=textureGrad(arcGrass,grassUV51,dx51,dy51).rgb;
          blade51=clamp((sod51.g-.48)*1.08+(sod51.b-.5)*.42,-.36,.43)*arcGrassReady;
        }
        float close51 = (1.-smoothstep(6.,22.,subpixel))*(1.-eroded51)*soil51;
        vec3 soilColour51=material51;
        float detail51=blade51*fine51;
        // Aerial colour stays tied to the original field. The blade and
        // shrub clusters use metres, independent of screen or airport size.
        // Warp the repeat by the underlying contour, never by camera position.
        float canopy53=smoothstep(.45,.83,classes.a);
        float live53=max(grass51,canopy53);
        float green53=0.;
        float field53=amount53*(1.-paving38)*(1.-smoothstep(1.55,6.8,subpixel));
        float gravel53=0.;
        if(field53<1. && finish49>.001){
          vec3 dirt51=surface49(arcMoraine,vec2(1.,0.),(uv51+9.*bankRough)/58.,subpixel/58.);
          gravel53=clamp((mono49(dirt51)-.1813)*2.65,-.31,.33);
        }
        if(field53>0.){
          vec2 grass53=uv51+(bankRough-.5)*9.3+(macro51.rg-.5)*21.+(edgeWarp-.5)*38.;
          vec3 turf53=patch53(grass53/54.,vec2(0.),subpixel/54.);
          float fiber53=clamp((mono49(turf53)-.125)*3.47,-.43,.43);
          green53=clamp((turf53.g-turf53.r)*6.,-.38,.44);
          gravel53=mix(gravel53,fiber53,field53);
        }
        detail51+=gravel53*finish49;
        #ifdef FA_GROUND45
        if(ready45>.5){
          float field51=step(.44,agri);
          vec2 plot51=mix(vec2(0.,0.),vec2(1.,0.),field51);
          vec3 parcel51=surface49(faFringe26,plot51,(uv51+18.*edgeWarp)/167.,subpixel/167.);
          detail51+=clamp((mono49(parcel51)-mix(.179,.146,field51))*2.3,-.33,.34);
        }
        #endif
        float mow51=(1.-offRunway)*grass51*(1.-smoothstep(.87,3.3,subpixel));
        if(mow51>0.)detail51+=.081*sin(.43*st.x+.74*sin(st.y*.013)+1.6*bankRough.r)*mow51;
        // Reduce the footprint of 10 m white roof pixels spilling onto grass.
        float bleed51=neutral38*smoothstep(.24,.56,max38)*(1.-paving38);
        soilColour51=mix(soilColour51,vec3(.16,.127,.09)*contact51,.58*bleed51);
        vec3 pasture51=mix(vec3(.103,.157,.053),vec3(.195,.146,.063),dry51);
        soilColour51=mix(soilColour51,pasture51*contact51,.21*grass51*(1.-paving38));
        float irrigated53=field53*live53;
        soilColour51*=1.+vec3(-.47,.66,-.61)*green53*irrigated53;
        soilColour51*=1.-.19*canopy53*field53;
        material51=mix(material51,soilColour51*(1.+clamp(detail51,-.45,.53)),close51);
        heightE42+=.055*close51*fine51*detail51;
      }
    }
`
const water51 = `
    float channel = classes.r*(1.-max(taxi,artery));
    float shore51=clamp(fwidth(classes.r)/max(.05,subpixel),.036,.096);
    float inset49=(channel-.355)/shore51+1.21*(bankRough.g-.5);
    float wetEdge49=smoothstep(-.73,5.8,inset49);
    float waterBand=smoothstep(-.91,.94,inset49)*smoothstep(.65,.98,diffuseColor.a);
    mat2 flowAxis=mat2(.97,.24,-.24,.97);
    vec2 current51=flowAxis*st;
    #ifdef FA_FLOW51
      current51-=flowAxis*(tide49.xy*tide49.z);
    #endif
    // Explicit gradients outside the branch preserve the same mip and
    // shore filtering while dry pixels do no wave or reflection work.
    vec2 flowUV52=current51*vec2(.0035,.0095)+.024*bankRough;
    vec2 flowDX52=dFdx(flowUV52),flowDY52=dFdy(flowUV52);
    vec3 ripples=vec3(.5);
    if(waterBand>0.){
      ripples=textureGrad(arcGrain,flowUV52,flowDX52,flowDY52).rgb;
    vec3 stream51=mix(vec3(.09,.184,.149),vec3(.019,.074,.09),smoothstep(.36,.75,channel));
    stream51=mix(stream51,vec3(.075,.088,.053),.51*dry51);
    vec3 margin51=vec3(.113,.096,.067)*(.7+.82*bankRough.r);
    material51=mix(material51,mix(margin51,stream51*(.8+.4*ripples.r),wetEdge49),waterBand);
    }
    material51*=cloud50(arcSurface.xyz);
    material51*=vec3(1.)-shadeAt49*sunPower49*vec3(1.,.92,.77);
    diffuseColor.rgb=clamp(material51,.0001,1.);
`
export const mappedDetail51=head51+soil51+water51
export const mappedLeh54=head51+ladakhSoil54+water51
