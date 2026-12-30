// Final Arc's fleet. Coordinates below are aircraft stations (metres)
// and arc lengths around the pressure shell. No remote image or font needed.
export const hudsonInk42 = { navy: 0x082749, aqua: 0x15cfcb, pearl: 0xe7f2f6 }
export function hudsonSize42(
  shortSide = Math.min(globalThis.innerWidth || 1440,globalThis.innerHeight || 900),
  touch = globalThis.matchMedia?.('(pointer: coarse)')?.matches,
  memory = globalThis.navigator?.deviceMemory ?? 8
){
  const width = memory <= 2 ? 1024 : touch || shortSide < 540 || memory <= 4 ? 2048 : 4096
  return [width,width*43/128]
}

const liveries42={
  hudson:{...hudsonInk42,name:'River Pearl',upper:'#144c73',lower:'#06162e',highlight:'#91f7eb',
    title:'H U D S O N',line:'R I V E R   E D I T I O N',reg:'FA  042',code:'ARC 320'},
  passenger:{navy:0x102849,aqua:0xfa5023,pearl:0xf6f7f9,name:'Solstice',upper:'#355783',lower:'#081528',
    highlight:'#ffd16a',title:'A R C   3 2 0',line:'S O L S T I C E',reg:'FA  320',code:'ARC 320'},
  regional:{navy:0x073846,aqua:0x00bb9f,pearl:0xe9f8f7,name:'Verdant',upper:'#16717c',lower:'#032635',
    highlight:'#c6fa89',title:'K I T E   9 0',line:'R E G I O N A L',reg:'FA  090',code:'KITE 90'},
  cargo:{navy:0x312254,aqua:0xffae16,pearl:0xe1e7f1,name:'Vector Freight',upper:'#694d91',lower:'#180f30',
    highlight:'#ffe5a2',title:'A T L A S   7 6 F',line:'H E A V Y   L I F T',reg:'FA  076',code:'ATLAS 76F'},
}
const hex42=n=>'#'+n.toString(16).padStart(6,'0')

// A single atlas for the player. A 4K sheet budgets 1376 rows for the
// fuselage and the remaining 672 for the two faces of the swept fin.
export function fleetPaint42(profile,c,preset='auto',
  memory=globalThis.navigator?.deviceMemory??8,
  touch=!!globalThis.matchMedia?.('(pointer: coarse)')?.matches,
  short=Math.min(globalThis.innerWidth||1280,globalThis.innerHeight||720)){
  const kind=c.hudson?'hudson':profile.role==='Cargo'?'cargo':profile.role==='Regional'?'regional':'passenger'
  const high=['high','cinema','uhd','balanced'].includes(preset)
  const width=memory<=2||preset==='eco'?1024:
    high&&memory>4?4096:hudsonSize42(short,touch,memory)[0]
  return {...liveries42[kind],kind,width,height:width/2,bodyHeight:width*43/128}
}

