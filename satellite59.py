"""Rebuild the wider IXL satellite sheets from open Copernicus data.
Requires Python 3.11, Pillow, numpy, scipy and pyproj. No keys or GIS server.
Use a working folder outside public/. See SATELLITE59.md for attribution.
"""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from io import BytesIO
import json
import math
from pathlib import Path
import sys
import time
from urllib.request import Request, urlopen
import warnings
import zlib

import numpy as np
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import gaussian_filter, map_coordinates

ROOT = Path(__file__).resolve().parent
N, SPACING = 4096, 10
ORIGIN = json.loads((ROOT / 'public/twin44-IXL.json').read_bytes())['source']['origin']
XY = Transformer.from_crs(4326, 32643, always_xy=True)
S3 = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/43/S/'
STAC = 'https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/'
DATE = '20261005'
JOIN = 3799700.


def coords(columns, rows):
    """Pixel centres in geographic coordinates, in the raw IXL runway frame."""
    lat, lon, a = ORIGIN
    x = (columns + .5 - N / 2) * SPACING
    z = (N / 2 - .5 - rows) * SPACING
    return (lon + (x * math.cos(a) + z * math.sin(a)) / (111320 * math.cos(math.radians(lat))),
            lat + (z * math.cos(a) - x * math.sin(a)) / 111320)


def projected(start, stop):
    return XY.transform(*coords(np.arange(N)[None, :], np.arange(start, stop)[:, None]))


def get_span(folder, source, start, size):
    """Read a bounded HTTP range. Reject partial, stale or non-range responses."""
    if not 0 < size <= 4 * 1024 * 1024 or start < 0:
        raise ValueError('Unexpected COG range')
    dest = folder / (source.split('/')[-2] + '-' + source.split('/')[-1] + f'.{start}.{size}')
    if dest.exists() and dest.stat().st_size == size:
        return dest.read_bytes()
    req = Request(source, headers={'Range': f'bytes={start}-{start+size-1}'})
    for delay in (1, 2, 3):
        try:
            with urlopen(req, timeout=30) as r:
                if r.status != 206 or not r.getheader('Content-Range', '').startswith(f'bytes {start}-{start+size-1}/'):
                    raise ValueError('Unexpected range response')
                data = r.read(size+1)
                if len(data) != size:
                    raise ValueError('Truncated COG')
            dest.write_bytes(data)
            return data
        except OSError:
            if delay == 3:
                raise
            time.sleep(delay)


