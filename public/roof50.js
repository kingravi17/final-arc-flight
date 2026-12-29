// Cosmetic rooftop equipment on real horizontal sections. Normalized to
// ±0.5 in plan, 0..1 in height. Reuse the four existing instance buffers.
// A dark apron underneath keeps contact readable when shadows are off.
export function roof50(type,slab,panel,tri){
  const enamel=[.43,.414,.36],zinc=[.24,.27,.265],trim=[.51,.50,.43]
  const charcoal=[.058,.064,.068],joint=[.025,.034,.038],slate=[.105,.143,.151]
  const pad=(x,z,w,d)=>slab(x,0,z,w,.056,d,charcoal)
  if(type==='roofs'){
    // Stairwell, recessed door, flashing and a distinct condenser with fan.
    pad(-.175,-.03,.64,.85)
    slab(-.175,.048,-.03,.554,.78,.736,enamel)
    slab(-.175,.813,-.03,.61,.093,.795,slate)
    slab(-.175,.905,-.03,.598,.043,.782,trim)
    const door=(x0,x1,y0,y1,tone)=>panel([x0,y0,.34],[x1,y0,.34],[x1,y1,.34],[x0,y1,.34],tone,.64)
    door(-.36,-.159,.05,.692,charcoal)
    for(const y of [.59,.68])door(-.078,.046,y,y+.056,slate)
    slab(-.286,.947,-.17,.185,.041,.28,zinc)
    pad(.304,.18,.36,.515)
    slab(.304,.05,.18,.309,.38,.446,zinc)
    slab(.304,.426,.18,.311,.03,.45,trim,true)
    for(let j=0;j<8;j++){
      const p=i=>[.304+.131*Math.cos(i*Math.PI/4),.464,.18+.177*Math.sin(i*Math.PI/4)]
      tri(p(j+1),p(j),[.304,.465,.18],j%2===0?joint:charcoal)
    }
  }else if(type==='tanks'){
    // Ribbed rotomoulded water tank, lid, pump housing and supply pipe.
    pad(-.128,.02,.71,.91)
    const at=(j,y,r=1)=>[-.128+.302*r*Math.cos(j*Math.PI/5),y,.02+.402*r*Math.sin(j*Math.PI/5)]
    const tank=[.035,.047,.05],bands=[.081,.103,.108]
    for(let j=0;j<10;j++){
      for(const [lo,hi,r,s,color] of [[.05,.56,.96,1,tank],[.56,.629,1.025,1.025,bands],
        [.629,.836,1,.96,tank],[.836,.932,.96,.56,bands]]){
        panel(at(j,lo,r),at(j,hi,s),at(j+1,hi,s),at(j+1,lo,r),color,.92)
      }
      tri(at(j+1,.932,.56),at(j,.932,.56),[-.128,.98,.02],tank)
    }
    slab(.321,0,-.18,.252,.47,.445,zinc)
    slab(.321,.47,-.18,.294,.044,.488,trim,true)
    slab(.277,.025,.19,.026,.747,.043,trim)
    slab(.194,.743,.19,.192,.037,.043,trim)
  }else if(type==='panels'){
    // Two sloped PV tables. Cell stripes and rails share the exact incline.
    pad(-.03,0,.936,.9)
    for(const base of [-.23,.23]){
      const a=base-.194,b=base+.194
      const slope=(x,y,hue,k,l=a,r=b,up=0)=>{
        const pt=(u,v)=>[u,.70-(v-a)*1.04+up,v]
        panel(pt(x,l),pt(x,r),pt(y,r),pt(y,l),hue,k)
      }
      const face=[.036,.084,.16]
      slope(-.494,.438,zinc,1)
      for(let j=0;j<4;j++){
        const u=-.483+j*.227
        slope(u,u+.215,face,.62+j*.13,a+.018,b-.018,.014)
      }
      slope(-.482,.413,trim,.8,base-.005,base+.005,.02)
      panel([.435,.038,a],[-.49,.038,a],[-.49,.697,a],[.435,.697,a],charcoal,.73)
      for(const x of [-.38,.32])slab(x,.054,base,.036,.424,.039,slate)
    }
  }else{
    // A roof terrace beneath a stepped two-tone timber shade structure.
    pad(0,0,.976,.947)
    slab(0,.048,0,.89,.04,.89,[.294,.227,.166],true)
    for(const x of [-.395,.395])for(const z of [-.337,.337])
      slab(x,.06,z,.039,.828,.061,slate)
    for(const z of [-.337,.337])slab(0,.836,z,.96,.08,.067,charcoal)
    for(let j=0;j<5;j++){
      const x=(j-2)*.184
      slab(x,.91,0,.142,.09,.916,j%2?[.40,.229,.106]:[.49,.314,.185])
    }
  }
}

// Stable local variants, scaled to the inscribed free area. Seeded lateral
// offsets and axis reversals keep furniture clear of walls and ledges.
export function furnish50(put,instances,room,local){
  // Cap combined submitted triangles, including on dense Indian tiles.
  // Each tier remains inside the pre-existing four-prototype envelope.
  const available={}
  let triangles=room('roofs')*146
  for(const k of ['roofs','panels','tanks','trellis'])available[k]=room(k)
  return (x,z,top,cs,sn,radius,high,seed)=>{
    const house=high<27
    const kind=house&&seed<(local?.32:.15)?'tanks':
      seed>.856&&house?'trellis':seed>.60?'panels':'roofs'
    const mesh=instances[kind],cost=mesh.geometry.index.count/3
    if(mesh.count>=available[kind]||triangles<cost)return
    const size=Math.min(kind==='tanks'?4.1:kind==='panels'?8.9:6.85,radius)*(.77+.23*((seed*231)%1))
    const w=size*(1.16+.22*((seed*93)%1)),d=size*(.89+.16*((seed*107)%1))
    const height=Math.min(kind==='tanks'?2.55:kind==='panels'?2.01:3.48,
      size*.47+1.02,high*.225+1.15)*(.85+.15*((seed*117)%1))
    // Leave enough clearance for any corner under any orientation.
    const slack=Math.max(0,radius*.95-Math.hypot(w,d)/2)
    const sign=(seed*31)%1<.5?-1:1
    if((seed*19)%1<.39){const old=cs;cs=-sn;sn=old}
    const u=slack*Math.cos(seed*53),v=slack*Math.sin(seed*53)
    const tint=.71+.37*((seed*81)%1)
    triangles-=cost
    put(kind,x+u,z+v,top-.035,cs*sign,sn*sign,w,height,d,
      tint*(.87+.20*((seed*71)%1)),tint,tint*(.82+.29*((seed*67)%1)))
  }
}