export function riverSkin42(ctx,w,h,kit=liveries42.hudson){
  // Reflect the text about each side's station zero, but never the seams.
  const xScale=w/38.3, yScale=h*.496/(Math.PI*2)
  const navy=hex42(kit.navy),aqua=hex42(kit.aqua),ice=kit.highlight,pearl='#f0f8ff'
  const cargo=kit.kind==='cargo',regional=kit.kind==='regional',sunset=kit.kind==='passenger'
  function gradient(top,bottom,...stops){
    const g=ctx.createLinearGradient(0,top,0,bottom)
    for(const [t,c] of stops)g.addColorStop(t,c)
    return g
  }
  function box(x,y,width,height,fill,rad=0,line=null,lw=.01){
    ctx.fillStyle=fill
    if(!rad)ctx.fillRect(x,y,width,height)
    else{
      ctx.beginPath()
      ctx.roundRect(x,y,width,height,rad)
      ctx.fill()
      if(line){ctx.strokeStyle=line;ctx.lineWidth=lw;ctx.stroke()}
    }
  }
  for(const side of [-1,1]){
    ctx.save()
    ctx.translate(xScale*20,h*(side<0?.25:.75))
    ctx.scale(xScale,yScale)
    ctx.beginPath();ctx.rect(-20,-3.18,38.3,6.36);ctx.clip()
    function type(str,x,y,size,col,weight='bold',slope=0,stretch=1){
      ctx.save()
      ctx.translate(x,y)
      ctx.scale(-side*size*.01*stretch,size*.01)
      ctx.transform(1,0,-slope,1,0,0)
      ctx.textAlign='center'
      ctx.font=weight+' 100px Arial, sans-serif'
      ctx.fillStyle=col
      ctx.fillText(str,0,0)
      ctx.restore()
    }
    const paint=gradient(-3.17,3.17,
      [0,'#ffffff'],[.15,'#f7fcfd'],[.36,'#eef5fa'],[.53,'#dae8f1'],[1,'#97b4ca'])
    box(-20,-3.18,38.3,6.36,paint)
    // Swept-up waterlines. Keep the two halves precisely aligned under the keel.
    const enamel=gradient(-3,3,[0,kit.upper],[.52,navy],[1,kit.lower])
    const tide=gradient(-3,2,[0,kit.highlight],[.42,aqua],[1,aqua])
    const ribbons=cargo?[[-.31,aqua],[-.13,pearl],[-.095,navy],[0,enamel]]:
      sunset?[[-.49,aqua],[-.44,pearl],[-.37,tide],[-.061,ice],[0,enamel]]:
      regional?[[-.74,tide],[-.33,ice],[-.25,pearl],[-.18,aqua],[0,enamel]]:
      [[-.35,kit.upper],[-.31,pearl],[-.245,tide],[-.048,ice],[0,enamel]]
    for(const [dz,color] of ribbons){
      ctx.save()
      ctx.translate(0,dz)
      ctx.beginPath()
      ctx.moveTo(-19.83,4.36)
      if(cargo){
        ctx.bezierCurveTo(-17.2,1.19,-15,.94,-11,.94)
        ctx.lineTo(8.62,.94);ctx.lineTo(12.41,-2.85);ctx.lineTo(13.6,-3.85)
      }else if(regional){
        ctx.bezierCurveTo(-19,1.72,-13.4,1.41,-5,1.85)
        ctx.bezierCurveTo(9,2.81,9.35,-.09,15.28,-4.13)
      }else if(sunset){
        ctx.bezierCurveTo(-18.48,1.85,-12,1.06,-3,1.09)
        ctx.bezierCurveTo(7.4,1.1,12.85,1.46,16.64,-4.17)
      }else{
        ctx.bezierCurveTo(-18.9,1.03,-12.3,.96,-2.2,1.22)
        ctx.bezierCurveTo(6.6,1.48,9.71,.86,16.24,-3.9)
      }
      ctx.lineTo(18.31,-3.9);ctx.lineTo(18.31,4.5);ctx.lineTo(-20,4.5)
      ctx.closePath()
      ctx.fillStyle=color;ctx.fill();ctx.restore()
    }
    // Satin window band, tapered at the first and last rows.
    if(!cargo){
      box(-13.7,-.571,20.16,.502,'#5c7a93',.232)
      box(-13.66,-.54,20.08,.44,regional?navy:'#27455e',.215)
      box(-13.38,-.603,19.47,.018,aqua)
    }
    // Alclad frame laps, doublers, counter-sunk fasteners. Dashed round
    // strokes batch each row of heads; no geometry or per-frame CPU work.
    function row(x,y,x1,y1,color,weight,dash=[]){
      ctx.beginPath();ctx.setLineDash(dash)
      ctx.moveTo(x,y);ctx.lineTo(x1,y1)
      ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.stroke()
    }
    ctx.lineCap='round'
    for(let i=0;i<61;i++){
      const z=-18.95+i*.61
      const joint=i%4===0
      const cadence=joint ? .032 : .022
      row(z,-3.16,z,3.16,joint?'#07111f4f':'#07111f25',joint?.014:.008)
      row(z+.015,-3.16,z+.015,3.16,'#ffffff58',.009)
      if(w>=2048||joint){
        row(z-cadence,-3.11,z-cadence,3.11,'#13243879',.018,[.002,.076])
        row(z-cadence+.004,-3.1,z-cadence+.004,3.11,'#f9ffff85',.01,[.002,.076])
      }
    }
    for(const y of [-2.46,-1.81,-.72,.12,.73,1.91,2.54]){
      row(-19.2,y,17.74,y,'#142e474b',.014)
      row(-19.2,y+.014,17.74,y+.014,'#ffffff59',.01)
      row(-19.2,y+.038,17.74,y+.038,'#5e768b96',.017,[.002,.076])
    }
    ctx.setLineDash([]);ctx.lineCap='butt'
    for(const z of [-19.15,-16.3,7.95,15.5,17.45]){
      box(z,-3.18,.017,6.36,'#0b19308a')
      box(z+.02,-3.18,.014,6.36,'#ffffff86')
    }
    // Radome stencil and static ports, then the cargo holds on starboard.
    box(-17.8,.11,.31,.041,'#526675')
    box(-17.8,.22,.31,.03,'#526675')
    box(-16.46,-.18,.29,.19,'#a3b5c1',.032,'#6c8297')
    box(-16.41,-.12,.18,.05,navy,.02)
    if(side===1){
      for(const z of [-12.47,4.26]){
        box(z,.71,2.31,1.58,'#29425909',.195,'#b6cada',.045)
        box(z,.71,2.31,1.58,'#29425909',.195,'#112c45',.019)
        box(z+.87,1.78,.55,.24,'#495e74',.046,'#7498ae',.029)
        box(z+1,1.86,.29,.06,pearl,.014)
        for(let i=0;i<5;i++)box(z+.21+i*.39,.696,.18,.043,'#8097a8')
      }
    }
    // Lettering is deliberately clear of cockpit glass, portals and exits.
    if(cargo){
      // The freighter has one crew door, a large main-deck cargo hatch on
      // port, a closure rail, pallet latches and no passenger windows.
      if(side<0){
        box(-13.06,-1.96,3.62,2.54,'#e3eaf0',.176,'#586677',.042)
        box(-13,-1.9,3.5,2.42,'#f3f8fd',.15,'#a0b1bf',.017)
        for(let i=0;i<9;i++){
          box(-12.89+i*.385,-1.99,.2,.069,'#546d83')
          box(-12.89+i*.385,.396,.201,.068,navy)
        }
        box(-12.79,.16,3.06,.064,aqua)
        type('MAIN DECK',-11.24,-.81,.24,navy)
        type('CARGO ACCESS',-11.24,-.57,.16,navy)
      }
      type('FINAL ARC',-4.41,-.54,1.42,navy,'900',.14,1.13)
      type('C A R G O',-4.51,.26,.63,navy,'900',.16,1.22)
      for(let i=0;i<3;i++)box(.98+i*.26,-1.58,.161,1.76,aqua)
    }else{
      type('FINAL ARC',-9.35,-.85,regional ? 1.06 : sunset ? 1.13 : 1.19,navy,'900',regional ? .06 : .17,sunset ? 1.045 : 1.11)
      if(sunset)for(let i=0;i<3;i++)box(-5.42+i*.163,-1.61,.102,.711,i===0?navy:aqua)
    }
    type(kit.title,3.98,-.893,.419,navy,'bold',.08,1.07)
    type(kit.line,3.98,-1.405,.175,kit.upper)
    type(kit.reg,8.9,-.288,.333,navy,'bold',.075)
    type(kit.code,-15.85,.42,.17,navy)
    type(kit.kind==='hudson'?'HUDSON':kit.name.toUpperCase(),-8.95,2.024,.28,pearl,'bold',.12,1.31)
    for(const z of cargo?[-14.28]:[-14.28,-4.15,-2.86,7.13]){
      const exit=z>-5&&z<0
      const w=exit?.638:.942, h=exit?1.172:1.932, x=z-w/2, y=-1.16
      box(x-.041,y-.041,w+.082,h+.082,'#eff8fc',.153,'#7294ac',.016)
      box(x,y,w,h,paint,.123,'#19344b',.033)
      box(z-.134,-.489,.268,.358,'#e8f1f8',.11,'#607890',.025)
      box(z-.103,-.454,.206,.285,'#092e45',.086)
      box(z-.086,-.433,.169,.083,'#72acc4',.04)
      box(z-.151,-1.008,.302,.129,'#c72d24',.017)
      type('EXIT',z,-.905,.109,'white')
      if(!exit){
        box(z-.18,.11,.39,.124,'#acbac7',.051,'#608099')
        box(z-.101,.144,.23,.042,'#334d5f')
        box(x+.113,.586,w-.226,.043,'#425875')
        for(const y of [-.809,.375])box(x+.91,y,.162,.077,'#94aabc',.027,'#617991')
      }
    }
    // A thin navigation motif beside the fleet number.
    for(let i=0;i<6;i++)box(8.15+i*.119,-.79-i*.031,.074,.093+i*.031,i===0?navy:aqua)
    for(const [z,y] of [[10.3,1.78],[13,.348],[14.36,-.6]]){
      box(z,y,.85,.37,'#07183277',.077,'#a8bccc',.018)
      for(let i=0;i<7;i++)box(z+.087+i*.098,y+.08,.037,.226,'#8398ac')
    }
    ctx.restore()
  }
}

