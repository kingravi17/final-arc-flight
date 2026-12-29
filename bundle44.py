"""Join audit44.py with the Node geometry test. No network requests."""
from pathlib import Path
import sys,zipfile,csv,collections

dest=Path(sys.argv[1])
source=dest/"audit"
index={}
with (source/"gameplay-index.csv").open(encoding="utf-8") as f:
    for row in csv.DictReader(f):
        key=row["site"],row["row_0based"]
        if key in index:raise ValueError(key)
        index[key]=row
joined=dest/"review"
joined.mkdir(exist_ok=True)
stats=collections.Counter()
parts=[]
for raw in sorted(source.glob('???-buildings.csv')):
    code=raw.name[:3]
    part=joined/raw.name
    parts.append(part)
    with raw.open(encoding="utf-8",newline="") as f, part.open("w",encoding="utf-8-sig",newline="") as out:
        reader=csv.DictReader(f)
        w=csv.DictWriter(out,fieldnames=reader.fieldnames+["layer","game_height_m","gameplay_filter","local_view"])
        w.writeheader()
        for row in reader:
            i=row["row_0based"]
            if row["decision"]=="retained":
                meta=index.pop((code,i))
                if row["source_id"]!=meta['source_id']:raise ValueError((code,i))
                row.update(meta)
                stats[meta["layer"]]+=1
                row["local_view"]=f"http://127.0.0.1:8080/survey44.html?airport={code}&outline={i}"
            else:row["layer"]="excluded at import"
            # Treat public map labels as plain text, including in spreadsheet apps.
            if row["kind"].startswith(("=","+","-","@","\t","\r","\n")):row["kind"]="'"+row["kind"]
            w.writerow(row)
if index or len(parts)!=36:raise ValueError("Unmatched maps or rings")
note=joined/"map-audit.md"
note.write_text((source/"map-audit.md").read_text(encoding="utf-8")+"""
## Reading the gameplay checks

Open the local_view address while the local server is running. The zero-based row number identifies one ring within the airport pack. These checks apply to the matching snapshot and game build.

- The city layer contains building meshes created by the game geometry code. The airfield layer passed the airport building clearance check. The tower layer selects a model at a mapped position.
- game_height_m is the model's wall or roof height above its base in metres, before small roof details. The value can differ from height_m because the game estimates missing heights, caps extreme values and reserves approach space. The separate tower model has no single wall height in this table.
- Excluded at import describes records omitted while converting the source. The decision column explains why. Excluded in the layer column describes outlines present in the game data but filtered by the renderer. Some small footprints fail more than one criterion.
- The mesh audit lists registration changes. Axis means rotate and shift the local map to the runway centreline. Axis+ends also aligns the near end. Native uses the original frame. An empty review flag is not proof of survey accuracy.
- The six uncertain OSM matches and the fourteen initial alignment flags use different checks. A physical runway end may differ from a landing threshold. The atlas sheets use original source coordinates.
- Secondary or legacy buildings outside the extract do not appear in these counts. The open city atlas is a separate online data source.
""",encoding="utf-8")
with zipfile.ZipFile(dest/"Final-Arc-airport-review.zip","w",zipfile.ZIP_DEFLATED,compresslevel=6) as z:
    for file in [note,source/"airport-summary.csv",dest/"mesh-audit.csv",*parts]:z.write(file,file.name)
with zipfile.ZipFile(dest/"Final-Arc-airport-review.zip") as z:assert z.testzip() is None
print(len(parts),stats)
