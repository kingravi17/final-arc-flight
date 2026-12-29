"""Bake open imagery onto Final Arc's measured runway grid.

Python 3 with rasterio, numpy, Pillow. Run from the project directory:
python aerial38.py
python aerial38.py --verify
Read GeoTIFF windows from public COGs and one Swiss WMS image. The original georeference and
source records ship with the resulting imagery as public/aerial38.json.
"""
from __future__ import annotations
import json
import math
import hashlib
import argparse
import os
import certifi
from datetime import datetime, timezone
from urllib.request import urlopen
from io import BytesIO
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from affine import Affine
import numpy as np
import rasterio
from rasterio.warp import reproject, transform, Resampling
from rasterio.windows import Window
from PIL import Image

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "public"
SPAN = 15360
PIXELS = 1536
SCENES = {"HYD": "S2B_44QKE_20260512_0_L2A", "SFO": "S2A_10SEG_20260714_0_L2A",
          "ZRH": "S2C_32TMT_20260523_0_L2A"}
NOTICE = "https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice"


def coordinate(airport, side, pixels, offset_x=0, offset_z=0):
    # Inverse of map37.mjs, in degrees per metre, using the same local scale
    # as OpenStreetMap footprints. Coordinates refer to the top-left corner.
    angle = airport["ang"]
    x, z = math.cos(angle), math.sin(angle)
    lat, lon = airport["lat"], airport["lon"]
    return (Affine.translation(lon, lat)
            * Affine.scale(1 / (111320 * math.cos(math.radians(lat))), 1 / 111320)
            * Affine(x, z, 0, -z, x, 0)
            * Affine.translation(offset_x - side/2, offset_z + side/2)
            * Affine.scale(side/pixels, -side/pixels))


def site(code):
    raw = (PUBLIC / f"site-{code}.js").read_text(encoding="utf-8")
    info = json.JSONDecoder().raw_decode(raw.split("export default ")[1])[0]
    if info["id"] != code:
        raise ValueError(code)
    return {k: info[k] for k in ("lat", "lon", "ang")}


def true_color_url(scene):
    _, tile, date, *_ = scene.split("_")
    return ("https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/"
            f"{int(tile[:2])}/{tile[2]}/{tile[3:]}/{date[:4]}/{int(date[4:6])}/{scene}/TCI.tif")


def projected_window(url, aff, rgb=False):
    """Read just the overlapping COG window, including partial adjacent granules."""
    out = np.zeros((3 if rgb else 1,PIXELS,PIXELS),dtype=np.uint8)
    # Hosted GDAL wheels may have no compiled-in path to system CA roots.
    # Honour an explicitly provided CA bundle and keep TLS verification on.
    bundle=os.getenv('CURL_CA_BUNDLE') or os.getenv('SSL_CERT_FILE') or certifi.where()
    with rasterio.Env(CURL_CA_BUNDLE=bundle,GDAL_HTTP_CONNECTTIMEOUT=12,
                      GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",GDAL_HTTP_TIMEOUT=30,
                      GDAL_HTTP_MAX_RETRY=2,GDAL_HTTP_RETRY_DELAY=3,GDAL_HTTP_MULTIRANGE="SERIAL"):
        with rasterio.open(url) as src:
            corners = [aff*(u,v) for u in (0,PIXELS) for v in (0,PIXELS)]
            xs,ys=transform("EPSG:4326",src.crs,*zip(*corners))
            px = [~src.transform*p for p in zip(xs,ys)]
            low = np.maximum(0,np.floor(np.min(px,axis=0)).astype(int)-5)
            high = np.minimum([src.width,src.height],np.ceil(np.max(px,axis=0)).astype(int)+5)
            if any(low>=high):
                return out
            if max(high-low)>3600 or src.dtypes[0]!='uint8':
                raise ValueError('Unexpected source resolution')
            window=Window(*low,*(high-low))
            reproject(src.read([1,2,3] if rgb else [1],window=window),out,
                      src_crs=src.crs,src_transform=src.window_transform(window),
                      dst_crs="EPSG:4326",dst_transform=aff,
                      resampling=Resampling.cubic if rgb else Resampling.nearest)
    return out


