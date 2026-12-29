// Model-space dimensions. These parts reuse the shared instance buffers
// instead of adding a scene node or material for each address.
export function detailMesh47(type,slab,panel){
  const sun=[.67,.629,.54],slate=[.116,.135,.136],trim=[.32,.36,.39]
  if(type==='tanks'){
    const barrel=(x,z,r,h,color)=>{
      const n=9
      for(let j=0;j<n;j++){
        const a=j*Math.PI*2/n,b=(j+1)*Math.PI*2/n
        const point=(angle,y,f=1)=>[x+r*f*Math.cos(angle),y,z+r*f*Math.sin(angle)]
        panel(point(a,.14),point(a,h),point(b,h),point(b,.14),color,.73)
        panel(point(a,h),point(a,h+.14,.65),point(b,h+.14,.65),point(b,h),color,1.2)
        panel(point(a,h+.14,.65),[x,h+.15,z],[x,h+.15,z],point(b,h+.14,.65),color,.9)
      }
    }
    slab(.04,0,.03,.93,.155,.69,[.37,.34,.315])
    barrel(.206,.03,.218,.85,[.075,.107,.135])
    barrel(-.179,-.053,.143,.59,[.22,.31,.31])
    slab(.0,.162,.29,.69,.06,.054,sun)
    slab(.08,.215,.29,.026,.49,.046,trim)
  }else if(type==='awning'){
    // Overhanging fabric, a striped scalloped edge, shop window and mullions.
    slab(0,-.025,-.023,1,.88,.038,[.049,.089,.121])
    for(let j=-2;j<3;j++)slab(j*.235,.014,-.056,.012,.88,.045,trim)
    for(let j=0;j<7;j++){
      const x=-.5+j/7,y=x+1/7
      const tint=j%2===0?[.86,.89,.81]:[.47,.54,.46]
      panel([x,1,0],[y,1,0],[y,.835,-1],[x,.835,-1],tint,1)
      panel([x,.835,-1],[y,.835,-1],[y,.75,-1],[x,.75,-1],tint,.73)
    }
  }else if(type==='fins'){
    // A dark recessed bay flanked by vertical fins, with a lighter crown.
    slab(0,0,-.18,.96,1,.33,[.084,.164,.221])
    for(const s of [-1,1])slab(s*.451,0,-.49,.095,1,.975,sun)
    slab(0,.928,-.52,1,.043,.99,trim)
    slab(0,.979,-.46,1,.021,.87,sun)
  }else if(type==='trellis'){
    slab(0,0,0,.93,.1,.76,slate)
    for(const x of [-.41,.41])for(const z of [-.32,.32])
      slab(x,.09,z,.05,.69,.05,trim)
    for(const z of [-.32,.32])slab(0,.74,z,.99,.069,.037,sun)
    for(let j=0;j<6;j++)slab((j-2.5)*.166,.80,0,.105,.061,.93,[.58,.39,.235])
  }
}
