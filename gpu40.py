"""Final Arc offline orthophoto and building pass. Needs PyTorch, Pillow, NumPy.
python gpu40.py --stage=/input/stage --out=/output/airport [--require-gpu]

Input must have passed stage38's licensing and geospatial checks. These checks
bind the two assets to that manifest. No executable stage content is loaded.
All outputs are derivative candidates. Keep stage38.json and credits with them.
"""
import argparse
import hashlib
import io
import json
import math
from pathlib import Path
import re
import time

import numpy as np
from PIL import Image, ImageDraw
import torch
import torch.nn.functional as F

N, SPAN = 1536, 15360
M = SPAN / N


def require(ok, message):
    if not ok:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read_stage(folder):
    def read(name, limit):
        p = folder / name
        require(p.is_file() and not p.is_symlink() and 0 < p.stat().st_size <= limit, 'Bad input ' + name)
        return p.read_bytes()

    raw = read('stage38.json', 131072)
    stage = json.loads(raw)
    code = stage['airport']
    require(stage['ready'] is True and re.fullmatch('[A-Z]{3}', code), 'Not a prepared stage')
    raster, vector = 'aerial38-' + code + '.webp', 'detail38-' + code + '.js'
    photo, geom = read(raster, 8388608), read(vector, 4194304)
    info = stage['imagery']
    require(sha(photo) == stage['files'][raster] == info['sha256'] and
            sha(geom) == stage['files'][vector], 'Staged checksum mismatch')
    require(info['asset'] == raster and info['credit'] and info['legal'] and
            info['spanMetres'] == SPAN and info['pixels'] == N, 'Incorrect source grid')
    prefix = b'export default '
    require(geom.startswith(prefix), 'Expected a JSON geometry module')
    geo = json.loads(geom[len(prefix):])
    require(geo['id'] == code and geo['source']['alignment'] == stage['alignment'] and
            geo['runways'][0][0] == stage['runway'] == stage['alignment']['runway'] and
            0 < len(geo['buildings']) <= 4000, 'Incorrect building or runway data')
    for area, height, pts, origin, _, _ in geo['buildings']:
        require(0 < area < 1e9 and 0 <= height <= 190 and origin in (0, 1, 2) and
                6 <= len(pts) <= 700 and len(pts) % 2 == 0 and
                all(type(v) is int and abs(v) < 20000 for v in pts), 'Invalid building')
    with Image.open(io.BytesIO(photo), formats=['WEBP']) as im:
        require(im.size == (N, N) and not im.is_animated, 'Expected a square 1536 px orthophoto')
        rgb = np.array(im.convert('RGB'), dtype=np.uint8)
    return stage, sha(raw), geo, rgb


def height(row):
    # Same inference as actualHeight38, only for missing OSM heights.
    return row[1] or min(20., max(3.8, math.sqrt(row[0]) * .29))


def geometry(rows, shape, project):
    layer = Image.new('F', shape)
    paint = ImageDraw.Draw(layer)
    # The highest roof wins in overlapping footprints.
    for row in sorted(rows, key=height):
        vertices = row[2]
        polygon = [project(x, z) for x, z in zip(vertices[::2], vertices[1::2])]
        paint.polygon(polygon, fill=height(row))
    return np.array(layer, dtype=np.float32)


