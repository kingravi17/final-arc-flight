"""Build ODbL airfield packs with real source IDs from cached extracts. Requires Shapely 2.x."""
import math, argparse, collections, hashlib, json, re
from pathlib import Path
from shapely import make_valid, set_precision
from shapely.geometry import LineString, Polygon, Point, box
from shapely.ops import polygonize, unary_union
from extract44 import PORTS, ROOT, HOST, Projection, extent, query, site

# Only display-relevant tags, no name/address/ownership information.
LAND = set("grass industrial residential meadow orchard farmland forest reservoir construction water heath scrub wood beach grassland sand wetland commercial retail plant_nursery vineyard bare_rock basin brownfield farmyard allotments recreation_ground village_green quarry".split())
BUILDINGS = {"terminal","hangar","tower","control_tower","gatehouse","fire_station"}
PAVED = {"apron","helipad","runway","taxiway","parking_position","taxilane"}
AIRLINES = {"runway","taxiway","taxilane","jet_bridge","parking_position","holding_position"}
ROADS = set("motorway trunk primary secondary tertiary unclassified residential service track living_street motorway_link trunk_link primary_link secondary_link tertiary_link raceway busway".split())

def length(value, maximum):
    """Strict numeric metres, feet or feet/inches. Ambiguous source values stay unknown."""
    m = re.fullmatch(r"\s*([0-9]+(?:[.,][0-9]+)?)\s*(?:(m|metres?|meters?|ft|feet|foot|')\s*(?:([0-9]+)\s*\"?)?)?\s*", str(value), re.I)
    if not m: return 0
    n = float(m[1].replace(",", "."))
    if m[2] and m[2].lower() in ("ft","feet","foot","'"):
        n = (n+float(m[3] or 0)/12)*0.3048
    elif m[3]: return 0
    return round(n,1) if 0 < n <= maximum else 0

def dimensions(tags):
    h = length(tags.get("height"),900) or length(tags.get("building:height"),900)
    levels = tags.get("building:levels","")
    n = float(levels) if re.fullmatch(r"[0-9]+(?:\.[0-9]+)?",levels) else 0
    if not 0<n<=200: n=0
    if n and n==int(n): n=int(n)
    return (h or round(n*3.1,1), 1 if h else (2 if n else 0), n)

def shape_kind(tags):
    a=tags.get("aeroway","")
    if a in ("tower","control_tower") or tags.get("tower:type")=="aircraft_control": return "tower"
    if a in BUILDINGS: return a
    b=tags.get("building","")
    if b in ("no","","construction","ruins","demolished","disused"): return ""
    return b if re.fullmatch("[a-z_]{1,36}",b) else "yes"

def parts(geom,kind):
    if geom.is_empty: return
    if geom.geom_type==kind: yield geom
    elif hasattr(geom,"geoms"):
        for child in geom.geoms: yield from parts(child,kind)

def safe_poly(g):
    return g if g.is_valid else make_valid(g)

def flat(ring,closed=True):
    path = ring.coords[:-1] if closed else ring.coords[:]
    return [int(c) if c.is_integer() else c for pt in path for c in map(lambda n: round(n,1),pt)]

def xy(w,projection):
    return [projection.local(n["lat"],n["lon"]) for n in w.get("geometry",[]) if n]

def polygons(w,projection):
    """Reassemble disjoint outer members and subtract courtyards before snapping to 10 cm."""
    if w["type"]=="way":
        path=xy(w,projection)
        if len(path)>=4 and path[0]==path[-1]: return safe_poly(Polygon(path))
        return Polygon()
    members=collections.defaultdict(list)
    for m in w.get("members",[]):
        if m["type"]!="way": continue
        path=xy(m,projection)
        if len(path)>=2: members[m.get("role") or "outer"].append(LineString(path))
    def assemble(role): return unary_union(list(polygonize(members[role])))
    outer=assemble("outer")
    if members["inner"]: outer=outer.difference(assemble("inner"))
    return safe_poly(outer)

