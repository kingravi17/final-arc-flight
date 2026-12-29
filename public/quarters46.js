// Split the city index into spatial draw ranges in the worker. Each range
// reuses the vertex buffers. The renderer culls it independently against the
// eye and shadow frusta. Physics retains the full, uninterrupted footprint set.
export function quarters46(geometry,ranges,corners){
  const index=geometry.indices, list=[]
  const n=ranges.length>8*920?3:ranges.length>8*155?2:1
  const x0=Math.min(corners[0],corners[2],corners[4],corners[6])
  const z0=Math.min(corners[1],corners[3],corners[5],corners[7])
  const sx=n/(Math.max(corners[0],corners[2],corners[4],corners[6])-x0)
  const sz=n/(Math.max(corners[1],corners[3],corners[5],corners[7])-z0)
  const bin=v=>Math.max(0,Math.min(n-1,Math.floor(v)))
  const groups=Array.from({length:n*n},()=>[])
  for(let i=0;i<ranges.length;i+=8){
    const x=(ranges[i]+ranges[i+1])*.5,z=-(ranges[i+2]+ranges[i+3])*.5
    groups[bin((x-x0)*sx)+n*bin((z-z0)*sz)].push(i)
  }
  const sorted=new index.constructor(index.length)
  let cursor=0
  for(const group of groups){
    if(!group.length)continue
    const start=cursor
    let x0=Infinity,z0=Infinity,h0=Infinity,x1=-Infinity,z1=-Infinity,h1=-Infinity
    for(const i of group){
      x0=Math.min(x0,ranges[i]);x1=Math.max(x1,ranges[i+1])
      z0=Math.min(z0,ranges[i+2]);z1=Math.max(z1,ranges[i+3])
      h0=Math.min(h0,ranges[i+4]);h1=Math.max(h1,ranges[i+5])
      const j=ranges[i+6],count=ranges[i+7]
      sorted.set(index.subarray(j,j+count),cursor)
      cursor+=count
    }
    list.push(start,cursor-start,(x1+x0)*.5,(h1+h0)*.5,(z1+z0)*.5,Math.hypot(x1-x0,h1-h0,z1-z0)*.5+3)
  }
  if(cursor!==index.length)throw Error('Incomplete building ranges')
  geometry.indices=sorted
  geometry.sections=new Float32Array(list)
}
