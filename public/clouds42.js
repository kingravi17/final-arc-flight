// Finite, advected cloud volumes. Three 8 x 4 slice atlases fit the previous
// 224 x 90 x 3 sprite budget, including the baked light paths. The sky dome
// supplies the distant cloud deck outside the airport.
import * as T from './three.js'
import {airportLight37} from './daylight37.js'
import {random} from './flight.js'

const X=28,Y=22,Z=32, width=8*X,height=4*Y
const clip=v=>Math.max(0,Math.min(1,v))
const smooth=v=>clip(v)**2*(3-2*clip(v))

// Resolve light extinction once per voxel at scene creation. A pixel shader
// evaluating a full second shadow ray per view step is costly on phones.
export function cloudSlice42(out,seed,index,storm,sun){
  const rand=random(seed+index*29057)
  const field=Float32Array.from({length:4096},rand)
  const stride=X*Y, density=new Float32Array(stride*Z)
  const aspect=[.34,.47,.22][index]*(storm?1.13:1)
  const depth=[.8,.94,.72][index]
  function noise(x,y,z){
    let a=Math.floor(x),b=Math.floor(y),d=Math.floor(z)
    let u=x-a,v=y-b,w=z-d
    u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w)
    const j=(a+1)&15,k=((b+1)&15)<<4,h=((d+1)&15)<<8
    a&=15;b=(b&15)<<4;d=(d&15)<<8
    return (1-w)*((1-v)*(field[d+b+a]*(1-u)+field[d+b+j]*u)+v*(field[d+k+a]*(1-u)+field[d+k+j]*u))
         + w*((1-v)*(field[h+b+a]*(1-u)+field[h+b+j]*u)+v*(field[h+k+a]*(1-u)+field[h+k+j]*u))
  }
  // A thick shared base and clustered rising cells create billowing crowns.
  // Cells stay in world coordinates, including while looking sideways.
  const cells=[[.03,.04,.04,.205,.36],[.26,-.03,-.09,.16,.28],[-.22,.025,.04,.16,.26]]
  for(let i=0;i<9;i++){
    const ang=i*2.4,reach=.12+.21*rand()
    cells.push([reach*Math.sin(ang),.13*rand()-.11,reach*Math.cos(ang),.09+.115*rand(),.15+rand()*.2])
  }
  for(let z=0;z<Z;z++)for(let y=0;y<Y;y++)for(let x=0;x<X;x++){
    const a=x/(X-1)-.5,b=y/(Y-1)-.5,d=z/(Z-1)-.5
    const i=x+y*X+z*stride
    const k=4*(x+X*(z&7)+width*(y+(z>>3)*Y))
    // The third channel is a continuous tile, independent of the light slices.
    const row=y+(z>>3)*Y
    const tu=16*((x+X*(z&7))+.5)/width,tv=16*(row-1)/(height-3)
    // Distort the fine bands with the parent eddy. The noise lattice
    // repeats every 16 cells, so matching edges stay continuous as it drifts.
    const curl=noise(tu,tv,1.7)
    const wisp=noise(tu*2+.81*curl,tv*2-.57*curl,3)
    out[k+2]=255*(.49*curl+.33*wisp+.18*noise(tu*4-wisp,tv*4+wisp,9))
    // The outer rows feather to zero. Noise repeats between the two
    // neighbouring opaque rows, where a canvas upload preserves its RGB.
    out[k]=0
    out[k+3]=row===0||row===height-1?0:255
    const limit=.494-Math.sqrt(a*a+b*b+d*d)
    if(limit<=.025||b<-.395)continue
    const u=a*6.6,v=b*3.2,w=d*6.6
    const grain=noise(u*3,v*2.8,w*3)
    const n=noise(u*1.18,v,w*1.1)*.68+grain*.32
    let lump=.08-.73*(a*a+d*d)-2.8*(b+.11)**2
    for(let p=0;p<cells.length;p++){
      const l=cells[p]
      const r=((a-l[0])**2+(d-l[2])**2)/(l[3]*l[3])+(b-l[1])**2/(l[4]*l[4])
      lump=Math.max(lump,.096*(1-r))
    }
    const edge=Math.min(lump+(n-.56)*(storm?.42:.57),b+(storm?.33:.25)+.16*(n-.5),limit-.032-.063*grain)
    // A cross-axis octave removes pockets of dry air from exposed faces.
    // Dense cores keep their original mass and continue to cast shadows.
    if(edge<-.075)continue
    const fringe=1-smooth(edge*8+.12)
    const dry=noise(w*1.54+.65*grain,v*1.88-.4*grain,u*1.69+4.2)
    const carve=fringe*((dry-.44)*1.14+(.5-grain)*.41)
    const vapor=smooth(edge*9+.31-carve)*(.37+.63*n)
    density[i]=vapor
    out[k]=255*vapor
  }
  // Each ray is sampled in world distance and projected back into the
  // stretched local bank. The side facing the sun has the least attenuation.
  // Filter only the shadow casters. Softening the extinction field reduces
  // voxel stair-steps at grazing sun angles without blurring the outline.
  // A single six-neighbour stencil is reused on all 15 light samples.
  const caster=new Float32Array(density.length)
  for(let i=stride;i<density.length-stride;i++){
    caster[i]=.58*density[i]+.07*(density[i-1]+density[i+1]+density[i-X]+density[i+X]+density[i-stride]+density[i+stride])
  }
  const sx=sun[0]*X,sy=sun[1]*Y/aspect,sz=sun[2]*Z/depth
  const scale=1/Math.max(1,Math.abs(sx),Math.abs(sy),Math.abs(sz))
  // A directional sun has one light path for the entire bank. Quantize its
  // offsets just once, instead of rounding each axis for every voxel.
  const rayX=new Int8Array(16),rayY=new Int8Array(16),rayZ=new Int8Array(16)
  for(let j=1;j<=15;j++){
    rayX[j]=Math.round(sx*scale*j)
    rayY[j]=Math.round(sy*scale*j)
    rayZ[j]=Math.round(sz*scale*j)
  }
  for(let z=0;z<Z;z++)for(let y=0;y<Y;y++)for(let x=0;x<X;x++){
    const row=y+(z>>3)*Y,k=4*(x+X*(z&7)+width*row)
    let tau=.42*caster[x+y*X+z*stride]
    for(let step=1;step<=15;step++){
      const a=x+rayX[step],b=y+rayY[step],d=z+rayZ[step]
      if(a<0||a>=X||b<0||b>=Y||d<0||d>=Z)break
      tau+=caster[a+b*X+d*stride]
    }
    out[k+1]=255*Math.exp(-tau*scale*(storm?24:17))
  }
  return {aspect,depth}
}

