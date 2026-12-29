"""Build and verify north-up city-centre orthophoto inserts for the game.

Install scenery39-requirements.txt and requests. Examples from this checkout:
  python -B aerial46.py /path/to/private-cache
  python -B aerial46.py /path/to/private-cache SFO INN
  python -B aerial46.py /path/to/private-cache --verify

All service queries are anonymous. Keep the transient COG windows and WMTS
tile cache outside public/. The metadata retains the licences and attribution.
"""
import argparse, hashlib, io, json, math, re, tempfile, time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from PIL import Image, ImageFilter, ImageChops
import requests
import certifi
import numpy as np
import rasterio
from rasterio.warp import transform, reproject, Resampling
from rasterio.windows import Window
from affine import Affine

PUBLIC=Path(__file__).resolve().parent/'public'
MANIFEST=PUBLIC/'aerial46.js'
PREFIX='// Real colour aerial surveys, cropped and resampled north up. Source credits below.\nexport const aerial46='
BY='https://creativecommons.org/licenses/by/4.0/'
SWISS='https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices'
IGN='https://www.data.gouv.fr/datasets/bd-ortho-r'
US='https://www.usgs.gov/national-map-supporting-themes'
PNOA='https://centrodedescargas.cnig.es/CentroDescargas/politica-datos?codAgr=FOTOR&codSerie=ORVER'

def city():
    text=(PUBLIC/"metro45.js").read_text(encoding='utf8')
    return {k:(float(a),float(b)) for k,a,b in re.findall(r'\b([A-Z]{3}):\[(-?[.\d]+),(-?[.\d]+)\]',text)}

def coords(code):
    lat,lon=city()[code]
    dx=2048/(111320*math.cos(math.radians(lat)))
    dy=2048/111320
    return lon-dx,lat-dy,lon+dx,lat+dy

def bbox(code,latlon=False):
    a,b,c,d=coords(code)
    return ','.join(f'{i:.10f}' for i in ([b,a,d,c] if latlon else [a,b,c,d]))

CDG='https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&CRS=EPSG:4326&BBOX={}&WIDTH=2048&HEIGHT=2048&FORMAT=image/jpeg&STYLES='
ZRH='https://wms.geo.admin.ch/?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=ch.swisstopo.swissimage&SRS=EPSG:4326&BBOX={}&WIDTH=2048&HEIGHT=2048&FORMAT=image/jpeg&STYLES=default'

GIB='https://www.ign.es/wms-inspire/pnoa-ma?request=GetMap&service=WMS&version=1.3.0&layers=OI.OrthoimageCoverage&styles=&format=image/jpeg&crs=EPSG:4326&bbox={}&height=2048&width=2048'
SXM='https://oin-hotosm-temp.s3.amazonaws.com/59ba90ef23c8440011d7b194/0/53cf7018-0035-46b3-9fb1-f694ecf4c486.tif'
def llxyz(lon,lat,z=16):
    return (lon+180)/360*2**z,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**z
INN='https://maps.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg'
def tilejobs(code,url,z):
    west,south,east,north=coords(code)
    left,top=llxyz(west,north,z)
    right,bottom=llxyz(east,south,z)
    return [(x,y,url.format(x=x,y=y,z=z)) for x in range(int(left),int(right)+1) for y in range(int(top),int(bottom)+1)]

US_CODES={'SFO':'ca','JFK':'ny','SAN':'ca','SEA':'wa','LAX':'ca'}
def naiprefs(code,dest):
    url='https://planetarycomputer.microsoft.com/api/stac/v1/search?collections=naip&bbox='+bbox(code)+'&limit=40'
    index=dest/(code+'stac')
    if not index.is_file():
        r=requests.get(url,timeout=45)
        r.raise_for_status()
        index.write_bytes(r.content)
    rows=json.loads(index.read_bytes())['features']
    items=[(r['properties']['datetime'][:10],r['assets']['image']['href']) for r in rows if r['id'].startswith(US_CODES[code]+'_')]
    year=max(t[:4] for t,u in items)
    return sorted((t,u) for t,u in items if t[:4]==year)
def grid(code):
    l,b,r,t=coords(code)
    return Affine.translation(l,t)*Affine.scale((r-l)/2048,(b-t)/2048)