def project_registered(code, airport, output, options, limit=16):
    """Project actual Sentinel scenes. Retain a clear pixel before any cloudy one."""
    aff=coordinate(airport,SPAN,PIXELS)
    rows=PIXELS
    rgb=np.zeros((3,rows,rows),dtype=np.uint8)
    owner=np.zeros((rows,rows),dtype=np.uint8)
    clear=np.zeros_like(owner,dtype=bool)
    records=[]
    errors=[]
    for clouds,scene in options[:limit]:
        url=true_color_url(scene)
        scl=url.replace('TCI.tif','SCL.tif')
        try:
            classes=projected_window(scl,aff)[0]
            # ESA L2A scene classification, excluding missing, saturated,
            # cloud shadows, medium/high clouds and cirrus.
            useful=np.isin(classes,[2,4,5,6,7,11])
            if not (useful & ~clear).any():
                continue
            frame=projected_window(url,aff,True)
        except (ValueError,OSError,rasterio.errors.RasterioError) as exc:
            errors.append(scene+' '+str(exc)[:155])
            continue
        good=(frame.max(axis=0)>0)&(classes!=0)&(classes!=1)
        mask=good & ((owner==0) | (useful & ~clear))
        if not mask.any():
            continue
        stamp=scene.split('_')[2]
        records.append(dict(scene=scene,source=url,classification=scl,cloudCoverPercent=clouds,
            acquired=f'{stamp[:4]}-{stamp[4:6]}-{stamp[6:]}',
            stac='https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/'+scene))
        owner[mask]=len(records)
        rgb[:,mask]=frame[:,mask]
        clear[mask]=useful[mask]
        # Local conditions matter more than the provider's whole-tile percentage.
        inner=clear[rows//2-440:rows//2+500,rows//2-120:rows//2+120]
        if (owner>0).mean()>=.9998 and clear.mean()>=.995 and inner.mean()>=.999:
            break
    else:
        raise ValueError(f'Insufficient image coverage {(owner>0).mean():.4f}, clear fraction {clear.mean():.4f}. '+' | '.join(errors[-3:]))
    if rgb.std()<11:
        raise ValueError('Insufficient visual detail')
    parts=[]
    for i,record in enumerate(records,1):
        count=int((owner==i).sum())
        if count:
            parts.append(dict(record,pixelsUsed=count))
    parts.sort(key=lambda r:-r["pixelsUsed"])
    path=output/f'aerial38-{code}.webp'
    Image.fromarray(rgb.transpose(1,2,0)).save(path,quality=84,method=5)
    years=', '.join(sorted({p['acquired'][:4] for p in parts}))
    return dict(parts[0],asset=path.name,contributors=parts,coverage=float((owner>0).mean()),
                clearFraction=float(clear.mean()),approachClearFraction=float(inner.mean()),
                credit='Contains modified Copernicus Sentinel data '+years,legal=NOTICE,
                processing='Windowed, reprojected and resampled with L2A scene classification. Dates can vary across the mosaic.',
                pixels=PIXELS,metresPerPixel=SPAN/PIXELS,spanMetres=SPAN,
                sha256=hashlib.sha256(path.read_bytes()).hexdigest(),**airport)


def project(code):
    scene = SCENES[code]
    date = scene.split("_")[2]
    url = true_color_url(scene)
    airport = site(code)
    aff = coordinate(airport, SPAN, PIXELS)
    assert np.allclose(aff * (PIXELS / 2, PIXELS / 2), [airport["lon"], airport["lat"]], atol=1e-10)
    # Only transfer the source pixels intersecting this airport's rotated square.
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_TIMEOUT=30,
                      GDAL_HTTP_MAX_RETRY=2, GDAL_HTTP_RETRY_DELAY=2, GDAL_HTTP_MULTIRANGE="SERIAL"):
        with rasterio.open(url) as src:
            corners = [aff * (px,py) for px in [0, PIXELS] for py in [0, PIXELS]]
            xs, ys = transform("EPSG:4326", src.crs, *zip(*corners))
            px = [~src.transform * p for p in zip(xs, ys)]
            low, high = np.floor(np.min(px, axis=0)).astype(int)-5, np.ceil(np.max(px, axis=0)).astype(int)+5
            if min(low)<0 or high[0]>src.width or high[1]>src.height:
                raise ValueError(f"{scene} does not cover {code}")
            window = Window(*low, *(high-low))
            source = src.read([1,2,3], window=window)
            crs = src.crs
            src_affine = src.window_transform(window)
    rgb = np.zeros((3, PIXELS, PIXELS), dtype="uint8")
    reproject(source, rgb, src_crs=crs, src_transform=src_affine, dst_crs="EPSG:4326",
              dst_transform=aff, resampling=Resampling.cubic)
    if (rgb.max(axis=0)==0).mean()>.0002 or rgb.std()<11:
        raise ValueError(f"{code} source coverage insufficient")
    file = PUBLIC / f"aerial38-{code}.webp"
    Image.fromarray(rgb.transpose(1,2,0)).save(file, quality=84, method=5)
    print(code, scene, "loaded", file.stat().st_size, "bytes", flush=True)
    return code, {"scene":scene, "acquired":f"{date[:4]}-{date[4:6]}-{date[6:]}",
                  "asset":file.name,"source":url,
                  "stac":f"https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/{scene}",
                  "credit":f"Contains modified Copernicus Sentinel data {date[:4]}",
                  "pixels": PIXELS, "metresPerPixel":SPAN/PIXELS,
                  "sha256":hashlib.sha256(file.read_bytes()).hexdigest(), **airport}