def blur(field, size):
    return F.avg_pool2d(field[None, None], size, 1, size//2, count_include_pad=False)[0, 0]


def surfaces(geo, shape, project, scale, paint=False):
    # Mapped apron rings, taxiway centrelines and measured runway widths.
    # Centre paint and nominal taxi widths are illustrative in the QA view.
    mask = Image.new('L', shape)
    pen = ImageDraw.Draw(mask)
    def path(p):
        return [project(x,z) for x,z in zip(p[::2],p[1::2])]
    for p in geo['apron']:
        if len(p) >= 6:
            pen.polygon(path(p),fill=1)
    for p in geo['taxi']:
        if len(p) >= 4:
            pen.line(path(p),fill=2,width=max(1,round(16/scale)),joint='curve')
    if paint:
        for p in geo['taxi']:
            if len(p) >= 4:
                pen.line(path(p),fill=3)
    for _, x, z, a, b, width in geo['runways']:
        length = math.hypot(a-x,b-z)
        require(1 <= length <= 16000 and 1 <= width <= 300, 'Invalid runway size')
        dx, dz = (a-x)/length, (b-z)/length
        def point(t,offset=0):
            return project(x+t*dx+dz*offset,z+t*dz-dx*offset)
        r = width/2
        pen.polygon([point(0,-r),point(length,-r),point(length,r),point(0,r)],fill=4)
        if paint:
            for off in (r-1,1-r):
                pen.line([point(0,off),point(length,off)],fill=5)
            for t in range(50,int(length)-30,60):
                pen.line([point(t),point(t+30)],fill=5,width=2)
    return np.array(mask,dtype=np.uint8)


def ambient(rows, device):
    # Rasterise the local XZ survey at 5 m and trace skylines in eight
    # directions. Squared sine of the horizon angle estimates the obscured
    # cosine-weighted hemisphere. No time of day is baked into this albedo.
    raster = geometry(rows, (2*N, 2*N), lambda x,z: (N+2*x/M, N-2*z/M))
    h = torch.from_numpy(raster).to(device)
    roof = F.max_pool2d(h[None, None], 2)[0, 0]
    fraction = F.avg_pool2d((h > 0).float()[None, None], 2)[0, 0]
    del h, raster
    # Zero borders prevent occlusion wrapping from the opposite edge.
    pad = 8
    p = F.pad(roof, (pad,)*4)
    occlusion = torch.zeros_like(roof)
    for u, v in ((1,0), (1,1), (0,1), (-1,1), (-1,0), (-1,-1), (0,-1), (1,-1)):
        horizon = torch.zeros_like(roof)
        for d in (1, 2, 3, 5, 8):
            x, y = pad+u*d, pad+v*d
            slope = (p[y:y+N, x:x+N]-roof)/(d*M*math.hypot(u,v))
            horizon = torch.maximum(horizon, slope)
        sq = horizon.square()
        occlusion += sq/(1+sq)
    shade = (occlusion + .65*fraction*(1-fraction))/8
    return (.64*shade + .36*blur(shade, 3)).clamp(0, 1)


def albedo(rgb, geo, device):
    occlusion = ambient(geo['buildings'], device)
    # The original pixels stay on their native grid. Recover local detail
    # from the same photograph using a luminance pyramid. Keep water smooth,
    # and avoid bright haloes around deep shadows and reflective roof panels.
    r, g, b = torch.as_tensor(rgb, device=device).permute(2,0,1).float().div_(255).unbind()
    light = r*.213+g*.715+b*.072
    fine = blur(light, 3)
    mid = blur(light, 7)
    wet = ((b-r)*8).clamp(0, 1)
    leaves = ((g-.5*(r+b)) * 5).clamp(0, 1)
    grain = ((light-fine)*(.25+.13*leaves)+(fine-mid)*.115).clamp(-.036,.036)
    detail = grain*(1-.84*wet)*(4*light*(1-light))
    gain = ((light+detail)/light.clamp_min(.015)).clamp(.90,1.10)
    gain *= 1-.19*occlusion
    labels = surfaces(geo,(N,N),lambda x,z:(N/2+x/M,N/2-z/M),M)
    # Slight chroma reduction on surveyed concrete, preserving its original
    # reflectance, wear, patches and markings. No projected paint on the map.
    paved = blur(torch.from_numpy(labels).to(device).ne(0).float(),3)
    texture = torch.stack([torch.lerp(channel,light,.21*paved)*gain for channel in (r,g,b)])
    return texture.clamp_(0,1), float(occlusion.max().item())


def viewpoint(geo):
    # Frame a large mapped building and the nearest runway. Preserve actual
    # relative heights and the aspect of the runway without vertical exaggeration.
    length = geo['runways'][0][4]
    def centre(row):
        coords = row[2]
        return 2*sum(coords[::2])/len(coords), 2*sum(coords[1::2])/len(coords)
    def weight(row):
        x,z = centre(row)
        return row[0] / (1+(abs(x)/830)**2+((z-length*.53)/870)**2)
    x,z = centre(max(geo['buildings'], key=weight))
    return (.54*max(-1600,min(1600,x)), max(0,min(length,z)),
            .72 if x < 0 else -.72, max(1640.,min(3250.,abs(x)*2.45)))


def preview(texture, geo):
    # Parallel camera, 1.5x supersampling. u is screen-right, v is distance
    # down the screen on the ground plane. A vertical voxel projects from v
    # to v - height*cos(tilt)/metresPerPixel. The nearest occupied segment
    # in each column wins, equivalent to a depth buffer for this camera.
    device = texture.device
    cx, cz, az, extent = viewpoint(geo)
    w, h = 1920, 1080
    scale = extent/w
    ca, sa = math.cos(az), math.sin(az)
    tilt = math.radians(32)
    sn, rise = math.sin(tilt), math.cos(tilt)/scale
    total = h+math.ceil(190*rise)+1

    def project(x,z):
        x, z = x-cx, z-cz
        return w/2+(ca*x-sa*z)/scale, h/2-(sa*x+ca*z)*sn/scale
    plane = geometry(geo['buildings'], (w,total), project)
    column = torch.from_numpy(plane).to(device)
    pixels = (column*rise).round().int()
    y = torch.arange(total, dtype=torch.int32, device=device)[:,None].expand(-1,w)
    start = (y-pixels).clamp_min(0).long()
    front = y.clone()
    front.scatter_reduce_(0, start, y, reduce='amax')
    del start
    depth = front[:h].cummax(0).values
    dz = (depth-y[:h]).float()
    top = torch.gather(pixels, 0, depth.long())
    wall = top-dz > .5
    roof = (dz > 0) & ~wall
    # Pull source colours via the inverse camera projection directly on
    # the compute device, mapping world origin to the image centre.
    u = (torch.arange(w, device=device)[None,:]+.5-w/2)*scale
    v = (h/2-depth.float()-.5)*(scale/sn)
    grid = torch.stack((cx+ca*u+sa*v, -cz+sa*u-ca*v), -1)*(2/SPAN)
    scene = F.grid_sample(texture[None],grid[None],align_corners=False,
                          mode='bilinear',padding_mode='border')[0]
    del front
    # Soft directional ground shadows in the diagnostic preview only.
    shadow = torch.zeros((h,w), device=device)
    for d in (1,2,3,4,6,8,11,15,21,29,40,56):
        neighbour = column[d:h+d, :w-d]
        shadow[:,d:] = torch.maximum(shadow[:,d:], (neighbour-d*scale*1.2).clamp(0,1))
    shadow = blur(shadow, 5)
    labels = surfaces(geo,(w,h),project,scale,paint=True)
    paving = torch.from_numpy(labels).to(device)
    # QA-only vector overlay in the same projection as the extruded city.
    # Actual reflectance variation remains visible beneath the surfaces.
    xmetres,zmetres = grid.unbind(-1)
    joints = torch.minimum((xmetres*SPAN/2)%9,(zmetres*SPAN/2)%9)
    concrete = (.63*scene+.18)*(.95-.085*(joints < .95))
    apron = torch.where(paving == 1,concrete,scene)
    asphalt = torch.tensor([.105,.115,.133],device=device)[:,None,None]+scene*.28
    ground = torch.where(paving == 2,asphalt+.07,apron)
    ground = torch.where(paving == 3,torch.tensor([.78,.61,.28],device=device)[:,None,None],ground)
    ground = torch.where(paving == 4,asphalt,ground)
    ground = torch.where(paving == 5,.68+ground*.26,ground)*(1-.39*shadow)
    # Relative roof lightness comes from the actual photo. Add small rail
    # highlights at the visible parapets, and shade the exposed façades by
    # their projected normal. Windows are a visual approximation.
    light = scene.mean(0)
    edge = roof & (torch.roll(dz,-1,1) < dz-1)
    caps = (.54*scene+.19*light+.16) + .09*edge - .055*(joints < .79)
    ledge = .5*(torch.roll(depth.float(),1,1)-torch.roll(depth.float(),-1,1))
    direct = .5+.44*ledge/(1+ledge.abs())
    row = dz/3.35/rise
    panes = (((u/4.5)%1) < .72) & ((row%1) > .30) & (dz > rise*.8)
    glazing = torch.tensor([.16,.25,.31], device=device)[:,None,None]
    plaster = scene*.29+.33
    face = torch.where(panes, glazing, plaster)
    face *= (.58+.36*direct)*(.71+.29*(dz/3).clamp(0,1))
    scene = torch.where(wall,face,torch.where(roof,caps,ground))
    haze = .065*(1-y[:h].float()/h).square()
    scene = scene*(1-haze)+haze*torch.tensor([.68,.79,.93],device=device)[:,None,None]
    scene = F.interpolate(scene[None],(720,1280),mode='bilinear',
                          align_corners=False,antialias=True)[0]
    return scene.clamp_(0,1), dict(eyeTiltDegrees=32, projectedWidthMetres=extent,
                                  centreXZ=[cx,cz], wallPixels=int(wall.sum().item()),
                                  roofPixels=int(roof.sum().item()),sampleWidth=w)


def encode(texture, quality):
    arr = texture.mul(255).round().byte().permute(1,2,0).contiguous().cpu().numpy()
    data = io.BytesIO()
    Image.fromarray(arr).save(data, 'WEBP', quality=quality, method=4)
    return data.getvalue()


@torch.inference_mode()
def render(stage, out, require_gpu=False, cpu=False):
    start = time.perf_counter()
    gpu = not cpu and torch.cuda.is_available()
    if require_gpu and not gpu:
        raise RuntimeError('CUDA required but unavailable. No output generated.')
    device = torch.device('cuda:0' if gpu else 'cpu')
    torch.set_num_threads(min(torch.get_num_threads(), 4))
    if gpu:
        # This is a fresh private process. Do not reset allocator counters
        # before the first CUDA allocation on a lazy-initializing Kaggle VM.
        torch.cuda.init()
        torch.cuda.set_device(0)
        gate=torch.ones(1,device=device)
        require(gate.is_cuda and gate.item()==1, 'CUDA allocation check failed')
    stage, out = Path(stage).resolve(), Path(out).resolve()
    require(stage != out, 'Use a separate output directory')
    record, digest, geo, rgb = read_stage(stage)
    before = time.perf_counter()
    photo, peak = albedo(rgb, geo, device)
    still, camera = preview(photo,geo)
    require(camera['wallPixels'] > 0 and camera['roofPixels'] > 0, 'Empty preview geometry')
    require(photo.device == still.device == device and torch.isfinite(photo).all().item()
            and torch.isfinite(still).all().item(), 'Invalid compute result')
    if gpu:
        torch.cuda.synchronize()
    seconds = time.perf_counter()-before
    assets = {'ground.webp':encode(photo,90), 'preview.webp':encode(still,91)}
    with Image.open(io.BytesIO(assets['ground.webp'])) as image:
        require(image.size == (N,N), 'Bad output dimensions')
        delta = np.asarray(image.convert('RGB'),dtype=np.float32)-rgb
    rows = geo['buildings']
    info = record['imagery']
    credits = [info['credit'], '© OpenStreetMap contributors', 'OurAirports']
    if any(row[5] for row in rows):
        credits.append('Microsoft Global ML Building Footprints (CDLA Permissive 2.0)')
    report = {
        'version':40,'airport':record['airport'],'date':record['date'],'draw':record['draw'],
        'runway':record['runway'],'stageSha256':digest,'sourceSha256':info['sha256'],
        'device':str(device), 'gpu':gpu,'deviceName':torch.cuda.get_device_name(0) if gpu else 'CPU',
        'torch':str(torch.__version__),'cuda':torch.version.cuda if gpu else None,
        'peakCudaBytes':torch.cuda.max_memory_allocated(0) if gpu else 0,
        'grid':{k:info[k] for k in ('lat','lon','ang','spanMetres','pixels')},
        'credits':credits,'sourceLegal':info['legal'],
        'metrics':{'buildings':len(rows),'heightTags':sum(row[3]==1 for row in rows),
          'levelEstimates':sum(row[3]==2 for row in rows),'sizeEstimates':sum(row[3]==0 for row in rows),
          'peakOcclusion':peak,'rgbMeanAbsoluteError':float(np.abs(delta).mean()),
          'rgbRmse':float(np.sqrt(np.mean(delta**2))),'computeSeconds':round(seconds,4),
          'elapsedSeconds':round(time.perf_counter()-start,4)},
        'preview':camera,'files':{name:sha(payload) for name,payload in assets.items()},
        'bytes':{name:len(payload) for name,payload in assets.items()}
    }
    out.mkdir(parents=True,exist_ok=True)
    assets['gpu40.json'] = json.dumps(report,indent=2,allow_nan=False,ensure_ascii=False).encode()
    for name, payload in assets.items():
        require(not (out/name).is_symlink(), 'Refusing linked destination')
        (out/name).write_bytes(payload)
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--stage', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--require-gpu', action='store_true')
    mode.add_argument('--cpu', action='store_true')
    args = parser.parse_args()
    print(json.dumps(render(args.stage,args.out,args.require_gpu,args.cpu),allow_nan=False))