def ortho_window(code,url,dest):
    if url!=SXM and not re.fullmatch(r'https://naipeuwest\.blob\.core\.windows\.net/naip/v002/[a-z0-9_/]+\.tif',url):raise ValueError("Unrecognised imagery source")
    aff=grid(code)
    p=dest/(code+'-'+url.split('/')[-1]+'.npy')
    if not p.exists():
        with rasterio.Env(CURL_CA_BUNDLE=certifi.where(),GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",GDAL_HTTP_TIMEOUT=30,GDAL_HTTP_MAX_RETRY=1,GDAL_HTTP_RETRY_DELAY=2,GDAL_HTTP_MULTIRANGE="SERIAL"):
            with rasterio.open(url) as src:
                corners=[aff*(u,v) for u in (0,2048) for v in (0,2048)]
                xs,ys=transform('EPSG:4326',src.crs,*zip(*corners))
                px=[~src.transform*pt for pt in zip(xs,ys)]
                lo=np.maximum(0,np.floor(np.min(px,axis=0)).astype(int)-5)
                hi=np.minimum([src.width,src.height],np.ceil(np.max(px,axis=0)).astype(int)+5)
                if min(hi-lo)<=0:return np.zeros((3,2048,2048),dtype=np.uint8)
                w=Window(*lo,*(hi-lo))
                rgb=src.read([1,2,3],window=w,out_shape=(3,max(2,int(w.height/(8 if code=='SXM' else 2))),max(2,int(w.width/(8 if code=='SXM' else 2)))),resampling=Resampling.bilinear)
                local=src.window_transform(w)*Affine.scale(w.width/rgb.shape[2],w.height/rgb.shape[1])
                crs=src.crs
        out=np.zeros((3,2048,2048),dtype=np.uint8)
        reproject(rgb,out,src_crs=crs,src_transform=local,dst_crs="EPSG:4326",dst_transform=aff,resampling=Resampling.bilinear)
        np.save(p,out)
    return np.load(p,allow_pickle=False)

def tile_mosaic(code,dest):
    jobs=tilejobs(code,INN,16)
    def request_tile(job):
        x,y,url=job
        path=dest/f'INN-16-{x}-{y}.jpg'
        if not path.exists():
            r=requests.get(url,timeout=30)
            r.raise_for_status()
            img=Image.open(io.BytesIO(r.content))
            if img.size!=(256,256):raise ValueError("Unexpected WMTS tile")
            path.write_bytes(r.content)
            time.sleep(.18)
        return x,y,Image.open(path).convert('RGB')
    xs,ys,_=zip(*jobs)
    x0,y0=min(xs),min(ys)
    src=Image.new('RGB',(256*(max(xs)-x0+1),256*(max(ys)-y0+1)))
    with ThreadPoolExecutor(3) as pool:
        for x,y,t in pool.map(request_tile,jobs):
            src.paste(t,((x-x0)*256,(y-y0)*256))
    radius=math.pi*6378137
    step=2*radius/(2**16*256)
    local=Affine.translation(-radius+x0*step*256,radius-y0*step*256)*Affine.scale(step,-step)
    result=np.zeros((3,2048,2048),dtype=np.uint8)
    reproject(np.asarray(src).transpose(2,0,1),result,src_crs='EPSG:3857',src_transform=local,
              dst_crs='EPSG:4326',dst_transform=grid(code),resampling=Resampling.bilinear)
    return result.transpose(1,2,0),dict(tileZoom=16,tileBBox=[min(xs),min(ys),max(xs),max(ys)])

def service(code,url,dest):
    path=dest/(code+'84.jpg')
    if not path.is_file():
        r=requests.get(url,timeout=55)
        r.raise_for_status()
        bitmap=Image.open(io.BytesIO(r.content))
        if bitmap.format!='JPEG' or bitmap.size!=(2048,2048):raise ValueError('Unexpected service response')
        path.write_bytes(r.content)
    with Image.open(path) as img:
        if img.format!='JPEG' or img.size!=(2048,2048):raise ValueError('Bad image')
        return np.asarray(img.convert('RGB'))

def fill_gaps(code,rgb,record):
    # Some coastal WMS/COG products end in a diagonal strip of no-data.
    # Detect broad blank regions, not individual rooftop highlights.
    v=rgb.max(axis=2)
    low=v<9 if code=='GIB' else (v<2)|(rgb.min(axis=2)>249)
    mask=Image.fromarray(low.astype(np.uint8)*255).resize((512,512),Image.Resampling.BOX)
    mask=mask.point(lambda x:255 if x>=211 else 0).filter(ImageFilter.MinFilter(3))
    mask=mask.filter(ImageFilter.MaxFilter(7)).resize((2048,2048),Image.Resampling.NEAREST)
    mask=mask.filter(ImageFilter.GaussianBlur(2))
    frac=1-np.asarray(mask).mean()/255
    if frac<.66:raise ValueError('Insufficient orthophoto coverage')
    meta=json.loads((PUBLIC/'imagery45.js').read_text(encoding='utf-8').split('export const imagery45=')[1])[code]
    patch=PUBLIC/f'metro45-{code}.webp'
    if hashlib.sha256(patch.read_bytes()).hexdigest()!=meta['sha256']:raise ValueError('Fallback changed')
    lat,lon=city()[code]
    if meta['lat']!=lat or meta['lon']!=lon or meta['metresPerPixel']!=10 or meta['ang']!=0:raise ValueError('Fallback registration mismatch')
    with Image.open(patch) as base:
        bg=base.convert('RGB').resize((2048,2048),Image.Resampling.BICUBIC,box=(563.2,563.2,972.8,972.8))
    record.update(orthoCoverage=round(frac,6),fallback=meta['asset'],fallbackSha256=meta['sha256'],
                  fallbackLegal=meta['legal'],credit=record['credit']+'. '+meta['credit'])
    # Tone-match with the same geography from both surveys. Estimate a
    # channel-specific affine response from robust percentiles of the overlap.
    valid=np.asarray(mask)[::8,::8]==0
    ref=rgb[::8,::8][valid]
    sample=np.asarray(bg)[::8,::8][valid]
    lut=[]
    for c in range(3):
        l,h=np.percentile(sample[:,c],[10,90])
        a,b=np.percentile(ref[:,c],[10,90])
        gain=np.clip((b-a)/max(1,h-l),.35,1.25)
        lut.extend(np.clip((np.arange(256)-l)*gain+a,0,255).round().astype(int).tolist())
    bg=bg.point(lut)
    # Feather only inside valid measured coverage, never blend in missing pixels.
    small=mask.resize((256,256),Image.Resampling.BOX)
    smooth=small.filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(3.5))
    fade=ImageChops.lighter(mask,smooth.resize((2048,2048),Image.Resampling.BILINEAR))
    record['orthoFraction']=round(1-np.asarray(fade).mean()/255,6)
    return np.asarray(Image.composite(bg,Image.fromarray(rgb),fade))

