"""Open canopy data for Final Arc. Use scenery39-requirements.txt and Python 3.11.
Only the cropped, resampled canopy heights are redistributed, under CC BY 4.0.
"""
from pathlib import Path
import concurrent.futures,hashlib,math,json,os,re,sys,time
import numpy as np
from PIL import Image
import rasterio as rio
from rasterio.windows import from_bounds
from rasterio.warp import Resampling

BASE='https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/'
ROOT=Path(__file__).resolve().parent/'public'
N=1536
SIZE=6144
R=6378137
RAD=math.pi/180
def sites():
    return {site:(float(lat),float(lon)) for site,lat,lon in re.findall(
        r'([A-Z]{3}):\[([-\d.]+),([-\d.]+)\]',(ROOT/'metro45.js').read_text())}
def q(x,y):
    return ''.join(str((x>>i&1)+2*(y>>i&1)) for i in range(9,-1,-1))
def produce(code):
    lat,lon=sites()[code]
    dest=ROOT/('groves46-'+code+'.webp')
    record=cache/(code+'.json')
    if dest.exists() and record.exists():
        item=json.loads(record.read_text())
        if hashlib.sha256(dest.read_bytes()).hexdigest()==item['hash']:return item
    # Inverse Web Mercator for each row avoids latitude drift at the crop edges.
    mx=R*lon*RAD+((np.arange(N)+.5)/N-.5)*SIZE/math.cos(lat*RAD)
    phi=lat*RAD+(.5-(np.arange(N)+.5)/N)*SIZE/R
    my=R*np.arcsinh(np.tan(phi))
    xt=np.floor(512+512*mx/(R*math.pi)).astype(int)
    yt=np.floor(512-512*my/(R*math.pi)).astype(int)
    keys=[];out=np.zeros((N,N),dtype=np.uint8)
    with rio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_TIMEOUT=20,
                 GDAL_HTTP_MAX_RETRY=2,GDAL_HTTP_RETRY_DELAY=1,GDAL_HTTP_MULTIRANGE='SERIAL'):
        for x in np.unique(xt):
            for y in np.unique(yt):
                name=q(x,y)
                a,b=np.where(xt==x)[0][[0,-1]]
                d,e=np.where(yt==y)[0][[0,-1]]
                p=(mx[1]-mx[0])*.5
                try:
                    with rio.open(BASE+name+'.tif') as src:
                        if src.crs.to_epsg()!=3857: raise ValueError('projection')
                        window=from_bounds(mx[a]-p,my[e]-p,mx[b]+p,my[d]+p,src.transform)
                        # A 2x oversample keeps narrow street trees and rejects isolated noise.
                        raw=src.read(1,window=window,out_shape=(2*(e-d+1),2*(b-a+1)),resampling=Resampling.bilinear)
                        raw=np.where(raw>78,0,raw).reshape(e-d+1,2,b-a+1,2)
                        high=raw.max(axis=(1,3))
                        h=.66*high+.34*raw.mean(axis=(1,3))
                        out[d:e+1,a:b+1]=np.clip(np.rint(h*6),0,255).astype(np.uint8)
                        keys.append(name)
                except rio.errors.RasterioIOError as exc:
                    if '404' not in str(exc):raise
                    print(code,name,'unmapped',flush=True)
    if not keys or not out.max(): raise ValueError('no data')
    Image.fromarray(out).convert('RGB').save(dest,format='WEBP',quality=76,method=4)
    data=dict(asset=dest.name,sourceTiles=keys,hash=hashlib.sha256(dest.read_bytes()).hexdigest(),
              coverage=round(float((out>=15).mean()),4))
    record.write_text(json.dumps(data))
    return data
def fetch(site):
    t=time.time()
    try:
        row=produce(site)
        print(site,row['coverage'],int(time.time()-t),flush=True)
        return site,row
    except Exception as exc:
        print('FAILED',site,str(exc)[:200],flush=True)
        return site,None
if __name__=='__main__':
    cache=Path(sys.argv[1]);cache.mkdir(exist_ok=True,parents=True)
    codes=list(dict.fromkeys(['HYD','SIN','BOM','JFK','LHR',*sites()]))
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        results={k:v for k,v in pool.map(fetch,codes) if v}
    data='// Adapted from Meta & WRI CHMv2 (2026), CC BY 4.0. See credits.html.\nexport const groves46='+json.dumps(results,sort_keys=True,separators=(',',':'))+'\n'
    (ROOT/'groves46.js').write_text(data,encoding='utf-8')
    print('verified',len(results),sum((ROOT/v['asset']).stat().st_size for v in results.values()))
