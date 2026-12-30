// Packed service paint in aircraft coordinates. One texel stores albedo
// variation, microsurface roughness and a height channel for seams/rivets.
// The atlas is twice as wide as it is tall, with separate tail faces.
import * as T from './three.js'

export function fighterWidth42(width,touch,memory,cap,preset,saveData){
  if(saveData||preset==='eco'||cap<2048||(memory&&memory<=2))return 1024
  if((preset==='uhd'||preset==='balanced')&&memory>4&&cap>=4096)return 4096
  if(cap<4096||touch||width<980||(memory&&memory<=4))return 2048
  return 4096
}

export function fighterPower42(f,c,side){
  // A failed engine is cold. A healthy engine even at idle retains a
  // faint pilot flame. A failed mission alone does not power down a jet.
  if(f.crash||f.impact||f.fuelOut||c.sortie?.powerOut||f.engineOut||
    (f.engineAt32 && (f.rightOut32?1:-1)===side))return -1
  return Math.min(1,Math.max(0,(f.power||0)*.01))
}

export function fighterPaint42(g,w){
  let state=721842
  const roll=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  g.scale(w/4096,w/4096)
  const rect=(x,y,a,b,tone)=>{g.fillStyle=tone;g.fillRect(x,y,a,b)}
  const path=(pts,width,tone)=>{
    g.strokeStyle=tone
    g.lineWidth=width
    g.beginPath()
    for(let i=0;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1])
    g.stroke()
  }
  const text=(s,x,y,size,colour,mirror=false)=>{
    g.save()
    g.translate(x,y)
    if(mirror)g.scale(-1,1)
    g.textAlign='center'
    g.fillStyle=colour
    g.font='900 '+size+'px sans-serif'
    g.fillText(s,0,0)
    g.restore()
  }
  const pale='#f39986',ink='#263933',edge='#5e842e'
  rect(0,0,4096,2048,'#808180')
  // Panel dimensions are in the 4096 sheet, 256 pixels per metre.
  for(let col=0;col<4096;){
    const width=160+Math.floor(roll()*5)*56
    for(let row=0;row<2048;){
      const height=122+Math.floor(roll()*5)*31
      const base=119+Math.round(roll()*16)
      rect(col,row,width,height,'rgb('+base+','+(97+Math.round(roll()*70))+',128)')
      rect(col,row,width,2.6,edge)
      rect(col,row,2.6,height,edge)
      rect(col+4,row+4,width-5,1.4,'#b072b5')
      for(let i=9;i<width;i+=17){
        rect(col+i,row+8,3.5,3.5,'#516657')
        rect(col+i,row+8,2,1,'#be67d0')
      }
      for(let i=13;i<height;i+=18)rect(col+7,row+i,3.3,3.3,'#546753')
      if(roll()<.26){
        g.strokeStyle=edge
        g.lineWidth=2
        g.beginPath()
        g.roundRect(col+25,row+27,91,64,11)
        g.stroke()
        for(let i=0;i<4;i++)rect(col+36,row+39+i*9,43,3,ink)
        rect(col+96,row+42,8,15,'#554457')
      }
      row+=height
    }
    col+=width
  }
  // Rain run-off, exhaust streaking, masked repairs and non-slip walkways.
  for(let i=0;i<790;i++){
    const x=roll()*4096,y=roll()*2048
    rect(x,y,roll()*91+9,roll()*5+.7,roll()<.64?'#21353626':'#e4ca9921')
  }
  rect(3430,352,665,405,'#3c3e483c')
  rect(1916,219,1533,30,'#42396672')
  for(let i=0;i<10;i++)rect(1570+i*11,501,6,47,'#354241')
  // Place the number directly on the curved fuselage. The shader flips
  // this panel on the opposite side for legible text from either side.
  rect(1001,448,495,115,'#78877f')
  text('F7 / CV 07',1248,537,82,ink)
  path([880,423,922,423,901,464,880,423],6,'#484e64')
  text('!',901,446,21,ink)
  text('RESCUE',963,410,18,pale)
  path([1494,464,1740,464,1804,531,2257,531],4,ink)
  // Round inspection ports with compression latches, chafing strips
  // and heat streaks behind the air-cycle and engine bleed vents.
  for(const [x,y,r] of [[1340,324,39],[1987,467,32],[2754,378,61],[1150,1515,64],[1432,1607,40]]){
    g.beginPath();g.arc(x,y,r,0,Math.PI*2)
    g.strokeStyle=ink;g.lineWidth=4;g.stroke()
    rect(x-r*.49,y-4,r*.98,8,edge)
    for(let i=0;i<12;i++){
      const s=i*Math.PI/6
      rect(x+Math.cos(s)*(r-7)-2,y+Math.sin(s)*(r-7)-2,4,4,'#343945')
    }
  }
  for(let i=0;i<14;i++){
    const x=2704+i*14
    path([x,590,x+19,533],7,ink)
    path([x+7,590,x+24,534],3,'#b789a0')
    rect(x+25,531+i*4,170+roll()*583,3,'#26344a28')
  }
  // Wing stations and removable access covers.
  path([384,1145,1033,1612,1546,1946],4,edge)
  path([403,1597,1069,1705,1643,1822],4,ink)
  for(let i=0;i<9;i++){
    rect(417+i*31,1466+i*4,15,57,'#304339')
    rect(422+i*31,1467+i*4,4,53,'#a96d9a')
  }
  for(const side of [-1,1]){
    g.save()
    g.translate(side<0?2048:3072,1024)
    path([383,592,717,437,923,457],13,'#799833')
    path([449,682,783,603,945,609],5,'#bac39b')
    path([730,806,882,103],8,'#192d39')
    path([735,806,887,103],3,'#cea7a7')
    text('07',626,530,181,pale,side>0)
    text('KESTREL',648,571,33,'#e3b784',side>0)
    text('FA  •  107',559,713,30,'#d28991',side>0)
    // Navigation arrow on the midnight-blue fin.
    path([583,334,708,247,839,334,709,303,583,334],12,'#ee8b9a')
    path([648,341,709,323,767,341],6,'#de9396')
    rect(635,174,214,9,'#252d20')
    g.restore()
  }
}

