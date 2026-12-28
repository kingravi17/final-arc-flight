import * as T from './three.js'
import {hudsonCity42} from './hudsonCity42.js'
import {river42} from './river42.js'
import {materialMap42} from './material42.js'

// A short Cycles simulation of spray is sampled in local impact time.
// Three offset fans follow the actual first water contact, never the camera.
function spray42(scene){
  const sheet=materialMap42('splash')
  const geometry=new T.PlaneGeometry(1,1)
  const fans=[-1,0,1].map(side=>{
    const material=new T.ShaderMaterial({
      uniforms:{sheet42:{value:sheet},frame42:{value:0},gain42:{value:0}},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
      varying vec2 coord42;
      void main(){
        coord42=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader:`
      varying vec2 coord42;
      uniform sampler2D sheet42;
      uniform float frame42,gain42;
      float fan(float phase){
        vec2 cell=vec2(mod(phase,4.),3.-floor(phase*.25));
        return texture2D(sheet42,(cell+.015+.97*coord42)*.25).g;
      }
      void main(){
        float frame=floor(frame42);
        float l=mix(fan(frame),fan(min(15.,frame+1.)),fract(frame42));
        gl_FragColor=vec4(.95,.83,.72,clamp(l*gain42,0.,.91));
      }`
    })
    const mesh=new T.Mesh(geometry,material)
    mesh.frustumCulled=false
    mesh.visible=false
    mesh.renderOrder=6
    scene.add(mesh)
    return {mesh,side}
  })
  return (f,cam,reduced)=>{
    const m=f.contact
    const age=f.t-f.touch
    for(const {mesh,side} of fans){
      const t=age-(side?.048:0)
      mesh.visible=!!m&&t>=0&&t<1.204&&sheet.image.width>2&&(!reduced||!side)
      if(!mesh.visible)continue
      const impact=Math.min(1.7,.59+m.sink/1000+.22*m.speed/145)
      const phi=(f.course42??f.heading)*Math.PI/180
      const width=(side?15:22)*impact
      const height=(side?13:17)*impact
      const run=Math.min(t,.13)*m.speed*.29+(side?4:-3)
      mesh.position.set(m.offset+Math.cos(phi)*side*6.1+Math.sin(phi)*run+.48*f.wind*t,
        height*.485,-m.td-Math.cos(phi)*run+Math.sin(phi)*side*6.1)
      mesh.scale.set(width,height,1)
      mesh.rotation.y=Math.atan2(cam.position.x-mesh.position.x,cam.position.z-mesh.position.z)
      mesh.material.uniforms.frame42.value=t/.08
      mesh.material.uniforms.gain42.value=(reduced?.31:.68)*Math.min(1,t*23,(1.205-t)*3.6)
    }
  }
}
export function riverScene(scene,c){
  const city=hudsonCity42(scene,c)
  c.bankHit42=city?.hit42
  const river=river42(scene,c)
  const crown=spray42(scene)
  return (f,camera,quality,reduced,jet)=>{
    city?.(f,camera,quality)
    river(f,camera,quality,reduced,jet)
    crown(f,camera,reduced)
  }
}
