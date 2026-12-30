import * as T from './three.js'
import {terrainSource} from './surface15.js'
import {finish53} from './finish50.js'

// One texture for all building batches and the ground, with no frame-blocking
// upload and no dependency on the network for the silhouettes or collisions.
export function district48(c,phone=false){
 const grove49={value:1}
 let last49
 function fade49(quality,now=performance.now()){
   const dt=last49===undefined?0:Math.max(0,Math.min(70,now-last49))
   last49=now
   const target=quality<.75?0:1
   const step=dt/640
   grove49.value=Math.min(grove49.value+step,Math.max(grove49.value-step,target))
   return grove49.value>0
 }
 const sheet={value:null},night={value:c.time==='Night'?1:(c.time==='Dusk'||c.time==='Dawn') ? .32 : 0}
 let dead=false
 if(!globalThis.navigator?.connection?.saveData&&typeof Image!=='undefined'){
   terrainSource('distance48').then(image=>{
     if(dead||!image||image.naturalWidth!==1024||image.naturalHeight!==1024)return
     const texture=new T.CanvasTexture(image)
     texture.colorSpace=T.SRGBColorSpace
     texture.name='Mapped distant districts'
     texture.anisotropy=2
     texture.needsUpdate=true
     sheet.value=texture
   })
 }
 const material=new T.MeshBasicMaterial({vertexColors:true})
 material.name='Distant streetscape'
 material.customProgramCacheKey=()=> 'distant-shell-49-'+Number(phone)
 material.onBeforeCompile=s=>{
   s.uniforms.farAtlas48=sheet
   s.uniforms.night48=night
   s.uniforms.grove49=grove49
   const decl='uniform float grove49; varying float density49; varying float block53; varying vec2 plot48;\n'
   s.vertexShader=decl+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      plot48=uv;
      // Subtract the facade height to recover the constant elevation of
      // this footprint, even on the sloping roofs. Never hash a view ray.
      block53=fract((position.y-uv.y)*.75563);
      density49=1.;
      if(uv.x>1.5){
        // Let the larger clustered models emerge as the camera moves in.
        float howFar48=distance(position.xz,cameraPosition.xz);
        density49=grove49*smoothstep(${phone?'210.,540.':'340.,740.'},howFar48);

      }
   `)
   s.fragmentShader=decl+'uniform sampler2D farAtlas48; uniform float night48;\n'+s.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     if(plot48.x<0.){
       // Row contrast integrates back to a stable average when floors
       // project to less than a pixel. UV distances are in real metres.
       vec2 metres48=vec2(-plot48.x-1.,plot48.y);
       vec2 bays48=metres48*mix(vec2(.244,.269),vec2(.507,.356),block53);
       float scale53=max(fwidth(metres48.x),fwidth(metres48.y));
       if(scale53<1.35)diffuseColor.rgb=patina53(diffuseColor.rgb,metres48,scale53,block53,
                                                 .57*(1.-night48));
       vec2 d48=clamp(fwidth(bays48),.01,1.1);
       vec2 edge48=abs(fract(bays48)-.5);
       vec2 border48=1.-smoothstep(vec2(.29,.25)-d48*.42,vec2(.29,.25)+d48*.42,edge48);
       float fades48=1.-smoothstep(.39,1.05,max(d48.x,d48.y));
       float pane48=mix(.31,border48.x*border48.y,fades48)*(.69+.31*block53);
       vec3 glass48=vec3(.044,.086,.12)*(.68+.21*sin(metres48.y*.38));
       diffuseColor.rgb=mix(diffuseColor.rgb,glass48*(1.-night48*.88),pane48*.83);
       diffuseColor.rgb*=.55+.45*smoothstep(-.6,1.25,metres48.y);
       if(night48>.01){
         vec2 paneID=floor(bays48);
         float lamp=fract(sin(dot(paneID,vec2(7.89,23.61)))*347.65);
         diffuseColor.rgb+=vec3(.52,.286,.10)*mix(.112,step(.71,lamp),fades48)*pane48*night48;
       }
     }else{
       bool leafy48=plot48.x>1.5;
       // Screen-door coverage retains opaque depth. Keep each crown
       // fixed on its root while the high-detail foliage takes its place.
       if(leafy48 && density49<.999 && density49<=fract(dot(gl_FragCoord.xy,vec2(.754877666,.569840296))))discard;
       vec2 st48=vec2(plot48.x-(leafy48?2.:0.),plot48.y);
       vec3 paint48=leafy48?vec3(.113,.234,.075):vec3(.30,.283,.245);
       if(textureSize(farAtlas48,0).x==1024){
         vec2 da48=dFdx(st48),db48=dFdy(st48);
         float mip48=clamp(log2(max(1.,max(length(da48),length(db48))*829.)),0.,6.);
         vec3 ink48=textureLod(farAtlas48,st48,mip48).rgb;
         // Gentle contrast for small roofs and thin leaf shadows.
         paint48=mix(paint48,ink48,leafy48?.79:.88);
       }
       if(leafy48){
         // The seven-sided crowns span one UV disk of radius .105.
         float pixel53=length(fwidth(st48))*4.3;
         paint48=foliage53(paint48,st48*4.3,pixel53,0.,.71);
       }
       diffuseColor.rgb*=paint48*(leafy48?1.09:1.27);
     }
   `)
   finish53(s,c,true,true)
 }
 return {sheet,material,fade49,dispose(){
   dead=true
   sheet.value?.dispose()
   sheet.value=null
   material.dispose()
 }}
}

