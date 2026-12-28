import * as T from './three.js'
import {materialMap42} from './material42.js'

// Keep structural dimensions unchanged. Hydraulic erosion is baked in rock
// space. The wet/dry boundary follows the same water datum as the hull.
export function erosionMaterial42(){
  const material=new T.MeshStandardMaterial({roughness:.86,metalness:0})
  material.name='Tidal masonry · hydraulic erosion'
  const sheet=materialMap42('erosion')
  material.customProgramCacheKey=()=> 'hudson-tidal-rock-v1'
  material.onBeforeCompile=shader=>{
    shader.uniforms.erosion42={value:sheet}
    shader.vertexShader='varying vec3 tidePoint42, tideFace42;\n'+
      shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      tidePoint42=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      tideFace42=abs(normal);
      `)
    shader.fragmentShader='uniform sampler2D erosion42; varying vec3 tidePoint42,tideFace42;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 rockPos42=tidePoint42;
      float up42=tideFace42.y;
      float ht42=rockPos42.y;
      vec2 proj42=vec2(rockPos42.z*(1.-tideFace42.z)+rockPos42.x*tideFace42.z,
                      ht42*(1.-up42)+up42*rockPos42.x);
      float cliff42=step(960.,abs(rockPos42.x));
      float bankSide42=step(0.,rockPos42.x);
      vec2 uvScale42=mix(vec2(.041,.074),vec2(.0125,.019),cliff42);
      vec2 uvE42=proj42*uvScale42+vec2(.29*bankSide42,.18);
      vec3 coarse42=texture2D(erosion42,uvE42).rgb;
      vec3 pores42=texture2D(erosion42,uvE42*vec2(5.091,4.67)+coarse42.r*.022).rgb;
      float deposits42=.62*coarse42.b+.38*pores42.b;
      float run42=.74*coarse42.g+.26*pores42.g;
      float tide42=.71+.47*run42+.39*coarse42.r+.31*pores42.r+
                   .17*sin(.3*proj42.x+.4*coarse42.g);
      float wet42=1.-smoothstep(tide42-.39,tide42+.35,ht42);
      float salt42=1.-smoothstep(.04,.32,abs(ht42-tide42-.24));
      float ring42=.5+.5*sin(6.4*proj42.y+coarse42.r*5.7+deposits42);
      float layer42=cliff42*mix(.5,ring42,1.-smoothstep(.2,1.7,fwidth(proj42.y)));
      float relief42=.61*coarse42.r+.39*pores42.r+.08*layer42;
      vec3 stone42=diffuseColor.rgb*clamp(.76+.98*relief42-.33*run42+.28*deposits42,.39,1.48);
      stone42+=salt42*(.08+.22*deposits42)*vec3(.42,.36,.26);
      vec3 algae42=mix(vec3(.58,.63,.62),vec3(.24,.41,.28),smoothstep(.17,.9,run42));
      float heel42=smoothstep(-.18,2.3,ht42);
      diffuseColor.rgb=stone42*mix(vec3(1.),algae42,wet42)*(.59+.41*heel42);
      `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.74+.22*relief42,.14+.21*pores42.r,wet42);
      `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      // Project a height differential onto the actual view-space tangent
      // plane, including vertical quay faces and instanced pier roofs.
      vec3 px42=dFdx(-vViewPosition),py42=dFdy(-vViewPosition);
      vec3 rx42=cross(py42,normal),ry42=cross(normal,px42);
      float det42=dot(px42,rx42);
      float amount42=(.19+.89*cliff42)*(1.-smoothstep(260.,1060.,length(vViewPosition)));
      vec3 bump42=dFdx(relief42)*rx42+dFdy(relief42)*ry42;
      normal=normalize(normal-sign(det42)*amount42*bump42/max(abs(det42),.000001));
      `)
  }
  return material
}

// Directional specular response varies between window panes, stone piers,
// mullions and tar roofs. Filter distant bays before shading thin mullions.
export function glazing42(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    vec2 bayCoord42=vec2(faWall.z/(3.22+1.1*faPoint.w),faPoint.y/3.52);
    vec2 bandPx42=clamp(fwidth(bayCoord42)*.5,.016,.52);
    vec2 edge42=mix(vec2(.31,.284),vec2(.466,.409),glass);
    vec2 room42=1.-smoothstep(edge42-bandPx42,edge42+bandPx42,abs(fract(bayCoord42)-.5));
    float glazing42=mix(room42.x*room42.y,.27+.39*glass,
      smoothstep(.19,.51,max(bandPx42.x,bandPx42.y)))*(1.-faWall.x);
    roughnessFactor=mix(.72+.18*faPoint.w,.135+.145*faPoint.w,glazing42);
    roughnessFactor=mix(roughnessFactor,.84,faWall.x);
  `)
}
