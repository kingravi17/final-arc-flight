// Final Arc's river livery. Coordinates below are aircraft stations (metres)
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

export function riverSkin42(ctx,w,h){
  // Reflect the text about each side's station zero, but never the seams.
  const xScale=w/38.3, yScale=h*.496/(Math.PI*2)
  const navy='#082749',aqua='#11c3c3',ice='#91f7eb',pearl='#f0f8ff'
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
    const enamel=gradient(-3,3,[0,'#144c73'],[.38,'#123955'],[.68,navy],[1,'#06162e'])
    const tide=gradient(-3,2,[0,'#048baa'],[.55,aqua],[1,'#08a1b0'])
    for(const [dz,color] of [[-.35,'#0f6989'],[-.31,pearl],[-.245,tide],[-.048,ice],[0,enamel]]){
      ctx.save()
      ctx.translate(0,dz)
      ctx.beginPath()
      ctx.moveTo(-19.83,3.8)
      ctx.bezierCurveTo(-18.9,1.03,-12.3,.96,-2.2,1.22)
      ctx.bezierCurveTo(6.6,1.48,9.71,.86,16.24,-3.9)
      ctx.lineTo(18.31,-3.9);ctx.lineTo(18.31,4.5);ctx.lineTo(-20,4.5)
      ctx.closePath()
      ctx.fillStyle=color;ctx.fill();ctx.restore()
    }
    // Satin window band, tapered at the first and last rows.
    box(-13.7,-.571,20.16,.502,'#5c7a93',.232)
    box(-13.66,-.54,20.08,.44,'#27455e',.215)
    box(-13.38,-.603,19.47,.018,aqua)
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
    type('FINAL ARC',-9.35,-.85,1.19,navy,'900',.17,1.11)
    type('H U D S O N',3.39,-.893,.455,navy,'bold',.08,1.07)
    type('R I V E R   E D I T I O N',3.39,-1.405,.175,'#006677')
    type('FA  042',8.9,-.288,.333,navy,'bold',.075)
    type('A R C   3 2 0',-15.85,.42,.145,navy)
    type('HUDSON',-8.95,1.995,.34,pearl,'bold',.12,1.4)
    for(const z of [-14.28,-4.15,-2.86,7.13]){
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
export function pearl42(material, body){
  const coat=material.onBeforeCompile
  const key=material.customProgramCacheKey()
  material.name=body?'River Pearl • pressure shell':'River Pearl • airfoil and alloy'
  material.customProgramCacheKey=()=>key+(body?':pearl42':':metal42')
  material.onBeforeCompile=function(shader,renderer){
    coat.call(this,shader,renderer)
    shader.vertexShader='varying vec3 station42,axis42;\n'+shader.vertexShader.replace(
      '#include <project_vertex>','station42=transformed;axis42=normalize(normalMatrix[2]);\n#include <project_vertex>')
    shader.fragmentShader='varying vec3 station42,axis42;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+(body?finish42:alloy42))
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
   roughnessFactor=clamp(.255+.036*pearlMask42+.012*stationFade42*hoop42,.18,.33);
   metalnessFactor=.15-.059*pearlMask42;
   // Soft contact occlusion under the wing fillet and stabiliser root.
   vec2 root42=(station42.yz-vec2(2.96,-.52))/vec2(.72,5.52);
   vec2 tail42=(station42.yz-vec2(5.02,13.61))/vec2(.49,2.39);
   float wrap42=min(dot(root42,root42),dot(tail42,tail42));
   diffuseColor.rgb*=mix(.81,1.,smoothstep(.26,1.37,wrap42));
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
   float pearlMask42=1.-smoothstep(.27,.46,roughnessFactor);
`

const glass42=`
 #ifdef USE_ENVMAP
   // The low-roughness cabin and cockpit panes catch a sharper reflection
   // than the painted pressure shell; the flight deck has a blue-green tint.
   if(arcFinish.x<.10){
     vec3 reflected42=getIBLRadiance(normalize(vViewPosition),normal,.067);
     vec3 film42=mix(vec3(.38,.68,.89),vec3(.64,.95,1.),rim42);
     float canopy42=1.-smoothstep(-16.6,-16.4,station42.z);
     outgoingLight+=reflected42*film42*(.092+.105*canopy42+.26*rim42);
   }
 #endif
`

const iridescence42=`
   // A grazing angle shifts from silver to turquoise. The contribution is
   // scaled by incoming light, so it cannot create its own glow at night.
   float view42=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
   float rim42=view42*view42;
   vec3 pearl42=mix(vec3(1.06,1.015,.98),vec3(.73,1.12,1.27),rim42);
   outgoingLight+=totalSpecular*pearl42*(.15+.36*rim42)*pearlMask42;
   outgoingLight+=totalDiffuse*vec3(-.067,.033,.094)*rim42*pearlMask42;
`

// These fittings are folded into the existing static mesh. Only flap,
// elevator and rudder surfaces need their pre-existing separate draws.
export function riverWing42(s,at,skin,steel){
  const {navy,aqua,pearl}=hudsonInk42
  const p=(x,t)=>at(x,t,.04-.03*t)
  for(const [x0,x1,col] of [[15.80,15.86,navy],[15.96,16.13,aqua],[16.16,17.44,navy]]){
    skin(col,p(x0+.22,.067),p(Math.min(17.44,x1+.22),.067),p(x1,.61),p(x0,.61))
  }
  // Three-sided wingtip sail with a rolled leading edge. Its inboard and
  // outboard panels narrow differently, giving chase view a visible silhouette.
  function sail(h,t,d){
    const root=at(17.4,t,-.05-.47*t)
    return [
      s*(17.4+h*.87+d*(.151-.105*h)),
      root[1]*(1-h)+(7.2-.015*t)*h,
      root[2]*(1-h)+(5.7+.585*t)*h,
    ]
  }
  for(const d of [-1,1]){
    for(const [a,b,col] of [[0,.54,navy],[.54,.585,pearl],[.585,.83,aqua],[.83,.95,navy],[.95,1,aqua]]){
      const bias=.09
      skin(col,sail(a,0,d),sail(b,0,d),sail(b+(1-b)*bias,1,d),sail(a+(1-a)*bias,1,d))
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

export function riverCowl42(ex,skin,shell){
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
    [0xd6eff0,0x12cccb,0x94ebee])
  for(const d of [-1,1]){
    const a=d===1?0:Math.PI
    // Wrap the emblem around the actual cowling arc.
    skin(0x12cccb,p(a-.18*d,1.45,-5.32),p(a+.26*d,1.44,-4.46),p(a-.21*d,1.447,-4.972))
    for(const z of [-4.137,-2.932]){
      const r=z<-4?1.425:1.37
      skin(0x9eafba,p(a+.065*d,r,z),p(a+.065*d,r,z+.21),p(a+.12*d,r,z+.21),p(a+.12*d,r,z))
    }
  }
}

// A swept fairing over each pylon blends into the leading edge. Heights track
// both the engine crown and the wing camber, so there is no box through the wing.
export function riverMount42(ex,skin){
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
    return [ex+d*r,base+h*(cap-base),z]
  }
  for(const d of [-1,1]){
    for(let j=1;j<rings.length;j++){
      for(const [a,b,k,l,color] of [[0,.63,.69,1,0x566877],[.63,.83,1,.91,0x8499ab],[.83,1,.91,0,0xc9d7df]]){
        skin(color,facet(j-1,d*k,a),facet(j,d*k,a),facet(j,d*l,b),facet(j-1,d*l,b))
      }
    }
  }
}

export function riverTail42(s,skin,fin){
  // A narrow brushed titanium cap and rudder hinge fasteners.
  function mark(q,amount,col){
    for(let i=0;i<4;i++){
      const a=i/4,b=a+.25
      skin(col,fin(a,q,.021),fin(b,q,.021),fin(b,q+amount,.021),fin(a,q+amount,.021))
    }
  }
  mark(.977,.016,0x93b4c8)
  // Two enamel waterlines lift toward the rudder without crossing the logo.
  for(const [offset,width,colour] of [[.11,.019,0x0daeb7],[.146,.007,0xacf3f2]]){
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
  // De-icing trim follows the same swept geometry as the tailplane.
  const t=(a,b)=>[s*6.9*a,5.18+.85*a+b*(.01-.06*a)+.011,11.84+4.32*a+b*(2.54-1.90*a)]
  for(const [a,b,color] of [[.81,.832,0x14ced0],[.853,.997,0x0d3456]]){
    skin(color,t(a,0),t(b,0),t(b,.89),t(a,.89))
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
export function riverFan42(material){
  material.name='Hudson • fan and spinner'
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
