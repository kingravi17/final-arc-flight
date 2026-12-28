from pathlib import Path
import argparse,json,math,re,urllib.request,urllib.parse,urllib.error,time,csv,http.client
ROOT=Path(__file__).resolve().parent
SITES={'HYD':('VOHS','09R'),'SFO':('KSFO','28R'),'ZRH':('LSZH','16')}
HEADERS={'User-Agent':'FinalArcScenery/1.0 (+https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev)'}
HOST='https://overpass-api.de/api/interpreter'
# Private.coffee explicitly permits small automated projects. Keep the
# original snapshot endpoint above for provenance of the three base sites.
DAILY_HOST='https://overpass.private.coffee/api/interpreter'
def ref(code):
 s=json.loads((ROOT/'public'/('site-'+code+'.js')).read_text(encoding='utf-8-sig').removeprefix('export default ').strip().rstrip(';'))
 return s
def shape(s):
 # The simulation uses a local Mercator linearization with +z in the runway direction.
 a,b=math.cos(s['ang']),math.sin(s['ang'])
 scale=111319.4908
 east=scale*math.cos(math.radians(s['lat']))
 def forward(lat,lon):
  e=(lon-s['lon'])*east
  n=(lat-s['lat'])*scale
  return (int(round(e*a-n*b)),int(round(e*b+n*a)))
 def reverse(x,z):return (s['lat']+(-x*b+z*a)/scale,s['lon']+(x*a+z*b)/east)
 return forward,reverse

def get(url,attempts=3,limit=128*1024*1024):
 req=urllib.request.Request(url,headers=HEADERS)
 for index in range(attempts):
  try:
   with urllib.request.urlopen(req,timeout=110) as r:
    body=r.read(limit+1)
    if len(body)>limit:raise ValueError('Map extract too large')
    if not body or (r.headers.get('Content-Length') and len(body)!=int(r.headers['Content-Length'])):
     raise OSError('Incomplete source response')
    return body
  except (OSError,http.client.HTTPException) as exc:
   if isinstance(exc,urllib.error.HTTPError) and exc.code not in (408,429,500,502,503,504):raise
   if index+1==attempts:raise
   delay=3*2**index
   if isinstance(exc,urllib.error.HTTPError):
    wait=exc.headers.get('Retry-After','')
    if wait.isdigit():delay=max(delay,min(120,int(wait)))
   time.sleep(delay)

def fetch(code,cache,host=HOST):
 cache.mkdir(exist_ok=True,parents=True)
 path=cache/(code+'.json')
 if path.is_file():return
 _,ll=shape(ref(code))
 def extent(w):
  return ' '.join(f'{lat:.6f} {lon:.6f}' for lat,lon in [ll(x,z) for x,z in [(-w,-5000),(w,-5000),(w,5400),(-w,5400)]])
 # Shrink only the building query if an urban extract times out or is huge.
 # Keep the full runway, apron and taxiway window for alignment and safety.
 for width in (3300,2000,1000):
  q='[out:json][timeout:90];(way["building"](poly:"'+extent(width)+'");way["aeroway"~"^(taxiway|terminal|apron|hangar|runway|control_tower)$"](poly:"'+extent(3300)+'"););out geom;'
  try:
   r=json.loads(get(host+'?'+urllib.parse.urlencode({'data':q}),attempts=2,limit=64*1024*1024))
   if 'remark' in r or not r.get('elements'):raise ValueError(r.get('remark','No data'))
   break
  except (ValueError,OSError,http.client.HTTPException):
   if width==1000:raise
   time.sleep(5)
 def keep(w):
  tags={k:v for k,v in w.get('tags',{}).items() if k in ['height','building:height','building:levels','aeroway','width','ref','building','layer','source:height']}
  return {'tags':tags,'xy':[[n['lat'],n['lon']] for n in w['geometry']]}
 data={'date':r['osm3s']['timestamp_osm_base'],'via':host,
       'rows':[keep(w) for w in r['elements'] if w.get('geometry')],'extent':min(3250,width)}
 path.with_suffix('.part').write_text(json.dumps(data,separators=(',',':')),encoding='utf8')
 path.with_suffix('.part').replace(path)
 print(code,len(data['rows']),path.stat().st_size,flush=True)
 time.sleep(3)
