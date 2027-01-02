"""Bounded runner for wide Sentinel-2 scenes. Only open sources. See RANGES59.md."""
from io import BytesIO
import json
import math
from pathlib import Path
import re
import sys
from urllib.parse import urlencode
from urllib.request import urlopen
from hashlib import sha256

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, minimum_filter
from ranges59 import PUBLIC, SITES, OLD, STAC, N, read_cog, projection, encode, write

BASE = dict(OLD)
BASE.update({f'approach46-{k}.webp':v for k,v in
             json.loads((PUBLIC/'aerial38.json').read_bytes())['sites'].items()})
CODES = sorted(k[11:14] for k in BASE if k[11:14] not in (*SITES,'IXL'))
PATTERN = re.compile(r'^S2[ABC]_\d{2}[A-Z]{3}_20\d{6}_\d+_L2A$')
OK = (2,4,5,6,7,11)


def search(origin,scene,alternates):
    lat,lon,a=origin
    day=scene[11:19]
    d=20480*(abs(math.cos(a))+abs(math.sin(a)))/111320
    e=d/math.cos(math.radians(lat))
    box=','.join(str(round(n,6)) for n in (lon-e,lat-d,lon+e,lat+d))
    args=dict(collections='sentinel-2-l2a',limit=100,bbox=box)
    if alternates:
        args['query']=json.dumps({'eo:cloud_cover':{'lt':20}})
        args['datetime']='2023-01-01T00:00:00Z/2026-12-31T23:59:59Z'
    else:
        day=scene.split('_')[2]
        d0=f'{day[:4]}-{day[4:6]}-{day[6:]}'
        args['datetime']=f'{d0}T00:00:00Z/{d0}T23:59:59Z'
    url='https://earth-search.aws.element84.com/v1/search?'+urlencode(args)
    with urlopen(url,timeout=25) as res:
        items=json.loads(res.read(4_000_000))['features']
    # Permit only scene identifiers. Never fetch arbitrary catalogue URLs.
    choices=sorted([f for f in items if PATTERN.fullmatch(f['id']) and
                    f['id'][4:6]==scene[4:6]],key=lambda f:f['properties']['eo:cloud_cover'])
    # Alternate granules so a search never exhausts its budget on one tile.
    groups={}
    for item in choices:
        groups.setdefault(item['id'][4:9],[]).append(item['id'])
    for rank in range(8):
        for group in groups.values():
            if len(group)>rank:
                yield group[rank]


def candidates(origin,base):
    yield base['scene']
    for item in base.get('contributors',[])[:5]:
        yield item['scene']
    for alt in (False,True):
        try:
            yield from search(origin,base['scene'],alt)
        except Exception as exc:
            print('Archive lookup skipped',type(exc).__name__,flush=True)


def classes(folder,scene,proj):
    # A scene mask is much smaller than an RGB swath. One bounded GET
    # replaces dozens of tiny range requests for classification.
    if not PATTERN.fullmatch(scene):
        raise ValueError('Invalid scene')
    _,tile,day,*_=scene.split('_')
    url=('https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'
         f'{int(tile[:2])}/{tile[2]}/{tile[3:]}/{day[:4]}/{int(day[4:6])}/{scene}/SCL.tif')
    path=folder/(scene+'-classification.tif')
    if not path.exists():
        with urlopen(url,timeout=25) as res:
            raw=res.read(9_000_000)
        if len(raw)>=9_000_000:
            raise ValueError('Oversize classification')
        path.write_bytes(raw)
    east,north,grid=proj
    with Image.open(path) as src:
        epsg=(32700 if tile[2]<'N' else 32600)+int(tile[:2])
        if (src.size!=(5490,5490) or src.mode!='L' or src.format!='TIFF'
                or epsg not in src.tag_v2[34735] or src.tag_v2[33550][:2]!=(20.,20.)):
            raise ValueError('Invalid mask')
        x0,y0=src.tag_v2[33922][3:5]
        plane=np.asarray(src)
    # Reserve a guard pixel at real data edges. The final optical
    # coverage check independently rejects any black gaps.
    guard=minimum_filter((plane!=0).astype('u1'),size=3,mode='constant')
    plane=plane*guard
    span=grid.shape[1]
    out=np.empty((span,span),dtype='u1')
    for r in range(0,span,128):
        uv=[grid[1,r:r+128]/20+(y0-north)/20-.5,grid[0,r:r+128]/20+(east-x0)/20-.5]
        out[r:r+128]=map_coordinates(plane,uv,order=0)
    return out,url


