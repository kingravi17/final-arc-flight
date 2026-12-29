"""Bake 96 metre spacing north-up city terrain using public Mapzen Terrarium tiles.

Needs Python 3, NumPy, Pillow and requests. From this checkout:
    python -B terrain46.py /path/to/private-terrain-cache
    python -B terrain46.py /path/to/private-terrain-cache --verify
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import re, math, requests, time, json, io, threading
from PIL import Image
def sites():
    t=(PUBLIC/'metro45.js').read_text(encoding='utf8')
    return {a:(float(u),float(v)) for a,u,v in re.findall(r'\b([A-Z]{3}):\[(-?[.\d]+),(-?[.\d]+)\]',t)}
URL='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
def ll(lat,lon,z=11):
    return ((180+lon)/360*2**z,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**z)
def tiles(lat,lon,z=11):
    dy=7936/111320
    dx=dy/math.cos(math.radians(lat))
    l,t=ll(lat+dy,lon-dx,z)
    r,b=ll(lat-dy,lon+dx,z)
    return [(z,x,y) for x in range(int(l),int(r)+1) for y in range(int(t),int(b)+1)]
local=threading.local()
def fetch(key,dest):
    z,x,y=key
    p=dest/f'terrarium-{z}-{x}-{y}.png'
    if not p.exists():
        if not hasattr(local,'session'):local.session=requests.Session()
        for attempt in range(3):
            try:
                r=local.session.get(URL.format(z=z,x=x,y=y),timeout=20)
                r.raise_for_status()
                with Image.open(io.BytesIO(r.content)) as im:
                    if im.size!=(256,256) or im.format!='PNG':raise ValueError('Unexpected terrain response')
                    im.load()
                p.write_bytes(r.content)
                break
            except (requests.RequestException,OSError):
                if attempt==2:raise
                time.sleep(attempt+1)
    return p
def download(cities,dest,jobs=3):
    keys=sorted(set(k for lat,lon in cities.values() for k in tiles(lat,lon)))
    print('Downloading',len(keys),'source tiles',flush=True)
    with ThreadPoolExecutor(jobs) as pool:
        for i,_ in enumerate(pool.map(lambda k:fetch(k,dest),keys)):
            if i%30==29:print(i+1,'received',flush=True)

import numpy as np
def projected(lat,lon,dest,z=11):
    corners=tiles(lat,lon,z)
    x0=min(k[1] for k in corners)
    y0=min(k[2] for k in corners)
    w=(max(k[1] for k in corners)-x0+1)*256
    h=(max(k[2] for k in corners)-y0+1)*256
    terrain=np.empty((h,w),dtype=np.float32)
    for k in corners:
        _,x,y=k
        left,top=(x-x0)*256,(y-y0)*256
        with Image.open(fetch(k,dest)) as img:
            rgba=np.asarray(img.convert('RGBA'),dtype=np.float32)
        if np.any(rgba[:,:,3]<255):raise ValueError('Uncovered terrain tile')
        terrain[top:top+256,left:left+256]=rgba[:,:,0]*256+rgba[:,:,1]+rgba[:,:,2]/256-32768
    step=np.arange(-82,83,dtype=np.float64)*96
    lats=lat-step/111320
    lons=lon+step/(111320*math.cos(math.radians(lat)))
    u=((lons+180)/360*2**z-x0)*256-.5
    v=((1-np.arcsinh(np.tan(np.radians(lats)))/math.pi)/2*2**z-y0)*256-.5
    ix=u.astype(int)
    iy=v.astype(int)[:,None]
    if u.min()<0 or v.min()<0 or ix.max()+1>=w or iy.max()+1>=h:raise ValueError('Bad tile bounds')
    ux=u-ix
    vy=v[:,None]-iy
    band=(1-ux)*terrain[iy,ix]+ux*terrain[iy,ix+1]
    band2=(1-ux)*terrain[iy+1,ix]+ux*terrain[iy+1,ix+1]
    return band*(1-vy)+band2*vy
def use_ground(raw):
    # Robustify a DSM to suppress building-scale spikes and prevent double height.
    # Keep broad slopes and ridges. Only flatten negative bathymetry, not low land.
    windows=np.lib.stride_tricks.sliding_window_view
    land=np.clip(raw,0,8900)
    wide=windows(land,(5,5))
    # Some coasts ring by hundreds of metres over a couple of cells where
    # bathymetry meets land. Require support from at least eight neighbours.
    high=np.partition(wide.reshape(161,161,25),16,axis=-1)[:,:,16]
    floor=np.median(wide,axis=(2,3))
    cap=high+np.maximum(4,np.minimum(60,.85*(high-floor)))
    coast=(wide.min(axis=(2,3))<=0)&(floor<12)
    cap=np.where(coast,np.minimum(cap,floor+9),cap)
    land[2:-2,2:-2]=np.minimum(land[2:-2,2:-2],cap)
    neighbourhood=windows(land,(3,3))
    med=np.median(neighbourhood,axis=(2,3))
    core=land[1:-1,1:-1]
    mad=np.median(np.abs(neighbourhood-med[...,None,None]),axis=(2,3))
    filtered=np.minimum(core,med+np.maximum(3,1.7*mad))
    filtered=np.maximum(filtered,med-np.maximum(5,2*mad))
    smaller=np.minimum(filtered,med)
    # Keep the lower shore intact when neighbouring terrestrial samples slope upward.
    smooth=(4*filtered[1:-1,1:-1]+filtered[2:,1:-1]+filtered[:-2,1:-1]+filtered[1:-1,:-2]+filtered[1:-1,2:])/8
    # Blend above-ground detail most strongly in flat urban areas.
    a=np.clip(1-mad[1:-1,1:-1]/15,0,1)
    target=(.75*smooth+.25*smaller[1:-1,1:-1])*a+(1-a)*filtered[1:-1,1:-1]
    target[raw[2:-2,2:-2]<=0]=0
    return np.rint(target).astype('<i2')

from datetime import datetime, timezone
import argparse,hashlib,tempfile
PUBLIC=Path(__file__).resolve().parent/'public'
MANIFEST=PUBLIC/'cityTerrain46.js'
DATA='export const terrainInfo46='
ORIGIN='export const terrainCredit46='
CREDIT=('Modified Mapzen Terrain Tiles. USGS supplied 3DEP, GMTED2010 and SRTM. ETOPO1 by NOAA. '
        'EU-DEM uses European Union funded Copernicus data and information. '
        'UK © Environment Agency copyright and/or database right 2015. All rights reserved. '
        'Austria © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich. '
        'Australia © Commonwealth of Australia (Geoscience Australia) 2017. '
        'Mexico INEGI, Continental relief, 2016. Canada contains information licensed under the Open Government Licence – Canada.')
LOADER="""// Generated by terrain46.py. Actual elevation grids, interpolated and filtered
// for the game. North-up, west to east in each row. Absolute metres, Int16LE.
"""
FUNCTION="""
// First sample is 7,680 m west and north of the centre. [80,80] is the centre.
// Return null for an unrecognised site, offline cache miss or malformed bundle.
export async function cityTerrain46(id,signal){
 if(typeof id!=='string'||!/^[A-Z]{3}$/.test(id))return null
 const info=terrainInfo46[id]
 if(!info)return null
 try{
  const r=await fetch(new URL(info.asset,import.meta.url),{signal})
  if(!r.ok)return null
  const b=await r.arrayBuffer(),n=info.pixels*info.pixels
  if(b.byteLength!==2*n)return null
  const bytes=new DataView(b),grid=new Int16Array(n)
  let min=Infinity,max=-Infinity
  for(let i=0;i<n;i++){
   const v=bytes.getInt16(i*2,true)
   grid[i]=v
   if(v<min)min=v
   if(v>max)max=v
  }
  return min===info.min&&max===info.max&&grid[(n-1)/2]===info.centre?grid:null
 }catch{return null}
}
"""
def save(path,data):
    with tempfile.NamedTemporaryFile(dir=PUBLIC,delete=False) as f:f.write(data)
    Path(f.name).replace(path)
def check_grid(code,a):
    if a.shape!=(161,161) or a.dtype!=np.dtype('<i2'):raise ValueError('Invalid grid '+code)
    if np.min(a)<0 or np.max(a)>8600 or np.ptp(a)==0:raise ValueError('Invalid height '+code)
    if max(np.abs(np.diff(a,axis=d)).max() for d in (0,1))>400:raise ValueError('Unexpected step '+code)
    if code in ('SXM','SFO','HKG','MLE','GIB','SYD','JFK') and (a==0).sum()<100:
        raise ValueError('Missing coast '+code)
    if code in ('IXL','INN','FNC','KTM','PBH') and np.ptp(a)<450:
        raise ValueError('Missing relief '+code)
def test_filter():
    flat=np.full((165,165),100.,dtype=np.float64)
    flat[82,82]=1000
    if use_ground(flat)[80,80]>104:raise ValueError('Spurious DSM peak')
    flat[:]=0
    flat[70:72,30:32]=1100
    if use_ground(flat).max()>6:raise ValueError('Spurious ocean peak')
    flat[:]=-20
    if use_ground(flat).max()!=0:raise ValueError('Negative sea')
    ramp=np.arange(165,dtype=np.float64)[:,None]*8+np.arange(165,dtype=np.float64)[None,:]*2+1500
    result=use_ground(ramp)
    if np.abs(result-ramp[2:-2,2:-2]).max()>1:raise ValueError('Tilted plane changed')
def verify(cities):
    text=MANIFEST.read_text(encoding='utf8')
    meta=json.loads(text.split(DATA)[1].splitlines()[0])
    if set(meta)!=set(cities):raise ValueError('Unexpected coverage')
    for k,(lat,lon) in cities.items():
        r=meta[k]
        if r['lat']!=lat or r['lon']!=lon or r['size']!=15360 or r['pixels']!=161 or r['step']!=96:
            raise ValueError('Registration mismatch '+k)
        if r['asset']!=f'elevation46-{k}.bin':raise ValueError('Invalid asset name')
        raw=(PUBLIC/r['asset']).read_bytes()
        if len(raw)!=51842 or hashlib.sha256(raw).hexdigest()!=r['sha256']:raise ValueError('Damaged terrain '+k)
        v=np.frombuffer(raw,dtype='<i2').reshape((161,161))
        check_grid(k,v)
        if (r['min'],r['max'],r['centre'])!=(v.min(),v.max(),v[80,80]):raise ValueError('Wrong summary '+k)
    print('Verified',len(meta),'north-up 161 x 161 elevation grids, 96 m spacing.',flush=True)
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('cache',type=Path)
    p.add_argument('--verify',action='store_true')
    args=p.parse_args()
    cities=sites()
    if len(cities)!=36:raise ValueError('Unexpected city count')
    test_filter()
    if not args.verify:
        dest=args.cache.resolve()
        if dest==PUBLIC or PUBLIC in dest.parents:raise ValueError('Use a cache outside public/')
        dest.mkdir(parents=True,exist_ok=True)
        download(cities,dest)
        manifest={}
        images={}
        for k,(lat,lon) in sorted(cities.items()):
            values=use_ground(projected(lat,lon,dest))
            check_grid(k,values)
            out=values.tobytes(order='C')
            name=f'elevation46-{k}.bin'
            images[name]=out
            manifest[k]=dict(lat=lat,lon=lon,size=15360,step=96,pixels=161,asset=name,
                min=int(values.min()),max=int(values.max()),centre=int(values[80,80]),
                sourceTiles=tiles(lat,lon),sha256=hashlib.sha256(out).hexdigest())
        credit=dict(credit=CREDIT,source='https://registry.opendata.aws/terrain-tiles/',
            legal='https://github.com/tilezen/joerd/blob/master/docs/attribution.md',template=URL,
            acquired=datetime.now(timezone.utc).date().isoformat(),
            processing='Bilinearly sampled at zoom 11, filtered for spikes and below-sea values clamped to zero. Approximate surface relief, not for navigation.')
        header=LOADER+ORIGIN+json.dumps(credit,separators=(',',':'))+'\n'
        content=header+DATA+json.dumps(manifest,separators=(',',':'))+'\n'+FUNCTION
        for name,data in images.items():save(PUBLIC/name,data)
        save(MANIFEST,content.encode('utf8'))
    verify(cities)
if __name__=='__main__':main()
