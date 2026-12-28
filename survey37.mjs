// Offline build. The same runway-aligned pixels drive the 3D renderer.
import ports from './public/ports.js'
import {loadSite} from './public/geography.js'
import {writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
export function profile(a,m){
  if(!m||m.id!==a.id||m.cover.length!==384**2||m.dem.length!==145**2)throw Error('Missing survey for '+a.id)
  const cells=[0,0,0,0,0,0,0,0,0,0,0]
  let total=0,left=0,right=0,relief=0
  for(let x=-1980;x<2000;x+=40)for(let z=-4540;z<0;z+=40){
    const k=m.ground(x,z)
    if(!(k>=0&&k<cells.length))throw Error('Land class '+k)
    cells[k]++;total++
    if(k===7){if(x<0)left++;else right++}
    else relief=Math.max(relief,m.altitude(x,z))
  }
  const pct=n=>Math.round(n*100/total)||0
  return [pct(cells[7]),pct(cells[4]),pct(cells[3]),pct(cells[0]+cells[9]),Math.round(relief),pct(right-left)]
}
export async function surveys(){
  const result={}
  for(const a of ports) result[a.id]=profile(a,await loadSite(a))
  return result
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const t=await surveys()
 if(process.argv.includes('--write')){
   await writeFile(new URL('./public/survey37.js',import.meta.url),
     '// Final 4.55 km, 2 km either side. Water, built, crops, forest (%), peak (m above runway), water bias.\n// Derived from the bundled ESA WorldCover and Terrain Tiles surveys by survey37.mjs.\nexport const survey37='+JSON.stringify(t).replaceAll('],','],\n')+'\n')
 }else console.table(t)
}