def build(folder,code):
    base=BASE[f'approach46-{code}.webp']
    origin=json.loads((PUBLIC/f'twin44-{code}.json').read_bytes())['source']['origin']
    zone=int(base['scene'][4:6])
    full=projection(origin,zone,1)
    seen=set()
    rgb=np.zeros((N,N,3),dtype='u1')
    labels=np.zeros((N,N),dtype='u1')
    owner=np.zeros((N,N),dtype='u1')
    contributors=[]
    need=np.ones((N,N),dtype=bool)
    for scene in candidates(origin,base):
        if len(seen)>=18 or len(contributors)>=6:
            break
        if scene in seen or not PATTERN.fullmatch(scene) or int(scene[4:6])!=zone:
            continue
        seen.add(scene)
        try:
            sample,scl=classes(folder,scene,full)
            acceptable=np.isin(sample,OK)
            # Initially allow a cloudy pixel only if there is no data
            # there yet. Replace it with a clear observation when possible.
            available=(sample>1)&(sample<=11)
            take=need&available&(acceptable|(owner==0))
            if not take.any():
                continue
            if not np.any((owner==0)&take) and take.sum()<5000:
                continue
            plane,tci=read_cog(folder,scene,full,'TCI',take)
            take &= plane.max(axis=2)>0
            if not take.any():
                continue
            stamp=scene.split('_')[2]
            contributors.append(dict(scene=scene,source=tci,classification=scl,stac=STAC+scene,
                acquired=f'{stamp[:4]}-{stamp[4:6]}-{stamp[6:]}'))
            owner[take]=len(contributors)
            labels[take]=sample[take]
            rgb[take]=plane[take]
            del plane
            need[take]=~acceptable[take]
            if not np.any(owner==0) and need.mean()<=.0018:
                break
        except Exception as exc:
            print('Skipped',scene,type(exc).__name__,str(exc)[:100],flush=True)
    if np.any(owner==0) or np.any(rgb.max(axis=2)==0) or need.mean()>.003:
        raise ValueError(f'Uncovered {int((owner==0).sum())} or rejected {round(float(need.mean()),6)}')
    del full
    counts=np.bincount(owner.ravel(),minlength=len(contributors)+1)
    for i,entry in enumerate(contributors):
        entry['pixels']=int(counts[i+1])
    sources=sorted((e for e in contributors if e['pixels']),key=lambda e:-e['pixels'])
    years=sorted({e['acquired'][:4] for e in sources})
    values,numbers=np.unique(labels,return_counts=True)
    result=dict(site=code,rawOrigin=origin,spanMetres=40960,contributors=sources,
                scene=sources[0]['scene'],acquired=sources[0]['acquired'],source=sources[0]['source'],
                classification=sources[0]['classification'],stac=sources[0]['stac'],
                sclPixels={int(k):int(v) for k,v in zip(values,numbers)},
                clearFraction=round(float(1-need.mean()),8),inputRGBSHA256=sha256(rgb).hexdigest(),
                credit='Contains modified Copernicus Sentinel data '+', '.join(years))
    result['outputs']=encode(rgb,folder,code)
    return result


def run(folder,shard,total,requested):
    if PUBLIC.resolve() in (folder,*folder.parents) or not 0<=shard<total:
        raise ValueError('Invalid staging folder or shard')
    folder.mkdir(parents=True,exist_ok=True)
    selected=requested or CODES[shard::total]
    result={}
    for code in selected:
        if code not in [*CODES,*SITES]:
            raise ValueError('Unexpected site')
        try:
            entry=build(folder,code)
            result[code]=entry
            print('OK',code,entry['clearFraction'],flush=True)
        except Exception as exc:
            print('Use original crop',code,type(exc).__name__,str(exc)[:140],flush=True)
    # A partial failed WebP never reaches the publishable output list.
    write(folder,result)
    if not result:
        raise RuntimeError('No fully covered sites in shard')


if __name__=='__main__':
    run(Path(sys.argv[1]).resolve(),int(sys.argv[2]),int(sys.argv[3]),sys.argv[4:])