def source_window(folder, region, date, band):
    """Decode only intersecting DEFLATE COG tiles, 10 m optical and 20 m scene classes."""
    scene = f'S2{date[0]}_43S{region}_{date[1:]}_0_L2A'
    uri = f'{S3}{region}/{date[1:5]}/{int(date[5:7])}/{scene}/{band}.tif'
    header = get_span(folder, uri, 0, 65536)
    with warnings.catch_warnings():
        # Only the directory of this known 10980-square COG is opened by Pillow.
        warnings.simplefilter('ignore', Image.DecompressionBombWarning)
        with Image.open(BytesIO(header)) as src:
            tags = src.tag_v2
            width = tags[322]
            x0, y0 = tags[33922][3:5]
            res = tags[33550][0]
            offsets, sizes = tags[324], tags[325]
            chans = 3 if band == 'TCI' else 1
            if not (src.size == (10980 if chans == 3 else 5490,)*2
                    and res == (10 if chans == 3 else 20) and tags[33550][1] == res
                    and tags[34737].startswith('WGS 84 / UTM zone 43N')
                    and tags[259] == 8 and tags[317] == 2 and tags[258] == (8,)*chans
                    and tags[277] == chans and tags[284] == 1 and tags[323] == width
                    and len(offsets) == len(sizes) == 121 and width*res == 10240
                    and x0 == 699960 and 3799000 < y0 < 3901000):
                raise ValueError(f'Unexpected GeoTIFF layout in {uri}')
    # Each 10,240 m COG tile covers the same ground for both SCL and TCI.
    # This mask is the union of all IXL pixel footprints plus filter support.
    # Guard it with a digest of the registered swath before any light correction.
    cells = ([0,1,2,3,4,5,11,12,13,14,15,16,23,24,25,26,27,34,35,36,37,38,45,46,47]
             if region=='GT' else [101,102,103])
    sx = min(k%11 for k in cells)
    sy = min(k//11 for k in cells)
    out = np.zeros(((1+max(k//11 for k in cells)-sy)*width,
                    (1+max(k%11 for k in cells)-sx)*width, chans), dtype='u1')
    def tile(k):
        raw = get_span(folder, uri, offsets[k], sizes[k])
        expected = width * width * chans
        dec = zlib.decompressobj()
        data = dec.decompress(raw, expected+1)
        if len(data) != expected or not dec.eof:
            raise ValueError('Unexpected DEFLATE stream')
        values = np.frombuffer(data, dtype='u1').reshape(width, width, chans)
        oy, ox = (k//11-sy)*width, (k%11-sx)*width
        # Predictor 2 stores successive horizontal differences per band.
        np.cumsum(values, axis=1, dtype='u1', out=out[oy:oy+width, ox:ox+width])
    print(scene, band, len(cells), sum(sizes[k] for k in cells), 'bytes', flush=True)
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(tile, sorted(cells)))
    return out, x0+sx*width*res, y0-sy*width*res, res, uri


def mosaic(folder, date, band):
    chans = 3 if band == 'TCI' else 1
    dst = np.zeros((N, N, chans), dtype='u1')
    sources = []
    for region in ['GT','GU']:
        plane, west, north, res, uri = source_window(folder, region, date, band)
        count = 0
        for r in range(0, N, 256):
            e, n = projected(r, r+256)
            use = n < JOIN if region == 'GT' else n >= JOIN
            if not np.any(use):
                continue
            count += int(use.sum())
            grid = [(north-n[use])/res-.5, (e[use]-west)/res-.5]
            for j in range(chans):
                dst[r:r+256,:,j][use] = map_coordinates(plane[:,:,j], grid, order=1 if chans==3 else 0)
        sources.append(dict(source=uri, stac=STAC+uri.split('/')[-2], pixels=count))
        del plane
    expected = {'TCI':'2e26d3ad8bf0f871aec0393e2cf7caafbdc73af4782ac90682775434d306f182',
                'SCL':'2ba4e25808ed0debea422474e216025de626b3a1342494832d6a251f85b74bdb'}
    if sha256(dst).hexdigest() != expected[band]:
        raise ValueError('Source, decoder or registration changed. Verify before continuing.')
    return dst, sources

# Taken from the TCI parent granule's public STAC record. The neighbouring
# GU swath was sampled within 15 seconds and shares the same solar model.
SUN = (157.659365762942, 49.0812098157332)


def dem_slice(folder):
    """Read just the two shared GLO-30 chips touching the 41 km field."""
    from peaks54 import SOURCES, CREDIT
    heights = np.empty((7200, 3600), dtype='f')
    refs = []
    for lat0 in (34, 33):
        key = f'Copernicus_DSM_COG_10_N{lat0}_00_E077_00_DEM'
        url = f'https://copernicus-dem-30m.s3.amazonaws.com/{key}/{key}.tif'
        path = folder/(key+'.tif')
        if not path.exists():
            with urlopen(url, timeout=100) as res:
                data = res.read(64*1024*1024)
            if sha256(data).hexdigest() != SOURCES[(lat0,77)]:
                raise ValueError('Unexpected GLO-30 tile')
            path.write_bytes(data)
        if sha256(path.read_bytes()).hexdigest() != SOURCES[(lat0,77)]:
            raise ValueError('Unexpected GLO-30 tile')
        k = (34-lat0)*3600
        with Image.open(path) as src:
            heights[k:k+3600] = np.array(src, dtype='f')
        refs.append(dict(url=url, sha256=SOURCES[(lat0,77)]))
    # Work at a coarser scale for slope. The DEM samples are 26–31 m apart,
    # so interpolate the normals smoothly rather than inventing 10 m ridges.
    cols = np.arange(N//2)[None,:]*2+.5
    rows = np.arange(N//2)[:,None]*2+.5
    lon,lat = coords(cols, rows)
    points = [(35-lat)*3600, (lon-77)*3600]
    g = map_coordinates(heights, points, order=1)
    if not (g.min() > 2500 and g.max() < 7500):
        raise ValueError('Coverage outside GLO-30 source')
    print('DEM range', g.min(), g.max(), flush=True)
    return g, dict(sources=refs, credit=CREDIT, minimum=float(g.min()), maximum=float(g.max()))


def compensate(plane, grid):
    # A restrained topographic correction on the display RGB values. This
    # reduces baked-in aspect contrast before game lighting. It does not
    # reconstruct reflectance, invisible ground or hidden shadow detail.
    az, el = map(math.radians, SUN)
    up = math.sin(el)
    sx = math.cos(el)*math.sin(az-ORIGIN[2])
    sz = math.cos(el)*math.cos(az-ORIGIN[2])
    dy, dx = np.gradient(gaussian_filter(grid, 1.12), 2*SPACING)
    incidence = (up - sx*dx + sz*dy)/np.sqrt(1 + dx*dx + dy*dy)
    gain = np.clip(((up+.37)/(np.maximum(0,incidence)+.37))**.68,.89,1.49)
    print('Direct illumination gain',np.percentile(gain,[1,50,99]),flush=True)
    x = np.arange(N)[None,:]*.5-.25
    for r in range(0,N,256):
        y = np.arange(r,r+256)[:,None]*.5-.25
        factor = map_coordinates(gain,np.broadcast_arrays(y,x),order=1,mode='nearest')
        chunk = plane[r:r+256].astype('f')
        # Gradually limit adjustments on already bright snow.
        snow = np.clip((chunk.mean(axis=2)-152.)/68.,0.,1.)
        scale = 1+(factor-1)*(1-.89*snow)
        plane[r:r+256] = np.clip(np.rint(chunk*scale[:,:,None]),0,255).astype('u1')


def pack(rgb, folder):
    outputs = []
    src = Image.fromarray(rgb)
    for name, size, cap in [('satellite59-IXL.webp',4096,3000000),
                            ('satellite59-IXL-2.webp',2048,850000)]:
        view = src if size==N else src.resize((size,size), Image.Resampling.LANCZOS)
        path = folder/name
        for quality in [83,79,75,71,67,63]:
            view.save(path,format='WEBP',quality=quality,method=4)
            length = path.stat().st_size
            print(name,'quality',quality,'bytes',length,flush=True)
            if length < cap:
                break
        else:
            raise ValueError('Texture did not meet mobile bandwidth cap')
        with Image.open(path) as encoded:
            if encoded.mode!='RGB' or encoded.size!=(size,size):
                raise ValueError('Unexpected texture')
            loss = np.mean((np.asarray(encoded,dtype='f')-np.asarray(view,dtype='f'))**2)
            psnr = float(10*math.log10(65025/loss))
            print('PSNR',round(psnr,2),flush=True)
            if psnr < 31:
                raise ValueError('Excessive texture loss')
        outputs.append(dict(asset=name, pixels=size, metresPerPixel=40960//size, bytes=length,
                            quality=quality, psnr=round(psnr,3), sha256=sha256(path.read_bytes()).hexdigest()))
    return outputs


def main(folder,dem):
    if (ROOT/'public').resolve() in (folder,*folder.parents):
        raise ValueError('Keep the raw cache outside public')
    folder.mkdir(exist_ok=True, parents=True)
    classes,mask_source = mosaic(folder, 'B'+DATE, 'SCL')
    labels,counts = np.unique(classes, return_counts=True)
    if not set(labels).issubset({2,4,5,6,7,11}):
        raise ValueError('Missing, saturated or cloud-affected pixels')
    del classes
    color,sources = mosaic(folder, 'B'+DATE, 'TCI')
    if np.any(color.max(axis=2)==0):
        raise ValueError('Unfilled optical sample')
    for i,item in enumerate(sources):
        item['classification']=mask_source[i]['source']
    stat = dict(site='IXL', acquired='2026-10-05', rawOrigin=ORIGIN, spanMetres=40960,
                pixelConvention='Pixel centres. X increases to the right. Forward Z increases to the top.',
                input='Sentinel-2B L2A TCI 10 m and SCL 20 m', crs=32643, sources=sources,
                sclPixels={int(k):int(v) for k,v in zip(labels,counts)},
                credit='Contains modified Copernicus Sentinel data 2026',
                legal='https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice',
                processing='Runway-aligned reprojection. Topographic contrast compensation using GLO-30.',
                sunAzimuth=SUN[0], sunElevation=SUN[1], inputRGBSHA256=sha256(color).hexdigest())
    grid,stat['elevation']=dem_slice(dem)
    compensate(color, grid)
    stat['outputs']=pack(color,folder)
    (folder/'satellite59.json').write_bytes((json.dumps(stat,indent=2,ensure_ascii=False)+'\n').encode('utf8'))


def verify(folder):
    """Verify the shipping assets and compare registration with the older winter crop."""
    from scipy.signal import fftconvolve
    stat = json.loads((folder/'satellite59.json').read_bytes())
    original = json.loads((ROOT/'public/approach46.json').read_bytes())['approach46-IXL.webp']
    if stat['rawOrigin'] != ORIGIN or ORIGIN != [original[k] for k in ('lat', 'lon', 'ang')]:
        raise ValueError('Changed aircraft registration')
    if (stat['spanMetres'] != 40960 or sum(stat['sclPixels'].values()) != N*N
            or sum(s['pixels'] for s in stat['sources']) != N*N
            or set(map(int, stat['sclPixels'])) - {2,4,5,6,7,11}):
        raise ValueError('Invalid classified coverage')
    expected = {'satellite59-IXL.webp': (4096, 3000000), 'satellite59-IXL-2.webp': (2048, 850000)}
    if {output['asset'] for output in stat['outputs']} != set(expected):
        raise ValueError('Missing image tiers')
    with Image.open(ROOT/'public/approach46-IXL.webp') as src:
        old = np.asarray(src.convert('L'), dtype='f')
    old = old-gaussian_filter(old, 8.)
    for output in stat['outputs']:
        path = folder/output['asset']
        n, budget = expected[output['asset']]
        if (path.stat().st_size != output['bytes'] or output['bytes'] > budget
                or sha256(path.read_bytes()).hexdigest() != output['sha256']
                or n != output['pixels'] or n*output['metresPerPixel'] != stat['spanMetres']):
            raise ValueError('Invalid satellite sheet receipt')
        with Image.open(path) as final:
            if final.size != (n,n) or final.mode != 'RGB' or final.format != 'WEBP':
                raise ValueError('Invalid satellite sheet')
            image = np.asarray(final.convert('L'), dtype='f')
        # Compare high-frequency content to tolerate seasonal and exposure changes.
        crop = image[n*5//16:n*11//16, n*5//16:n*11//16]
        scale = N//n
        local = old.reshape(1536//scale,scale,1536//scale,scale).mean(axis=(1,3))
        target = crop-gaussian_filter(crop, 8./scale)
        corr = fftconvolve(target, local[::-1,::-1], mode='same')
        peak = np.unravel_index(corr.argmax(), corr.shape)
        dx,dy = peak[1]-crop.shape[1]//2, peak[0]-crop.shape[0]//2
        score = np.corrcoef(target.ravel(), local.ravel())[0,1]
        print(path.name, output['bytes'], 'bytes. Relative offset', dx, dy, 'px. Correlation', round(score,3))
        if abs(dx)>1 or abs(dy)>1 or not score>.56:
            raise ValueError('Inspect the footprint before replacing the bundled imagery')


if __name__=='__main__':
    if len(sys.argv)==2 and sys.argv[1]=='--verify':
        verify(ROOT/'public')
    elif len(sys.argv) in (2,3):
        work = Path(sys.argv[1]).resolve()
        main(work, Path(sys.argv[2]).resolve() if len(sys.argv)>2 else work)
        verify(work)
    else:
        raise SystemExit('Usage: python -B satellite59.py <cache> [existing-GLO30-folder] or --verify')
