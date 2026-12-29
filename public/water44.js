// Shared with the terrain raster. This module deliberately has no renderer
// dependency so headless flight simulation can use the exact same polygons.
import {bounds44,contains44} from './twin44.js'
import {width44} from './runways44.js'

const terrainKinds44 = {
  farm:'farm', farmland:'farm', allotments:'farm', vineyard:'farm', plant_nursery:'farm',
  meadow:'grass', grassland:'grass', grass:'grass', recreation_ground:'park', park:'park',
  village_green:'park', wood:'wood', forest:'wood', orchard:'wood', scrub:'scrub', heath:'scrub',
  wetland:'wetland', sand:'sand', beach:'sand', quarry:'soil', bare_rock:'soil',
  brownfield:'soil', construction:'soil', water:'water', reservoir:'water', basin:'water',
}
const groundCache44=new WeakMap()
export function mappedGround44(geo) {
  const layer=geo.twin44?.land
  if(!layer?.length)return geo.osm?.fields37||[]
  if(groundCache44.has(layer))return groundCache44.get(layer)
  const polygons=[]
  for(const [name,p,id,holes] of layer){
    const kind=terrainKinds44[name]
    if(typeof kind!=='string'||!p||p.length<6)continue
    let area=0
    for(let i=0,j=p.length-2;i<p.length;j=i,i+=2)area+=p[j]*p[i+1]-p[i]*p[j+1]
    polygons.push([kind,p,id,holes||[],Math.abs(area)])
  }
  // Preserve valid legacy parcels outside the newer, smaller survey extent.
  const extent=geo.twin44.source?.extent
  if(extent&&polygons.length){
    const [l,b,r,t]=extent
    for(const row of geo.osm?.fields37||[]){
      const [kind,p]=row
      let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
      for(let i=0;i<p.length;i+=2){
        x0=Math.min(x0,p[i]);x1=Math.max(x1,p[i]);z0=Math.min(z0,p[i+1]);z1=Math.max(z1,p[i+1])
      }
      if(x1<l||x0>r||z1<b||z0>t)polygons.push([kind,p,null,[],(x1-x0)*(z1-z0)*2])
    }
  }
  polygons.sort((a,b)=>b[4]-a[4])
  const fields=polygons.length?polygons:geo.osm?.fields37||[]
  groundCache44.set(layer,fields)
  return fields
}

// Called on impact only. Walk the painter's stack from the top down:
// smaller fields can cover a reservoir, and islands are polygon holes.
// Bounds are reused on retries and reclaimed when the airport is evicted.
const limits44=new WeakMap()
export function mappedWater44(geo,a,x,z){
  if(!geo || Math.abs(x)>7680 || Math.abs(z)>7680)return
  if(Math.abs(x)<=width44(a)/2+12 && z>=0 && z<=a.len)return false
  if(Math.abs(x)<=32 && z>=-4 && z<=a.len+4)return false
  for(const [,u,v,U,V,w] of geo.others||[]){
    const dx=U-u,dz=V-v,len=dx*dx+dz*dz
    const dot=(x-u)*dx+(z-v)*dz,cross=(x-u)*dz-(z-v)*dx
    if(len && dot>=0 && dot<=len && cross*cross<=len*(w/2+12)**2)return false
  }
  const fields=mappedGround44(geo)
  for(let i=fields.length-1;i>=0;i--){
    const [kind,p,,holes]=fields[i]
    if(!p || p.length<6)continue
    let box=limits44.get(p)
    if(!box)limits44.set(p,box=bounds44(p))
    if(x<box[0]||x>box[2]||z<box[1]||z>box[3])continue
    if(contains44(p,x,z)&&!holes?.some(q=>contains44(q,x,z)))return kind==='water'
  }
  // No mapped surface here. Retain the original land-cover classification.
}