const vertex=`
varying vec3 vEye,vHit,vWorld;
varying vec3 vScale;
void main(){
  vec3 scale=vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
  vec3 relative=cameraPosition-modelMatrix[3].xyz;
  vEye=(relative*mat3(modelMatrix))/(scale*scale);
  vHit=position;
  vWorld=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
  vScale=scale;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`

const fragment=`
varying vec3 vEye,vHit,vWorld;
varying vec3 vScale;
uniform sampler2D volume42;
uniform vec3 sun42,sky42,light42,haze42;
uniform float opacity42,extinction42,phase42,storm42,flash42;
uniform int steps42;
vec2 eddyUV42(vec2 p){
  return vec2(p.x,(1.5+85.*fract(p.y))/88.);
}
// Fully resident RG voxels. One native trilinear lookup interpolates
// the same eight density and optical-depth neighbours without atlas seams.
uniform highp sampler3D density52;
vec2 sample42(vec3 p){
  return texture(density52, (p+.5)*vec3(27./28.,21./22.,31./32.)+
    vec3(.5/28.,.5/22.,.5/32.)).rg;
}
void main(){
  // March only the portion of the eye ray inside this ellipsoid.
  vec3 ray=normalize(vHit-vEye);
  float proj=dot(vEye,ray);
  vec3 nearest=vEye-proj*ray;
  float delta=.25-dot(nearest,nearest);
  if(delta<=0.)discard;
  delta=sqrt(delta);
  float begin=max(-proj-delta,0.),end=-proj+delta;
  if(end<=begin)discard;
  float metres=length(ray*vScale);
  float fog=extinction42*(begin+.3*(end-begin))*metres;
  if(fog>2.15)discard;
  float visible=exp(-fog*fog);
  float low=1.-smoothstep(1.45,2.15,fog);
  float facing=clamp(dot(normalize(vWorld),sun42),0.,1.);
  float forward=pow(facing,7.);
  float glow=.74+.87*forward+1.34*pow(facing,27.);
  float rim=.11+.37*forward*(1.-.68*storm42);
  float tau=(storm42*3.5+7.)*metres/max(vScale.y,.1);
  float st=(end-begin)/float(steps42);
  // Anchor ray offsets in the volume so they follow the bank through turns.
  float jitter=texture2D(volume42,eddyUV42(nearest.xz*1.4+nearest.y*vec2(.61,-.38))).b;
  vec3 stepRay=ray*st;
  float densityStep=tau*st;
  vec3 at=vEye+ray*(begin+st*(.395+.21*jitter));
  float pass=1.;
  vec3 scatter=vec3(0.);
  for(int i=0;i<12;i++){
    if(i>=steps42||pass<.026)break;
    vec3 p=at;
    vec2 scaleUV=p.xz*vec2(.85,.71)+p.y*vec2(.59,-.15)+vec2(.006,-.004)*phase42;
    float roll=texture2D(volume42,eddyUV42(scaleUV)).b-.5;
    p.y+=.021*sin(phase42+8.*p.x-5.*p.z)+.118*roll;
    p.x+=.078*roll;
    vec2 volume=sample42(clamp(p,vec3(-.499),vec3(.499)));
    if(volume.r>.006){
      // Erode the surface in three dimensions with a second noise octave.
      vec2 q=p.xz*vec2(2.35,1.5)+p.y*vec2(.27,.68)+vec2(.012,-.005)*phase42;
      q+=vec2(-.13,.11)*roll;
      float small=texture2D(volume42,eddyUV42(q)).b;
      // The existing detail lookup carves thin wisps, not the dense core.
      // Direct light follows the baked transmittance; forward scatter is
      // strongest on the exposed rim and subdued on overcast banks.
      float edge=1.-smoothstep(.068,.59,volume.r);
      float eddy=small-.5+.72*roll;
      float vapor=volume.r*max(0.,1.+.22*eddy+edge*(2.71*eddy-.077));
      float alpha=1.-exp(-vapor*densityStep);
      float sunPass=clamp(volume.g*(1.+.39*eddy),.014,1.);
      vec3 ambient=sky42*(.69+.47*p.y+.19*roll+.19*sunPass+.076*edge);
      vec3 direct=light42*glow*sunPass*(.95+rim*edge);
      scatter+=pass*alpha*(ambient+direct);
      pass*=1.-alpha;
    }
    at+=stepRay;
  }
  if(pass>.999)discard;
  vec3 col=scatter/max(.001,1.-pass);
  col=mix(haze42,col,visible)*(1.+flash42*3.5);
  gl_FragColor=vec4(col,(1.-pass)*opacity42*low*(.48+.52*visible));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

// Retries at the same field can reuse the atmospheric calculation. Retain
// only one CPU field so route changes cannot accumulate texture buffers.
// Use the WebGL2 volume upload supported by the bundled renderer.
// The compact Three build exports DataTexture but omits Data3DTexture.
// Keep the eddy noise atlas and the 3D density field owned by one layer.
export function cloudVolume52(bytes){
  const voxels=new Uint8Array(X*Y*Z*2)
  for(let z=0;z<Z;z++)for(let y=0;y<Y;y++){
    let k=4*(X*(z&7)+width*(y+(z>>3)*Y))
    let dst=2*X*(y+Y*z)
    for(let x=0;x<X;x++,k+=4){
      voxels[dst++]=bytes[k]
      voxels[dst++]=bytes[k+1]
    }
  }
  const image=new T.DataTexture(voxels,X,Y,T.RGFormat)
  image.image.depth=Z
  image.isDataTexture=false
  image.isData3DTexture=true
  image.wrapR=image.wrapT
  image.minFilter=image.magFilter=T.LinearFilter
  image.needsUpdate=true
  return image
}
let lastBake
export function cloudField42(c,scene,texture){
  const seed=((c.a?.len??306)+45)^Math.imul(c.seed|0,1597334677)
  const rand=random(seed)
  const night=c.time==='Night',gold=c.time==='Dusk'||c.time==='Dawn'
  const storm=c.vis==='Storm'||c.vis==='Rain',cruise=c.sector===1
  const small=!!globalThis.matchMedia?.('(pointer:coarse)')?.matches||globalThis.navigator?.deviceMemory<=4
  const deck=storm?(c.carrier?530:680):c.vis==='Fog'?780:c.vis==='Haze'?1020:c.wet?890:1160
  const group=new T.Group(),sun=airportLight37(c).direction
  const mesh=new T.SphereGeometry(.5,13,9)
  const key=[seed,storm,...sun].join('/')
  if(lastBake?.key!==key)lastBake={key,profiles:[]}
  const color=(dark,wet,low,day)=>new T.Color(night?dark:storm?wet:gold?low:day)
  const layers=[0,1,2].map(index=>{
    let shape
    const volume=texture(width,height,(g,w,h)=>{
      const im=g.createImageData(w,h)
      const baked=lastBake.profiles[index]
      if(baked){
        shape=baked.shape
        im.data.set(baked.data)
      }else{
        shape=cloudSlice42(im.data,seed,index,storm,sun)
        lastBake.profiles[index]={shape,data:im.data}
      }
      g.putImageData(im,0,0)
    })
    volume.colorSpace=T.NoColorSpace
    volume.wrapS=volume.wrapT=T.RepeatWrapping
    volume.flipY=volume.generateMipmaps=false
    volume.anisotropy=1
    volume.magFilter=volume.minFilter=T.LinearFilter
    const field=cloudVolume52(lastBake.profiles[index].data)
    volume.addEventListener('dispose',()=>field.dispose())
    const uniforms={
      density52:{value:field},
      volume42:{value:volume},sun42:{value:new T.Vector3(...sun)},
      sky42:{value:color(0x172335,0x596473,0x674963,0x93a8c1)},
      light42:{value:color(0x38506b,0x909bab,0xf69966,0xfff9f2)},
      haze42:{value:scene.fog?.color??new T.Color(0xa8b3bf)},
      extinction42:{value:scene.fog?.density??.00011},
      steps42:{value:small?6:10},opacity42:{value:1},phase42:{value:0},
      storm42:{value:storm?1:0},flash42:{value:0}
    }
    const m=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,
      transparent:true,depthWrite:false,side:T.BackSide})
    // Texture ownership follows both the carrier and the airport release paths.
    m.map=volume
    m.userData.shape=shape
    return m
  })
  group.userData.layers=layers
  group.userData.update42=(t=0,quality=1,hero=false,flash=0)=>{
    const steps=hero||quality<.66?5:small||quality<.86?7:12
    for(let i=0;i<layers.length;i++){
      const m=layers[i],u=m.uniforms
      u.phase42.value=t*(cruise?.007:storm?.115:.063)+i*2
      u.steps42.value=steps
      u.opacity42.value=(i===2?.77:1)*Math.min(.91,m.opacity*1.23)
      u.extinction42.value=(scene.fog?.density??.00011)*(storm?.64:.86)
      u.flash42.value=flash
    }
  }
  const count=cruise?88:storm||c.wet?38:c.vis==='Clear'?26:32
  for(let i=0;i<count;i++){
    const layer=i%3,bank=new T.Mesh(mesh,layers[layer])
    const {aspect,depth}=bank.material.userData.shape
    const size=(1030+rand()*2240)*(storm?1.15:1)
    bank.scale.set(size,size*aspect*(.83+rand()*.33),size*depth)
    const floor=deck+(layer===2?950:0)+rand()*510
    bank.position.set((rand()-.5)*12500,floor+bank.scale.y*.29,6100-rand()*(cruise?26000:13000))
    // A small bearing difference breaks up repeating cumulus outlines within a bank.
    bank.rotation.y=Math.sin(i*7.3)*.21
    if(cruise){
      bank.position.x*=11
      bank.position.z=bank.position.z*7+40000
      bank.position.y*=2.2
      bank.scale.multiplyScalar(4.1)
    }
    group.add(bank)
  }
  group.userData.update42()
  scene.add(group)
  return group
}
