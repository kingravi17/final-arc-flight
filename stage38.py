"""Local-only candidate builder. Never writes the deployed game or releases a pack."""
import argparse
import csv
import hashlib
import json
import math
import os
import re
import shutil
import sys
import tempfile
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlencode

sys.dont_write_bytecode = True
import detail38 as detail

PUBLIC = detail.ROOT / 'public'
DAILY = Path('C:/ArcLive/daily')


def scratch_base(path):
    """Keep Actions output in a private subdirectory of its scratch disk."""
    raw=Path(path)
    scratch=Path(os.environ.get('RUNNER_TEMP') or tempfile.gettempdir())
    require(scratch.is_absolute() and scratch.is_dir() and scratch.parent!=scratch,
            'Expected an existing scratch directory')
    require(raw.is_absolute() and '..' not in raw.parts and scratch in raw.parents,
            '--base-dir must be an absolute subdirectory of RUNNER_TEMP or system temp')
    root=scratch.resolve(strict=True)
    base=raw.resolve()
    require(base==root/raw.relative_to(scratch) and root in base.parents
            and base!=detail.ROOT and detail.ROOT not in base.parents,
            'Linked directories and project output paths are prohibited')
    return base


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def require(valid, why):
    if not valid:
        raise ValueError(why)


def flight_for(report, day):
    require(report['action'] == 'prepare' and report['status'] == 'ready for UTC rotation',
            'A successful prepare report is required')
    first = date.fromisoformat(report['utc'])
    rows = report['flights']
    require([r['date'] for r in rows] == [(first + timedelta(days=i)).isoformat() for i in (1,2,3)],
            'Expected the next three UTC dates')
    selected = {r['date']: r for r in rows}.get(day)
    require(selected is not None, 'Date outside this three-flight report')
    f = {k:selected[k] for k in ('date','airport','runway','draw')}
    require(re.fullmatch('[A-Z]{3}',f['airport']) and re.fullmatch(r'[0-3][0-9][LCR]?',f['runway'])
            and type(f['draw']) is int and 1<=f['draw']<=2147483647, 'Invalid draw or flight identifier')
    return f


def closest(cache, site, runway):
    path = runway_table(cache)
    xy, _ = detail.shape(site)
    choices = []
    with path.open(encoding='utf-8-sig',newline='') as src:
        for row in csv.DictReader(src):
            if row['closed'] != '0':
                continue
            for end in ('le_', 'he_'):
                if row[end+'ident'] != runway:
                    continue
                try:
                    origin = xy(float(row[end+'latitude_deg']),float(row[end+'longitude_deg']))
                except (ValueError, TypeError):
                    continue
                if math.hypot(*origin) <= 12:
                    choices.append((math.hypot(*origin), row['airport_ident']))
    require(len(choices)==1 and re.fullmatch('[A-Z]{4}',min(choices)[1]),
            'Missing, ambiguous or offset runway endpoint in OurAirports')
    return min(choices)[1]



def download(path, loader, acceptable, ttl, attachments=()):
    """Only promote complete acquisitions. Preserve the prior validated source on outages."""
    import time
    previous = None
    signature = path.with_suffix(path.suffix+'.sha256')
    for file in (path,signature,*(path.parent/name for name in attachments)):
        require(file.resolve()==file.absolute() and not file.is_symlink(), 'Unexpected linked cache entry')
    if path.is_file() and signature.is_file() and signature.read_bytes()==sha(path).encode():
        try:
            if acceptable(path):
                previous = max(0,time.time()-path.stat().st_mtime)/86400
                if previous < ttl:
                    return
        except (KeyError,TypeError,ValueError,OSError,IndexError):
            pass
    try:
        with tempfile.TemporaryDirectory(dir=path.parent) as work:
            temp = Path(work)/path.name
            loader(temp)
            require(acceptable(temp), 'Invalid source '+path.name)
            checksum = temp.with_suffix(temp.suffix+'.sha256')
            checksum.write_text(sha(temp))
            for name in attachments:
                (temp.parent/name).replace(path.parent/name)
            temp.replace(path)
            checksum.replace(signature)
    except (OSError,ValueError,RuntimeError) as exc:
        if previous is None or previous>365:
            raise
        print('Source refresh failed. Retaining verified copy of',path.name,round(previous),'days old.',exc,file=sys.stderr)


def runway_table(cache):
    path = cache/'runways.csv'
    def valid(p):
        with p.open('r',encoding='utf-8-sig') as src:
            return 'airport_ident' in src.readline() and sum(1 for _ in src)>10000
    download(path,lambda p:p.write_bytes(detail.get(detail.RW)),valid,14)
    return path


