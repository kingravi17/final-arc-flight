// A fictional New York river corridor, in metres. The two street grids,
// waterfront piers and landmark silhouettes are original procedural art.
// +Z points upriver, -X is Manhattan. Randomness stays local to this scene.
import * as T from './three.js'
import {facade} from './skyline.js'
import {finish53} from './finish50.js'
import {erosionMaterial42,glazing42} from './erosion42.js'
import {materialMap42} from './material42.js'

// Three crossed crowns per tree. Use four different orthographic Blender
// renders, with the original orientation, size and tint of each parcel.
function crown42(k){
  const positions=[],uv=[],normals=[]
  for(let side=0;side<3;side++){
    const a=side*Math.PI/3
    for(const [x,y] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      const radius=(x-.5)*1.38
      positions.push(Math.cos(a)*radius,y-.55,Math.sin(a)*radius)
      uv.push(((k%2)+.004+.992*x)*.5,(Math.floor(k*.5)+.004+.992*y)*.5)
      const b=new T.Vector3(Math.cos(a)*(x-.5),.6+y*.4,Math.sin(a)*(x-.5)).normalize()
      normals.push(b.x,b.y,b.z)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  return geo
}
import {random} from './flight.js'
import {obstacles,fleet} from './fleet.js'
import {hudsonBoats42} from './hudsonBoats42.js'

const brick=[0x904932,0x7d5146,0xaa7663,0x634642,0x5c5a59,0xa59687,0x97604d]
const stone=[0xc8bfb0,0x948981,0xbaaea4,0xdecdaf,0x71665e,0x9f9c92,0xb79a80]
const glass=[0x537585,0x477790,0x325465,0x84abb7,0x62757d,0x253e54,0x696967]
const leaf=[0x435330,0x697332,0x7f642d,0x3a4c2e,0x4a5531,0x686237,0x6a3d2b]
const zinc=[0x62676a,0x767774,0x414c52,0x625750,0x8d8b7d]
const square=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]
const clipped=[[-.35,-.5],[.35,-.5],[.5,-.35],[.5,.35],[.35,.5],[-.35,.5],[-.5,.35],[-.5,-.35]]
const straight=[[0,1],[1,1]]

// All terraces, building styles and oblique crowns share the same glass,
// wall and roof shader. Bake flat normals on reusable unit-size templates.
function profile(type,rings=straight,plan=square){
  const xyz=[],uv=[]
  function corner(i,[h,w,d=w,offset=0,slope=0],lid){
    const [u,v]=plan[i%plan.length]
    xyz.push(u*w+offset,h-.5+v*slope,v*d)
    uv.push(lid?1:0,type)
  }
  for(let j=1;j<rings.length;j++){
    const a=rings[j-1],b=rings[j],lid=a[0]===b[0]
    for(let i=0;i<plan.length;i++){
      corner(i,a,lid);corner(i,b,lid);corner(i+1,b,lid)
      corner(i,a,lid);corner(i+1,b,lid);corner(i+1,a,lid)
    }
  }
  for(let i=2;i<plan.length;i++){
    const cap=rings[rings.length-1]
    corner(0,cap,true);corner(i,cap,true);corner(i-1,cap,true)
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  shape.computeVertexNormals()
  shape.userData.rings42=rings
  return shape
}
function profiles(){
  return {
    loft:profile(0),slab:profile(1),walkup:profile(3),gallery:profile(9),
    deco:profile(0,[[0,1],[.25,1],[.25,.83,.84],[.76,.83,.84],[.76,.63,.69],[1,.63,.69]]),
    inset:profile(1,[[0,1],[.16,1],[.16,.73,.78,-.08],[1,.73,.78,-.08]]),
    crystal:profile(1,[[0,1],[.84,.92],[.93,.92,.92,0,.14]],clipped),
    prism:profile(1,[[0,.99],[1,.76]],clipped),
    needle:profile(1,[[0,1],[.62,.84],[.62,.63],[1,.63]]),
    wharf:profile(2)
  }
}

// Key heights are silhouette targets including crowns and antennae. Reserve
// the entire podium before filling nearby streets with ordinary properties.
const icons=[
  ['Empire',-2075,-990,124,91,443],
  ['Chrysler',-2640,-325,99,84,319],
  ['Vanderbilt',-2460,-455,112,94,427],
  ['Yards',-1020,-998,104,85,387],
  ['Edge',-930,-820,83,72,305],
  ['Yards north',-1140,-1094,78,72,267],
  ['Pencil',-2015,1430,44,54,472],
  ['Pencil east',-2340,1375,38,47,425],
  ['Crown',-1700,1215,75,70,300],
  ['Harbour',-1125,-6130,91,91,541],
  ['Financial',-1260,-6320,117,102,330],
  ['Battery',-890,-6470,88,97,224],
  ['Exchange',875,-6160,99,118,238],
  ['Jersey',1210,-5710,94,94,274],
  ['Newport',946,-4420,76,74,196]
]

// Use the same spatial hash and Arc 320 hull as the airport collisions. The
// HUD and physics query only this immutable snapshot, never live Three meshes.
// World Z is reversed exactly once, when an obstacle enters the grid.
function bankIndex42(){
  let grid=obstacles()
  const pose={x:0,z:0,h:0,roll:0,heading:0,attitude:2,gear:0}
  const terrain=[]
  function solid(kind,x,y,z,w,h,d,turn){
    // Ships have dedicated crash and rescue handling. Far skyline ridges
    // are scenery outside the river district. Omit thin paint and lights.
    if(Math.abs(x)<530||h<.3||kind==='hull'||kind==='lights'||(kind==='foliage'&&w>200))return
    const top=y+h*.5
    // Store the two flat foundations analytically. Rasterizing each five km
    // slab into eighty-metre cells would create 30,000 almost empty buckets.
    if(w>4000&&d>10000){
      terrain.push([x-w/2,x+w/2,-z-d/2,-z+d/2,top])
      return
    }
    grid.add(x,-z,w,d,top,turn,null,y-h*.5)
  }
  function building(parcel,rings,floor,turn){
    const {x,z,w,d,h}=parcel
    // A slender crown or antenna must not fill the broad podium footprint.
    // Register each vertical section between setbacks independently.
    for(let i=1;i<rings.length;i++){
      const [lo,a,b=a,dx=0]=rings[i-1]
      const [hi,A,B=A,,slope=0]=rings[i]
      if(hi<=lo)continue
      const shift=dx*w
      grid.add(x+shift*Math.cos(turn),-z+shift*Math.sin(turn),
        w*Math.max(a,A),d*Math.max(b,B),floor+(h-floor)*(hi+slope*.5),
        turn,null,floor+(h-floor)*lo)
    }
  }
  function hit42(x,h,z,roll=0,heading=0,attitude=2,gear=0){
    // No bank geometry reaches the centre channel, even at full bank.
    if(!grid||Math.abs(x)<520||h>570)return false
    for(const [lo,hi,near,far,top] of terrain)
      if(h<=top&&x>=lo&&x<=hi&&z>=near&&z<=far)return true
    pose.x=x;pose.z=z;pose.roll=roll;pose.heading=heading
    pose.attitude=attitude;pose.gear=gear
    pose.h=h-1.85*Math.min(1,Math.max(0,1-h/32))
    return !!grid.sweep(pose,pose,fleet[0])
  }
  return {solid,building,hit42,dispose(){grid=null;terrain.length=0}}
}

export function hudsonCity42(scene,c){
  const rand=random(0x48554453),pick=a=>a[Math.floor(rand()*a.length)]
  const night=c.time==='Night',twilight=night||c.time==='Dusk'||c.time==='Dawn'
  const context={...c,hudson:true,sector:0,a:{...c.a,id:'JFK'}}
  // The New York palette has its own context. Preserve the original
  // flight object as the key for the preflight 1K, 2K or 4K plate cache.
  const material=facade(context,true,scene.userData.hudsonSky42,c)
  const detailed=c.erosion42!==false
  if(material.isMeshStandardMaterial){
    const before=material.onBeforeCompile
    material.onBeforeCompile=s=>{before(s);glazing42(s)}
    material.customProgramCacheKey=()=>twilight?'river-glass-sunset':'river-glass-day'
  }
  if(twilight&&!night){
    // Sunset catches the tall glass behind the shorter brick warehouses.
    // Window groups stay fixed to their suites and dim below pixel scale.
    const compile=material.onBeforeCompile
    material.onBeforeCompile=s=>{
      compile(s)
      s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        vec2 floors42=vec2(faWall.z/(3.22+1.1*faPoint.w),faPoint.y/3.52);
        vec2 aa42=clamp(fwidth(floors42)*.46,.012,.75);
        float blur42=max(aa42.x,aa42.y);
        if(faWall.x<.5){
          vec2 bay42=abs(fract(floors42)-.5);
          vec2 shade42=1.-smoothstep(vec2(.311,.286)-aa42,vec2(.311,.286)+aa42,bay42);
          float seed42=floor(faPoint.w*516.);
          float roomHash42=faHash(floor(floors42)+seed42);
          float suite42=faHash(floor(floors42*vec2(.25,1.))+seed42);
          float occupied42=smoothstep(.61,.75,.6*suite42+.4*roomHash42);
          float visibility42=1.-smoothstep(.145,.57,blur42);
          float light42=mix(.027,occupied42*shade42.x*shade42.y,visibility42);
          vec3 tone42=mix(vec3(.98,.53,.19),vec3(.46,.64,.77),step(.64,fract(faPoint.w*28.)));
          totalEmissiveRadiance+=tone42*light42*(.34+.39*roomHash42);
          #ifdef SKY41
          if(abs(faWall.y-1.)<.1){
            vec2 dome42=vec2(fract(atan(faMirror.z,-faMirror.x)*.159155),.5+.31831*asin(clamp(faMirror.y,.009,.992)));
            vec3 rose42=textureLod(sky41,dome42,3.+blur42*2.).rgb;
            float sheen42=.023+.16*pow(clamp(faWall.w,0.,1.),3.);
            totalEmissiveRadiance+=rose42*sheen42*(.5+.5*faPoint.w)*vec3(.86,.93,1.);
          }
          #endif
        }
      `)
    }
  }
  const basic=new T.MeshLambertMaterial()
  const tidal=detailed?erosionMaterial42():basic
  const leafMap=detailed?materialMap42('canopy'):null
  const trees=new T.MeshLambertMaterial({map:leafMap,alphaTest:.29,side:T.DoubleSide})
  trees.name='Riverbank trees · four broadleaf crowns'
  trees.onBeforeCompile=s=>{
    // The park crowns use their own silhouette atlas and autumn tints.
    // Only add leaf relief to the opaque regions retained by that cutout.
    s.fragmentShader=s.fragmentShader.replace('#include <alphatest_fragment>',`
      #include <alphatest_fragment>
      #ifdef USE_MAP
        vec2 branch53=vMapUv*2.46;
        float width53=length(fwidth(branch53));
        diffuseColor.rgb=foliage53(diffuseColor.rgb,branch53,width53,0.,.62);
      #endif
    `)
    // Rounded normals light both sides. The reverse face of a leaf
    // transmits more sky light than an opaque surface.
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      if(!gl_FrontFacing)normal*=-1.;
    `)
    finish53(s,c,true,false)
  }
  const lit=new T.MeshBasicMaterial()
  const city=new T.Group()
  city.name='Hudson waterfront'
  scene.add(city)
  const skyline=scene.userData.hudsonSkyline42=[]
  scene.userData.hudsonBoats42=hudsonBoats42
  const shapes=profiles(),collision=bankIndex42()
  const batches=new Map(),points=[],colors=[],radii=[],phases=[]
  const temp=new T.Color()
  function add(kind,x,y,z,w,h,d,color,turn=0){
    if(!shapes[kind])collision.solid(kind,x,y,z,w,h,d,turn)
    if(kind==='foliage'&&detailed&&w<140&&d<150){
      kind='tree'+(Math.abs(Math.floor(3.17*x+1.77*z))%4)
      temp.setHex(color).multiplyScalar(2.14)
      color=temp.getHex()
    }
    let batch=batches.get(kind)
    if(!batch)batches.set(kind,batch=[])
    batch.push([x,y,z,w,h,d,color,turn])
  }
  function box(x,y,z,w,h,d,color,turn=0){
    add('works',x,y,z,w,h,d,color,turn)
  }
  function rock(x,y,z,w,h,d,color,turn=0){
    add('tidal',x,y,z,w,h,d,color,turn)
  }
  function band(x,y,z,w,h,d,color){
    add(twilight?'lights':'works',x,y,z,w,h,d,color)
  }
  function lamp(x,y,z,color,r=2,phase=0){
    temp.setHex(color)
    points.push(x,y,z);colors.push(temp.r,temp.g,temp.b)
    radii.push(r);phases.push(phase)
  }
  function tower(style,x,z,w,d,top,color,floor=4,turn=0){
    const h=top-floor
    add(style,x,floor+h*.5,z,w,h,d,color,turn)
    const parcel={x,z,w,d,h:top}
    collision.building(parcel,shapes[style].userData.rings42,floor,turn)
    return parcel
  }
  function mast(x,z,base,h,w=1.6){
    box(x,base+h*.5,z,w,h,w,0x817b77)
    lamp(x,base+h,z,0xff4136,4.8,.01+rand()*6)
  }
  // The Empire and Chrysler silhouettes use warm masonry, diminishing
  // setbacks and lit metal crowns. Glass towers use sloping sky gardens.
  for(const [name,x,z,w,d,h] of icons){
    skyline.push({x,z,w,d,h})
    if(name==='Empire'||name==='Chrysler'){
      const empire=name==='Empire',base=h*(empire?.73:.71)
      tower('deco',x,z,w,d,base,0xbdb09f)
      const top=h*(empire?.85:.91)
      tower('loft',x,z,w*.47,d*.53,top,0xc9c1b2,base)
      for(const s of [-1,1]){
        box(x+s*w*.306,base*.535,z,4,base*.64,d*.36,0xb8ab9b)
        for(const t of [-1,1]){
          box(x+s*w*.232,(top+base)*.5,z+t*d*.245,3,top-base,3,0xded7c9)
        }
      }
      const crown=empire?3:6
      for(let i=0;i<crown;i++){
        const r=1-i/(crown+1),y=top+(h-top)*i*.48/crown
        const size=w*r*(empire?.235:.44)
        add('steel',x,y+(h-top)*.24/crown,z,size,(h-top)*.48/crown,size,0xb6bec4)
        band(x,y,z,size+.3,1.8,size+.3,empire?0xffb36c:0xf3edcd)
      }
      mast(x,z,top+(h-top)*.48,(h-top)*.52,2.7)
    }else if(name==='Harbour'){
      tower('loft',x,z,w,d,66,0xb7b8b8)
      tower('prism',x,z,w,d,417,0x789aad,66)
      box(x,419,z,51,4,51,0xdce3df)
      add('steel',x,427,z,27,14,27,0x818988)
      mast(x,z,433,h-433,3.5)
      band(x,414,z,64,3,64,0xc4edff)
    }else if(name==='Battery'||name==='Crown'){
      tower('deco',x,z,w,d,h-28,0x968676)
      add('pyramid',x,h-14,z,w*.57,28,d*.61,0x55978c)
      lamp(x,h,z,0xff5931,4,2.6)
    }else if(name.startsWith('Pencil')){
      tower('needle',x,z,w,d,h,0x819297)
      for(let k=1;k<7;k++)box(x,h*k/7,z,w*(k<5?.93:.66),3,d*(k<5?.93:.66),0x263544)
      lamp(x,h,z,0xff4136,4,rand()*5)
    }else{
      const spire=name==='Vanderbilt'?32:0
      tower(name==='Exchange'?'inset':'crystal',x,z,w,d,h-spire,pick(glass))
      if(name==='Edge'||name==='Yards'){
        const y=h*.83
        box(x+w*.5,y,z,35,3,34,0xe7dfd5,.77)
        band(x+w*.61,y-2,z,21,1,22,0xffbb85)
        box(x+w*.44,y*.5,z-d*.17,3,y,4,0xced2d3)
      }
      if(spire)mast(x,z+d*.41,h-6-spire,spire+6,2.2)
      else lamp(x,h,z+d*.396,0xff5443,4.3,rand()*4)
    }
  }

  // Fill a staggered street grid. Shorefront parks and low piers leave the
  // avenue towers visible. Downtown clusters are separated by the Village.
  const bulge=(z,centre,width)=>Math.exp(-(((z-centre)/width)**2))
  for(const side of [-1,1]){
    const east=side<0
    box(side*3190,-1.5,-1150,5080,10.8,19400,0x48474a)
    rock(side*655,1,-1150,10,6.9,19400,0x938978)
    rock(side*670,4,-1150,26,.44,19400,0x958a75)
    box(side*679,4.45,-1150,2.5,.15,19400,0x8f5a3e)
    box(side*695,4.05,-1150,23,.21,19400,0x454040)
    for(let row=0;row<(east?15:12);row++){
      const delta=east?116:133
      const axis=side*(783+delta*row)
      const period=east?93:111
      for(let z=-10500+(row%3)*8;z<7950;z+=period){
        const mid=bulge(z,-365,1720),low=bulge(z,-6140,1080)
        const sprawl=east?.96:.91
        const slim=row>8&&rand()<.42
        const bluff=!east&&row>2?Math.min(1,Math.max(0,(z-800)/1650)):0
        const floor=4+bluff*(37+row*.95)
        const gap=(east&&row===0&&z>1870)||(row===0&&Math.abs(z+2520)<350)
        if(gap||slim||rand()>sprawl)continue
        const x=axis+(rand()-.5)*16
        const w=delta*(.46+rand()*.31)
        const d=period*(.42+rand()*.36)
        if(icons.some(k=>Math.abs(k[1]-x)<(w+k[3])*.5+12&&Math.abs(k[2]-z)<(d+k[4])*.5+12))continue
        const district=east?Math.max(mid,low,bulge(z,1550,665)*.61):Math.max(.9*low,.61*bulge(z,-4380,530))
        const focus=east?(.54+.46*Math.min(1,row*.48)):1
        const cap=east?225:159
        let height=13+(east?25:16)*rand()+cap*district*focus*rand()**2.8
        if(east&&z>1300&&z<5400&&row<8&&rand()<.43)height+=24+rand()*62
        if(!east){
          if(row===0&&z>1200)height*=.64
          // Retain low brick neighbourhoods between waterfront hotels,
          // riverside condos and the commercial centre at Exchange Place.
          const spur=.57*bulge(z,1830,507)+bulge(z,405,289)+.91*bulge(z,-1045,583)+.82*bulge(z,-2280,277)
          const frontage=1/(1+row*.36)
          const hash=Math.sin(row*875.7+z*2.3)*.5+.5
          height+=119*frontage*spur*hash**3+13*hash**3
        }
        if(row>8)height*=.89
        const h=floor+height
        const office=height>90?rand()<.62:height>30&&rand()<.27
        const style=height>83?
          (office?pick(['inset','slab','slab','prism','crystal']):pick(['loft','deco','deco','gallery'])):
          office?'slab':pick(['loft','walkup','walkup','gallery'])
        const tint=office?pick(glass):pick(style==='walkup'||rand()<.46?brick:stone)
        const yaw=(rand()-.5)*(east?.091:.17)
        const base=bluff>0?3.9:floor
        skyline.push(tower(style,x,z,w,d,h,tint,base,yaw))
        if(style!=='crystal'&&row<6&&(height>65||rand()<.27)){
          const a=w*(.14+rand()*.23),b=d*(.19+rand()*.2)
          box(x,h+1.9,z,a,3.8,b,pick(zinc),yaw)
          if(height>129&&rand()<.33)mast(x,z,h+3.8,5+rand()*12)
          if(!office&&east&&row<3&&rand()<.39){
            const u=x+.27*w,v=z-.25*d
            box(u,h+1.1,v,4.3,2.2,4.3,0x493c34)
            add('steel',u,h+5.1,v,5.6,5.8,5.6,0x684a37)
            add('cone',u,h+9,v,6.5,2,6.5,0x41464b)
          }
        }
      }
    }

    // Stepped, tree-topped rock terraces give the northern Jersey edge a
    // recognisably different profile to the Manhattan waterfront.
    if(!east){
      for(let i=0;i<37;i++){
        const z=1000+i*196,rise=Math.min(1,(z-780)/1650)
        const edge=1050+rand()*82,h=rise*(32+rand()*10)
        rock(edge+1860,h*.5+3,z,3720,h,204,0x635747)
        // Tilt ledges and vary strata along the basalt escarpment. An
        // independent stream leaves parcels, boats and beacons unchanged.
        const shale=random(72133+i)
        for(let k=0;k<8;k++){
          const front=edge-2-shale()*11
          const rise42=h*(.32+.46*shale())
          const y=3.6+rise42*.5
          rock(front,y,z-87+k*25,11+shale()*7,rise42,22+shale()*17,
            k%3===1?0x62564c:0x77685c,(shale()-.58)*.57)
        }
        box(edge+18,h*.93+3,z,49,h*.2,201,pick(leaf))
        for(let t=0;t<5;t++){
          add('foliage',edge-rand()*16,h*.98+6,z-89+t*36,36+rand()*23,16+rand()*8,49,pick(leaf),rand())
        }
      }
    }
    for(let z=-7700;z<5960;z+=340){
      const park=(east&&z>1680)||Math.abs(z+2550)<400||(!east&&z>860)
      const x=side*(park&&east?725:717)
      box(x,4.12,z,park&&east?60:21,.45,333,park?0x636945:0x66694a)
      if(park&&east)box(side*797,4.06,z,117,.48,342,0x62713a)
      for(let j=0;j<(park?13:8);j++){
        const y=7+rand()*7
        const u=side*(park&&east?710+rand()*109:710+rand()*14)
        const v=z-160+rand()*320
        add('foliage',u,4+y*.54,v,y*(.88+rand()*.63),y,y*(1+rand()*.6),pick(leaf),rand()*6)
      }
      if(park&&east&&rand()<.64){
        box(-788,4.56,z,70,.2,103,0x567952)
        box(-788,4.75,z,70,.12,1,0xd2d3b8)
      }
      // Draw the same parcels even if daylight hides the lamp sprites.
      for(let i=0;i<6;i++){
        const lampColor=rand()<.24?0xffb164:0xffd895
        const carColor=rand()<.58?pick([0xff4925,0xffe4b5]):0
        if(twilight){
          lamp(side*670,8,z-153+i*56,lampColor,2.25)
          if(carColor)lamp(side*695,5.7,z-136+i*56,carColor,1.8)
        }
      }
    }
    // Piers, piles and railings. Vary shed length and roof colour and leave
    // some uncovered for recreation. The clear centre channel stays wide.
    for(let z=-7340+(east?81:180);z<5400;z+=263+rand()*173){
      const span=48+rand()*51,depth=21+rand()*38
      const p=side*(651-span*.5),end=side*(651-span)
      rock(p,3.2,z,span,1.6,depth,0x998d7f)
      // Keep the fascia clear of the water. Shadowed piers stand on
      // individual piles with a darker fender at the tidal boundary.
      for(const a of [.2,.5,.82]){
        for(const offset of [-1,1]){
          rock(end+side*span*a,1,z+offset*depth*.403,1.6,3.4,1.72,0x59493d)
        }
      }
      rock(end+side*.54,2.83,z,1.3,.39,depth+.33,0x292725)
      for(const dz of [-.45,.45]){
        rock(end+side*1.1,1.6,z+dz*depth,2.9,5,3,0x443931)
        box(p,4.41,z+dz*depth,span,.77,.8,0xb5b2aa)
        lamp(end,5.5,z+dz*depth,east?0xff854d:0x9de3b0,2.8)
      }
      if(rand()<.57){
        const h=9+rand()*8
        tower('wharf',p,z,span*.8,depth*.68,h,pick([0xac8568,0xb19a87,0x787b85,0x6c6258]))
        box(p,h+.24,z,span*.83,.5,depth*.73,pick(zinc))
        band(p,h-2,z,span*.82,.63,depth*.69,0xffc083)
      }else if(rand()<.8){
        box(p,4.32,z,span*.82,.51,depth*.8,0x626d46)
        for(let i=-1;i<=1;i++)add('foliage',p+span*i*.24,8.1,z,12,9,13,pick(leaf),rand())
      }
    }
  }

  // Low hills beyond the Palisades and tiny, backlit apartment silhouettes
  // soften the edge of town. Keep them outside the playable corridor.
  for(const side of [-1,1]){
    const ridge=random(8203+side)
    for(let i=0;i<40;i++){
      const z=i*488-10500
      const width=2420+ridge()*950,h=66+ridge()*119
      add('foliage',side*(3990+ridge()*370),0,z,width,h*2,2010,0x313d45,ridge()*.6)
      for(let j=0;j<6;j++){
        const x=side*(2745+ridge()*310),v=z+j*73
        const top=24+ridge()*94
        box(x,top*.5,v,45+ridge()*57,top,62,0x4d565f)
      }
    }
  }
  // Hoboken's low terminal, clock and three old ferry slips, and a line
  // of rust-painted gantry cranes on the industrial shore downriver.
  tower('walkup',786,-2980,87,172,29,0x905741)
  for(const z of [-3040,-2980,-2920]){
    const slip=(z+3040)/60
    const copper=[0x496c62,0x346361,0x505553][slip]
    const beam=[0x5b5143,0x41665e,0x375650][slip]
    rock(626,3.42,z,71,1.96,38,0x886f5f)
    rock(591.2,2.59,z,1.6,.5,38.8,0x292e34)
    for(const pos of [-16,-8,0,8,16]){
      rock(593.3,.95,z+pos,2,4.1,2.1,0x564d48)
      rock(591.3,1.65,z+pos,1.3,4.9,1.26,0x474140)
      box(614.5,10.33,z+pos,1.38,12.4,.65,0x3e615a)
    }
    // Open-looking bays, transoms and deep projecting eaves.
    for(const bay of [-12,-4,4,12]){
      box(614.97,8.18,z+bay,.32,7.4,7.5,0x222c32)
      box(614.74,13.86,z+bay,.66,2.5,7.41,0x435961)
      for(const bar of [-2,0,2])box(614.26,13.86,z+bay+bar,.41,2.6,.19,0x313734)
      band(614.3,11.71,z+bay,.48,.21,6.8,0xffd79e)
      box(613.54,11.92,z+bay,3.76,.29,7.77,0x426859)
    }
    box(613.74,16.52,z,3.46,.7,35.8,0x253936)
    tower('wharf',652,z,74,34,16.4,[0x876753,0x966f56,0x695c56][slip],4.4)
    // Patinated shed roofs. The centre bay has a raised lantern and
    // the downriver berth has twin gables separated by a valley.
    const pitch=[3.6,5.4,2.6][slip]
    for(const k of slip===2?[-.25,.25]:[0]){
      const dz=z+k*36.4,span=k===0?36.4:18.2
      add('sawRoof',652,16.54+pitch*.5,dz,80,pitch,span,copper)
      box(652,16.54+pitch,dz,80.25,.38,.56,0x253a35)
      for(let r=0;r<9;r++){
        const x=616.6+r*8.8
        add('sawRoof',x,16.73+pitch*.5,dz,.23,pitch,span+.14,0x263a3c)
      }
      for(const side of [-1,1]){
        box(652,16.5,dz+side*span*.5,80.14,.61,.34,0x203536)
        for(let j=0;j<6;j++){
          const h=pitch*(1.-j/6.)
          box(611.8,16.4+h*.5,dz+side*j*span/12,.42,h,.28,beam)
        }
      }
    }
    if(slip===1){
      band(647,21.77,z,50,2.3,4.1,0xffce86)
      add('sawRoof',647,23.36,z,51,1.6,6,0x426259)
      for(let j=-3;j<=3;j++)box(647+j*7,21.79,z,.33,2.4,4.28,0x23393a)
    }
    for(const side of [-1,1]){
      const rail=z+side*18.13
      box(603,5.37,rail,24,.155,.21,beam)
      box(603,4.9,rail,24,.105,.17,beam)
      for(let k=0;k<=6;k++){
        box(591+4*k,4.87,rail,.15,1.14,.21,beam)
        if(k%3===0)add('steel',592+4*k,4.77,z+side*15.72,.92,.79,.92,0x312e29)
      }
      box(603.1,4.44,z+side*14.9,23,.052,.19,0xb78937)
      box(612.7,8.2,z+side*16,.47,8.1,.6,0x2e3c34)
      for(let t=0;t<7;t++)box(620+10*t,10.46,z+side*17.03,.74,11.9,.55,beam)
    }
    for(let t=0;t<5;t++){
      box(595.9+t*3.8,4.44,z,.093,.035,29.72,0x574c40)
      box(614.52,8.21,z+(t-2)*8,.82,7.55,.64,0x253f3a)
    }
    if(slip!==2){
      const stop=slip===1?-10:7
      add('sawRoof',604,9.27,z+stop,14,1.26,5.1,copper)
      for(const x of [598,605,610])
        for(const j of [-1,1])box(x,6.55,z+stop+j*2.2,.21,4.5,.24,beam)
    }
    band(614.8,12,z,.81,2,32,0xe0bd85)
  }
  tower('loft',702,-2994,21,21,47,0xc1b597)
  box(702,52,-2994,17,11,17,0x51736e)
  band(693,52,-2994,1.1,7,7,0xffd585)
  add('pyramid',702,64,-2994,19,16,19,0x4b6e63)
  mast(702,-2994,72,10)
  for(let j=0;j<5;j++){
    const z=-7140-j*128,h=52+rand()*22
    for(const offset of [-9,9]){
      box(677,h*.5,z+offset,5,h,4,0x9e4b31)
      box(658,h*.37,z+offset,4,h*.74,4,0x9e4b31)
    }
    box(657,h*.7,z,134,4.6,22,0xcc643a)
    box(699,h*.76,z,25,8,23,0x685a58)
    box(613,h*.47,z,1.1,h*.39,2.1,0x292731)
    lamp(594,h*.7,z,0xff4432,3)
  }

  for(const {x,z,w,d,h,type} of hudsonBoats42){
    const ferry=type==='ferry',sign=x>0?-1:1
    const paint=ferry?0xf3f0dc:type==='fire'?0xc13b29:0xeb672c
    const stack=ferry?0x27516b:0xf3eac9
    const glass=0x1e3846
    const hull=h*.217
    const toward=sign<0?Math.PI:0
    const wheel=z-sign*d*.16
    add('hull',x,hull*.42,z,w,hull*1.16,d,ferry?0x162d3c:paint,toward)
    add('hull',x,hull,z,w*1.02,.29,d,0xd5cfbb,toward)
    box(x,h*.313,z,w*.86,.186*h,d*.6,paint)
    box(x,h*.421,z,w*.89,.093*h,d*.62,glass)
    box(x,h*.48,z,w*.94,.038*h,d*.65,0xf2ebdb)
    box(x,h*.56,wheel,w*.72,.134*h,d*.21,stack)
    box(x,h*.637,wheel,w*.73,.081*h,d*.22,glass)
    box(x,h*.69,wheel,w*.8,.042*h,d*.255,0xf8ebe0)
    box(x,h*.74,z,.38,h*.51,.36,0xf5ebdf)
    box(x,h*.884,z,w*.31,.23,.37,0xd1d5ce)
    if(ferry){
      for(let j=-2;j<=2;j++)box(x,h*.416,z+j*d*.118,w*.907,.115*h,.32,paint)
      box(x,h*.59,z+sign*d*.183,w*.31,.18*h,d*.11,0xa43727)
    }else{
      box(x,h*.35,z+sign*d*.313,w*.31,h*.26,d*.1,0xd44928)
      lamp(x,h*.731,wheel,0x63baff,4.1,.01+rand()*4)
    }
    for(const s of [-1,1]){
      lamp(x+s*w*.37,h*.713,wheel,s===sign?0x48e1aa:0xff5339,2.25)
      if(twilight&&ferry)for(let j=-1;j<=1;j++)lamp(x+s*w*.45,h*.421,z+d*(j*.16+.06),0xffddaa,1.6)
    }
    lamp(x,h,z,0xfff9d4,2.6)
  }

  const detail={
    sawRoof:profile(2,[[0,1,1],[.064,1,1],[1,1,.014]]),
    works:new T.BoxGeometry(),tidal:new T.BoxGeometry(),lights:new T.BoxGeometry(),
    foliage:new T.IcosahedronGeometry(.5,0),
    steel:new T.CylinderGeometry(.48,.5,1,8),
    cone:new T.CylinderGeometry(.05,.5,1,7),
    pyramid:new T.CylinderGeometry(.015,.69,1,4,1,false,Math.PI/4),
    hull:profile(0,[[0,.81,.89],[1,1]],[
      [-.18,-.5],[.18,-.5],[.5,-.25],[.5,.46],[.43,.5],[-.43,.5],[-.5,.46],[-.5,-.25]])
  }
  const sample=new T.Object3D()
  // Four long sections per high-volume template allow frustum rejection
  // upstream and downstream. No individual building work runs in flight.
  function batch(kind,list){
    const leafy=kind.startsWith('tree')
    const shape=leafy?crown42(Number(kind.slice(-1))):shapes[kind]||detail[kind]
    const mat=leafy?trees:shapes[kind]?material:kind==='lights'?lit:(kind==='tidal'||kind==='sawRoof')?tidal:basic
    const mesh=new T.InstancedMesh(shape,mat,list.length)
    mesh.name='Hudson '+kind
    for(let i=0;i<list.length;i++){
      const [x,y,z,w,h,d,color,turn]=list[i]
      sample.position.set(x,y,z);sample.rotation.y=turn
      sample.scale.set(w,h,d);sample.updateMatrix()
      mesh.setMatrixAt(i,sample.matrix)
      mesh.setColorAt(i,temp.setHex(color))
    }
    mesh.receiveShadow=true
    mesh.computeBoundingSphere()
    city.add(mesh)
  }
  for(const [kind,list] of batches){
    if(list.length<560||kind==='works'||kind==='tidal'){batch(kind,list);continue}
    const sections=[[],[],[],[]]
    for(const row of list){
      const i=(row[0]>0?2:0)+(row[2]<-1600?1:0)
      sections[i].push(row)
    }
    for(const part of sections)if(part.length)batch(kind,part)
  }

  // One point batch for the lit waterfront, ferries and aviation beacons.
  // Point diameter is distance-limited so the far shore cannot sparkle.
  const lights=new T.BufferGeometry(),clock={value:0}
  lights.setAttribute('position',new T.Float32BufferAttribute(points,3))
  lights.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  lights.setAttribute('glow42',new T.Float32BufferAttribute(radii,1))
  lights.setAttribute('phase42',new T.Float32BufferAttribute(phases,1))
  const lamps=new T.PointsMaterial({vertexColors:true,sizeAttenuation:false,
    depthWrite:false,transparent:true,blending:T.AdditiveBlending})
  lamps.onBeforeCompile=s=>{
    s.uniforms.clock42=clock
    s.vertexShader='uniform float clock42;attribute float glow42;attribute float phase42;varying float fade42;\n'+
      s.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        float range42=max(-mvPosition.z,1.);
        float blink=phase42>0.?.16+.84*smoothstep(.67,.96,cos(clock42*4.+phase42)):1.;
        fade42=blink*(1.-smoothstep(2000.,7700.,range42));
      `).replace('gl_PointSize = size;','gl_PointSize = clamp(glow42*size*sqrt(1460./range42),1.,9.);')
    s.fragmentShader='varying float fade42;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 delta42=gl_PointCoord*2.-1.;
      float intensity42=max(0.,1.-dot(delta42,delta42));
      diffuseColor.a*=intensity42*intensity42*fade42;
      #include <opaque_fragment>
    `)
  }
  const beacons=new T.Points(lights,lamps)
  beacons.name='Hudson beacons'
  city.add(beacons)
  // releaseScene disposes each unique geometry exactly once.
  detail.works.addEventListener('dispose',collision.dispose)
  scene.addEventListener('dispose',collision.dispose)
  const update=f=>{clock.value=f?.t??f?.time??0}
  update.hit42=collision.hit42
  return update
}
