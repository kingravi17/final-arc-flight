// Join nearby stretches that share actual endpoints. No straight-line shortcuts
// across junctions, rivers or overpasses. Use a stable lane phase in game time.
function endpoint(a,i,s){
  const d=a[i+5]*s*.5
  return Math.round((a[i]+d*a[i+3])*2)+','+Math.round((a[i+1]+d*a[i+4])*2)+','+Math.round(a[i+2]+d*a[i+7])
}
export function routes46(roads,limit){
  const task=routesSteps52(roads,limit)
  for(;;){const r=task.next();if(r.done)return r.value}
}
export function* routesSteps52(roads,limit){
  let count=0
  const starts=new Map(),ends=new Map()
  for(const road of roads){
    if(!(++count&63))yield
    const [a,i]=road
    const slope=road[2]||0
    road[2]=endpoint(a,i,-1);road[3]=endpoint(a,i,1);road[4]=slope
    starts.set(road[2],road)
    ends.set(road[3],road)
  }
  const used=new Set(),out=[]
  function link(prev,curr){
    if(!curr||used.has(curr))return false
    const [a,i]=prev,[b,j]=curr
    return Math.abs(a[i+6]-b[j+6])<3&&a[i+3]*b[j+3]+a[i+4]*b[j+4]>.89
  }
  for(const lane of roads){
    if(!(++count&63))yield
    if(used.has(lane))continue
    const path=[lane]
    used.add(lane)
    let last=lane
    for(let n=0;n<5;n++){
      const next=starts.get(last[3])
      if(!link(last,next))break
      path.push(next);used.add(next);last=next
    }
    last=lane
    for(let n=0;n<5;n++){
      const prev=ends.get(last[2])
      if(!link(last,prev))break
      path.unshift(prev);used.add(prev);last=prev
    }
    const length=path.reduce((s,[a,i])=>s+a[i+5],0)
    if(length<36)continue
    const [a,i]=path[0],seed=Math.floor(Math.abs(a[i]*3.8+a[i+1]*.4))
    out.push({path,length,seed})
    if(out.length===limit)break
  }
  return out
}
export function vehicle46(route,time,paint,put){
  const {path,length,seed}=route
  const dir=seed%2?1:-1
  const t=(time*(7+seed%10)+seed)%(length+27)
  if(t>length)return
  let p=dir===1?t:length-t
  for(const [a,i,,,slope] of path){
    if(p>a[i+5]){p-=a[i+5];continue}
    const cs=a[i+3],sn=a[i+4],side=a[i+6]*.195*dir,grade=a[i+7],along=p-a[i+5]*.5
    const rgb=paint[seed%paint.length]
    const fade=Math.min(1,t*.13,(length-t)*.13)
    put('cars',a[i]+cs*along+sn*side,a[i+1]+sn*along-cs*side,
      a[i+2]+.285+along*grade+side*(slope||0),cs*dir,sn*dir,4.1+seed%4*.24,1.64,1.89,rgb[0],rgb[1],Math.round(rgb[2]*255)+fade*.5,grade*dir,(slope||0)*dir)
    return
  }
}