let template52
export function sphere52(g,data){
 const s=data.sphere52
 if(!s)return
 if(!template52){
   const box=new T.BoxGeometry(1,1,1)
   box.computeBoundingSphere()
   template52=box.boundingSphere
   box.dispose()
 }
 g.boundingSphere=template52.clone()
 g.boundingSphere.center.set(s[0],s[1],s[2])
 g.boundingSphere.radius=s[3]
}
export function makeDistrict48(data,material,key){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(data.vertices,3))
 g.setAttribute('uv',new T.BufferAttribute(data.uv,2))
 g.setAttribute('color',new T.BufferAttribute(data.colour,3,true))
 g.setIndex(new T.BufferAttribute(data.indices,1))
 sphere52(g,data)
 const mesh=new T.Mesh(g,material)
 mesh.name='Street infill '+key
 mesh.userData.wallElements=data.metrics[2]
 mesh.userData.allElements=data.indices.length
 return mesh
}

// The north-up mosaic retains surveyed features. Add roof-scale variation
// over illuminated urban pixels and canopy texture on green land only.
// A low-confidence pixel, water, or the runway strip gets no new buildings.
export const ground48=`
  if(textureSize(farAtlas48,0).x==1024){
    float d48=1./gl_FragCoord.w;
    vec3 col48=rgb45/max(tone45,vec3(.04));
    float l48=dot(col48,vec3(.26,.59,.15));
    float foliage48=smoothstep(.008,.07,col48.g-col48.r)*smoothstep(.012,.048,col48.g-col48.b);
    float occupied48=smoothstep(.097,.23,l48)*smoothstep(-.049,.005,col48.r-col48.b)
                   *(1.-smoothstep(.041,.135,col48.r-col48.g));
    float clear48=smoothstep(240.,610.,abs(terrain45.x))+step(6550.,abs(terrain45.y));
    float fade48=smoothstep(410.,1580.,d48)*(1.-smoothstep(5400.,9100.,d48));
    float coverage48=max(occupied48,foliage48)*fade48*min(1.,clear48);
    if(coverage48>.022){
      // Hash cells in ground space, so the pattern stays fixed on turns
      // and is continuous where the mesh origin is re-centred.
      vec2 p48=mat2(.934,-.357,.357,.934)*terrain45*.00778;
      vec2 id48=floor(p48),q48=fract(p48)-.5;
      float region48=fract(sin(dot(id48,vec2(7.71,3.97)))*641.54);
      if(region48>.50)q48=q48.yx;
      if(fract(region48*7.)>.50)q48.x=-q48.x;
      bool grove48=foliage48>occupied48;
      vec2 base48=grove48?vec2(.75,.25):l48>.28&&region48>.27?vec2(.25):region48<.39?vec2(.75):vec2(.25,.75);
      float pix48=clamp(log2(max(1.,d48*.00255)),0.,5.9);
      vec2 sample48=base48+q48*(.482-.00088*exp2(pix48));
      vec3 tile48=textureLod(farAtlas48,sample48,pix48).rgb;
      float mean48=dot(tile48,vec3(.26,.59,.15));
      float delta48=clamp((mean48-(grove48?.112:.229))*2.65,-.56,.52);
      vec3 local48=mix(rgb45*(1.+delta48),tile48*tone45,grove48?.36:.28);
      rgb45=mix(rgb45,local48,coverage48*.79);
    }
  }
`