import gzip,hashlib
from collections import defaultdict,Counter
BOUNDS=(-3250,-5000,3250,5250)
CELL=250
LIMIT=4000
MS='https://minedbuildings.z5.web.core.windows.net/global-buildings/2026-02-03/global-buildings.geojsonl/RegionName=India/quadkey=123301333/part-00198-4feead82-d499-422b-94cb-c036c212127a.c000.csv.gz'
RW='https://ourairports.com/data/runways.csv'
def area(p):
 return round(abs(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(p,p[1:]+p[:1]))*.5))
def bounds(p):
 x,z=zip(*p)
 return (min(x),min(z),max(x),max(z))
def centroid(p):
 n=len(p)
 return (sum(r[0] for r in p)/n,sum(r[1] for r in p)/n)
def covered(a,b,ratio):
 x=max(0,min(a[2],b[2])-max(a[0],b[0]))
 z=max(0,min(a[3],b[3])-max(a[1],b[1]))
 return x*z>=ratio*min((a[2]-a[0])*(a[3]-a[1]),(b[2]-b[0])*(b[3]-b[1]))
def side(a,b,c):return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
def outline(pts):
 # One metre quantization can introduce tiny spikes and bow ties.
 p=[]
 for a in pts:
  if not p or p[-1]!=a:p.append(a)
 if len(p)<3 or p[0]!=p[-1]:return []
 p.pop()
 if len(p)>350:return []
 again=True
 while again and len(p)>=3:
  again=False
  for i in range(len(p)-1,-1,-1):
   if len(p)<3:break
   a,b,c=p[i-2],p[i-1],p[i]
   if a==c or abs(side(a,b,c))<=0.85*math.dist(a,c):
    del p[i-1]
    again=True
 if len(p)<3 or len(set(p))!=len(p) or area(p)<20:return []
 for i,b in enumerate(p):
  a=p[i-1]
  for j in range(i+2,len(p)-(i==0)):
   c,d=p[j-1],p[j]
   if side(a,b,c)*side(a,b,d)<=0 and side(c,d,a)*side(c,d,b)<=0 and max(min(a[0],b[0]),min(c[0],d[0]))<=min(max(a[0],b[0]),max(c[0],d[0])) and max(min(a[1],b[1]),min(c[1],d[1]))<=min(max(a[1],b[1]),max(c[1],d[1])):return []
 return p
def check_height(tags):
 for key in ['height','building:height','building:levels']:
  raw=str(tags.get(key,'')).strip().lower()
  m=re.fullmatch(r"(\d+(?:\.\d+)?)\s*(m|'|ft)?",raw)
  if m:
   val=float(m[1])*(.3048 if m[2] in ("'",'ft') else 1)
   if key=='building:levels':
    if 0<val<=60:return round(val*3.1,1),2
   elif 1<=val<=190:return round(val,1),1
 return 0,0
def padded(p):return list(sum(p,()))
def compare_osm(paths,length,width,disp,runway=None):
 # OSM ways may be split at displaced thresholds. Ignore crossing strips,
 # parallel runways and short turn bays. A threshold can be well inside
 # the actual pavement, especially where the original table gives LDA.
 candidates=[]
 for item in paths:
  label,path=item if runway else ('',item)
  names={value.zfill(2+(value[-1].isalpha())) for value in re.findall(r'(?<!\d)\d{1,2}[LRC]?(?!\d)',label.upper())}
  # Never silently match the adjacent parallel strip. At sites where the
  # table and OSM disagree, require an explicit matching runway label.
  named=runway in names
  if runway and names and not named:continue
  limit=max(80,width*1.5) if not named else min(210,length*.08)
  for a,b in zip(path,path[1:]):
   (x,z),(u,v)=sorted((a,b),key=lambda p:p[1])
   if v-z<2 or abs(x-u)>.06*(v-z)+1 or max(abs(x),abs(u))>limit:continue
   if z<length and v>0:candidates.append((z,v,x,u))
 segments=sorted(candidates)
 total=0;last=0
 for z,v,x,u in segments:
  total+=max(0,min(length,v)-max(last,z))
  last=max(last,v)
 if total<length*.48:raise ValueError('No independent OSM runway axis near this site')
 nearest=(segments[0][2],segments[0][0])
 if abs(nearest[1])>max(900,disp+150,length*.3):raise ValueError('OSM threshold too far from the runway origin')
 return nearest,round(total/length,3)

