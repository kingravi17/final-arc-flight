// Intermediate city footprints in local east/north metres. Use the flight
// decoder and frame so height indices match rendered geometry exactly.
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {decode45,tile45,frame45} from './public/tiles45.js'
import {registration44} from './public/twin44.js'
import {centres45,metro45} from './public/metro45.js'
import {snapshot45} from './public/coverage45.js'
import {applyHeights46} from './public/heights46.js'
import assert from 'node:assert/strict'

const base=process.argv[2]
if(!base)throw Error('Specify a temporary working folder')
await mkdir(base,{recursive:true})
const requested=process.argv.slice(3).filter(s=>s!=='--verify'),verify=process.argv.includes('--verify')
for(const id of requested.includes('ALL')?Object.keys(centres45):requested){
 if(!Object.hasOwn(centres45,id))throw Error('Unknown city')
 const {default:site}=await import('./public/site-'+id+'.js')
 const {source}=JSON.parse(await readFile(new URL('./public/twin44-'+id+'.json',import.meta.url)))
 const m={...site,survey44:{registration:registration44(source)}}
 const frame=frame45(m),anchor=metro45(m)
 const {x,y}=tile45(m,anchor.x,anchor.z)
 const [lat,lon]=centres45[id]
 const scale=Math.cos(lat*Math.PI/180)/Math.cos(m.lat*Math.PI/180)
 let count=0
 const tiles={}
 const patch=verify&&JSON.parse(await readFile(new URL('./public/height46-'+id+'.json',import.meta.url)))
 if(verify)assert.equal(patch.snapshot,snapshot45)

 for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
   const key=i+'-'+j
   const data=decode45(gunzipSync(await readFile(new URL('./public/v45-'+key+'.bin',import.meta.url))),frame,i,j)
   if(verify){
      const n=applyHeights46(data,patch.tiles,key)
      assert.equal(n,(patch.tiles[key]?.length||0)/3,id+' '+key)
      count+=n
      tiles[key]=true
      continue
   }
   tiles[key]=data.buildings.map(([area,h,p,,,,meta])=>{
      const q=[]
      for(let n=0;n<p.length;n+=2){
        const X=p[n]-anchor.x,Z=p[n+1]-anchor.z
        q.push([Math.round((X*frame.cos+Z*frame.sin)*scale*100)/100,Math.round((-X*frame.sin+Z*frame.cos)*100)/100])
      }
      count++
      return [h,meta.base,q,meta.id]
   })
 }
 if(verify){
   for(const key of Object.keys(patch.tiles))assert.ok(tiles[key])
 }else await writeFile(join(base,id+'.footprints'),JSON.stringify({snapshot45,tiles}))
 console.log(id,count)
}