def scene_options(index, site):
    # Use different granules first when the registered square crosses a tile edge.
    _,reverse=detail.shape(site)
    points=[reverse(x,z) for x in (-7680,0,7680) for z in (-7680,0,7680)]
    grouped={}
    for row in index['features']:
        scene=row['id']
        if not re.fullmatch(r'S2[A-Z]_[0-9]{2}[A-Z]{3}_[0-9]{8}_[0-9]+_L2A',scene):
            continue
        clouds=row['properties'].get('eo:cloud_cover')
        if not isinstance(clouds,(float,int)) or not 0<=clouds<=45:
            continue
        left,bottom,right,top=row['bbox']
        covered=sum(left<=lon<=right and bottom<=lat<=top for lat,lon in points)
        if covered:
            grouped.setdefault(scene.split('_')[1],[]).append((-covered,clouds,-int(scene.split('_')[2]),scene))
    ordered=sorted((i,*arc) for group in grouped.values() for i,arc in enumerate(sorted(group)))
    return [(clouds,scene) for _,_,clouds,_,scene in ordered]


def sentinel(code, site, out, cache):
    point={k:site[k] for k in ('lat','lon','ang')}
    asset=f'aerial38-{code}.webp'
    photo=cache/(code+'-photo.json')
    def valid(path):
        meta=read(path)
        image=path.parent/asset
        return (all(meta[k]==v for k,v in point.items()) and meta['asset']==asset
                and image.is_file() and meta['sha256']==sha(image) and meta.get('coverage',0)>=.9998
                and meta.get('clearFraction',0)>=.995 and meta.get('approachClearFraction',0)>=.999)
    def make(temp):
        try:
            import aerial38 as image
        except ImportError as exc:
            raise RuntimeError('Install the aerial38.py dependencies in this Python environment') from exc
        _,reverse=detail.shape(site)
        corners=[reverse(x,z) for x in (-7680,7680) for z in (-7680,7680)]
        lat,lon=zip(*corners)
        bbox=','.join(f'{v:.6f}' for v in (min(lon),min(lat),max(lon),max(lat)))
        # A hundred recent granules can still fall entirely within monsoon
        # season. Ask for the provider's clearest archive tiles on a miss.
        tried=set()
        for threshold in (45,8):
            query=urlencode({'collections':'sentinel-2-l2a','limit':100,'bbox':bbox,
                'query':json.dumps({'eo:cloud_cover':{'lt':threshold}})})
            index=cache/(code+('-scenes.json' if threshold==45 else '-archive.json'))
            search='https://earth-search.aws.element84.com/v1/search?'+query
            try:
                download(index,lambda p:p.write_bytes(detail.get(search)),lambda p:bool(scene_options(read(p),site)),7)
                options=[r for r in scene_options(read(index),site) if r[1] not in tried][:16]
                require(options,'No additional clear archive candidates')
                tried.update(scene for _,scene in options)
                meta=image.project_registered(code,point,temp.parent,options)
                break
            except ValueError:
                if threshold==8:
                    raise
        temp.write_text(json.dumps(meta,allow_nan=False))
    download(photo,make,valid,120,(asset,))
    shutil.copyfile(cache/asset,out/asset)
    return read(photo)


def align(data, site, runway):
    a=data['source']['alignment']
    x,z=detail.shape(site)[0](*a['pavedEnd'])
    primary=data['runways'][0]
    require(data['id']==site['id'] and a['runway']==runway==primary[0] and math.hypot(x,z)<=12
            and math.hypot(*primary[1:3])<=12 and abs(primary[3])<=30
            and .72*a['lengthM']<=primary[4]<=1.08*a['lengthM']
            and abs((math.degrees(site['ang'])-a['axisTrueDeg']+180)%360-180)<.01
            and (a['startDifferenceM']<=35 or a.get('osmOverlap',0)>=.48),
            'Runway identity, heading or OSM alignment mismatch')
    return a