NAIP_SCENES = ("m_3712230_nw_10_060_20240520", "m_3712229_ne_10_060_20240520",
               "m_3712222_sw_10_060_20240520", "m_3712221_se_10_060_20240520")
NAIP_ROOT = "https://naipeuwest.blob.core.windows.net/naip/v002/ca/2024/ca_060cm_2024/37122/"
PATCH_SPAN = 4096
PATCH_N = 2048


def sample_naip(scene):
    aff = coordinate(site("SFO"), PATCH_SPAN, PATCH_N, 0, 1200)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_TIMEOUT=25,
                      GDAL_HTTP_MAX_RETRY=1, GDAL_HTTP_RETRY_DELAY=1, GDAL_HTTP_MULTIRANGE="SERIAL"):
        with rasterio.open(NAIP_ROOT+scene+".tif") as src:
            points = [aff*(px,py) for px in [0,PATCH_N] for py in [0,PATCH_N]]
            lims = transform("EPSG:4326",src.crs,*zip(*points))
            extent = [~src.transform * xy for xy in zip(*lims)]
            lo = np.maximum(0,np.floor(np.min(extent,axis=0)).astype(int)-4)
            hi = np.minimum([src.width,src.height],np.ceil(np.max(extent,axis=0)).astype(int)+4)
            w = Window(*lo,*(hi-lo))
            rgb = src.read([1,2,3],window=w,out_shape=(3,int(w.height/2),int(w.width/2)),resampling=Resampling.bilinear)
            local = src.window_transform(w) * Affine.scale(w.width/rgb.shape[2],w.height/rgb.shape[1])
            crs = src.crs
    out=np.zeros((3,PATCH_N,PATCH_N),dtype="uint8")
    reproject(rgb,out,src_crs=crs,src_transform=local,dst_crs="EPSG:4326",dst_transform=aff,resampling=Resampling.bilinear)
    return out


def naip():
    rgb = np.zeros((3,PATCH_N,PATCH_N),dtype="uint8")
    with ThreadPoolExecutor(4) as x:
        for item in x.map(sample_naip,NAIP_SCENES):
            mask=item.max(axis=0)>0
            rgb[:,mask]=item[:,mask]
    if (rgb.max(axis=0)==0).mean()>.0002: raise ValueError("Incomplete NAIP")
    return Image.fromarray(rgb.transpose(1,2,0))


SWISS = 'https://wms.geo.admin.ch/?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=ch.swisstopo.swissimage&SRS=EPSG%3A2056&BBOX=2680495%2C1255077%2C2685985%2C1260567&WIDTH=3072&HEIGHT=3072&FORMAT=image%2Fjpeg&STYLES='
SWISS_AFF = Affine(5490/3072,0,2680495,0,-5490/3072,1260567)


def swiss(data):
    image = Image.open(BytesIO(data))
    if image.size != (3072,3072):
        raise ValueError("Unexpected Swiss mosaic grid")
    src = np.asarray(image.convert("RGB")).transpose(2,0,1).copy()
    dest = np.zeros((3,PATCH_N,PATCH_N),dtype="uint8")
    aff = coordinate(site("ZRH"),PATCH_SPAN,PATCH_N,0,1200)
    reproject(src,dest,src_crs="EPSG:2056",src_transform=SWISS_AFF,
              dst_crs="EPSG:4326",dst_transform=aff,resampling=Resampling.cubic)
    if dest.std()<11 or (dest.max(axis=0)==0).mean()>.0002:
        raise ValueError("Swiss mosaic coverage insufficient")
    return Image.fromarray(dest.transpose(1,2,0))