def runway_data(code,cache,site,paths,station=None):
 icao,runway=station or SITES[code]
 xy,ll=shape(site)
 with (cache/'runways.csv').open(encoding='utf-8-sig',newline='') as f:
  rows=[r for r in csv.DictReader(f) if r['airport_ident']==icao and r['closed']=='0' and float(r['length_ft'] or 0)>3000]
 out=[]
 match=None
 for r in rows:
  a,b=('he_','le_')if r['he_ident']==runway else ('le_','he_')
  if r[a+'ident']!=runway and any(not r[k] for k in ('width_ft','le_latitude_deg','le_longitude_deg','he_latitude_deg','he_longitude_deg')):continue
  start,end=[(float(r[k+'latitude_deg']),float(r[k+'longitude_deg'])) for k in [a,b]]
  x,z=xy(*start);u,v=xy(*end)
  width=round(float(r['width_ft'])*.3048)
  length=round(float(r['length_ft'])*.3048,1)
  disp=round(float(r[a+'displaced_threshold_ft'] or 0)*.3048,2)
  code1=r[a+'ident']
  if code1==runway:
   if match or math.hypot(x,z)>12 or abs(u)>30 or not .72*length<=v<=1.08*length or not 18<=width<=100:
    raise ValueError('Check runway identity, extent or axis before release')
   warnings=[]
   if icao=='VIJP' and runway=='08':
    # AAI AIRAC AIP Supplement 18/2024 renumbered Jaipur's sole 09/27
    # strip to 08/26. Accept its old OSM label only on the same centreline.
    adjusted=[]
    for label,path in paths:
     if label=='09/27' and path and max(abs(x) for x,_ in path)<=25:
      warnings.append('Jaipur OSM uses former 09/27 label. AAI AIP Supplement 18/2024 changed it to 08/26.')
      label='08/26'
     adjusted.append((label,path))
    paths=adjusted
   nearest,overlap=compare_osm(paths,length,width,disp,runway)
   axis=round(math.degrees(site['ang'])%360,4)
   heading=float(r[a+'heading_degT']) if r[a+'heading_degT'] else None
   if heading is None or abs((heading-axis+180)%360-180)>2:warnings.append('Missing or discrepant heading tag. Axis follows the two table endpoints.')
   if abs(v-length)>35:warnings.append('Endpoint separation differs from listed pavement length. The game keeps its original length.')
   if math.hypot(*nearest)>35:warnings.append('OSM and table runway origins differ. The model uses the table coordinates.')
   lat,lon=ll(0,disp)
   match={'runway':code1,'lengthM':length,'widthM':width,'pavedEnd':start,
    'axisTrueDeg':axis,'referenceHeadingTrueDeg':heading,'osmOverlap':overlap,
    'endpointSpanM':v,'warnings':warnings,
    'displacedM':disp,'thresholdApprox':[round(lat,7),round(lon,7)],
    'runwayEndElevationFt':float(r[a+'elevation_ft']) if r[a+'elevation_ft'] else None,
    'osmStartXZ':nearest,'startDifferenceM':round(math.hypot(*nearest),1)}
   out.insert(0,[code1,x,z,u,v,width])
  elif code1 and width>0 and (x,z)!=(u,v):out.append([code1,x,z,u,v,width])
 if not match:raise ValueError('Primary runway missing from reference dataset')
 return out,match