// Keep the scene's actual prefiltered sky, directional lights and aircraft
// shadow pass. The pearl response reuses the standard BRDF's reflected sky.
export function pearl42(material, body, width=4096, kind='hudson',finish=1){
  // The sun's specular lobe, environment Fresnel and shadowed clear layer
  // are evaluated by the engine's physical BRDF. Pigmented paint is a
  // dielectric even when the substrate below it is aluminium.
  if(material.isMeshPhysicalMaterial){
    material.clearcoat=(body ? .62 : .48)*Math.min(1.42,.39+.61*finish)
    material.clearcoatRoughness=(body ? .185 : .22)*(.64+.36*(2-finish))
    material.ior=body?1.49:1.51
    material.specularIntensity=body ? .78 : .86
  }
  const riverReturn=kind==='hudson' && width>=4096
  const cargoShell=kind==='cargo' && body
  const coat=material.onBeforeCompile
  const key=material.customProgramCacheKey()
  material.name=liveries42[kind].name+(body?' • pressure shell':' • airfoil and alloy')
  material.customProgramCacheKey=()=>key+(body?':pearlPBR42':':metalPBR42')+(riverReturn?':mirror':'')+(cargoShell?':freight':'')
  material.onBeforeCompile=function(shader,renderer){
    coat.call(this,shader,renderer)
    shader.vertexShader='varying vec3 station42,axis42;\n'+shader.vertexShader.replace(
      '#include <project_vertex>','station42=transformed;axis42=normalize(normalMatrix[2]);\n#include <project_vertex>')
    shader.uniforms??={}
    shader.uniforms.airCoat49={value:finish}
    shader.fragmentShader='uniform float airCoat49;\n'+(cargoShell?'#define FREIGHT42\n':'')+'varying vec3 station42,axis42;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+(body?finish42:alloy42))
      .replace('#include <clearcoat_normal_fragment_maps>',
        '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nclearcoatNormal=normalize(mix(clearcoatNormal,normal,.61));\n#endif')
      .replace('#include <lights_physical_fragment>',(body?'':reveal42)+'#include <lights_physical_fragment>\n'+clearFilm42)
      .replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+(riverReturn?waterReturn42:'')+contact42)
      .replace('#include <opaque_fragment>',iridescence42+(body?'':glass42)+'\n#include <opaque_fragment>')
  }
  return material
}

const finish42=`
   // Longitudinal oil-canning and tiny counter-sunk joints. Fade the normal
   // perturbations when the projected station interval drops below 4 pixels.
   float grain42=dot(diffuseColor.rgb,vec3(.21,.72,.07));
   float stationFade42=1.-smoothstep(.045,.23,fwidth(station42.z));
   vec2 rivet42=clamp(vec2(dFdx(grain42),dFdy(grain42)),vec2(-.17),vec2(.17));
   float hoop42=sin((station42.z+18.95)*10.3003);
   normal=normalize(normal+stationFade42*(vec3(rivet42*.14,0.)+
      axis42*(hoop42*.012)));
   float pearlMask42=smoothstep(.11,.54,grain42);
   float joint42=stationFade42*length(rivet42);
   roughnessFactor=clamp(.242+.071*pearlMask42+.014*stationFade42*hoop42+.16*joint42,.2,.36);
   // Light grazes the sealed pressure shell. Dark service joints and
   // windows keep their own response even on the lighter mobile BRDF.
   roughnessFactor=clamp(roughnessFactor+.029-.062*airCoat49*pearlMask42,.168,.44);
   metalnessFactor=.023;
   float coatMask42=.82+.18*pearlMask42-.27*joint42;
   // Soft contact occlusion under the wing fillet and stabiliser root.
   vec2 root42=(station42.yz-vec2(2.96,-.52))/vec2(.72,5.52);
   vec2 tail42=(station42.yz-vec2(5.02,13.61))/vec2(.49,2.39);
   float wrap42=min(dot(root42,root42),dot(tail42,tail42));
   float wingAO42=mix(.5,1.,smoothstep(.18,1.84,wrap42));
   #ifndef FREIGHT42
   // Shadow under the gaskets wraps along the cabin band.
   float sash42=(1.-smoothstep(.20,.31,abs(station42.y-4.33)))*
       (1.-smoothstep(9.7,10.24,abs(station42.z+3.62)));
   wingAO42*=1.-.28*sash42;
   roughnessFactor+=.043*sash42;
   #endif
   vec2 dorsal42=(station42.xy-vec2(0.,5.96))/vec2(.63,.59);
   float dorsalFoot42=(1.-smoothstep(.6,1.95,abs(station42.z-2.)));
   wingAO42*=1.-.38*dorsalFoot42*(1.-smoothstep(.07,1.1,dot(dorsal42,dorsal42)));
`

