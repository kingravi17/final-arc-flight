"""Reproject the seven mountain-region Sentinel crops for Final Arc.
Run from the project directory. See RANGES59.md for attribution and use.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from hashlib import sha256
from io import BytesIO
import json
import math
from pathlib import Path
import sys
import warnings
import zlib
import numpy as np
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import map_coordinates, gaussian_filter
from satellite59 import get_span, STAC, N, SPACING

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT/'public'
SITES = ('CPT','INN','KTM','PBH','PNQ','SEA','ZRH')
OLD = json.loads((PUBLIC/'approach46.json').read_bytes())


def site(code):
    origin = json.loads((PUBLIC/f'twin44-{code}.json').read_bytes())['source']['origin']
    ref = 'S2C_32TMT_20260523_0_L2A' if code=='ZRH' else OLD[f'approach46-{code}.webp']['scene']
    # The older airport crop crosses the edge of a different orbit outside
    # its original bounds. Use a complete dry-season pass for the wide view.
    return origin, 'S2C_45RUL_20251125_0_L2A' if code=='KTM' else ref


def projection(origin,zone,step):
    lat,lon,a=origin
    epsg=(32600 if lat>0 else 32700)+zone
    to_utm = Transformer.from_crs(4326, epsg, always_xy=True)
    # Keep metre precision by storing offsets relative to the map centre.
    east,north = to_utm.transform(lon,lat)
    span=N//step
    grid=np.empty((2,span,span),dtype='f')
    x = ((np.arange(span)[None,:]+.5)*step-N/2)*SPACING
    for i in range(0,span,128):
        z=(N/2-(np.arange(i,min(i+128,span))[:,None]+.5)*step)*SPACING
        lon0=lon+(math.cos(a)*x+math.sin(a)*z)/(111320*math.cos(math.radians(lat)))
        lat0=lat+(math.cos(a)*z-math.sin(a)*x)/111320
        e,n=to_utm.transform(lon0,lat0)
        grid[0,i:i+128]=e-east
        grid[1,i:i+128]=north-n
    return east,north,grid


def read_cog(folder,scene,projection,band,selected=None):
    sensor,tile,day,*_=scene.split('_')
    if sensor not in ('S2A','S2B','S2C') or not tile.isalnum() or not day.isdigit():
        raise ValueError('Invalid scene ID')
    url=('https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'
         f'{int(tile[:2])}/{tile[2]}/{tile[3:]}/{day[:4]}/{int(day[4:6])}/{scene}/{band}.tif')
    header=get_span(folder,url,0,65536)
    with warnings.catch_warnings():
        warnings.simplefilter('ignore',Image.DecompressionBombWarning)
        with Image.open(BytesIO(header)) as src:
            tags = src.tag_v2
            w=tags[322]
            x0,y0=tags[33922][3:5]
            res=tags[33550][0]
            offsets,sizes=tags[324],tags[325]
            channels=3 if band=='TCI' else 1
            zone=int(tile[:2])
            epsg=(32700 if tile[2]<'N' else 32600)+zone
            if not (src.size==(10980 if channels==3 else 5490,)*2
                    and res==(10 if channels==3 else 20) and tags[33550][1]==res
                    and epsg in tags[34735] and tags[259]==8 and tags[317]==2
                    and tags[258]==(8,)*channels and tags[277]==channels and tags[284]==1
                    and tags[323]==w and len(offsets)==len(sizes)==121 and w*res==10240):
                raise ValueError(f'Unsupported {scene} {band} GeoTIFF')
    east,north,grid=projection
    span=grid.shape[1]
    u0,v0=(east-x0)/res-.5,(y0-north)/res-.5
    # Derive a conservative footprint in source COG tiles from 64 x 64 blocks.
    cells=set()
    for j in range(0,span,64):
        for i in range(0,span,64):
            if selected is not None and not selected[j:j+64,i:i+64].any():
                continue
            a,b=grid[:,j:j+64,i:i+64]
            left=max(0,math.floor((u0+a.min()/res-1)/w))
            right=min(10,math.floor((u0+a.max()/res+1)/w))
            top=max(0,math.floor((v0+b.min()/res-1)/w))
            bottom=min(10,math.floor((v0+b.max()/res+1)/w))
            for row in range(top,bottom+1):
                for col in range(left,right+1):
                    cells.add(row*11+col)
    if not cells:
        raise ValueError('Source does not cover target')
    sx,sy=min(k%11 for k in cells),min(k//11 for k in cells)
    width=(1+max(k%11 for k in cells)-sx)*w
    height=(1+max(k//11 for k in cells)-sy)*w
    src=np.zeros((height,width,channels),dtype='u1')
    def decode(k):
        raw=get_span(folder,url,offsets[k],sizes[k])
        size=w*w*channels
        dec=zlib.decompressobj()
        value=dec.decompress(raw,size+1)
        if len(value)!=size or not dec.eof:
            raise ValueError('Malformed GeoTIFF tile')
        a=np.frombuffer(value,dtype='u1').reshape(w,w,channels)
        y,x=(k//11-sy)*w,(k%11-sx)*w
        np.cumsum(a,axis=1,dtype='u1',out=src[y:y+w,x:x+w])
    print(scene,band,len(cells),sum(sizes[k] for k in cells),'bytes',flush=True)
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(decode,sorted(cells)))
    out=np.empty((span,span,channels),dtype='u1')
    for r in range(0,span,128):
        uv=[grid[1,r:r+128]/res+(v0-sy*w),grid[0,r:r+128]/res+(u0-sx*w)]
        for k in range(channels):
            out[r:r+128,:,k]=map_coordinates(src[:,:,k],uv,order=1 if channels==3 else 0)
    return out.squeeze(),url


def encode(rgb, folder, code):
    src=Image.fromarray(rgb)
    outputs=[]
    # Dense cities such as Delhi need more encoded detail than open hills.
    # Allow larger files for those sites instead of lowering optical quality.
    urban=code in ('AMD','BKK','BLR','DEL','HYD','JAI')
    tiers=[(4096,'',5350000,[78,74,68,62]),(2048,'-2',1470000,[72,67,62,57])] if urban else [
        (4096,'',3000000,[74,68,62,55,48]), (2048,'-2',850000,[62,56,50,44])]
    for n, suffix, cap, qualities in tiers:
        view=src if n==N else src.resize((n,n),Image.Resampling.LANCZOS)
        output=folder/f'satellite59-{code}{suffix}.webp'
        for q in qualities:
            view.save(output,quality=q,method=4)
            size=output.stat().st_size
            print(output.name,q,size,flush=True)
            if size<cap:
                break
        else:
            raise ValueError('Size budget')
        with Image.open(output) as webp:
            if webp.size!=(n,n) or webp.mode!='RGB':
                raise ValueError('Unexpected WebP dimensions')
            loss=0.
            for r in range(0,n,128):
                rect=(0,r,n,r+128)
                delta=np.asarray(webp.crop(rect),dtype='f')-np.asarray(view.crop(rect),dtype='f')
                loss+=float((delta*delta).sum(dtype='d'))
            psnr=10*math.log10(65025*n*n*3/loss)
            if psnr<28:
                raise ValueError(f'Encoding damage {psnr:.1f} dB')
        outputs.append(dict(asset=output.name, pixels=n, metresPerPixel=40960//n, bytes=size,
                            quality=q, psnr=round(psnr,3), sha256=sha256(output.read_bytes()).hexdigest()))
    return outputs


def build(folder,code):
    origin,scene=site(code)
    # Standalone TCI windows in these two mountain regions had a few
    # truly black samples. The validated secondary swaths fill the gaps.
    supplements={'INN':['S2B_32TPT_20251226_1_L2A','S2B_32TPT_20260724_0_L2A'],
                 'PBH':['S2B_45RYL_20230109_0_L2A']}
    if code in supplements:
        from rangesGlobal59 import build as mosaic
        return mosaic(folder,code,[scene,*supplements[code]])
    zone=int(scene[4:6])
    day=datetime.strptime(scene.split('_')[2],'%Y%m%d')
    grid=projection(origin,zone,1)
    mask,scl=read_cog(folder,scene,grid,'SCL')
    valid=np.isin(mask,[2,4,5,6,7,11])
    fraction=float(valid.mean())
    labels,counts=np.unique(mask,return_counts=True)
    if fraction<.998 or set(labels) & {0,1}:
        raise ValueError(f'Insufficient coverage {fraction:.5f}')
    rgb,tci=read_cog(folder,scene,grid,'TCI')
    del grid,mask,valid
    if np.any(rgb.max(axis=2)==0):
        raise ValueError('Unfilled optical samples')
    record=dict(site=code,rawOrigin=origin,spanMetres=N*SPACING,acquired=day.date().isoformat(),
                scene=scene,source=tci,classification=scl,stac=STAC+scene,
                sclPixels={int(k):int(v) for k,v in zip(labels,counts)},
                clearFraction=round(fraction,8),inputRGBSHA256=sha256(rgb).hexdigest(),
                credit=f'Contains modified Copernicus Sentinel data {day.year}')
    record['outputs']=encode(rgb,folder,code)
    return record


def write(folder,results):
    data=dict(sites=results, input='Sentinel-2 Level-2A true colour at 10 m and scene classes at 20 m',
              processing='Runway-aligned optical reprojection. 2048 tier is downsampled.',
              pixelConvention='Pixel centres. X increases to the right. Forward Z increases to the top.',
              legal='https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice')
    (folder/'ranges59.json').write_bytes((json.dumps(data,indent=2)+'\n').encode())


def main(folder,requested):
    if PUBLIC.resolve() in (folder,*folder.parents):
        raise ValueError('Use a working folder outside public')
    folder.mkdir(exist_ok=True,parents=True)
    result={}
    if (folder/'ranges59.json').exists():
        result=json.loads((folder/'ranges59.json').read_bytes())['sites']
    failed=[]
    for code in requested:
        if code not in SITES:
            raise ValueError('Unknown site')
        try:
            record=build(folder,code)
            result[code]=record
            write(folder,result)
            print('OK',code,record['clearFraction'],flush=True)
        except Exception as exc:
            print('Unavailable',code,str(exc)[:150],flush=True)
            failed.append(code)
    if failed:
        raise ValueError('Review sites before packaging: '+','.join(failed))


if __name__=='__main__':
    main(Path(sys.argv[1]).resolve(),sys.argv[2:] or SITES)