export function fighterMap42(cap,preset){
  const width=fighterWidth42(globalThis.innerWidth||1024,
    globalThis.matchMedia?.('(pointer:coarse)')?.matches,
    globalThis.navigator?.deviceMemory,cap,preset,globalThis.navigator?.connection?.saveData)
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=width/2
  fighterPaint42(canvas.getContext('2d'),width)
  const map=new T.CanvasTexture(canvas)
  map.name='Kestrel F7 · service paint'
  map.colorSpace=T.NoColorSpace
  map.anisotropy=width===4096?8:2
  return map
}

// Eighteen overlapping refractory nozzle petals, an inner throat, actuator
// strakes, recessed flame holder and blued lip. Stays in the body batch.
export function turbine42(parts,x){
  const {rod,quad}=parts
  rod([x,1.83,4.55],[x,1.83,4.68],.637,0x141c26,.62,28)
  const pt=(a,r,z)=>[x+r*Math.cos(a),1.83+r*Math.sin(a),z]
  const count=18
  for(let i=0;i<count;i++){
    const a=i*Math.PI*2/count,b=(i+1)*Math.PI*2/count
    const z=i%2?5.18:5.215
    const r=i%2?.558:.568
    quad(pt(a,.66,4.56),pt(b,.66,4.56),pt(b,r,z),pt(a,r,z),
      [0x605b58,0x736f69,0x464b56][i%3])
    quad(pt(a,r,z),pt(b,r,z),pt(b,.482,z),pt(a,.482,z),0x97968f)
    quad(pt(a,.482,z),pt(b,.482,z),pt(b,.39,4.68),pt(a,.39,4.68),
      i%2?0x242125:0x3d3531)
    rod(pt(a,.672,4.6),pt(a,.563,z-.074),.016,0x989999,.024,4)
    rod(pt(a,.298,4.69),pt(b,.298,4.69),.016,0x71523f,.016,4)
    rod(pt(a,.105,4.688),pt(a,.38,4.695),.017,0x746555,.013,4)
  }
  rod([x,1.83,4.68],[x,1.83,4.765],.102,0x342d2c,.068,18)
}