const alloy42=`
   // Riveted inspection panels on the swept wing. Distance to the projected
   // station interval prevents aliasing when seen edge-on from chase view.
   float span42=abs(station42.x);
   float chord42=(station42.z+5.70-.565*span42)/max(.91,7.85-.373*span42);
   vec2 panel42=vec2(span42/.915,chord42*6.);
   vec2 derivative42=max(fwidth(panel42),vec2(.00001));
   float scale42=1.-smoothstep(.18,1.,max(derivative42.x,derivative42.y));
   float edge42=abs(fract(panel42.x+.5)-.5);
   float slot42=1.-smoothstep(.003,.007+derivative42.x*.75,edge42);
   float dot42=abs(fract(panel42.y*8.)-.5);
   float pin42=(1.-smoothstep(.05,.12+derivative42.y*3.,dot42))*
      (1.-smoothstep(.007,.019+derivative42.x*.4,abs(edge42-.036)));
   if(span42>2.71&&span42<17.38&&chord42>.07&&chord42<.69&&station42.y>2.83+span42*.095){
     diffuseColor.rgb*=1.-(.22*slot42+.34*pin42)*scale42;
     roughnessFactor+=.09*slot42*scale42;
   }
   // Pressed rib stations on the vertical fin follow its changing chord.
   float rib42=(station42.y-5.24)/.78;
   float width42=max(.012,fwidth(rib42));
   float seam42=abs(fract(rib42+.5)-.5);
   if(station42.z>8.6&&station42.y>6.1&&span42<.42){
     float joint42=(1.-smoothstep(.004,.008+.55*width42,seam42))*(1.-smoothstep(.06,.43,width42));
     diffuseColor.rgb*=mix(.91,1.14,clamp((station42.y-6.1)*.17,0.,1.))-.23*joint42;
     roughnessFactor+=.12*joint42;
   }
   float enamel42=1.-smoothstep(.31,.37,arcFinish.x);
   float glassMask42=1.-smoothstep(.096,.113,arcFinish.x);
   float litPane42=step(.2,arcFinish.z);
   float aluminium42=smoothstep(.51,.66,arcFinish.y);
   float coatMask42=enamel42*(1.-aluminium42)*(1.-glassMask42)*(1.-litPane42);
   float pearlMask42=coatMask42;
   // Bare and polished lips, tinted glazing, and the dielectric enamel
   // meet within a single draw. Keep painted aluminium separate from metal.
   metalnessFactor=mix(metalnessFactor,.026,coatMask42);
   metalnessFactor=mix(metalnessFactor,.92,aluminium42);
   metalnessFactor=mix(metalnessFactor,.025,glassMask42);
   roughnessFactor+=.04*aluminium42*slot42*scale42;
   // Local part occlusion at nacelle hangers, wing roots and core outlets.
   vec2 pylon42=(vec2(span42,station42.y)-vec2(5.78,3.11))/vec2(1.14,.98);
   float wingAO42=1.-.34*(1.-smoothstep(.07,1.38,dot(pylon42,pylon42)))*
     (1.-smoothstep(1.22,3.,abs(station42.z+3.1)));
   wingAO42*=1.-.22*(1.-smoothstep(1.91,3.4,span42))*
     (1.-smoothstep(.34,.9,abs(station42.y-3.01)))*
     (1.-smoothstep(3.2,5.42,abs(station42.z)));
   float radial42=length(vec2(span42-5.78,station42.y-1.96));
   wingAO42*=1.-.57*(1.-smoothstep(.91,1.18,radial42))*
     (1.-smoothstep(.23,.75,abs(station42.z+2.13)));
`

// Window surrounds sit above the seal on the actual fuselage. Modulate
// only the passenger light, never the landing lamps or navigation lights.
const reveal42=`
   if(station42.y>4.13 && station42.y<4.54 && span42>1.89 && span42<2.1 &&
      station42.z>-13.53 && station42.z<6.31 && (litPane42>.5||glassMask42>.5)){
     float index42=(station42.z+13.36)/.59;
     float seat42=floor(index42+.5);
     vec2 uv42=vec2((index42-seat42)*4.68,(station42.y-4.33)*5.57);
     float oval42=dot(uv42,uv42);
     float shade42=fract(seat42*.381966+sign(station42.x)*.283);
     float blind42=smoothstep(.28+shade42,.43+shade42,uv42.y);
     float reveal42=1.-.75*smoothstep(.53,1.06,oval42);
     float lamp42=(.65+.29*shade42)*(1.-.77*blind42)*reveal42;
     totalEmissiveRadiance*=vec3(1.03,.96,.86)*lamp42;
     diffuseColor.rgb*=mix(.26,.7,reveal42)*(1.-.45*blind42);
     wingAO42*=.53+.47*reveal42;
   }
`

const clearFilm42=`
 #ifdef USE_CLEARCOAT
   material.clearcoat*=coatMask42;
 #endif
`

// The default IBL probe has a neutral ground hemisphere. At low levels the
// river reflects a blurred slice of the live sky back onto the underside.
// Use a second probe lookup only on desktops and only for downward rays.
const waterReturn42=`
 #ifdef USE_ENVMAP
   vec3 eye42=normalize(vViewPosition);
   vec3 up42=viewMatrix[1].xyz;
   vec3 ray42=reflect(-eye42,normal);
   float down42=-dot(ray42,up42);
   float alt42=cameraPosition.y-dot(vViewPosition,up42);
   if(down42>.025 && alt42<143.){
     vec3 bounced42=normalize(reflect(ray42,up42)+eye42+.00001*up42);
     vec3 water42=getIBLRadiance(eye42,bounced42,clamp(.26+roughnessFactor,.32,.82));
     float crossing42=smoothstep(.025,.26,down42)*(1.-smoothstep(19.,143.,alt42));
     float waterFresnel42=.025+.82*pow(1.-min(1.,down42),5.);
     vec3 bounce42=water42*vec3(.52,.74,.92)*crossing42*waterFresnel42;
     reflectedLight.indirectSpecular+=bounce42*mix(vec3(.065),diffuseColor.rgb,metalnessFactor);
   }
 #endif
`

// Keep light from the sun on the renderer's actual shadow map. Crevices
// reduce the ambient and specular return only, leaving lamps independent.
const contact42=`
   reflectedLight.indirectDiffuse*=wingAO42;
   reflectedLight.indirectSpecular*=computeSpecularOcclusion(
     saturate(dot(geometryNormal,geometryViewDir)),wingAO42,material.roughness);
 #ifdef USE_CLEARCOAT
   clearcoatSpecularIndirect*=wingAO42;
 #endif
`

const glass42=`
 #ifdef USE_ENVMAP
   // The low-roughness cabin and cockpit panes catch a sharper reflection
   // than the painted pressure shell; the flight deck has a blue-green tint.
   if(arcFinish.x<.10 || (litPane42>.5 && station42.y>4.13)){
     vec3 reflected42=getIBLRadiance(normalize(vViewPosition),normal,.067);
     vec3 film42=mix(vec3(.38,.68,.89),vec3(.64,.95,1.),rim42);
     float canopy42=1.-smoothstep(-16.6,-16.4,station42.z);
     // A blue anti-reflective coating retains stronger highlights on a
     // grazing view while a near-normal view sees the dimmer cabin.
     float glazing42=.069+.14*canopy42+.32*rim42;
     outgoingLight=mix(outgoingLight,reflected42*film42,glazing42);
   }
 #endif
`

const iridescence42=`
   // A grazing angle shifts from silver to turquoise. The contribution is
   // scaled by incoming light, so it cannot create its own glow at night.
   float view42=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
   float rim42=view42*view42;
   vec3 pearl42=mix(vec3(1.06,1.015,.98),vec3(.73,1.12,1.27),rim42);
   outgoingLight+=totalSpecular*(pearl42-1.)*.31*rim42*pearlMask42;
   outgoingLight+=totalDiffuse*vec3(-.042,.017,.051)*rim42*pearlMask42;
`

