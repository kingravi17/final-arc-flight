// Turbofan hot cores and bypass stream. Each side uses delivered power,
// not the lever command. The unpowered emergency jet has cold nozzles.
import * as T from './three.js'

export function exhaustPower42(c,f,side){
  if(f.fuelOut||f.crash||f.impact||c.hudson||c.sortie?.powerOut||c.sortie?.id==='energy')return 0
  if((f.engineAt32||f.thrustScale32===.5)&&side===(f.rightOut32?1:-1))return 0
  const n=Math.min(1,Math.max(0,(f.power||0)*.01))
  return n*(.24+.76*n)*(1-.75*Math.min(1,Math.max(0,f.reverse||0)))
}

// Concentric hot-section seams, centerbody cooling slots and reinforcing
// ribs, batched once for both engines. Core metal gets the same sun and
// reflected sky as the wing. Only visible on the full player model.
export function hotSection42(jet){
  const pos=[],tints=[],step=Math.PI/24
  const [sx,sy]=jet.userData.radial51??[1,1]
  const color=new T.Color()
  for(const side of [-1,1]){
    const x=side*5.78
    const ring=(a,r,d)=>[x+sx*r*Math.cos(a),1.96+sy*r*Math.sin(a),d]
    const face=(a,b,c,d,paint,gain)=>{
      color.setHex(paint).multiplyScalar(gain)
      for(const v of [a,b,c,c,b,d]){
        pos.push(...v)
        tints.push(color.r,color.g,color.b)
      }
    }
    for(let j=0;j<48;j++){
      const a=j*step,b=a+step,grain=.86+.14*Math.sin(j*5.1)
      face(ring(a,.75,-1.337),ring(b,.75,-1.337),
        ring(a,.684,-1.161),ring(b,.684,-1.161),j%3===0?0x76665e:0x564e50,grain)
      face(ring(a,.685,-1.16),ring(b,.685,-1.16),
        ring(a,.657,-1.158),ring(b,.657,-1.158),0xa4998e,grain)
      face(ring(a,.556,-1.15),ring(a+.095,.556,-1.15),
        ring(a+.016,.381,-1.143),ring(a+.042,.381,-1.143),0x433f3e,grain)
      if(j%3===0)face(ring(a,.795,-1.83),ring(a+.035,.795,-1.83),
        ring(a,.745,-1.32),ring(a+.035,.745,-1.32),0x897462,grain)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  g.computeVertexNormals()
  const m=new T.MeshStandardMaterial({roughness:.49,metalness:.68,vertexColors:true,side:T.DoubleSide})
  const pair=new T.Mesh(g,m)
  pair.name='Turbofan · hot section'
  pair.receiveShadow=true
  jet.add(pair)
}

// Project a pair of finite conical streams into the already rendered depth
// pass. No framebuffer copies, particles or additional scene renders.
export function plumeProjector42(){
  const p=new T.Vector3()
  return (jet,cam,clip,c,f,side,from,to)=>{
    const power=exhaustPower42(c,f,side)
    from.w=0
    to.w=0
    if(power<.018)return
    function sample(out,z,offset){
      p.set(side*5.78+offset,1.96+.014*(z+1),z).applyMatrix4(jet.matrixWorld)
      const range=p.distanceTo(cam.position)
      p.applyMatrix4(clip)
      if(p.z<0||p.z>=1||range>260)return false
      out.set(p.x*.5+.5,p.y*.5+.5,range,power)
      return true
    }
    if(!sample(from,-1.13,0)||!sample(to,4+10*power,(c.cross||0)*.017)){
      from.w=0
      return
    }
    to.w=.5*cam.projectionMatrix.elements[5]*jet.scale.x
  }
}

export const refraction42=`
uniform vec4 coreL42,tipsL42,coreR42,tipsR42;
uniform float seconds;
vec2 hotAir42(vec4 a,vec4 b,float depth){
  if(a.w<=.0)return vec2(0.);
  vec2 m=(coord-a.xy)/pixel;
  vec2 ray42=(b.xy-a.xy)/pixel;
  float along=clamp(dot(m,ray42)/max(dot(ray42,ray42),.12),0.,1.);
  vec2 q=m-ray42*along;
  float dist=mix(a.z,b.z,along);
  float radius=b.w*(.82+1.47*along)/(max(dist,1.)*pixel.y);
  float rr=dot(q,q)/max(radius*radius,.0001);
  if(rr>=1.||depth<dist-.12)return vec2(0.);
  float phase=seconds*(8.+11.*a.w)-along*17.;
  vec2 domain=q/max(radius,.1);
  vec2 swirl=sin(domain.xy*11.+phase+sin(9.*domain.yx-phase*.49))+
    .58*cos(domain.yx*23.+phase*1.42);
  float lift=(1.-smoothstep(.08,1.,rr))*(1.-smoothstep(.35,1.,along));
  return pixel*swirl*(lift*a.w*min(3.8,radius*.086));
}
`