def detail_meta(code):
    output = PUBLIC/f"detail38-{code}.webp"
    base = {"asset":output.name, "spanMetres":PATCH_SPAN, "centerX":0, "centerZ":1200,
            "pixels":PATCH_N, "metresPerPixel":PATCH_SPAN/PATCH_N,
            "sha256":hashlib.sha256(output.read_bytes()).hexdigest()}
    if code=="ZRH":
        return dict(base,credit="©swisstopo",source=SWISS,
            layer="ch.swisstopo.swissimage",retrieved=datetime.now(timezone.utc).date().isoformat(),
            vintage="SWISSIMAGE current mosaic. Different parts may have different acquisition dates.",
            legal="https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices")
    return dict(base,credit="USDA National Agriculture Imagery Program (NAIP)",
        source=[NAIP_ROOT+s+".tif" for s in NAIP_SCENES],
        acquired="2024-05-20", provider="USDA, via Microsoft Planetary Computer",
        legal="https://www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-national-agriculture-imagery-program-naip")


def save_manifest(sites):
    out={"attribution":"Contains modified Copernicus Sentinel data 2026",
         "legal":NOTICE,"product":"Sentinel-2 Level-2A true-colour composite",
         "processing":"Windowed, reprojected, resampled and WebP compressed",
         "orientation":"Top is runway forward (+z), right is +x. Base centre is the threshold. Detail patches use offsets in metres.",
         "spanMetres":SPAN,"sites":sites,
         "details":{code:detail_meta(code) for code in ["SFO","ZRH"]}}
    (PUBLIC / "aerial38.json").write_text(json.dumps(out,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")


def verify():
    data=json.loads((PUBLIC / "aerial38.json").read_text(encoding="utf-8"))
    hashes=set()
    for part in ["sites","details"]:
        for code,record in data[part].items():
            name=record["asset"]
            raw=(PUBLIC/name).read_bytes()
            checksum=hashlib.sha256(raw).hexdigest()
            if checksum!=record["sha256"] or checksum in hashes:
                raise ValueError("Source hash/uniqueness failed for "+name)
            hashes.add(checksum)
            n=record["pixels"]
            with Image.open(BytesIO(raw)) as image:
                if image.size!=(n,n):raise ValueError(name+" dimensions")
            z=record.get("centerZ",0)
            side=record.get("spanMetres",data["spanMetres"])
            a=site(code)
            for k in ("lat","lon","ang"):
                if data["sites"][code][k]!=a[k]:raise ValueError(code+" survey changed")
            aff=coordinate(a,side,n,0,z)
            # Compute independent local offsets to catch texture axis reversals
            # at the threshold, 2 km down the strip, and both sides of final.
            for x,along in [(0,0),(0,2000),(-650,-600),(650,-600)]:
                lon,lat=aff*(n*(.5+x/side),n*(.5-(along-z)/side))
                u=(lon-a["lon"])*111320*math.cos(math.radians(a["lat"]))
                v=(lat-a["lat"])*111320
                C=math.cos(a["ang"]);S=math.sin(a["ang"])
                if abs(x-u*C+v*S)>1e-5 or abs(along-u*S-v*C)>1e-5:
                    raise ValueError(name+" georeference")
            print(name,n,"px",len(raw),"bytes, registration and hash OK")


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify",action="store_true",help="Check delivered assets locally, no network requests")
    args=parser.parse_args()
    if not args.verify:
        with ThreadPoolExecutor(max_workers=3) as workers:
            sites = dict(workers.map(project, SCENES))
        # WMS returns the current open mosaic. Its imagery can change over time.
        with urlopen(SWISS,timeout=60) as src:
            swiss(src.read()).save(PUBLIC/"detail38-ZRH.webp",quality=82,method=5)
        naip().save(PUBLIC/"detail38-SFO.webp",quality=82,method=5)
        save_manifest(sites)
    verify()


if __name__=="__main__":
    main()