// These fittings are folded into the existing static mesh. Only flap,
// elevator and rudder surfaces need their pre-existing separate draws.
export function riverWing42(s,at,skin,steel,kit=hudsonInk42){
  const {navy,aqua,pearl}=kit
  const p=(x,t)=>at(x,t,.04-.03*t)
  for(const [x0,x1,col] of [[15.80,15.86,navy],[15.96,16.13,aqua],[16.16,17.44,navy]]){
    skin(col,p(x0+.22,.067),p(Math.min(17.44,x1+.22),.067),p(x1,.61),p(x0,.61))
  }
  // Three-sided wingtip sail with a rolled leading edge. Its inboard and
  // outboard panels narrow differently, giving chase view a visible silhouette.
  // Distinct wingtip silhouettes within the fleet's existing clearance box.
  const regional=kit.kind==='regional',cargo=kit.kind==='cargo'
  const tip=regional?6.41:cargo?6.83:7.2
  const reach=regional?.72:cargo?.99:.87
  const sweep=regional?5.41:cargo?6.39:5.7
  function sail(h,t,d){
    const root=at(17.4,t,-.12-.056*t)
    return [
      s*(17.4+h*reach+d*(.117-.085*h)),
      root[1]*(1-h)+(tip-.015*t)*h,
      root[2]*(1-h)+(sweep+.585*t)*h,
    ]
  }
  for(const d of [-1,1]){
    for(const [a,b,col] of [[0,.54,navy],[.54,.585,pearl],[.585,.83,aqua],[.83,.95,navy],[.95,1,aqua]]){
      const aft=h=>h===0?0:h+(1-h)*.09
      skin(col,sail(a,0,d),sail(b,0,d),sail(aft(b),1,d),sail(aft(a),1,d))
    }
    skin(steel,sail(0,0,d),sail(1,0,d),sail(1,.05,d*1.07),sail(0,.05,d*1.07))
    skin(pearl,sail(.287,.115,d*1.08),sail(.488,.83,d*1.08),sail(.254,.575,d*1.08))
    skin(aqua,sail(.264,.16,d*1.08),sail(.241,.555,d*1.08),sail(.167,.489,d*1.08))
  }
  for(const t of [0,1]){
    for(const [a,b,col] of [[0,.59,navy],[.59,.85,aqua],[.85,1,pearl]])
      skin(col,sail(a,t,-1),sail(b,t,-1),sail(b,t,1),sail(a,t,1))
  }
  skin(steel,sail(1,0,-1),sail(1,0,1),sail(1,1,1),sail(1,1,-1))
  // Small stainless pressure covers follow the leading-edge slat breaks.
  for(const x of [2.85,4.8,7.72,10.79,13.87,15.89]){
    skin(0x364556,at(x,0,-.122),at(x+.026,0,-.122),at(x+.026,.064,.029),at(x,.064,.029))
  }
}

export function riverCowl42(ex,skin,shell,kit=hudsonInk42){
  // Metallic inner nozzle and a ring of dark serrated acoustic liners.
  // The exhaust stays unlit during the engine-out glide.
  const p=(a,r,z)=>[ex+Math.cos(a)*r,1.96+Math.sin(a)*r,z]
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12,b=a+.238
    skin(i%2===0?0x506273:0x394857,p(a,.745,-1.351),p(b,.745,-1.351),
      p(b,.702,-1.205),p((a+b)/2,.661,-1.129),p(a,.702,-1.205))
  }
  shell(ex,1.96,[[-2.11,1.146],[-2.078,1.124],[-2.059,1.08],[-2.132,.996]],
    [0x8395a9,0xbac9d9,0x304055])
  shell(ex,1.96,[[-3.696,1.408],[-3.655,1.406],[-3.455,1.399],[-3.431,1.398]],
    [kit.pearl,kit.aqua,kit.pearl])
  for(const d of [-1,1]){
    const a=d===1?0:Math.PI
    // Wrap the emblem around the actual cowling arc.
    skin(kit.aqua,p(a-.18*d,1.45,-5.32),p(a+.26*d,1.44,-4.46),p(a-.21*d,1.447,-4.972))
    for(const z of [-4.137,-2.932]){
      const r=z<-4?1.425:1.37
      skin(0x9eafba,p(a+.065*d,r,z),p(a+.065*d,r,z+.21),p(a+.12*d,r,z+.21),p(a+.12*d,r,z))
    }
  }
}

// A swept fairing over each pylon blends into the leading edge. Heights track
// both the engine crown and the wing camber, so there is no box through the wing.
export function riverMount42(ex,skin,radial=1){
  const rings=[
    [-4.93,.048,3.31,3.405],
    [-4.23,.217,3.08,3.556],
    [-2.98,.29,2.97,3.597],
    [-2.39,.288,2.92,3.546],
    [-1.47,.217,3.01,3.436],
    [-.52,.01,3.15,3.384]
  ]
  function facet(j,d,h){
    const [z,r,base,cap]=rings[j]
    const foot=1.96+(base-1.96)*Math.min(1,radial)
    return [ex+d*r,foot+h*(cap-foot),z]
  }
  for(const d of [-1,1]){
    for(let j=1;j<rings.length;j++){
      for(const [a,b,k,l,color] of [[0,.63,.69,1,0x566877],[.63,.83,1,.91,0x8499ab],[.83,1,.91,0,0xc9d7df]]){
        skin(color,facet(j-1,d*k,a),facet(j,d*k,a),facet(j,d*l,b),facet(j-1,d*l,b))
      }
    }
  }
}

export function riverTail42(s,skin,fin,kit=hudsonInk42){
  // A narrow brushed titanium cap and rudder hinge fasteners.
  function mark(q,amount,col){
    for(let i=0;i<4;i++){
      const a=i/4,b=a+.25
      skin(col,fin(a,q,.021),fin(b,q,.021),fin(b,q+amount,.021),fin(a,q+amount,.021))
    }
  }
  mark(.977,.016,0x93b4c8)
  // Two enamel waterlines lift toward the rudder without crossing the logo.
  if(!kit.kind || kit.kind==='hudson')for(const [offset,width,colour] of [[.11,.019,0x0daeb7],[.146,.007,0xacf3f2]]){
    const wave=(a,q)=>fin(a,offset+q+.041*a+.119*a*a*a,.024)
    for(let i=0;i<12;i++){
      const a=.057+.075*i,b=a+.075
      skin(colour,wave(a,0),wave(b,0),wave(b,width),wave(a,width))
    }
  }
  for(let i=0;i<6;i++){
    const h=.196+i*.139
    skin(0xa3bec8,fin(.957,h,.027),fin(.992,h,.027),fin(.992,h+.016,.027),fin(.957,h+.016,.027))
  }
}

