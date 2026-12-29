"""Match explicit building heights by footprint IoU, then sample the 2023
Open Buildings height model inside otherwise generic 5 m roof outlines.
Run after height46.mjs, height46.py, height46_nyc.py and height46_raster.py.
"""
import sys,re,json,math,warnings
import numpy as np
import shapely as sh
from height46 import CACHE,ROOT,sites

def metres(h):
    text=str(h).strip().lower()
    match=re.fullmatch(r"(\d+(?:\.\d+)?)\s*(m|meters?|metres?|feet|ft|'|′)?\s*(?:(\d+(?:\.\d+)?)\s*(?:\"|″))?",text)
    if not match:return 0
    n=float(match[1])
    if match[2] in ('feet','ft',"'",'′'):n=(n+float(match[3] or 0)/12)*.3048
    return n if 2.5<=n<=900 else 0

def source(code):
    lat,lon=sites[code]
    e=111319.4908*math.cos(math.radians(lat))
    def shape(path):
        if len(path)<4 or path[0]!=path[-1]:return None
        return sh.Polygon([((x-lon)*e,(y-lat)*111319.4908) for x,y in path])
    obj=CACHE/(code+'.json')
    records=[];meta={}
    if obj.exists():
        data=json.loads(obj.read_bytes())
        meta.update(osmDate=data['osm3s']['timestamp_osm_base'],osmRecords=len(data['elements']),
                    overpassQuery=obj.with_suffix('.query').read_text())
        for row in data['elements']:
            h=metres(row['tags'].get('height',''))
            if not h:continue
            for part in ([row] if row['type']=='way' else row.get('members',[])):
                if part.get('role')=='inner' or not part.get('geometry'):continue
                p=shape([(g['lon'],g['lat']) for g in part['geometry'] if g])
                if p is not None:records.append((p,h,1))
    if code=='JFK':
        count=0
        for file in sorted(CACHE.glob('nyc[0-9].json')):
            for row in json.loads(file.read_bytes()):
                h=metres(str(row['height_roof'])+' ft')
                if not h:continue
                geom=row['the_geom']
                for ring in (geom['coordinates'] if geom['type']=='MultiPolygon' else [geom['coordinates']]):
                    p=shape([a[:2] for a in ring[0]])
                    if p is not None:records.append((p,h,2));count+=1
        meta.update(nycPolygons=count)
    return records,meta

def vector_shapes(paths):
    lengths=np.array([len(p) for p in paths])
    coords=np.asarray([pair for path in paths for pair in path],dtype='float64')
    return sh.polygons(sh.linearrings(coords,indices=np.repeat(np.arange(len(paths)),lengths)))

def match(polys,records):
    output=np.zeros((len(polys),2),dtype='int32')
    if not records:return output
    geom=np.array([r[0] for r in records])
    source=np.array([r[2] for r in records])
    valid=sh.is_valid(geom)&(sh.area(geom)>11)
    ix=np.where(valid)[0]
    if not len(ix):return output
    a,b=sh.STRtree(geom[ix]).query(polys)
    b=ix[b]
    areas=sh.area(polys);surfaces=sh.area(geom)
    keep=(np.minimum(areas[a],surfaces[b])>.69*np.maximum(areas[a],surfaces[b]))&sh.is_valid(polys)[a]
    a=a[keep];b=b[keep]
    intersection=sh.area(sh.intersection(polys[a],geom[b]))
    iou=intersection/(areas[a]+surfaces[b]-intersection)
    # Where the municipal outline closely follows the map, prefer its roof
    # reading over a rounded tag. Avoid ambiguous multiparts and spires.
    rank=iou+.21*((source[b]==2)&(iou>=.80))
    # A close plan match is required. Discard conflicting similar candidates.
    best={}
    for k in np.argsort(-rank):
        i,j=a[k],b[k]
        if iou[k]<.73:continue
        h=records[j][1]
        if i in best:
            top,prev=best[i]
            if rank[k]>top-.03 and abs(h-prev)>max(5,.28*prev):output[i]=0
            elif output[i,1]==2 and source[j]==1 and iou[k]>.90 and h>1.24*prev:
                output[i]=round(h*10),1
            continue
        best[i]=(rank[k],h)
        output[i]=round(h*10),source[j]
    return output

