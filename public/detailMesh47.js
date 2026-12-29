// Model-space dimensions. These parts reuse the shared instance buffers
// instead of adding a scene node or material for each address.
export function detailMesh47(type,slab,panel){
  const sun=[.67,.629,.54],trim=[.32,.36,.39]
  if(type==='awning'){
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
  }
}