def ident(w): return w["type"][0]+str(w["id"])
def serialize(value): return json.dumps(value,separators=(",",":"),ensure_ascii=True,allow_nan=False)


def alignment(lines, code):
    """Match the primary runway by designator and continuity without altering map positions."""
    length_m = PORTS[code][1]
    designator = PORTS[code][0].lstrip("0")
    rows=[]
    for kind,xy,width,osm,ref in lines:
        if kind!="runway": continue
        ends=sorted([xy[:2],xy[-2:]],key=lambda p:p[1])
        (x,z),(x1,z1)=ends
        if z1-z < 0.1 or abs((x1-x)/(z1-z))>0.15: continue
        aim=x+(x1-x)/(z1-z)*(length_m/2-z)
        if abs(aim)>400:continue
        matched=designator in [s.lstrip("0") for s in re.split(r"[/,; ]",ref.upper())]
        rows.append((matched, (z1-z)-abs(aim), ends, width, osm, ref))
    if not rows: return None
    matched, _, ends, width, osm, ref = max(rows)
    (x,z),(x1,z1)=ends
    slope=(x1-x)/(z1-z)
    ids=[osm]
    lo,hi=ends[:]
    for _ in range(len(rows)):
        additions=0
        for _,_,pair,_,id2,_ in rows:
            if id2 in ids: continue
            if pair[1][1]<lo[1]-15 or pair[0][1]>hi[1]+15: continue
            if any(abs(px-x-slope*(pz-z))>12 for px,pz in pair): continue
            lo=min(lo,pair[0],key=lambda p:p[1])
            hi=max(hi,pair[1],key=lambda p:p[1])
            ids.append(id2)
            additions+=1
        if not additions:break
    err0=math.hypot(*lo)
    err1=math.hypot(hi[0],hi[1]-length_m)
    angle=math.atan2(hi[0]-lo[0],hi[1]-lo[1])
    return {"osm":ids,"ref":ref,"matched":matched,"split":len(ids)>1,
            "uncertain":not matched or abs(math.dist(lo,hi)-length_m)>130 or abs(angle)>0.05,
            "start":lo,"end":hi,"widthM":width,
            "lengthM":round(math.dist(lo,hi),1),"offsetRad":round(angle,7),
            "endpointErrorM":[round(err0,1),round(err1,1)]}