def blocked(x,z,runs,pad):
 for _,p,q,u,v,width in runs:
  dx,dz=u-p,v-q
  t=((x-p)*dx+(z-q)*dz)/(dx*dx+dz*dz)
  t=min(1,max(0,t))
  if math.hypot(x-p-t*dx,z-q-t*dz)<width/2+pad:return True
 return False
def build(code,cache,station=None):
 site=ref(code)
 proj,_=shape(site)
 raw=json.loads((cache/(code+'.json')).read_text(encoding='utf8'))
 extent=raw.get('extent',3250)
 limits=(-extent,BOUNDS[1],extent,BOUNDS[3])
 taxi=[];apron=[];ends=[];ways=[];stamps=[]
 for row in raw['rows']:
  tags=row['tags'];kind=tags.get('aeroway')
  p=[proj(*coord) for coord in row['xy']]
  if kind=='runway':ends.append((tags.get('ref',''),p))
  elif kind=='taxiway' and len(set(p))>=2:taxi.append(padded(p))
  elif kind=='apron' and p[0]==p[-1] and len(set(p))>=3:apron.append(padded(p))
  if tags.get('building','no') not in ('no','construction','demolished','ruins') or kind in ('terminal','hangar','control_tower'):ways.append((tags,p))
 runs,align=runway_data(code,cache,site,ends,station)
 legacy=[bounds(list(zip(pts[::2],pts[1::2]))) for _,_,pts in site['osm']['buildings']]
 groups=defaultdict(list)
 def include(tags,t,ml):
  p=outline(t)
  if not p:return
  x,z=centroid(p)
  if not (limits[0]<=x<limits[2] and limits[1]<=z<limits[3]):return
  rect=bounds(p)
  if min(rect[2]-rect[0],rect[3]-rect[1])<3:return
  if blocked(x,z,runs,28) or any(blocked(*pt,runs,8) for pt in p):return
  if ml and any(covered(rect,b,.25) for b in stamps):return
  # Keep overlaps marked for the game, so the existing terminal renderer wins.
  duplicate=int(any(covered(rect,b,.44)for b in legacy))
  if not ml:stamps.append(rect)
  h,source=check_height(tags)
  groups[(math.floor(x/CELL),math.floor(z/CELL))].append([area(p),h,padded(p),source,duplicate,ml])
 for tags,p in ways:include(tags,p,0)
 if code=='HYD':
  with gzip.open(cache/'HYD.geojsonl.gz','rt') as f:
   for row in f:
    obj=json.loads(row)
    if obj['geometry']['type']!='Polygon':continue
    pts=obj['geometry']['coordinates'][0]
    if not pts:continue
    x,z=proj(pts[0][1],pts[0][0])
    if abs(x)>3500 or abs(z)>5600:continue
    include({},[proj(lat,lon) for lon,lat in pts],1)
 # Preserve whole cells so mapped and generated scenery can be separated.
 def weight(cell):
  i,j=cell
  x,z=abs(i+.5),j+.5
  rows=groups[cell]
  return (math.hypot(x,max(0,-z-18,z-16)*1.7)-min(5,max((r[1] for r in rows),default=0)/12)-min(3,max((r[0] for r in rows),default=0)**.5/90),i,j)
 cells=[(i,j)for i in range(limits[0]//CELL,limits[2]//CELL) for j in range(limits[1]//CELL,limits[3]//CELL)]
 selected=set();buildings=[]
 for cell in sorted(cells,key=weight):
  if len(buildings)+len(groups[cell])>LIMIT:continue
  selected.add(cell);buildings.extend(groups[cell])
 runs_complete=[]
 for j in range(BOUNDS[1]//CELL,BOUNDS[3]//CELL):
  lo=None
  for i in range(BOUNDS[0]//CELL,BOUNDS[2]//CELL+1):
   if (i,j) in selected:
    if lo is None:lo=i
   elif lo is not None:
    runs_complete.append([lo*CELL,j*CELL,i*CELL,(j+1)*CELL]);lo=None
 buildings.sort(key=lambda r:(-r[0],r[2][0],r[2][1]))
 h=Counter(b[3]for b in buildings)
 source={'date':raw['date'],'via':raw.get('via',HOST),'bounds':limits,'cell':CELL,'complete':runs_complete,
   'alignment':align,'heightTags':h[1],'levelEstimates':h[2],'unknownHeights':h[0],
   'microsoft':sum(b[5]for b in buildings),'baseOverlap':sum(b[4]for b in buildings),
   'licence':'detail38.json'}
 if not taxi or not apron or not buildings:raise ValueError('Incomplete airport extract')
 return {'id':code,'buildings':buildings,'runways':runs,'taxi':taxi,'apron':apron,'source':source}
def main():
 args=argparse.ArgumentParser()
 args.add_argument('cache',type=Path)
 args.add_argument('--fetch',action='store_true')
 opts=args.parse_args()
 cache=opts.cache
 if opts.fetch:
  for code in SITES:fetch(code,cache)
  for fname,url in [('runways.csv',RW),('HYD.geojsonl.gz',MS)]:
   path=cache/fname
   if not path.exists():path.write_bytes(get(url))
 index={
  'summary':'Airport geometry for Final Arc. Local metres right and forward from the model runway origin. For visual simulation only, not suitable for navigation.',
  'sources':[
   {'author':'© OpenStreetMap contributors','data':'Building footprints, tagged heights, taxiways, aprons and reference alignment checks','url':'https://www.openstreetmap.org/copyright','via':HOST,'license':'https://opendatacommons.org/licenses/odbl/1-0/'},
   {'author':'OurAirports','data':'Runway endpoints, width, length, elevation and displaced threshold reference','url':RW,'license':'Public domain','sha256':hashlib.sha256((cache/'runways.csv').read_bytes()).hexdigest()},
   {'author':'Microsoft','data':'Global ML Building Footprints. Hyderabad only. Image-derived outlines with unknown heights. Quadkey 123301333, source batch 2026-02-03.','url':MS,'license':'CDLA Permissive 2.0','terms':'CDLA-Permissive-2.0.txt','sha256':hashlib.sha256((cache/'HYD.geojsonl.gz').read_bytes()).hexdigest()}],
  'license':'The adapted OSM database is made available under ODbL 1.0. Separately identifiable Microsoft rows retain CDLA Permissive 2.0.',
  'buildings':'[area m², height metres or 0, flat XZ outer ring, source of height (0 unknown, 1 OSM height tag, 2 estimated 3.1 m per level), overlaps a base footprint (0/1), Microsoft (1) or OSM (0)]',
  'runways':'[designator, start X, start Z, end X, end Z, width metres]. Physical ends, not allowed landing intervals.',
  'taxi':'Flat XZ polylines from taxiway tags. The apron layer contains closed XZ boundaries.',
  'precision':'One metre rounded source geometry. Repeated vertices, very small footprints and unsafe runway overlaps are culled. Source.complete lists retained cell bands [x0,z0,x1,z1], exclusive upper bounds. Not a guarantee all real buildings have been surveyed. Paved-end alignment is compared to the nearest end of a mapped OSM runway segment, not a survey. Aircraft scoring stays on the game runway.',
  'sites':{}}
 for code in SITES:
  d=build(code,cache)
  name='detail38-'+code+'.js'
  body=('export default '+json.dumps(d,separators=(',',':'))+'\n').encode()
  index['sites'][code]={'file':name,'count':len(d['buildings']),'taxiways':len(d['taxi']),'aprons':len(d['apron']),**{k:v for k,v in d['source'].items() if k not in ('complete','cell','licence')}}
  (ROOT/'public'/name).write_bytes(body)
  print(code,len(body),'gzip',len(gzip.compress(body)),index['sites'][code],flush=True)
 (ROOT/'public'/'detail38.json').write_text(json.dumps(index,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
if __name__=='__main__':main()