def validate(folder, flight):
    folder=Path(folder)
    require((folder/'stage38.json').resolve()==folder.resolve()/'stage38.json','Linked manifest')
    record=read(folder/'stage38.json')
    require(record['ready'] is True and all(record[k]==flight[k] for k in ('date','airport','runway','draw')),
            'Candidate conflict or invalid report date')
    code=record['airport']
    require(re.fullmatch('[A-Z]{3}',code),'Bad airport code')
    vectors=f'detail38-{code}.js'
    raster=f'aerial38-{code}.webp'
    files=record['files']
    required={vectors,raster,'detail38.json'}
    require(required<=set(files)<=required|{'CDLA-Permissive-2.0.txt',f'detail38-{code}.webp'},'Missing or unexpected file')
    for name,hash_value in files.items():
        path=folder/name
        require(path.resolve()==folder.resolve()/name and path.is_file() and sha(path)==hash_value,'Bad checksum '+name)
    raw=(folder/vectors).read_text(encoding='utf-8')
    require(raw.startswith('export default '),'Unexpected geometry format')
    data=json.loads(raw.removeprefix('export default '))
    site=detail.ref(code)
    alignment=align(data,site,record['runway'])
    require(record['alignment']==alignment,'Mismatched runway references')
    licence=read(folder/'detail38.json')
    summary=licence['sites'][code]
    count=len(data['buildings'])
    require(0<count<=detail.LIMIT and count==summary['count'] and data['taxi'] and data['apron']
            and summary['alignment']==alignment and summary['file']==vectors,'Incomplete map')
    require(any(src['author']=='© OpenStreetMap contributors' and 'odbl/1-0' in src['license'] for src in licence['sources'])
            and any(src['author']=='OurAirports' and src['license']=='Public domain' for src in licence['sources']),
            'Missing base map attribution')
    if data['source']['microsoft']:
        terms='CDLA-Permissive-2.0.txt'
        require(files.get(terms)==sha(PUBLIC/terms) and any(src['author']=='Microsoft' and src['terms']==terms
                for src in licence['sources']),'Missing Microsoft terms')
    for area,height,points,kind,duplicate,ms in data['buildings']:
        require(area>=20 and 0<=height<=190 and kind in (0,1,2) and ms in (0,1) and duplicate in (0,1)
                and 6<=len(points)<=700 and not len(points)%2 and all(type(v) is int and abs(v)<20000 for v in points),
                'Invalid footprint')
    image=record['imagery']
    require(image['asset']==raster and files[raster]==image['sha256'] and all(image[k]==site[k] for k in ('lat','lon','ang'))
            and record['year']==date.fromisoformat(image['acquired']).year and image['legal'] and image['credit']
            and image['pixels']==1536 and image['spanMetres']==15360,'Invalid image metadata')
    raw=(folder/raster).read_bytes()
    require(raw[:4]==b'RIFF' and raw[8:16]==b'WEBPVP8 ' and len(raw)==int.from_bytes(raw[4:8],'little')+8
            and all((int.from_bytes(raw[k:k+2],'little')&16383)==1536 for k in (26,28)),
            'Invalid WebP dimensions or size')
    if 'contributors' in image:
        parts=image['contributors']
        years=', '.join(sorted({part['acquired'][:4] for part in parts}))
        require(image['credit']=='Contains modified Copernicus Sentinel data '+years and
                .9998<=image['coverage']<=1 and .995<=image['clearFraction']<=1 and
                .999<=image['approachClearFraction']<=1 and
                sum(p['pixelsUsed'] for p in parts)==round(1536**2*image['coverage']),
                'Incomplete coverage or imagery attribution')
    if 'inset' in record:
        inset=record['inset']
        require(inset['asset']==f'detail38-{code}.webp' and files[inset['asset']]==inset['sha256'] and inset['legal'],
                'Invalid inset')
    return record


