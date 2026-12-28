import * as T from './three.js'

// Orthographic light space, not a circle on the ground. A taller building
// farther up-sun can shade the wing before the nearest roof is in view.
export function shadowBudget42(small,high){
  return small ? {resolution:high?1024:768,span:122,slots:24000}
    : {resolution:high?2048:1280,span:high?182:154,slots:54000}
}

export function shadowIndices42(ranges,source,output,center,right,vertical,sun,half){
  let used=0
  for(let i=0;i<ranges.length;i+=8){
    const x=.5*(ranges[i]+ranges[i+1])-center.x
    const z=.5*(ranges[i+2]+ranges[i+3])-center.z
    const y=.5*(ranges[i+4]+ranges[i+5])-center.y
    const dx=.5*(ranges[i+1]-ranges[i]),dz=.5*(ranges[i+3]-ranges[i+2])
    const dy=.5*(ranges[i+5]-ranges[i+4])
    if(Math.abs(right.x*x+right.z*z)>half+Math.abs(right.x)*dx+Math.abs(right.z)*dz)continue
    if(Math.abs(vertical.x*x+vertical.y*y+vertical.z*z)>
      half+Math.abs(vertical.x)*dx+Math.abs(vertical.y)*dy+Math.abs(vertical.z)*dz)continue
    const along=x*sun.x+y*sun.y+z*sun.z,margin=dx+dy+dz
    if(along-margin>405||along+margin< -645)continue
    const first=ranges[i+6],count=ranges[i+7]
    if(used+count>output.length)continue
    output.set(source.subarray(first,first+count),used)
    used+=count
  }
  return used
}

// This depth-only draw references the same position buffer as the full
// survey. Only its short index list changes as the aircraft travels.
export function surveyedDepth42(scene,budget,right,vertical,direction){
  const source=scene.children.find(m=>m.geometry?.userData?.ranges42)?.geometry
  if(!source?.index)return null
  const ranges=source.userData.ranges42
  const data=new Uint32Array(Math.min(source.index.count,budget.slots))
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',source.attributes.position)
  const indices=new T.BufferAttribute(data,1)
  geo.setIndex(indices)
  const proxy=new T.Mesh(geo,new T.MeshBasicMaterial({
    colorWrite:false,depthWrite:false,side:T.DoubleSide
  }))
  proxy.name='Sunlight · surveyed walls and roofs'
  proxy.castShadow=true
  proxy.visible=false
  proxy.frustumCulled=false
  scene.add(proxy)
  const last=new T.Vector3(Infinity,Infinity,Infinity)
  let used=0
  return (enabled,center)=>{
    if(enabled&&last.distanceToSquared(center)>16*16){
      last.copy(center)
      used=shadowIndices42(ranges,source.index.array,data,center,right,vertical,direction,budget.span*.5+21)
      geo.setDrawRange(0,used)
      if(used){
        indices.clearUpdateRanges()
        indices.addUpdateRange(0,used)
        indices.needsUpdate=true
      }
    }
    proxy.visible=enabled&&used>0
  }
}