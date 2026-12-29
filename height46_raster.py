"""Crop Open Buildings 2.5D Temporal 2023 estimated heights to city centres.
Requires rasterio, numpy, s2sphere. Only geo windows are read. Redistribute
the sampled estimates under ODbL 1.0 with OpenStreetMap and Google credits.
"""
from pathlib import Path
import json, urllib.request, re, time, sys, math, concurrent.futures
import numpy as np
import rasterio
from rasterio.warp import transform,reproject
from rasterio.windows import Window
from rasterio.enums import Resampling
from affine import Affine
import s2sphere as s
from height46 import CACHE,sites
URL='https://storage.googleapis.com/open-buildings-temporal-data/'
def sources(code):
    lat,lon=sites[code]
    id=s.CellId.from_lat_lng(s.LatLng.from_degrees(lat,lon)).parent(2).to_token()
    epsg=(32600 if lat>0 else 32700)+math.floor((lon+180)/6)+1
    manifest=f'{id}_EPSG_{epsg}_2023_06_30.json'
    path=CACHE/manifest
    if not path.exists():
        tmp=path.with_suffix('.'+code+'.part')
        tmp.write_bytes(urllib.request.urlopen(URL+'v1/manifests/'+manifest,timeout=25).read())
        tmp.replace(path)
    m=json.loads(path.read_bytes())
    if [o['id'] for o in m['bands']][1:]!=['building_height','building_presence']:raise ValueError('Incorrect bands')
    x,y=transform('EPSG:4326',f'EPSG:{epsg}',[lon],[lat])
    x,y=x[0],y[0]
    r=3450
    pool=[]
    for t in m['tilesets'][0]['sources']:
        a=t['affineTransform'];d=t['dimensions']
        if a['translateX']<x+r and a['translateX']+.5*d['width']>x-r and a['translateY']>y-r and a['translateY']-.5*d['height']<y+r:
            uri=m['uriPrefix'].replace('gs://','https://storage.googleapis.com/')+t['uris'][0]
            if not uri.startswith(URL+'v1/geotiffs/') or not uri.endswith('.tif'):raise ValueError('Unexpected raster')
            pool.append((uri,a['translateX'],a['translateY']))
    return manifest,epsg,pool
def fetch(code):
    p=CACHE/(code+'.npz')
    if p.exists():return
    try:
        lat,lon=sites[code]
        manifest,epsg,pool=sources(code)
        if not pool:raise ValueError('No imagery')
        n=1728
        out=np.zeros((2,n,n),dtype='float32')
        u=4/(111319.4908*math.cos(math.radians(lat)));v=4/111319.4908
        dst=Affine(u,0,lon-u*n/2,0,-v,lat+v*n/2)
        xx,yy=transform('EPSG:4326',f'EPSG:{epsg}',[lon-u*n/2,lon+u*n/2,lon-u*n/2,lon+u*n/2],[lat-v*n/2,lat-v*n/2,lat+v*n/2,lat+v*n/2])
        used=[]
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='13',GDAL_HTTP_MAX_RETRY='1',GDAL_HTTP_RETRY_DELAY='1',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif'):
            for uri,w,e in pool:
                x0=max(0,8*math.floor((min(xx)-w)/4)-8);x1=min(25000,8*math.ceil((max(xx)-w)/4)+8)
                y0=max(0,8*math.floor((e-max(yy))/4)-8);y1=min(25000,8*math.ceil((e-min(yy))/4)+8)
                if x1<=x0 or y1<=y0:continue
                window=Window(x0,y0,x1-x0,y1-y0)
                with rasterio.open(uri) as src:
                    if src.crs.to_epsg()!=epsg:raise ValueError('Unexpected projection')
                    data=src.read([2,3],window=window,out_shape=(2,(y1-y0)//8,(x1-x0)//8),resampling=Resampling.nearest)
                    tr=src.window_transform(window)*Affine.scale(8)
                    reproject(data,out,src_transform=tr,src_crs=src.crs,src_nodata=-99,dst_crs='EPSG:4326',dst_transform=dst,init_dest_nodata=False,resampling=Resampling.nearest)
                    used.append(uri)
        if not np.any(out[0]>2):raise ValueError('No buildings')
        np.savez_compressed(p,height=out[0],presence=out[1],uris=used,manifest=manifest)
        print(code,manifest,len(used),np.percentile(out[0],[50,95,99,100]),np.percentile(out[1],[50,95,99,100]),flush=True)
    except Exception as e:print('ERR',code,str(e)[:200],flush=True)
if __name__=='__main__':
    codes='HYD BOM BLR DEL MAA CCU JAI PNQ AMD IXL COK GOI PBH SIN SXM MLE BKK KTM CPT DPS'.split() if sys.argv[2:]==['ALL'] else sys.argv[2:]
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as w:list(w.map(fetch,codes))