def build(code,dest):
    now=datetime.now(timezone.utc).date().isoformat()
    if code in US_CODES:
        refs=naiprefs(code,dest)
        m=np.zeros((3,2048,2048),np.uint8)
        for stamp,url in refs:
            a=ortho_window(code,url,dest)
            valid=a.max(axis=0)>0
            m[:,valid]=a[:,valid]
        rgb=m.transpose(1,2,0)
        record=dict(credit='USGS, USDA, The National Map, NAIP orthoimagery '+refs[0][0][:4],
                    license='Public domain',legal=US,source=US,
                    contributors=[dict(acquired=stamp,source=url) for stamp,url in refs])
    elif code=='SXM':
        rgb=ortho_window(code,SXM,dest).transpose(1,2,0)
        record=dict(credit='IGN France, Saint-Martin February 2017 Orthoimage via OpenAerialMap, adapted under CC BY 4.0',
            source=SXM,acquired='2017-02-16',license='CC BY 4.0',legal=BY,
            catalogue='https://api.openaerialmap.org/meta/59e62be03d6412ef7220c1ba')
    elif code=='GIB':
        url=GIB.format(bbox(code,True))
        rgb=service(code,url,dest)
        record=dict(credit='Obra derivada de PNOA Máxima Actualidad, IGN/CNIG, CC BY 4.0 scne.es',
                    source=url,license='IGN, compatible with CC BY 4.0',legal=PNOA,licenseURL=BY)
    elif code=='INN':
        rgb,extent=tile_mosaic(code,dest)
        record=dict(credit='Data source: basemap.at',license='CC BY 4.0',legal=BY,
                    attributionURL='https://basemap.at/',source=INN,**extent)
    elif code=='CDG':
        url=CDG.format(bbox(code,True))
        rgb=service(code,url,dest)
        record=dict(credit='IGN France, BD ORTHO®, consultée le '+now,license='Licence Ouverte 2.0',legal=IGN,
                    licenseURL='https://www.etalab.gouv.fr/licence-ouverte-open-licence/',source=url)
    elif code=='ZRH':
        url=ZRH.format(bbox(code))
        rgb=service(code,url,dest)
        record=dict(credit='© swisstopo',source=url,product='SWISSIMAGE',license='swisstopo OGD',legal=SWISS)
    else:
        raise ValueError('Unsupported city')
    if code in ('SXM','GIB'):rgb=fill_gaps(code,rgb,record)
    lat,lon=city()[code]
    if rgb.shape!=(2048,2048,3) or rgb[::5,::5].std()<14 or np.mean(rgb.max(axis=2)<2)>.002:
        raise ValueError('Unexpected orthophoto data for '+code)
    path=PUBLIC/f'aerial46-{code}.webp'
    out=io.BytesIO()
    Image.fromarray(rgb).save(out,format='WEBP',quality=87,method=5)
    data=out.getvalue()
    record.update(lat=lat,lon=lon,size=4096,pixels=2048,metresPerPixel=2,ang=0,asset=path.name,
        retrieved=now,bbox=list(coords(code)),sha256=hashlib.sha256(data).hexdigest(),bytes=len(data),
        processing='Cropped and resampled to north-up local metres.'+(' Coastal gaps use tone-matched, feathered Sentinel-2.' if 'fallback' in record else ''))
    with tempfile.NamedTemporaryFile(dir=PUBLIC,delete=False) as f:f.write(data)
    Path(f.name).replace(path)
    return record

