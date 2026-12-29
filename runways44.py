"""Build local runway reference from an offline public-domain OurAirports runways.csv."""
import csv, hashlib, json, math, pathlib, re, subprocess, sys

def ref(s):
    return s.upper().lstrip('0')

def projection(m,lat,lon):
    a=math.radians(m['lat'])
    e=(lon-m['lon'])*111319.49*math.cos(a)/math.sqrt(1-.00669438*math.sin(a)**2)
    n=(lat-m['lat'])*(111132.92-559.82*math.cos(2*a)+1.175*math.cos(4*a))
    return (round(e*math.cos(m['ang'])-n*math.sin(m['ang']),1),round(n*math.cos(m['ang'])+e*math.sin(m['ang']),1))

def run(path):
    sites=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
    import ports from './public/ports.js';
    const out=[];
    for(const {id,rwy,len} of ports){
        const {lat,lon,ang,others}=(await import('./public/site-'+id+'.js')).default;
        out.push({id,rwy,len,lat,lon,ang,others});
    }
    console.log(JSON.stringify(out));
    """]))
    with path.open(encoding='utf-8-sig',newline='') as f:
        rows=[r for r in csv.DictReader(f) if r['closed']=='0' and all(r[k+v] for k in ('le_','he_') for v in ('latitude_deg','longitude_deg','ident'))]
    result={}
    for s in sites:
        closest=None
        for r in rows:
            for k,v in (('le_','he_'),('he_','le_')):
                if ref(r[k+'ident'])!=ref(s['rwy']) or abs(float(r[k+'latitude_deg'])-s['lat'])>.02: continue
                start=projection(s,float(r[k+'latitude_deg']),float(r[k+'longitude_deg']))
                end=projection(s,float(r[v+'latitude_deg']),float(r[v+'longitude_deg']))
                distance=math.hypot(*start)
                if distance>600 or end[1]<500 or abs(end[0])>100 or (closest and closest[0]<=distance):continue
                closest=distance,r,k,v,start,end
        if not closest:
            print(s['id'],'no confident match')
            continue
        distance,r,k,v,start,end=closest
        width=round(float(r['width_ft'] or 0)*.3048)
        if not 20<=width<=90:continue
        def displacement(key):
            return round(float(r[key+'displaced_threshold_ft'] or 0)*.3048,1)
        data=dict(icao=r['airport_ident'],ref=r[k+'ident'],far=r[v+'ident'],width=width,length=round(float(r['length_ft'])*.3048),start=start,end=end,displaced=[displacement(k),displacement(v)])
        result[s['id']]=data
        print(s['id'],data['ref'],width,round(distance),data['length']-s['len'],data['displaced'])
    sha=hashlib.sha256(path.read_bytes()).hexdigest()
    pathlib.Path('public/runways44.js').write_text('// Public domain OurAirports runways.csv. SHA256 '+sha+'\n// Local coordinates in metres relative to the existing scoring origin. See runways44.py.\nexport const runways44={\n'+',\n'.join(k+':'+json.dumps(v,separators=(',',':')) for k,v in result.items())+'\n}\nexport const width44=a=>runways44[a?.id]?.width||50\n',encoding='utf8')

if __name__=='__main__':run(pathlib.Path(sys.argv[1]))