export const navalPBR42=`
 uniform vec2 engines42;
 #ifdef SURFACE42
 uniform sampler2D jetPaint42,salt42;
 // Screen derivatives recover actual grain slopes even across articulated
 // surfaces. The heights are measured in aircraft metres, not pixels.
 vec3 relief42(vec3 n,float h,float amount){
   vec3 dx=dFdx(P),dy=dFdy(P);
   vec3 u=cross(dy,n),v=cross(n,dx);
   float det=dot(dx,u);
   vec3 slope=u*dFdx(h)+v*dFdy(h);
   return normalize(n-sign(det)*amount*slope/max(.000001,abs(det)));
 }
 vec3 coating42(vec3 n,vec3 v,float rough,vec3 f0){
   float nv=max(.03,dot(n,v)),nl=max(.0,dot(n,sunDir));
   vec3 halfDir=normalize(v+sunDir+vec3(0.,.00001,0.));
   float nh=clamp(dot(n,halfDir),0.,1.);
   float a=rough*rough,a2=a*a;
   float k=1.+nh*nh*(a2-1.);
   float ggx=a2/(3.141593*k*k);
   float smith=.5/max(.001,nv*sqrt(nl*nl*(1.-a2)+a2)+nl*sqrt(nv*nv*(1.-a2)+a2));
   vec3 F=f0+(1.-f0)*pow(1.-clamp(dot(halfDir,v),.0,1.),5.);
   vec3 flash=ggx*smith*F;
   return flash/(1.+flash*.73);
 }
 #endif
`

export const fighterPBR42=`
   float metal=texture2D(finish,panel).r;
   float variation=clamp((metal-.58)*.55,-.37,.15);
   vec3 base=C*(1.+variation);
   float skin=smoothstep(.05,.22,C.r);
   float rough42=clamp(.15+metal*.46-wet*.12,.22,.55);
   vec3 coat42=vec3(.042);
   float engineSide42=A.x<0.?engines42.x:engines42.y;
   float spool42=max(.0,engineSide42);
   float burner42=smoothstep(.88,1.,spool42);
   float axial42=abs(abs(A.x)-.904);
   #ifdef SURFACE42
     bool fin42=A.y>2.39&&A.z>.48&&A.z<3.86&&abs(abs(A.x)-(.30+.34*A.y))<.118;
     bool plane42=abs(A.x)>1.57&&A.y>1.7;
     vec2 uv42;
     if(fin42){
       uv42=vec2(gl_FrontFacing?3072.:2048.,1024.)+clamp(vec2(A.z,5.6-A.y)*256.,4.,1020.);
     }else if(plane42){
       uv42=vec2(abs(A.x)*256.,1024.+clamp((A.z+2.5)*125.,4.,1020.));
     }else{
       uv42=clamp(vec2(A.z+10.5,4.-A.y)*256.,vec2(5.),vec2(4091.,1019.));
       if(A.x>0.&&abs(uv42.x-1248.)<244.&&abs(uv42.y-505.)<57.)uv42.x=2496.-uv42.x;
     }
     vec3 sheet42=texture2D(jetPaint42,vec2(uv42.x/4096.,1.-uv42.y/2048.)).rgb;
     float paint42=fin42?1.:skin;
     float chalk42=smoothstep(.73,.94,sheet42.r);
     float soot42=smoothstep(2.38,4.62,A.z)*(1.-smoothstep(.49,1.05,axial42));
     // Separate salt-bleached edges, recessed primer and heat-stained metal.
     base*=1.+paint42*clamp(2.16*(sheet42.r-.5),-.86,.23);
     base=mix(base,vec3(.68,.75,.79),paint42*chalk42);
     if(fin42&&A.y>4.87)base=vec3(.56,.238,.066)*(1.+variation);
     base*=1.-.29*soot42;
     rough42=clamp(.25+.46*sheet42.g-.12*wet-.07*soot42,.19,.66);
     // Blue-grey titanium at the trailing edge, satin annular bands on
     // the engine shroud. Reflections still come from the live sky.
     float annulus44=smoothstep(3.64,4.4,A.z)*(1.-smoothstep(.56,.72,axial42));
     float temper44=.5+.5*cos(17.*A.z+sheet42.g*4.);
     base*=mix(vec3(1.),mix(vec3(.73,.83,.99),vec3(1.,.79,.56),temper44),.62*annulus44);
     rough42=mix(rough42,.25+.12*sheet42.g,annulus44);
     coat42=mix(coat42,vec3(.20,.194,.18),soot42);
     coat42+=vec3(.115,.093,.061)*annulus44;
     float near42=1.-smoothstep(38.,148.,length(cameraPosition-P));
     n=relief42(n,sheet42.b+.27*metal,.0042*paint42*near42);
     R=reflect(-V,n);
     nl=max(.0,dot(n,sunDir));
     facing=clamp(dot(n,V),0.,1.);
     fresnel=pow(1.-facing,5.);
   #endif
   float ao=1.-.39*exp(-abs(abs(A.x)-1.45)*1.8)*smoothstep(-3.,1.,A.z)*(1.-smoothstep(2.4,5.2,A.y));
   ao*=1.-.22*smoothstep(3.8,5.1,A.z);
   float shadow=fighterShade(P,.0029+.003*(1.-nl),.71);
   vec3 fill=mix(vec3(.16,.215,.26),vec3(.66,.73,.81),.5+.5*n.y);
   fill*=mix(vec3(1.),vec3(.79,.56,.48),amber);
   fill*=mix(vec3(1.),vec3(.18,.29,.42)+.65*flash,dark);
   vec3 bounce=skyLookup(R,1.28+4.7*rough42);
   #ifdef SURFACE42
     vec3 highlight=coating42(n,V,rough42,coat42);
   #else
     vec3 highlight=vec3(litGGX(n,sunDir,V,rough42));
   #endif
   vec3 direct=key*nl*(1.-shadow*.94);
   vec3 rim=vec3(.44,.53,.66)*pow(1.-facing,3.)*(1.-dark*.6);
   vec3 deckGlow=vec3(.32,.21,.103)*dark*(1.-smoothstep(2.,20.,P.y))*(1.-smoothstep(0.,24.,P.z));
   rgb=ao*base*(fill+deckGlow)+direct*(base*.78+highlight*.63);
   rgb+=bounce*(coat42+.17*fresnel+.04*wet)*skin + rim*.17;
   if(A.z>4.42 && axial42<.685 && A.y<2.51) {
      vec2 nozzle=vec2(abs(A.x)-.904,A.y-1.83);
      float d=length(nozzle);
      float petal=.5+.5*cos(atan(nozzle.y,nozzle.x)*18.);
      float ring=exp(-abs(d-.298)*41.)+.42*exp(-abs(d-.125)*55.);
      float bore=1.-smoothstep(.365,.50,d);
      float glow=(ring*(.32+.68*petal)+bore*.38);
      float heat=(.036+spool42*spool42*.59+burner42*.43)*step(0.,engineSide42);
      float inner=1.-smoothstep(4.79,5.21,A.z);
      vec3 hot=mix(vec3(1.,.194,.031),vec3(.78,.62,.81),burner42*.71);
      rgb+=hot*glow*heat*inner;
      rgb+=vec3(.49,.106,.023)*heat*petal*max(0.,1.-abs(d-.47)*21.);
      rgb+=bounce*.092*petal*smoothstep(.497,.55,d);
   }
   float hot=burner42*smoothstep(3.,5.3,A.z)*(1.-smoothstep(1.5,3.2,abs(A.x)));
   rgb+=vec3(.24,.063,.023)*hot*(.28+dark);
   rgb+=vec3(.04,.079,.055)*dark*step(5.58,abs(A.x))*skin;
`