export function riverApu42(shell,skin){
  shell(0,5.25,[[17.69,.357],[17.97,.267],[18.19,.218],[18.34,.205],[18.42,.192],[18.435,.153],[18.369,.139]],
   [0x273b50,0x778997,0x596973,0xbdcad4,0x41505f,0x091119])
  for(let i=0;i<10;i++){
    const port=(a,z,r)=>[Math.cos(a)*r,5.25+Math.sin(a)*r,z]
    const a=i*Math.PI/5,b=a+.34
    skin(0x111923,port(a,18.057,.251),port(b,18.057,.251),port(b,18.171,.224),port(a,18.171,.224))
  }
}

// Smooth the separate tessellated windshield pieces against a common
// pressure-shell normal. Otherwise the reflected sky shows triangle facets.
export function riverGlass42(geometry){
  geometry.computeVertexNormals()
  const {position,normal}=geometry.attributes
  for(let i=0;i<position.count;i++){
    const z=position.getZ(i)
    const x=position.getX(i),y=position.getY(i)-3.79
    const tangent=(z+16.42)*.52
    const side=Math.sign(normal.getX(i)*x+normal.getY(i)*y+normal.getZ(i)*tangent)||1
    const k=side/Math.hypot(x,y,tangent)
    normal.setXYZ(i,k*x,k*y,k*tangent)
  }
}