def build(code,cache):
    siteinfo=site(code)
    projection=Projection(siteinfo)
    bounds=extent(code)
    area=box(*bounds)
    raw=(cache/(code+".json")).read_bytes()
    data=json.loads(raw)
    if "remark" in data or not data.get("elements"): raise ValueError("Missing or incomplete input "+code)
    if query(code)!=(cache/(code+".query")).read_text(encoding="ascii"): raise ValueError("Query changed for "+code)
    source={"author":"© OpenStreetMap contributors","url":"https://www.openstreetmap.org/copyright",
            "license":"https://opendatacommons.org/licenses/odbl/1-0/","via":HOST,
            "date":data["osm3s"]["timestamp_osm_base"],"sha256":hashlib.sha256(raw).hexdigest(),
            "extent":bounds,"precisionM":0.1,"origin":[siteinfo["lat"],siteinfo["lon"],siteinfo["ang"]],
            "runway":PORTS[code][0],"lengthM":PORTS[code][1]}
    pack={"id":code,"source":source,"buildings":[],"airport":[],"pavement":[],"lines":[],"land":[]}
    omitted={}
    raw_buildings=set()
    members=set()
    ageo=[]
    # Process relations first to prevent double extrusion of tagged outer members.
    for w in sorted(data["elements"],key=lambda w:(w["type"]!="relation",w["id"])):
        tags=w.get("tags",{})
        osm=ident(w)
        aero=tags.get("aeroway","")
        street=tags.get("highway","")
        b=shape_kind(tags)
        natural=tags.get("natural","")
        cover=natural if natural in LAND else tags.get("landuse","")
        pavement=tags.get("area:aeroway",aero)
        if aero=="aerodrome": layer,kind="airport",aero
        elif b or "building" in tags or "building:part" in tags:
            layer,kind="buildings",b
            raw_buildings.add(osm)
            if not b:
                omitted[osm]="part" if "building:part" in tags else "inactive"
                continue
        elif pavement in PAVED and (pavement in {"apron","helipad"} or "area:aeroway" in tags or tags.get("area")=="yes"):
            layer,kind="pavement",pavement
        elif cover in LAND: layer,kind="land",cover
        else: layer=kind=""
        if layer:
            if (layer,osm) in members:
                if layer=="buildings": omitted[osm]="outer_member"
                continue
            geom=polygons(w,projection)
            if geom.is_empty or not area.intersects(geom):
                if layer=="buildings": omitted[osm]="no_closed_geometry_in_extent"
                continue
            if layer=="land": geom=geom.intersection(area)
            if layer in ("land","airport"): geom=geom.simplify(0.45,preserve_topology=True)
            geom=set_precision(geom,0.1)
            kept=0
            for polygon in parts(geom,"Polygon"):
                if polygon.area<1: continue
                path=flat(polygon.exterior)
                holes=[flat(h) for h in polygon.interiors]
                if layer=="buildings":
                    height,source_id,levels=dimensions(tags)
                    pack[layer].append([round(polygon.area,1),height,path,source_id,osm,kind,levels,holes])
                else:
                    row=[kind,path,osm,holes]
                    if layer=="airport": ageo.append((polygon.covers(Point(0,PORTS[code][1]/2)),polygon.area,row))
                    else: pack[layer].append(row)
                kept+=1
            if not kept:
                if layer=="buildings": omitted[osm]="degenerate"
                continue
            if w["type"]=="relation":
                for m in w.get("members",[]):
                    if m["type"]=="way" and m.get("role","") in ("outer",""): members.add((layer,"w"+str(m["ref"])))
            continue
        if w["type"]!="way" or tags.get("area")=="yes": continue
        if aero in AIRLINES: kind=aero
        elif street in ROADS and tags.get("tunnel","no")=="no": kind=street
        else: continue
        path=xy(w,projection)
        if len(path)<2: continue
        geom=LineString(path)
        if not area.intersects(geom):continue
        if kind in ROADS: geom=geom.intersection(area).simplify(0.4)
        geom=set_precision(geom,0.1)
        width=length(tags.get("width"),200)
        label=tags.get("ref","") if aero in AIRLINES else ""
        if not re.fullmatch(r"[a-zA-Z0-9 /,;_.\-]{1,32}",label):label=""
        for line in parts(geom,"LineString"):
            if line.length>=1:pack["lines"].append([kind,flat(line,False),width,osm,label])
    pack["airport"]=[r for _,_,r in sorted(ageo,key=lambda v:(not v[0],-v[1]))]
    source["alignment"]=alignment(pack["lines"],code)
    pack["buildings"].sort(key=lambda r:(r[5] not in BUILDINGS,-r[0],r[4]))
    present={r[4] for r in pack["buildings"]}
    if present.union(omitted)!=raw_buildings or present.intersection(omitted):raise ValueError("Audit mismatch "+code)
    source["audit"]={"queriedBuildingObjects":len(raw_buildings),"mappedBuildingObjects":len(present),
                     "outlines":len(pack["buildings"]),"heightSources":[sum(r[3]==i for r in pack["buildings"]) for i in range(3)],
                     "excluded":dict(collections.Counter(omitted.values()))}
    return pack, omitted

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("cache",type=Path)
    p.add_argument("codes",nargs="+",help="Designators or ALL")
    p.add_argument("--out",type=Path,default=ROOT/"public")
    args=p.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    for code in (PORTS if args.codes==["ALL"] else args.codes):
        pack,omitted=build(code,args.cache)
        path=args.out/f"twin44-{code}.json"
        path.write_text(serialize(pack)+"\n",encoding="ascii")
        (args.cache/(code+".audit")).write_text(serialize(omitted)+"\n",encoding="ascii")
        print(code,path.stat().st_size,pack["source"]["audit"],flush=True)
if __name__=="__main__": main()