export const shipPBR42=`
   #ifdef SURFACE42
    vec2 wall42=vec2(A.x+A.z,A.y);
    vec3 hull42=texture2D(salt42,wall42*vec2(.017,.064)).rgb;
    vec3 runoff42=texture2D(salt42,wall42*vec2(.094,.038)+hull42.r*.026).rgb;
    float runoff=mix(runoff42.g,hull42.g,.33);
    float deposits=hull42.b*.62+.38*runoff42.b;
    float waterline=1.-smoothstep(-18.6,-15.8,A.y+1.12*hull42.g+.19*sin(.56*A.z-clock));
    float corrosion=smoothstep(.43,.82,runoff)*smoothstep(.22,.64,deposits);
    float rough42=clamp(.36+.36*hull42.g-.20*wet-.15*waterline,.20,.84);
    float saltEdge=1.-smoothstep(.04,.39,abs(A.y+16.45+.94*hull42.g));
    float detail=1.-smoothstep(235.,890.,length(cameraPosition-P));
    vec3 pan=relief42(n,.64*hull42.r+.36*runoff42.r,.033*detail);
    float gloss=clamp(dot(pan,V),0.,1.);
    vec3 reflected=skyLookup(reflect(-V,pan),1.17+rough42*3.14);
    rgb*=clamp(.88+.34*hull42.r-.14*runoff+.087*deposits,.63,1.26);
    rgb=mix(rgb,rgb*vec3(1.16,.69,.39),corrosion*.67);
    rgb+=rgb*.31*saltEdge;
    rgb+=coating42(pan,V,rough42,vec3(.085))*key*max(0.,dot(pan,sunDir))*.48;
    rgb=mix(rgb,reflected,(.014+.19*pow(1.-gloss,4.))*(.49+.51*wet)+.08*waterline);
   #endif
`