// The painted index spiral moves with the fan, never with the fixed inlet.
// Fan rotation still comes from the simulator in an engine-out glide.
export function riverFan42(material,kit){
  material.name=(kit && kit.kind!=='hudson' ? kit.code : 'Hudson')+' • fan and spinner'
  material.customProgramCacheKey=()=> 'hudson-turbofan42'
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 rotor42;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nrotor42=position.xy;')
    shader.fragmentShader='varying vec2 rotor42;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
       float radius42=length(rotor42);
       float phase42=atan(rotor42.y,rotor42.x)-24.*radius42;
       float spiral42=smoothstep(.88,.97,cos(phase42))*(1.-smoothstep(.211,.227,radius42));
       vec3 cap42=mix(vec3(.013,.021,.033),vec3(.91,.95,.98),spiral42);
       vec3 blade42=diffuseColor.rgb*(.27+.71*smoothstep(.27,1.19,radius42));
       blade42+=vec3(.036,.045,.058)*smoothstep(1.06,1.088,radius42);
       diffuseColor.rgb=mix(cap42,blade42,smoothstep(.306,.326,radius42));`)
  }
}

// Paint the vertical stabiliser into the two bottom panels of the same
// atlas. Drawing in aircraft coordinates preserves roundels on a swept fin.
export function finPoint42(s,a,q,offset=0){
  return [s*((.27-.195*q)*(1-.45*a)+offset),5.24+q*6.82,
    (8.32+q*6.58)*(1-a)+(14.13+q*2.25)*a]
}
export function tailSkin42(g,kit){
  const dark=hex42(kit.navy),colour=hex42(kit.aqua),white=hex42(kit.pearl)
  for(const side of [-1,1]){
    g.save()
    g.translate(side<0?0:kit.width/2,kit.bodyHeight)
    const w=kit.width/2,h=kit.height-kit.bodyHeight
    // Leave an eight-pixel bleed gutter around each fin.
    g.beginPath();g.rect(0,0,w,h);g.clip()
    g.translate(w/128,h/80)
    g.scale(w*63/64/8.06,h*.975/6.82)
    const grad=g.createLinearGradient(0,0,0,6.82)
    grad.addColorStop(0,kit.upper);grad.addColorStop(.51,dark);grad.addColorStop(1,kit.lower)
    g.fillStyle=grad;g.fillRect(-.1,-.12,8.26,7.08)
    const at=(a,q)=>[6.58*q+(5.81-4.33*q)*a,6.82*(1-q)]
    function polygon(c,...points){
      g.fillStyle=c;g.beginPath()
      g.moveTo(...points[0])
      for(let i=1;i<points.length;i++)g.lineTo(...points[i])
      g.closePath();g.fill()
    }
    function band(c,base,tip,bow=0){
      const lower=[]
      for(let i=0;i<=24;i++){
        const a=(i-1)/22
        lower.push(at(a,base+(tip-base)*a+bow*4*a*(1-a)))
      }
      polygon(c,...lower,at(1.4,1.07),at(-.5,1.07),at(-.65,.6))
    }
    band(white,.636,.461,kit.kind==='regional'?-.083:0)
    band(dark,.71,.516,kit.kind==='regional'?-.094:0)
    band(colour,.736,.548,kit.kind==='regional'?-.093:0)
    if(kit.kind==='passenger'){
      // A segmented amber sun above a broad rising white arc.
      const center=at(.49,.35)
      g.fillStyle=colour;g.beginPath();g.arc(...center,.985,0,Math.PI*2);g.fill()
      g.fillStyle=kit.highlight;g.beginPath();g.arc(...center,.82,0,Math.PI*2);g.fill()
      for(let i=0;i<3;i++){
        g.fillStyle=dark;g.fillRect(center[0]-1.03,center[1]+.21+i*.214,2.12,.07+i*.034)
      }
      g.fillStyle=white;g.beginPath();g.moveTo(...at(-.03,.175))
      g.bezierCurveTo(...at(.32,.23),...at(.75,.275),...at(.98,.43))
      g.bezierCurveTo(...at(.69,.193),...at(.45,.178),...at(-.03,.149))
      g.closePath();g.fill()
    }else if(kit.kind==='regional'){
      polygon(kit.highlight,at(.11,.32),at(.33,.488),at(.51,.336))
      polygon(white,at(.345,.488),at(.857,.361),at(.526,.337))
      polygon(colour,at(.12,.308),at(.517,.327),at(.70,.142))
      polygon('#74dcce',at(.533,.324),at(.857,.352),at(.713,.142))
    }else if(kit.kind==='cargo'){
      for(let i=0;i<3;i++){
        const x=i*.213+.09
        polygon([white,kit.highlight,colour][i],at(x,.205),at(x+.15,.205),
          at(x+.392,.364),at(x+.124,.467),at(x-.036,.467),at(x+.23,.364))
      }
    }else{
      polygon(white,at(.19,.372),at(.77,.457),at(.438,.19),at(.41,.317))
      polygon(colour,at(.25,.30),at(.38,.312),at(.418,.186))
    }
    // Ribs, bolts, leading-edge erosion shield and a recessed service door.
    g.lineCap='round'
    for(let j=0;j<10;j++){
      const q=.087+j*.096
      for(const [dy,tone,thick,dashes] of [[0,'#010e2549',.012,[]],[.007,'#fefefe69',.014,[.001,.096]]]){
        g.beginPath();g.moveTo(...at(-.1,q+dy));g.lineTo(...at(1.1,q+dy))
        g.strokeStyle=tone;g.lineWidth=thick;g.setLineDash(dashes);g.stroke()
      }
    }
    g.setLineDash([])
    const [x,y]=at(.68,.153)
    g.beginPath();g.roundRect(x,y,.49,.221,.04);g.lineWidth=.014;g.strokeStyle='#91a9bc';g.stroke()
    g.fillStyle='#8294ab';g.fillRect(x+.32,y+.08,.107,.044)
    g.restore()
  }
}

export function finMesh42(pos,norm,uv,index){
  const N=14
  for(const s of [-1,1]){
    const start=pos.length/3
    for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
      const a=i/N,q=j/N,p=finPoint42(s,a,q)
      pos.push(...p)
      const dz=(.27-.195*q)*.45/(5.81-4.33*q)
      const dy=(.195*(1-.45*a)-dz*(6.58-4.33*a))/6.82
      const k=1/Math.hypot(1,dy,dz)
      norm.push(s*k,dy*k,dz*k)
      uv.push((s<0?0:.5)+.5*(1/128+63/64*(p[2]-8.32)/8.06),21/64*(.0125+.975*q))
      if(i<N&&j<N){
        const a=start+j*(N+1)+i,b=a+1,c=a+N+1,d=c+1
        if(s<0)index.push(a,b,c,c,b,d)
        else index.push(a,c,b,c,d,b)
      }
    }
  }
}

// Paint the wing box, powered surfaces, nacelles and empennage into one
// linear data texture. R controls base tone, G microsurface roughness,
// B the relief of countersunk fasteners, latches and inspection doors.
// This atlas is separate from the full-resolution fuselage graphics.
export function servicePaint44(g,width,kit){
  const seed={hudson:31,passenger:11,regional:43,cargo:73}[kit.kind]||11
  let state=seed
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  g.save()
  g.scale(width/4096,width/4096)
  const steel='#86a093',joint='#4f9b37',ink='#2e8a58',edge='#b16cb9',silver='#9b6090'
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
  const line=(x,y,x2,y2,c,w=2,d=[])=>{
    g.strokeStyle=c;g.lineWidth=w;g.setLineDash(d)
    g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()
  }
  function panel(x,y,w,h,r){
    g.setLineDash([])
    g.beginPath();g.roundRect(x,y,w,h,r)
    g.fillStyle=steel;g.fill()
    g.lineWidth=4;g.strokeStyle=edge;g.stroke()
    g.lineWidth=2;g.strokeStyle=joint;g.stroke()
    for(const y0 of [y+6,y+h-6])line(x+r,y0,x+w-r,y0,ink,3,[2,15])
  }
  function stencil(text,x,y,size=16){
    g.fillStyle=ink;g.textAlign='center';g.font='bold '+size+'px Arial'
    g.fillText(text,x,y)
  }
  // The first 16 pixels are neutral for airframe parts without service UVs.
  rect(0,0,4096,1024,'#808080')
  const ribX=x=>24+(x-1.30)/16.15*4048
  const chord=t=>16+t*584
  const ribs=[1.34,2.52,3.48,4.42,5.35,6.29,7.17,8.13,9.03,9.96,10.86,11.76,12.68,13.57,14.54,15.48,16.36,17.40]
  for(let i=0;i<ribs.length-1;i++){
    const x=ribX(ribs[i]),w=ribX(ribs[i+1])-x
    for(const [t,h] of [[.068,.092],[.16,.28],[.446,.175],[.63,.087],[.733,.26]]){
      const base=121+Math.round(rand()*13)
      rect(x,chord(t),w,584*h,'rgb('+base+','+Math.round(94+rand()*60)+',128)')
    }
    line(x,24,x,596,joint,2.6)
    line(x-2,24,x-2,596,edge,1.5)
    for(const sign of [-1,1])line(x+sign*7,24,x+sign*7,595,ink,2.7,[2,9])
    if(i>0&&i<16){
      panel(x+w*.36,161,62,39,14)
      rect(x+w*.36+23,176,17,6,ink)
      panel(x+w*.52,308,44,29,11)
      if(i%2===1)for(let k=0;k<3;k++)line(x+w*.5+k*10,518,x+w*.5+k*10-5,532,ink,5)
      if(i>3&&i<12)for(let k=0;k<4;k++)rect(x+43+k*26,407,20,10,silver)
    }
  }
  for(const t of [.066,.16,.22,.439,.625,.718,.729,.954]){
    const y=chord(t)
    line(28,y,4062,y,joint,t===.718?5:2)
    line(28,y+2,4062,y+2,edge,1.5)
    line(29,y+7,4062,y+7,ink,3,[2,13])
  }
  // Rescue arrows and textured non-slip walkway that follows the wing sweep.
  rect(ribX(2.04),chord(.174),167,225,'#4eb06e')
  for(let i=0;i<9;i++)rect(ribX(2.08),130+i*22,149,8,'#729678')
  for(let i=0;i<3;i++){
    const x=405+i*83
    line(x,185,x+31,215,ink,9)
    line(x+31,215,x+4,237,ink,9)
  }
  line(403,230,1871,230,ink,5)
  stencil('WALKWAY',866,218,19)
  stencil(kit.reg,2927,208,74)
  // Nacelle unwrap. Leading lip, fan case latch track and reverser frame.
  for(let i=0;i<24;i++){
    const x=32+i*82
    rect(x,644,82,350,i%3===0?'#847780':'#7d8880')
    line(x,646,x,995,joint,2)
    line(x+6,646,x+6,990,ink,3,[2,9])
    if(i%3===1)panel(x+12,728,120,71,13)
    if(i%2===1)for(let k=0;k<5;k++)rect(x+11+k*12,881,7,40,ink)
    if(i%6===1){
      line(x+52,777,x+67,743,ink,5)
      line(x+67,743,x+82,777,ink,5)
      line(x+82,777,x+52,777,ink,5)
      rect(x+65,757,4,9,ink);rect(x+65,768,4,4,ink)
    }
  }
  for(const y of [665,684,711,817,852,871,952,973]){
    line(30,y,2003,y,joint,3);line(30,y+3,2003,y+3,edge,2)
    line(32,y+8,2000,y+8,ink,3,[2,9])
  }
  // Tailplane and rudder inspection doors and trailing edge bonding strips.
  for(let i=0;i<9;i++){
    const x=2064+142*i
    line(x,656,x,994,joint,2)
    line(x+6,661,x+6,990,ink,3,[2,12])
    if(i<8)panel(x+48,727,52,36,10)
    if(i%3===1)rect(x+46,902,43,5,ink)
  }
  for(const y of [689,804,831,966]){
    line(2057,y,3335,y,joint,3)
    line(2057,y+5,3335,y+5,edge,1)
  }
  for(let i=0;i<10;i++){
    const y=651+i*37
    line(3395,y,4080,y,joint,1.8)
    line(3402,y+3,4071,y+3,silver,2,[2,13])
    if(i%3===0)panel(3412,y+5,56,24,6)
  }
  for(const x of [3485,3972,4041])line(x,646,x,1005,joint,2)
  // Fine streaks follow the stream on the wing and engine panels.
  for(let i=0;i<1600;i++){
    const x=25+rand()*4016,y=35+rand()*893
    rect(x,y,1+rand()*8,6+rand()*64,rand()<.65?'#2e81411f':'#bbe4ab19')
  }
  g.restore()
}

// Reuse the mesh's UV slot, unused by the untextured metal batch. Charts
// for the moving surfaces are projected in their undeployed position once.
// This keeps fasteners attached at full flap travel and during rudder turns.
export function serviceCoordinates44(geometry,part,offset=[0,0,0],kind){
  const regional=kind==='regional',freight=kind==='cargo'
  const roof=regional?10.82:freight?5.44:5
  const fanH=regional?.855:freight?1.12:1
  const fanX=fanH/(regional?.8:freight?1.18:1)
  const pos=geometry.attributes.position
  const uv=new Float32Array(pos.count*2)
  function place(i,u,v){
    uv[i*2]=u/4096
    uv[i*2+1]=1-v/1024
  }
  const inside=v=>v>=-.002&&v<=1.002
  const range=v=>Math.max(0,Math.min(1,v))
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)+offset[0],span=Math.abs(x),y=pos.getY(i)+offset[1],z=pos.getZ(i)+offset[2]
    const chord=(z+5.7-.565*span)/Math.max(.1,7.85-.373*span)
    const tail=span/(regional?5.62:freight?7.34:6.9)
    const aft=(z-(regional?13.86:freight?10.62:11)-(regional?2.68:freight?3.89:4.83)*tail)/
      ((regional?3.88:freight?5.09:4.73)*(1-.722*tail))
    const radial=Math.hypot((span-5.78)/fanX,(y-1.96)/fanH)
    if(part==='rudder'){
      const height=y/6.82
      place(i,3400+656*range((z-.019-2.25*height)/(2.34-1.55*height)),995-346*range(height))
    }else if(part==='elevator'||(part==='static'&&inside(tail)&&y>=roof-.18&&y<=roof+1.12&&z>=10.61&&inside(aft))){
      place(i,2064+1268*tail,651+341*range(aft))
    }else if(part==='static'&&radial>=1.11&&radial<1.48&&z>=-6.01&&z<=-2.077){
      place(i,1016+984*Math.atan2((span-5.78)/fanX,(1.96-y)/fanH)/Math.PI,646+346*range((z+6)/3.93))
    }else if((part==='flap'&&y>2.86+.095*span-.227&&inside(chord))||part==='spoiler'||(part==='static'&&span>1.29&&span<17.46&&inside(chord)&&
        Math.abs(y-2.86-.095*span)<.202)){
      place(i,24+4048*range((span-1.3)/16.15),16+584*range(chord))
    }
  }
  // All batches here use independent triangles. Do not interpolate across
  // atlas islands on a slat end cap, the pylon, or the intake's angle seam.
  const island=i=>uv[i]===0?0:uv[i+1]>.39?1:uv[i]<.5?2:uv[i]<.82?3:4
  for(let i=0;i<uv.length;i+=6){
    if(island(i)!==island(i+2)||island(i)!==island(i+4)||
       (island(i)===2&&Math.max(uv[i],uv[i+2],uv[i+4])-Math.min(uv[i],uv[i+2],uv[i+4])>.24))
      uv.fill(0,i,i+6)
  }
  return uv
}

// A single filtered fetch supplies three different surface properties.
// Recover the local normal from the height derivatives in view space.
// Avoid a second BRDF and keep the renderer's shadows and clearcoat.
export function serviceCoat44(material,map){
  const apply=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.userData.grain=map
  material.customProgramCacheKey=()=>key+':service44'
  material.onBeforeCompile=function(shader,renderer){
    apply.call(this,shader,renderer)
    shader.uniforms.arcPlate44={value:map}
    shader.vertexShader='varying vec2 plateUv44;\n'+shader.vertexShader.replace(
      '#include <project_vertex>','plateUv44=vec2(position.x<0.&&uv.y>.39?-uv.x:uv.x,uv.y);\n#include <project_vertex>')
    shader.fragmentShader='uniform sampler2D arcPlate44; varying vec2 plateUv44;\n'+shader.fragmentShader.replace(
      '#include <clearcoat_normal_fragment_begin>',`
       vec2 coord44=abs(plateUv44);
       // Only the decals reverse on the port wing. Keep all ribs and
       // skin laps at their true stations on both sides of the aircraft.
       if(plateUv44.x<0.){
         vec2 px=vec2(coord44.x,1.-coord44.y)*vec2(4096.,1024.);
         if(abs(px.x-2927.)<190.&&abs(px.y-182.)<36.)coord44.x=(5854.-px.x)/4096.;
         if(abs(px.x-866.)<69.&&abs(px.y-211.)<11.)coord44.x=(1732.-px.x)/4096.;
       }
       vec3 pack44=texture2D(arcPlate44,coord44).rgb;
       float mask44=step(.002,coord44.x);
       float tooth44=(pack44.z-.502)*mask44;
       vec3 px44=-dFdx(vViewPosition),py44=-dFdy(vViewPosition);
       vec3 du44=cross(py44,normal),dv44=cross(normal,px44);
       float det44=dot(px44,du44);
       vec3 slope44=dFdx(tooth44)*du44+dFdy(tooth44)*dv44;
       float blend44=1.-smoothstep(.035,.23,max(length(px44),length(py44)));
       normal=normalize(normal-slope44*(.0027*blend44*sign(det44)/max(.0000001,abs(det44))));
       diffuseColor.rgb*=1.+mask44*clamp((pack44.r-.502)*1.92,-.80,.19);
       roughnessFactor=clamp(roughnessFactor+mask44*(pack44.g-.502)*.54,.07,.97);
       #include <clearcoat_normal_fragment_begin>`)
  }
}