def assemble(f, out, cache):
    code, runway = f['airport'], f['runway']
    site = detail.ref(code)
    require(site['id']==code, 'Site mismatch')
    vectors = out/f'detail38-{code}.js'
    raster = out/f'aerial38-{code}.webp'
    manifest = read(PUBLIC/'detail38.json')
    images = read(PUBLIC/'aerial38.json')
    sources = manifest['sources']
    local = code in manifest['sites'] or code in images['sites']
    inset=None
    if local:
        imagery = dict(images['sites'][code],legal=images['legal'],spanMetres=images['spanMetres'])
        require(imagery['asset']==raster.name and manifest['sites'][code]['file']==vectors.name,
                'Published filenames disagree')
        for asset in (vectors,raster):
            shutil.copyfile(PUBLIC/asset.name,asset)
        data = json.loads(vectors.read_text(encoding='utf-8').removeprefix('export default '))
        if code in images.get('details',{}):
            inset=images['details'][code]
            require(inset['asset']==f'detail38-{code}.webp','Incorrect inset name')
            shutil.copyfile(PUBLIC/inset['asset'],out/inset['asset'])
        icao = detail.SITES.get(code,(None,))[0]
    else:
        icao = closest(cache,site,runway)
        def usable_extract(path):
            raw=read(path)
            kinds={row['tags'].get('aeroway') for row in raw['rows']}
            return (raw.get('via',detail.HOST) in (detail.HOST,detail.DAILY_HOST)
                    and {'runway','taxiway','apron'}<=kinds and bool(raw.get('date')))
        download(cache/(code+'.json'),lambda p:detail.fetch(code,p.parent,detail.DAILY_HOST),usable_extract,45)
        data = detail.build(code,cache,(icao,runway))
        require(data['buildings'], 'No mapped buildings')
        sources[0]['via']=data['source']['via']
        sources[1]['sha256']=sha(cache/'runways.csv')
        vectors.write_text('export default '+json.dumps(data,separators=(',',':'))+'\n',encoding='utf-8',newline='\n')
    s = data['source']
    a = align(data,site,runway)
    if not local:
        imagery = sentinel(code,site,out,cache)
    require(all(imagery[k]==site[k] for k in ('lat','lon','ang')) and sha(raster)==imagery['sha256'],
            'Imagery grid or checksum mismatch')
    if s['microsoft']:
        shutil.copyfile(PUBLIC/'CDLA-Permissive-2.0.txt',out/'CDLA-Permissive-2.0.txt')
    else:
        sources = [r for r in sources if r['author']!='Microsoft']
    # Preserve the module's relative licence reference without exporting unrelated sites.
    summary = {k:v for k,v in s.items() if k not in ('complete','cell','licence')}
    if not local:
        manifest['license']='Adapted OpenStreetMap data are available under ODbL 1.0. OurAirports data are public domain.'
        manifest['precision']=('Rounded metre grid. Runway orientation follows the endpoint coordinates. '
                               'OSM comparisons use longitudinal overlap and mapped starting positions. '
                               'The model preserves its original runway origin. Check alignment.warnings for source differences. '
                               'Retained cells are not a guarantee that every structure was mapped.')
    manifest.update(sources=sources,sites={code:dict(summary,file=vectors.name,count=len(data['buildings']),
                    taxiways=len(data['taxi']),aprons=len(data['apron']))})
    (out/'detail38.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False),encoding='utf-8',newline='\n')
    # A second runner must reproduce the submitted manifest byte for byte.
    # Filesystem enumeration order varies even between identically configured
    # Linux runners. Keep related geometry and its optional inset together.
    order = [vectors.name, f'detail38-{code}.webp', raster.name, 'detail38.json', 'CDLA-Permissive-2.0.txt']
    entries = sorted(out.iterdir(), key=lambda p: order.index(p.name))
    return {**f,'ready':True,'year':int(imagery['acquired'][:4]),'status':'candidate only','icao':icao,'copiedPublished':local,
            **({'inset':inset} if inset else {}),'imagery':imagery,'alignment':a,'files':{p.name:sha(p) for p in entries}}


def stage(f, base=DAILY, verify_only=False):
    root=Path(base)
    require(root.is_absolute() and root.resolve()==root and detail.ROOT not in root.parents and root!=detail.ROOT,
            'Select a private absolute staging folder outside the project')
    directory=root/'stage'
    target=directory/f['date']
    cache=root/'cache'
    require(directory.resolve()==directory and cache.resolve()==cache and target.resolve()==target
            and target.parent==directory and re.fullmatch(r'20\d\d-\d\d-\d\d',f['date'])
            and re.fullmatch('[A-Z]{3}',f['airport']), 'Unsafe local stage path')
    if target.exists() or verify_only:
        result=validate(target,f)
        print('Checksums verified',target)
        return result
    root.mkdir(mode=0o700,exist_ok=True,parents=True)
    directory.mkdir(mode=0o700,exist_ok=True)
    cache.mkdir(mode=0o700,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=directory) as work:
        out=Path(work)/'pack'
        out.mkdir()
        result=assemble(f,out,cache)
        (out/'stage38.json').write_text(json.dumps(result,indent=2,ensure_ascii=False,allow_nan=False),encoding='utf-8',newline='\n')
        validate(out,f)
        out.rename(target)
    print('Staged for local review',target)
    return result


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('date')
    parser.add_argument('--report',type=Path,help='Defaults to next-three.json beneath the selected base directory')
    location=parser.add_mutually_exclusive_group()
    location.add_argument('--base-dir',type=Path,help='Absolute subdirectory of RUNNER_TEMP or system temp')
    location.add_argument('--test-root',type=Path,help='Isolated output under the project work directory')
    parser.add_argument('--verify-only',action='store_true')
    args=parser.parse_args()
    base=DAILY
    if args.base_dir:
        base=scratch_base(args.base_dir)
    elif args.test_root:
        base=args.test_root.resolve()
        require((detail.ROOT.parent.parent/'work').resolve() in base.parents,'Expected a private test folder under work')
    elif os.environ.get('RUNNER_TEMP') or os.name!='nt':
        parser.error('Supply --base-dir beneath RUNNER_TEMP for hosted staging')
    f=flight_for(read(args.report or base/'next-three.json'),args.date)
    stage(f,base,args.verify_only)


if __name__=='__main__':
    try:
        main()
    except Exception as exc:
        sys.exit(f'Staging failed. {type(exc).__name__} {exc}. No candidate published.')
