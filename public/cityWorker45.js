// Decode, triangulate and paint away from the flight animation thread.
// Local pre-packed tiles stay usable when online extension is disabled.
import {pack52} from './blocks46.js'
import {loadHeights46} from './heights46.js'
import {loadLayer46} from './mapLayer46.js'
import {bake45} from './streetMesh45.js'
import {coverage45,snapshot45} from './coverage45.js'
async function bounded45(stream,limit=4194304){
  const reader=stream.getReader()
  const parts=[]
  let total=0
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    total+=value.length
    if(total>limit){await reader.cancel();throw Error('City tile too large')}
    parts.push(value)
  }
  const data=new Uint8Array(total)
  let offset=0
  for(const part of parts){data.set(part,offset);offset+=part.length}
  return data
}
async function tile(job,signal){
  const {tx,ty}=job
  if(![tx,ty].every(n=>Number.isInteger(n)&&n>=0&&n<16384))throw Error('Tile coordinates')
  const name=tx+'-'+ty
  const local=coverage45.has(name)
  if(!local&&!job.online)throw Error('Offline area')
  const url=local?new URL('./v45-'+name+'.bin',import.meta.url):
    'https://tiles.openfreemap.org/planet/'+snapshot45+'/14/'+tx+'/'+ty+'.pbf'
  const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal})
  if(!response.ok||!response.body)throw Error('City map unavailable')
  const bytes=await bounded45(response.body)
  if(bytes[0]===31&&bytes[1]===139){
    const unzipped=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    return bounded45(unzipped)
  }
  return bytes
}
self.onmessage=async({data:job})=>{
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),6500)
 try{
   const [bytes,heights,layers]=await Promise.all([
     tile(job,controller.signal),job.map46?loadHeights46(job.id):null,loadLayer46(job)
   ])
   job.heights46=heights
   job.canopy46=layers.canopy
   job.options.ortho46=layers.ortho
   job.options.map46=job.map46
   const result=bake45(job,bytes)
   if(job.packed52)pack52(result)
   const transfer=[]
   if(result.bitmap)transfer.push(result.bitmap)
   for(const group of [result.geometry,result.street,result.blocks,result.district48,result.pack52])
     if(group)for(const value of Object.values(group))transfer.push(value.buffer)
   self.postMessage({key:job.key,...result},transfer)
 }catch(e){
   self.postMessage({key:job.key,error:String(e.message).slice(0,100)})
 }finally{clearTimeout(timer)}
}