def verify(code,item):
    lat,lon=city()[code]
    path=PUBLIC/f'aerial46-{code}.webp'
    if item['asset']!=path.name or item['lat']!=lat or item['lon']!=lon or item['ang']!=0:
        raise ValueError('Registration changed '+code)
    if not np.allclose(grid(code)*(1024,1024),(lon,lat),rtol=0,atol=1e-9):raise ValueError('Origin mismatch')
    if not np.allclose(item['bbox'],coords(code),rtol=0,atol=1e-9):raise ValueError('Extent mismatch')
    if not .66<=item.get('orthoFraction',1)<=1:raise ValueError('Unexpected coverage')
    if item['size']!=4096 or item['pixels']!=2048 or item['metresPerPixel']!=2:raise ValueError('Unexpected scale')
    if not all(item[k] for k in ('credit','license','legal','source')):raise ValueError('Missing attribution')
    if hashlib.sha256(path.read_bytes()).hexdigest()!=item['sha256']:raise ValueError('Hash mismatch')
    if item.get('fallback'):
        if hashlib.sha256((PUBLIC/f'metro45-{code}.webp').read_bytes()).hexdigest()!=item['fallbackSha256']:
            raise ValueError('Source background changed for '+code)
    with Image.open(path) as img:
        if img.format!='WEBP' or img.size!=(2048,2048) or img.mode!='RGB':raise ValueError('Bad image dimensions')
        v=np.asarray(img)
        if np.mean(v.max(axis=2)<3)>.003 or v[::5,::5].std()<13:raise ValueError('Coverage check failed '+code)
    print(code,'verified',item['bytes'],'bytes',item.get('orthoFraction',1),'orthophoto fraction',flush=True)

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('cache',type=Path)
    ap.add_argument('cities',nargs='*')
    ap.add_argument('--verify',action='store_true')
    args=ap.parse_args()
    dest=args.cache.resolve()
    if dest==PUBLIC or PUBLIC in dest.parents:raise ValueError('Keep the cache outside public/')
    codes=list(US_CODES)+['ZRH','CDG','INN','SXM','GIB']
    queue=args.cities or codes
    if any(k not in codes for k in queue):raise ValueError('Unknown city')
    manifest=json.loads(MANIFEST.read_text(encoding='utf8').removeprefix(PREFIX)) if MANIFEST.exists() else {}
    for code in queue:
        if not args.verify:
            dest.mkdir(exist_ok=True,parents=True)
            # Source windows and service images are specific to this registration.
            origin=dest/(code+'-registered-bounds.txt')
            if origin.exists() and origin.read_text()!=bbox(code):
                raise ValueError('City centre changed. Use a fresh cache folder.')
            origin.write_text(bbox(code))
            manifest[code]=build(code,dest)
        verify(code,manifest[code])
        if not args.verify:
            with tempfile.NamedTemporaryFile(mode='w',encoding='utf8',dir=PUBLIC,delete=False) as f:
                f.write(PREFIX+json.dumps(manifest,separators=(',',':'),sort_keys=True,allow_nan=False)+'\n')
            Path(f.name).replace(MANIFEST)
if __name__=='__main__':main()