def fill_model(polys,model,arr,base,heights):
    # Minimum 3 distinct, interior 4 m samples. Never use a neighbouring
    # centroid or stretch a low confidence raster estimate into a tall tower.
    ids=np.where((arr[:,1]==0)&(base==0)&((heights==5)|(heights==0))&
                 (sh.area(polys)>=55)&sh.is_valid(polys))[0]
    if not len(ids):return
    roof=model['height'];presence=model['presence']
    n=roof.shape[0]
    for batch in range(0,len(ids),5000):
        index=ids[batch:batch+5000]
        p=polys[index]
        centre=sh.point_on_surface(p)
        x=sh.get_x(centre);y=sh.get_y(centre)
        col=(np.floor(x/4).astype('int32')+n//2)[:,None]+np.tile(np.arange(-2,3),5)
        row=(np.floor(-y/4).astype('int32')+n//2)[:,None]+np.repeat(np.arange(-2,3),5)
        valid=(col>=0)&(row>=0)&(col<n)&(row<n)
        col=col.clip(0,n-1);row=row.clip(0,n-1)
        xx=(col+.5-n/2)*4;yy=(n/2-row-.5)*4
        h=roof[row,col]
        valid&=(h>=2.8)&(h<98)&(presence[row,col]>=.55)&sh.contains_xy(p[:,None],xx,yy)
        usable=valid.sum(axis=1)>=3
        ranges=np.where(valid,h,np.nan)
        with warnings.catch_warnings():
            warnings.simplefilter('ignore',RuntimeWarning)
            med=np.nanmedian(ranges,axis=1)
            mad=np.nanmedian(np.abs(ranges-med[:,None]),axis=1)
        usable&=(mad<.28*med)&(med>=2.8)&(med<95)
        target=index[usable]
        arr[target,0]=np.rint(med[usable]*10).astype('int32')
        arr[target,1]=3

def build(code):
    path=CACHE/(code+'.footprints')
    pack=json.loads(path.read_bytes())
    entries=[row for rows in pack['tiles'].values() for row in rows]
    if not entries:raise ValueError(code+' has no urban rings')
    shapes=vector_shapes([row[2] for row in entries])
    src,info=source(code)
    heights=np.array([r[0] for r in entries]);base=np.array([r[1] for r in entries])
    data=match(shapes,src)
    model=CACHE/(code+'.npz')
    if model.exists():
        with np.load(model) as raster:
            fill_model(shapes,raster,data,base,heights)
            info.update(obManifest=str(raster['manifest']),obTiles=raster['uris'].tolist())
    data[data[:,0]<=10*(base+1)]=0
    summary=dict(id=code,footprints=len(entries),
                 osmExplicit=int((data[:,1]==1).sum()),municipal=int((data[:,1]==2).sum()),
                 modeled=int((data[:,1]==3).sum()),tileOnly=int(((data[:,1]==0)&(heights!=5)&(heights>0)).sum()),
                 defaultOr5m=int(((data[:,1]==0)&((heights==5)|(heights==0))).sum()),
                 changed=int(((np.abs(data[:,0]/10-heights)>.049)&(data[:,1]!=0)).sum()),**info)
    result=dict(v=1,id=code,snapshot=pack['snapshot45'],tiles={})
    off=0
    for key,rows in pack['tiles'].items():
        table=[]
        for j,v in enumerate(data[off:off+len(rows)]):
            if v[1]:table.extend((j,int(v[0]),int(v[1])))
        if table:result['tiles'][key]=table
        off+=len(rows)
    def write(file,obj):
        text=json.dumps(obj,ensure_ascii=True,separators=(',',':'))+'\n'
        file.with_suffix('.partial').write_bytes(text.encode())
        file.with_suffix('.partial').replace(file)
    write(ROOT/f'public/height46-{code}.json',result)
    write(CACHE/(code+'.stats'),summary)
    print(code,*(summary[k] for k in ('footprints','osmExplicit','municipal','modeled','changed')),flush=True)

def manifest():
    rows=[json.loads((CACHE/(code+'.stats')).read_bytes()) for code in sites]
    if not all(r.get('osmDate') for r in rows):raise ValueError('Incomplete OSM city fetch')
    if not all(r['footprints']==sum(r[k] for k in ('osmExplicit','municipal','modeled','tileOnly','defaultOr5m')) for r in rows):raise ValueError('Invalid source totals')
    out={'license':'https://opendatacommons.org/licenses/odbl/1-0/',
         'sources':['© OpenStreetMap contributors, via OpenFreeMap and Overpass API. https://www.openstreetmap.org/copyright',
         'Google Research, Open Buildings 2.5D Temporal, 2023, modeled. https://sites.research.google/gr/open-buildings/temporal',
         'NYC Office of Technology and Innovation, BUILDING, roof height in feet converted to metres. https://data.cityofnewyork.us/d/5zhs-2jue'],
         'cities':rows}
    (ROOT/'public/height46.json').write_bytes((json.dumps(out,indent=2,ensure_ascii=False)+'\n').encode())
if __name__=='__main__':
    for code in (sites if sys.argv[2:]==['ALL'] else sys.argv[2:]):
        if code=='MANIFEST':manifest()
        elif code in sites:build(code)
        else:raise ValueError(code)
    if sys.argv[2:]==['ALL']:manifest()
