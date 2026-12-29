"""Write a separate geometry and provenance audit for each site, external to the published game."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
from extract44 import PORTS, ROOT, site, Projection
from twin44 import AIRLINES

def osm_link(id_):
    return "https://www.openstreetmap.org/"+({"w":"way","r":"relation"}[id_[0]])+"/"+id_[1:]

def audit(code, source, cache, out):
    f=source/f"twin44-{code}.json"
    d=json.loads(f.read_text(encoding="ascii"))
    report=d["source"]
    a=report["audit"]
    align=report["alignment"] or {}
    assert d["id"]==code and report["sha256"]==hashlib.sha256((cache/(code+".json")).read_bytes()).hexdigest()
    omitted=json.loads((cache/(code+".audit")).read_text())
    coord=Projection(site(code))
    # A relation can yield several independent shells. Preserve the row index and OSM ID.
    with (out/f"{code}-buildings.csv").open("w",encoding="utf-8",newline="") as stream:
        writer=csv.writer(stream)
        writer.writerow(["site","snapshot_utc","source_id","osm_link","decision","row_0based","kind","area_m2","outer_vertices","courtyards","height_m","height_basis","tagged_levels","min_x_m","min_z_m","max_x_m","max_z_m","box_mid_lat","box_mid_lon"])
        for index,(area,height,path,hk,id_,kind,levels,holes) in enumerate(d["buildings"]):
            xs,zs=path[::2],path[1::2]
            x0,z0,x1,z1=min(xs),min(zs),max(xs),max(zs)
            lat,lon=coord.gps((x0+x1)/2,(z0+z1)/2)
            writer.writerow([code,report["date"],id_,osm_link(id_),"retained",index,kind,area,len(xs),len(holes),height or "",("unknown","OSM height","levels x 3.1 m")[hk],levels or "",x0,z0,x1,z1,round(lat,7),round(lon,7)])
        for id_,reason in sorted(omitted.items()):
            writer.writerow([code,report["date"],id_,osm_link(id_),reason]+[""]*14)
    lines=d["lines"]
    fields=["site","snapshot_utc","scope_km2","queried_building_objects","mapped_building_objects","excluded_objects","outlines","unknown_height","osm_height","estimated_from_levels","terminal_outlines","tower_outlines","runway_segments","taxiway_segments","jet_bridges","aprons","street_segments","land_polygons","airport_polygons","game_runway","osm_runway","osm_pavement_m","near_end_error_m","far_end_error_m","split_runway","review_alignment","pack_bytes"]
    x0,z0,x1,z1=report["extent"]
    row=[code,report["date"],round((x1-x0)*(z1-z0)*1e-6,2),a["queriedBuildingObjects"],a["mappedBuildingObjects"],len(omitted),a["outlines"],*a["heightSources"],
         *[sum(r[5]==k for r in d["buildings"]) for k in ["terminal","tower"]],
         *[sum(r[0]==k for r in lines) for k in ["runway","taxiway","jet_bridge"]],
         sum(r[0]=="apron" for r in d["pavement"]),sum(r[0] not in AIRLINES for r in lines),len(d["land"]),len(d["airport"]),report["runway"],align.get("ref",""),
         align.get("lengthM",""),*align.get("endpointErrorM",["",""]),align.get("split",""),bool(align.get("uncertain",True) or max(align.get("endpointErrorM",[0]))>50),f.stat().st_size]
    assert len(fields)==len(row)
    assert len({r[4] for r in d["buildings"]})+len(omitted)==a["queriedBuildingObjects"]
    return dict(zip(fields,row))

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("cache",type=Path)
    p.add_argument("out",type=Path)
    p.add_argument("--source",type=Path,default=ROOT/"public")
    args=p.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    rows=[audit(code,args.source,args.cache,args.out) for code in sorted(PORTS)]
    with (args.out/"airport-summary.csv").open("w",encoding="utf-8",newline="") as stream:
        writer=csv.DictWriter(stream,fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)
    totals={k:sum(r[k] for r in rows) for k in list(rows[0])[3:19]+["pack_bytes"]}
    text="""# Airport map audit

The 36 individual building CSVs describe the open map inputs for the airport and approach area. The airport summary file gives per-map counts and preliminary comparisons with the original game runway frame. No row certifies a real-world measurement or a rendered building.

**Map rights** — © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The derived database including the audit is shared under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Source dates refer to the Overpass database snapshots. A source link points to the current map object which can change after that snapshot.

## Reading the data

Each retained row is an exterior outline. One relation can produce several exteriors. A way already used as an outer member is counted once via its relation. Source identifiers beginning with w indicate ways and r indicates relations. The zero-based index identifies the exact shape in the corresponding public twin44-XXX.json pack. Use the source ID and the timestamp to match revisions.

Building height is blank when unknown. A tagged height is a map value. A storey-based estimate uses 3.1 metres per storey. The game may assign its own estimated heights, level of detail, or scenery from other licensed data. These files describe only OpenStreetMap. The geographic locator is the centre of the local bounding box and may fall outside a non-convex building.

The survey covers a bounded corridor around each runway. HYD spans 8.4 by 11.8 km. Other sites span 3.1 km across, from 1.5 km ahead of the near end to 700 m beyond the old game runway. Some feature geometry extends beyond those bounds. This is neither a city census nor an assertion that all structures are on the map. The local grid has 10 cm coordinate resolution. Absolute accuracy is limited by the map and projection.

A missing outer ring, inactive structure, tiny degeneracy, secondary building part or duplicate relation member can lead to exclusion. See the decision column. The endpoint comparison uses connected OSM centre-line segments close to the original site axis. Different physical ends and displaced thresholds, incomplete maps and runway renumbering can explain differences. A review flag indicates an uncertain match or an endpoint difference over 50 m. The list is a visual quality check for a game and unsuitable for navigation.

## Source totals

"""
    for k,v in totals.items(): text+=f"- {k.replace('_',' ')} — {v:,}\n"
    text+="\nAlignment review — "+", ".join(r["site"] for r in rows if r["review_alignment"])+".\n"
    (args.out/"map-audit.md").write_text(text,encoding="utf-8")
    print(totals)
if __name__=="__main__": main()

